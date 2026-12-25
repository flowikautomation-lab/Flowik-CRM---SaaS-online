import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

const createUserSchema = z.object({
  email: z.string().trim().email("E-mail inválido.").max(254),
  password: z.string().min(12, "A senha deve ter no mínimo 12 caracteres.").max(128),
  nome: z.string().trim().min(2).max(120),
  is_super_admin: z.boolean().optional().default(false),
  tenant_id: z.string().uuid().optional(),
  role: z.enum(["owner", "admin", "agente"]).optional().default("agente"),
  create_workspace: z.boolean().optional().default(false),
  workspace_name: z.string().trim().max(120).optional(),
  plan_mode: z.enum(["start", "professional", "business", "sob_medida"]).optional().default("start"),
  custom_plan_name: z.string().trim().max(80).nullable().optional(),
  custom_limits: z
    .object({
      maxLeadsPerMonth: z.number().int().min(1).max(10_000_000).optional(),
      maxUsers: z.number().int().min(1).max(10_000).optional(),
      aiCreditsMonthly: z.number().int().min(1).max(10_000_000).optional(),
      maxWhatsappMessages: z.number().int().min(1).max(10_000_000).optional(),
      maxWhatsappNumbers: z.number().int().min(1).max(1_000).optional(),
    })
    .nullable()
    .optional(),
});

/**
 * POST /api/admin/users
 * Exclusively for Super ADM: creates a confirmed user account and optionally
 * provisions a new isolated workspace on a standard or "Plano Sob Medida" tier.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }
  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.is_super_admin !== true) {
    return NextResponse.json({ error: "Acesso exclusivo para Super ADM." }, { status: 403, headers: NO_STORE });
  }

  const rl = await checkRateLimit("api", `admin-users:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }
  const data = parsed.data;
  const email = data.email.trim().toLowerCase();

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: data.password,
    email_confirm: true,
    user_metadata: { full_name: data.nome },
  });

  if (createErr || !created?.user?.id) {
    return NextResponse.json(
      { error: createErr?.message || "Não foi possível criar o usuário." },
      { status: 400, headers: NO_STORE }
    );
  }

  const newUserId = created.user.id;
  await admin
    .from("profiles")
    .upsert(
      {
        id: newUserId,
        email,
        nome: data.nome,
        full_name: data.nome,
        is_super_admin: Boolean(data.is_super_admin),
        onboarding_concluido_em: data.create_workspace ? new Date().toISOString() : null,
      },
      { onConflict: "id" }
    );

  let createdTenantId: string | null = data.tenant_id || null;

  if (data.create_workspace) {
    const wsName = data.workspace_name?.trim() || `${data.nome} Workspace`;
    const slug = `${wsName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ws"}-${Date.now().toString(36)}`;
    const isCustom = data.plan_mode === "sob_medida";
    const dbPlano = isCustom ? "business" : data.plan_mode === "start" ? "starter" : data.plan_mode;

    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .insert({
        name: wsName,
        slug,
        owner_id: newUserId,
        onboarding_completed: true,
        onboarding_step: 4,
      })
      .select("id")
      .single();

    if (!orgErr && org?.id) {
      const { data: tenant } = await admin
        .from("tenants")
        .insert({
          nome: wsName,
          slug,
          organization_id: org.id,
          plano: dbPlano,
          ia_ativa: true,
          is_custom_plan: isCustom,
          custom_plan_name: isCustom ? data.custom_plan_name?.trim() || "Plano Sob Medida" : null,
          custom_limits: isCustom ? data.custom_limits || {} : null,
        })
        .select("id")
        .single();

      if (tenant?.id) {
        createdTenantId = tenant.id;
        await Promise.all([
          admin.from("organization_members").upsert(
            { organization_id: org.id, user_id: newUserId, role: "owner" },
            { onConflict: "organization_id,user_id" }
          ),
          admin.from("tenant_members").upsert(
            {
              tenant_id: tenant.id,
              user_id: newUserId,
              role: "owner",
              ativo: true,
              recebe_leads: true,
            },
            { onConflict: "tenant_id,user_id" }
          ),
        ]);

        const { data: planRow } = await admin
          .from("plans")
          .select("id")
          .eq("slug", dbPlano)
          .limit(1)
          .maybeSingle();

        if (planRow?.id) {
          await admin.from("subscriptions").upsert(
            {
              organization_id: org.id,
              tenant_id: tenant.id,
              plan_id: planRow.id,
              status: "active",
              read_only_mode: false,
              ai_paused: false,
            },
            { onConflict: "organization_id" }
          );
        }

        await admin.rpc("refresh_workspace_entitlements", {
          p_organization_id: org.id,
        });
      }
    }
  } else if (data.tenant_id) {
    const { data: tRow } = await admin
      .from("tenants")
      .select("id, organization_id")
      .eq("id", data.tenant_id)
      .maybeSingle();
    if (tRow?.id) {
      await admin.from("tenant_members").upsert(
        {
          tenant_id: tRow.id,
          user_id: newUserId,
          role: data.role,
          ativo: true,
          recebe_leads: true,
        },
        { onConflict: "tenant_id,user_id" }
      );
      if (tRow.organization_id) {
        await admin.from("organization_members").upsert(
          {
            organization_id: tRow.organization_id,
            user_id: newUserId,
            role: data.role === "agente" ? "member" : data.role,
          },
          { onConflict: "organization_id,user_id" }
        );
      }
    }
  }

  await emitSecurityEvent({
    actorUserId: user.id,
    actorType: "staff",
    eventType: "admin_user_created",
    resource: "api:admin:users",
    severity: "warning",
    metadata: {
      createdUserId: newUserId,
      isSuperAdmin: Boolean(data.is_super_admin),
      createWorkspace: data.create_workspace,
      planMode: data.plan_mode,
      tenantId: createdTenantId,
    },
  });

  return NextResponse.json(
    { ok: true, userId: newUserId, tenantId: createdTenantId },
    { status: 201, headers: NO_STORE }
  );
}
