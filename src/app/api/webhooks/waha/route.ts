import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { wahaWebhookSchema } from "@/lib/security/validation";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/session";
import { recordFirstRealLeadQualified } from "@/lib/onboarding/analytics";

const MAX_REPLAY_AGE_SECONDS = 300;

function verifyWahaHmac(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const cleanSig = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const bufA = Buffer.from(cleanSig, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * High-throughput WAHA WhatsApp webhook ingestion (< 1s ack + async queue + DLQ).
 * Protected by HMAC-SHA256 signature, timestamp replay window, and idempotent queue insert.
 */
export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);
  const webhookSecret = process.env.WAHA_WEBHOOK_HMAC_SECRET;

  if (!webhookSecret) {
    return NextResponse.json(
      { error: "WAHA_WEBHOOK_HMAC_SECRET is not configured" },
      { status: 503 }
    );
  }

  const tsHeader = req.headers.get("x-waha-timestamp");
  if (tsHeader) {
    const tsSec = Number(tsHeader);
    if (!Number.isFinite(tsSec) || Math.abs(Math.floor(Date.now() / 1000) - tsSec) > MAX_REPLAY_AGE_SECONDS) {
      await emitSecurityEvent({
        requestId,
        actorType: "webhook",
        eventType: "waha_webhook_replay_rejected",
        resource: "api:webhooks:waha",
        severity: "warning",
        ipAddress,
        metadata: { tsHeader },
      });
      return NextResponse.json({ error: "Stale webhook timestamp" }, { status: 400 });
    }
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get("x-waha-signature");
  if (!verifyWahaHmac(rawBody, sigHeader, webhookSecret)) {
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "waha_webhook_invalid_signature",
      resource: "api:webhooks:waha",
      severity: "critical",
      ipAddress,
    });
    return NextResponse.json({ error: "Invalid WAHA webhook signature" }, { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const parsed = wahaWebhookSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid WAHA webhook structure", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const rl = await checkRateLimit("webhook", `waha:${parsed.data.session}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "WAHA ingestion rate limit exceeded");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  // Resolve workspace strictly by registered WhatsApp session name
  const { data: waSession } = await admin
    .from("whatsapp_sessions")
    .select("tenant_id")
    .eq("session_name", parsed.data.session)
    .maybeSingle();

  const idempotencyKey =
    parsed.data.id ||
    crypto
      .createHash("sha256")
      .update(`${parsed.data.session}:${rawBody}`)
      .digest("hex");

  const { error: insertErr } = await admin.from("webhook_ingestion_queue").insert({
    organization_id: waSession?.tenant_id ?? null,
    source: "waha",
    idempotency_key: idempotencyKey,
    payload: parsed.data,
    status: "queued",
  });

  if (insertErr && insertErr.code === "23505") {
    return NextResponse.json({ accepted: true, duplicate: true }, { status: 202 });
  }

  if (insertErr) {
    return NextResponse.json({ error: "Failed to enqueue webhook" }, { status: 500 });
  }

  // Alert monitoring if WAHA session went disconnected/failed
  if (
    parsed.data.event === "session.status" &&
    String(parsed.data.payload?.status || "").toUpperCase() === "FAILED"
  ) {
    await emitSecurityEvent({
      organizationId: waSession?.tenant_id ?? null,
      requestId,
      actorType: "webhook",
      eventType: "waha_session_disconnected",
      resource: "api:webhooks:waha",
      severity: "critical",
      ipAddress,
      metadata: { session: parsed.data.session },
    });
  }

  // Record activation milestone `first_real_lead_qualified` on real inbound WhatsApp message
  if (parsed.data.event === "message" && waSession?.tenant_id) {
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("organization_id, onboarding_completed")
      .eq("id", waSession.tenant_id)
      .maybeSingle();

    if (tenantRow?.organization_id && tenantRow.onboarding_completed) {
      await recordFirstRealLeadQualified({
        workspaceId: tenantRow.organization_id as string,
        source: "whatsapp_waha",
      });
    }
  }

  return NextResponse.json({ accepted: true, queued: true, requestId }, { status: 202 });
}
