import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

function normalizeCustomPrefix(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/_/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

const patchSchema = z.object({
  tenantId: z.string().uuid(),
  payment_settings: z
    .object({
      pix_key: z.string().max(200).optional(),
      pix_key_type: z.enum(["cpf", "cnpj", "email", "telefone", "aleatoria", "link"]).optional(),
      pix_holder_name: z.string().max(160).optional(),
      pix_link: z.string().max(500).optional(),
      accepted_methods: z.array(z.string().max(40)).max(10).optional(),
      payment_notes: z.string().max(600).optional(),
    })
    .optional(),
  proposal_settings: z
    .object({
      ai_enabled: z.boolean().optional(),
      ai_consent_accepted: z.boolean().optional(),
      ai_consent_at: z.string().nullable().optional(),
      proposal_title: z.string().max(120).optional(),
      seller_name: z.string().max(80).optional(),
      company_name: z.string().max(80).optional(),
      company_cnpj: z.string().max(32).optional(),
      company_phone: z.string().max(40).optional(),
      company_email: z.string().max(160).optional(),
      company_address: z.string().max(240).optional(),
      logo_url: z.string().max(600).optional(),
      custom_route_prefix: z.string().max(32).optional(),
      validity_days: z.number().int().min(1).max(90).optional(),
      allow_discount: z.boolean().optional(),
      show_signature: z.boolean().optional(),
      payment_size: z.enum(["compact", "normal", "large"]).optional(),
      service_items: z
        .array(
          z.object({
            nome: z.string().trim().min(1).max(120),
            descricao: z.string().trim().max(400).optional().default(""),
            valor: z.number().min(0).max(1_000_000_000),
          })
        )
        .max(30)
        .optional(),
      clauses: z.array(z.string().trim().min(1).max(1200)).max(25).optional(),
      primary_color: z.string().max(16).optional(),
      accent_color: z.string().max(16).optional(),
      bg_color: z.string().max(16).optional(),
      default_notes: z.string().max(1500).optional(),
      footer_text: z.string().max(300).optional(),
    })
    .optional(),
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
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) return NextResponse.json({ error: "tenantId inválido." }, { status: 400 });

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { data: tenant } = await admin
    .from("tenants")
    .select("nome, payment_settings, proposal_settings")
    .eq("id", tenantId)
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    tenantName: tenant?.nome || "",
    payment_settings: (tenant?.payment_settings || {}) as Record<string, unknown>,
    proposal_settings: (tenant?.proposal_settings || {}) as Record<string, unknown>,
  });
}

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Configurações inválidas." }, { status: 400 });

  const { tenantId, payment_settings, proposal_settings } = parsed.data;
  const [{ data: member }, { data: profile }] = await Promise.all([
    admin.from("tenant_members").select("ativo").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);
  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const { data: current } = await admin
    .from("tenants")
    .select("payment_settings, proposal_settings")
    .eq("id", tenantId)
    .maybeSingle();

  const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
  if (payment_settings) {
    patch.payment_settings = {
      ...((current?.payment_settings as Record<string, unknown>) || {}),
      ...payment_settings,
    };
  }
  if (proposal_settings) {
    const normalizedPrefix =
      typeof proposal_settings.custom_route_prefix === "string"
        ? normalizeCustomPrefix(proposal_settings.custom_route_prefix)
        : undefined;

    if (normalizedPrefix) {
      // Block collision with any other tenant's custom_route_prefix
      const { data: conflictTenant } = await admin
        .from("tenants")
        .select("id")
        .neq("id", tenantId)
        .filter("proposal_settings->>custom_route_prefix", "ilike", normalizedPrefix)
        .limit(1)
        .maybeSingle();

      if (conflictTenant) {
        return NextResponse.json(
          { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
          { status: 409 }
        );
      }

      // Block collision with any other tenant's existing proposal custom_slug
      const { data: conflictProposal } = await admin
        .from("proposals")
        .select("id")
        .neq("tenant_id", tenantId)
        .eq("custom_slug", normalizedPrefix)
        .limit(1)
        .maybeSingle();

      if (conflictProposal) {
        return NextResponse.json(
          { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
          { status: 409 }
        );
      }
    }

    patch.proposal_settings = {
      ...((current?.proposal_settings as Record<string, unknown>) || {}),
      ...proposal_settings,
      ...(normalizedPrefix !== undefined ? { custom_route_prefix: normalizedPrefix } : {}),
      ...(proposal_settings.ai_enabled && proposal_settings.ai_consent_accepted
        ? { ai_consent_at: new Date().toISOString() }
        : {}),
    };
  }

  const { error } = await admin.from("tenants").update(patch).eq("id", tenantId);
  if (error) {
    if ((error as { code?: string }).code === "23505") {
      return NextResponse.json(
        { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Erro ao salvar configurações." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
