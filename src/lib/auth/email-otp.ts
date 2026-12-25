import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import { timingSafeEqualHex } from "@/lib/security/crypto";

export const OTP_LENGTH = 6;
export const OTP_TTL_SECONDS = 600;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim().length > 0) return cfIp.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return "unknown";
}

export function generateNumericOtp(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, "0");
}

export function generateOtpSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

function resolveOtpSecret(): string {
  const secret =
    readServerEnv("FLOWIK_OTP_SECRET") ||
    readServerEnv("FLOWIK_BLIND_INDEX_SECRET") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY") ||
    (process.env.NODE_ENV === "test" ? "flowik-test-only-otp-hmac-secret-32b" : undefined);

  if (!secret || secret.trim().length < 16) {
    throw new Error("OTP_SECRET_NOT_CONFIGURED");
  }
  return secret;
}

export function hashOtpCode(email: string, code: string, salt: string): string {
  const secret = resolveOtpSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`email_verification:${normalizeEmail(email)}:${salt}:${code}`, "utf8")
    .digest("hex");
}

export function verifyOtpHash(
  email: string,
  code: string,
  salt: string,
  expectedHash: string
): boolean {
  const candidate = hashOtpCode(email, code, salt);
  return timingSafeEqualHex(candidate, expectedHash);
}

import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

function buildOtpEmailHtml(params: {
  fullName?: string;
  code: string;
  expiresMinutes: number;
}): string {
  const safeName = params.fullName ? escapeEmailHtml(params.fullName.trim()) : "";
  const greeting = safeName ? `Olá, ${safeName}!` : "Olá!";
  const spacedCode = escapeEmailHtml(params.code.split("").join(" "));

  return buildWhiteEmailHtml({
    eyebrow: "Flowik CRM",
    title: "Confirme seu e-mail",
    bodyHtml: `
      <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
        ${greeting} Use o código abaixo para confirmar sua conta e continuar o acesso ao Flowik CRM.
      </p>
      <div style="margin:0 0 22px;padding:20px 24px;background-color:#F1F5F9;border:1px solid #CBD5E1;border-radius:12px;text-align:center;">
        <span style="font-size:32px;font-weight:700;letter-spacing:0.18em;color:#0F172A;font-variant-numeric:tabular-nums;">${spacedCode}</span>
      </div>
      <p style="margin:0 0 8px;font-size:13px;line-height:1.55;color:#475569;">
        Este código expira em <strong style="color:#0F172A;">${params.expiresMinutes} minutos</strong> e pode ser usado apenas uma vez.
      </p>`,
    footerNote: "Se você não solicitou este cadastro, pode ignorar este e-mail com segurança.",
  });
}

export async function sendVerificationOtpEmail(params: {
  to: string;
  fullName?: string;
  code: string;
  expiresMinutes: number;
}): Promise<void> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  const from =
    readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";

  if (!apiKey) {
    throw new Error("RESEND_NOT_CONFIGURED");
  }

  const normalizedTo = normalizeEmail(params.to);
  const text = [
    params.fullName ? `Olá, ${params.fullName.trim()}!` : "Olá!",
    "",
    `Seu código de verificação do Flowik CRM é: ${params.code}`,
    "",
    `Este código expira em ${params.expiresMinutes} minutos e pode ser usado apenas uma vez.`,
    "Se você não solicitou este cadastro, ignore este e-mail.",
  ].join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [normalizedTo],
      subject: "Seu código de verificação | Flowik CRM",
      html: buildOtpEmailHtml(params),
      text,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`RESEND_DELIVERY_FAILED_${res.status}`);
  }
}

export async function issueEmailVerificationOtp(params: {
  admin: SupabaseClient;
  userId: string;
  email: string;
  fullName?: string;
  clientIp?: string;
}): Promise<{ expiresInSeconds: number }> {
  const normalizedEmail = normalizeEmail(params.email);
  const nowIso = new Date().toISOString();
  const expiresAtIso = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();

  await params.admin
    .from("email_verification_codes")
    .update({ consumed_at: nowIso })
    .eq("user_id", params.userId)
    .eq("purpose", "email_verification")
    .is("consumed_at", null);

  const code = generateNumericOtp();
  const salt = generateOtpSalt();
  const codeHash = hashOtpCode(normalizedEmail, code, salt);

  const { data: inserted, error: insertError } = await params.admin
    .from("email_verification_codes")
    .insert({
      user_id: params.userId,
      email: normalizedEmail,
      code_hash: codeHash,
      code_salt: salt,
      purpose: "email_verification",
      attempts: 0,
      max_attempts: OTP_MAX_ATTEMPTS,
      expires_at: expiresAtIso,
      created_ip: params.clientIp || null,
    })
    .select("id")
    .single();

  if (insertError || !inserted?.id) {
    throw new Error("OTP_STORAGE_FAILED");
  }

  try {
    await sendVerificationOtpEmail({
      to: normalizedEmail,
      fullName: params.fullName,
      code,
      expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
    });
  } catch (err) {
    await params.admin
      .from("email_verification_codes")
      .delete()
      .eq("id", inserted.id);
    throw err;
  }

  return { expiresInSeconds: OTP_TTL_SECONDS };
}
