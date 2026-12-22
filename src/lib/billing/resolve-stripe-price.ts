import type { BillingInterval } from "./plan-catalog";

export type DbPlanSlug = "starter" | "professional" | "business";
export type SupportedCurrency = "USD" | "BRL" | "EUR";

export interface PlanStripeSource {
  id?: string;
  slug?: string;
  stripe_price_id?: string | null;
  limits?: unknown;
  provider_ids?: unknown;
}

function isUsablePriceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !value.toLowerCase().includes("placeholder")
  );
}

function lookupInPriceMap(
  map: unknown,
  currency: SupportedCurrency,
  billingInterval: BillingInterval
): string | null {
  if (!map || typeof map !== "object" || Array.isArray(map)) return null;
  const record = map as Record<string, unknown>;
  const currUpper = currency.toUpperCase();
  const currLower = currency.toLowerCase();

  // 1. Nested by currency: { BRL: { annual: "price_..." } } or { brl: { annual: "price_..." } }
  const nestedByCurrency = record[currUpper] ?? record[currLower];
  if (nestedByCurrency && typeof nestedByCurrency === "object" && !Array.isArray(nestedByCurrency)) {
    const candidate = (nestedByCurrency as Record<string, unknown>)[billingInterval];
    if (isUsablePriceId(candidate)) return candidate.trim();
  }

  // 2. Flat currency + interval key: { brl_annual: "price_..." } or { BRL_annual: "price_..." }
  const flatCurrencyKey =
    record[`${currLower}_${billingInterval}`] ?? record[`${currUpper}_${billingInterval}`];
  if (isUsablePriceId(flatCurrencyKey)) return flatCurrencyKey.trim();

  // 3. Flat interval key: { annual: "price_..." }
  const flatInterval = record[billingInterval];
  if (isUsablePriceId(flatInterval)) return flatInterval.trim();

  return null;
}

function collectStringValues(node: unknown, out: Set<string>, depth = 0): void {
  if (depth > 4 || node === null || node === undefined) return;
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (trimmed) out.add(trimmed);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectStringValues(item, out, depth + 1);
    return;
  }
  if (typeof node === "object") {
    for (const val of Object.values(node as Record<string, unknown>)) {
      collectStringValues(val, out, depth + 1);
    }
  }
}

export function resolveStripePriceIdFromPlan(params: {
  planSlug: DbPlanSlug;
  billingInterval: BillingInterval;
  currency: SupportedCurrency;
  planRow: PlanStripeSource;
  readEnv: (key: string) => string | undefined;
}): string | null {
  const { planSlug, billingInterval, currency, planRow, readEnv } = params;
  const planUpper = planSlug.toUpperCase();
  const currUpper = currency.toUpperCase();
  const intervalUpper = billingInterval.toUpperCase();

  // 1. Database `plans.limits.stripe_prices`
  const limitsStripePrices = (planRow.limits as { stripe_prices?: unknown } | null)?.stripe_prices;
  const fromLimits = lookupInPriceMap(limitsStripePrices, currency, billingInterval);
  if (fromLimits) return fromLimits;

  // 2. Database `plans.provider_ids.stripe`
  const providerStripe = (planRow.provider_ids as { stripe?: unknown } | null)?.stripe;
  const fromProviderIds = lookupInPriceMap(providerStripe, currency, billingInterval);
  if (fromProviderIds) return fromProviderIds;

  // 3. Currency-specific environment variable: STRIPE_PRICE_STARTER_BRL_ANNUAL
  const currencyEnv = readEnv(`STRIPE_PRICE_${planUpper}_${currUpper}_${intervalUpper}`);
  if (isUsablePriceId(currencyEnv)) return currencyEnv.trim();

  // 4. Interval-specific environment variable: STRIPE_PRICE_STARTER_ANNUAL
  const intervalEnv = readEnv(`STRIPE_PRICE_${planUpper}_${intervalUpper}`);
  if (isUsablePriceId(intervalEnv)) return intervalEnv.trim();

  // 5. Legacy monthly env fallback
  if (billingInterval === "monthly") {
    const legacyMonthly = readEnv(`STRIPE_PRICE_${planUpper}_MONTHLY`);
    if (isUsablePriceId(legacyMonthly)) return legacyMonthly.trim();
  }

  return null;
}

export function matchPlanByStripePriceId<
  T extends {
    id: string;
    slug: string;
    stripe_price_id?: string | null;
    limits?: unknown;
    provider_ids?: unknown;
  },
>(plans: T[], priceId: string | null | undefined): { id: string; slug: string } | null {
  const target = typeof priceId === "string" ? priceId.trim() : "";
  if (!target) return null;

  for (const plan of plans) {
    if (plan.stripe_price_id && plan.stripe_price_id.trim() === target) {
      return { id: plan.id, slug: plan.slug };
    }

    const candidates = new Set<string>();
    const limitsStripePrices = (plan.limits as { stripe_prices?: unknown } | null)?.stripe_prices;
    const providerStripe = (plan.provider_ids as { stripe?: unknown } | null)?.stripe;
    collectStringValues(limitsStripePrices, candidates);
    collectStringValues(providerStripe, candidates);

    if (candidates.has(target)) {
      return { id: plan.id, slug: plan.slug };
    }
  }

  return null;
}
