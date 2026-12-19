import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOTION_DURATIONS, MOTION_VARIANTS } from "../src/lib/motion";

describe("Onboarding Motion Phase 2 — Steps 0–3 Micro-interactions & Token Fidelity", () => {
  it("keeps StepEarlyStages.tsx strictly free of purple/violet, Sparkles, neon QR glow, and 3D orb rendering", () => {
    const src = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepEarlyStages.tsx"),
      "utf8"
    );

    expect(src).not.toMatch(/#8B5CF6/i);
    expect(src).not.toMatch(/#7C3AED/i);
    expect(src).not.toMatch(/#A78BFA/i);
    expect(src).not.toMatch(/\bviolet-/);
    expect(src).not.toMatch(/\bpurple-/);
    expect(src).not.toMatch(/\bSparkles\b/);
    expect(src).not.toContain("shadow-[0_0_12px");
    expect(src).not.toContain("<StageSceneSlot");

    // Verifies required Phase 2 primitives
    expect(src).toContain("MOTION_DURATIONS.scanLoop");
    expect(src).toContain("<StatusSwap");
    expect(src).toContain("<AnimatedCheck");
    expect(src).toContain("<AnimatedField");
    expect(src).toContain("<ProgressTrack");
    expect(src).toContain("<StepBlockStagger");
    expect(src).toContain("MOTION_VARIANTS.errorShake");
  });

  it("keeps StepQualification block in StepPipelineStages.tsx strictly free of violet and 3D LeadOrbit", () => {
    const full = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepPipelineStages.tsx"),
      "utf8"
    );
    const qualEnd = full.indexOf("export interface FunnelStageItem");
    expect(qualEnd).toBeGreaterThan(0);
    const qualBlock = full.slice(0, qualEnd);

    expect(qualBlock).not.toMatch(/#8B5CF6/i);
    expect(qualBlock).not.toMatch(/\bviolet-/);
    expect(qualBlock).not.toMatch(/\bpurple-/);
    expect(qualBlock).not.toMatch(/\bSparkles\b/);
    expect(qualBlock).not.toContain("<StageSceneSlot");
    expect(qualBlock).toContain("<AnimatedField");
    expect(qualBlock).toContain("<AnimatedCheck");
    expect(qualBlock).toContain("<ProgressTrack");
    expect(qualBlock).toContain("<CountUp");
    expect(qualBlock).toContain("<StepBlockStagger");
  });

  it("uses 2.0s scan loop and 4px 0.25s errorShake tokens", () => {
    expect(MOTION_DURATIONS.scanLoop).toBe(2.0);
    expect(MOTION_DURATIONS.errorShake).toBe(0.25);

    const shake = MOTION_VARIANTS.errorShake.shake as {
      x: number[];
      transition: { duration: number };
    };
    expect(shake.x).toEqual([0, -4, 4, -3, 3, 0]);
    expect(shake.transition.duration).toBe(0.25);
  });

  it("includes Phase 2 StepFieldControls exports and keeps legacy 3D files intact on disk", () => {
    const barrel = fs.readFileSync(
      path.resolve("src/components/onboarding/motion/index.ts"),
      "utf8"
    );
    expect(barrel).toContain("StepBlockStagger");
    expect(barrel).toContain("StepBlockItem");
    expect(barrel).toContain("AnimatedField");

    expect(fs.existsSync(path.resolve("src/components/onboarding/StageSceneSlot.tsx"))).toBe(true);
    expect(fs.existsSync(path.resolve("src/components/onboarding/FloMascot.tsx"))).toBe(true);
  });
});
