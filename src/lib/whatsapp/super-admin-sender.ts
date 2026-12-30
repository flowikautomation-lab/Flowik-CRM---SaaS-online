import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";

const DEFAULT_SUPER_ADMIN_WHATSAPP = "5541987850821@c.us";

export function normalizePhoneDigits(raw: string): string {
  return String(raw || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");
}

/**
 * Expands a phone or WhatsApp JID into canonical digit variants for reliable
 * matching across Brazilian 12-digit / 13-digit mobile formats (with/without 9th digit).
 */
export function expandBrazilianPhoneVariants(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 10 || digits.length > 15) return [];

  const out = new Set<string>();
  out.add(digits);

  // Add Brazil country code when stored as local 10/11-digit number
  if (digits.length === 10 || digits.length === 11) {
    const withCc = `55${digits}`;
    out.add(withCc);
    if (withCc.length === 13 && withCc[4] === "9") {
      out.add(`${withCc.slice(0, 4)}${withCc.slice(5)}`);
    } else if (withCc.length === 12) {
      out.add(`${withCc.slice(0, 4)}9${withCc.slice(4)}`);
    }
  } else if (digits.startsWith("55")) {
    if (digits.length === 13 && digits[4] === "9") {
      out.add(`${digits.slice(0, 4)}${digits.slice(5)}`);
    } else if (digits.length === 12) {
      out.add(`${digits.slice(0, 4)}9${digits.slice(4)}`);
    }
  }

  return Array.from(out).filter((v) => v.length >= 10);
}

/**
 * Resolves the authoritative set of WhatsApp phone numbers belonging ONLY to
 * Super Admin accounts. Used to prevent customers' AI agents from replying to
 * automated welcome/congratulations messages sent by the Super Admin.
 */
export async function resolveSuperAdminWhatsAppNumbers(
  admin: SupabaseClient
): Promise<Set<string>> {
  const result = new Set<string>();

  const addRaw = (raw: unknown) => {
    if (typeof raw !== "string") return;
    for (const v of expandBrazilianPhoneVariants(raw)) {
      result.add(v);
    }
  };

  addRaw(readServerEnv("FLOWIK_OWNER_WHATSAPP_CHAT_ID") || DEFAULT_SUPER_ADMIN_WHATSAPP);

  const extraCsv = readServerEnv("FLOWIK_SUPER_ADMIN_WHATSAPP_NUMBERS") || "";
  for (const part of extraCsv.split(",")) {
    addRaw(part.trim());
  }

  try {
    const { data: superProfiles } = await admin
      .from("profiles")
      .select("id")
      .eq("is_super_admin", true)
      .limit(10);

    const superIds = (superProfiles || [])
      .map((p) => String((p as { id?: string }).id || ""))
      .filter(Boolean);

    if (superIds.length > 0) {
      await Promise.all(
        superIds.map(async (uid) => {
          try {
            const { data: authData } = await admin.auth.admin.getUserById(uid);
            const user = authData?.user;
            if (!user) return;
            addRaw(user.phone);
            const meta = (user.user_metadata || {}) as Record<string, unknown>;
            addRaw(meta.whatsapp);
            addRaw(meta.phone);
            addRaw(meta.telefone);
          } catch {
            // Non-fatal
          }
        })
      );

      const { data: memberships } = await admin
        .from("organization_members")
        .select("organization_id")
        .in("user_id", superIds)
        .limit(20);

      const orgIds = (memberships || [])
        .map((m) => String((m as { organization_id?: string }).organization_id || ""))
        .filter(Boolean);

      if (orgIds.length > 0) {
        const { data: tenants } = await admin
          .from("tenants")
          .select("business_phone, onboarding_qualification")
          .in("organization_id", orgIds)
          .limit(20);

        for (const t of tenants || []) {
          const row = t as {
            business_phone?: string | null;
            onboarding_qualification?: Record<string, unknown> | null;
          };
          addRaw(row.business_phone);
          addRaw(row.onboarding_qualification?.whatsapp);
          addRaw(row.onboarding_qualification?.phone);
        }
      }
    }
  } catch {
    // Env defaults remain active if DB lookup fails transiently
  }

  return result;
}

export async function isSuperAdminWhatsAppSender(
  admin: SupabaseClient,
  candidates: Array<string | null | undefined>
): Promise<boolean> {
  const candidateVariants = new Set<string>();
  for (const c of candidates) {
    if (!c) continue;
    for (const v of expandBrazilianPhoneVariants(c)) {
      candidateVariants.add(v);
    }
  }
  if (candidateVariants.size === 0) return false;

  const superNumbers = await resolveSuperAdminWhatsAppNumbers(admin);
  for (const v of candidateVariants) {
    if (superNumbers.has(v)) return true;
  }
  return false;
}
