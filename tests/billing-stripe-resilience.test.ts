import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
const mockStripeCustomersCreate = vi.fn();
const mockStripePricesList = vi.fn();
const mockStripeCheckoutCreate = vi.fn();
const mockStripePortalCreate = vi.fn();
const mockEmitSecurityEvent = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockAuthorizeWorkspaceRequest = vi.fn();

const mockState = {
  membership: { organization_id: "org-1", role: "owner" } as {
    organization_id: string;
    role: string;
  } | null,
  plan: {
    id: "plan-1",
    slug: "starter",
    stripe_price_id: "price_live_missing",
    limits: {
      stripe_prices: {
        monthly: "price_live_missing",
        annual: "price_live_missing_annual",
        biennial: "price_live_missing_biennial",
      },
    },
  },
  existingCustomer: { stripe_customer_id: "cus_old_mode" } as {
    stripe_customer_id: string;
  } | null,
  existingSub: null as { status: string } | null,
  subscriptionsUpserts: [] as Array<Record<string, unknown>>,
  customersUpserts: [] as Array<Record<string, unknown>>,
};

function makeAdminClient() {
  return {
    from(table: string) {
      if (table === "plans") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: mockState.plan, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "organization_members") {
        return {
          select: () => ({
            eq: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: mockState.membership, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "tenants") {
        return {
          select: () => ({
            eq: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: { id: "tenant-1" }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "stripe_customers") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockState.existingCustomer, error: null }),
            }),
          }),
          upsert: async (payload: Record<string, unknown>) => {
            mockState.customersUpserts.push(payload);
            return { data: payload, error: null };
          },
        };
      }
      if (table === "subscriptions") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockState.existingSub, error: null }),
            }),
          }),
          upsert: async (payload: Record<string, unknown>) => {
            mockState.subscriptionsUpserts.push(payload);
            return { data: payload, error: null };
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => makeAdminClient(),
}));

vi.mock("@/lib/stripe/server", () => ({
  getStripeServerClient: () => ({
    customers: { create: mockStripeCustomersCreate },
    prices: { list: mockStripePricesList },
    checkout: { sessions: { create: mockStripeCheckoutCreate } },
    billingPortal: { sessions: { create: mockStripePortalCreate } },
  }),
}));

vi.mock("@/lib/env", () => ({
  readServerEnv: () => undefined,
  resolvePublicAppOrigin: (origin: string) => origin || "https://flowik.online",
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  buildRateLimitResponse: () => new Response(JSON.stringify({ error: "rate_limited" }), { status: 429 }),
}));

vi.mock("@/lib/security/session", () => ({
  extractClientIp: () => "127.0.0.1",
  verifyCsrfOrigin: () => true,
}));

vi.mock("@/lib/security/audit", () => ({
  emitSecurityEvent: (...args: unknown[]) => mockEmitSecurityEvent(...args),
}));

vi.mock("@/lib/security/authorize", () => ({
  authorizeWorkspaceRequest: (...args: unknown[]) => mockAuthorizeWorkspaceRequest(...args),
}));

import { POST as checkoutPOST } from "@/app/api/billing/checkout/route";
import { POST as portalPOST } from "@/app/api/billing/portal/route";

