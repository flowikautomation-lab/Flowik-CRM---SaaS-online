import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";
import {
  extractClientIp,
  normalizeEmail,
  OTP_LENGTH,
  verifyOtpHash,
} from "@/lib/auth/email-otp";
import { sendWelcomeEmail } from "@/lib/email/welcome";

const verifySchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  code: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Digite os ${OTP_LENGTH} dígitos numéricos.`),
});

interface OtpRow {
  id: string;
  user_id: string;
  email: string;
  code_hash: string;
  code_salt: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  consumed_at: string | null;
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

  const parsed = verifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Código de verificação inválido.",
        code: "validation_error",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const normalizedEmail = normalizeEmail(parsed.data.email);
  const clientIp = extractClientIp(request);

  const ipLimit = await checkRateLimit("otp_verify", `ip:${clientIp}`);
  if (!ipLimit.allowed) {
    return buildRateLimitResponse(
      ipLimit,
      "Muitas tentativas de verificação. Aguarde alguns minutos."
    );
  }

  const emailLimit = await checkRateLimit("otp_verify", `email:${normalizedEmail}`);
  if (!emailLimit.allowed) {
    return buildRateLimitResponse(
      emailLimit,
      "Muitas tentativas para este e-mail. Aguarde alguns minutos."
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço de autenticação indisponível.", code: "supabase_not_configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const { data: otpRow, error: fetchError } = await admin
    .from("email_verification_codes")
    .select("id, user_id, email, code_hash, code_salt, attempts, max_attempts, expires_at, consumed_at")
    .eq("email", normalizedEmail)
    .eq("purpose", "email_verification")
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const row = otpRow as OtpRow | null;
  if (fetchError || !row) {
    return NextResponse.json(
      {
        error: "Código inválido ou expirado. Solicite um novo código.",
        code: "otp_invalid_or_expired",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      {
        error: "Código inválido ou expirado. Solicite um novo código.",
        code: "otp_invalid_or_expired",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (row.attempts >= row.max_attempts) {
    return NextResponse.json(
      {
        error: "Número máximo de tentativas excedido. Solicite um novo código.",
        code: "otp_max_attempts",
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  let isMatch = false;
  try {
    isMatch = verifyOtpHash(normalizedEmail, parsed.data.code, row.code_salt, row.code_hash);
  } catch {
    return NextResponse.json(
      { error: "Serviço de verificação indisponível.", code: "otp_secret_error" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  if (!isMatch) {
    const nextAttempts = row.attempts + 1;
    const isNowLocked = nextAttempts >= row.max_attempts;
    const nowIso = new Date().toISOString();
    await admin
      .from("email_verification_codes")
      .update({
        attempts: nextAttempts,
        ...(isNowLocked ? { consumed_at: nowIso, locked_at: nowIso } : {}),
      })
      .eq("id", row.id)
      .eq("attempts", row.attempts)
      .is("consumed_at", null);

    if (isNowLocked) {
      return NextResponse.json(
        {
          error:
            "Código bloqueado após 5 tentativas incorretas. Solicite um novo código de 6 dígitos.",
          code: "otp_max_attempts",
          remainingAttempts: 0,
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        error: "Código incorreto. Verifique os 6 dígitos e tente novamente.",
        code: "otp_mismatch",
        remainingAttempts: Math.max(0, row.max_attempts - nextAttempts),
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: consumed, error: consumeError } = await admin
    .from("email_verification_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", row.id)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();

  if (consumeError || !consumed?.id) {
    return NextResponse.json(
      {
        error: "Código já utilizado. Solicite um novo código.",
        code: "otp_already_used",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: confirmedUser, error: confirmError } = await admin.auth.admin.updateUserById(row.user_id, {
    email_confirm: true,
  });

  if (confirmError) {
    return NextResponse.json(
      {
        error: "Não foi possível confirmar o e-mail agora. Tente novamente.",
        code: "email_confirm_failed",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  // Send white welcome email + free demo invite via Resend (non-blocking)
  const fullNameMeta =
    typeof confirmedUser?.user?.user_metadata?.full_name === "string"
      ? confirmedUser.user.user_metadata.full_name
      : null;
  await sendWelcomeEmail({
    to: normalizedEmail,
    fullName: fullNameMeta,
  }).catch(() => undefined);

  // Idempotently provision an isolated workspace for newly verified accounts
  try {
    const { data: existingMembership } = await admin
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", row.user_id)
      .limit(1)
      .maybeSingle();

    if (!existingMembership?.organization_id) {
      const { data: newOrg } = await admin
        .from("organizations")
        .insert({
          name: `${normalizedEmail.split("@")[0]}'s Workspace`,
          slug: `org-${row.user_id.slice(0, 8)}-${Date.now().toString(36)}`,
          owner_id: row.user_id,
          onboarding_completed: false,
          onboarding_step: 1,
        })
        .select("id")
        .single();

      if (newOrg?.id) {
        await admin.from("organization_members").insert({
          organization_id: newOrg.id,
          user_id: row.user_id,
          role: "owner",
        });
      }
    }
  } catch {
    // Non-fatal; callback / onboarding also ensures workspace provisioning
  }

  return NextResponse.json(
    { ok: true, verified: true },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
