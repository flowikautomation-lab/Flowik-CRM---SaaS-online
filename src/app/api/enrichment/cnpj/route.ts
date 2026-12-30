import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const bodySchema = z.object({
  tenantId: z.string().uuid(),
  contactId: z.string().uuid(),
  cnpj: z.string().min(14).max(20),
});

interface BrasilApiCnpjResponse {
  cnpj?: string;
  razao_social?: string;
  nome_fantasia?: string;
  descricao_situacao_cadastral?: string;
  cnae_fiscal_descricao?: string;
  porte?: string;
  municipio?: string;
  uf?: string;
  ddd_telefone_1?: string;
  email?: string;
  capital_social?: number;
  data_inicio_atividade?: string;
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe um CNPJ válido (14 dígitos)." }, { status: 400 });
  }
  const { tenantId, contactId } = parsed.data;
  const digits = parsed.data.cnpj.replace(/\D/g, "");
  if (digits.length !== 14) {
    return NextResponse.json({ error: "CNPJ deve conter exatamente 14 dígitos." }, { status: 400 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {
    method: "GET",
    headers: { Accept: "application/json", "User-Agent": "FlowikCRM/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);

  if (!res || !res.ok) {
    return NextResponse.json(
      { error: res?.status === 404 ? "CNPJ não encontrado na Receita Federal." : "BrasilAPI indisponível no momento." },
      { status: res?.status === 404 ? 404 : 502 }
    );
  }

  const data = (await res.json().catch(() => null)) as BrasilApiCnpjResponse | null;
  if (!data?.razao_social) {
    return NextResponse.json({ error: "Resposta inesperada ao consultar CNPJ." }, { status: 502 });
  }

  const enriched = {
    cnpj: digits,
    razao_social: data.razao_social,
    nome_fantasia: data.nome_fantasia || null,
    situacao: data.descricao_situacao_cadastral || null,
    cnae: data.cnae_fiscal_descricao || null,
    porte: data.porte || null,
    cidade: data.municipio || null,
    uf: data.uf || null,
    telefone: data.ddd_telefone_1 || null,
    email: data.email || null,
    capital_social: typeof data.capital_social === "number" ? data.capital_social : null,
    inicio_atividade: data.data_inicio_atividade || null,
    consultado_em: new Date().toISOString(),
  };

  const displayCompany = data.nome_fantasia?.trim() || data.razao_social.trim();

  await admin
    .from("contacts")
    .update({
      cnpj: digits,
      empresa: displayCompany,
      empresa_dados: enriched,
    })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true, empresa: displayCompany, dados: enriched });
}
