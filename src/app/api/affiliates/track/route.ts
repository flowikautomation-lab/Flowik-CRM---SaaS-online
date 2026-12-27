import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeReferralCode, REFERRAL_COOKIE_NAME } from "@/lib/affiliates/commission";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/auth/email-otp";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rl = await checkRateLimit("api", `aff_track:${clientIp}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas requisições.");
  }

  let body: { code?: string } = {};
  try {
    body = (await request.json()) as { code?: string };
  } catch {
    body = {};
  }

  const code = normalizeReferralCode(body.code || request.nextUrl.searchParams.get("ref"));
  if (!code) {
    return NextResponse.json({ ok: false }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const { data: ok } = await admin.rpc("increment_affiliate_clicks", {
    p_referral_code: code,
  });

  const res = NextResponse.json({ ok: Boolean(ok), code }, { headers: NO_STORE_HEADERS });
  if (ok) {
    res.cookies.set(REFERRAL_COOKIE_NAME, code, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 60,
    });
  }
  return res;
}
