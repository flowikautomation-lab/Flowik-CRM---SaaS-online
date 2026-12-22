import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateWorkspaceAccess,
  type WorkspaceAccessDecision,
} from "@config/access";
import {
  PLAN_FEATURES,
  normalizePlanSlug,
  type CanonicalPlanSlug,
  type FeatureKey,
} from "@config/plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { emitSecurityEvent } from "@/lib/security/audit";
import {
  evaluateSessionFreshness,
  extractClientIp,
  hasRecentReauth,
  verifyCsrfOrigin,
} from "@/lib/security/session";
import type { OrganizationRole, SubscriptionStatus } from "@/types/saas";

export interface WorkspaceEntitlementsData {
  planSlug: CanonicalPlanSlug;
  subscriptionStatus: SubscriptionStatus | "pending";
  effectiveLimits: Record<string, number | boolean | string | null>;
  enabledFeatures: FeatureKey[];
  isTrial: boolean;
  readOnly: boolean;
  aiPaused: boolean;
  trialEndsAt: string | null;
}

export interface AuthorizedWorkspaceContext {
  requestId: string;
  userId: string;
  userEmail: string | null;
  organizationId: string;
  role: OrganizationRole;
  mfaLevel: "aal1" | "aal2";
  lastSignInAt: string | null;
  entitlements: WorkspaceEntitlementsData;
  ipAddress: string;
}

export interface AuthorizeOptions {
  organizationId?: string | null;
  requireMfa?: boolean;
  requireReauth?: boolean;
  skipCsrf?: boolean;
  featureKey?: FeatureKey;
}

// Short in-process L1 entitlements cache (60s TTL, explicitly invalidated on billing webhooks)
const memoryEntitlementsCache = new Map<
  string,
  { expiresAtMs: number; data: WorkspaceEntitlementsData }
>();

export function invalidateEntitlementsCache(organizationId: string): void {
  memoryEntitlementsCache.delete(organizationId);
}

export async function getServerWorkspaceEntitlements(
  organizationId: string,
  forceRefresh = false
): Promise<WorkspaceEntitlementsData> {
  const nowMs = Date.now();
  if (!forceRefresh) {
    const cached = memoryEntitlementsCache.get(organizationId);
    if (cached && cached.expiresAtMs > nowMs) {
      return cached.data;
    }
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error("Supabase admin client unavailable.");
  }

  if (!forceRefresh) {
    const { data: row } = await admin
      .from("workspace_entitlements")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (row && row.expires_at && new Date(row.expires_at).getTime() > nowMs) {
      const parsed: WorkspaceEntitlementsData = {
        planSlug: normalizePlanSlug(row.plan_slug) ?? "start",
        subscriptionStatus: row.subscription_status as SubscriptionStatus,
        effectiveLimits: (row.effective_limits as Record<string, number | boolean | string | null>) || {},
        enabledFeatures: (row.enabled_features as FeatureKey[]) || [],
        isTrial: Boolean(row.is_trial),
        readOnly: Boolean(row.read_only),
        aiPaused: Boolean(row.ai_paused),
        trialEndsAt: null,
      };
      memoryEntitlementsCache.set(organizationId, { expiresAtMs: nowMs + 60_000, data: parsed });
      return parsed;
    }
  }

  const { data: refreshed, error } = await admin.rpc("refresh_workspace_entitlements", {
    p_organization_id: organizationId,
  });

  if (error || !refreshed) {
    // Safe fallback: read-only start if subscription missing
    const fallback: WorkspaceEntitlementsData = {
      planSlug: "start",
      subscriptionStatus: "pending",
      effectiveLimits: { maxLeadsPerMonth: 50, maxUsers: 2, aiCreditsMonthly: 50, maxPipelines: 1 },
      enabledFeatures: [],
      isTrial: false,
      readOnly: true,
      aiPaused: true,
      trialEndsAt: null,
    };
    return fallback;
  }

  const { data: sub } = await admin
    .from("subscriptions")
    .select("trial_ends_at")
    .eq("organization_id", organizationId)
    .maybeSingle();

  const data: WorkspaceEntitlementsData = {
    planSlug: normalizePlanSlug(refreshed.plan_slug) ?? "start",
    subscriptionStatus: (refreshed.subscription_status || "pending") as SubscriptionStatus,
    effectiveLimits:
      (refreshed.effective_limits as Record<string, number | boolean | string | null>) || {},
    enabledFeatures: (refreshed.enabled_features as FeatureKey[]) || [],
    isTrial: Boolean(refreshed.is_trial),
    readOnly: Boolean(refreshed.read_only),
    aiPaused: Boolean(refreshed.ai_paused),
    trialEndsAt: sub?.trial_ends_at ?? null,
  };

  memoryEntitlementsCache.set(organizationId, { expiresAtMs: nowMs + 60_000, data });
  return data;
}

