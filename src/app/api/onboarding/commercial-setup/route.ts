import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

function normalizePrefix(raw: string): string {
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

const ruleSchema = z.object({
  condicao: z.enum(["palavra_chave", "primeiro_contato", "horario", "sempre"]),
  valor: z.string().max(300).optional().default(""),
  destino: z.enum(["atendimento", "suporte", "humano"]),
});

const postSchema = z.object({
  workspaceId: z.string().uuid(),
  rules: z.array(ruleSchema).max(15).optional(),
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
      company_name: z.string().max(80).optional(),
      seller_name: z.string().max(80).optional(),
      logo_url: z.string().max(600).optional(),
      custom_route_prefix: z.string().max(32).optional(),
      validity_days: z.number().int().min(1).max(90).optional(),
      allow_discount: z.boolean().optional(),
      primary_color: z.string().max(16).optional(),
      accent_color: z.string().max(16).optional(),
    })
    .optional(),
});

async function resolveTenantId(admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>, workspaceId: string, userId: string) {
  const { data: member } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();

  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", userId)
    .maybeSingle();

  if (!profile?.is_super_admin && !member) return null;

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, nome, payment_settings, proposal_settings")
    .eq("organization_id", workspaceId)
    .limit(1)
    .maybeSingle();

  return tenant;
}

export async function GET(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const workspaceId = req.nextUrl.searchParams.get("workspaceId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) {
    return NextResponse.json({ error: "workspaceId inválido." }, { status: 400 });
  }

  const tenant = await resolveTenantId(admin, workspaceId, user.id);
  if (!tenant) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });

  const { data: rules } = await admin
    .from("routing_rules")
    .select("condicao, valor, destino, ordem")
    .eq("tenant_id", tenant.id)
    .order("ordem", { ascending: true });

  return NextResponse.json({
    ok: true,
    tenantId: tenant.id,
    tenantName: tenant.nome || "",
    rules: rules || [],
    payment_settings: tenant.payment_settings || {},
    proposal_settings: tenant.proposal_settings || {},
  });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const d = parsed.data;
  const tenant = await resolveTenantId(admin, d.workspaceId, user.id);
  if (!tenant) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });

  // Validate unique custom_route_prefix before writing
  let normalizedPrefix: string | undefined;
  if (typeof d.proposal_settings?.custom_route_prefix === "string") {
    normalizedPrefix = normalizePrefix(d.proposal_settings.custom_route_prefix);
    if (normalizedPrefix) {
      const [{ data: conflictTenant }, { data: conflictProp }] = await Promise.all([
        admin
          .from("tenants")
          .select("id")
          .neq("id", tenant.id)
          .filter("proposal_settings->>custom_route_prefix", "ilike", normalizedPrefix)
          .limit(1)
          .maybeSingle(),
        admin
          .from("proposals")
          .select("id")
          .neq("tenant_id", tenant.id)
          .eq("custom_slug", normalizedPrefix)
          .limit(1)
          .maybeSingle(),
      ]);
      if (conflictTenant || conflictProp) {
        return NextResponse.json(
          { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
          { status: 409 }
        );
      }
    }
  }

  // Save routing rules
  if (d.rules) {
    const { data: agents } = await admin
      .from("ai_agents")
      .select("id, tipo")
      .eq("tenant_id", tenant.id)
      .order("criado_em", { ascending: true });

    await admin.from("routing_rules").delete().eq("tenant_id", tenant.id);

    if (d.rules.length > 0) {
      const rows = d.rules.map((r, idx) => {
        let agenteId: string | null = null;
        if (r.destino !== "humano" && agents?.length) {
          const matched = agents.find((a) => a.tipo === r.destino) || agents[0];
          agenteId = matched.id;
        }
        return {
          tenant_id: tenant.id,
          condicao: r.condicao,
          valor: r.condicao === "palavra_chave" ? (r.valor || "").trim() : "",
          destino: r.destino,
          agente_id: agenteId,
          ordem: idx + 1,
        };
      });
      await admin.from("routing_rules").insert(rows);
    }
  }

  // Save payment_settings & proposal_settings
  const tenantPatch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
  if (d.payment_settings) {
    tenantPatch.payment_settings = {
      ...((tenant.payment_settings as Record<string, unknown>) || {}),
      ...d.payment_settings,
    };
  }
  if (d.proposal_settings) {
    tenantPatch.proposal_settings = {
      ...((tenant.proposal_settings as Record<string, unknown>) || {}),
      ...d.proposal_settings,
      ...(normalizedPrefix !== undefined ? { custom_route_prefix: normalizedPrefix } : {}),
      ...(d.proposal_settings.ai_enabled && d.proposal_settings.ai_consent_accepted
        ? { ai_consent_at: new Date().toISOString() }
        : {}),
    };
  }

  const { error: tErr } = await admin.from("tenants").update(tenantPatch).eq("id", tenant.id);
  if (tErr) {
    if ((tErr as { code?: string }).code === "23505") {
      return NextResponse.json(
        { error: "Essa URL personalizada já está em uso por outra conta. Escolha outro nome." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Erro ao salvar configurações." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, tenantId: tenant.id });
}
