import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isValidPlanSlug } from "@/lib/billing/plan-catalog";

export const TRIAL_DURATION_MS = 3 * 24 * 60 * 60 * 1000;

export function getSafeRedirectPath(raw: string | null | undefined): string | null {
  if (
    raw &&
    raw.startsWith("/") &&
    !raw.startsWith("//") &&
    raw !== "/login" &&
    !raw.startsWith("/login?") &&
    !raw.startsWith("/auth/callback")
  ) {
    return raw;
  }
  return null;
}

function getWorkspaceDisplayName(user: Pick<User, "email" | "user_metadata">): string {
  const rawName =
    (typeof user.user_metadata?.nome === "string" && user.user_metadata.nome.trim()) ||
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()) ||
    "";
  if (rawName) return `${rawName}'s Workspace`;
  const emailPrefix = user.email?.split("@")[0]?.trim();
  return emailPrefix ? `${emailPrefix}'s Workspace` : "Meu workspace";
}

export async function ensureUserWorkspaceAndTrial(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  user: Pick<User, "id" | "email" | "user_metadata">;
}): Promise<{ organizationId: string | null; tenantId: string | null }> {
  const { supabase, admin, user } = params;
  const workspaceName = getWorkspaceDisplayName(user);

  let tenantId: string | null = null;
  let organizationId: string | null = null;

  // 1) Primary path: idempotent advisory-locked RPC ensure_workspace()
  try {
    const rpcRes = await supabase.rpc("ensure_workspace", { p_nome: workspaceName });
    if (!rpcRes.error && typeof rpcRes.data === "string" && rpcRes.data) {
      tenantId = rpcRes.data;
    }
  } catch {
    // Fall through to membership lookup/bootstrap below
  }

  // 2) Resolve organization_id from tenantId if available
  if (tenantId) {
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id, organization_id")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenantRow?.organization_id) {
      organizationId = String(tenantRow.organization_id);
    }
  }

  // 3) Lookup existing membership (owner first)
  if (!organizationId) {
    const { data: membership } = await admin
      .from("organization_members")
      .select("organization_id, role")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membership?.organization_id) {
      organizationId = String(membership.organization_id);
    }
  }

  // 4) Fallback creation if ensure_workspace() wasn't available
  if (!organizationId) {
    const slugBase = workspaceName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "workspace";
    const slug = `${slugBase.slice(0, 32)}-${user.id.slice(0, 6)}-${Date.now().toString(36)}`;

    const { data: newOrg } = await admin
      .from("organizations")
      .insert({
        name: workspaceName,
        slug,
        owner_id: user.id,
        onboarding_completed: false,
        onboarding_step: 1,
      })
      .select("id")
      .single();

    if (newOrg?.id) {
      organizationId = String(newOrg.id);
      await admin.from("organization_members").upsert(
        {
          organization_id: organizationId,
          user_id: user.id,
          role: "owner",
        },
        { onConflict: "organization_id,user_id" }
      );
    }
  }

  if (organizationId && !tenantId) {
    const { data: tRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (tRow?.id) {
      tenantId = String(tRow.id);
    }
  }

  // 5) Ensure new workspace starts with a 3-day free trial (never overwrite existing subscription)
  if (organizationId) {
    // Link any pending affiliate referral recorded at email-OTP signup to this organization
    await admin
      .from("affiliate_referrals")
      .update({ referred_organization_id: organizationId })
      .eq("referred_user_id", user.id)
      .is("referred_organization_id", null);

    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("id, status")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (!existingSub) {
      const { data: startPlan } = await admin
        .from("plans")
        .select("id")
        .eq("slug", "starter")
        .maybeSingle();

      if (startPlan?.id) {
        const now = new Date();
        const trialEnd = new Date(now.getTime() + TRIAL_DURATION_MS);
        await admin.from("subscriptions").upsert(
          {
            organization_id: organizationId,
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
  }

  return { organizationId, tenantId };
}

export interface PostAuthResolution {
  nextPath: string;
  organizationId: string | null;
  tenantId: string | null;
  isSuperAdmin: boolean;
  onboardingCompleted: boolean;
  onboardingStep: number;
}

export async function resolvePostAuthRoute(params: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  user: Pick<User, "id" | "email" | "user_metadata">;
  redirectParam?: string | null;
  planParam?: string | null;
  billingParam?: string | null;
  modeParam?: string | null;
}): Promise<PostAuthResolution> {
  const { supabase, admin, user, redirectParam, planParam, billingParam, modeParam } = params;
  const safeRedirect = getSafeRedirectPath(redirectParam);
  const safeBilling =
    billingParam === "monthly" || billingParam === "annual" || billingParam === "biennial"
      ? billingParam
      : "annual";
  const isDirectCheckout =
    typeof modeParam === "string" && modeParam.trim().toLowerCase() === "direct";

  const { organizationId, tenantId } = await ensureUserWorkspaceAndTrial({
    supabase,
    admin,
    user,
  });

  const [profileRes, orgRes] = await Promise.all([
    admin
      .from("profiles")
      .select("is_super_admin, onboarding_passo, onboarding_concluido_em")
      .eq("id", user.id)
      .maybeSingle(),
    organizationId
      ? admin
          .from("organizations")
          .select("onboarding_completed")
          .eq("id", organizationId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const isSuperAdmin = Boolean(profileRes.data?.is_super_admin);
  const onboardingStep = Number(profileRes.data?.onboarding_passo ?? 0);
  const onboardingCompleted = Boolean(
    isSuperAdmin ||
      profileRes.data?.onboarding_concluido_em ||
      orgRes.data?.onboarding_completed
  );

  // Super admins bypass onboarding and always land on requested route or dashboard
  if (isSuperAdmin) {
    return {
      nextPath: safeRedirect || "/crm/dashboard",
      organizationId,
      tenantId,
      isSuperAdmin: true,
      onboardingCompleted: true,
      onboardingStep,
    };
  }

  // Explicit direct purchase -> route straight to Flowik's custom branded Stripe payment page
  if (isDirectCheckout && isValidPlanSlug(planParam)) {
    return {
      nextPath: `/checkout?plan=${encodeURIComponent(planParam)}&billing=${encodeURIComponent(
        safeBilling
      )}`,
      organizationId,
      tenantId,
      isSuperAdmin: false,
      onboardingCompleted,
      onboardingStep,
    };
  }

  // Missing workspace or incomplete onboarding -> ALWAYS go to animated Framer Motion /onboarding
  if (!organizationId || !onboardingCompleted) {
    const onboardingUrl = isValidPlanSlug(planParam)
      ? `/onboarding?plan=${encodeURIComponent(planParam)}`
      : "/onboarding";
    return {
      nextPath: onboardingUrl,
      organizationId,
      tenantId,
      isSuperAdmin: false,
      onboardingCompleted: false,
      onboardingStep,
    };
  }

  // Completed onboarding -> requested route (never /onboarding unless explicit) or /crm/dashboard
  return {
    nextPath: safeRedirect || "/crm/dashboard",
    organizationId,
    tenantId,
    isSuperAdmin: false,
    onboardingCompleted: true,
    onboardingStep,
  };
}
