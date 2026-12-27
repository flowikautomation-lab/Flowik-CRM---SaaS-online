import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";

const TRIAL_GUARD_WINDOW_DAYS = 90;
export const DEVICE_COOKIE_NAME = "flowik_device_id";

function getTrialGuardSecret(): string {
  const configured =
    readServerEnv("TRIAL_GUARD_HMAC_SECRET") ||
    readServerEnv("AUTOMATION_SECRETS_MASTER_KEY") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY") ||
    readServerEnv("OTP_HMAC_SECRET") ||
    readServerEnv("SUPABASE_SERVICE_ROLE_KEY");

  if (configured && configured.trim().length >= 16) {
    return crypto
      .createHmac("sha256", configured.trim())
      .update("flowik:trial-guard:v1", "utf8")
      .digest("hex");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("TRIAL_GUARD_SECRET_NOT_CONFIGURED");
  }
  return "flowik-trial-guard-dev-key";
}

export function canonicalizeEmail(email: string): string {
  const trimmed = String(email || "").trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf("@");
  if (atIndex <= 0) return trimmed;
  let local = trimmed.slice(0, atIndex);
  let domain = trimmed.slice(atIndex + 1);

  if (domain === "googlemail.com") {
    domain = "gmail.com";
  }

  const plusIdx = local.indexOf("+");
  if (plusIdx > 0) {
    local = local.slice(0, plusIdx);
  }

  if (domain === "gmail.com") {
    local = local.replace(/\./g, "");
  }

  return `${local}@${domain}`;
}

export function isLoopbackOrUnknownIp(ip: string | null | undefined): boolean {
  if (!ip) return true;
  const clean = ip.trim().toLowerCase();
  return (
    !clean ||
    clean === "unknown" ||
    clean === "127.0.0.1" ||
    clean === "::1" ||
    clean === "localhost" ||
    clean.startsWith("::ffff:127.")
  );
}

export function hashTrialKey(
  kind: "ip" | "device" | "email",
  rawValue: string | null | undefined
): string | null {
  if (!rawValue) return null;
  const normalized =
    kind === "email"
      ? canonicalizeEmail(rawValue)
      : String(rawValue).trim().toLowerCase();
  if (!normalized) return null;
  if (kind === "ip" && isLoopbackOrUnknownIp(normalized)) return null;
  if (kind === "device" && normalized.length < 16) return null;

  return crypto
    .createHmac("sha256", getTrialGuardSecret())
    .update(`${kind}:${normalized}`, "utf8")
    .digest("hex");
}

export function extractOrGenerateDeviceId(existingCookie: string | undefined): {
  deviceId: string;
  isNew: boolean;
} {
  const clean = String(existingCookie || "").trim();
  if (/^[a-zA-Z0-9_-]{16,128}$/.test(clean)) {
    return { deviceId: clean, isNew: false };
  }
  return { deviceId: crypto.randomBytes(24).toString("base64url"), isNew: true };
}

export async function checkTrialEligibility(params: {
  admin: SupabaseClient;
  ip?: string | null;
  deviceId?: string | null;
  email?: string | null;
  excludeUserId?: string | null;
}): Promise<{
  allowed: boolean;
  reason?: "ip_match" | "device_match" | "email_match";
  hashes: { ipHash: string | null; deviceHash: string | null; emailHash: string | null };
}> {
  const ipHash = hashTrialKey("ip", params.ip);
  const deviceHash = hashTrialKey("device", params.deviceId);
  const emailHash = hashTrialKey("email", params.email);

  const hashes = { ipHash, deviceHash, emailHash };
  const filters: string[] = [];
  if (emailHash) filters.push(`email_hash.eq.${emailHash}`);
  if (deviceHash) filters.push(`device_hash.eq.${deviceHash}`);
  if (ipHash) filters.push(`ip_hash.eq.${ipHash}`);

  if (filters.length === 0) {
    return { allowed: true, hashes };
  }

  const cutoffIso = new Date(
    Date.now() - TRIAL_GUARD_WINDOW_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  let query = params.admin
    .from("trial_fingerprints")
    .select("ip_hash, device_hash, email_hash, user_id")
    .or(filters.join(","))
    .gte("created_at", cutoffIso)
    .limit(10);

  if (params.excludeUserId) {
    query = query.neq("user_id", params.excludeUserId);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return { allowed: true, hashes };
  }

  for (const row of data) {
    if (emailHash && row.email_hash === emailHash) {
      return { allowed: false, reason: "email_match", hashes };
    }
  }
  for (const row of data) {
    if (deviceHash && row.device_hash === deviceHash) {
      return { allowed: false, reason: "device_match", hashes };
    }
  }
  for (const row of data) {
    if (ipHash && row.ip_hash === ipHash) {
      return { allowed: false, reason: "ip_match", hashes };
    }
  }

  return { allowed: true, hashes };
}

export async function recordTrialFingerprint(params: {
  admin: SupabaseClient;
  ip?: string | null;
  deviceId?: string | null;
  email?: string | null;
  userId?: string | null;
  organizationId?: string | null;
  source?: string;
}): Promise<void> {
  const ipHash = hashTrialKey("ip", params.ip);
  const deviceHash = hashTrialKey("device", params.deviceId);
  const emailHash = hashTrialKey("email", params.email);

  if (!ipHash && !deviceHash && !emailHash) return;

  await params.admin.from("trial_fingerprints").insert({
    ip_hash: ipHash,
    device_hash: deviceHash,
    email_hash: emailHash,
    user_id: params.userId ?? null,
    organization_id: params.organizationId ?? null,
    source: params.source ?? "signup",
  });
}
