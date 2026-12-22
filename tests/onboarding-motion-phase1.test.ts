import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  MOTION_TOKENS,
  MOTION_VARIANTS,
  clampStaggerIndex,
  getStaggerDelay,
} from "../src/lib/motion";
import * as rootMotion from "../lib/motion";
import { computeStepDirection } from "../src/components/onboarding/motion/useStepDirection";

describe("Onboarding Motion Phase 1 — Tokens, Primitives, Sovereign Fintech Palette & Dev Gate", () => {
  it("exports exact motion durations, easings, springs, and distances from src/lib/motion.ts and /lib/motion.ts", () => {
    expect(MOTION_DURATIONS.instant).toBe(0.12);
    expect(MOTION_DURATIONS.fast).toBe(0.2);
    expect(MOTION_DURATIONS.normal).toBe(0.35);
    expect(MOTION_DURATIONS.slow).toBe(0.6);
    expect(MOTION_DURATIONS.reduced).toBe(0.15);
    expect(MOTION_DURATIONS.errorShake).toBe(0.25);
    expect(MOTION_DURATIONS.completionSequenceMax).toBe(1.2);
    expect(MOTION_DURATIONS.pulseLoop).toBe(2.4);
    expect(MOTION_DURATIONS.scanLoop).toBe(2.0);
    expect(MOTION_DURATIONS.shimmerLoop).toBe(1.4);

    expect(MOTION_EASINGS.standard).toEqual([0.22, 1, 0.36, 1]);
    expect(MOTION_EASINGS.enter).toEqual([0, 0, 0.2, 1]);
    expect(MOTION_EASINGS.exit).toEqual([0.4, 0, 1, 1]);

    expect(MOTION_SPRINGS.light).toMatchObject({ type: "spring", stiffness: 380, damping: 32 });
    expect(MOTION_SPRINGS.smooth).toMatchObject({ type: "spring", stiffness: 220, damping: 28 });

    expect(MOTION_DISTANCES.staggerDelay).toBe(0.05);
    expect(MOTION_DISTANCES.maxStaggerItems).toBe(8);
    expect(MOTION_DISTANCES.scaleFrom).toBe(0.98);
    expect(MOTION_DISTANCES.shakePx).toBe(4);
    expect(MOTION_DISTANCES.hoverLiftY).toBe(-1);

    // Root re-export parity
    expect(rootMotion.MOTION_TOKENS).toEqual(MOTION_TOKENS);
  });

  it("caps stagger delay at 8 items and disables delay under reduced motion", () => {
    expect(clampStaggerIndex(-2)).toBe(0);
    expect(clampStaggerIndex(3)).toBe(3);
    expect(clampStaggerIndex(7)).toBe(7);
    expect(clampStaggerIndex(20)).toBe(7);

    expect(getStaggerDelay(0, false)).toBe(0);
    expect(getStaggerDelay(3, false)).toBeCloseTo(0.15);
    expect(getStaggerDelay(12, false)).toBeCloseTo(0.35);
    expect(getStaggerDelay(5, true)).toBe(0);
  });

  it("provides directional stepSlide variants with 0.15s opacity fallback and zero rotations", () => {
    const fwdInitial = (MOTION_VARIANTS.stepSlide.initial as (c: { direction: 1 | -1; reduced?: boolean }) => Record<string, unknown>)({
      direction: 1,
      reduced: false,
    });
    const fwdExit = (MOTION_VARIANTS.stepSlide.exit as (c: { direction: 1 | -1; reduced?: boolean }) => Record<string, unknown>)({
      direction: 1,
      reduced: false,
    });
    const backInitial = (MOTION_VARIANTS.stepSlide.initial as (c: { direction: 1 | -1; reduced?: boolean }) => Record<string, unknown>)({
      direction: -1,
      reduced: false,
    });
    const reducedInitial = (MOTION_VARIANTS.stepSlide.initial as (c: { direction: 1 | -1; reduced?: boolean }) => Record<string, unknown>)({
      direction: 1,
      reduced: true,
    });
    const reducedAnimate = (MOTION_VARIANTS.stepSlide.animate as (c: { direction: 1 | -1; reduced?: boolean }) => Record<string, unknown>)({
      direction: 1,
      reduced: true,
    });

    expect(fwdInitial.x).toBeGreaterThan(0);
    expect(fwdExit.x).toBeLessThan(0);
    expect(backInitial.x).toBeLessThan(0);
    expect(reducedInitial).toEqual({ opacity: 0 });
    expect(reducedAnimate).toEqual({ opacity: 1, transition: { duration: 0.15 } });

    const serialized = JSON.stringify(MOTION_VARIANTS);
    expect(serialized).not.toMatch(/"rotate"/);
  });

  it("computes step navigation direction accurately", () => {
    const keys = ["welcome", "whatsapp", "knowledge", "launch"] as const;
    expect(computeStepDirection(keys, "welcome", "whatsapp")).toBe(1);
    expect(computeStepDirection(keys, "whatsapp", "launch")).toBe(1);
    expect(computeStepDirection(keys, "launch", "knowledge")).toBe(-1);
    expect(computeStepDirection(keys, "knowledge", "welcome")).toBe(-1);
  });

  it("keeps all Phase 1 motion files strictly free of purple/violet accents, Sparkles, and shaders", () => {
    const motionFiles = [
      "src/lib/motion.ts",
      "src/components/onboarding/motion/OnboardingMotionProvider.tsx",
      "src/components/onboarding/motion/AnimatedStepper.tsx",
      "src/components/onboarding/motion/StepTransition.tsx",
      "src/components/onboarding/motion/AnimatedCheck.tsx",
      "src/components/onboarding/motion/ProgressTrack.tsx",
      "src/components/onboarding/motion/CountUp.tsx",
      "src/components/onboarding/motion/StatusSwap.tsx",
      "src/components/onboarding/motion/ListReveal.tsx",
      "src/components/onboarding/motion/OnboardingCompanionPanel.tsx",
      "src/components/onboarding/motion/MotionReviewShowcase.tsx",
      "src/components/onboarding/motion/MotionReviewDenied.tsx",
      "src/components/onboarding/Timeline.tsx",
      "src/components/onboarding/StepStage.tsx",
      "src/components/onboarding/XPBar.tsx",
      "src/components/onboarding/BadgeToast.tsx",
      "src/components/onboarding/OnboardingShell.tsx",
    ];

    for (const rel of motionFiles) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src, `${rel} must not use #8B5CF6`).not.toMatch(/#8B5CF6/i);
      expect(src, `${rel} must not use #7C3AED`).not.toMatch(/#7C3AED/i);
      expect(src, `${rel} must not use #A78BFA`).not.toMatch(/#A78BFA/i);
      expect(src, `${rel} must not use violet- Tailwind classes`).not.toMatch(/\bviolet-/);
      expect(src, `${rel} must not use purple- Tailwind classes`).not.toMatch(/\bpurple-/);
      expect(src, `${rel} must not use Sparkles icon`).not.toMatch(/\bSparkles\b/);
    }

    const shellSrc = fs.readFileSync(
      path.resolve("src/components/onboarding/OnboardingShell.tsx"),
      "utf8"
    );
    expect(shellSrc).not.toContain("<BackgroundShader");
    expect(shellSrc).not.toContain("<FloMascot");
    expect(shellSrc).toContain("<OnboardingMotionProvider");
    expect(shellSrc).toContain("<StepTransition");
    expect(shellSrc).toContain("renderStepMedallionIcon");
    expect(shellSrc).toContain("AnimatePresence");
  });

  it("exports all required Phase 1 motion components and hooks from barrel index.ts", () => {
    const barrelSrc = fs.readFileSync(
      path.resolve("src/components/onboarding/motion/index.ts"),
      "utf8"
    );
    for (const symbol of [
      "OnboardingMotionProvider",
      "AnimatedStepper",
      "StepTransition",
      "AnimatedCheck",
      "ProgressTrack",
      "CountUp",
      "StatusSwap",
      "ListReveal",
      "useStepDirection",
      "useMotionPreferences",
    ]) {
      expect(barrelSrc).toContain(symbol);
    }
  });

  it("hard-gates /dev/onboarding-motion to development mode and admin roles only", () => {
    const pageSrc = fs.readFileSync(
      path.resolve("src/app/dev/onboarding-motion/page.tsx"),
      "utf8"
    );
    expect(pageSrc).toContain('process.env.NODE_ENV !== "development"');
    expect(pageSrc).toContain("notFound()");
    expect(pageSrc).toContain("is_super_admin");
    expect(pageSrc).toContain('"owner"');
    expect(pageSrc).toContain('"admin"');
    expect(pageSrc).toContain("MotionReviewDenied");
  });
});
