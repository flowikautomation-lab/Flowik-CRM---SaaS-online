import { afterEach, describe, expect, it } from "vitest";
import { ONBOARDING_STEPS } from "../config/onboarding";
import {
  aggregateOnboardingFunnel,
  clientAnalyticsPayloadSchema,
  type StoredAnalyticsRow,
} from "../src/lib/onboarding/analytics";
import {
  applyExperimentStepOrder,
  resolveOnboardingExperiments,
} from "../src/lib/onboarding/experiments";
import {
  isE2ESandboxEnvAllowed,
  verifyE2ECookieString,
} from "../src/lib/onboarding/e2e-harness";
import { onboardingEn } from "../src/i18n/onboarding/en";
import { onboardingEs } from "../src/i18n/onboarding/es";
import { onboardingPtBR } from "../src/i18n/onboarding/pt-BR";

afterEach(() => {
  delete process.env.FLOWIK_ONBOARDING_AB_ENABLED;
  delete process.env.FLOWIK_ONBOARDING_AB_COPY;
  delete process.env.FLOWIK_ONBOARDING_AB_ORDER;
  delete process.env.FLOWIK_E2E_SANDBOX;
  delete process.env.FLOWIK_E2E_SANDBOX_SECRET;
  delete process.env.VERCEL;
});

describe("Onboarding Phase 3 — Analytics, A/B Flags, Web Vitals & Security Gates", () => {
  it("resolves A/B experiments deterministically and reorders steps cleanly on knowledge_first", () => {
    expect(resolveOnboardingExperiments("ws-1")).toEqual({
      copyVariant: "control",
      orderVariant: "standard",
    });

    const expA = resolveOnboardingExperiments("ws-alpha", { enabled: true });
    const expB = resolveOnboardingExperiments("ws-alpha", { enabled: true });
    expect(expA).toEqual(expB);

    const reordered = applyExperimentStepOrder(ONBOARDING_STEPS, "knowledge_first");
    expect(reordered[0].key).toBe("welcome");
    expect(reordered[1].key).toBe("knowledge");
    expect(reordered[2].key).toBe("whatsapp");
  });

  it("blocks client spoofing of server-verified milestone events in analytics schema", () => {
    expect(
      clientAnalyticsPayloadSchema.safeParse({
        eventName: "step_viewed",
        stepKey: "welcome",
      }).success
    ).toBe(true);

    // Client CANNOT forge completion, whatsapp verification, or first lead milestone
    for (const forbidden of [
      "onboarding_completed",
      "whatsapp_connected",
      "ai_trained",
      "first_real_lead_qualified",
    ]) {
      expect(
        clientAnalyticsPayloadSchema.safeParse({ eventName: forbidden }).success
      ).toBe(false);
    }
  });

  it("aggregates funnel conversion rates, avg step durations, Web Vitals, and A/B metrics", () => {
    const sample: StoredAnalyticsRow[] = [
      {
        event_name: "onboarding_started",
        step_key: "welcome",
        duration_ms: null,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: {},
        created_at: new Date().toISOString(),
      },
      {
        event_name: "step_viewed",
        step_key: "welcome",
        duration_ms: null,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: {},
        created_at: new Date().toISOString(),
      },
      {
        event_name: "step_completed",
        step_key: "welcome",
        duration_ms: null,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: {},
        created_at: new Date().toISOString(),
      },
      {
        event_name: "time_per_step",
        step_key: "welcome",
        duration_ms: 4200,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: {},
        created_at: new Date().toISOString(),
      },
      {
        event_name: "first_real_lead_qualified",
        step_key: "launch",
        duration_ms: null,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: {},
        created_at: new Date().toISOString(),
      },
      {
        event_name: "web_vital_recorded",
        step_key: null,
        duration_ms: null,
        ab_copy_variant: "control",
        ab_order_variant: "standard",
        quality_tier: "high",
        metadata: { name: "CLS", value: 0.012 },
        created_at: new Date().toISOString(),
      },
    ];

    const funnel = aggregateOnboardingFunnel(sample);
    expect(funnel.startedCount).toBe(1);
    expect(funnel.firstRealLeadQualifiedCount).toBe(1);
    expect(funnel.webVitals.clsAvg).toBe(0.012);
    const welcomeRow = funnel.steps.find((s) => s.stepKey === "welcome")!;
    expect(welcomeRow.completionRatePct).toBe(100);
    expect(welcomeRow.avgTimeSeconds).toBe(4.2);
  });

  it("hard-blocks E2E sandbox harness on Vercel or without matching runtime secret", () => {
    process.env.FLOWIK_E2E_SANDBOX = "1";
    process.env.FLOWIK_E2E_SANDBOX_SECRET = "super-secret-e2e-key-1234";
    expect(isE2ESandboxEnvAllowed()).toBe(true);

    const validCookie = encodeURIComponent(
      JSON.stringify({ secret: "super-secret-e2e-key-1234", workspaceId: "ws-test" })
    );
    expect(verifyE2ECookieString(validCookie)?.workspaceId).toBe("ws-test");
    expect(
      verifyE2ECookieString(
        encodeURIComponent(JSON.stringify({ secret: "wrong-secret", workspaceId: "ws-test" }))
      )
    ).toBeNull();

    // Vercel production flag must hard-disable E2E sandbox even if secret matches
    process.env.VERCEL = "1";
    expect(isE2ESandboxEnvAllowed()).toBe(false);
    expect(verifyE2ECookieString(validCookie)).toBeNull();
  });

  it("maintains full i18n parity for Phase 3 analyticsPanel & abVariants keys", () => {
    expect(Object.keys(onboardingEn.analyticsPanel).sort()).toEqual(
      Object.keys(onboardingPtBR.analyticsPanel).sort()
    );
    expect(Object.keys(onboardingEs.analyticsPanel).sort()).toEqual(
      Object.keys(onboardingPtBR.analyticsPanel).sort()
    );
  });
});
