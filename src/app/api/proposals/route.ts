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
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";

const itemSchema = z.object({
  nome: z.string().trim().min(1).max(160),
  descricao: z.string().max(400).optional(),
  quantidade: z.number().positive().max(10_000),
  preco_unitario: z.number().nonnegative().max(10_000_000),
});

const createSchema = z.object({
  tenantId: z.string().uuid(),
  contactId: z.string().uuid(),
  titulo: z.string().trim().min(2).max(160),
  observacoes: z.string().max(2000).optional(),
  validadeDias: z.number().int().min(1).max(90).optional(),
  allowDiscount: z.boolean().optional(),
  desconto: z.number().nonnegative().default(0),
  customSlug: z.string().max(80).optional(),
  items: z.array(itemSchema).min(1).max(40),
  sendViaWhatsapp: z.boolean().default(false),
});

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/_/g, "")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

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
    .select("id, public_token, custom_slug, titulo, total, status, view_count, viewed_at, sent_at, created_at, contact_id, allow_discount")
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (/^[0-9a-f-]{36}$/i.test(contactId)) q = q.eq("contact_id", contactId);

  const { data } = await q;
  return NextResponse.json({ ok: true, proposals: data || [] });
}

export async function POST(req: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const bridgeHeader = req.headers.get("x-flowik-bridge-secret") || "";
  const expectedBridge =
    readServerEnv("N8N_BRIDGE_SECRET") ||
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET") ||
    readServerEnv("N8N_WEBHOOK_SECRET") ||
    "";
  const isBridgeCall = Boolean(expectedBridge && bridgeHeader && bridgeHeader === expectedBridge);

  if (!isBridgeCall && !verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }

  let userId: string | null = null;
  if (!isBridgeCall) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    userId = user.id;
  }

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados da proposta inválidos." }, { status: 400 });

  const d = parsed.data;
  if (!isBridgeCall && userId) {
    const [{ data: member }, { data: profile }] = await Promise.all([
      admin.from("tenant_members").select("ativo").eq("tenant_id", d.tenantId).eq("user_id", userId).maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", userId).maybeSingle(),
    ]);
    if (!profile?.is_super_admin && (!member || member.ativo === false)) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
    }
  }

  const { data: tenant } = await admin
    .from("tenants")
    .select("nome, organization_id, business_address, payment_settings, proposal_settings, plano, is_custom_plan")
    .eq("id", d.tenantId)
    .maybeSingle();

  const pSettings = ((tenant?.proposal_settings as Record<string, unknown>) || {});
  const paySettings = ((tenant?.payment_settings as Record<string, unknown>) || {});

  const allowDiscount =
    typeof d.allowDiscount === "boolean"
      ? d.allowDiscount
      : pSettings.allow_discount !== false;
  const effectiveDiscount = allowDiscount ? Math.max(0, d.desconto || 0) : 0;
  const validityDays = d.validadeDias ?? Number(pSettings.validity_days || 7);

  const subtotal = d.items.reduce((sum, it) => sum + it.quantidade * it.preco_unitario, 0);
  const total = Math.max(0, subtotal - effectiveDiscount);
  const publicToken = crypto.randomBytes(14).toString("hex");

  let customSlug: string | null = null;
  if (d.customSlug?.trim()) {
    customSlug = sanitizeSlug(d.customSlug.trim());
    if (customSlug) {
      const [{ data: slugOwnerTenant }, { data: slugOwnerProp }] = await Promise.all([
        admin
          .from("tenants")
          .select("id")
          .neq("id", d.tenantId)
          .filter("proposal_settings->>custom_route_prefix", "ilike", customSlug)
          .limit(1)
          .maybeSingle(),
        admin
          .from("proposals")
          .select("id")
          .neq("tenant_id", d.tenantId)
          .eq("custom_slug", customSlug)
          .limit(1)
          .maybeSingle(),
      ]);
      if (slugOwnerTenant || slugOwnerProp) {
        return NextResponse.json(
          { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
          { status: 409 }
        );
      }
    }
  } else if (typeof pSettings.custom_route_prefix === "string" && pSettings.custom_route_prefix.trim()) {
    const basePrefix = sanitizeSlug(pSettings.custom_route_prefix).slice(0, 25);
    customSlug = `${basePrefix}-${publicToken.slice(0, 6)}`;
  }

  const branding = {
    seller_name: String(pSettings.seller_name || "").trim() || null,
    company_name: String(pSettings.company_name || tenant?.nome || "").trim() || null,
    logo_url: String(pSettings.logo_url || "").trim() || null,
    primary_color: String(pSettings.primary_color || "#0D0D12"),
    accent_color: String(pSettings.accent_color || "#2563EB"),
    bg_color: String(pSettings.bg_color || "#f4f6f8"),
    footer_text: String(pSettings.footer_text || "").trim() || null,
  };

  const pixSnapshot = {
    pix_key: String(paySettings.pix_key || "").trim() || null,
    pix_key_type: String(paySettings.pix_key_type || "aleatoria"),
    pix_holder_name: String(paySettings.pix_holder_name || "").trim() || null,
    pix_link: String(paySettings.pix_link || "").trim() || null,
    accepted_methods: Array.isArray(paySettings.accepted_methods) ? paySettings.accepted_methods : [],
    payment_notes: String(paySettings.payment_notes || "").trim() || null,
  };

  const nowIso = new Date().toISOString();
  const { data: proposal, error } = await admin
    .from("proposals")
    .insert({
      tenant_id: d.tenantId,
      contact_id: d.contactId,
      created_by: userId,
      public_token: publicToken,
      custom_slug: customSlug || null,
      titulo: d.titulo,
      observacoes: d.observacoes || String(pSettings.default_notes || "").trim() || null,
      validade_dias: validityDays,
      allow_discount: allowDiscount,
      items: d.items,
      subtotal,
      desconto: effectiveDiscount,
      total,
      branding,
      pix_snapshot: pixSnapshot,
      status: d.sendViaWhatsapp ? "sent" : "draft",
      sent_at: d.sendViaWhatsapp ? nowIso : null,
    })
    .select("*")
    .single();

  if (error || !proposal) {
    return NextResponse.json({ error: "Erro ao salvar proposta (verifique se a rota personalizada já existe)." }, { status: 500 });
  }

  const appOrigin = resolvePublicAppOrigin(req.nextUrl.origin).replace(/\/+$/, "");
  const routeKey = proposal.custom_slug || publicToken;
  const publicUrl = `${appOrigin}/p/${routeKey}`;

  let whatsappSent = false;
  let contactNameForActivity = "Lead";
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
    if (contact?.nome) contactNameForActivity = String(contact.nome).trim();
    else if (contact?.telefone) contactNameForActivity = String(contact.telefone).trim();

    const activeSess = (sessions || []).find(
      (s) => s.connection_status === "connected" || String(s.status || "").toUpperCase() === "WORKING"
    );
    const totalFormatted = total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    if (contact && activeSess) {
      const cfg = getWahaRuntimeConfig(req.nextUrl.origin);
      const headers: Record<string, string> = { "Content-Type": "application/json", ...buildCfAccessHeaders(cfg) };
      if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;
      const firstName = String(contact.nome || "").trim().split(/\s+/)[0] || "Olá";
      const pixLine = pixSnapshot.pix_key
        ? `\n\nPix (${pixSnapshot.pix_key_type}): ${pixSnapshot.pix_key}`
        : pixSnapshot.pix_link
          ? `\n\nLink de pagamento Pix: ${pixSnapshot.pix_link}`
          : "";
      const msgText = `${firstName}, preparei a sua proposta *${d.titulo}* no valor de *${totalFormatted}*.${pixLine}\n\nAcesse para visualizar ou salvar em PDF:\n${publicUrl}`;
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
          remetente: isBridgeCall ? "ia" : "humano",
          tipo: "texto",
          conteudo: msgText,
          ack_status: "sent",
          origem_evento: "proposta",
          enviada_em: nowIso,
        });
      }
    }

    // Create Activities card so a human tracks & confirms payment for every sent proposal (skip on trial)
    if (tenant?.organization_id && !tenant.is_custom_plan) {
      let isTrialWorkspace = false;
      try {
        const [{ data: orgRow }, { data: subRow }] = await Promise.all([
          admin
            .from("organizations")
            .select("owner_id")
            .eq("id", tenant.organization_id)
            .maybeSingle(),
          admin
            .from("subscriptions")
            .select("status")
            .or(`tenant_id.eq.${d.tenantId},organization_id.eq.${tenant.organization_id}`)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
        let isSuperAdmin = false;
        if (orgRow?.owner_id) {
          const { data: ownerProf } = await admin
            .from("profiles")
            .select("is_super_admin")
            .eq("id", orgRow.owner_id)
            .maybeSingle();
          isSuperAdmin = Boolean(ownerProf?.is_super_admin);
        }
        const subStatus = String(subRow?.status || "").toLowerCase().trim();
        isTrialWorkspace =
          !isSuperAdmin &&
          subStatus !== "active" &&
          (subStatus === "trialing" ||
            subStatus === "trial" ||
            String(tenant.plano || "").toLowerCase().trim() === "trial");
      } catch {
        isTrialWorkspace = false;
      }

      if (!isTrialWorkspace) {
        const activityTitle = `Confirmar pagamento da proposta - ${contactNameForActivity}`;
        const { data: existingOpen } = await admin
          .from("activities")
          .select("id")
          .eq("tenant_id", d.tenantId)
          .eq("contact_id", d.contactId)
          .eq("completed", false)
          .eq("title", activityTitle)
          .limit(1)
          .maybeSingle();

        if (!existingOpen) {
          await admin.from("activities").insert({
            organization_id: tenant.organization_id,
            tenant_id: d.tenantId,
            contact_id: d.contactId,
            activity_type: "transbordo_ajuda",
            transbordo_tipo: "ajuda",
            title: activityTitle,
            description: `Proposta "${d.titulo}" (${totalFormatted}) enviada ao lead.\nLink: ${publicUrl}\nConfirme o recebimento do pagamento quando o cliente concluir para retomar o atendimento da IA.`,
            motivo_ia: "Proposta comercial enviada. Aguardando confirmação de pagamento.",
            completed: false,
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true, proposal, publicUrl, whatsappSent });
}
