import { notFound } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PrintButton } from "./PrintButton";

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
  if (!token || !/^[0-9a-f]{24,64}$/i.test(token)) {
    notFound();
  }

  const admin = createSupabaseAdminClient();
  if (!admin) notFound();

  const { data: proposal } = await admin
    .from("proposals")
    .select("id, tenant_id, contact_id, titulo, observacoes, validade_dias, items, subtotal, desconto, total, status, view_count, viewed_at, created_at")
    .eq("public_token", token)
    .maybeSingle();

  if (!proposal) notFound();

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
    admin.from("tenants").select("nome, business_address, google_maps_url").eq("id", proposal.tenant_id).maybeSingle(),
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

  const items = (Array.isArray(proposal.items) ? proposal.items : []) as ProposalItem[];
  const fmt = (v: number) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  return (
    <main className="min-h-screen bg-[#f4f6f8] py-10 px-4 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden print:shadow-none print:border-none">
        <header className="px-8 py-7 bg-zinc-950 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-zinc-400">Proposta Comercial</p>
            <h1 className="text-2xl font-bold mt-1">{proposal.titulo}</h1>
            <p className="text-sm text-zinc-300 mt-1">{tenant?.nome || "Empresa"}</p>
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
            {Number(proposal.desconto) > 0 && (
              <div className="flex justify-between w-64 text-emerald-700">
                <span>Desconto</span>
                <span className="tabular-nums">- {fmt(proposal.desconto)}</span>
              </div>
            )}
            <div className="flex justify-between w-64 pt-2 border-t border-zinc-200 text-lg font-bold text-zinc-950">
              <span>Total</span>
              <span className="tabular-nums">{fmt(proposal.total)}</span>
            </div>
          </div>
        </section>

        {proposal.observacoes && (
          <section className="px-8 py-5 bg-zinc-50 border-t border-zinc-200 text-sm text-zinc-700 whitespace-pre-wrap">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-1.5">
              Condições e observações
            </p>
            {proposal.observacoes}
          </section>
        )}

        <footer className="px-8 py-4 text-center text-xs text-zinc-400 border-t border-zinc-200">
          Gerado com Flowik CRM {tenant?.business_address ? `| ${tenant.business_address}` : ""}
        </footer>
      </div>
    </main>
  );
}
