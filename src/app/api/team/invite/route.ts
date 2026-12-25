import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { TRIAL_MAX_INVITES } from "@config/plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  generateInviteToken,
  INVITE_EXPIRES_DAYS,
  sendTeamInviteEmail,
} from "@/lib/auth/team-invites";
import { resolvePublicAppOrigin } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const createInviteSchema = z.object({
  tenant_id: z.string().uuid(),
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  role: z.enum(["owner", "admin", "agente"]).default("agente"),
  invited_name: z.string().trim().max(120).optional(),
  team_ids: z.array(z.string().uuid()).optional(),
  allowed_pages: z.array(z.string().min(1).max(60)).nullable().optional(),
});

const PLAN_MAX_USERS: Record<string, number> = {
  start: 3,
  starter: 3,
  professional: 15,
  business: 50,
};

async function requireManager(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Serviço indisponível." }, { status: 503 }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  }
  const [{ data: member }, { data: profile }, { data: tenant }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("is_super_admin, nome, full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
    admin
      .from("tenants")
      .select("id, nome, organization_id, plano, is_custom_plan, custom_limits")
      .eq("id", tenantId)
      .maybeSingle(),
  ]);

  if (!tenant) {
    return { error: NextResponse.json({ error: "Workspace não encontrado." }, { status: 404 }) };
  }
  const isSuper = Boolean(profile?.is_super_admin);
  const isOwner = member?.role === "owner";
  const isAdmin = member?.role === "admin";
  if (!isSuper && (!member || member.ativo === false || (!isOwner && !isAdmin))) {
    return {
      error: NextResponse.json(
        { error: "Apenas Owner ou Administrador podem gerenciar convites." },
        { status: 403 }
      ),
    };
  }
  return { admin, user, profile, tenant, isSuper, isOwner };
}

