import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { assertSafeExternalUrl } from "@/lib/security/validation";
import { encryptField } from "@/lib/security/crypto";

const NO_STORE = { "Cache-Control": "no-store, private" };

const updateSchema = z.object({
  tenant_id: z.string().uuid(),
  enabled: z.boolean().optional(),
  provider: z.enum(["webhook", "focus_nfe", "enotas", "manual"]).optional(),
  ambiente: z.enum(["homologacao", "producao"]).optional(),
  cnpj: z.string().trim().max(32).nullable().optional(),
  razao_social: z.string().trim().max(200).nullable().optional(),
  inscricao_municipal: z.string().trim().max(64).nullable().optional(),
  codigo_servico: z.string().trim().max(64).nullable().optional(),
  serie: z.string().trim().max(16).nullable().optional(),
  aliquota_iss: z.number().min(0).max(100).optional(),
  webhook_url: z.string().trim().max(500).nullable().optional(),
  api_token: z.string().trim().max(500).optional(),
  auto_trigger_on_sale: z.boolean().optional(),
  auto_trigger_on_appointment: z.boolean().optional(),
  require_approval: z.boolean().optional(),
  auto_send_whatsapp: z.boolean().optional(),
  auto_send_email: z.boolean().optional(),
  mensagem_envio: z.string().trim().min(10).max(1000).optional(),
});

async function authorizeManager(tenantId: string) {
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
  const [{ data: member }, { data: profile }, { data: tenant }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    admin.from("tenants").select("id, organization_id").eq("id", tenantId).maybeSingle(),
  ]);
  if (!tenant) {
    return { error: NextResponse.json({ error: "Workspace não encontrado." }, { status: 404, headers: NO_STORE }) };
  }
  const allowed =
    Boolean(profile?.is_super_admin) ||
    (member?.ativo !== false && (member?.role === "owner" || member?.role === "admin"));
  if (!allowed) {
    return {
      error: NextResponse.json({ error: "Apenas Owner ou Admin podem configurar Notas Fiscais." }, { status: 403, headers: NO_STORE }),
    };
  }
  return { admin, user, tenant };
}

export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "tenant_id inválido." }, { status: 400, headers: NO_STORE });
  }
  const ctx = await authorizeManager(tenantId);
  if ("error" in ctx) return ctx.error;

  const { data } = await ctx.admin
    .from("invoice_settings")
    .select(
      "tenant_id, enabled, provider, ambiente, cnpj, razao_social, inscricao_municipal, codigo_servico, serie, aliquota_iss, webhook_url, api_token_masked, auto_trigger_on_sale, auto_trigger_on_appointment, require_approval, auto_send_whatsapp, auto_send_email, mensagem_envio, atualizado_em"
    )
    .eq("tenant_id", tenantId)
    .maybeSingle();

  return NextResponse.json({ ok: true, settings: data || null }, { headers: NO_STORE });
}

export async function PUT(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }
  const data = parsed.data;
  const ctx = await authorizeManager(data.tenant_id);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `invoice-settings:${ctx.user.id}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (data.webhook_url && data.webhook_url.trim()) {
    try {
      assertSafeExternalUrl(data.webhook_url.trim());
    } catch {
      return NextResponse.json(
        { error: "URL do provedor/webhook inválida. Use HTTPS público válido." },
        { status: 400, headers: NO_STORE }
      );
    }
  }

  const patch: Record<string, unknown> = {
    tenant_id: data.tenant_id,
    organization_id: ctx.tenant.organization_id,
    atualizado_em: new Date().toISOString(),
  };
  if (data.enabled !== undefined) patch.enabled = data.enabled;
  if (data.provider !== undefined) patch.provider = data.provider;
  if (data.ambiente !== undefined) patch.ambiente = data.ambiente;
  if (data.cnpj !== undefined) patch.cnpj = data.cnpj || null;
  if (data.razao_social !== undefined) patch.razao_social = data.razao_social || null;
  if (data.inscricao_municipal !== undefined) patch.inscricao_municipal = data.inscricao_municipal || null;
  if (data.codigo_servico !== undefined) patch.codigo_servico = data.codigo_servico || null;
  if (data.serie !== undefined) patch.serie = data.serie || "1";
  if (data.aliquota_iss !== undefined) patch.aliquota_iss = data.aliquota_iss;
  if (data.webhook_url !== undefined) patch.webhook_url = data.webhook_url || null;
  if (data.auto_trigger_on_sale !== undefined) patch.auto_trigger_on_sale = data.auto_trigger_on_sale;
  if (data.auto_trigger_on_appointment !== undefined) patch.auto_trigger_on_appointment = data.auto_trigger_on_appointment;
  if (data.require_approval !== undefined) patch.require_approval = data.require_approval;
  if (data.auto_send_whatsapp !== undefined) patch.auto_send_whatsapp = data.auto_send_whatsapp;
  if (data.auto_send_email !== undefined) patch.auto_send_email = data.auto_send_email;
  if (data.mensagem_envio !== undefined) patch.mensagem_envio = data.mensagem_envio;

  if (data.api_token && data.api_token.trim().length > 0) {
    const rawToken = data.api_token.trim();
    patch.api_token_encrypted = encryptField(rawToken, `invoice:${data.tenant_id}`);
    patch.api_token_masked = rawToken.length > 6 ? `••••${rawToken.slice(-4)}` : "••••";
  }

  const { data: saved, error } = await ctx.admin
    .from("invoice_settings")
    .upsert(patch, { onConflict: "tenant_id" })
    .select(
      "tenant_id, enabled, provider, ambiente, cnpj, razao_social, inscricao_municipal, codigo_servico, serie, aliquota_iss, webhook_url, api_token_masked, auto_trigger_on_sale, auto_trigger_on_appointment, require_approval, auto_send_whatsapp, auto_send_email, mensagem_envio, atualizado_em"
    )
    .single();

  if (error) {
    return NextResponse.json({ error: "Erro ao salvar configurações fiscais." }, { status: 500, headers: NO_STORE });
  }

  return NextResponse.json({ ok: true, settings: saved }, { headers: NO_STORE });
}
