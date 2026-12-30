import crypto from "crypto";
import { headers } from "next/headers";
import { evaluateWorkspaceAccess } from "@config/access";
import {
  ONBOARDING_BADGE_META,
  ONBOARDING_REWARD_CONFIG,
  ONBOARDING_STEPS,
  computeLevelFromXp,
  getNextStepKey,
  getStepDefinition,
  getVisibleStepsForPlan,
  type OnboardingBadgeKey,
  type OnboardingGoalKey,
  type OnboardingSegmentKey,
  type OnboardingStepKey,
  type OnboardingStepStatus,
} from "@config/onboarding";
import { getEffectiveWorkspaceLimits, type CanonicalPlanSlug } from "@config/plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { recordServerOnboardingAnalytics } from "@/lib/onboarding/analytics";
import {
  applyExperimentStepOrder,
  resolveOnboardingExperiments,
  type OnboardingExperiments,
} from "@/lib/onboarding/experiments";
import type { OrganizationRole, SubscriptionStatus } from "@/types/saas";

export interface OnboardingStepState {
  stepKey: OnboardingStepKey;
  status: OnboardingStepStatus;
  xp: number;
  completedAt: string | null;
  metadata: Record<string, unknown>;
}

export interface OnboardingAchievementItem {
  badgeKey: OnboardingBadgeKey;
  unlockedAt: string;
  xpBonus: number;
}

export interface OnboardingInviteItem {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
}

export interface OnboardingKnowledgeDoc {
  id: string;
  title: string;
  excerpt: string;
  createdAt: string;
}

export interface OnboardingSnapshot {
  workspaceId: string;
  organizationName: string;
  tenantId: string;
  userId: string;
  role: OrganizationRole;
  canMutate: boolean;
  planSlug: CanonicalPlanSlug;
  isTrial: boolean;
  subscriptionStatus: SubscriptionStatus;
  onboardingCompleted: boolean;
  currentStepKey: OnboardingStepKey;
  totalXp: number;
  level: ReturnType<typeof computeLevelFromXp>;
  streakDays: number;
  founderBadgeUnlocked: boolean;
  personalization: {
    goal: OnboardingGoalKey;
    segment: OnboardingSegmentKey;
    timezone: string;
    language: string;
  };
  steps: OnboardingStepState[];
  achievements: OnboardingAchievementItem[];
  limits: {
    maxLeadsPerMonth: number;
    maxUsers: number;
    aiCreditsMonthly: number;
    maxPipelines: number | null;
    customStages: boolean;
    maxWhatsappNumbers: number;
  };
  seatsUsed: number;
  pendingInvites: OnboardingInviteItem[];
  whatsapp: {
    sessionName: string;
    status: "STOPPED" | "STARTING" | "SCAN_QR_CODE" | "WORKING" | "FAILED";
    phoneNumber: string | null;
    profileName: string | null;
  };
  knowledge: {
    description: string;
    tone: "consultative" | "friendly" | "executive";
    faqs: string;
    docs: OnboardingKnowledgeDoc[];
    skills?: Array<{ id: string; nome: string; descricao: string }>;
    products?: Array<{ id: string; nome: string; preco: number | null; descricao: string }>;
    integracoesConfig?: Record<string, { ler?: boolean; enviar?: boolean }>;
    connectedIntegrations?: Record<string, { connected: boolean; email?: string | null }>;
  };
  qualification: {
    questions: string[];
  };
  funnel: {
    pipelineName: string;
    stages: Array<{ id?: string; name: string; color: string; order: number }>;
  };
  sandbox: {
    messagesUsed: number;
    maxMessages: number;
    creditsUsed: number;
    maxCredits: number;
  };
  launch: {
    aiDisclosureEnabled: boolean;
    aiDisclosureText: string;
    humanHandoffEnabled: boolean;
    businessHoursConfirmed: boolean;
  };
  experiments: OnboardingExperiments;
}

