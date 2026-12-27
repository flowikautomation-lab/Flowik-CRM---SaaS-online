import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolvePostAuthRoute } from "@/lib/auth/post-auth";
import { resolvePublicAppOrigin } from "@/lib/env";
import { saveGmailOAuthFromSupabaseLogin } from "@/lib/integrations/google-oauth";
import {
  checkTrialEligibility,
  DEVICE_COOKIE_NAME,
  extractOrGenerateDeviceId,
  recordTrialFingerprint,
} from "@/lib/security/trial-guard";
import {
  attributeReferralOnSignup,
  REFERRAL_COOKIE_NAME,
} from "@/lib/affiliates/commission";
import { extractClientIp } from "@/lib/auth/email-otp";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const appOrigin = resolvePublicAppOrigin(origin);
  const code = searchParams.get("code");
  const planParam = searchParams.get("plan");
  const billingParam = searchParams.get("billing");
  const modeParam = searchParams.get("mode");
  const redirectParam = searchParams.get("redirect");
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

  const clientIp = extractClientIp(request);
  const { deviceId, isNew: isNewDevice } = extractOrGenerateDeviceId(
    request.cookies.get(DEVICE_COOKIE_NAME)?.value
  );
  const refCode = request.cookies.get(REFERRAL_COOKIE_NAME)?.value ?? null;

  // Check if user already existed before this OAuth call (avoid blocking returning users / super admins)
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id, is_super_admin, onboarding_concluido_em")
    .eq("id", data.user.id)
    .maybeSingle();

  const isBrandNewUser =
    !existingProfile ||
    (!existingProfile.is_super_admin &&
      !existingProfile.onboarding_concluido_em &&
      Date.now() - Date.parse(data.user.created_at || String(Date.now())) < 10 * 60_000);

  const resolution = await resolvePostAuthRoute({
    supabase,
    admin,
    user: data.user,
    redirectParam,
    planParam,
    billingParam,
    modeParam,
  });

  // Auto-activate Gmail integration when Google returned an OAuth provider token
  const providerToken = data.session?.provider_token;
  if (providerToken && resolution.organizationId && data.user.email) {
    await saveGmailOAuthFromSupabaseLogin(admin, {
      organizationId: resolution.organizationId,
      tenantId: resolution.tenantId,
      userId: data.user.id,
      email: data.user.email,
      fullName:
        typeof data.user.user_metadata?.full_name === "string"
          ? data.user.user_metadata.full_name
          : typeof data.user.user_metadata?.name === "string"
            ? data.user.user_metadata.name
            : null,
      providerToken,
      providerRefreshToken: data.session?.provider_refresh_token ?? null,
    }).catch(() => undefined);
  }

  // Attribute affiliate referral on signup
  if (refCode && resolution.organizationId) {
    await attributeReferralOnSignup({
      admin,
      referralCode: refCode,
      referredUserId: data.user.id,
      referredOrganizationId: resolution.organizationId,
      sourceUrl: appOrigin,
    }).catch(() => undefined);
  }

  // Anti-abuse trial guard for brand-new accounts (never blocks super admins or direct checkout)
  let nextPath = resolution.nextPath;
  const isDirectCheckout =
    typeof modeParam === "string" && modeParam.trim().toLowerCase() === "direct";

  if (isBrandNewUser && !resolution.isSuperAdmin && !isDirectCheckout && resolution.organizationId) {
    const eligibility = await checkTrialEligibility({
      admin,
      ip: clientIp,
      deviceId,
      email: data.user.email ?? null,
      excludeUserId: data.user.id,
    });

    if (!eligibility.allowed) {
      await admin
        .from("subscriptions")
        .update({
          status: "expired",
          read_only_mode: true,
          ai_paused: true,
          ai_paused_reason: "trial_already_used",
        })
        .eq("organization_id", resolution.organizationId)
        .eq("status", "trialing");
      nextPath = "/pricing?reason=trial_already_used";
    } else {
      await recordTrialFingerprint({
        admin,
        ip: clientIp,
        deviceId,
        email: data.user.email ?? null,
        userId: data.user.id,
        organizationId: resolution.organizationId,
        source: "google_oauth",
      }).catch(() => undefined);
    }
  }

  const res = NextResponse.redirect(`${appOrigin}${nextPath}`);
  res.cookies.set("flowik_returning_user", "1", {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 60 * 60 * 24 * 180,
  });
  if (isNewDevice) {
    res.cookies.set(DEVICE_COOKIE_NAME, deviceId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
