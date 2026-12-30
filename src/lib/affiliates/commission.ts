import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyOwnerViaN8nOrWaha } from "@/lib/alerts/notify-owner";
import { PLAN_CATALOG, normalizePlanSlug } from "../../../config/plans";

export const REFERRAL_COOKIE_NAME = "flowik_ref";
export const DEFAULT_COMMISSION_RATE_BPS = 2000; // 20% Nível 1 (venda direta)
export const DEFAULT_TIER2_COMMISSION_RATE_BPS = 500; // 5% Nível 2 (venda de associado indicado)
export const AFFILIATE_COMMISSION_MAX_MONTHS = 4; // Comissão limitada ao valor de 4 mensalidades
export const AFFILIATE_TERMS_VERSION = "2026-12-v2";

export interface AffiliateMedalTier {
  slug: "starter" | "bronze" | "silver" | "gold" | "diamond";
  label: string;
  minSales: number;
  maxSales: number | null;
  accent: string;
  perk: string;
}

export const AFFILIATE_MEDALS: AffiliateMedalTier[] = [
  {
    slug: "bronze",
    label: "Medalha Bronze",
    minSales: 1,
    maxSales: 4,
    accent: "#CD7F32",
    perk: "Selo oficial Bronze no painel e 20% + 5% ativos.",
  },
  {
    slug: "silver",
    label: "Medalha Prata",
    minSales: 5,
    maxSales: 14,
    accent: "#94A3B8",
    perk: "Materiais exclusivos de divulgação e prioridade no suporte.",
  },
  {
    slug: "gold",
    label: "Medalha Ouro",
    minSales: 15,
    maxSales: 49,
    accent: "#F59E0B",
    perk: "Destaque no diretório de parceiros e elegibilidade para Placa Silver (25 vendas).",
  },
  {
    slug: "diamond",
    label: "Medalha Diamante",
    minSales: 50,
    maxSales: null,
    accent: "#38BDF8",
    perk: "Acesso ao grupo VIP de fundadores e Placas Gold (50) & Black Diamond (100).",
  },
];

export interface AffiliatePlaqueMilestone {
  slug: "plaque_25" | "plaque_50" | "plaque_100";
  title: string;
  requiredSales: number;
  description: string;
}

export const AFFILIATE_PLAQUES: AffiliatePlaqueMilestone[] = [
  {
    slug: "plaque_25",
    title: "Placa Silver Flowik CRM",
    requiredSales: 25,
    description: "Placa física oficial de 25 vendas confirmadas enviada para o seu endereço.",
  },
  {
    slug: "plaque_50",
    title: "Placa Gold Flowik CRM",
    requiredSales: 50,
    description: "Placa metálica personalizada Gold de 50 vendas + destaque de parceiro oficial.",
  },
  {
    slug: "plaque_100",
    title: "Placa Black Diamond Flowik CRM",
    requiredSales: 100,
    description: "Edição colecionador Black Diamond de 100 vendas + mentoria estratégica exclusiva.",
  },
];

export function computeAffiliateMedal(totalSales: number): {
  current: AffiliateMedalTier | null;
  next: AffiliateMedalTier | null;
  progressPercent: number;
} {
  const safeSales = Math.max(0, Math.floor(totalSales));
  let current: AffiliateMedalTier | null = null;
  for (const medal of AFFILIATE_MEDALS) {
    if (safeSales >= medal.minSales) {
      current = medal;
    }
  }
  const next = AFFILIATE_MEDALS.find((m) => m.minSales > safeSales) ?? null;
  if (!next) {
    return { current, next: null, progressPercent: 100 };
  }
  const floor = current ? current.minSales : 0;
  const span = Math.max(1, next.minSales - floor);
  const progressPercent = Math.min(100, Math.max(0, Math.round(((safeSales - floor) / span) * 100)));
  return { current, next, progressPercent };
}