export interface ServerOnboardingContext {
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
  userId: string;
  workspaceId: string;
  organizationName: string;
  tenantId: string;
  role: OrganizationRole;
  canMutate: boolean;
  planSlug: CanonicalPlanSlug;
  isTrial: boolean;
  subscriptionStatus: SubscriptionStatus;
  requestId: string;
  ipAddress: string;
}

export const DEFAULT_AGENT_HORARIOS = [
  { dia: "Seg", ativo: true, inicio: "08:00", fim: "18:00" },
  { dia: "Ter", ativo: true, inicio: "08:00", fim: "18:00" },
  { dia: "Qua", ativo: true, inicio: "08:00", fim: "18:00" },
  { dia: "Qui", ativo: true, inicio: "08:00", fim: "18:00" },
  { dia: "Sex", ativo: true, inicio: "08:00", fim: "18:00" },
  { dia: "Sáb", ativo: false, inicio: "08:00", fim: "18:00" },
  { dia: "Dom", ativo: false, inicio: "08:00", fim: "18:00" },
] as const;

export async function ensureMirrorTenant(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  organizationId: string,
  orgName: string,
  orgSlug: string,
  userId?: string,
  role?: OrganizationRole
): Promise<string> {
  const { data: existing } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", organizationId)
    .maybeSingle();

  let tenantId: string;
  if (existing?.id) {
    tenantId = existing.id as string;
  } else {
    const { data: created, error } = await admin
      .from("tenants")
      .insert({
        organization_id: organizationId,
        nome: orgName,
        slug: `${orgSlug}-${organizationId.slice(0, 6)}`,
        plano: "start",
        timezone: "America/Sao_Paulo",
      })
      .select("id")
      .single();

    if (error || !created) {
      throw new Error(error?.message || "Failed to initialize workspace tenant mirror");
    }

    tenantId = created.id as string;
  }

  if (userId) {
    await admin.from("tenant_members").upsert(
      {
        tenant_id: tenantId,
        user_id: userId,
        role: role === "owner" ? "owner" : role === "admin" ? "admin" : "agente",
      },
      { onConflict: "tenant_id,user_id", ignoreDuplicates: true }
    );
  }

  return tenantId;
}

