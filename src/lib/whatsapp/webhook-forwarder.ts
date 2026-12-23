import crypto from "crypto";
import { readServerEnv } from "@/lib/env";
import { redactSecrets } from "@/lib/security/crypto";
import { assertSafeExternalUrl } from "@/lib/security/validation";

export interface ForwardMeta {
  workspaceId: string;
  sessionId: string;
  requestId: string;
}

export interface ForwardResult {
  ok: boolean;
  status?: number;
  via: "direct" | "bridge_relay" | "none";
  reason?: string;
}

const FORWARD_TIMEOUT_MS = 8_000;

function resolveTargetUrl(): string | null {
  const explicit = readServerEnv("N8N_WAHA_INBOUND_WEBHOOK_URL")?.trim();
  if (explicit) return explicit;

  const base = readServerEnv("N8N_WEBHOOK_BASE_URL")?.trim().replace(/\/+$/, "");
  if (base) return `${base}/waha-inbound`;

  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function relayViaBridgeFunction(params: {
  targetUrl: string;
  sanitizedPayload: unknown;
  signature: string;
  meta: ForwardMeta;
}): Promise<ForwardResult> {
  const supabaseUrl = (
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") || process.env.NEXT_PUBLIC_SUPABASE_URL
  )
    ?.trim()
    .replace(/\/+$/, "");
  const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return {
      ok: false,
      via: "bridge_relay",
      reason: "bridge_relay_env_missing",
    };
  }

  try {
    const relayUrl = assertSafeExternalUrl(`${supabaseUrl}/functions/v1/n8n-crm-bridge`);
    const relayBody = JSON.stringify({
      action: "forward_waha_to_n8n",
      targetUrl: params.targetUrl,
      payload: params.sanitizedPayload,
      requestId: params.meta.requestId,
      signature: params.signature ? `sha256=${params.signature}` : "",
    });

    const relayRes = await fetchWithTimeout(
      relayUrl.toString(),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
        },
        body: relayBody,
      },
      FORWARD_TIMEOUT_MS
    );

    if (relayRes.ok) {
      return { ok: true, status: relayRes.status, via: "bridge_relay" };
    }

    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "flowik-crm",
        request_id: params.meta.requestId,
        event_type: "waha_n8n_bridge_relay_failed",
        status: relayRes.status,
        workspace_id: params.meta.workspaceId,
        session_id: params.meta.sessionId,
      })
    );
    return {
      ok: false,
      status: relayRes.status,
      via: "bridge_relay",
      reason: "bridge_relay_failed",
    };
  } catch {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "flowik-crm",
        request_id: params.meta.requestId,
        event_type: "waha_n8n_bridge_relay_error",
        workspace_id: params.meta.workspaceId,
        session_id: params.meta.sessionId,
      })
    );
    return {
      ok: false,
      via: "bridge_relay",
      reason: "bridge_relay_error",
    };
  }
}

/**
 * Forwards normalized inbound WAHA message events to n8n asynchronously
 * with HMAC-SHA256 signature, bridge header auth, automatic bridge relay fallback
 * on 401/403, and SSRF validation.
 * Never exposes WAHA or n8n secrets or throws into the webhook acknowledgement path.
 */
export async function forwardWahaMessageToN8nDetailed(
  payload: Record<string, unknown>,
  meta: ForwardMeta
): Promise<ForwardResult> {
  if (process.env.NODE_ENV === "test") {
    return { ok: false, via: "none", reason: "test_env" };
  }

  const rawTarget = resolveTargetUrl();
  if (!rawTarget) {
    return { ok: false, via: "none", reason: "no_target_url" };
  }

  try {
    const targetUrl = assertSafeExternalUrl(rawTarget);
    const sanitizedPayload = redactSecrets({
      event: payload.event,
      ...(typeof payload.session === "string" && payload.session
        ? { session: payload.session }
        : {}),
      id: payload.id ?? null,
      payload: payload.payload ?? {},
      flowik: {
        workspace_id: meta.workspaceId,
        session_id: meta.sessionId,
        request_id: meta.requestId,
      },
    });

    const body = JSON.stringify(sanitizedPayload);
    const secret =
      readServerEnv("N8N_WEBHOOK_HMAC_SECRET")?.trim() ||
      readServerEnv("N8N_WEBHOOK_SECRET")?.trim() ||
      "";
    const signature = secret
      ? crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex")
      : "";
    const bridgeSecret =
      readServerEnv("N8N_BRIDGE_SECRET")?.trim() ||
      readServerEnv("N8N_WEBHOOK_SECRET")?.trim() ||
      "";

    const res = await fetchWithTimeout(
      targetUrl.toString(),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-flowik-request-id": meta.requestId,
          ...(signature ? { "x-flowik-signature": `sha256=${signature}` } : {}),
          ...(bridgeSecret
            ? { "x-flowik-bridge-secret": bridgeSecret, senha: bridgeSecret }
            : {}),
        },
        body,
      },
      FORWARD_TIMEOUT_MS
    );

    if (res.ok) {
      return { ok: true, status: res.status, via: "direct" };
    }

    if (res.status === 401 || res.status === 403 || res.status >= 500) {
      return await relayViaBridgeFunction({
        targetUrl: targetUrl.toString(),
        sanitizedPayload,
        signature,
        meta,
      });
    }

    const reason =
      res.status >= 300 && res.status < 400 ? "direct_redirect" : "direct_http_error";
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "flowik-crm",
        request_id: meta.requestId,
        event_type: "waha_n8n_forward_failed",
        status: res.status,
        reason,
        workspace_id: meta.workspaceId,
        session_id: meta.sessionId,
      })
    );
    return { ok: false, status: res.status, via: "direct", reason };
  } catch {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "flowik-crm",
        request_id: meta.requestId,
        event_type: "waha_n8n_forward_error",
        workspace_id: meta.workspaceId,
        session_id: meta.sessionId,
      })
    );
    return { ok: false, via: "direct", reason: "direct_fetch_error" };
  }
}

export async function forwardWahaMessageToN8n(
  payload: Record<string, unknown>,
  meta: ForwardMeta
): Promise<boolean> {
  return (await forwardWahaMessageToN8nDetailed(payload, meta)).ok;
}
