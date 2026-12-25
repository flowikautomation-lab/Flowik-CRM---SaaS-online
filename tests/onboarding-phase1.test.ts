import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  CORE_ONBOARDING_STEPS,
  ONBOARDING_REWARD_CONFIG,
  ONBOARDING_STEPS,
  computeLevelFromXp,
  getVisibleStepsForPlan,
} from "../config/onboarding";
import { evaluateWorkspaceAccess } from "../config/access";
import { onboardingEn } from "../src/i18n/onboarding/en";
import { onboardingEs } from "../src/i18n/onboarding/es";
import { onboardingPtBR } from "../src/i18n/onboarding/pt-BR";

function collectLeafKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return [prefix];
  }
  return Object.entries(obj).flatMap(([key, val]) =>
    collectLeafKeys(val, prefix ? `${prefix}.${key}` : key)
  );
}

describe("Onboarding Phase 1 (Config, i18n, Gamification & Server Security)", () => {
  it("has 100% i18n key parity across pt-BR, en, and es onboarding copy", () => {
    const ptKeys = collectLeafKeys(onboardingPtBR).sort();
    const enKeys = collectLeafKeys(onboardingEn).sort();
    const esKeys = collectLeafKeys(onboardingEs).sort();

    expect(enKeys).toEqual(ptKeys);
    expect(esKeys).toEqual(ptKeys);
  });

  it("computes levels cleanly and keeps cost-bearing rewards OFF (0) by default", () => {
    expect(CORE_ONBOARDING_STEPS.length).toBe(8);
    expect(ONBOARDING_STEPS.length).toBe(10);

    expect(computeLevelFromXp(0).key).toBe("explorer");
    expect(computeLevelFromXp(200).key).toBe("connector");
    expect(computeLevelFromXp(500).key).toBe("strategist");
    expect(computeLevelFromXp(800).key).toBe("closer");

    // Default reward safety against cost abuse
    expect(ONBOARDING_REWARD_CONFIG.extraAiCreditsEnabled).toBe(false);
    expect(ONBOARDING_REWARD_CONFIG.extraAiCreditsAmount).toBe(0);
    expect(ONBOARDING_REWARD_CONFIG.maxExtraAiCreditsPerWorkspace).toBe(50);
    expect(ONBOARDING_REWARD_CONFIG.sandboxMaxMessagesPerWorkspace).toBe(12);
    expect(ONBOARDING_REWARD_CONFIG.sandboxMaxCreditsPerWorkspace).toBe(10);
  });

  it("returns the streamlined 5-step active onboarding flow for all plans (no funnel/sandbox/launch/bonus)", () => {
    const startSteps = getVisibleStepsForPlan("start");
    const proSteps = getVisibleStepsForPlan("professional");
    const bizSteps = getVisibleStepsForPlan("business");

    const expectedKeys = ["welcome", "whatsapp", "knowledge", "qualification", "team"];
    expect(startSteps.map((s) => s.key)).toEqual(expectedKeys);
    expect(proSteps.map((s) => s.key)).toEqual(expectedKeys);
    expect(bizSteps.map((s) => s.key)).toEqual(expectedKeys);
    expect(startSteps.some((s) => s.key === "funnel" || s.key === "sandbox" || s.key === "launch")).toBe(false);
  });

  it("enforces owner/admin-only onboarding mutation permissions via config/access.ts", () => {
    const startOwner = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "start",
      role: "owner",
      subscriptionStatus: "trialing",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
      resource: "api:onboarding:manage",
    });
    expect(startOwner.allowed).toBe(true);

    const proAdmin = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "professional",
      role: "admin",
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
      resource: "api:onboarding:manage",
    });
    expect(proAdmin.allowed).toBe(true);

    for (const role of ["manager", "agent", "viewer", "member"] as const) {
      const denied = evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "business",
        role,
        subscriptionStatus: "active",
        mfaVerifiedAal2: true,
        recentReauthVerified: true,
        resource: "api:onboarding:manage",
      });
      expect(denied.allowed).toBe(false);
      expect(denied.httpStatus).toBe(403);
    }
  });

  it("protects onboarding_workspace_state, onboarding_progress, and achievements from direct client writes", () => {
    const migrationSql = fs.readFileSync(
      path.resolve(__dirname, "../supabase/migrations/202612150007_onboarding_rls_triggers.sql"),
      "utf8"
    );

    expect(migrationSql).toContain("enable row level security");
    expect(migrationSql).toContain(
      "revoke insert, update, delete on table public.onboarding_workspace_state from public, anon, authenticated"
    );
    expect(migrationSql).toContain(
      "revoke insert, update, delete on table public.onboarding_progress from public, anon, authenticated"
    );
    expect(migrationSql).toContain(
      "revoke insert, update, delete on table public.achievements from public, anon, authenticated"
    );
  });
});
