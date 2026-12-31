import crypto from "crypto";
import { after, NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { wahaWebhookSchema } from "@/lib/security/validation";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/session";
import { mapWahaStatusToManagedStatus } from "@/lib/whatsapp/types";
import { forwardWahaMessageToN8nDetailed } from "@/lib/whatsapp/webhook-forwarder";
import { ingestWahaInboundMessage } from "@/lib/whatsapp/inbound-ingest";
import { runDirectAiReplyFallback } from "@/lib/whatsapp/ai-fallback";
import { isSuperAdminWhatsAppSender } from "@/lib/whatsapp/super-admin-sender";
import {
  isUninformedContactOrNumber,
  isVerificationCodeOrSystemMessage,
} from "@/lib/whatsapp/inbound-safety";
import {
  computeTimeToConnectMs,
  recordWebhookFailureAndCheckAlert,
} from "@/lib/whatsapp/observability";
import {
  createSupabaseWhatsAppRepository,
  extractWahaPhoneLast4,
  getWhatsAppSessionRepository,
  hasSecretInQueryParams,
  jsonNoStore,
  verifyWahaWebhookSignature,
} from "@/lib/whatsapp/session-service";

const MAX_REPLAY_AGE_SECONDS = 300;

function parseTimestampSeconds(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  // Convert milliseconds to seconds when needed
  return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
}

/**
 * High-throughput WAHA webhook ingestion (< 1s ack + idempotent async queue).
 * Security controls:
 *   - Rejects secrets passed in URL query parameters
 *   - Validates HMAC signature in constant time (supports x-waha-signature SHA-256
 *     and native WAHA x-webhook-hmac + x-webhook-hmac-algorithm SHA-512/SHA-256)
 *   - Enforces timestamp replay tolerance (300s)
 *   - Confirms session belongs to a registered workspace before accepting
 *   - Updates status strictly via least-privilege DB RPC
 *   - Never logs or returns WAHA session names, keys, or URLs
 */
export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);

  async function trackWebhookFailure(reason: string, organizationId?: string | null) {
    const spike = recordWebhookFailureAndCheckAlert({ scope: "waha_webhook" });
    if (spike.shouldAlert) {
      await emitSecurityEvent({
        organizationId: organizationId ?? null,
        requestId,
        actorType: "webhook",
        eventType: "waha_webhook_failure_spike",
        resource: "api:webhooks:waha",
        severity: "critical",
        ipAddress,
        metadata: { failureCount: spike.count, latestReason: reason },
      });
    }
  }

  if (hasSecretInQueryParams(req.nextUrl)) {
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "waha_webhook_secret_in_url_rejected",
      resource: "api:webhooks:waha",
      severity: "warning",
      ipAddress,
    });
    await trackWebhookFailure("secret_in_url");
    return jsonNoStore(
      { error: "Secrets must not be passed in URL query parameters." },
      { status: 400 }
    );
  }

  const webhookSecret = readServerEnv("WAHA_WEBHOOK_HMAC_SECRET")?.trim();
  if (!webhookSecret) {
    return jsonNoStore(
      { error: "Webhook verification secret is not configured." },
      { status: 503 }
    );
  }

  const tsHeader = req.headers.get("x-waha-timestamp") || req.headers.get("x-webhook-timestamp");
  if (tsHeader) {
    const tsSec = parseTimestampSeconds(tsHeader);
    if (tsSec === null || Math.abs(Math.floor(Date.now() / 1000) - tsSec) > MAX_REPLAY_AGE_SECONDS) {
      await emitSecurityEvent({
        requestId,
        actorType: "webhook",
        eventType: "waha_webhook_replay_rejected",
        resource: "api:webhooks:waha",
        severity: "warning",
        ipAddress,
      });
      await trackWebhookFailure("replay_rejected_header");
      return jsonNoStore({ error: "Stale webhook timestamp." }, { status: 400 });
    }
  }

  const rawBody = await req.text();
  const nativeHmac = req.headers.get("x-webhook-hmac");
  const nativeAlg = req.headers.get("x-webhook-hmac-algorithm");
  const customSig = req.headers.get("x-waha-signature");

  const validSignature = nativeHmac
    ? verifyWahaWebhookSignature({
        rawBody,
        signatureHeader: nativeHmac,
        algorithmHeader: nativeAlg,
        secret: webhookSecret,
        defaultAlgorithm: "sha512",
      })
    : verifyWahaWebhookSignature({
        rawBody,
        signatureHeader: customSig,
        secret: webhookSecret,
        defaultAlgorithm: "sha256",
      });

  if (!validSignature) {
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "waha_webhook_invalid_signature",
      resource: "api:webhooks:waha",
      severity: "critical",
      ipAddress,
    });
    await trackWebhookFailure("invalid_signature");
    return jsonNoStore({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return jsonNoStore({ error: "Malformed JSON." }, { status: 400 });
  }

  const parsed = wahaWebhookSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return jsonNoStore(
      { error: "Invalid webhook structure." },
      { status: 400 }
    );
  }

  // Fallback replay check from payload timestamp when header timestamp is absent
  if (!tsHeader && "timestamp" in parsed.data && parsed.data.timestamp !== undefined) {
    const payloadTs = parseTimestampSeconds(parsed.data.timestamp);
    if (
      payloadTs !== null &&
      Math.abs(Math.floor(Date.now() / 1000) - payloadTs) > MAX_REPLAY_AGE_SECONDS
    ) {
      await emitSecurityEvent({
        requestId,
        actorType: "webhook",
        eventType: "waha_webhook_replay_rejected",
        resource: "api:webhooks:waha",
        severity: "warning",
        ipAddress,
      });
      await trackWebhookFailure("replay_rejected_payload");
      return jsonNoStore({ error: "Stale webhook timestamp." }, { status: 400 });
    }
  }

  // Hash session identifier before placing in rate-limit bucket key
  const sessionBucketHash = crypto
    .createHash("sha256")
    .update(parsed.data.session)
    .digest("hex")
    .slice(0, 16);

  const rl = await checkRateLimit("webhook", `waha:${sessionBucketHash}`);
  if (!rl.allowed) {
    const res = buildRateLimitResponse(rl, "Webhook rate limit exceeded.");
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.headers.set("Pragma", "no-cache");
    res.headers.set("X-Content-Type-Options", "nosniff");
    return res;
  }

  const repoOverride = getWhatsAppSessionRepository();
  const repo = repoOverride ?? (() => {
    const admin = createSupabaseAdminClient();
    return admin ? createSupabaseWhatsAppRepository(admin) : null;
  })();

  if (!repo) {
    return jsonNoStore({ error: "Database unavailable." }, { status: 503 });
  }

  // Confirm session belongs to a known workspace before accepting
  const waSession = await repo.findSessionByWahaName(parsed.data.session);
  if (!waSession || !waSession.workspace_id) {
    await emitSecurityEvent({
      requestId,
      actorType: "webhook",
      eventType: "waha_webhook_unknown_session",
      resource: "api:webhooks:waha",
      severity: "warning",
      ipAddress,
      metadata: { event: parsed.data.event, sessionHash: sessionBucketHash },
    });
    await trackWebhookFailure("unknown_session");
    return jsonNoStore({ error: "Unknown session." }, { status: 404 });
  }

  const idempotencyKey =
    req.headers.get("x-webhook-request-id")?.trim() ||
    parsed.data.id ||
    crypto.createHash("sha256").update(`${waSession.id}:${rawBody}`).digest("hex");

  let enqueueResult: { duplicate: boolean };
  try {
    enqueueResult = await repo.enqueueWebhookEvent({
      workspaceId: waSession.workspace_id,
      idempotencyKey,
      payload: parsed.data,
    });
  } catch {
    await emitSecurityEvent({
      organizationId: waSession.workspace_id,
      requestId,
      actorType: "webhook",
      eventType: "waha_webhook_enqueue_failed",
      resource: "api:webhooks:waha",
      severity: "warning",
      ipAddress,
      metadata: { sessionId: waSession.id },
    });
    await trackWebhookFailure("enqueue_failed", waSession.workspace_id);
    return jsonNoStore({ error: "Failed to enqueue webhook." }, { status: 500 });
  }

  if (enqueueResult.duplicate) {
    return jsonNoStore({ accepted: true, duplicate: true }, { status: 202 });
  }

  // Process session.status transitions immediately via least-privilege RPC
  if (parsed.data.event === "session.status") {
    const mappedStatus = mapWahaStatusToManagedStatus(parsed.data.payload?.status);
    const phoneLast4 = extractWahaPhoneLast4(parsed.data.payload);

    await repo.updateStatusViaRpc({
      wahaSessionName: waSession.waha_session_name,
      status: mappedStatus,
      phoneLast4,
    });

    if (mappedStatus === "connected") {
      const timeToConnectMs = computeTimeToConnectMs({
        startedAtIso: waSession.risk_ack_at ?? waSession.created_at,
      });
      await repo.syncChannelIntegrationStatus({
        workspaceId: waSession.workspace_id,
        tenantId: waSession.tenant_id,
        status: "connected",
      });
      await emitSecurityEvent({
        organizationId: waSession.workspace_id,
        requestId,
        actorType: "webhook",
        eventType: "whatsapp_session_connected",
        resource: "api:webhooks:waha",
        severity: "info",
        ipAddress,
        metadata: {
          sessionId: waSession.id,
          phoneLast4,
          ...(timeToConnectMs !== null ? { timeToConnectMs } : {}),
        },
      });
    } else if (mappedStatus === "failed") {
      await repo.syncChannelIntegrationStatus({
        workspaceId: waSession.workspace_id,
        tenantId: waSession.tenant_id,
        status: "error",
      });
      await emitSecurityEvent({
        organizationId: waSession.workspace_id,
        requestId,
        actorType: "webhook",
        eventType: "whatsapp_session_failed",
        resource: "api:webhooks:waha",
        severity: "critical",
        ipAddress,
        metadata: { sessionId: waSession.id },
      });
    } else if (mappedStatus === "disconnected") {
      const unexpectedDrop = waSession.connection_status === "connected";
      await repo.syncChannelIntegrationStatus({
        workspaceId: waSession.workspace_id,
        tenantId: waSession.tenant_id,
        status: "disconnected",
      });
      await emitSecurityEvent({
        organizationId: waSession.workspace_id,
        requestId,
        actorType: "webhook",
        eventType: "whatsapp_session_disconnected",
        resource: "api:webhooks:waha",
        severity: unexpectedDrop ? "critical" : "warning",
        ipAddress,
        metadata: {
          sessionId: waSession.id,
          ...(unexpectedDrop ? { unexpectedDrop: true } : {}),
        },
      });
    }
  }

  // Persist WhatsApp read/delivery acknowledgements (✓ sent, ✓✓ delivered, ✓✓ blue read)
  if (parsed.data.event === "message.ack") {
    const supaAdmin = createSupabaseAdminClient();
    if (supaAdmin && waSession.tenant_id) {
      try {
        const ackPayload = (parsed.data.payload || {}) as Record<string, unknown>;
        const rawAck = Number(ackPayload.ack);
        const ackName = String(ackPayload.ackName || "").toUpperCase();
        let nextAck: "pending" | "sent" | "delivered" | "read" | "failed" | null = null;
        if (ackName === "READ" || ackName === "PLAYED" || rawAck >= 3) nextAck = "read";
        else if (ackName === "DEVICE" || rawAck === 2) nextAck = "delivered";
        else if (ackName === "SERVER" || rawAck === 1) nextAck = "sent";
        else if (ackName === "ERROR" || rawAck < 0) nextAck = "failed";
        else if (ackName === "PENDING" || rawAck === 0) nextAck = "pending";

        if (nextAck) {
          const msgIdRaw = ackPayload.id;
          const externalId =
            typeof msgIdRaw === "string"
              ? msgIdRaw
              : msgIdRaw && typeof msgIdRaw === "object"
                ? String((msgIdRaw as Record<string, unknown>)._serialized || (msgIdRaw as Record<string, unknown>).id || "")
                : "";

          let updatedCount = 0;
          if (externalId) {
            const { data: updatedRows } = await supaAdmin
              .from("messages")
              .update({ ack_status: nextAck })
              .eq("tenant_id", waSession.tenant_id)
              .eq("external_id", externalId)
              .eq("direcao", "out")
              .select("id");
            updatedCount = updatedRows?.length || 0;
          }

          if (updatedCount === 0 && (nextAck === "delivered" || nextAck === "read")) {
            const targetJid = String(ackPayload.to || ackPayload.chatId || ackPayload.from || "");
            const digits = targetJid.split("@")[0].split(":")[0].replace(/\D/g, "");
            if (digits.length >= 8) {
              const suffix = digits.slice(-8);
              const { data: contacts } = await supaAdmin
                .from("contacts")
                .select("id, telefone, chat_id")
                .eq("tenant_id", waSession.tenant_id)
                .or(`telefone.ilike.%${suffix}%,chat_id.ilike.%${suffix}%`)
                .limit(3);
              const matched = contacts?.[0];
              if (matched?.id) {
                const { data: lastOut } = await supaAdmin
                  .from("messages")
                  .select("id, ack_status")
                  .eq("tenant_id", waSession.tenant_id)
                  .eq("contact_id", matched.id)
                  .eq("direcao", "out")
                  .order("enviada_em", { ascending: false })
                  .limit(5);
                const toUpdate = (lastOut || [])
                  .filter((m) => m.ack_status !== "read")
                  .map((m) => m.id);
                if (toUpdate.length > 0) {
                  await supaAdmin
                    .from("messages")
                    .update({ ack_status: nextAck })
                    .eq("tenant_id", waSession.tenant_id)
                    .in("id", toUpdate);
                }
              }
            }
          }
        }
      } catch {
        // Non-blocking ACK sync
      }
    }
    return jsonNoStore({ accepted: true, event: "message.ack", requestId }, { status: 202 });
  }

  // Schedule direct DB ingestion + async forwarding & onboarding milestone without blocking < 1s ack
  if (parsed.data.event === "message" || parsed.data.event === "message.any") {
    const forwardMeta = {
      workspaceId: waSession.workspace_id,
      sessionId: waSession.id,
      requestId,
    };
    const asyncWork = async () => {
      const supaAdmin = createSupabaseAdminClient();

      // Persist inbound message directly in Postgres so Inbox + Notifications update even if n8n fails/lags
      let ingestedContactId: string | null = null;
      if (supaAdmin) {
        try {
          const ingRes = await ingestWahaInboundMessage({
            admin: supaAdmin,
            sessionName: waSession.waha_session_name,
            tenantId: waSession.tenant_id,
            eventData: parsed.data as Record<string, unknown>,
          });
          ingestedContactId = ingRes.contactId;
        } catch {
          // Non-blocking: forwarder still runs
        }
      }

      // Independent opt-out ("SAIR") & reply cancellation (does not depend on n8n)
      try {
        const msgPayload = (parsed.data as { payload?: Record<string, unknown> }).payload;
        if (waSession.tenant_id && msgPayload && !msgPayload.fromMe) {
          const rawFrom = String(msgPayload.from || "").trim();
          const digits = rawFrom.replace(/@.*$/, "").replace(/\D/g, "");
          const e164 = digits ? `+${digits}` : "";
          const bodyText = String(msgPayload.body || "").trim();
          const isOptOut =
            /^\s*(sair|stop|parar|descadastrar|cancelar|remover)\s*[.!]?\s*$/i.test(bodyText) ||
            /\b(n[aã]o\s+quero\s+mais\s+receber|pode\s+me\s+remover|tire\s+meu\s+n[uú]mero)\b/i.test(
              bodyText
            );
          if (supaAdmin && e164) {
            if (isOptOut) {
              await supaAdmin
                .from("opt_outs")
                .upsert(
                  { tenant_id: waSession.tenant_id, telefone: e164, motivo: bodyText.slice(0, 120) },
                  { onConflict: "tenant_id,telefone" }
                );
              await supaAdmin
                .from("outreach_queue")
                .update({ status: "opt_out", last_error: "opt_out" })
                .eq("tenant_id", waSession.tenant_id)
                .eq("telefone", e164)
                .eq("status", "pendente");
              await supaAdmin
                .from("prospects")
                .update({ status: "opt_out" })
                .eq("tenant_id", waSession.tenant_id)
                .eq("telefone", e164);
            } else {
              await supaAdmin
                .from("outreach_queue")
                .update({ status: "respondeu", last_error: "lead_respondeu" })
                .eq("tenant_id", waSession.tenant_id)
                .eq("telefone", e164)
                .eq("status", "pendente");
              await supaAdmin
                .from("prospects")
                .update({ status: "respondeu" })
                .eq("tenant_id", waSession.tenant_id)
                .eq("telefone", e164);
            }
          }
        }
      } catch {
        // Non-blocking
      }

      // Super Admin sender barrier: keep the welcome message visible in the customer's Inbox,
      // but never trigger automatic AI replies to messages sent from the Super Admin's WhatsApp.
      try {
        const msgPayload = (parsed.data as { payload?: Record<string, unknown> }).payload;
        if (supaAdmin && msgPayload && !msgPayload.fromMe) {
          const dataObj = msgPayload._data as { key?: { remoteJidAlt?: string; participantAlt?: string } } | undefined;
          const isSuperAdminSender = await isSuperAdminWhatsAppSender(supaAdmin, [
            typeof msgPayload.from === "string" ? msgPayload.from : null,
            typeof msgPayload.author === "string" ? msgPayload.author : null,
            dataObj?.key?.remoteJidAlt ?? null,
            dataObj?.key?.participantAlt ?? null,
          ]);
          if (isSuperAdminSender) {
            await emitSecurityEvent({
              organizationId: waSession.workspace_id,
              requestId,
              actorType: "webhook",
              eventType: "waha_super_admin_sender_ai_skipped",
              resource: "api:webhooks:waha",
              severity: "info",
              ipAddress,
              metadata: { sessionId: waSession.id },
            });
            return;
          }

          // Security guard: never let AI answer "não informado", system OTP numbers, or verification codes
          const pushName =
            typeof (msgPayload._data as { notifyName?: unknown } | undefined)?.notifyName === "string"
              ? String((msgPayload._data as { notifyName?: unknown }).notifyName)
              : typeof msgPayload.pushName === "string"
                ? msgPayload.pushName
                : null;
          const bodyText = typeof msgPayload.body === "string" ? msgPayload.body : "";
          const fromJid = typeof msgPayload.from === "string" ? msgPayload.from : null;
          const altJid = dataObj?.key?.remoteJidAlt ?? dataObj?.key?.participantAlt ?? null;
          let existingContactName: string | null = null;
          if (ingestedContactId) {
            const { data: cRow } = await supaAdmin
              .from("contacts")
              .select("nome")
              .eq("id", ingestedContactId)
              .eq("tenant_id", waSession.tenant_id)
              .maybeSingle();
            existingContactName = cRow?.nome ? String(cRow.nome) : null;
          }
          if (
            isUninformedContactOrNumber({
              contactName: existingContactName,
              pushName,
              phone: altJid || fromJid,
              chatId: fromJid,
            }) ||
            isVerificationCodeOrSystemMessage(bodyText)
          ) {
            await emitSecurityEvent({
              organizationId: waSession.workspace_id,
              requestId,
              actorType: "webhook",
              eventType: "waha_unsafe_or_otp_ai_skipped",
              resource: "api:webhooks:waha",
              severity: "info",
              ipAddress,
              metadata: { sessionId: waSession.id, contactId: ingestedContactId ?? null },
            });
            return;
          }
        }
      } catch {
        // Fail open to normal processing only if check errors unexpectedly
      }

      const [fwdSettled] = await Promise.allSettled([
        forwardWahaMessageToN8nDetailed(parsed.data as Record<string, unknown>, forwardMeta),
        repo.recordFirstRealLeadMilestone({
          workspaceId: waSession.workspace_id!,
          tenantId: waSession.tenant_id,
        }),
      ]);

      if (fwdSettled.status === "fulfilled") {
        const fwdResult = fwdSettled.value;
        if (!fwdResult.ok && fwdResult.reason !== "test_env") {
          await emitSecurityEvent({
            organizationId: waSession.workspace_id,
            requestId,
            actorType: "webhook",
            eventType: "waha_n8n_forward_failed",
            resource: "api:webhooks:waha",
            severity: "warning",
            ipAddress,
            metadata: {
              sessionId: waSession.id,
              status: fwdResult.status ?? null,
              via: fwdResult.via,
              reason: fwdResult.reason ?? null,
            },
          });

          // Resilient fallback: reply directly via LLM + WAHA so leads are never left unanswered
          if (supaAdmin && ingestedContactId) {
            try {
              const fbRes = await runDirectAiReplyFallback({
                admin: supaAdmin,
                tenantId: waSession.tenant_id,
                sessionName: waSession.waha_session_name,
                contactId: ingestedContactId,
                eventData: parsed.data as Record<string, unknown>,
              });
              if (fbRes.handled) {
                await emitSecurityEvent({
                  organizationId: waSession.workspace_id,
                  requestId,
                  actorType: "webhook",
                  eventType: "waha_ai_fallback_used",
                  resource: "api:webhooks:waha",
                  severity: "info",
                  ipAddress,
                  metadata: {
                    sessionId: waSession.id,
                    provider: fbRes.provider ?? "unknown",
                    sent: Boolean(fbRes.sent),
                  },
                });
              }
            } catch {
              // Never break webhook lifecycle
            }
          }
        }
      }
    };

    try {
      after(asyncWork);
    } catch {
      // Outside Next.js request context (e.g., unit tests): run fire-and-forget
      void asyncWork().catch(() => undefined);
    }
  }

  return jsonNoStore({ accepted: true, queued: true, requestId }, { status: 202 });
}
