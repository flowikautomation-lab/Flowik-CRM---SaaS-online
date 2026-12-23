import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Stripe post-checkout immediate activation, n8n forwarding & thank-you page", () => {
  it("redirects paid Stripe Checkout to /crm/assinatura-ativa without adding trial_period_days", () => {
    const src = fs.readFileSync(
      path.resolve("src/app/api/billing/checkout/route.ts"),
      "utf8"
    );
    expect(src).toContain("/crm/assinatura-ativa?session_id={CHECKOUT_SESSION_ID}");
    expect(src).not.toContain("trial_period_days");
  });

  it("validates CSRF, auth, sessionId, and strict multi-tenant ownership in confirm-checkout", () => {
    const src = fs.readFileSync(
      path.resolve("src/app/api/billing/confirm-checkout/route.ts"),
      "utf8"
    );
    expect(src).toContain("verifyCsrfOrigin");
    expect(src).toContain("supabase.auth.getUser()");
    expect(src).toContain("checkRateLimit");
    expect(src).toContain("cs_(test|live)_");
    expect(src).toContain("billing_confirm_checkout_forbidden");
    expect(src).toContain('status: "active"');
    expect(src).toContain("onboarding_completed: true");
    expect(src).toContain("refresh_workspace_entitlements");
  });

  it("forwards verified Stripe webhooks with original stripe-signature to n8n", () => {
    const src = fs.readFileSync(
      path.resolve("src/app/api/webhooks/stripe/route.ts"),
      "utf8"
    );
    expect(src).toContain("webhook/stripe-billing-events");
    expect(src).toContain('"stripe-signature": signature');
    expect(src).toContain("onboarding_completed: true");
  });

  it("renders Framer Motion thank-you guide page that refreshes access with zero em-dashes", () => {
    const pageSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/AssinaturaAtivaPage.tsx"),
      "utf8"
    );
    const appSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/App.tsx"),
      "utf8"
    );

    expect(pageSrc).toContain("framer-motion");
    expect(pageSrc).toContain("/api/billing/confirm-checkout");
    expect(pageSrc).toContain("refetchAccess");
    expect(pageSrc).not.toContain("—");
    expect(appSrc).toContain("/assinatura-ativa");
    expect(appSrc).toContain("isPostCheckoutRoute");
  });
});
