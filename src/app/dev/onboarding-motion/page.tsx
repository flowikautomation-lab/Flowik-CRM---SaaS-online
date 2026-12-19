import React from "react";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActiveE2ESessionFromCookies } from "@/lib/onboarding/e2e-harness";
import { MotionReviewShowcase } from "@/components/onboarding/motion/MotionReviewShowcase";
import { MotionReviewDenied } from "@/components/onboarding/motion/MotionReviewDenied";

export const dynamic = "force-dynamic";

const ADMIN_ROLES = new Set(["owner", "admin"]);

export default async function OnboardingMotionReviewPage() {
  // Strictly development-only review route
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  // Dev/Playwright E2E session gate (still enforces owner/admin)
  const e2eSession = await getActiveE2ESessionFromCookies();
  if (e2eSession) {
    const role = (e2eSession as { role?: string }).role ?? "";
    if (!ADMIN_ROLES.has(role)) {
      return <MotionReviewDenied />;
    }
    return <MotionReviewShowcase />;
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    redirect("/login?redirect=/dev/onboarding-motion");
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login?redirect=/dev/onboarding-motion");
  }

  // Verify admin access: super admin profile OR owner/admin membership
  const [{ data: profile }, { data: membership }] = await Promise.all([
    admin
      .from("profiles")
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle(),
    admin
      .from("organization_members")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["owner", "admin"])
      .limit(1)
      .maybeSingle(),
  ]);

  const isAdmin =
    Boolean(profile?.is_super_admin) ||
    Boolean(membership && ADMIN_ROLES.has(String(membership.role)));

  if (!isAdmin) {
    return <MotionReviewDenied />;
  }

  return <MotionReviewShowcase />;
}
