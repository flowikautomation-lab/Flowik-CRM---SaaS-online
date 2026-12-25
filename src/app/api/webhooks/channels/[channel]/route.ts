import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CHANNEL_KEYS,
  decryptChannelSecrets,
  normalizeInboundLeadPayload,
  verifyMetaHubSignature,
  type ChannelKey,
} from "@/lib/integrations/channels";
import { timingSafeEqualHex } from "@/lib/security/crypto";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";
import { processMetaCommentWebhook } from "@/lib/social/meta-automations";

const MAX_CHANNEL_WEBHOOK_BYTES = 256 * 1024;

function isChannelKey(raw: string): raw is ChannelKey {
  return (CHANNEL_KEYS as readonly string[]).includes(raw);
}

function safeTokenMatch(a: string, b: string): boolean {
  const hexA = Buffer.from(a, "utf8").toString("hex");
  const hexB = Buffer.from(b, "utf8").toString("hex");
  return timingSafeEqualHex(hexA, hexB);
}

/**
 * Meta Webhook Verification Challenge (GET)
 * Supports whatsapp_meta, instagram_direct, and facebook_messenger.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ channel: string }> }
) {
  const { channel } = await context.params;
  if (!isChannelKey(channel)) {
    return NextResponse.json({ error: "Unsupported channel" }, { status: 404 });
  }

  const getRl = await checkRateLimit("webhook", `ch-get:${channel}:${extractClientIp(req)}`);
  if (!getRl.allowed) return buildRateLimitResponse(getRl);

  const mode = req.nextUrl.searchParams.get("hub.mode");
  const verifyToken = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");

  if (mode !== "subscribe" || !verifyToken || !challenge) {
    return NextResponse.json({ error: "Invalid verification parameters" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: integration } = await admin
    .from("channel_integrations")
    .select("id, webhook_token")
    .eq("channel", channel)
    .eq("webhook_token", verifyToken)
    .maybeSingle();

  if (!integration || !safeTokenMatch(integration.webhook_token, verifyToken)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  return new NextResponse(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

/**
 * Real Multi-Tenant Inbound Lead/Message Webhook (POST)
 * Authenticates by per-tenant webhook token (and optional Meta X-Hub-Signature-256 HMAC),
 * extracts real lead payload, persists to public.leads / public.contacts, and logs telemetry.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ channel: string }> }
) {
  const { channel } = await context.params;
  if (!isChannelKey(channel)) {
    return NextResponse.json({ error: "Unsupported channel" }, { status: 404 });
  }

  const postRl = await checkRateLimit("webhook", `ch-post:${channel}:${extractClientIp(req)}`);
  if (!postRl.allowed) return buildRateLimitResponse(postRl);

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_CHANNEL_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const token =
    req.nextUrl.searchParams.get("token") ||
    req.headers.get("x-webhook-token") ||
    req.headers.get("x-olx-token") ||
    req.headers.get("x-webmotors-token") ||
    "";

  if (!token) {
    return NextResponse.json({ error: "Missing webhook token" }, { status: 401 });
  }

  const { data: integration } = await admin
    .from("channel_integrations")
    .select("id, organization_id, tenant_id, channel, webhook_token, public_config, secrets_encrypted, sync_enabled")
    .eq("channel", channel)
    .eq("webhook_token", token)
    .maybeSingle();

  if (!integration || !safeTokenMatch(integration.webhook_token, token)) {
    return NextResponse.json({ error: "Invalid webhook token" }, { status: 403 });
  }

  if (!integration.sync_enabled) {
    await admin.from("channel_webhook_events").insert({
      organization_id: integration.organization_id,
      integration_id: integration.id,
      channel,
      event_type: "webhook_ignored_paused",
      status: "rejected",
      error_message: "Sincronização desativada para este canal.",
    });
    return NextResponse.json({ received: true, ignored: true, reason: "sync_disabled" }, { status: 200 });
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_CHANNEL_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Verify Meta HMAC-SHA256 signature if appSecret is configured on the integration
  let secrets: Record<string, string> = {};
  if (integration.secrets_encrypted) {
    try {
      secrets = decryptChannelSecrets(
        integration.organization_id,
        channel,
        integration.secrets_encrypted
      );
    } catch {
      secrets = {};
    }
  }

  if (
    secrets.appSecret &&
    (channel === "whatsapp_meta" || channel === "instagram_direct" || channel === "facebook_messenger")
  ) {
    const hubSig = req.headers.get("x-hub-signature-256");
    if (!verifyMetaHubSignature(rawBody, hubSig, secrets.appSecret)) {
      await admin.from("channel_webhook_events").insert({
        organization_id: integration.organization_id,
        integration_id: integration.id,
        channel,
        event_type: "signature_rejected",
        status: "rejected",
        error_message: "Assinatura X-Hub-Signature-256 inválida.",
      });
      return NextResponse.json({ error: "Invalid X-Hub-Signature-256" }, { status: 401 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    await admin.from("channel_webhook_events").insert({
      organization_id: integration.organization_id,
      integration_id: integration.id,
      channel,
      event_type: "invalid_json",
      status: "error",
      error_message: "Payload JSON inválido.",
    });
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const normalized = normalizeInboundLeadPayload(channel, payload);
  const nowIso = new Date().toISOString();

  if (channel === "instagram_direct" || channel === "facebook_messenger") {
    const commentResult = await processMetaCommentWebhook({
      admin,
      integration: {
        id: integration.id,
        organization_id: integration.organization_id,
        tenant_id: integration.tenant_id,
        channel,
        public_config: (integration.public_config as Record<string, unknown> | null) || {},
      },
      secrets,
      payload,
    }).catch(() => ({ commentsProcessed: 0, actionsSent: 0 }));

    if (commentResult.commentsProcessed > 0) {
      await admin
        .from("channel_integrations")
        .update({ last_synced_at: nowIso, status: "connected", last_error: null, updated_at: nowIso })
        .eq("id", integration.id);

      await admin.from("channel_webhook_events").insert({
        organization_id: integration.organization_id,
        integration_id: integration.id,
        channel,
        event_type: "comment_automation",
        status: "processed",
        payload_summary: commentResult,
      });

      return NextResponse.json({
        received: true,
        leadCreated: false,
        ...commentResult,
      });
    }
  }

  if (!normalized) {
    await admin.from("channel_webhook_events").insert({
      organization_id: integration.organization_id,
      integration_id: integration.id,
      channel,
      event_type: "non_lead_event",
      status: "received",
      payload_summary: { keys: Object.keys(payload).slice(0, 12) },
    });
    return NextResponse.json({ received: true, leadCreated: false }, { status: 200 });
  }

  // Insert real lead into public.leads scoped to organization_id
  const { data: leadRow, error: leadErr } = await admin
    .from("leads")
    .insert({
      organization_id: integration.organization_id,
      name: normalized.name.slice(0, 160),
      email: normalized.email ? normalized.email.slice(0, 160) : null,
      phone: normalized.phone ? normalized.phone.slice(0, 64) : null,
      source: normalized.source,
      status: "new",
      qualification_score: 0,
      ai_summary: normalized.message ? normalized.message.slice(0, 500) : null,
    })
    .select("id")
    .single();

  if (leadErr) {
    await admin.from("channel_webhook_events").insert({
      organization_id: integration.organization_id,
      integration_id: integration.id,
      channel,
      event_type: "lead_insert_failed",
      external_event_id: normalized.externalId,
      status: "error",
      error_message: leadErr.message,
      payload_summary: { name: normalized.name, source: normalized.source },
    });
    return NextResponse.json({ error: leadErr.message }, { status: 500 });
  }

  await admin
    .from("channel_integrations")
    .update({ last_synced_at: nowIso, status: "connected", last_error: null, updated_at: nowIso })
    .eq("id", integration.id);

  await admin.from("channel_webhook_events").insert({
    organization_id: integration.organization_id,
    integration_id: integration.id,
    channel,
    event_type: "lead_ingested",
    external_event_id: normalized.externalId,
    status: "processed",
    lead_id: leadRow?.id ?? null,
    payload_summary: {
      name: normalized.name,
      hasPhone: Boolean(normalized.phone),
      hasEmail: Boolean(normalized.email),
      preview: normalized.message ? normalized.message.slice(0, 120) : null,
    },
  });

  return NextResponse.json({
    received: true,
    leadCreated: true,
    leadId: leadRow?.id ?? null,
    channel,
  });
}