export async function resolveServerOnboardingContext(requireWrite: boolean): Promise<ServerOnboardingContext> {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    throw new Error("Supabase configuration missing.");
  }

  const headerList = await headers();
  const requestId = headerList.get("x-request-id") || crypto.randomUUID();
  const forwarded = headerList.get("x-forwarded-for");
  const ipAddress = forwarded ? forwarded.split(",")[0].trim() : headerList.get("x-real-ip") || "0.0.0.0";

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("UNAUTHENTICATED");
  }

  if (requireWrite) {
    const rl = await checkRateLimit("api", `onboarding-action:${user.id}`, { limit: 60, windowSeconds: 60 });
    if (!rl.allowed) {
      throw new Error("RATE_LIMITED");
    }
  }

  const { data: existingMembership } = await admin
    .from("organization_members")
    .select("organization_id, role, organizations(id, name, slug, business_segment, onboarding_completed)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  let resolvedWorkspaceId: string;
  let resolvedRole: OrganizationRole;
  let resolvedOrgName = "FLOWIK Workspace";
  let resolvedOrgSlug = `org-${user.id.slice(0, 6)}`;

  // Safe first-login bootstrap if user signed up via OAuth before checkout
  if (!existingMembership) {
    const orgName = user.user_metadata?.full_name
      ? `${String(user.user_metadata.full_name)}'s Workspace`
      : "FLOWIK Workspace";

    let bootstrappedOrg: { id: string; name: string; slug: string } | null = null;
    try {
      const rpcRes = await supabase.rpc("ensure_workspace", { p_nome: orgName });
      if (!rpcRes.error && typeof rpcRes.data === "string" && rpcRes.data) {
        const { data: tRow } = await admin
          .from("tenants")
          .select("organization_id")
          .eq("id", rpcRes.data)
          .maybeSingle();
        if (tRow?.organization_id) {
          const { data: oRow } = await admin
            .from("organizations")
            .select("id, name, slug")
            .eq("id", tRow.organization_id)
            .maybeSingle();
          if (oRow?.id) {
            bootstrappedOrg = {
              id: oRow.id as string,
              name: oRow.name as string,
              slug: oRow.slug as string,
            };
          }
        }
      }
    } catch {
      // Fallback below when rpc is unavailable in mocked environments
    }

    if (!bootstrappedOrg) {
      const slug = `org-${user.id.slice(0, 8)}-${Date.now().toString(36)}`;
      const { data: newOrg } = await admin
        .from("organizations")
        .insert({
          name: orgName,
          slug,
          owner_id: user.id,
          onboarding_completed: false,
          onboarding_step: 1,
        })
        .select("id, name, slug, business_segment, onboarding_completed")
        .single();

      if (!newOrg) {
        throw new Error("Unable to create workspace for user");
      }

      await admin.from("organization_members").upsert(
        {
          organization_id: newOrg.id,
          user_id: user.id,
          role: "owner",
        },
        { onConflict: "organization_id,user_id" }
      );
      bootstrappedOrg = {
        id: newOrg.id as string,
        name: newOrg.name as string,
        slug: newOrg.slug as string,
      };
    }

    // Attach 3-day Start trial row if no subscription exists yet
    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("id")
      .eq("organization_id", bootstrappedOrg.id)
      .maybeSingle();

    if (!existingSub) {
      const { data: startPlan } = await admin
        .from("plans")
        .select("id")
        .eq("slug", "starter")
        .maybeSingle();

      if (startPlan?.id) {
        const now = new Date();
        const trialEnd = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        await admin.from("subscriptions").upsert(
          {
            organization_id: bootstrappedOrg.id,
            plan_id: startPlan.id,
            status: "trialing",
            trial_ends_at: trialEnd.toISOString(),
            current_period_start: now.toISOString(),
            current_period_end: trialEnd.toISOString(),
            read_only_mode: false,
            ai_paused: false,
          },
          { onConflict: "organization_id", ignoreDuplicates: true }
        );
      }
    }

    resolvedWorkspaceId = bootstrappedOrg.id;
    resolvedRole = "owner";
    resolvedOrgName = bootstrappedOrg.name;
    resolvedOrgSlug = bootstrappedOrg.slug;
  } else {
    const orgRaw = Array.isArray(existingMembership.organizations)
      ? existingMembership.organizations[0]
      : existingMembership.organizations;
    const orgTyped = orgRaw as { name?: string; slug?: string } | null;

    resolvedWorkspaceId = existingMembership.organization_id as string;
    resolvedRole = existingMembership.role as OrganizationRole;
    resolvedOrgName = orgTyped?.name || "FLOWIK Workspace";
    resolvedOrgSlug = orgTyped?.slug || `org-${resolvedWorkspaceId.slice(0, 6)}`;
  }

  const workspaceId = resolvedWorkspaceId;
  const role = resolvedRole;
  const orgName = resolvedOrgName;
  const orgSlug = resolvedOrgSlug;

  const entitlements = await getServerWorkspaceEntitlements(workspaceId);
  const canMutateDecision = evaluateWorkspaceAccess({
    isAuthenticated: true,
    planSlug: entitlements.planSlug,
    role,
    subscriptionStatus: entitlements.subscriptionStatus,
    readOnlyMode: false,
    mfaVerifiedAal2: true,
    recentReauthVerified: true,
    resource: "api:onboarding:manage",
  });

  if (requireWrite && !canMutateDecision.allowed) {
    await emitSecurityEvent({
      organizationId: workspaceId,
      requestId,
      actorUserId: user.id,
      eventType: "onboarding_write_forbidden",
      resource: "api:onboarding:manage",
      severity: "warning",
      ipAddress,
      metadata: { role, code: canMutateDecision.code },
    });
    throw new Error(canMutateDecision.reason || "FORBIDDEN");
  }

  const tenantId = await ensureMirrorTenant(admin, workspaceId, orgName, orgSlug, user.id, role);

  return {
    admin,
    userId: user.id,
    workspaceId,
    organizationName: orgName,
    tenantId,
    role,
    canMutate: canMutateDecision.allowed,
    planSlug: entitlements.planSlug,
    isTrial: entitlements.isTrial,
    subscriptionStatus: entitlements.subscriptionStatus,
    requestId,
    ipAddress,
  };
}

