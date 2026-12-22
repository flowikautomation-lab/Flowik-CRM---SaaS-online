import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { handleIngest, handleOutbound, handleErrorLog, json, eqConst } from "./handlers.ts";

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
  if (!expected) return json({ ok: false, error: "N8N_BRIDGE_SECRET not configured" }, 503);

  const provided = req.headers.get("x-flowik-bridge-secret") || req.headers.get("senha") || "";
  if (!provided || !eqConst(provided, expected)) return json({ ok: false, error: "unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) return json({ ok: false, error: "supabase_env_missing" }, 503);

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const action = typeof b.action === "string" ? b.action.trim() : "";
  try {
    if (action === "ingest_inbound") return await handleIngest(admin, b);
    if (action === "record_outbound") return await handleOutbound(admin, b);
    if (action === "record_error" || action === "log_workflow_error") return await handleErrorLog(admin, b);
    return json({ ok: false, error: `unsupported_action:${action}` }, 400);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "internal_error" }, 500);
  }
});
