import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { resolvePublicAppOrigin } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";

const itemSchema = z.object({
  nome: z.string().trim().min(1).max(160),
  descricao: z.string().max(300).optional(),
  quantidade: z.number().positive().max(10_000),
  preco_unitario: z.number().nonnegative().max(10_000_000),
});

const createSchema = z.object({
  tenantId: z.string().uuid(),
  contactId: z.string().uuid(),
  titulo: z.string().trim().min(2).max(160),
  observacoes: z.string().max(2000).optional(),
  validadeDias: z.number().int().min(1).max(90).default(7),
  desconto: z.number().nonnegative().default(0),
  items: z.array(itemSchema).min(1).max(40),
  sendViaWhatsapp: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const tenantId = req.nextUrl.searchParams.get("tenantId") || "";
  const contactId = req.nextUrl.searchParams.get("contactId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) {
    return NextResponse.json({ error: "tenantId inválido." }, { status: 400 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  let q = admin
    .from("proposals")
    .select("id, public_token, titulo, total, status, view_count, viewed_at, sent_at, created_at, contact_id")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (/^[0-9a-f-]{36}$/i.test(contactId)) q = q.eq("contact_id", contactId);

  const { data } = await q;
  return NextResponse.json({ ok: true, proposals: data || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados da proposta inválidos." }, { status: 400 });

  const d = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", d.tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const subtotal = d.items.reduce((sum, it) => sum + it.quantidade * it.preco_unitario, 0);
  const total = Math.max(0, subtotal - d.desconto);
  const publicToken = crypto.randomBytes(16).toString("hex");
  const nowIso = new Date().toISOString();

  const { data: proposal, error } = await admin
    .from("proposals")
    .insert({
      tenant_id: d.tenantId,
      contact_id: d.contactId,
      created_by: user.id,
      public_token: publicToken,
      titulo: d.titulo,
      observacoes: d.observacoes || null,
      validade_dias: d.validadeDias,
      items: d.items,
      subtotal,
      desconto: d.desconto,
      total,
      status: d.sendViaWhatsapp ? "sent" : "draft",
      sent_at: d.sendViaWhatsapp ? nowIso : null,
    })
    .select("*")
    .single();

  if (error || !proposal) {
    return NextResponse.json({ error: "Erro ao salvar proposta." }, { status: 500 });
  }

  const appOrigin = resolvePublicAppOrigin(req.nextUrl.origin).replace(/\/+$/, "");
  const publicUrl = `${appOrigin}/p/${publicToken}`;

  let whatsappSent = false;
  if (d.sendViaWhatsapp) {
    const [{ data: contact }, { data: sessions }] = await Promise.all([
      admin
        .from("contacts")
        .select("nome, chat_id, telefone")
        .eq("id", d.contactId)
        .eq("tenant_id", d.tenantId)
        .maybeSingle(),
      admin
        .from("whatsapp_sessions")
        .select("waha_session_name, session_name, status, connection_status")
        .eq("tenant_id", d.tenantId)
        .order("atualizado_em", { ascending: false })
        .limit(3),
    ]);

    const activeSess = (sessions || []).find(
      (s) => s.connection_status === "connected" || String(s.status || "").toUpperCase() === "WORKING"
    );
    if (contact && activeSess) {
      const cfg = getWahaRuntimeConfig(req.nextUrl.origin);
      const headers: Record<string, string> = { "Content-Type": "application/json", ...buildCfAccessHeaders(cfg) };
      if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;
      const firstName = String(contact.nome || "").trim().split(/\s+/)[0] || "Olá";
      const totalFormatted = total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      const msgText = `${firstName}, preparei a sua proposta *${d.titulo}* no valor de *${totalFormatted}*.\n\nAcesse para visualizar ou salvar em PDF:\n${publicUrl}`;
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
      whatsappSent = Boolean(res?.ok);
      if (whatsappSent) {
        await admin.from("messages").insert({
          tenant_id: d.tenantId,
          contact_id: d.contactId,
          direcao: "out",
          remetente: "humano",
          tipo: "texto",
          conteudo: msgText,
          ack_status: "sent",
          origem_evento: "proposta",
          enviada_em: nowIso,
        });
      }
    }
  }

  return NextResponse.json({ ok: true, proposal, publicUrl, whatsappSent });
}
