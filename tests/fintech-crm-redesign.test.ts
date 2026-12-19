import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

describe("Fintech Dashboard UI Dark Theme Redesign", () => {
  it("documents all required semantic tokens and Inter Tight scale in TOKENS.md and COMPONENTS.md", () => {
    const tokensMd = fs.readFileSync(path.resolve("TOKENS.md"), "utf8");
    const componentsMd = fs.readFileSync(path.resolve("COMPONENTS.md"), "utf8");

    expect(tokensMd).toContain("Inter Tight");
    for (const h of ["Heading 1", "Heading 2", "Heading 3", "Heading 4", "Heading 5", "Heading 6"]) {
      expect(tokensMd).toContain(h);
    }
    for (const b of ["Body Large", "Body Medium", "Body Small", "Body XSmall"]) {
      expect(tokensMd).toContain(b);
    }
    for (const token of [
      "--crm-bg",
      "--crm-surface",
      "--crm-surface-2",
      "--crm-border",
      "--crm-border-strong",
      "--crm-text",
      "--crm-text-muted",
      "--crm-text-subtle",
      "--crm-accent",
      "--crm-accent-hover",
      "--crm-success",
      "--crm-warning",
      "--crm-danger",
    ]) {
      expect(tokensMd).toContain(token);
    }

    expect(componentsMd).toContain("FintechButton");
    expect(componentsMd).toContain("ToggleSwitch");
    expect(componentsMd).toContain("SelectAccountCard");
    expect(componentsMd).toContain("OnboardingPillStepper");
  });

  it("meets WCAG AA contrast (>= 4.5:1) for dark theme text and primary controls", () => {
    expect(contrastRatio("#F8F9FB", "#0D0D12")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#F8F9FB", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#A4ABB8", "#0D0D12")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#A4ABB8", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#808897", "#0D0D12")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#808897", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", "#2563EB")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#40C4AA", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFBD4C", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#ED8296", "#14161F")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", "#DF1C41")).toBeGreaterThanOrEqual(4.5);
  });

  it("removes purple/violet/neon accents and Sparkles icons from redesigned CRM shells", () => {
    const files = [
      "CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx",
      "CRM - FLOWIK Automation/frontend/src/components/BrandLogo.tsx",
      "CRM - FLOWIK Automation/frontend/src/pages/DashboardPage.tsx",
      "CRM - FLOWIK Automation/frontend/src/pages/OnboardingPage.tsx",
      "src/components/crm/AppShell.tsx",
      "src/components/auth/AuthCard.tsx",
      "src/app/settings/page.tsx",
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.resolve(rel), "utf8");
      expect(src, `${rel} should not use #8B5CF6`).not.toMatch(/#8B5CF6/i);
      expect(src, `${rel} should not use #7C3AED`).not.toMatch(/#7C3AED/i);
      expect(src, `${rel} should not use #A78BFA`).not.toMatch(/#A78BFA/i);
      expect(src, `${rel} should not use Sparkles icon`).not.toMatch(/\bSparkles\b/);
    }
  });

  it("scopes CRM design tokens under .crm-theme in globals.css without removing landing tokens", () => {
    const css = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");
    expect(css).toContain(".crm-theme");
    expect(css).toContain("--font-inter-tight");
    expect(css).toContain("--flowik-bg");
    expect(css).toContain(".chemicly-spotlight");
  });

  it("includes CC BY 4.0 attribution for Fintech Dashboard UI Kit in ASSETS.md while keeping 3D entries", () => {
    const assets = fs.readFileSync(path.resolve("ASSETS.md"), "utf8");
    expect(assets).toContain("Fintech Dashboard UI Kit");
    expect(assets).toContain("CC BY 4.0");
    expect(assets).toContain("Inter Tight");
    expect(assets).toContain("FloMascot3D");
  });
});
