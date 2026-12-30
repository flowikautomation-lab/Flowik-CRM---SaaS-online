import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PrintButton } from "./PrintButton";
import { CopyPixButton } from "./CopyPixButton";

export const dynamic = "force-dynamic";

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

  // If URL matches a tenant's configured custom_route_prefix directly, render their latest
  // proposal or a clean branded showcase so the direct card link never 404s.
  if (!proposal) {
    const { data: ownerTenant } = await admin
      .from("tenants")
      .select("id, nome, business_address, payment_settings, proposal_settings")
      .filter("proposal_settings->>custom_route_prefix", "ilike", lowerToken)
      .limit(1)
      .maybeSingle();

    if (!ownerTenant) notFound();

    const { data: latest } = await admin
      .from("proposals")
      .select("*")
      .eq("tenant_id", ownerTenant.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latest) {
      proposal = latest;
    } else {
      const pSet = (ownerTenant.proposal_settings as Record<string, unknown>) || {};
      const paySet = (ownerTenant.payment_settings as Record<string, unknown>) || {};
      const primaryColor = String(pSet.primary_color || "#0D0D12");
      const accentColor = String(pSet.accent_color || "#2563EB");
      const bgColor = String(pSet.bg_color || "#f4f6f8");
      const companyName = String(pSet.company_name || ownerTenant.nome || "Empresa");
      const sellerName = pSet.seller_name ? String(pSet.seller_name) : null;
      const logoUrl = pSet.logo_url ? String(pSet.logo_url) : null;
      const footerText = pSet.footer_text ? String(pSet.footer_text) : "Gerado com Flowik CRM";
      const defaultNotes = pSet.default_notes ? String(pSet.default_notes) : "";
      const pixKey = paySet.pix_key ? String(paySet.pix_key) : null;
      const pixType = paySet.pix_key_type ? String(paySet.pix_key_type) : "Pix";
      const pixHolder = paySet.pix_holder_name ? String(paySet.pix_holder_name) : null;

      return (
        <main className="min-h-screen py-10 px-4" style={{ backgroundColor: bgColor }}>
          <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
            <header className="px-8 py-7 text-white flex items-center gap-4" style={{ backgroundColor: primaryColor }}>
              {logoUrl && (
                <img src={logoUrl} alt={companyName} className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0" />
              )}
              <div>
                <p className="text-xs uppercase tracking-widest opacity-70">Proposta Comercial</p>
                <h1 className="text-2xl font-bold mt-0.5">{companyName}</h1>
                {sellerName && <p className="text-sm opacity-85">Consultor: {sellerName}</p>}
              </div>
            </header>
            <section className="px-8 py-8 text-sm text-zinc-600 space-y-4">
              <p>Este é o endereço oficial de propostas comerciais de <strong className="text-zinc-900">{companyName}</strong>. Assim que uma proposta for gerada para você, todos os itens e valores aparecerão aqui.</p>
              {pixKey && (
                <div className="p-4 rounded-xl border border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase" style={{ color: accentColor }}>
                      Pix ({pixType}){pixHolder ? ` | ${pixHolder}` : ""}
                    </p>
                    <p className="text-sm font-semibold text-zinc-900 break-all">{pixKey}</p>
                  </div>
                  <CopyPixButton value={pixKey} />
                </div>
              )}
              {defaultNotes && (
                <div className="pt-3 border-t border-zinc-200 whitespace-pre-wrap text-xs text-zinc-600">
                  {defaultNotes}
                </div>
              )}
            </section>
            <footer className="px-8 py-4 text-center text-xs text-zinc-400 border-t border-zinc-200">
              {footerText}{ownerTenant.business_address ? ` | ${ownerTenant.business_address}` : ""}
            </footer>
          </div>
        </main>
      );
    }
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
  const sellerName = (liveProposalSettings.seller_name ? String(liveProposalSettings.seller_name) : null) || savedBranding.seller_name || null;
  const logoUrl = (liveProposalSettings.logo_url ? String(liveProposalSettings.logo_url) : null) || savedBranding.logo_url || null;
  const footerText = (liveProposalSettings.footer_text ? String(liveProposalSettings.footer_text) : null) || savedBranding.footer_text || "Gerado com Flowik CRM";
  const showDiscount = proposal.allow_discount !== false && Number(proposal.desconto) > 0;
  const notesToShow = proposal.observacoes || (liveProposalSettings.default_notes ? String(liveProposalSettings.default_notes) : "");

  const items = (Array.isArray(proposal.items) ? proposal.items : []) as ProposalItem[];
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
              <span className="tabular-nums">{fmt(proposal.subtotal)}</span>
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
              <span className="tabular-nums">{fmt(proposal.total)}</span>
            </div>
          </div>
        </section>

        {(pix.pix_key || pix.pix_link || (pix.accepted_methods && pix.accepted_methods.length > 0)) && (
          <section className="mx-8 mb-6 p-5 rounded-xl border border-zinc-200 bg-zinc-50 space-y-3">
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

            {pix.pix_link && (
              <a
                href={pix.pix_link}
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

        {notesToShow && (
          <section className="px-8 py-5 bg-zinc-50 border-t border-zinc-200 text-sm text-zinc-700 whitespace-pre-wrap">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-1.5">
              Condições e observações
            </p>
            {notesToShow}
          </section>
        )}

        <footer className="px-8 py-4 text-center text-xs text-zinc-400 border-t border-zinc-200">
          {footerText}
          {tenant?.business_address ? ` | ${tenant.business_address}` : ""}
        </footer>
      </div>
    </main>
  );
}