/**
 * Recalculates workspace XP, level, streak & progress exclusively on the server
 * from verified `onboarding_progress` rows.
 */
export async function syncWorkspaceGamification(
  ctx: ServerOnboardingContext,
  preferredCurrentStep?: OnboardingStepKey
): Promise<void> {
  const visibleSteps = getVisibleStepsForPlan(ctx.planSlug);
  const { data: rows } = await ctx.admin
    .from("onboarding_progress")
    .select("*")
    .eq("workspace_id", ctx.workspaceId);

  const rowMap = new Map<string, { status: OnboardingStepStatus; xp: number; completed_at: string | null }>();
  for (const r of rows || []) {
    rowMap.set(r.step_key as string, {
      status: r.status as OnboardingStepStatus,
      xp: Number(r.xp || 0),
      completed_at: (r.completed_at as string | null) ?? null,
    });
  }

  let totalXp = 0;
  for (const step of visibleSteps) {
    const existing = rowMap.get(step.key);
    if (existing?.status === "completed") {
      // Authoritative XP comes from ONBOARDING_STEPS config, never trusting stored tamper
      totalXp += step.xp;
    }
  }

  const level = computeLevelFromXp(totalXp);

  // Determine active step pointer if not explicitly chosen
  let nextStepKey: OnboardingStepKey = preferredCurrentStep ?? "welcome";
  if (!preferredCurrentStep) {
    const firstPending = visibleSteps.find((s) => {
      const st = rowMap.get(s.key)?.status;
      return st !== "completed" && st !== "skipped";
    });
    nextStepKey = firstPending ? firstPending.key : visibleSteps[visibleSteps.length - 1].key;
  }

  const { data: stateRow } = await ctx.admin
    .from("onboarding_workspace_state")
    .select("streak_days, last_active_date, founder_badge_unlocked, completed_at")
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();

  const today = new Date().toISOString().slice(0, 10);
  let streakDays = Number(stateRow?.streak_days || 1);
  if (ctx.isTrial && stateRow?.last_active_date && stateRow.last_active_date !== today) {
    const prevDate = new Date(`${stateRow.last_active_date}T00:00:00Z`);
    const curDate = new Date(`${today}T00:00:00Z`);
    const diffDays = Math.round((curDate.getTime() - prevDate.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays === 1) {
      streakDays += 1;
    } else if (diffDays > 1) {
      // Trial streak resets silently with zero penalty
      streakDays = 1;
    }
  }

  await ctx.admin.from("onboarding_workspace_state").upsert(
    {
      workspace_id: ctx.workspaceId,
      current_step_key: nextStepKey,
      total_xp: totalXp,
      level_index: level.level,
      streak_days: ctx.isTrial ? Math.max(1, streakDays) : 0,
      last_active_date: today,
    },
    { onConflict: "workspace_id" }
  );

  // Persist current onboarding step index on profiles (source of truth for cross-provider resume)
  try {
    await ctx.admin
      .from("profiles")
      .update({ onboarding_passo: getStepDefinition(nextStepKey).index })
      .eq("id", ctx.userId);
  } catch {
    // Non-fatal in case profiles update is skipped in tests
  }

  // Ensure current_step_key has a row if untouched
  if (!rowMap.has(nextStepKey)) {
    await ctx.admin.from("onboarding_progress").upsert(
      {
        workspace_id: ctx.workspaceId,
        user_id: ctx.userId,
        step_key: nextStepKey,
        status: "current",
        xp: 0,
      },
      { onConflict: "workspace_id,step_key" }
    );
  }
}

export async function markStepCompletedServer(
  ctx: ServerOnboardingContext,
  stepKey: OnboardingStepKey,
  metadata: Record<string, unknown> = {}
): Promise<OnboardingBadgeKey | null> {
  const def = getStepDefinition(stepKey);
  const nowIso = new Date().toISOString();

  await ctx.admin.from("onboarding_progress").upsert(
    {
      workspace_id: ctx.workspaceId,
      user_id: ctx.userId,
      step_key: stepKey,
      status: "completed",
      xp: def.xp,
      completed_at: nowIso,
      metadata,
    },
    { onConflict: "workspace_id,step_key" }
  );

  let unlockedBadge: OnboardingBadgeKey | null = null;
  if (def.badgeOnComplete) {
    const meta = ONBOARDING_BADGE_META[def.badgeOnComplete];
    const { data: existingBadge } = await ctx.admin
      .from("achievements")
      .select("id")
      .eq("workspace_id", ctx.workspaceId)
      .eq("badge_key", def.badgeOnComplete)
      .maybeSingle();

    if (!existingBadge) {
      await ctx.admin.from("achievements").insert({
        workspace_id: ctx.workspaceId,
        user_id: ctx.userId,
        badge_key: def.badgeOnComplete,
        xp_bonus: meta.xpBonus,
      });
      unlockedBadge = def.badgeOnComplete;
    }
  }

  const nextKey = getNextStepKey(stepKey, ctx.planSlug);
  await syncWorkspaceGamification(ctx, nextKey);

  await emitSecurityEvent({
    organizationId: ctx.workspaceId,
    requestId: ctx.requestId,
    actorUserId: ctx.userId,
    eventType: `onboarding_step_completed:${stepKey}`,
    resource: "route:/onboarding",
    severity: "info",
    ipAddress: ctx.ipAddress,
    metadata: { xpAwarded: def.xp, unlockedBadge },
  });

  await recordServerOnboardingAnalytics({
    workspaceId: ctx.workspaceId,
    userId: ctx.userId,
    eventName: "step_completed",
    stepKey,
    metadata: { xpAwarded: def.xp, unlockedBadge },
  });

  return unlockedBadge;
}

export async function upsertOnboardingResponses(
  ctx: ServerOnboardingContext,
  patch: Record<string, unknown>,
  options?: { markCompleted?: boolean }
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const [existingRes, profileRes] = await Promise.all([
      ctx.admin
        .from("onboarding_responses")
        .select("answers, completed, completed_at, user_email, user_name")
        .eq("workspace_id", ctx.workspaceId)
        .eq("user_id", ctx.userId)
        .maybeSingle(),
      ctx.admin
        .from("profiles")
        .select("nome, full_name, email")
        .eq("id", ctx.userId)
        .maybeSingle(),
    ]);

    const prevAnswers =
      existingRes.data?.answers &&
      typeof existingRes.data.answers === "object" &&
      !Array.isArray(existingRes.data.answers)
        ? (existingRes.data.answers as Record<string, unknown>)
        : {};

    const mergedAnswers: Record<string, unknown> = { ...prevAnswers, ...patch };

    let userEmail =
      (profileRes.data?.email as string | null) ||
      (existingRes.data?.user_email as string | null) ||
      null;
    let userName =
      (profileRes.data?.nome as string | null) ||
      (profileRes.data?.full_name as string | null) ||
      (existingRes.data?.user_name as string | null) ||
      null;

    if (!userEmail || !userName) {
      try {
        const authUser = await ctx.admin.auth.admin.getUserById(ctx.userId);
        const u = authUser.data?.user;
        if (!userEmail && u?.email) userEmail = u.email;
        if (!userName && u?.user_metadata) {
          userName =
            String(
              u.user_metadata.full_name || u.user_metadata.nome || u.user_metadata.name || ""
            ).trim() || null;
        }
      } catch {
        // Non-fatal fallback
      }
    }

    const markCompleted = Boolean(options?.markCompleted);
    const alreadyCompleted = Boolean(existingRes.data?.completed);

    await ctx.admin.from("onboarding_responses").upsert(
      {
        workspace_id: ctx.workspaceId,
        user_id: ctx.userId,
        tenant_id: ctx.tenantId,
        user_email: userEmail,
        user_name: userName,
        organization_name: ctx.organizationName,
        answers: mergedAnswers,
        completed: markCompleted || alreadyCompleted,
        completed_at:
          (existingRes.data?.completed_at as string | null) ||
          (markCompleted ? nowIso : null),
        updated_at: nowIso,
      },
      { onConflict: "workspace_id,user_id" }
    );
  } catch {
    // Non-blocking so onboarding never stalls if the new table is not yet applied
  }
}

