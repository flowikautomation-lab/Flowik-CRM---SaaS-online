import crypto from "crypto";
import { readServerEnv } from "@/lib/env";
import { redactSecrets } from "@/lib/security/crypto";
import { assertSafeExternalUrl } from "@/lib/security/validation";

export interface ForwardMeta {
  workspaceId: string;
  sessionId: string;
  requestId: string;
}

const FORWARD_TIMEOUT_MS = 4_000;

function resolveTargetUrl(): string | null {
  const explicit = readServerEnv("N8N_WAHA_INBOUND_WEBHOOK_URL")?.trim();
  if (explicit) return explicit;

  const base = readServerEnv("N8N_WEBHOOK_BASE_URL")?.trim().replace(/\/+$/, "");
  if (base) return `${base}/waha-inbound`;

  return null;
}

/**
 * Forwards normalized inbound WAHA message events to n8n asynchronously
 * with HMAC-SHA256 signature and SSRF validation.
 * Never exposes WAHA secrets or throws into the webhook acknowledgement path.
 */
export async function forwardWahaMessageToN8n(
  payload: Record<string, unknown>,
  meta: ForwardMeta
): Promise<boolean> {
  if (process.env.NODE_ENV === "test") {
    return false;
  }

  const rawTarget = resolveTargetUrl();
  if (!rawTarget) {
    return false;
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
    const secret = readServerEnv("N8N_WEBHOOK_HMAC_SECRET")?.trim() || "";
    const signature = secret
      ? crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex")
      : "";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FORWARD_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(targetUrl.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-flowik-request-id": meta.requestId,
          ...(signature ? { "x-flowik-signature": `sha256=${signature}` } : {}),
        },
        body,
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if ((res.status >= 300 && res.status < 400) || !res.ok) {
      console.warn(
        JSON.stringify({
          ts: new Date().toISOString(),
          service: "flowik-crm",
          request_id: meta.requestId,
          event_type: "waha_n8n_forward_failed",
          status: res.status,
          workspace_id: meta.workspaceId,
          session_id: meta.sessionId,
        })
      );
      return false;
    }

    return true;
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
    return false;
  }
}
