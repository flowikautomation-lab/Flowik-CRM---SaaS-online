import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  decryptChannelSecrets,
  normalizeInboundLeadPayload,
  verifyMetaHubSignature,
  type ChannelKey,
} from "@/lib/integrations/channels";
import {
  getMetaAppConfig,
  getMetaWebhookVerifyToken,
} from "@/lib/integrations/meta-oauth";
import { getInstagramAppConfig } from "@/lib/integrations/instagram-oauth";
import { timingSafeEqualHex } from "@/lib/security/crypto";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";
import {
  processMetaCommentWebhook,
  processMetaDirectMessageWebhook,
  processMetaFollowerWebhook,
} from "@/lib/social/meta-automations";

const MAX_WEBHOOK_BYTES = 256 * 1024;

function safeTokenMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  return timingSafeEqualHex(
    Buffer.from(a, "utf8").toString("hex"),
    Buffer.from(b, "utf8").toString("hex")
  );
}

/**
 * Global Multi-Tenant Meta Webhook Verification Challenge (GET)
 * Single callback URL for the Meta Developers App: /api/webhooks/meta
 */
export async function GET(req: NextRequest) {
  const rl = await checkRateLimit("webhook", `meta-get:${extractClientIp(req)}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const mode = req.nextUrl.searchParams.get("hub.mode");
  const verifyToken = req.nextUrl.searchParams.get("hub.verify_token") || "";
  const challenge = req.nextUrl.searchParams.get("hub.challenge") || "";

  if (mode !== "subscribe" || !verifyToken || !challenge) {
    return NextResponse.json({ error: "Invalid verification parameters" }, { status: 400 });
  }

  const expectedToken = getMetaWebhookVerifyToken();
  if (!expectedToken || !safeTokenMatch(expectedToken, verifyToken)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  return new NextResponse(challenge, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

/**
 * Global Multi-Tenant Meta Webhook Receiver (POST)
 * Routes Instagram ("instagram") and Facebook Page ("page") webhook events
 * to the exact owning tenant strictly matched by igAccountId / pageId.
 */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimit("webhook", `meta-post:${extractClientIp(req)}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const metaConfig = getMetaAppConfig();
  const igConfig = getInstagramAppConfig();
  const candidateSecrets = [
    metaConfig?.appSecret,
    igConfig?.appSecret,
  ].filter((s): s is string => Boolean(s));

  if (candidateSecrets.length === 0) {
    return NextResponse.json({ error: "Meta app not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const hubSig = req.headers.get("x-hub-signature-256");
  const signatureValid = candidateSecrets.some((secret) =>
    verifyMetaHubSignature(rawBody, hubSig, secret)
  );
  if (!signatureValid) {
    return NextResponse.json({ error: "Invalid X-Hub-Signature-256" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    payload = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const obj = typeof payload.object === "string" ? payload.object : "";
  let targetChannel: ChannelKey | null = null;
  let idField: "igAccountId" | "pageId" | null = null;

  if (obj === "instagram") {
    targetChannel = "instagram_direct";
    idField = "igAccountId";
  } else if (obj === "page") {
    targetChannel = "facebook_messenger";
    idField = "pageId";
  } else {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  const nowIso = new Date().toISOString();

  let matchedIntegrations = 0;
  let commentsProcessed = 0;
  let messagesProcessed = 0;
  let followersProcessed = 0;
  let leadsCreated = 0;

  for (const rawEntry of entries) {
    if (!rawEntry || typeof rawEntry !== "object") continue;
    const entry = rawEntry as Record<string, unknown>;
    const entryId = String(entry.id || "").trim();
    if (!entryId) continue;

    const { data: rows } = await admin
      .from("channel_integrations")
      .select(
        "id, organization_id, tenant_id, channel, public_config, secrets_encrypted, sync_enabled"
      )
      .eq("channel", targetChannel)
      .eq("status", "connected")
      .eq("sync_enabled", true)
      .filter(`public_config->>${idField}`, "eq", entryId);

    if (!rows || rows.length === 0) continue;

    const singleEntryPayload: Record<string, unknown> = {
      object: payload.object,
      entry: [entry],
    };

    for (const integration of rows) {
      matchedIntegrations += 1;

      let secrets: Record<string, string> = {};
      if (integration.secrets_encrypted) {
        try {
          secrets = decryptChannelSecrets(
            integration.organization_id,
            targetChannel,
            integration.secrets_encrypted
          );
        } catch {
          secrets = {};
        }
      }

      const integrationCtx = {
        id: integration.id,
        organization_id: integration.organization_id,
        tenant_id: integration.tenant_id,
        channel: targetChannel,
        public_config: (integration.public_config as Record<string, unknown> | null) || {},
      };

      const [commentResult, dmResult, followerResult] = await Promise.all([
        processMetaCommentWebhook({
          admin,
          integration: integrationCtx,
          secrets,
          payload: singleEntryPayload,
        }).catch(() => ({ commentsProcessed: 0, actionsSent: 0 })),
        processMetaDirectMessageWebhook({
          admin,
          integration: integrationCtx,
          secrets,
          payload: singleEntryPayload,
        }).catch(() => ({ messagesProcessed: 0, repliesSent: 0 })),
        processMetaFollowerWebhook({
          admin,
          integration: integrationCtx,
          secrets,
          payload: singleEntryPayload,
        }).catch(() => ({ followersProcessed: 0, actionsSent: 0 })),
      ]);

      commentsProcessed += commentResult.commentsProcessed;
      messagesProcessed += dmResult.messagesProcessed;
      followersProcessed += followerResult.followersProcessed;

      if (
        commentResult.commentsProcessed > 0 ||
        dmResult.messagesProcessed > 0 ||
        followerResult.followersProcessed > 0
      ) {
        await admin
          .from("channel_integrations")
          .update({
            last_synced_at: nowIso,
            status: "connected",
            last_error: null,
            updated_at: nowIso,
          })
          .eq("id", integration.id);

        await admin.from("channel_webhook_events").insert({
          organization_id: integration.organization_id,
          integration_id: integration.id,
          channel: targetChannel,
          event_type:
            dmResult.messagesProcessed > 0
              ? "social_dm_automation"
              : followerResult.followersProcessed > 0
                ? "social_follower_automation"
                : "comment_automation",
          status: "processed",
          payload_summary: { commentResult, dmResult, followerResult },
        });
        if (commentResult.commentsProcessed > 0 && dmResult.messagesProcessed === 0) {
          continue;
        }
      }

      const normalized = normalizeInboundLeadPayload(targetChannel, singleEntryPayload);
      if (!normalized) continue;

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
          channel: targetChannel,
          event_type: "lead_insert_failed",
          external_event_id: normalized.externalId,
          status: "error",
          error_message: leadErr.message,
          payload_summary: { name: normalized.name, source: normalized.source },
        });
        continue;
      }

      leadsCreated += 1;

      await admin
        .from("channel_integrations")
        .update({
          last_synced_at: nowIso,
          status: "connected",
          last_error: null,
          updated_at: nowIso,
        })
        .eq("id", integration.id);

      await admin.from("channel_webhook_events").insert({
        organization_id: integration.organization_id,
        integration_id: integration.id,
        channel: targetChannel,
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
    }
  }

  return NextResponse.json(
    {
      received: true,
      channel: targetChannel,
      matchedIntegrations,
      commentsProcessed,
      messagesProcessed,
      followersProcessed,
      leadsCreated,
    },
    { status: 200 }
  );
}
