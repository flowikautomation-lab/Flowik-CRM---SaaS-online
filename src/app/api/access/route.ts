import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { evaluateOrganizationAccess } from "@/lib/billing/subscription-state";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      evaluateOrganizationAccess({
        isAuthenticated: false,
        hasOrganization: false,
        onboardingCompleted: false,
        subscription: null,
      }),
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      evaluateOrganizationAccess({
        isAuthenticated: false,
        hasOrganization: false,
        onboardingCompleted: false,
        subscription: null,
      }),
      { status: 401 }
    );
  }

  const { data: membership } = await admin
    .from("organization_members")
    .select("organization_id, role, organizations(*)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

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
        onboardingCompleted: false,
        subscription: null,
      }),
      user: { id: user.id, email: user.email },
      organization: null,
      subscription: null,
      role: null,
    });
  }

  const { data: subscription } = await admin
    .from("subscriptions")
    .select("*, plan:plans(*)")
    .eq("organization_id", membership.organization_id)
    .maybeSingle();

  const access = evaluateOrganizationAccess({
    isAuthenticated: true,
    hasOrganization: true,
    onboardingCompleted: Boolean(org.onboarding_completed),
    subscription,
  });

  return NextResponse.json({
    ...access,
    user: { id: user.id, email: user.email, full_name: user.user_metadata?.full_name ?? null },
    organization: org,
    subscription: subscription ?? null,
    role: membership.role,
  });
}