export const AFFILIATE_TERMS_TEXT = `TERMO DE ADESÃO AO PROGRAMA DE ASSOCIADOS FLOWIK CRM & CONFORMIDADE LGPD (Versão ${AFFILIATE_TERMS_VERSION})

1. NATUREZA COMERCIAL LEGÍTIMA (LEI Nº 1.521/1951 E CÓDIGO CIVIL):
   A adesão ao Programa de Associados Flowik CRM é gratuita para clientes cadastrados e ativos. Toda remuneração deriva exclusivamente de assinaturas reais e pagas do software Flowik CRM confirmadas via Stripe. Não há cobrança de taxa de adesão, compra obrigatória de kits ou bônus por mero recrutamento.

2. ESTRUTURA TRANSPARENTE EM 2 NÍVEIS (ÁRVORE LIMITADA A 4 MENSALIDADES):
   • Nível 1 (Venda Direta): 20% sobre o valor de até 4 mensalidades do plano contratado (não incide sobre o valor total de contratos anuais ou bienais). Ex.: em um plano anual, você recebe 20% equivalentes a 4 mensalidades daquele plano.
   • Nível 2 (Rede de Associados Indicados): 5% sobre o valor de até 4 mensalidades das vendas realizadas por novos associados que se cadastraram por meio do seu link. A árvore limita-se estritamente a 2 níveis.
   • Auto-indicação é bloqueada automaticamente pelo servidor. Comissões entram em período de garantia de 14 dias (contra chargebacks/estornos) antes da liberação para saque via PIX (mínimo de R$ 50,00).

3. PRIVACIDADE E TRATAMENTO DE DADOS — LGPD (LEI Nº 13.709/2018):
   • Ao aceitar este termo, você autoriza a Flowik a coletar e armazenar de forma segura e isolada (RLS multi-tenant): nome completo, CPF/CNPJ, WhatsApp, canal de divulgação, chave PIX, endereço (quando resgatar placa física), data/hora, IP e navegador do aceite, estritamente para fins de execução contratual (Art. 7º, V), prevenção à fraude, repasse financeiro e cumprimento de obrigações fiscais (Art. 7º, II).
   • O associado compromete-se a respeitar integralmente a LGPD e o Marco Civil da Internet em suas divulgações, sendo estritamente proibido realizar spam, disparos não solicitados, uso indevido da marca Flowik em anúncios enganosos ou captação irregular de dados de terceiros.
   • Você pode exercer a qualquer momento seus direitos de titular (acesso, correção e exclusão nos limites legais) pelos canais oficiais em support@flowik.online.`;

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

/**
 * Caps the commissionable base strictly to 4 monthly installments of the plan
 * (never 20% of the full annual/biennial sale).
 */
