import { describe, it, expect } from "vitest";
import {
  doesSubscriptionGrantAccess,
  evaluateOrganizationAccess,
  isValidSubscriptionTransition,
  mapStripeStatusToLocal,
  canManageBilling,
  canManageOrganization,
} from "@/lib/billing/subscription-state";

describe("Subscription State Machine & Access Control", () => {
  it("grants CRM access ONLY when subscription status is active", () => {
    expect(doesSubscriptionGrantAccess("active")).toBe(true);
    expect(doesSubscriptionGrantAccess("pending")).toBe(false);
    expect(doesSubscriptionGrantAccess("incomplete")).toBe(false);
    expect(doesSubscriptionGrantAccess("past_due")).toBe(false);
    expect(doesSubscriptionGrantAccess("canceled")).toBe(false);
    expect(doesSubscriptionGrantAccess("unpaid")).toBe(false);
    expect(doesSubscriptionGrantAccess("incomplete_expired")).toBe(false);
    expect(doesSubscriptionGrantAccess(null)).toBe(false);
  });

  it("never grants access simply because a user is authenticated", () => {
    const res = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: false,
      subscription: null,
    });
    expect(res.hasAccess).toBe(false);
    expect(res.requiresCheckout).toBe(true);
    expect(res.reason).toBe("no_subscription");
  });

  it("requires billing recovery for past_due, unpaid, and canceled subscriptions", () => {
    for (const status of ["past_due", "unpaid", "canceled"] as const) {
      const res = evaluateOrganizationAccess({
        isAuthenticated: true,
        hasOrganization: true,
        onboardingCompleted: true,
        subscription: { status },
      });
      expect(res.hasAccess).toBe(false);
      expect(res.requiresBillingRecovery).toBe(true);
      expect(res.requiresCheckout).toBe(false);
    }
  });

  it("grants access and tracks onboarding for active subscriptions", () => {
    const res = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: false,
      subscription: { status: "active" },
    });
    expect(res.hasAccess).toBe(true);
    expect(res.requiresOnboarding).toBe(true);
    expect(res.reason).toBe("active_subscription");
  });

  it("enforces valid subscription state transitions", () => {
    expect(isValidSubscriptionTransition("pending", "active")).toBe(true);
    expect(isValidSubscriptionTransition("active", "past_due")).toBe(true);
    expect(isValidSubscriptionTransition("past_due", "active")).toBe(true);
    expect(isValidSubscriptionTransition("canceled", "past_due")).toBe(false);
  });

  it("maps Stripe subscription statuses accurately", () => {
    expect(mapStripeStatusToLocal("active")).toBe("active");
    expect(mapStripeStatusToLocal("past_due")).toBe("past_due");
    expect(mapStripeStatusToLocal("canceled")).toBe("canceled");
    expect(mapStripeStatusToLocal("incomplete_expired")).toBe("incomplete_expired");
    expect(mapStripeStatusToLocal("unknown_status")).toBe("pending");
  });

  it("enforces organization role permissions for billing and ownership", () => {
    expect(canManageBilling("owner")).toBe(true);
    expect(canManageBilling("admin")).toBe(true);
    expect(canManageBilling("member")).toBe(false);
    expect(canManageOrganization("owner")).toBe(true);
    expect(canManageOrganization("admin")).toBe(false);
  });
});