export async function authorizeWorkspaceRequest(
  req: NextRequest,
  resource: Parameters<typeof evaluateWorkspaceAccess>[0]["resource"],
  options: AuthorizeOptions = {}
): Promise<
  | { ok: true; ctx: AuthorizedWorkspaceContext }
  | { ok: false; response: NextResponse }
> {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);

  if (!options.skipCsrf && !verifyCsrfOrigin(req)) {
    await emitSecurityEvent({
      requestId,
      eventType: "csrf_origin_rejected",
      resource,
      severity: "warning",
      ipAddress,
      metadata: { origin: req.headers.get("origin") },
    });
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden cross-origin request", code: "csrf_rejected" }, { status: 403 }),
    };
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Auth service not configured" }, { status: 503 }),
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required", code: "unauthorized" }, { status: 401 }),
    };
  }

  const rawActivity = req.cookies.get("flowik_last_activity")?.value;
  const parsedActivityMs = rawActivity ? Number(rawActivity) : NaN;
  const lastActivityIso =
    Number.isFinite(parsedActivityMs) && parsedActivityMs > 0
      ? new Date(parsedActivityMs).toISOString()
      : undefined;
  const enforceStrictLifetime =
    readServerEnv("FLOWIK_ENFORCE_STRICT_SESSION_LIFETIME") === "true";

  const freshness = evaluateSessionFreshness({
    createdAtIso: enforceStrictLifetime ? user.created_at : undefined,
    lastSignInAtIso: enforceStrictLifetime ? user.last_sign_in_at : undefined,
    lastActivityIso,
  });

  if (!freshness.valid) {
    await emitSecurityEvent({
      requestId,
      actorUserId: user.id,
      eventType: "session_expired",
      resource,
      severity: "info",
      ipAddress,
      metadata: { reason: freshness.reason },
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Session expired. Please sign in again.", code: freshness.reason || "session_expired" },
        { status: 401 }
      ),
    };
  }

  let mfaLevel: "aal1" | "aal2" = "aal1";
  try {
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalData?.currentLevel === "aal2") {
      mfaLevel = "aal2";
    }
  } catch {
    mfaLevel = "aal1";
  }

  // Anti-IDOR strict workspace membership lookup
  const requestedOrgId =
    options.organizationId || req.headers.get("x-organization-id") || null;

  let memberQuery = admin
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", user.id);

  if (requestedOrgId) {
    memberQuery = memberQuery.eq("organization_id", requestedOrgId);
  }

  const { data: membership } = await memberQuery.limit(1).maybeSingle();

  let organizationId: string | null = membership?.organization_id
    ? (membership.organization_id as string)
    : null;
  let role: OrganizationRole | null = membership?.role
    ? (membership.role as OrganizationRole)
    : null;

  // Fallback sync check against tenant_members (active members only) when organization_members is lagging
  if (!organizationId || !role) {
    const { data: tmRows } = await admin
      .from("tenant_members")
      .select("role, ativo, tenant:tenants!inner(id, organization_id)")
      .eq("user_id", user.id)
      .eq("ativo", true);

    if (Array.isArray(tmRows) && tmRows.length > 0) {
      const normalizedRows = tmRows
        .map((row) => {
          const tObj = Array.isArray(row.tenant) ? row.tenant[0] : row.tenant;
          const orgId = tObj && typeof tObj.organization_id === "string" ? tObj.organization_id : null;
          const rawRole = String(row.role || "agente");
          const mappedRole: OrganizationRole =
            rawRole === "owner" ? "owner" : rawRole === "admin" ? "admin" : "agent";
          return { orgId, role: mappedRole };
        })
        .filter((r): r is { orgId: string; role: "owner" | "admin" | "agent" } => Boolean(r.orgId));

      const matched = requestedOrgId
        ? normalizedRows.find((r) => r.orgId === requestedOrgId)
        : normalizedRows.sort((a, b) => {
            const rank = (r: OrganizationRole) => (r === "owner" ? 0 : r === "admin" ? 1 : 2);
            return rank(a.role) - rank(b.role);
          })[0];

      if (matched) {
        organizationId = matched.orgId;
        role = matched.role;
      }
    }
  }

  if (!organizationId || !role) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_super_admin === true) {
      let orgQuery = admin.from("organizations").select("id");
      orgQuery = requestedOrgId
        ? orgQuery.eq("id", requestedOrgId)
        : orgQuery.order("created_at", { ascending: true });
      const { data: org } = await orgQuery.limit(1).maybeSingle();
      if (org?.id) {
        organizationId = org.id as string;
        role = "owner";
      }
    }
  }

  if (!organizationId || !role) {
    await emitSecurityEvent({
      organizationId: requestedOrgId,
      requestId,
      actorUserId: user.id,
      eventType: "idor_or_missing_membership",
      resource,
      severity: requestedOrgId ? "warning" : "info",
      ipAddress,
      metadata: { requestedOrgId },
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Workspace access denied", code: "forbidden" },
        { status: 403 }
      ),
    };
  }

  const entitlements = await getServerWorkspaceEntitlements(organizationId);

  const isTrialExpired = Boolean(
    entitlements.isTrial &&
      entitlements.trialEndsAt &&
      new Date(entitlements.trialEndsAt).getTime() <= Date.now()
  );

  if (options.featureKey) {
    const featMeta = PLAN_FEATURES[options.featureKey];
    if (featMeta?.status === "coming_soon") {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `Feature "${options.featureKey}" is not yet available.`,
            code: "feature_coming_soon",
            requiredPlan: featMeta.minimumPlan,
          },
          { status: 403 }
        ),
      };
    }
  }

  const mfaEnforcedInRuntime = readServerEnv("FLOWIK_ENFORCE_STRICT_MFA") === "true";
  const decision: WorkspaceAccessDecision = evaluateWorkspaceAccess({
    isAuthenticated: true,
    planSlug: entitlements.planSlug,
    role,
    resource,
    subscriptionStatus: entitlements.subscriptionStatus,
    readOnlyMode: entitlements.readOnly || isTrialExpired,
    mfaVerifiedAal2: mfaEnforcedInRuntime ? mfaLevel === "aal2" : options.requireMfa ? mfaLevel === "aal2" : true,
    recentReauthVerified: options.requireReauth ? hasRecentReauth(user.last_sign_in_at) : true,
  });

  if (!decision.allowed) {
    await emitSecurityEvent({
      organizationId,
      requestId,
      actorUserId: user.id,
      eventType: `access_denied:${decision.code}`,
      resource,
      severity: "warning",
      ipAddress,
      metadata: {
        role,
        planSlug: entitlements.planSlug,
        requiredPlan: decision.minimumPlan,
      },
    });

    return {
      ok: false,
      response: NextResponse.json(
        {
          error: decision.reason,
          code: decision.code,
          requiredPlan: decision.minimumPlan ?? null,
        },
        { status: decision.httpStatus === 401 ? 401 : 403 }
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      requestId,
      userId: user.id,
      userEmail: user.email ?? null,
      organizationId,
      role,
      mfaLevel,
      lastSignInAt: user.last_sign_in_at ?? null,
      entitlements,
      ipAddress,
    },
  };
}
