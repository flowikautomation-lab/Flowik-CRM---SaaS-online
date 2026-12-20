import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => {
    throw new Error("Outside Cloudflare context");
  },
}));

import { resolvePublicAppOrigin } from "@/lib/env";

describe("Billing redirect origin & Cloudflare Stripe hardening", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ignores localhost NEXT_PUBLIC_APP_URL when request origin is production", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    expect(resolvePublicAppOrigin("https://flowik.online")).toBe("https://flowik.online");
  });

  it("uses configured production NEXT_PUBLIC_APP_URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://flowik.online/");
    expect(resolvePublicAppOrigin("https://flowik-crm---saas-online.flowikautomation.workers.dev")).toBe(
      "https://flowik.online"
    );
  });

  it("allows localhost NEXT_PUBLIC_APP_URL when developing locally", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    expect(resolvePublicAppOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  });

  it("guards LANDING_URL in Vite SPA and configures Stripe Fetch HTTP client", () => {
    const spaSupabase = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/lib/supabase.ts"),
      "utf-8"
    );
    expect(spaSupabase).toContain("resolveLandingUrl");
    expect(spaSupabase).toContain("isConfiguredLocal && !isBrowserLocal");

    const stripeServer = readFileSync(path.resolve("src/lib/stripe/server.ts"), "utf-8");
    expect(stripeServer).toContain("Stripe.createFetchHttpClient()");
    expect(stripeServer).toContain('readServerEnv("STRIPE_SECRET_KEY")');

    const stripeWebhook = readFileSync(path.resolve("src/app/api/webhooks/stripe/route.ts"), "utf-8");
    expect(stripeWebhook).toContain("constructEventAsync");
    expect(stripeWebhook).toContain('readServerEnv("STRIPE_WEBHOOK_SECRET")');
  });
});
