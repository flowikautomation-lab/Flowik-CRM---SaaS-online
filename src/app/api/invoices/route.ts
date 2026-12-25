import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, private" };

const createInvoiceSchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  appointment_id: z.string().uuid().nullable().optional(),
  origem: z.enum(["venda", "consulta", "manual"]).default("manual"),
  cliente_nome: z.string().trim().min(2).max(160),
  cliente_documento: z.string().trim().max(32).nullable().optional(),
  cliente_email: z.string().trim().email().max(254).nullable().optional(),
  cliente_telefone: z.string().trim().max(32).nullable().optional(),
  descricao_servico: z.string().trim().min(3).max(500),
  valor: z.number().min(0).max(9_999_999),
});

async function authorizeMember(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE }) };
  }
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return { error: NextResponse.json({ error: "Sem permissão." }, { status: 403, headers: NO_STORE }) };
  }
  return { admin, user, role: member?.role || (profile?.is_super_admin ? "owner" : "agente") };
}

export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "tenant_id inválido." }, { status: 400, headers: NO_STORE });
  }
  const ctx = await authorizeMember(tenantId);
  if ("error" in ctx) return ctx.error;

  const statusFilter = req.nextUrl.searchParams.get("status");
  let query = ctx.admin
    .from("invoice_records")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("criado_em", { ascending: false })
    .limit(100);
  if (statusFilter) query = query.eq("status", statusFilter);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: "Erro ao listar notas fiscais." }, { status: 500, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true, invoices: data || [] }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados da nota fiscal inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }
  const data = parsed.data;
  const ctx = await authorizeMember(data.tenant_id);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `invoice-create:${ctx.user.id}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const { data: created, error } = await ctx.admin
    .from("invoice_records")
    .insert({
      tenant_id: data.tenant_id,
      contact_id: data.contact_id ?? null,
      appointment_id: data.appointment_id ?? null,
      origem: data.origem,
      status: "pending_approval",
      cliente_nome: data.cliente_nome,
      cliente_documento: data.cliente_documento ?? null,
      cliente_email: data.cliente_email ?? null,
      cliente_telefone: data.cliente_telefone ?? null,
      descricao_servico: data.descricao_servico,
      valor: data.valor,
    })
    .select("*")
    .single();

  if (error || !created) {
    return NextResponse.json({ error: "Erro ao criar solicitação de Nota Fiscal." }, { status: 500, headers: NO_STORE });
  }

  // Create automatic reminder so the manager knows an invoice awaits approval
  await ctx.admin.from("reminders").insert({
    tenant_id: data.tenant_id,
    contact_id: data.contact_id ?? null,
    appointment_id: data.appointment_id ?? null,
    titulo: `Aprovar Nota Fiscal de ${data.cliente_nome}`,
    conteudo: `${data.descricao_servico} (R$ ${data.valor.toFixed(2).replace(".", ",")}). Revise em Configurações > Notas Fiscais.`,
    cor: "laranja",
    tipo: "geral",
    origem: "sistema",
    lembrar_em: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, invoice: created }, { status: 201, headers: NO_STORE });
}
