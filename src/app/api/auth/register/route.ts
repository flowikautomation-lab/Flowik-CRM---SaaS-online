import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { isValidPlanSlug } from "@/lib/billing/plan-catalog";
import { verifyCsrfOrigin } from "@/lib/security/session";
import {
  extractClientIp,
  issueEmailVerificationOtp,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth/email-otp";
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

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Informe seu nome completo.").max(100),
  email: z.string().trim().email("Informe um e-mail válido.").max(254),
  password: z
    .string()
    .min(12, "A senha deve ter no mínimo 12 caracteres.")
    .max(128, "A senha é muito longa."),
  acceptedTerms: z.literal(true, {
    error: "Você deve aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.",
  }),
  selectedPlan: z.string().trim().optional(),
  billingInterval: z.enum(["monthly", "annual", "biennial"]).optional(),
  checkoutMode: z.enum(["trial", "direct"]).optional(),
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

  const parsed = registerSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Dados de cadastro inválidos.",
        code: "validation_error",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const normalizedEmail = normalizeEmail(parsed.data.email);
  const clientIp = extractClientIp(request);

  const ipLimit = await checkRateLimit("signup", `ip:${clientIp}`);
  if (!ipLimit.allowed) {
    return buildRateLimitResponse(
      ipLimit,
      "Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente."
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

  const safePlan = isValidPlanSlug(parsed.data.selectedPlan ?? null)
    ? parsed.data.selectedPlan
    : undefined;
  const acceptedAtIso = new Date().toISOString();
  const userMetadata: Record<string, unknown> = {
    full_name: parsed.data.fullName,
    terms_accepted_at: acceptedAtIso,
    privacy_accepted_at: acceptedAtIso,
    age_18_confirmed: true,
    ...(safePlan ? { selected_plan: safePlan } : {}),
    ...(parsed.data.billingInterval ? { billing_interval: parsed.data.billingInterval } : {}),
  };

  const { data: existingRows, error: lookupError } = await admin.rpc(
    "find_unconfirmed_auth_user_by_email",
    { p_email: normalizedEmail }
  );

  if (lookupError) {
    return NextResponse.json(
      { error: "Não foi possível verificar o e-mail agora.", code: "lookup_failed" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const existing = (Array.isArray(existingRows) ? existingRows[0] : existingRows) as
    | LookupUserRow
    | undefined;

  const { deviceId, isNew: isNewDevice } = extractOrGenerateDeviceId(
    request.cookies.get(DEVICE_COOKIE_NAME)?.value
  );
  const refCode = request.cookies.get(REFERRAL_COOKIE_NAME)?.value ?? null;
  const isDirectCheckout = parsed.data.checkoutMode === "direct";

  let userId: string;

  if (existing?.user_id) {
    if (existing.email_confirmed_at) {
      return NextResponse.json(
        {
          error:
            "Já existe uma conta cadastrada com este e-mail. Faça login ou recupere sua senha.",
          code: "email_already_registered",
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(existing.user_id, {
      password: parsed.data.password,
      user_metadata: userMetadata,
    });
    if (updateError) {
      return NextResponse.json(
        { error: "Não foi possível atualizar o cadastro pendente.", code: "user_update_failed" },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    userId = existing.user_id;
  } else {
    if (!isDirectCheckout) {
      const eligibility = await checkTrialEligibility({
        admin,
        ip: clientIp,
        deviceId,
        email: normalizedEmail,
      });
      if (!eligibility.allowed) {
        return NextResponse.json(
          {
            error:
              "Já identificamos um teste grátis utilizado nesta rede, dispositivo ou e-mail. Escolha um plano para continuar.",
            code: "trial_already_used",
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password: parsed.data.password,
      email_confirm: false,
      user_metadata: userMetadata,
    });

    if (createError || !created?.user?.id) {
      return NextResponse.json(
        { error: "Não foi possível criar sua conta agora.", code: "user_create_failed" },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    userId = created.user.id;

    if (!isDirectCheckout) {
      await recordTrialFingerprint({
        admin,
        ip: clientIp,
        deviceId,
        email: normalizedEmail,
        userId,
        organizationId: null,
        source: "email_signup",
      }).catch(() => undefined);
    }

    if (refCode) {
      await attributeReferralOnSignup({
        admin,
        referralCode: refCode,
        referredUserId: userId,
        referredOrganizationId: null,
        sourceUrl: request.nextUrl.origin,
      }).catch(() => undefined);
    }
  }

  try {
    const { expiresInSeconds } = await issueEmailVerificationOtp({
      admin,
      userId,
      email: normalizedEmail,
      fullName: parsed.data.fullName,
      clientIp,
    });

    const response = NextResponse.json(
      {
        ok: true,
        requiresVerification: true,
        expiresInSeconds,
        resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
    if (isNewDevice) {
      response.cookies.set(DEVICE_COOKIE_NAME, deviceId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: request.nextUrl.protocol === "https:",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return response;
  } catch (err) {
    const rawReason = err instanceof Error ? err.message : "unknown_error";
    const safeReason =
      rawReason.startsWith("RESEND_NOT_CONFIGURED") ||
      rawReason.startsWith("OTP_SECRET_NOT_CONFIGURED") ||
      rawReason.startsWith("RESEND_DELIVERY_FAILED_") ||
      rawReason.startsWith("OTP_STORAGE_FAILED")
        ? rawReason
        : "otp_issue_failed";
    await emitSecurityEvent({
      actorUserId: userId,
      eventType: "auth:otp_delivery_failed",
      resource: "api:auth:register",
      severity: "warning",
      ipAddress: clientIp,
      metadata: { reason: safeReason },
    });
    return NextResponse.json(
      {
        error:
          "Não foi possível enviar o e-mail de verificação agora. Tente novamente em instantes.",
        code: "email_delivery_failed",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
