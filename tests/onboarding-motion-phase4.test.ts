import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";

const RUNTIME_MOTION_FILES = [
  "src/lib/motion.ts",
  "src/components/onboarding/motion/OnboardingMotionProvider.tsx",
  "src/components/onboarding/motion/useMotionPreferences.ts",
  "src/components/onboarding/motion/useStepDirection.ts",
  "src/components/onboarding/motion/AnimatedCheck.tsx",
  "src/components/onboarding/motion/AnimatedStepper.tsx",
  "src/components/onboarding/motion/CountUp.tsx",
  "src/components/onboarding/motion/ListReveal.tsx",
  "src/components/onboarding/motion/OnboardingCompanionPanel.tsx",
  "src/components/onboarding/motion/OnboardingSkeleton.tsx",
  "src/components/onboarding/motion/ProgressTrack.tsx",
  "src/components/onboarding/motion/StatusSwap.tsx",
  "src/components/onboarding/motion/StepFieldControls.tsx",
  "src/components/onboarding/motion/StepTransition.tsx",
  "src/components/onboarding/motion/index.ts",
];

describe("Onboarding Motion Phase 4 — Accessibility, Performance Budget & MOTION.md", () => {
  it("keeps total onboarding animation source bundle well under 30 KB gzipped", () => {
    let totalGzipBytes = 0;
    for (const rel of RUNTIME_MOTION_FILES) {
      const content = fs.readFileSync(path.resolve(rel), "utf8");
      totalGzipBytes += zlib.gzipSync(Buffer.from(content, "utf8")).byteLength;
    }
    expect(totalGzipBytes).toBeLessThan(30 * 1024);
  });

  it("uses LazyMotion (domAnimation/domMax) and lightweight m.* components without static motion.* imports", () => {
    const providerSrc = fs.readFileSync(
      path.resolve("src/components/onboarding/motion/OnboardingMotionProvider.tsx"),
      "utf8"
    );
    expect(providerSrc).toContain("<LazyMotion");
    expect(providerSrc).toContain("domAnimation");
    expect(providerSrc).toContain("domMax");
    expect(providerSrc).toContain("shouldReduceMotion ? domAnimation : domMax");

    for (const rel of [
      ...RUNTIME_MOTION_FILES,
      "src/components/onboarding/OnboardingShell.tsx",
      "src/components/onboarding/StepStage.tsx",
      "src/components/onboarding/Timeline.tsx",
      "src/components/onboarding/XPBar.tsx",
      "src/components/onboarding/BadgeToast.tsx",
      "src/components/onboarding/steps/StepEarlyStages.tsx",
      "src/components/onboarding/steps/StepPipelineStages.tsx",
      "src/components/onboarding/steps/StepLaunchStages.tsx",
    ]) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src, `${rel} should use m.* instead of motion.*`).not.toMatch(/<motion\./);
    }
  });

  it("prevents focus traps during AnimatePresence mode=wait using useIsPresent + inert and announces steps politely", () => {
    const src = fs.readFileSync(
      path.resolve("src/components/onboarding/motion/StepTransition.tsx"),
      "utf8"
    );
    expect(src).toContain("useIsPresent");
    expect(src).toContain("inert={!isPresent ? true : undefined}");
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('data-testid="onboarding-live-region"');
    expect(src).toContain("requestAnimationFrame");
    expect(src).toContain("heading.focus({ preventScroll: true })");
  });

  it("documents every animation, trigger, duration, easing, property, and reduced-motion fallback in MOTION.md", () => {
    const md = fs.readFileSync(path.resolve("MOTION.md"), "utf8");
    for (const col of [
      "Elemento",
      "Gatilho",
      "Duração",
      "Easing / Spring",
      "Propriedade animada",
      "Fallback (`prefers-reduced-motion`)",
    ]) {
      expect(md).toContain(col);
    }
    for (const item of [
      "StepTransition",
      "AnimatedStepper",
      "AnimatedCheck",
      "ProgressTrack",
      "CountUp",
      "StatusSwap",
      "AnimatedField",
      "errorShake",
      "Reorder.Item",
      "OnboardingSkeleton",
      "/dev/onboarding-motion",
      "30 KB gzip",
    ]) {
      expect(md).toContain(item);
    }
  });
});
