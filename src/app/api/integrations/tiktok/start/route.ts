import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import { authorizeWorkspaceRequest, getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { evaluateIntegrationAccess } from "@config/access";

function signTikTokOAuthState(
  payload: {
    organization_id: string;
    tenant_id: string | null;
    return_to: "/crm/integracoes" | "/settings/integrations";
    exp: number;
  },
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

/**
 * GET /api/integrations/tiktok/start?tenant_id=...&return_to=/crm/integracoes
 * Redirects workspace Owner/Admin to TikTok Business OAuth with HMAC-signed state.
 */
export async function GET(req: NextRequest) {
  const origin = resolvePublicAppOrigin(req.nextUrl.origin);
  const returnToParam = req.nextUrl.searchParams.get("return_to");
  const returnTo: "/crm/integracoes" | "/settings/integrations" =
    returnToParam === "/settings/integrations" ? "/settings/integrations" : "/crm/integracoes";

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

  const appId = readServerEnv("TIKTOK_APP_ID")?.trim();
  const secret = readServerEnv("TIKTOK_SECRET")?.trim();
  const supabaseUrl = (readServerEnv("NEXT_PUBLIC_SUPABASE_URL") || readServerEnv("SUPABASE_URL") || "").replace(/\/+$/, "");

  if (!appId || !secret || !supabaseUrl) {
    return NextResponse.redirect(`${origin}${returnTo}?tiktok=not_configured`);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}${returnTo}?tiktok=error`);
  }

  const tenantIdParam = req.nextUrl.searchParams.get("tenant_id");
  let organizationId = "";
  let tenantId: string | null = tenantIdParam || null;

  if (tenantId) {
    const { data: tRow } = await admin
      .from("tenants")
      .select("id, organization_id")
      .eq("id", tenantId)
      .maybeSingle();
    if (tRow?.organization_id) {
      organizationId = tRow.organization_id;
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
    return NextResponse.redirect(`${origin}${returnTo}?tiktok=error`);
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
  if (!isSuperAdmin && member?.role !== "owner" && member?.role !== "admin") {
    return NextResponse.redirect(`${origin}${returnTo}?tiktok=forbidden`);
  }

  if (!isSuperAdmin) {
    const entitlements = await getServerWorkspaceEntitlements(organizationId);
    const decision = evaluateIntegrationAccess({
      planSlug: entitlements.planSlug,
      role: member?.role,
      channel: "tiktok_business",
      isMutation: true,
      isTrial: entitlements.isTrial,
    });
    if (!decision.allowed) {
      return NextResponse.redirect(`${origin}${returnTo}?tiktok=plan_required`);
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

  const state = signTikTokOAuthState(
    {
      organization_id: organizationId,
      tenant_id: tenantId,
      return_to: returnTo,
      exp: Date.now() + 15 * 60 * 1000,
    },
    secret
  );

  const callbackUrl = `${supabaseUrl}/functions/v1/tiktok-oauth-callback`;
  const authUrl = new URL("https://business-api.tiktok.com/portal/auth");
  authUrl.searchParams.set("app_id", appId);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("redirect_uri", callbackUrl);

  return NextResponse.redirect(authUrl.toString());
}

/**
 * DELETE /api/integrations/tiktok/start
 * Disconnects TikTok Business integration for the authenticated organization.
 */
export async function DELETE(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!authz.ok) return authz.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  await Promise.all([
    admin
      .from("tiktok_integrations")
      .update({ status: "disconnected", updated_at: new Date().toISOString() })
      .eq("organization_id", authz.ctx.organizationId),
    admin
      .from("channel_integrations")
      .update({ status: "disconnected", updated_at: new Date().toISOString() })
      .eq("organization_id", authz.ctx.organizationId)
      .eq("channel", "tiktok_business"),
  ]);

  return NextResponse.json({ ok: true });
}
