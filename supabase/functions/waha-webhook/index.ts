import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-webhook-secret",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const secret = req.headers.get("X-Webhook-Secret");
    if (!secret) return jsonResponse({ error: "Secret ausente" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const payload = await req.json();
    const sessionName = payload.session;
    if (!sessionName) return jsonResponse({ error: "session ausente" }, 400);

    const { data: sess } = await admin
      .from("whatsapp_sessions")
      .select("id")
      .eq("session_name", sessionName)
      .single();

    if (!sess) return jsonResponse({ error: "Sessão não encontrada" }, 404);

    const { data: sec } = await admin
      .from("whatsapp_session_secrets")
      .select("webhook_secret")
      .eq("session_id", sess.id)
      .single();

    if (!sec || !timingSafeEqualStr(sec.webhook_secret, secret)) {
      return jsonResponse({ error: "Secret inválido" }, 403);
    }

    if (payload.event === "session.status" && payload.payload) {
      const status = payload.payload.status;
      const me = payload.me || payload.payload.me;
      await admin
        .from("whatsapp_sessions")
        .update({
          status,
          numero: me?.id ? String(me.id).split("@")[0] : undefined,
          nome_perfil: me?.pushName || undefined,
        })
        .eq("id", sess.id);
    }

    // Optional forwarding of inbound WAHA message events to n8n "Agente de IA" webhook
    if (payload.event === "message") {
      const n8nWebhookUrl = Deno.env.get("N8N_WEBHOOK_URL") || "";
      const bridgeSecret = Deno.env.get("N8N_BRIDGE_SECRET") || "";
      if (n8nWebhookUrl && bridgeSecret) {
        const fwd = await fetch(n8nWebhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            senha: bridgeSecret,
          },
          body: JSON.stringify(payload),
        });
        if (!fwd.ok) {
          return jsonResponse({ ok: false, forwarded: false, status: fwd.status }, 502);
        }
        return jsonResponse({ ok: true, forwarded: true });
      }
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Erro interno" },
      500
    );
  }
});
