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

export default async function OnboardingPage() {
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

  try {
    const ctx = await resolveServerOnboardingContext(false);
    const snapshot = await buildOnboardingSnapshot(ctx);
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
