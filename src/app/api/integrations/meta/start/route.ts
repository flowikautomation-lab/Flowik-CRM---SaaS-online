import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { evaluateIntegrationAccess } from "@config/access";
import {
  buildMetaAuthUrl,
  isMetaOAuthConfigured,
  signMetaOAuthState,
  type MetaOAuthApp,
} from "@/lib/integrations/meta-oauth";

/**
 * GET /api/integrations/meta/start?app=meta_social|instagram_direct|facebook_messenger|meta_ads&return_to=...
 * Starts the 1-click Meta OAuth flow for Messenger, Instagram, or Meta Ads.
 */
export async function GET(req: NextRequest) {
  const rawApp = req.nextUrl.searchParams.get("app");
  let app: MetaOAuthApp;
  if (!rawApp) {
    app = "meta_social";
  } else if (
    rawApp === "meta_social" ||
    rawApp === "instagram_direct" ||
    rawApp === "facebook_messenger" ||
    rawApp === "meta_ads"
  ) {
    app = rawApp;
  } else {
    return NextResponse.json({ error: "Aplicativo Meta inválido." }, { status: 400 });
  }

  const returnToParam = req.nextUrl.searchParams.get("return_to");
  const returnTo: "/crm/integracoes" | "/crm/trafego-funil" =
    returnToParam === "/crm/trafego-funil" || returnToParam === "/crm/ofertas"
      ? "/crm/trafego-funil"
      : "/crm/integracoes";
  const paramKey = app === "meta_ads" ? "meta_ads" : "meta_oauth";

  const origin = req.nextUrl.origin;

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/login?redirect=${encodeURIComponent(returnTo)}`);
  }

  if (!isMetaOAuthConfigured()) {
    return NextResponse.redirect(
      `${origin}${returnTo}?${paramKey}=not_configured&app=${encodeURIComponent(app)}`
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(
      `${origin}${returnTo}?${paramKey}=error&app=${encodeURIComponent(app)}`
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
      `${origin}${returnTo}?${paramKey}=error&app=${encodeURIComponent(app)}`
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

  const isSuperAdmin = Boolean(profile?.is_super_admin);
  const canManage = isSuperAdmin || member?.role === "owner" || member?.role === "admin";
  if (!canManage) {
    return NextResponse.redirect(
      `${origin}${returnTo}?${paramKey}=forbidden&app=${encodeURIComponent(app)}`
    );
  }

  if (!isSuperAdmin) {
    const entitlements = await getServerWorkspaceEntitlements(organizationId);
    if (entitlements.readOnly) {
      return NextResponse.redirect(
        `${origin}${returnTo}?${paramKey}=trial_expired&app=${encodeURIComponent(app)}`
      );
    }

    const accessChannel =
      app === "meta_ads"
        ? "meta_ads"
        : app === "facebook_messenger"
          ? "facebook_messenger"
          : "instagram_direct";

    const decision = evaluateIntegrationAccess({
      planSlug: entitlements.planSlug,
      role: member?.role,
      channel: accessChannel,
      isMutation: true,
      isTrial: entitlements.isTrial,
    });
    if (!decision.allowed) {
      return NextResponse.redirect(
        `${origin}${returnTo}?${paramKey}=plan_required&app=${encodeURIComponent(app)}`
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

  const state = signMetaOAuthState({
    organizationId,
    tenantId,
    userId: user.id,
    app,
    returnTo,
  });

  const authUrl = buildMetaAuthUrl(origin, state, app);
  if (!authUrl) {
    return NextResponse.redirect(
      `${origin}${returnTo}?${paramKey}=not_configured&app=${encodeURIComponent(app)}`
    );
  }

  return NextResponse.redirect(authUrl);
}