describe("Fase 1 — Stripe checkout/portal resilience & onboarding DB migration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "owner@flowik.online", user_metadata: { full_name: "Owner" } } },
      error: null,
    });
    mockCheckRateLimit.mockResolvedValue({ allowed: true });
    mockEmitSecurityEvent.mockResolvedValue(undefined);
    mockAuthorizeWorkspaceRequest.mockResolvedValue({
      ok: true,
      ctx: {
        organizationId: "org-1",
        requestId: "req-1",
        userId: "user-1",
        ipAddress: "127.0.0.1",
      },
    });
    mockState.existingCustomer = { stripe_customer_id: "cus_old_mode" };
    mockState.existingSub = null;
    mockState.subscriptionsUpserts = [];
    mockState.customersUpserts = [];
  });

  it("returns 422 stripe_price_mode_mismatch and never writes pending subscription when price is missing", async () => {
    mockStripeCheckoutCreate.mockRejectedValueOnce(
      Object.assign(new Error("No such price: 'price_live_missing_annual'"), {
        code: "resource_missing",
        param: "line_items[0][price]",
      })
    );
    mockStripePricesList.mockResolvedValueOnce({ data: [] });

    const req = new NextRequest("https://flowik.online/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planSlug: "starter", billingInterval: "annual", currency: "usd" }),
    });

    const res = await checkoutPOST(req);
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.code).toBe("stripe_price_mode_mismatch");
    expect(mockState.subscriptionsUpserts).toHaveLength(0);
    expect(mockEmitSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "billing_checkout_price_mode_mismatch" })
    );
  });

  it("recovers via lookup_keys fallback when configured price belongs to another Stripe account/mode", async () => {
    mockStripeCheckoutCreate
      .mockRejectedValueOnce(
        Object.assign(new Error("No such price: 'price_live_missing_annual'"), {
          code: "resource_missing",
          param: "line_items[0][price]",
        })
      )
      .mockResolvedValueOnce({
        id: "cs_ok_1",
        url: "https://checkout.stripe.com/c/pay/cs_ok_1",
      });
    mockStripePricesList.mockResolvedValueOnce({
      data: [{ id: "price_active_lookup_annual" }],
    });

    const req = new NextRequest("https://flowik.online/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planSlug: "starter", billingInterval: "annual", currency: "usd" }),
    });

    const res = await checkoutPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.checkoutUrl).toBe("https://checkout.stripe.com/c/pay/cs_ok_1");
    expect(mockStripePricesList).toHaveBeenCalledWith({
      lookup_keys: ["flowik_starter_usd_annual", "flowik_starter_annual"],
      active: true,
      limit: 5,
    });
    expect(mockState.subscriptionsUpserts).toHaveLength(1);
    expect(mockState.subscriptionsUpserts[0]).toMatchObject({
      status: "pending",
      stripe_price_id: "price_active_lookup_annual",
    });
  });

  it("recreates Stripe customer and retries when stored customer belongs to another mode/account", async () => {
    mockStripeCheckoutCreate
      .mockRejectedValueOnce(
        Object.assign(new Error("No such customer: 'cus_old_mode'"), {
          code: "resource_missing",
          param: "customer",
        })
      )
      .mockResolvedValueOnce({
        id: "cs_ok_2",
        url: "https://checkout.stripe.com/c/pay/cs_ok_2",
      });
    mockStripeCustomersCreate.mockResolvedValueOnce({ id: "cus_fresh_live" });

    const req = new NextRequest("https://flowik.online/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planSlug: "starter", billingInterval: "annual", currency: "usd" }),
    });

    const res = await checkoutPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.checkoutUrl).toBe("https://checkout.stripe.com/c/pay/cs_ok_2");
    expect(mockState.customersUpserts).toHaveLength(1);
    expect(mockState.customersUpserts[0]).toMatchObject({
      stripe_customer_id: "cus_fresh_live",
    });
    expect(mockState.subscriptionsUpserts[0]).toMatchObject({
      stripe_customer_id: "cus_fresh_live",
      status: "pending",
    });
  });

  it("returns 422 stripe_customer_mode_mismatch from portal route on missing Stripe customer", async () => {
    mockStripePortalCreate.mockRejectedValueOnce(
      Object.assign(new Error("No such customer: 'cus_old_mode'"), {
        code: "resource_missing",
        param: "customer",
      })
    );

    const req = new NextRequest("https://flowik.online/api/billing/portal", {
      method: "POST",
    });

    const res = await portalPOST(req);
    const json = await res.json();

    expect(res.status).toBe(422);
    expect(json.code).toBe("stripe_customer_mode_mismatch");
  });

  it("keeps Part A onboarding migration hardened with advisory lock, picture support and revokes", () => {
    const sql = readFileSync(
      path.resolve("supabase/migrations/202612210002_onboarding_profiles_and_ensure_workspace.sql"),
      "utf-8"
    );
    expect(sql).toContain("onboarding_passo");
    expect(sql).toContain("onboarding_concluido_em");
    expect(sql).toContain("new.raw_user_meta_data ->> 'picture'");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.ensure_workspace");
    expect(sql).toContain("pg_advisory_xact_lock");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.ensure_workspace(text) FROM public, anon");
  });
});
