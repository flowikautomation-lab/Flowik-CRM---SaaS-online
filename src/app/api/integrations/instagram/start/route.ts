import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { evaluateIntegrationAccess } from "@config/access";
import {
  buildInstagramAuthUrl,
  isInstagramOAuthConfigured,
  signInstagramOAuthState,
} from "@/lib/integrations/instagram-oauth";
import {
  buildMetaAuthUrl,
  getMetaAppConfig,
  signMetaOAuthState,
} from "@/lib/integrations/meta-oauth";

/**
 * GET /api/integrations/instagram/start?tenant_id=...&org_id=...
 * Initiates Instagram Business Login OAuth (prefers Meta Unified Login via
 * META_IG_OAUTH_CONFIG_ID when configured, with legacy standalone fallback).
 */
export async function GET(req: NextRequest) {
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

  const metaCfg = getMetaAppConfig();
  const hasUnifiedIg = Boolean(metaCfg?.igConfigId);
  const hasLegacyIg = isInstagramOAuthConfigured();

  if (!hasUnifiedIg && !hasLegacyIg) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=not_configured`);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=error`);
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
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=error`);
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
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=forbidden`);
  }

  if (!isSuperAdmin) {
    const entitlements = await getServerWorkspaceEntitlements(organizationId);
    if (entitlements.readOnly) {
      return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=trial_expired`);
    }

    const decision = evaluateIntegrationAccess({
      planSlug: entitlements.planSlug,
      role: member?.role,
      channel: "instagram_direct",
      isMutation: true,
      isTrial: entitlements.isTrial,
    });
    if (!decision.allowed) {
      return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=plan_required`);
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

  if (hasUnifiedIg) {
    const state = signMetaOAuthState({
      organizationId,
      tenantId,
      userId: user.id,
      app: "instagram_direct",
      returnTo: "/crm/integracoes",
    });

    const authUrl = buildMetaAuthUrl(origin, state, "instagram_direct");
    if (!authUrl) {
      return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=not_configured`);
    }

    return NextResponse.redirect(authUrl);
  }

  const state = signInstagramOAuthState({
    organizationId,
    tenantId,
    userId: user.id,
    returnTo: "/crm/integracoes",
  });

  const authUrl = buildInstagramAuthUrl(origin, state);
  if (!authUrl) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=not_configured`);
  }

  return NextResponse.redirect(authUrl);
}
