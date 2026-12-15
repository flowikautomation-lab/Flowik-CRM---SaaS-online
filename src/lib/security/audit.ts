import crypto from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { redactSecrets } from "@/lib/security/crypto";

export type AuditSeverity = "info" | "warning" | "critical";
export type AuditActorType = "user" | "staff" | "system" | "webhook" | "api_key";

export interface SecurityEventInput {
  organizationId?: string | null;
  requestId?: string;
  actorUserId?: string | null;
  actorType?: AuditActorType;
  eventType: string;
  resource?: string | null;
  severity?: AuditSeverity;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}

function hashIp(ip?: string | null): string | null {
  if (!ip) return null;
  const salt = process.env.FLOWIK_BLIND_INDEX_SECRET || "flowik-ip-salt";
  return crypto.createHmac("sha256", salt).update(ip).digest("hex").slice(0, 24);
}

/**
 * Emits a structured, redacted JSON security log and persists an append-only row
 * into `public.security_events` (12-month retention).
 */
export async function emitSecurityEvent(input: SecurityEventInput): Promise<void> {
  const requestId = input.requestId || crypto.randomUUID();
  const severity: AuditSeverity = input.severity || "info";
  const redactedMetadata = redactSecrets(input.metadata || {});
  const ipHash = hashIp(input.ipAddress);

  const structuredLog = {
    ts: new Date().toISOString(),
    service: "flowik-crm",
    request_id: requestId,
    organization_id: input.organizationId ?? null,
    actor_user_id: input.actorUserId ?? null,
    actor_type: input.actorType ?? "user",
    event_type: input.eventType,
    resource: input.resource ?? null,
    severity,
    ip_hash: ipHash,
    metadata: redactedMetadata,
  };

  if (severity === "critical") {
    console.error(JSON.stringify(structuredLog));
  } else if (severity === "warning") {
    console.warn(JSON.stringify(structuredLog));
  } else {
    console.info(JSON.stringify(structuredLog));
  }

  try {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.from("security_events").insert({
        organization_id: input.organizationId ?? null,
        request_id: requestId,
        actor_user_id: input.actorUserId ?? null,
        actor_type: input.actorType ?? "user",
        event_type: input.eventType,
        resource: input.resource ?? null,
        severity,
        ip_hash: ipHash,
        metadata: redactedMetadata,
      });
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        request_id: requestId,
        event_type: "security_event_persist_failed",
        error: err instanceof Error ? err.message : "unknown",
      })
    );
  }

  if (severity === "critical") {
    await dispatchSecurityAlert(structuredLog).catch(() => undefined);
  }
}

/**
 * Forwards critical security & operational anomalies (401/403/429 spikes, mass auth failures,
 * LLM spend anomalies, WAHA session drops, backup failures) to n8n / alerting webhook with HMAC.
 */
export async function dispatchSecurityAlert(payload: Record<string, unknown>): Promise<boolean> {
  const alertWebhookUrl = process.env.N8N_ALERT_WEBHOOK_URL;
  if (!alertWebhookUrl || process.env.NODE_ENV === "test") {
    return false;
  }

  const body = JSON.stringify(redactSecrets(payload));
  const secret = process.env.N8N_WEBHOOK_HMAC_SECRET || process.env.FLOWIK_INTERNAL_DISPATCH_SECRET || "";
  const signature = secret
    ? crypto.createHmac("sha256", secret).update(body).digest("hex")
    : "";

  const res = await fetch(alertWebhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(signature ? { "x-flowik-signature": `sha256=${signature}` } : {}),
    },
    body,
    cache: "no-store",
  });

  return res.ok;
}
