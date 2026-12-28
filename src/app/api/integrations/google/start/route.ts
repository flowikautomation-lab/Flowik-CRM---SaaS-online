import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import {
  buildGoogleAuthUrl,
  isGoogleOAuthConfigured,
  signGoogleOAuthState,
  type GoogleOAuthApp,
} from "@/lib/integrations/google-oauth";

/**
 * GET /api/integrations/google/start?app=google_calendar|google_sheets&tenant_id=...
 * Initiates the 1-click Google OAuth 2.0 flow so end users only pick their email.
 */
export async function GET(req: NextRequest) {
  const appParam = req.nextUrl.searchParams.get("app");
  if (
    appParam !== "google_calendar" &&
    appParam !== "google_sheets" &&
    appParam !== "google_business" &&
    appParam !== "google_mail"
  ) {
    return NextResponse.json({ error: "Aplicativo Google inválido." }, { status: 400 });
  }
  const app: GoogleOAuthApp = appParam;
  const origin = req.nextUrl.origin;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/login?redirect=/crm/integracoes`);
  }

  const returnToParam = req.nextUrl.searchParams.get("return_to");
  const returnTo: "/crm/integracoes" | "/onboarding" | "/crm/google-meu-negocio" | "/crm/emails" =
    returnToParam === "/onboarding"
      ? "/onboarding"
      : returnToParam === "/crm/google-meu-negocio"
        ? "/crm/google-meu-negocio"
        : returnToParam === "/crm/emails"
          ? "/crm/emails"
          : "/crm/integracoes";

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=not_configured&app=${encodeURIComponent(app)}`
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=error&app=${encodeURIComponent(app)}`
    );
  }

  const tenantIdParam = req.nextUrl.searchParams.get("tenant_id");
  const orgIdParam = req.nextUrl.searchParams.get("org_id");

  let organizationId = orgIdParam || "";
  let tenantId: string | null = tenantIdParam || null;

  if (tenantId) {
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id, organization_id")
      .eq("id", tenantId)
      .maybeSingle();
    if (tenantRow?.organization_id) {
      organizationId = tenantRow.organization_id;
    }
  }

  if (!organizationId) {
    const { data: mem } = await admin
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (mem?.organization_id) organizationId = mem.organization_id;
  }

  if (!organizationId) {
    return NextResponse.redirect(
      `${origin}/crm/integracoes?google_oauth=error&app=${encodeURIComponent(app)}`
    );
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("organization_members")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  const canManage =
    Boolean(profile?.is_super_admin) ||
    member?.role === "owner" ||
    member?.role === "admin";
  if (!canManage) {
    return NextResponse.redirect(
      `${origin}/crm/integracoes?google_oauth=forbidden&app=${encodeURIComponent(app)}`
    );
  }

  if (!profile?.is_super_admin) {
    const entitlements = await getServerWorkspaceEntitlements(organizationId);
    if (entitlements.readOnly) {
      return NextResponse.redirect(
        `${origin}${returnTo}?google_oauth=trial_expired&app=${encodeURIComponent(app)}`
      );
    }
  }

  if (!tenantId) {
    const { data: tRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", organizationId)
      .order("criado_em", { ascending: true })
      .limit(1)
      .maybeSingle();
    tenantId = tRow?.id ?? null;
  }

  const state = signGoogleOAuthState({
    organizationId,
    tenantId,
    userId: user.id,
    app,
    returnTo,
  });

  const authUrl = buildGoogleAuthUrl(app, origin, state);
  if (!authUrl) {
    return NextResponse.redirect(
      `${origin}${returnTo}?google_oauth=not_configured&app=${encodeURIComponent(app)}`
    );
  }

  return NextResponse.redirect(authUrl);
}
