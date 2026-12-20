import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isValidPlanSlug } from "@/lib/billing/plan-catalog";
import { resolvePublicAppOrigin } from "@/lib/env";

function getSafeRedirectPath(raw: string | null): string | null {
  if (
    raw &&
    raw.startsWith("/") &&
    !raw.startsWith("//") &&
    raw !== "/login" &&
    !raw.startsWith("/login?")
  ) {
    return raw;
  }
  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const appOrigin = resolvePublicAppOrigin(origin);
  const code = searchParams.get("code");
  const planParam = searchParams.get("plan");
  const redirectParam = getSafeRedirectPath(searchParams.get("redirect"));
  const errorParam = searchParams.get("error");

  if (errorParam || !code) {
    return NextResponse.redirect(`${appOrigin}/login?error=oauth_canceled`);
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.redirect(`${appOrigin}/login?error=supabase_not_configured`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${appOrigin}/login?error=oauth_exchange_failed`);
  }

  const user = data.user;

  // Idempotently ensure profile & pending organization exist (never duplicate)
  const { data: existingMembership } = await admin
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  let organizationId = existingMembership?.organization_id;

  if (!organizationId) {
    const workspaceName = user.user_metadata?.full_name
      ? `${user.user_metadata.full_name}'s Workspace`
      : "My FLOWIK Workspace";
    const slug = `org-${user.id.slice(0, 8)}-${Date.now().toString(36)}`;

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
      organizationId = newOrg.id;
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: user.id,
        role: "owner",
      });
    }
  }

  // Super admins bypass billing gate
  const { data: userProfile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (userProfile?.is_super_admin === true) {
    return NextResponse.redirect(`${appOrigin}${redirectParam || "/crm/dashboard"}`);
  }

  // Check if organization already has an active subscription
  if (organizationId) {
    const { data: subscription } = await admin
      .from("subscriptions")
      .select("status")
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (subscription?.status === "active") {
      const { data: org } = await admin
        .from("organizations")
        .select("onboarding_completed")
        .eq("id", organizationId)
        .maybeSingle();

      return NextResponse.redirect(
        `${appOrigin}${
          redirectParam || (org?.onboarding_completed ? "/crm/dashboard" : "/crm/onboarding")
        }`
      );
    }
  }

  // User does not have an active subscription yet -> preserve plan and send to billing checkout
  if (isValidPlanSlug(planParam)) {
    return NextResponse.redirect(
      `${appOrigin}/billing?checkout_plan=${encodeURIComponent(planParam)}`
    );
  }

  return NextResponse.redirect(`${appOrigin}/billing`);
}