export async function buildOnboardingSnapshot(ctx: ServerOnboardingContext): Promise<OnboardingSnapshot> {
  await syncWorkspaceGamification(ctx);

  const [
    orgRes,
    profileRes,
    stateRes,
    progressRes,
    achievementsRes,
    membersRes,
    invitesRes,
    waRes,
    agentRes,
    docsRes,
    skillsRes,
    productsRes,
    integrationsRes,
    pipelineRes,
    stagesRes,
    privacyRes,
  ] = await Promise.all([
    ctx.admin
      .from("organizations")
      .select("name, business_segment, onboarding_completed")
      .eq("id", ctx.workspaceId)
      .maybeSingle(),
    ctx.admin
      .from("profiles")
      .select("onboarding_passo, onboarding_concluido_em")
      .eq("id", ctx.userId)
      .maybeSingle(),
    ctx.admin
      .from("onboarding_workspace_state")
      .select("*")
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle(),
    ctx.admin
      .from("onboarding_progress")
      .select("step_key, status, xp, completed_at, metadata")
      .eq("workspace_id", ctx.workspaceId),
    ctx.admin
      .from("achievements")
      .select("badge_key, unlocked_at, xp_bonus")
      .eq("workspace_id", ctx.workspaceId)
      .order("unlocked_at", { ascending: true }),
    ctx.admin
      .from("organization_members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.workspaceId),
    ctx.admin
      .from("workspace_invites")
      .select("id, email, role, status, created_at")
      .eq("workspace_id", ctx.workspaceId)
      .neq("status", "revoked")
      .order("created_at", { ascending: false }),
    ctx.admin
      .from("whatsapp_sessions")
      .select("session_name, status, numero, nome_perfil")
      .eq("tenant_id", ctx.tenantId)
      .limit(1)
      .maybeSingle(),
    ctx.admin
      .from("ai_agents")
      .select("id, personalidade, prompt, horarios, integracoes_config")
      .eq("tenant_id", ctx.tenantId)
      .limit(1)
      .maybeSingle(),
    ctx.admin
      .from("agent_knowledge")
      .select("id, titulo, conteudo, criado_em")
      .eq("tenant_id", ctx.tenantId)
      .order("criado_em", { ascending: false }),
    ctx.admin
      .from("agent_skills")
      .select("id, nome, descricao")
      .eq("tenant_id", ctx.tenantId)
      .order("criado_em", { ascending: false }),
    ctx.admin
      .from("products")
      .select("id, nome, preco, descricao")
      .eq("tenant_id", ctx.tenantId)
      .order("criado_em", { ascending: false }),
    ctx.admin
      .from("channel_integrations")
      .select("channel, status, public_config")
      .eq("organization_id", ctx.workspaceId)
      .in("channel", ["google_calendar", "google_sheets", "webhooks"]),
    ctx.admin
      .from("pipelines")
      .select("name")
      .eq("organization_id", ctx.workspaceId)
      .limit(1)
      .maybeSingle(),
    ctx.admin
      .from("pipeline_stages")
      .select("id, nome, cor, ordem")
      .eq("tenant_id", ctx.tenantId)
      .order("ordem", { ascending: true }),
    ctx.admin
      .from("workspace_privacy_settings")
      .select("ai_disclosure_enabled, ai_disclosure_text")
      .eq("organization_id", ctx.workspaceId)
      .maybeSingle(),
  ]);

  const stateRow = stateRes.data;
  const progressMap = new Map<string, OnboardingStepState>();
  for (const row of progressRes.data || []) {
    progressMap.set(row.step_key as string, {
      stepKey: row.step_key as OnboardingStepKey,
      status: row.status as OnboardingStepStatus,
      xp: Number(row.xp || 0),
      completedAt: (row.completed_at as string | null) ?? null,
      metadata: ((row.metadata as Record<string, unknown>) || {}),
    });
  }

  const experiments = resolveOnboardingExperiments(ctx.workspaceId);
  const orderedDefs = applyExperimentStepOrder(
    getVisibleStepsForPlan(ctx.planSlug),
    experiments.orderVariant
  );
  const profileStepIdx = Number(profileRes.data?.onboarding_passo ?? 0);
  const profileStepDef =
    orderedDefs.find((d) => d.index === profileStepIdx) || orderedDefs[0];
  const rawStepKey =
    (stateRow?.current_step_key as OnboardingStepKey | undefined) ||
    profileStepDef?.key ||
    orderedDefs[0].key;
  const currentStepKey: OnboardingStepKey = orderedDefs.some((d) => d.key === rawStepKey)
    ? rawStepKey
    : orderedDefs.find((d) => {
        const st = progressMap.get(d.key)?.status;
        return st !== "completed" && st !== "skipped";
      })?.key || orderedDefs[orderedDefs.length - 1].key;

  if (!stateRow || (progressRes.data || []).length === 0) {
    await recordServerOnboardingAnalytics({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      eventName: "onboarding_started",
      stepKey: currentStepKey,
    });
  }

  const steps: OnboardingStepState[] = orderedDefs.map((def) => {
    const found = progressMap.get(def.key);
    if (found) return found;
    return {
      stepKey: def.key,
      status: def.key === currentStepKey ? "current" : "locked",
      xp: 0,
      completedAt: null,
      metadata: {},
    };
  });

  const limits = getEffectiveWorkspaceLimits({
    planSlug: ctx.planSlug,
    isTrialing: ctx.isTrial,
  });

  const personalization = (stateRow?.personalization as Record<string, string> | undefined) || {};
  const qualMeta = (progressMap.get("qualification")?.metadata as { questions?: string[] } | undefined) || {};
  const rawAgentHorarios = agentRes.data?.horarios;
  const legacyHorariosObj =
    rawAgentHorarios && typeof rawAgentHorarios === "object" && !Array.isArray(rawAgentHorarios)
      ? (rawAgentHorarios as Record<string, unknown>)
      : null;
  const faqDoc = (docsRes.data || []).find((d) => d.titulo === "FAQs Rápidas");

  const totalXp = Number(stateRow?.total_xp || 0);
  const activeMembers = Number(membersRes.count || 1);
  const pendingInvites = (invitesRes.data || []).map((i) => ({
    id: i.id as string,
    email: i.email as string,
    role: i.role as string,
    status: i.status as string,
    createdAt: i.created_at as string,
  }));

  return {
    workspaceId: ctx.workspaceId,
    organizationName: orgRes.data?.name || ctx.organizationName,
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    role: ctx.role,
    canMutate: ctx.canMutate,
    planSlug: ctx.planSlug,
    isTrial: ctx.isTrial,
    subscriptionStatus: ctx.subscriptionStatus,
    onboardingCompleted: Boolean(
      profileRes.data?.onboarding_concluido_em || orgRes.data?.onboarding_completed
    ),
    currentStepKey,
    totalXp,
    level: computeLevelFromXp(totalXp),
    streakDays: Number(stateRow?.streak_days || (ctx.isTrial ? 1 : 0)),
    founderBadgeUnlocked: Boolean(stateRow?.founder_badge_unlocked),
    personalization: {
      goal: (personalization.goal as OnboardingGoalKey) || "qualify",
      segment:
        (personalization.segment as OnboardingSegmentKey) ||
        ((orgRes.data?.business_segment as OnboardingSegmentKey) || "saas"),
      timezone: personalization.timezone || "America/Sao_Paulo",
      language: personalization.language || "pt-BR",
    },
    steps,
    achievements: (achievementsRes.data || []).map((a) => ({
      badgeKey: a.badge_key as OnboardingBadgeKey,
      unlockedAt: a.unlocked_at as string,
      xpBonus: Number(a.xp_bonus || 0),
    })),
    limits: {
      maxLeadsPerMonth: limits.maxLeadsPerMonth,
      maxUsers: limits.maxUsers,
      aiCreditsMonthly: limits.aiCreditsMonthly,
      maxPipelines: limits.maxPipelines,
      customStages: limits.customStages,
      maxWhatsappNumbers: limits.maxWhatsappNumbers,
    },
    seatsUsed: activeMembers + pendingInvites.filter((i) => i.status === "pending").length,
    pendingInvites,
    whatsapp: {
      sessionName: waRes.data?.session_name || `flowik-${ctx.workspaceId.slice(0, 8)}`,
      status:
        (waRes.data?.status as "STOPPED" | "STARTING" | "SCAN_QR_CODE" | "WORKING" | "FAILED") ||
        "STOPPED",
      phoneNumber: waRes.data?.numero ?? null,
      profileName: waRes.data?.nome_perfil ?? null,
    },
    knowledge: {
      description: agentRes.data?.prompt || "",
      tone:
        (agentRes.data?.personalidade as "consultative" | "friendly" | "executive") || "consultative",
      faqs: faqDoc?.conteudo || "",
      docs: (docsRes.data || []).map((d) => ({
        id: d.id as string,
        title: d.titulo as string,
        excerpt: String(d.conteudo || "").slice(0, 140),
        createdAt: d.criado_em as string,
      })),
      skills: (skillsRes.data || []).map((s) => ({
        id: s.id as string,
        nome: s.nome as string,
        descricao: (s.descricao as string) || "",
      })),
      products: (productsRes.data || []).map((p) => ({
        id: p.id as string,
        nome: p.nome as string,
        preco: p.preco != null ? Number(p.preco) : null,
        descricao: (p.descricao as string) || "",
      })),
      integracoesConfig:
        agentRes.data?.integracoes_config &&
        typeof agentRes.data.integracoes_config === "object" &&
        !Array.isArray(agentRes.data.integracoes_config)
          ? (agentRes.data.integracoes_config as Record<string, { ler?: boolean; enviar?: boolean }>)
          : {},
      connectedIntegrations: Object.fromEntries(
        (integrationsRes.data || []).map((row) => {
          const pub = (row.public_config as Record<string, unknown> | null) || {};
          return [
            String(row.channel),
            {
              connected: row.status === "connected",
              email: typeof pub.connectedEmail === "string" ? pub.connectedEmail : null,
            },
          ];
        })
      ),
    },
    qualification: {
      questions: Array.isArray(qualMeta.questions) ? qualMeta.questions : [],
    },
    funnel: {
      pipelineName: pipelineRes.data?.name || "Pipeline Principal",
      stages: (stagesRes.data || []).map((s) => ({
        id: s.id as string,
        name: s.nome as string,
        color: s.cor as string,
        order: Number(s.ordem || 0),
      })),
    },
    sandbox: {
      messagesUsed: Number(stateRow?.sandbox_messages_used || 0),
      maxMessages: ONBOARDING_REWARD_CONFIG.sandboxMaxMessagesPerWorkspace,
      creditsUsed: Number(stateRow?.sandbox_credits_used || 0),
      maxCredits: ONBOARDING_REWARD_CONFIG.sandboxMaxCreditsPerWorkspace,
    },
    launch: {
      aiDisclosureEnabled: privacyRes.data?.ai_disclosure_enabled ?? true,
      aiDisclosureText:
        privacyRes.data?.ai_disclosure_text ||
        "Você está falando com a assistente de IA da Flowik.",
      humanHandoffEnabled: Boolean(legacyHorariosObj?.human_handoff_enabled ?? true),
      businessHoursConfirmed: Array.isArray(rawAgentHorarios)
        ? true
        : Boolean(legacyHorariosObj?.business_hours_confirmed ?? true),
    },
    experiments,
  };
}