export function calculateCappedCommissionBaseCents(params: {
  planSlug?: string | null;
  currency?: string | null;
  saleAmountCents: number;
  previousPaidBaseCents?: number;
  previousPaidCount?: number;
  billingInterval?: string | null;
}): number {
  const safeSale = Math.max(0, Math.round(params.saleAmountCents));
  if (safeSale <= 0) return 0;

  const prevBase = Math.max(0, Math.round(params.previousPaidBaseCents ?? 0));
  const prevCount = Math.max(0, Math.floor(params.previousPaidCount ?? 0));

  const canonical = normalizePlanSlug(params.planSlug);
  const currUpper = String(params.currency || "BRL").toUpperCase();
  const currKey =
    currUpper === "USD" || currUpper === "EUR" || currUpper === "BRL" ? currUpper : "BRL";

  if (canonical) {
    const monthlyPrice = PLAN_CATALOG[canonical].prices[currKey].monthly;
    const capTotalCents = Math.round(monthlyPrice * AFFILIATE_COMMISSION_MAX_MONTHS * 100);
    const remainingCapCents = Math.max(0, capTotalCents - prevBase);
    return Math.min(safeSale, remainingCapCents);
  }

  // Fallback when planSlug is unavailable: limit by interval & installment count
  if (prevCount >= AFFILIATE_COMMISSION_MAX_MONTHS) return 0;
  const interval = String(params.billingInterval || "").toLowerCase();
  if (interval === "biennial") {
    return Math.round((safeSale * AFFILIATE_COMMISSION_MAX_MONTHS) / 24);
  }
  if (interval === "annual") {
    return Math.round((safeSale * AFFILIATE_COMMISSION_MAX_MONTHS) / 12);
  }
  return safeSale;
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
  billingInterval?: string | null;
}): Promise<{
  created: boolean;
  commissionAmountCents?: number;
  tier2CommissionAmountCents?: number;
}> {
  const saleAmountCents = Math.round(Number(params.saleAmountCents || 0));
  if (saleAmountCents <= 0) {
    return { created: false };
  }

  let buyerUserId: string | null = null;
  let referral: {
    id: string;
    affiliate_id: string;
    referred_user_id: string | null;
    referral_code: string;
    status: string;
  } | null = null;

  const { data: orgRow } = await params.admin
    .from("organizations")
    .select("owner_id")
    .eq("id", params.organizationId)
    .maybeSingle();
  buyerUserId = orgRow?.owner_id ? String(orgRow.owner_id) : null;

  const { data: byOrg } = await params.admin
    .from("affiliate_referrals")
    .select("id, affiliate_id, referred_user_id, referral_code, status")
    .eq("referred_organization_id", params.organizationId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (byOrg) {
    referral = byOrg;
  } else if (buyerUserId) {
    const { data: byUser } = await params.admin
      .from("affiliate_referrals")
      .select("id, affiliate_id, referred_user_id, referral_code, status")
      .eq("referred_user_id", buyerUserId)
      .maybeSingle();
    if (byUser) {
      referral = byUser;
      await params.admin
        .from("affiliate_referrals")
        .update({ referred_organization_id: params.organizationId })
        .eq("id", byUser.id);
    }
  }

  if (!referral) {
    return { created: false };
  }

  const { data: affiliate } = await params.admin
    .from("affiliate_profiles")
    .select(
      "id, user_id, referral_code, commission_rate_bps, parent_affiliate_id, tier2_commission_rate_bps, status"
    )
    .eq("id", referral.affiliate_id)
    .maybeSingle();

  if (!affiliate || affiliate.status !== "active") {
    return { created: false };
  }
  if (buyerUserId && affiliate.user_id === buyerUserId) {
    return { created: false };
  }

  const currency = String(params.currency || "brl").toLowerCase();
  const availableAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  // --- TIER 1 (20% direct affiliate) ---
  const { data: existingTier1 } = await params.admin
    .from("affiliate_commissions")
    .select("id")
    .eq("stripe_event_id", params.stripeEventId)
    .eq("affiliate_id", affiliate.id)
    .eq("tier", 1)
    .maybeSingle();

  let tier1Created = false;
  let tier1Amount = 0;

  if (!existingTier1) {
    const { data: priorT1Rows } = await params.admin
      .from("affiliate_commissions")
      .select("sale_amount_cents, status")
      .eq("referral_id", referral.id)
      .eq("tier", 1)
      .neq("status", "cancelled");

    const priorT1List = Array.isArray(priorT1Rows) ? priorT1Rows : [];
    const priorT1BaseCents = priorT1List.reduce(
      (sum, r) => sum + Number((r as { sale_amount_cents?: number }).sale_amount_cents || 0),
      0
    );
    const cappedT1BaseCents = calculateCappedCommissionBaseCents({
      planSlug: params.planSlug,
      currency,
      saleAmountCents,
      previousPaidBaseCents: priorT1BaseCents,
      previousPaidCount: priorT1List.length,
      billingInterval: params.billingInterval,
    });

    if (cappedT1BaseCents > 0) {
      const rateBps = Number(affiliate.commission_rate_bps ?? DEFAULT_COMMISSION_RATE_BPS);
      tier1Amount = calculateCommissionCents(cappedT1BaseCents, rateBps);
      const { error: insertErr } = await params.admin.from("affiliate_commissions").insert({
        affiliate_id: affiliate.id,
        referral_id: referral.id,
        stripe_event_id: params.stripeEventId,
        stripe_object_id: params.stripeObjectId ?? null,
        plan_slug: params.planSlug ?? null,
        currency,
        sale_amount_cents: cappedT1BaseCents,
        commission_rate_bps: rateBps,
        commission_amount_cents: tier1Amount,
        tier: 1,
        status: "pending",
        available_at: availableAt,
      });
      if (!insertErr) {
        tier1Created = true;
        await params.admin
          .from("affiliate_referrals")
          .update({ status: "converted" })
          .eq("id", referral.id);

        await notifyOwnerViaN8nOrWaha({
          event: "affiliate_commission",
          data: {
            tier: 1,
            referral_code: affiliate.referral_code,
            plan_slug: params.planSlug ?? "unknown",
            currency,
            sale_amount_cents: cappedT1BaseCents,
            commission_amount_cents: tier1Amount,
          },
        }).catch(() => undefined);
      }
    }
  }

  // --- TIER 2 (5% parent affiliate in 2-level tree) ---
  let tier2Amount = 0;
  if (affiliate.parent_affiliate_id && affiliate.parent_affiliate_id !== affiliate.id) {
    const { data: parentAff } = await params.admin
      .from("affiliate_profiles")
      .select("id, user_id, referral_code, tier2_commission_rate_bps, status")
      .eq("id", affiliate.parent_affiliate_id)
      .maybeSingle();

    if (
      parentAff &&
      parentAff.status === "active" &&
      (!buyerUserId || parentAff.user_id !== buyerUserId) &&
      parentAff.user_id !== affiliate.user_id
    ) {
      const { data: existingTier2 } = await params.admin
        .from("affiliate_commissions")
        .select("id")
        .eq("stripe_event_id", params.stripeEventId)
        .eq("affiliate_id", parentAff.id)
        .eq("tier", 2)
        .maybeSingle();

      if (!existingTier2) {
        const { data: priorT2Rows } = await params.admin
          .from("affiliate_commissions")
          .select("sale_amount_cents, status")
          .eq("referral_id", referral.id)
          .eq("tier", 2)
          .neq("status", "cancelled");

        const priorT2List = Array.isArray(priorT2Rows) ? priorT2Rows : [];
        const priorT2BaseCents = priorT2List.reduce(
          (sum, r) => sum + Number((r as { sale_amount_cents?: number }).sale_amount_cents || 0),
          0
        );
        const cappedT2BaseCents = calculateCappedCommissionBaseCents({
          planSlug: params.planSlug,
          currency,
          saleAmountCents,
          previousPaidBaseCents: priorT2BaseCents,
          previousPaidCount: priorT2List.length,
          billingInterval: params.billingInterval,
        });

        const tier2RateBps = Number(
          parentAff.tier2_commission_rate_bps ?? DEFAULT_TIER2_COMMISSION_RATE_BPS
        );
        tier2Amount = calculateCommissionCents(cappedT2BaseCents, tier2RateBps);
        if (tier2Amount > 0) {
          const { error: t2Err } = await params.admin.from("affiliate_commissions").insert({
            affiliate_id: parentAff.id,
            referral_id: referral.id,
            stripe_event_id: params.stripeEventId,
            stripe_object_id: params.stripeObjectId ?? null,
            plan_slug: params.planSlug ?? null,
            currency,
            sale_amount_cents: cappedT2BaseCents,
            commission_rate_bps: tier2RateBps,
            commission_amount_cents: tier2Amount,
            tier: 2,
            status: "pending",
            available_at: availableAt,
          });
          if (!t2Err) {
            await notifyOwnerViaN8nOrWaha({
              event: "affiliate_commission",
              data: {
                tier: 2,
                referral_code: parentAff.referral_code,
                plan_slug: params.planSlug ?? "unknown",
                currency,
                sale_amount_cents: cappedT2BaseCents,
                commission_amount_cents: tier2Amount,
              },
            }).catch(() => undefined);
          }
        }
      }
    }
  }

  return {
    created: tier1Created,
    ...(tier1Created ? { commissionAmountCents: tier1Amount } : {}),
    ...(tier2Amount > 0 ? { tier2CommissionAmountCents: tier2Amount } : {}),
  };
}
