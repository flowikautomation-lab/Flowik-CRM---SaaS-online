import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolvePostAuthRoute } from "@/lib/auth/post-auth";
import { resolvePublicAppOrigin } from "@/lib/env";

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

  const resolution = await resolvePostAuthRoute({
    supabase,
    admin,
    user: data.user,
    redirectParam,
    planParam,
    billingParam,
    modeParam,
  });

  const res = NextResponse.redirect(`${appOrigin}${resolution.nextPath}`);
  res.cookies.set("flowik_returning_user", "1", {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
