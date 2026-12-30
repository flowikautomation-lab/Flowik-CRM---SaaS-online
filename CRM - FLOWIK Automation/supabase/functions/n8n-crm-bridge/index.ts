import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  handleIngest,
  handleConsolidateInbound,
  handleOutbound,
  handleErrorLog,
  handleForwardWahaToN8n,
  handleSendWahaText,
  handleTranscribeAudio,
  json,
  eqConst,
} from "./handlers.ts";
import { handleDispatchFollowups } from "./followup-dispatch.ts";

async function verifyCallerIsProjectServiceRole(
  supabaseUrl: string,
  token: string
): Promise<boolean> {
  if (!supabaseUrl || !token) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(
      `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/admin/users?page=1&per_page=1`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: token,
        },
        signal: controller.signal,
      }
    );
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-flowik-bridge-secret, senha",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const expected = Deno.env.get("N8N_BRIDGE_SECRET") || Deno.env.get("N8N_WEBHOOK_SECRET") || "";
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!expected && !serviceRoleKey) {
    return json({ ok: false, error: "N8N_BRIDGE_SECRET not configured" }, 503);
  }

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const action = typeof b.action === "string" ? b.action.trim() : "";
  const provided = req.headers.get("x-flowik-bridge-secret") || req.headers.get("senha") || "";
  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const isBridgeAuthed = Boolean(provided && expected && eqConst(provided, expected));

  if (!isBridgeAuthed) {
    if (
      action !== "forward_waha_to_n8n" &&
      action !== "transcribe_audio" &&
      action !== "send_waha_text"
    ) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }
    const isServiceRoleAuthed =
      Boolean(bearerToken && serviceRoleKey && eqConst(bearerToken, serviceRoleKey)) ||
      (await verifyCallerIsProjectServiceRole(url, bearerToken));
    if (!isServiceRoleAuthed) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }
  }

  try {
    if (action === "ping") {
      return json({ ok: true, service: "n8n-crm-bridge" }, 200);
    }
    if (action === "forward_waha_to_n8n") {
      return await handleForwardWahaToN8n(b);
    }
    if (action === "send_waha_text") {
      return await handleSendWahaText(b);
    }

    if (!url || !serviceRoleKey) return json({ ok: false, error: "supabase_env_missing" }, 503);

    const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    if (action === "ingest_inbound") return await handleIngest(admin, b);
    if (action === "consolidate_inbound") return await handleConsolidateInbound(admin, b);
    if (action === "record_outbound") return await handleOutbound(admin, b);
    if (action === "record_error" || action === "log_workflow_error") return await handleErrorLog(admin, b);
    if (action === "dispatch_followups") return await handleDispatchFollowups(admin);
    if (action === "transcribe_audio") return await handleTranscribeAudio(admin, b);
    return json({ ok: false, error: `unsupported_action:${action}` }, 400);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "internal_error" }, 500);
  }
});
