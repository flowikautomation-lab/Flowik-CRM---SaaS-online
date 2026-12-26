import React from "react";
import { redirect } from "next/navigation";
import { buildOnboardingSnapshot, resolveServerOnboardingContext } from "@/lib/onboarding/server";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import {
  getActiveE2ESessionFromCookies,
  getOrCreateE2ESnapshot,
} from "@/lib/onboarding/e2e-harness";
import { recordServerOnboardingAnalytics } from "@/lib/onboarding/analytics";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<{ preview?: string }>;
}) {
  const e2eSession = await getActiveE2ESessionFromCookies();
  if (e2eSession) {
    const snap = getOrCreateE2ESnapshot(e2eSession);
    await recordServerOnboardingAnalytics({
      workspaceId: snap.workspaceId,
      userId: snap.userId,
      eventName: "onboarding_started",
      stepKey: snap.currentStepKey,
      e2eMode: true,
    });
    return <OnboardingShell initialSnapshot={snap} />;
  }

  const resolvedParams = searchParams ? await searchParams : undefined;
  const allowSuperAdminPreview = resolvedParams?.preview === "1";

  try {
    const ctx = await resolveServerOnboardingContext(false);
    const [snapshot, profileRes, subRes] = await Promise.all([
      buildOnboardingSnapshot(ctx),
      ctx.admin
        .from("profiles")
        .select("is_super_admin")
        .eq("id", ctx.userId)
        .maybeSingle(),
      ctx.admin
        .from("subscriptions")
        .select("status")
        .eq("organization_id", ctx.workspaceId)
        .maybeSingle(),
    ]);

    const isSuperAdmin = Boolean(profileRes.data?.is_super_admin);
    const hasActivePaidPlan = subRes.data?.status === "active";
    if (
      (isSuperAdmin && !allowSuperAdminPreview) ||
      snapshot.onboardingCompleted ||
      (hasActivePaidPlan && !allowSuperAdminPreview)
    ) {
      redirect("/crm/dashboard");
    }

    return <OnboardingShell initialSnapshot={snapshot} />;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHENTICATED") {
      redirect("/login?redirect=/onboarding");
    }
    if (msg === "Supabase configuration missing.") {
      redirect("/login?error=supabase_not_configured");
    }
    throw err;
  }
}
