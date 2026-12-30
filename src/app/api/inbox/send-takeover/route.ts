import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { readServerEnv } from "@/lib/env";

const bodySchema = z.object({
  tenantId: z.string().uuid(),
  contactId: z.string().uuid(),
  messageOverride: z.string().max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-flowik-bridge-secret") || "";
  const expected =
    readServerEnv("N8N_BRIDGE_SECRET") ||
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET") ||
    readServerEnv("N8N_WEBHOOK_SECRET") ||
    "";
  if (!expected || !secret || secret !== expected) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const { tenantId, contactId, messageOverride } = parsed.data;

  const [{ data: hc }, { data: contact }, { data: sessions }] = await Promise.all([
    admin
      .from("human_takeover_config")
      .select("mensagem, ativo")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("contacts")
      .select("id, chat_id, telefone")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("whatsapp_sessions")
      .select("waha_session_name, session_name, status, connection_status")
      .eq("tenant_id", tenantId)
      .order("atualizado_em", { ascending: false })
      .limit(3),
  ]);

  if (hc && hc.ativo === false) {
    return NextResponse.json({ ok: true, sent: false, reason: "takeover_disabled" });
  }

  const msgText = (
    messageOverride?.trim() ||
    hc?.mensagem?.trim() ||
    "Estou transferindo você para um atendente humano. Aguarde um momento."
  ).slice(0, 2000);

  if (!contact || !msgText) {
    return NextResponse.json({ ok: true, sent: false, reason: "missing_contact_or_message" });
  }

  const activeSess = (sessions || []).find(
    (s) =>
      s.connection_status === "connected" ||
      String(s.status || "").toUpperCase() === "WORKING" ||
      String(s.status || "").toUpperCase() === "CONNECTED"
  );
  if (!activeSess) {
    return NextResponse.json({ ok: true, sent: false, reason: "no_active_session" });
  }

  const cfg = getWahaRuntimeConfig(req.nextUrl.origin);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...buildCfAccessHeaders(cfg),
  };
  if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;

  const res = await fetch(
    assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendText`, cfg.baseUrl).toString(),
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        session: activeSess.waha_session_name || activeSess.session_name,
        chatId: resolveWahaOutboundChatId(contact.chat_id, contact.telefone),
        text: msgText,
      }),
      signal: AbortSignal.timeout(10_000),
    }
  ).catch(() => null);

  const sent = Boolean(res?.ok);
  if (sent) {
    await admin.from("messages").insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "ia",
      tipo: "texto",
      conteudo: msgText,
      ack_status: "sent",
      origem_evento: "transbordo_humano",
      enviada_em: new Date().toISOString(),
    });
  }

  return NextResponse.json({ ok: true, sent });
}
