import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { invalidateEntitlementsCache } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

const customLimitsSchema = z.object({
  maxLeadsPerMonth: z.number().int().min(1).max(10_000_000).optional(),
  maxUsers: z.number().int().min(1).max(10_000).optional(),
  aiCreditsMonthly: z.number().int().min(1).max(10_000_000).optional(),
  maxWhatsappMessages: z.number().int().min(1).max(10_000_000).optional(),
  maxWhatsappNumbers: z.number().int().min(1).max(1_000).optional(),
  maxPipelines: z.number().int().min(1).max(500).nullable().optional(),
});

const patchLimitsSchema = z.object({
  tenant_id: z.string().uuid(),
  plan_mode: z.enum(["start", "professional", "business", "sob_medida"]),
  custom_plan_name: z.string().trim().max(80).nullable().optional(),
  custom_limits: customLimitsSchema.nullable().optional(),
  ia_ativa: z.boolean().optional(),
});

/**
 * PATCH /api/admin/workspaces/limits
 * Exclusively for verified Super ADM accounts to edit any workspace's plan and
 * custom limits ("Plano Sob Medida"). Enforced both here and by DB triggers.
 */
export async function PATCH(req: NextRequest) {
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

  const rl = await checkRateLimit("api", `admin-limits:${user.id}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }
  const parsed = patchLimitsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados de limites inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }
  const data = parsed.data;

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, organization_id, nome")
    .eq("id", data.tenant_id)
    .maybeSingle();
  if (!tenant) {
    return NextResponse.json({ error: "Workspace não encontrado." }, { status: 404, headers: NO_STORE });
  }

  const isCustom = data.plan_mode === "sob_medida";
  const dbPlano = isCustom ? "business" : data.plan_mode === "start" ? "starter" : data.plan_mode;

  const updatePayload: Record<string, unknown> = {
    plano: dbPlano,
    is_custom_plan: isCustom,
    custom_plan_name: isCustom ? data.custom_plan_name?.trim() || "Plano Sob Medida" : null,
    custom_limits: isCustom ? data.custom_limits || {} : null,
  };
  if (data.ia_ativa !== undefined) updatePayload.ia_ativa = data.ia_ativa;

  const { data: updatedTenant, error: updErr } = await admin
    .from("tenants")
    .update(updatePayload)
    .eq("id", data.tenant_id)
    .select("id, organization_id, plano, is_custom_plan, custom_plan_name, custom_limits, ia_ativa")
    .single();

  if (updErr) {
    return NextResponse.json({ error: "Erro ao atualizar limites." }, { status: 500, headers: NO_STORE });
  }

  if (tenant.organization_id) {
    const { data: planRow } = await admin
      .from("plans")
      .select("id")
      .eq("slug", dbPlano)
      .limit(1)
      .maybeSingle();

    if (isCustom && planRow?.id) {
      await admin.from("subscriptions").upsert(
        {
          organization_id: tenant.organization_id,
          tenant_id: tenant.id,
          plan_id: planRow.id,
          status: "active",
          read_only_mode: false,
          ai_paused: false,
          cancel_at_period_end: false,
        },
        { onConflict: "organization_id" }
      );
    }

    await admin.rpc("refresh_workspace_entitlements", {
      p_organization_id: tenant.organization_id,
    });
    invalidateEntitlementsCache(tenant.organization_id);
  }

  await emitSecurityEvent({
    organizationId: tenant.organization_id,
    actorUserId: user.id,
    actorType: "staff",
    eventType: "admin_workspace_limits_updated",
    resource: "api:admin:workspaces:limits",
    severity: "warning",
    metadata: {
      tenantId: tenant.id,
      planMode: data.plan_mode,
      isCustom,
      customLimits: data.custom_limits || null,
    },
  });

  await admin.from("audit_logs").insert({
    tenant_id: tenant.id,
    user_id: user.id,
    user_email: user.email ?? null,
    acao: "ADMIN_UPDATE_LIMITS",
    tabela: "tenants",
    registro_id: tenant.id,
    detalhes: updatePayload,
  });

  return NextResponse.json({ ok: true, tenant: updatedTenant }, { headers: NO_STORE });
}
