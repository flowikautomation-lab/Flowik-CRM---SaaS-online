import { describe, expect, it } from "vitest";
import {
  matchPlanByStripePriceId,
  resolveStripePriceIdFromPlan,
} from "@/lib/billing/resolve-stripe-price";
import { isSafeExternalMediaUrl } from "@/lib/security/safe-media-url";

describe("resolveStripePriceIdFromPlan", () => {
  const samplePlan = {
    id: "plan-1",
    slug: "professional",
    stripe_price_id: "price_default_usd",
    limits: {
      stripe_prices: {
        monthly: "price_flat_monthly",
        brl_biennial: "price_flat_brl_biennial",
        BRL: {
          annual: "price_nested_brl_annual",
        },
        EUR: {
          monthly: "price_nested_eur_monthly",
        },
      },
    },
    provider_ids: {
      stripe: {
        USD: {
          annual: "price_provider_usd_annual",
        },
      },
    },
  };

  it("resolves nested currency + interval from limits.stripe_prices", () => {
    const id = resolveStripePriceIdFromPlan({
      planSlug: "professional",
      billingInterval: "annual",
      currency: "BRL",
      planRow: samplePlan,
      readEnv: () => undefined,
    });
    expect(id).toBe("price_nested_brl_annual");
  });

  it("resolves flat currency_interval key from limits.stripe_prices", () => {
    const id = resolveStripePriceIdFromPlan({
      planSlug: "professional",
      billingInterval: "biennial",
      currency: "BRL",
      planRow: samplePlan,
      readEnv: () => undefined,
    });
    expect(id).toBe("price_flat_brl_biennial");
  });

  it("resolves from provider_ids.stripe when not in limits", () => {
    const id = resolveStripePriceIdFromPlan({
      planSlug: "professional",
      billingInterval: "annual",
      currency: "USD",
      planRow: samplePlan,
      readEnv: () => undefined,
    });
    expect(id).toBe("price_provider_usd_annual");
  });

  it("falls back to currency-specific env var and rejects placeholders", () => {
    const env: Record<string, string> = {
      STRIPE_PRICE_STARTER_BRL_ANNUAL: "price_env_starter_brl_annual",
    };
    const id = resolveStripePriceIdFromPlan({
      planSlug: "starter",
      billingInterval: "annual",
      currency: "BRL",
      planRow: {
        limits: {
          stripe_prices: {
            BRL: { annual: "price_placeholder_123" },
          },
        },
      },
      readEnv: (key) => env[key],
    });
    expect(id).toBe("price_env_starter_brl_annual");
  });
});

describe("matchPlanByStripePriceId", () => {
  const plans = [
    {
      id: "id-starter",
      slug: "starter",
      stripe_price_id: "price_start_default",
      limits: {
        stripe_prices: {
          BRL: { annual: "price_start_brl_annual", monthly: "price_start_brl_monthly" },
        },
      },
      provider_ids: {},
    },
    {
      id: "id-business",
      slug: "business",
      stripe_price_id: null,
      limits: { stripe_prices: { eur_annual: "price_biz_eur_annual" } },
      provider_ids: { stripe: { USD: { annual: "price_biz_usd_annual" } } },
    },
  ];

  it("matches direct stripe_price_id", () => {
    expect(matchPlanByStripePriceId(plans, "price_start_default")).toEqual({
      id: "id-starter",
      slug: "starter",
    });
  });

  it("matches nested multi-currency price ID in limits.stripe_prices", () => {
    expect(matchPlanByStripePriceId(plans, "price_start_brl_annual")).toEqual({
      id: "id-starter",
      slug: "starter",
    });
  });

  it("matches flat currency_interval key in limits.stripe_prices", () => {
    expect(matchPlanByStripePriceId(plans, "price_biz_eur_annual")).toEqual({
      id: "id-business",
      slug: "business",
    });
  });

  it("matches nested price ID in provider_ids.stripe", () => {
    expect(matchPlanByStripePriceId(plans, "price_biz_usd_annual")).toEqual({
      id: "id-business",
      slug: "business",
    });
  });

  it("returns null for unknown price ID", () => {
    expect(matchPlanByStripePriceId(plans, "price_unknown")).toBeNull();
  });
});

describe("isSafeExternalMediaUrl", () => {
  it("allows valid public HTTPS CDN URLs", () => {
    expect(isSafeExternalMediaUrl("https://pps.whatsapp.net/v/t61.24694-24/abc.jpg")).toBe(true);
    expect(isSafeExternalMediaUrl("https://lh3.googleusercontent.com/a/avatar")).toBe(true);
    expect(isSafeExternalMediaUrl("https://mmg.whatsapp.net/o1/v/pic.png")).toBe(true);
  });

  it("rejects non-HTTPS, credentials, localhost, internal domains, and raw IPs", () => {
    expect(isSafeExternalMediaUrl("http://pps.whatsapp.net/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://user:pass@pps.whatsapp.net/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://localhost/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://service.internal/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://127.0.0.1/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafeExternalMediaUrl("https://10.0.0.1/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://192.168.1.1/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("https://[::1]/avatar.jpg")).toBe(false);
    expect(isSafeExternalMediaUrl("not-a-url")).toBe(false);
  });
});