export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "tenant_id inválido." }, { status: 400 });
  }
  const ctx = await requireManager(tenantId);
  if ("error" in ctx) return ctx.error;

  const { data: invites, error } = await ctx.admin
    .from("workspace_invites")
    .select("id, email, role, status, invited_name, team_ids, allowed_pages, expires_at, created_at, accepted_at, revoked_at")
    .or(`tenant_id.eq.${tenantId}${ctx.tenant.organization_id ? `,workspace_id.eq.${ctx.tenant.organization_id}` : ""}`)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "Erro ao carregar convites." }, { status: 500 });
  }
  return NextResponse.json({ invites: invites || [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados do convite inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ctx = await requireManager(data.tenant_id);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `team-invite:${data.tenant_id}`, {
    limit: 25,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (data.role === "owner" && !ctx.isSuper && !ctx.isOwner) {
    return NextResponse.json(
      { error: "Somente o Owner pode convidar outro Owner." },
      { status: 403 }
    );
  }

  const normalizedEmail = data.email.trim().toLowerCase();

  // Enforce plan seat limit on active members + pending invites (max 2 invites on trial)
  if (!ctx.isSuper) {
    const [{ count: memberCount }, { count: nonOwnerCount }, { count: pendingCount }, subRes] =
      await Promise.all([
        ctx.admin
          .from("tenant_members")
          .select("user_id", { count: "exact", head: true })
          .eq("tenant_id", data.tenant_id),
        ctx.admin
          .from("tenant_members")
          .select("user_id", { count: "exact", head: true })
          .eq("tenant_id", data.tenant_id)
          .neq("role", "owner"),
        ctx.admin
          .from("workspace_invites")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", data.tenant_id)
          .eq("status", "pending"),
        ctx.tenant.organization_id
          ? ctx.admin
              .from("subscriptions")
              .select("status")
              .eq("organization_id", ctx.tenant.organization_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

    const subStatus = String(subRes?.data?.status || "").toLowerCase();
    const isCustomPlan = Boolean((ctx.tenant as { is_custom_plan?: boolean }).is_custom_plan);
    const customLimits = (ctx.tenant as { custom_limits?: { maxUsers?: number } | null }).custom_limits;
    const isTrial = !isCustomPlan && (subStatus === "trialing" || subStatus === "trial");
    if (isTrial) {
      const usedInvites = (nonOwnerCount || 0) + (pendingCount || 0);
      if (usedInvites >= TRIAL_MAX_INVITES) {
        return NextResponse.json(
          {
            error:
              "No período de teste gratuito você pode convidar até 2 membros. Assine um plano para adicionar mais usuários.",
            code: "trial_invite_limit",
          },
          { status: 403 }
        );
      }
    } else {
      const customMax =
        typeof customLimits?.maxUsers === "number" && customLimits.maxUsers > 0
          ? customLimits.maxUsers
          : null;
      const maxUsers =
        customMax ?? PLAN_MAX_USERS[(ctx.tenant.plano || "start").toLowerCase()] ?? 3;
      if ((memberCount || 0) + (pendingCount || 0) >= maxUsers) {
        return NextResponse.json(
          { error: `Limite de ${maxUsers} usuários atingido no plano atual.` },
          { status: 403 }
        );
      }
    }
  }

  // Revoke any previous pending invite for same email + tenant
  await ctx.admin
    .from("workspace_invites")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("tenant_id", data.tenant_id)
    .ilike("email", normalizedEmail)
    .eq("status", "pending");

  const teamIds = Array.from(new Set(data.team_ids || []));

  // Enforce strict tenant ownership for every invited team_id
  let teamNames: string[] = [];
  if (teamIds.length > 0) {
    const { data: tRows } = await ctx.admin
      .from("teams")
      .select("id, nome")
      .eq("tenant_id", data.tenant_id)
      .in("id", teamIds);
    const ownedSet = new Set((tRows || []).map((t) => t.id));
    if (teamIds.some((id) => !ownedSet.has(id))) {
      return NextResponse.json(
        { error: "Uma ou mais equipes não pertencem a este workspace." },
        { status: 403 }
      );
    }
    teamNames = (tRows || []).map((t) => t.nome);
  }

  const { rawToken, tokenHash } = generateInviteToken();
  const expiresAt = new Date(Date.now() + INVITE_EXPIRES_DAYS * 86_400_000).toISOString();

  const { data: created, error: insErr } = await ctx.admin
    .from("workspace_invites")
    .insert({
      workspace_id: ctx.tenant.organization_id || data.tenant_id,
      tenant_id: data.tenant_id,
      email: normalizedEmail,
      role: data.role,
      invited_by: ctx.user.id,
      invited_name: data.invited_name || null,
      status: "pending",
      token_hash: tokenHash,
      team_ids: teamIds,
      allowed_pages: data.allowed_pages ?? null,
      expires_at: expiresAt,
    })
    .select("id, email, role, status, team_ids, allowed_pages, expires_at, created_at")
    .single();

  if (insErr || !created) {
    return NextResponse.json({ error: "Erro ao registrar convite." }, { status: 500 });
  }

  const origin = resolvePublicAppOrigin(req.nextUrl.origin);
  const inviteUrl = `${origin}/convite?token=${encodeURIComponent(rawToken)}`;
  const inviterName =
    ctx.profile?.nome || ctx.profile?.full_name || ctx.user.email || "Administrador";

  const delivery = await sendTeamInviteEmail({
    to: normalizedEmail,
    companyName: ctx.tenant.nome || "sua empresa",
    inviterName,
    role: data.role,
    teamNames,
    inviteUrl,
  });

  await ctx.admin.from("audit_logs").insert({
    tenant_id: data.tenant_id,
    user_id: ctx.user.id,
    user_email: ctx.user.email ?? null,
    acao: "INVITE",
    tabela: "workspace_invites",
    registro_id: created.id,
    detalhes: {
      invited_email: normalizedEmail,
      role: data.role,
      team_ids: teamIds,
      allowed_pages: data.allowed_pages ?? null,
      email_delivered: delivery.delivered,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      invite: created,
      inviteUrl,
      emailDelivered: delivery.delivered,
      emailError: delivery.delivered ? null : delivery.error,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }
  const ctx = await requireManager(tenantId);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `team-invite:${tenantId}`, {
    limit: 25,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  await ctx.admin
    .from("workspace_invites")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
