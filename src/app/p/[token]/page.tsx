import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PrintButton } from "./PrintButton";
import { CopyPixButton } from "./CopyPixButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

function sanitizeSafeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    return null;
  }
  return null;
}

function sanitizeSafeImgSrc(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return sanitizeSafeHref(trimmed);
}

interface ProposalItem {
  nome: string;
  descricao?: string;
  quantidade: number;
  preco_unitario: number;
}

export default async function PublicProposalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || !/^[a-z0-9-]{4,80}$/i.test(token)) {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  if (!admin) notFound();

  const { data: byToken } = await admin
    .from("proposals")
    .select("*")
    .eq("public_token", token)
    .maybeSingle();

  const lowerToken = token.toLowerCase();
  let proposal =
    byToken ||
    (
      await admin
        .from("proposals")
        .select("*")
        .eq("custom_slug", lowerToken)
        .maybeSingle()
    ).data;

  // Security: if URL matches a tenant's predictable custom_route_prefix directly, NEVER expose
  // a customer's real proposal, PII, or real Pix key, and never mutate view/reminder state.
  // Render a realistic DEMONSTRATIVO sample proposal using only fictional data + live tenant branding.
  if (!proposal) {
    const { data: ownerTenant } = await admin
      .from("tenants")
      .select("id, nome, business_address, proposal_settings")
      .filter("proposal_settings->>custom_route_prefix", "ilike", lowerToken)
      .limit(1)
      .maybeSingle();

    if (!ownerTenant) notFound();

    const pSet = (ownerTenant.proposal_settings as Record<string, unknown>) || {};
    const primaryColor = String(pSet.primary_color || "#0D0D12");
    const accentColor = String(pSet.accent_color || "#2563EB");
    const bgColor = String(pSet.bg_color || "#f4f6f8");
    const companyName = String(pSet.company_name || ownerTenant.nome || "Sua Empresa");
    const companyCnpj = pSet.company_cnpj ? String(pSet.company_cnpj) : null;
    const proposalTitle = pSet.proposal_title ? String(pSet.proposal_title) : "Proposta Demonstrativa";
    const showSignature = Boolean(pSet.show_signature);
    const paymentSize = pSet.payment_size === "compact" ? "compact" : pSet.payment_size === "large" ? "large" : "normal";
    const demoPayPad = paymentSize === "compact" ? "p-3 space-y-2 text-xs" : paymentSize === "large" ? "p-7 space-y-4 text-base" : "p-5 space-y-2.5 text-sm";
    const configuredServices = Array.isArray(pSet.service_items)
      ? (pSet.service_items as Array<{ nome: string; descricao?: string; valor: number }>)
      : [];
    const configuredClauses = Array.isArray(pSet.clauses) ? (pSet.clauses as string[]) : [];
    const sellerName = pSet.seller_name ? String(pSet.seller_name) : "Consultor Exemplo";
    const logoUrl = sanitizeSafeImgSrc(pSet.logo_url ? String(pSet.logo_url) : null);
    const footerText = pSet.footer_text ? String(pSet.footer_text) : "Gerado com Flowik CRM";
    const validityDays = Number(pSet.validity_days || 7);
    const allowDiscount = pSet.allow_discount !== false;
    const defaultNotes = pSet.default_notes
      ? String(pSet.default_notes)
      : "Condições ilustrativas: pagamento em até 3x ou à vista via Pix. Este documento é apenas uma demonstração visual da sua proposta.";

    const demoItems: ProposalItem[] = [
      {
        nome: "Produto ou Serviço Exemplo 1",
        descricao: "Descrição demonstrativa do escopo entregue ao cliente.",
        quantidade: 1,
        preco_unitario: 1200,
      },
      {
        nome: "Produto ou Serviço Exemplo 2",
        descricao: "Item adicional ilustrativo para visualizar a tabela completa.",
        quantidade: 2,
        preco_unitario: 450,
      },
      ...configuredServices.map((svc) => ({
        nome: svc.nome || "Serviço / Mão de obra",
        descricao: svc.descricao || "",
        quantidade: 1,
        preco_unitario: Number(svc.valor) || 0,
      })),
    ];
    const demoSubtotal = demoItems.reduce((acc, it) => acc + it.quantidade * it.preco_unitario, 0);
    const demoDiscount = allowDiscount ? 100 : 0;
    const demoTotal = demoSubtotal - demoDiscount;
    const fmtDemo = (v: number) =>
      Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    return (
      <main className="relative min-h-screen py-10 px-4 overflow-hidden" style={{ backgroundColor: bgColor }}>
        {/* Marcas d'água DEMONSTRATIVO em toda a tela */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 z-50 overflow-hidden"
        >
          <div className="absolute -inset-[40%] grid grid-cols-3 sm:grid-cols-4 gap-y-24 gap-x-10 -rotate-24 opacity-[0.11]">
            {Array.from({ length: 32 }).map((_, i) => (
              <span
                key={i}
                className="text-2xl sm:text-4xl font-black tracking-[0.22em] text-zinc-900 text-center whitespace-nowrap"
              >
                DEMONSTRATIVO
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-10 max-w-3xl mx-auto mb-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-800">
          PROPOSTA DEMONSTRATIVA (dados fictícios) — links reais de clientes usam endereço único e privado.
        </div>

        <div className="relative z-10 max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
          <header
            className="px-8 py-7 text-white flex flex-wrap items-center justify-between gap-4"
            style={{ backgroundColor: primaryColor }}
          >
            <div className="flex items-center gap-4 min-w-0">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt={companyName}
                  className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-widest opacity-70">Proposta Comercial · Exemplo</p>
                <h1 className="text-xl sm:text-2xl font-bold mt-0.5 break-words leading-tight">{proposalTitle}</h1>
                <p className="text-sm opacity-85 mt-0.5">
                  {companyName}{companyCnpj ? ` | CNPJ/CPF: ${companyCnpj}` : ""} | Consultor: {sellerName}
                </p>
              </div>
            </div>
            <PrintButton />
          </header>

          <section className="px-8 py-6 border-b border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-zinc-500 text-xs uppercase tracking-wide">Cliente</p>
              <p className="font-semibold text-zinc-900 mt-0.5">Cliente Exemplo Ltda</p>
              <p className="text-zinc-600 text-xs">Empresa demonstrativa</p>
            </div>
            <div>
              <p className="text-zinc-500 text-xs uppercase tracking-wide">Emitida em</p>
              <p className="font-semibold text-zinc-900 mt-0.5">
                {new Date().toLocaleDateString("pt-BR")}
              </p>
            </div>
            <div>
              <p className="text-zinc-500 text-xs uppercase tracking-wide">Validade</p>
              <p className="font-semibold text-zinc-900 mt-0.5">{validityDays} dias</p>
            </div>
          </section>

          <section className="px-8 py-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="pb-2.5">Item</th>
                  <th className="pb-2.5 text-center w-20">Qtd</th>
                  <th className="pb-2.5 text-right w-32">Unitário</th>
                  <th className="pb-2.5 text-right w-32">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {demoItems.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-3.5 pr-4">
                      <p className="font-medium text-zinc-900">{it.nome}</p>
                      {it.descricao && <p className="text-xs text-zinc-500 mt-0.5">{it.descricao}</p>}
                    </td>
                    <td className="py-3.5 text-center text-zinc-700 tabular-nums">{it.quantidade}</td>
                    <td className="py-3.5 text-right text-zinc-700 tabular-nums">{fmtDemo(it.preco_unitario)}</td>
                    <td className="py-3.5 text-right font-semibold text-zinc-900 tabular-nums">
                      {fmtDemo(it.quantidade * it.preco_unitario)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 pt-5 border-t border-zinc-200 flex flex-col items-end gap-1.5 text-sm">
              <div className="flex justify-between w-64 text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{fmtDemo(demoSubtotal)}</span>
              </div>
              {allowDiscount && (
                <div className="flex justify-between w-64 text-emerald-700">
                  <span>Desconto (exemplo)</span>
                  <span className="tabular-nums">- {fmtDemo(demoDiscount)}</span>
                </div>
              )}
              <div
                className="flex justify-between w-64 pt-2 border-t border-zinc-200 text-lg font-bold"
                style={{ color: primaryColor }}
              >
                <span>Total</span>
                <span className="tabular-nums">{fmtDemo(demoTotal)}</span>
              </div>
            </div>
          </section>

          <section className={`mx-8 mb-6 ${demoPayPad} rounded-xl border border-zinc-200 bg-zinc-50`}>
            <p className="text-xs font-bold uppercase tracking-wide" style={{ color: accentColor }}>
              Pagamento via Pix (Demonstrativo)
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-lg px-4 py-3">
              <div>
                <p className="text-[11px] text-zinc-500">Chave Pix de exemplo (oculta nesta vitrine pública)</p>
                <p className="text-sm font-semibold text-zinc-900 font-mono">00000000-exemplo-pix</p>
              </div>
            </div>
          </section>

          <section className="px-8 py-5 bg-zinc-50 border-t border-zinc-200 text-sm text-zinc-700 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Condições e observações
            </p>
            <p className="whitespace-pre-wrap">{defaultNotes}</p>
            {configuredClauses.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-zinc-200">
                <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-600">Cláusulas contratuais</p>
                <ol className="list-decimal pl-5 space-y-1 text-xs text-zinc-700">
                  {configuredClauses.map((cl, idx) => (
                    <li key={idx} className="whitespace-pre-wrap">{cl}</li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          {showSignature && (
            <section className="px-8 py-8 border-t border-zinc-200 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6">
                <div className="text-center">
                  <div className="border-t border-zinc-400 pt-2">
                    <p className="text-xs font-semibold text-zinc-800">{companyName}</p>
                    <p className="text-[11px] text-zinc-500">{companyCnpj ? `CNPJ/CPF: ${companyCnpj}` : "CPF / CNPJ"}</p>
                  </div>
                </div>
                <div className="text-center">
                  <div className="border-t border-zinc-400 pt-2">
                    <p className="text-xs font-semibold text-zinc-800">Contratante / Cliente</p>
                    <p className="text-[11px] text-zinc-500">Assinatura e CPF / CNPJ</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          <div className="px-8 py-3 bg-amber-50 border-t border-amber-200 text-[10.5px] leading-relaxed text-amber-900">
            <strong>Aviso Legal:</strong> Os valores, serviços, cláusulas, condições e assinaturas apresentados neste documento são de responsabilidade exclusiva do emissor ({companyName}). A plataforma Flowik CRM atua apenas como ferramenta tecnológica e não possui responsabilidade jurídica sobre o conteúdo ou contrato firmado entre as partes.
          </div>

          <footer className="px-8 py-4 text-center text-xs text-zinc-400 border-t border-zinc-200">
            {footerText}{ownerTenant.business_address ? ` | ${ownerTenant.business_address}` : ""}
          </footer>
        </div>
      </main>
    );
  }

  const nowIso = new Date().toISOString();
  const isFirstView = !proposal.viewed_at;

  await admin
    .from("proposals")
    .update({
      viewed_at: proposal.viewed_at || nowIso,
      view_count: (proposal.view_count || 0) + 1,
      status: proposal.status === "accepted" ? "accepted" : "viewed",
      updated_at: nowIso,
    })
    .eq("id", proposal.id);

  const [{ data: tenant }, { data: contact }] = await Promise.all([
    admin
      .from("tenants")
      .select("nome, business_address, google_maps_url, proposal_settings, payment_settings")
      .eq("id", proposal.tenant_id)
      .maybeSingle(),
    admin.from("contacts").select("nome, empresa").eq("id", proposal.contact_id).maybeSingle(),
  ]);

  if (isFirstView) {
    await admin.from("reminders").insert({
      tenant_id: proposal.tenant_id,
      contact_id: proposal.contact_id,
      titulo: `Proposta visualizada: ${proposal.titulo}`,
      conteudo: `${contact?.nome || "O lead"} acabou de abrir a proposta "${proposal.titulo}". Aproveite para fazer contato agora!`,
      cor: "verde",
      lembrar_em: nowIso,
      origem: "ia",
      tipo: "geral",
      concluido: false,
    });
  }

  const savedBranding = ((proposal.branding as Record<string, string | null>) || {});
  const liveProposalSettings = ((tenant?.proposal_settings as Record<string, unknown>) || {});
  const livePaymentSettings = ((tenant?.payment_settings as Record<string, unknown>) || {});
  const pixSnapshot = ((proposal.pix_snapshot as {
    pix_key?: string | null;
    pix_key_type?: string | null;
    pix_holder_name?: string | null;
    pix_link?: string | null;
    accepted_methods?: string[];
    payment_notes?: string | null;
  }) || {});

  const pix = {
    pix_key: (livePaymentSettings.pix_key as string | null) || pixSnapshot.pix_key || null,
    pix_key_type: (livePaymentSettings.pix_key_type as string | null) || pixSnapshot.pix_key_type || null,
    pix_holder_name: (livePaymentSettings.pix_holder_name as string | null) || pixSnapshot.pix_holder_name || null,
    pix_link: (livePaymentSettings.pix_link as string | null) || pixSnapshot.pix_link || null,
    accepted_methods: Array.isArray(livePaymentSettings.accepted_methods) && livePaymentSettings.accepted_methods.length > 0
      ? (livePaymentSettings.accepted_methods as string[])
      : (pixSnapshot.accepted_methods || []),
    payment_notes: (livePaymentSettings.payment_notes as string | null) || pixSnapshot.payment_notes || null,
  };

  const primaryColor = String(liveProposalSettings.primary_color || savedBranding.primary_color || "#0D0D12");
  const accentColor = String(liveProposalSettings.accent_color || savedBranding.accent_color || "#2563EB");
  const bgColor = String(liveProposalSettings.bg_color || savedBranding.bg_color || "#f4f6f8");
  const companyName = String(liveProposalSettings.company_name || savedBranding.company_name || tenant?.nome || "Empresa");
  const companyCnpj = liveProposalSettings.company_cnpj ? String(liveProposalSettings.company_cnpj) : null;
  const companyAddress = liveProposalSettings.company_address ? String(liveProposalSettings.company_address) : tenant?.business_address || null;
  const sellerName = (liveProposalSettings.seller_name ? String(liveProposalSettings.seller_name) : null) || savedBranding.seller_name || null;
  const logoUrl = sanitizeSafeImgSrc((liveProposalSettings.logo_url ? String(liveProposalSettings.logo_url) : null) || savedBranding.logo_url || null);
  const safePixLink = sanitizeSafeHref(pix.pix_link);
  const footerText = (liveProposalSettings.footer_text ? String(liveProposalSettings.footer_text) : null) || savedBranding.footer_text || "Gerado com Flowik CRM";
  const showDiscount = proposal.allow_discount !== false && Number(proposal.desconto) > 0;
  const notesToShow = proposal.observacoes || (liveProposalSettings.default_notes ? String(liveProposalSettings.default_notes) : "");
  const showSignature = Boolean(liveProposalSettings.show_signature);
  const clauses = Array.isArray(liveProposalSettings.clauses)
    ? (liveProposalSettings.clauses as string[]).filter((c) => typeof c === "string" && c.trim().length > 0)
    : [];
  const configuredServices = Array.isArray(liveProposalSettings.service_items)
    ? (liveProposalSettings.service_items as Array<{ nome: string; descricao?: string; valor: number }>)
    : [];
  const paymentSize =
    liveProposalSettings.payment_size === "compact"
      ? "compact"
      : liveProposalSettings.payment_size === "large"
        ? "large"
        : "normal";
  const payPadClass =
    paymentSize === "compact"
      ? "p-3 space-y-2 text-xs"
      : paymentSize === "large"
        ? "p-7 space-y-4 text-base"
        : "p-5 space-y-3 text-sm";

  const baseItems = (Array.isArray(proposal.items) ? proposal.items : []) as ProposalItem[];
  const items: ProposalItem[] = [
    ...baseItems,
    ...configuredServices
      .filter((svc) => !baseItems.some((it) => it.nome.trim().toLowerCase() === (svc.nome || "").trim().toLowerCase()))
      .map((svc) => ({
        nome: svc.nome || "Serviço / Mão de obra",
        descricao: svc.descricao || "",
        quantidade: 1,
        preco_unitario: Number(svc.valor) || 0,
      })),
  ];
  const computedSubtotal = items.reduce((acc, it) => acc + Number(it.quantidade || 0) * Number(it.preco_unitario || 0), 0);
  const displaySubtotal = configuredServices.length > 0 ? computedSubtotal : Number(proposal.subtotal || computedSubtotal);
  const displayTotal = showDiscount
    ? Math.max(0, displaySubtotal - Number(proposal.desconto || 0))
    : displaySubtotal;
  const fmt = (v: number) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <main
      className="min-h-screen py-10 px-4 print:bg-white print:p-0"
      style={{ backgroundColor: bgColor }}
    >
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden print:shadow-none print:border-none">
        <header
          className="px-8 py-7 text-white flex flex-wrap items-center justify-between gap-4"
          style={{ backgroundColor: primaryColor }}
        >
          <div className="flex items-center gap-4 min-w-0">
            {logoUrl && (
              <img
                src={logoUrl}
                alt={companyName}
                className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-widest opacity-70">Proposta Comercial</p>
              <h1 className="text-2xl font-bold mt-0.5 truncate">{proposal.titulo}</h1>
              <p className="text-sm opacity-85 mt-0.5">
                {companyName}
                {companyCnpj ? ` | CNPJ/CPF: ${companyCnpj}` : ""}
                {sellerName ? ` | Consultor: ${sellerName}` : ""}
              </p>
            </div>
          </div>
          <PrintButton />
        </header>

        <section className="px-8 py-6 border-b border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wide">Cliente</p>
            <p className="font-semibold text-zinc-900 mt-0.5">{contact?.nome || "Cliente"}</p>
            {contact?.empresa && <p className="text-zinc-600">{contact.empresa}</p>}
          </div>
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wide">Emitida em</p>
            <p className="font-semibold text-zinc-900 mt-0.5">
              {new Date(proposal.created_at).toLocaleDateString("pt-BR")}
            </p>
          </div>
          <div>
            <p className="text-zinc-500 text-xs uppercase tracking-wide">Validade</p>
            <p className="font-semibold text-zinc-900 mt-0.5">{proposal.validade_dias} dias</p>
          </div>
        </section>

        <section className="px-8 py-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="pb-2.5">Item</th>
                <th className="pb-2.5 text-center w-20">Qtd</th>
                <th className="pb-2.5 text-right w-32">Unitário</th>
                <th className="pb-2.5 text-right w-32">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {items.map((it, idx) => (
                <tr key={idx}>
                  <td className="py-3.5 pr-4">
                    <p className="font-medium text-zinc-900">{it.nome}</p>
                    {it.descricao && <p className="text-xs text-zinc-500 mt-0.5">{it.descricao}</p>}
                  </td>
                  <td className="py-3.5 text-center text-zinc-700 tabular-nums">{it.quantidade}</td>
                  <td className="py-3.5 text-right text-zinc-700 tabular-nums">{fmt(it.preco_unitario)}</td>
                  <td className="py-3.5 text-right font-semibold text-zinc-900 tabular-nums">
                    {fmt(it.quantidade * it.preco_unitario)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 pt-5 border-t border-zinc-200 flex flex-col items-end gap-1.5 text-sm">
            <div className="flex justify-between w-64 text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{fmt(displaySubtotal)}</span>
            </div>
            {showDiscount && (
              <div className="flex justify-between w-64 text-emerald-700">
                <span>Desconto</span>
                <span className="tabular-nums">- {fmt(proposal.desconto)}</span>
              </div>
            )}
            <div
              className="flex justify-between w-64 pt-2 border-t border-zinc-200 text-lg font-bold"
              style={{ color: primaryColor }}
            >
              <span>Total</span>
              <span className="tabular-nums">{fmt(displayTotal)}</span>
            </div>
          </div>
        </section>

        {(pix.pix_key || pix.pix_link || (pix.accepted_methods && pix.accepted_methods.length > 0)) && (
          <section className={`mx-8 mb-6 ${payPadClass} rounded-xl border border-zinc-200 bg-zinc-50`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: accentColor }}>
                Pagamento via Pix e Formas Aceitas
              </p>
              {pix.accepted_methods && pix.accepted_methods.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pix.accepted_methods.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-medium text-zinc-700"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {pix.pix_key && (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-lg px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-500">
                    Chave Pix ({pix.pix_key_type || "Pix"})
                    {pix.pix_holder_name ? ` | ${pix.pix_holder_name}` : ""}
                  </p>
                  <p className="text-sm font-semibold text-zinc-900 break-all">{pix.pix_key}</p>
                </div>
                <CopyPixButton value={pix.pix_key} />
              </div>
            )}

            {safePixLink && (
              <a
                href={safePixLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                Abrir link de pagamento Pix
              </a>
            )}

            {pix.payment_notes && (
              <p className="text-xs text-zinc-600 whitespace-pre-wrap">{pix.payment_notes}</p>
            )}
          </section>
        )}

        {(notesToShow || clauses.length > 0) && (
          <section className="px-8 py-5 bg-zinc-50 border-t border-zinc-200 text-sm text-zinc-700 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Condições e observações
            </p>
            {notesToShow && <p className="whitespace-pre-wrap">{notesToShow}</p>}
            {clauses.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-zinc-200">
                <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-600">Cláusulas contratuais</p>
                <ol className="list-decimal pl-5 space-y-1 text-xs text-zinc-700">
                  {clauses.map((cl, idx) => (
                    <li key={idx} className="whitespace-pre-wrap">{cl}</li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        )}

        {showSignature && (
          <section className="px-8 py-8 border-t border-zinc-200 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6">
              <div className="text-center">
                <div className="border-t border-zinc-400 pt-2">
                  <p className="text-xs font-semibold text-zinc-800">{companyName}</p>
                  <p className="text-[11px] text-zinc-500">{companyCnpj ? `CNPJ/CPF: ${companyCnpj}` : "CPF / CNPJ"}</p>
                </div>
              </div>
              <div className="text-center">
                <div className="border-t border-zinc-400 pt-2">
                  <p className="text-xs font-semibold text-zinc-800">{contact?.nome || "Contratante / Cliente"}</p>
                  <p className="text-[11px] text-zinc-500">Assinatura e CPF / CNPJ</p>
                </div>
              </div>
            </div>
          </section>
        )}

        <div className="px-8 py-3 bg-amber-50 border-t border-amber-200 text-[10.5px] leading-relaxed text-amber-900">
          <strong>Aviso Legal:</strong> Os valores, serviços, cláusulas, condições e assinaturas apresentados neste documento são de responsabilidade jurídica exclusiva do emissor ({companyName}). A plataforma Flowik CRM atua apenas como ferramenta tecnológica e não possui vínculo ou responsabilidade jurídica sobre o negócio ou contrato firmado entre as partes.
        </div>

        <footer className="px-8 py-4 text-center text-xs text-zinc-400 border-t border-zinc-200">
          {footerText}
          {companyAddress ? ` | ${companyAddress}` : ""}
        </footer>
      </div>
    </main>
  );
}
