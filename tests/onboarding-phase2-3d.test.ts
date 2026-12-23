import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  computeSafeDpr,
  resolveQualityTier,
} from "../src/lib/onboarding/quality-tier";
import { onboardingPtBR } from "../src/i18n/onboarding/pt-BR";
import { onboardingEn } from "../src/i18n/onboarding/en";
import { onboardingEs } from "../src/i18n/onboarding/es";

describe("Onboarding Phase 2 — Quality Tiers, WebGL Fallback, 3D Isolation & Assets", () => {
  it("forces LOW quality tier whenever WebGL is unavailable or prefers-reduced-motion is active", () => {
    expect(
      resolveQualityTier({
        reduceMotion: true,
        webglSupported: true,
        manualPreference: "high",
        gpuTier: 3,
        isMobile: false,
        hardwareConcurrency: 16,
      })
    ).toBe("low");

    expect(
      resolveQualityTier({
        reduceMotion: false,
        webglSupported: false,
        manualPreference: "high",
        gpuTier: 3,
        isMobile: false,
        hardwareConcurrency: 16,
      })
    ).toBe("low");
  });

  it("resolves HIGH / MEDIUM / LOW tiers cleanly based on GPU, viewport, CPU cores, and overrides", () => {
    expect(
      resolveQualityTier({
        reduceMotion: false,
        webglSupported: true,
        manualPreference: "auto",
        gpuTier: 3,
        isMobile: false,
        hardwareConcurrency: 8,
      })
    ).toBe("high");

    expect(
      resolveQualityTier({
        reduceMotion: false,
        webglSupported: true,
        manualPreference: "auto",
        gpuTier: 3,
        isMobile: true,
        hardwareConcurrency: 8,
      })
    ).toBe("medium");

    expect(
      resolveQualityTier({
        reduceMotion: false,
        webglSupported: true,
        manualPreference: "auto",
        gpuTier: 0,
        isMobile: true,
        hardwareConcurrency: 2,
      })
    ).toBe("low");

    expect(
      resolveQualityTier({
        reduceMotion: false,
        webglSupported: true,
        manualPreference: "medium",
        gpuTier: 3,
        isMobile: false,
        hardwareConcurrency: 16,
      })
    ).toBe("medium");
  });

  it("caps mobile DPR strictly at <= 1.5 even on 3x screens", () => {
    expect(computeSafeDpr("high", true, 3)).toEqual([1, 1.5]);
    expect(computeSafeDpr("medium", true, 2)).toEqual([1, 1.5]);
    expect(computeSafeDpr("high", false, 2)).toEqual([1, 1.75]);
    expect(computeSafeDpr("low", false, 2)).toEqual([1, 1]);
  });

  it("keeps Three.js / R3F isolated behind lazy next/dynamic (ssr: false) boundaries", () => {
    const root = path.resolve(__dirname, "..");
    const shellSrc = fs.readFileSync(
      path.join(root, "src/components/onboarding/OnboardingShell.tsx"),
      "utf8"
    );
    const floSrc = fs.readFileSync(
      path.join(root, "src/components/onboarding/FloMascot.tsx"),
      "utf8"
    );
    const slotSrc = fs.readFileSync(
      path.join(root, "src/components/onboarding/StageSceneSlot.tsx"),
      "utf8"
    );

    expect(shellSrc).not.toMatch(/from\s+["'](?:three|@react-three)/);
    expect(floSrc).not.toMatch(/from\s+["'](?:three|@react-three)/);
    expect(slotSrc).not.toMatch(/from\s+["'](?:three|@react-three)/);

    expect(floSrc).toContain("dynamic(() => import(\"./three/FloMascot3D\"), { ssr: false })");
    expect(slotSrc).toContain("dynamic(() => import(\"./three/SceneOrb\"), { ssr: false })");
    expect(slotSrc).toContain("dynamic(() => import(\"./three/SceneCelebration\"), { ssr: false })");
  });

  it("documents all procedural 3D assets and licenses in ASSETS.md and keeps a11y i18n parity", () => {
    const assetsMd = fs.readFileSync(path.resolve(__dirname, "../ASSETS.md"), "utf8");
    expect(assetsMd).toContain("FloMascot3D");
    expect(assetsMd).toContain("SceneOrb");
    expect(assetsMd).toContain("SceneFunnel");
    expect(assetsMd).toContain("SceneCelebration");
    expect(assetsMd).toContain("MIT");

    expect(Object.keys(onboardingEn.sceneA11y).sort()).toEqual(
      Object.keys(onboardingPtBR.sceneA11y).sort()
    );
    expect(Object.keys(onboardingEs.sceneA11y).sort()).toEqual(
      Object.keys(onboardingPtBR.sceneA11y).sort()
    );
  });

  it("never imports detect-gpu or triggers external unpkg.com fetches (CSP-safe)", () => {
    const qtSrc = fs.readFileSync(
      path.resolve(__dirname, "../src/lib/onboarding/quality-tier.ts"),
      "utf8"
    );
    expect(qtSrc).not.toContain('import("detect-gpu")');
    expect(qtSrc).not.toContain("unpkg.com");
  });
});
