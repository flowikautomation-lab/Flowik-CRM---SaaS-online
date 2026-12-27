import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyOwnerViaN8nOrWaha } from "@/lib/alerts/notify-owner";

export const REFERRAL_COOKIE_NAME = "flowik_ref";
export const DEFAULT_COMMISSION_RATE_BPS = 2000; // 20%

export function normalizeReferralCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const clean = String(raw)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");
  if (clean.length < 4 || clean.length > 24) return null;
  return clean;
}

export function generateReferralCode(seed?: string): string {
  const cleanSeed = String(seed || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 6);
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${cleanSeed || "FLW"}${suffix}`;
}

export function calculateCommissionCents(
  saleAmountCents: number,
  commissionRateBps: number
): number {
  const safeSale = Math.max(0, Math.round(saleAmountCents));
  const safeRate = Math.min(10000, Math.max(0, Math.round(commissionRateBps)));
  return Math.round((safeSale * safeRate) / 10000);
}

export async function attributeReferralOnSignup(params: {
  admin: SupabaseClient;
  referralCode: string | null | undefined;
  referredUserId: string;
  referredOrganizationId: string | null;
  sourceUrl?: string | null;
}): Promise<boolean> {
  const code = normalizeReferralCode(params.referralCode);
  if (!code) return false;

  const { data: affiliate } = await params.admin
    .from("affiliate_profiles")
    .select("id, user_id, referral_code, status")
    .eq("referral_code", code)
    .eq("status", "active")
    .maybeSingle();

  if (!affiliate?.id) return false;
  // Block self-referral
  if (affiliate.user_id === params.referredUserId) return false;

  const { error } = await params.admin.from("affiliate_referrals").upsert(
    {
      affiliate_id: affiliate.id,
      referred_user_id: params.referredUserId,
      referred_organization_id: params.referredOrganizationId,
      referral_code: affiliate.referral_code,
      status: "trialing",
      source_url: params.sourceUrl ? String(params.sourceUrl).slice(0, 300) : null,
    },
    { onConflict: "referred_user_id", ignoreDuplicates: true }
  );

  return !error;
}

export async function recordAffiliateCommissionForPayment(params: {
  admin: SupabaseClient;
  stripeEventId: string;
  stripeObjectId?: string | null;
  organizationId: string;
  planSlug?: string | null;
  currency?: string | null;
  saleAmountCents: number;
}): Promise<{ created: boolean; commissionAmountCents?: number }> {
  const saleAmountCents = Math.round(Number(params.saleAmountCents || 0));
  if (saleAmountCents <= 0) {
    return { created: false };
  }

  // Find referral attributed to this organization (or its owner user)
  let referral: {
    id: string;
    affiliate_id: string;
    referral_code: string;
    status: string;
  } | null = null;

  const { data: byOrg } = await params.admin
    .from("affiliate_referrals")
    .select("id, affiliate_id, referral_code, status")
    .eq("referred_organization_id", params.organizationId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (byOrg) {
    referral = byOrg;
  } else {
    const { data: orgRow } = await params.admin
      .from("organizations")
      .select("owner_id")
      .eq("id", params.organizationId)
      .maybeSingle();
    if (orgRow?.owner_id) {
      const { data: byUser } = await params.admin
        .from("affiliate_referrals")
        .select("id, affiliate_id, referral_code, status")
        .eq("referred_user_id", orgRow.owner_id)
        .maybeSingle();
      if (byUser) {
        referral = byUser;
        await params.admin
          .from("affiliate_referrals")
          .update({ referred_organization_id: params.organizationId })
          .eq("id", byUser.id);
      }
    }
  }

  if (!referral) {
    return { created: false };
  }

  const { data: affiliate } = await params.admin
    .from("affiliate_profiles")
    .select("id, user_id, referral_code, commission_rate_bps, status")
    .eq("id", referral.affiliate_id)
    .maybeSingle();

  if (!affiliate || affiliate.status !== "active") {
    return { created: false };
  }

  // Idempotency guard via unique stripe_event_id
  const { data: existingCommission } = await params.admin
    .from("affiliate_commissions")
    .select("id")
    .eq("stripe_event_id", params.stripeEventId)
    .maybeSingle();

  if (existingCommission) {
    return { created: false };
  }

  const commissionRateBps = Number(affiliate.commission_rate_bps ?? DEFAULT_COMMISSION_RATE_BPS);
  const commissionAmountCents = calculateCommissionCents(saleAmountCents, commissionRateBps);
  const currency = String(params.currency || "brl").toLowerCase();
  const availableAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const { error: insertError } = await params.admin.from("affiliate_commissions").insert({
    affiliate_id: affiliate.id,
    referral_id: referral.id,
    stripe_event_id: params.stripeEventId,
    stripe_object_id: params.stripeObjectId ?? null,
    plan_slug: params.planSlug ?? null,
    currency,
    sale_amount_cents: saleAmountCents,
    commission_rate_bps: commissionRateBps,
    commission_amount_cents: commissionAmountCents,
    status: "pending",
    available_at: availableAt,
  });

  if (insertError) {
    return { created: false };
  }

  await params.admin
    .from("affiliate_referrals")
    .update({ status: "converted" })
    .eq("id", referral.id);

  // Non-fatal owner notification via n8n/WAHA
  await notifyOwnerViaN8nOrWaha({
    event: "affiliate_commission",
    data: {
      referral_code: affiliate.referral_code,
      plan_slug: params.planSlug ?? "unknown",
      currency,
      sale_amount_cents: saleAmountCents,
      commission_amount_cents: commissionAmountCents,
    },
  }).catch(() => undefined);

  return { created: true, commissionAmountCents };
}
