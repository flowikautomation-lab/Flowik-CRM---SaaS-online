import { describe, it, expect } from "vitest";
import Stripe from "stripe";
import { isValidPlanSlug } from "@/lib/billing/plan-catalog";

describe("Stripe Webhook Signature & Plan Validation", () => {
  it("verifies valid Stripe webhook signatures and rejects invalid ones", () => {
    const stripe = new Stripe("sk_test_mock_key_for_signature_unit_test");
    const secret = "whsec_test_secret_12345";
    const payload = JSON.stringify({
      id: "evt_test_123",
      object: "event",
      type: "checkout.session.completed",
    });

    const header = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
    });

    const verified = stripe.webhooks.constructEvent(payload, header, secret);
    expect(verified.id).toBe("evt_test_123");
    expect(verified.type).toBe("checkout.session.completed");

    expect(() =>
      stripe.webhooks.constructEvent(payload, "t=123,v1=tampered_sig", secret)
    ).toThrow();
  });

  it("validates allowed plan slugs and rejects untrusted inputs", () => {
    expect(isValidPlanSlug("starter")).toBe(true);
    expect(isValidPlanSlug("professional")).toBe(true);
    expect(isValidPlanSlug("business")).toBe(true);
    expect(isValidPlanSlug("free")).toBe(false);
    expect(isValidPlanSlug("enterprise_custom_price")).toBe(false);
    expect(isValidPlanSlug(null)).toBe(false);
  });
});
