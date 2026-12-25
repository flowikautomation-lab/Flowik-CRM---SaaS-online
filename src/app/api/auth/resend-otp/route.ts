import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";
import {
  extractClientIp,
  issueEmailVerificationOtp,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
} from "@/lib/auth/email-otp";

const resendSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
});

interface LookupUserRow {
  user_id: string;
  email: string;
  email_confirmed_at: string | null;
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json(
      { error: "Origem da requisição não autorizada.", code: "csrf_rejected" },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido.", code: "invalid_json" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = resendSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Informe um e-mail válido.",
        code: "validation_error",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const normalizedEmail = normalizeEmail(parsed.data.email);
  const clientIp = extractClientIp(request);

  const ipLimit = await checkRateLimit("otp_send", `ip:${clientIp}`);
  if (!ipLimit.allowed) {
    return buildRateLimitResponse(
      ipLimit,
      "Muitas solicitações de código. Aguarde alguns minutos."
    );
  }

  const emailLimit = await checkRateLimit("otp_send", `email:${normalizedEmail}`);
  if (!emailLimit.allowed) {
    return buildRateLimitResponse(
      emailLimit,
      "Muitos códigos solicitados para este e-mail. Aguarde alguns minutos."
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço de autenticação indisponível.", code: "supabase_not_configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { data: existingRows, error: lookupError } = await admin.rpc(
    "find_unconfirmed_auth_user_by_email",
    { p_email: normalizedEmail }
  );

  if (lookupError) {
    return NextResponse.json(
      { error: "Não foi possível reenviar o código agora.", code: "lookup_failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const existing = (Array.isArray(existingRows) ? existingRows[0] : existingRows) as
    | LookupUserRow
    | undefined;

  if (!existing?.user_id || existing.email_confirmed_at) {
    return NextResponse.json(
      {
        ok: true,
        message: "Se o e-mail estiver pendente de confirmação, enviamos um novo código.",
        expiresInSeconds: OTP_TTL_SECONDS,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const { data: latestOtp } = await admin
    .from("email_verification_codes")
    .select("created_at")
    .eq("user_id", existing.user_id)
    .eq("purpose", "email_verification")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestOtp?.created_at) {
    const elapsedSeconds = Math.floor(
      (Date.now() - new Date(latestOtp.created_at).getTime()) / 1000
    );
    if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
      const retryAfterSeconds = Math.max(1, OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds);
      return NextResponse.json(
        {
          error: "Aguarde alguns segundos antes de solicitar um novo código.",
          code: "otp_cooldown",
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(retryAfterSeconds),
          },
        }
      );
    }
  }

  try {
    const { expiresInSeconds } = await issueEmailVerificationOtp({
      admin,
      userId: existing.user_id,
      email: normalizedEmail,
      clientIp,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Novo código enviado para seu e-mail.",
        expiresInSeconds,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        error: "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
        code: "email_delivery_failed",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
