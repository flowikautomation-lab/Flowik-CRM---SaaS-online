import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MOTION_DISTANCES, MOTION_DURATIONS } from "../src/lib/motion";

describe("Onboarding Motion Phase 3 — Steps 4–7 & Shimmer Skeletons", () => {
  it("keeps StepPipelineStages.tsx and StepLaunchStages.tsx strictly free of violet, Sparkles, confetti, and 3D scenes", () => {
    for (const rel of [
      "src/components/onboarding/steps/StepPipelineStages.tsx",
      "src/components/onboarding/steps/StepLaunchStages.tsx",
      "src/components/onboarding/motion/OnboardingSkeleton.tsx",
    ]) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src, `${rel} must not use #7C3AED`).not.toMatch(/#7C3AED/i);
      expect(src, `${rel} must not use #A78BFA`).not.toMatch(/#A78BFA/i);
      expect(src, `${rel} must not use violet- Tailwind classes`).not.toMatch(/\bviolet-/);
      expect(src, `${rel} must not use purple- Tailwind classes`).not.toMatch(/\bpurple-/);
      expect(src, `${rel} must not use Sparkles icon`).not.toMatch(/\bSparkles\b/);
      expect(src, `${rel} must not render StageSceneSlot`).not.toContain("<StageSceneSlot");
      expect(src, `${rel} must not add confetti`).not.toMatch(/confetti|firework/i);
    }
  });

  it("uses Reorder with scale 1.02 and surface-tone lift (#272835) in StepFunnel", () => {
    const src = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepPipelineStages.tsx"),
      "utf8"
    );
    expect(MOTION_DISTANCES.dragScale).toBe(1.02);
    expect(src).toContain("<Reorder.Group");
    expect(src).toContain("<Reorder.Item");
    expect(src).toContain("MOTION_DISTANCES.dragScale");
    expect(src).toContain('backgroundColor: "#272835"');
    expect(src).toContain("MOTION_SPRINGS.light");
  });

  it("implements fadeUp messages, 3-dot typing bounce paused on hidden/reduced, and popIn+CountUp score in StepSandbox", () => {
    const src = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepLaunchStages.tsx"),
      "utf8"
    );
    expect(src).toContain("MOTION_VARIANTS.fadeUp");
    expect(src).toContain("[0, 1, 2].map");
    expect(src).toContain("shouldPauseLoops");
    expect(src).toContain("MOTION_VARIANTS.popIn");
    expect(src).toContain("<CountUp");
  });

  it("completes StepLaunch sequence within 1.2s with Dashboard CTA and no confetti", () => {
    expect(MOTION_DURATIONS.completionSequenceMax).toBe(1.2);
    const src = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepLaunchStages.tsx"),
      "utf8"
    );
    expect(src).toContain('href="/dashboard"');
    expect(src).toContain("goToDashboardCta");
    expect(src).toContain("t(0.75, MOTION_DURATIONS.normal)"); // 0.75 + 0.35 = 1.10s <= 1.2s
  });

  it("defines 1.4s shimmer skeleton scoped under .crm-theme and Next.js loading.tsx boundary", () => {
    const css = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");
    expect(css).toContain(".crm-theme .crm-skeleton");
    expect(css).toContain("crm-skeleton-shimmer 1.4s linear infinite");

    const loadingSrc = fs.readFileSync(path.resolve("src/app/onboarding/loading.tsx"), "utf8");
    expect(loadingSrc).toContain("OnboardingPageSkeleton");
  });
});
