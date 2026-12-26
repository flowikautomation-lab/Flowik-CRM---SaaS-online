import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { processStripeEvent } from "./handlers.ts";

const MAX_REPLAY_AGE_SECONDS = 300;

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function decodeBase64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

async function verifyStripeSignature(
  rawBody: string,
  sigHeader: string,
  secret: string
): Promise<{ valid: boolean; reason?: string }> {
  const parts = sigHeader.split(",").map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith("t="));
  const v1Sigs = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));

  if (!timestampPart || v1Sigs.length === 0) {
    return { valid: false, reason: "Missing t= or v1= in stripe-signature header." };
  }

  const ts = Number(timestampPart.slice(2));
  if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > MAX_REPLAY_AGE_SECONDS) {
    return { valid: false, reason: "Stripe webhook timestamp outside replay window (300s)." };
  }

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signedPayload = `${ts}.${rawBody}`;
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(signedPayload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const matched = v1Sigs.some((sig) => timingSafeEqualStr(sig.toLowerCase(), expectedHex));
  return matched ? { valid: true } : { valid: false, reason: "Stripe HMAC-SHA256 mismatch." };
}

function jsonResp(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResp({ error: "method_not_allowed" }, 405);
  }

  const bridgeSecret = Deno.env.get("N8N_BRIDGE_SECRET") ?? "";
  const suppliedSecret =
    req.headers.get("x-flowik-bridge-secret") ??
    req.headers.get("senha") ??
    req.headers.get("x-n8n-bridge-secret") ??
    "";

  if (!bridgeSecret) {
    return jsonResp({ error: "bridge_secret_not_configured" }, 503);
  }
  if (!suppliedSecret || !timingSafeEqualStr(suppliedSecret, bridgeSecret)) {
    return jsonResp({ error: "unauthorized_bridge" }, 401);
  }

  const stripeWebhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  if (!stripeWebhookSecret) {
    return jsonResp({ error: "stripe_webhook_secret_not_configured" }, 503);
  }

  let envelope: { rawBodyBase64?: string; rawBody?: string; stripeSignature?: string; source?: string };
  try {
    envelope = await req.json();
  } catch {
    return jsonResp({ error: "invalid_json_body" }, 400);
  }

  const stripeSignature = String(envelope.stripeSignature ?? "").trim();
  const rawBody = envelope.rawBodyBase64
    ? decodeBase64ToUtf8(envelope.rawBodyBase64)
    : typeof envelope.rawBody === "string"
      ? envelope.rawBody
      : "";

  if (!stripeSignature || !rawBody) {
    return jsonResp({ error: "missing_raw_body_or_signature" }, 400);
  }

  const sigCheck = await verifyStripeSignature(rawBody, stripeSignature, stripeWebhookSecret);
  if (!sigCheck.valid) {
    return jsonResp(
      { error: "invalid_stripe_signature", message: sigCheck.reason ?? "Signature failed." },
      401
    );
  }

  let stripeEvent: Record<string, unknown>;
  try {
    stripeEvent = JSON.parse(rawBody);
  } catch {
    return jsonResp({ error: "invalid_stripe_event_json" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const result = await processStripeEvent(admin, stripeEvent, envelope.source ?? "n8n");
    return jsonResp(result, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "stripe_sync_failed";
    return jsonResp({ error: "stripe_sync_failed", message }, 500);
  }
});
