import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resolvePublicAppOrigin } from "@/lib/env";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { normalizeEmail } from "@/lib/auth/email-otp";

const NO_STORE = { "Cache-Control": "no-store, private" };
const GENERIC_RESET_MESSAGE =
  "Se existir uma conta associada a este e-mail, enviamos um link de recuperação.";

const forgotSchema = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json(
      { error: "Origem da requisição não autorizada.", code: "csrf_rejected" },
      { status: 403, headers: NO_STORE }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: true, message: GENERIC_RESET_MESSAGE },
      { status: 200, headers: NO_STORE }
    );
  }

  const parsed = forgotSchema.safeParse(rawBody);
  const clientIp = extractClientIp(req);

  const ipLimit = await checkRateLimit("password_reset", `ip:${clientIp}`);
  if (!ipLimit.allowed) {
    return buildRateLimitResponse(
      ipLimit,
      "Muitas solicitações de recuperação. Aguarde alguns minutos."
    );
  }

  if (!parsed.success) {
    return NextResponse.json(
      { ok: true, message: GENERIC_RESET_MESSAGE },
      { status: 200, headers: NO_STORE }
    );
  }

  const normalizedEmail = normalizeEmail(parsed.data.email);
  const emailLimit = await checkRateLimit("password_reset", `email:${normalizedEmail}`);
  if (!emailLimit.allowed) {
    // Still return the identical generic success message to prevent enumeration
    return NextResponse.json(
      { ok: true, message: GENERIC_RESET_MESSAGE },
      { status: 200, headers: NO_STORE }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const origin = resolvePublicAppOrigin(req.nextUrl.origin);
    const redirectTo = `${origin}/auth/reset-password`;
    try {
      await supabase.auth.resetPasswordForEmail(normalizedEmail, { redirectTo });
    } catch {
      // Never leak whether email delivery succeeded or whether account exists
    }
  }

  return NextResponse.json(
    { ok: true, message: GENERIC_RESET_MESSAGE },
    { status: 200, headers: NO_STORE }
  );
}
