import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { evaluateOrganizationAccess } from "@/lib/billing/subscription-state";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";
import { disconnectExpiredTrialSessionsForWorkspace } from "@/lib/whatsapp/trial-cleanup";

export async function GET(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      {
        ...evaluateOrganizationAccess({
          isAuthenticated: false,
          hasOrganization: false,
          onboardingCompleted: false,
          subscription: null,
        }),
        requestId,
      },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      {
        ...evaluateOrganizationAccess({
          isAuthenticated: false,
          hasOrganization: false,
          onboardingCompleted: false,
          subscription: null,
        }),
        requestId,
      },
      { status: 401 }
    );
  }

  const rl = await checkRateLimit("api", `access:${user.id}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl);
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

  const [membershipRes, profileRes] = await Promise.all([
    admin
      .from("organization_members")
      .select("organization_id, role, organizations(*)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("is_super_admin, onboarding_passo, onboarding_concluido_em")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  const membership = membershipRes.data;
  const userProfile = profileRes.data;
  const isSuperAdmin = Boolean(userProfile?.is_super_admin);
  const onboardingStep = Number(userProfile?.onboarding_passo ?? 0);
  const onboardingCompletedAt = (userProfile?.onboarding_concluido_em as string | null) ?? null;

  const org = membership?.organizations
    ? Array.isArray(membership.organizations)
      ? membership.organizations[0]
      : membership.organizations
    : null;

  if (!membership || !org) {
    return NextResponse.json({
      ...evaluateOrganizationAccess({
        isAuthenticated: true,
        hasOrganization: false,
        onboardingCompleted: isSuperAdmin,
        subscription: null,
      }),
      requestId,
      mfaLevel,
      isSuperAdmin,
      onboardingStep,
      onboardingCompletedAt,
      user: { id: user.id, email: user.email },
      organization: null,
      subscription: null,
      entitlements: null,
      usageCounters: null,
      role: null,
    });
  }

  const { data: subscription } = await admin
    .from("subscriptions")
    .select("*, plan:plans(*)")
    .eq("organization_id", membership.organization_id)
    .maybeSingle();

  const entitlements = await getServerWorkspaceEntitlements(membership.organization_id);

  const periodStart = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
  )
    .toISOString()
    .slice(0, 10);

  const { data: usageCounters } = await admin
    .from("usage_counters")
    .select("*")
    .eq("organization_id", membership.organization_id)
    .eq("period_start", periodStart)
    .maybeSingle();

  const onboardingCompleted = Boolean(
    isSuperAdmin || onboardingCompletedAt || org.onboarding_completed
  );

  const access = evaluateOrganizationAccess({
    isAuthenticated: true,
    hasOrganization: true,
    onboardingCompleted,
    subscription,
  });

  if (
    !isSuperAdmin &&
    (access.subscriptionStatus === "incomplete_expired" ||
      (subscription?.status === "trialing" &&
        subscription?.trial_ends_at &&
        new Date(subscription.trial_ends_at).getTime() <= Date.now()))
  ) {
    await disconnectExpiredTrialSessionsForWorkspace(admin, membership.organization_id).catch(
      () => undefined
    );
  }

  return NextResponse.json(
    {
      ...access,
      requestId,
      mfaLevel,
      isSuperAdmin,
      onboardingStep,
      onboardingCompletedAt,
      user: { id: user.id, email: user.email, full_name: user.user_metadata?.full_name ?? null },
      organization: org,
      subscription: subscription ?? null,
      entitlements,
      usageCounters: usageCounters ?? {
        leads_used: 0,
        ai_credits_used: 0,
        ai_credits_reserved: 0,
        active_users: 1,
        whatsapp_numbers: 0,
      },
      role: membership.role,
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
