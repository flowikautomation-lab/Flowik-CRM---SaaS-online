import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildRateLimitResponse,
  checkRateLimit,
  clearAuthFailures,
  isAccountLocked,
  recordAuthFailure,
} from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { emitSecurityEvent } from "@/lib/security/audit";
import { normalizeEmail } from "@/lib/auth/email-otp";

const NO_STORE = { "Cache-Control": "no-store, private" };
const GENERIC_AUTH_ERROR = "E-mail ou senha inválidos.";

const loginSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  password: z.string().min(1, "Informe sua senha.").max(128),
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
      { error: "Requisição inválida.", code: "invalid_json" },
      { status: 400, headers: NO_STORE }
    );
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: GENERIC_AUTH_ERROR, code: "invalid_credentials" },
      { status: 401, headers: NO_STORE }
    );
  }

  const clientIp = extractClientIp(req);
  const normalizedEmail = normalizeEmail(parsed.data.email);
  const accountLockKey = `login:${normalizedEmail}`;

  // Rate limits: per IP and per account (always generic 429 message)
  const [ipLimit, accountLimit] = await Promise.all([
    checkRateLimit("login_ip", `ip:${clientIp}`),
    checkRateLimit("login_account", `acct:${normalizedEmail}`),
  ]);

  if (!ipLimit.allowed) {
    return buildRateLimitResponse(
      ipLimit,
      "Muitas tentativas de login. Aguarde alguns minutos e tente novamente."
    );
  }
  if (!accountLimit.allowed) {
    return buildRateLimitResponse(
      accountLimit,
      "Muitas tentativas de login. Aguarde alguns minutos e tente novamente."
    );
  }

  const lockout = isAccountLocked(accountLockKey);
  if (lockout.locked) {
    return NextResponse.json(
      {
        error: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.",
        code: "rate_limit_exceeded",
        retryAfterSeconds: lockout.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE,
          "Retry-After": String(lockout.retryAfterSeconds),
        },
      }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Serviço de autenticação indisponível.", code: "supabase_not_configured" },
      { status: 503, headers: NO_STORE }
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  });

  if (error || !data.session || !data.user) {
    const failure = recordAuthFailure(accountLockKey);
    await emitSecurityEvent({
      eventType: "login_failed",
      resource: "api:auth:login",
      severity: failure.failures >= 5 ? "warning" : "info",
      ipAddress: clientIp,
      metadata: { failures: failure.failures },
    });
    // Always return the EXACT same message whether the email exists, password is wrong,
    // or email is not confirmed (strict anti-enumeration).
    return NextResponse.json(
      { error: GENERIC_AUTH_ERROR, code: "invalid_credentials" },
      { status: 401, headers: NO_STORE }
    );
  }

  clearAuthFailures(accountLockKey);

  // Check if user has a verified TOTP factor (aal2 required before entering CRM)
  let mfaRequired = false;
  try {
    const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalData?.nextLevel === "aal2" && aalData.currentLevel !== "aal2") {
      mfaRequired = true;
    }
  } catch {
    // Non-fatal: CRM MfaChallengeGate enforces aal2 client-side as well
  }

  return NextResponse.json(
    {
      ok: true,
      mfaRequired,
      user: {
        id: data.user.id,
        email: data.user.email,
      },
    },
    { status: 200, headers: NO_STORE }
  );
}
