import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const REQUIRED_FLOWY_ASSETS = [
  "flowy-welcome.png",
  "flowy-tour.png",
  "flowy-assistant.png",
  "flowy-success.png",
  "flowy-help.png",
  "flowy-ai-glasses.png",
] as const;

describe("Flowy AI Mascot Integration", () => {
  it("stores optimized transparent PNG cutouts for all 5 core poses (< 400 KB, RGBA)", async () => {
    for (const file of REQUIRED_FLOWY_ASSETS) {
      const fullPath = path.join(ROOT, "public", "images", "flowy", file);
      expect(fs.existsSync(fullPath), `${file} must exist`).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size, `${file} must be non-empty`).toBeGreaterThan(5_000);
      expect(stat.size, `${file} must be < 400 KB`).toBeLessThan(400 * 1024);

      const meta = await sharp(fullPath).metadata();
      expect(meta.format).toBe("png");
      expect(meta.channels, `${file} must have alpha channel (RGBA)`).toBe(4);
      expect(meta.width ?? 0).toBeGreaterThanOrEqual(200);
      expect(meta.height ?? 0).toBeGreaterThanOrEqual(200);
    }
  });

  it("integrates Flowy welcome and success celebration into both onboarding screens", () => {
    const shell = read("src/components/onboarding/OnboardingShell.tsx");
    expect(shell).toContain("/images/flowy/flowy-welcome.png");
    expect(shell).toContain("/images/flowy/flowy-success.png");
    expect(shell).toContain("Flowy AI");
    expect(shell).toContain("completedCelebration");
    expect(shell).toContain("Parabéns! Conta configurada com sucesso.");
    expect(shell).toContain("Agora o Flowy vai te mostrar o CRM!");
    expect(shell).toContain("Ir para o CRM agora");

    const crmOnboarding = read(
      "CRM - FLOWIK Automation/frontend/src/pages/OnboardingPage.tsx"
    );
    expect(crmOnboarding).toContain("/images/flowy/flowy-welcome.png");
    expect(crmOnboarding).toContain("/images/flowy/flowy-success.png");
    expect(crmOnboarding).toContain("Flowy AI");
    expect(crmOnboarding).toContain("Parabéns! Conta configurada com sucesso.");
    expect(crmOnboarding).not.toMatch(/\bSparkles\b/);
    expect(crmOnboarding).not.toMatch(/#8B5CF6|#7C3AED|#A78BFA/i);
  });

  it("refactors CrmGuidedTour with loose Flowy poses, Lucide icons, in-page focus targets, and no redundant header or emojis", () => {
    const tour = read(
      "CRM - FLOWIK Automation/frontend/src/components/onboarding/CrmGuidedTour.tsx"
    );
    expect(tour).not.toContain("Flowy AI diz:");
    expect(tour).not.toContain("👉");
    expect(tour).toContain("data-tour-focus");
    expect(tour).toContain("Lightbulb");
    expect(tour).toContain("Sparkles");
    expect(tour).toContain("Brain");
    expect(tour).toContain("Pular Tour");
    expect(tour).toContain("Anterior");
    expect(tour).toContain("Concluir Tour");
    expect(tour).toContain("flowik-crm-tour-mask");

    for (const pose of [
      "/images/flowy/flowy-welcome.png",
      "/images/flowy/flowy-integrations.png",
      "/images/flowy/flowy-tour.png",
      "/images/flowy/flowy-offers.png",
      "/images/flowy/flowy-assistant.png",
      "/images/flowy/flowy-ai-glasses.png",
      "/images/flowy/flowy-leads.png",
      "/images/flowy/flowy-help.png",
      "/images/flowy/flowy-success.png",
    ]) {
      expect(tour, `CrmGuidedTour must include ${pose}`).toContain(pose);
    }

    for (const target of [
      "dashboard",
      "integracoes",
      "ofertas",
      "inbox",
      "pipeline",
      "agentes",
      "followup",
      "automacoes-sociais",
      "relatorios",
      "equipe",
      "emails",
    ]) {
      expect(tour, `CrmGuidedTour must target ${target}`).toContain(`target: '${target}'`);
    }
    expect(tour).toContain("integracoes-whatsapp-card");
  });

  it("refactors Assistente Flowik and thinking indicator with Flowy AI assets", () => {
    const page = read(
      "CRM - FLOWIK Automation/frontend/src/pages/OSIntelligencePage.tsx"
    );
    expect(page).toContain("Powered by Flowy AI");
    expect(page).toContain("/images/flowy/flowy-assistant.png");
    expect(page).toContain("Assistente Flowik");
    expect(page).toContain("Posso editar seus agentes, criar fluxos de automação");
    expect(page).toContain("w-10 h-10");

    const motion = read(
      "CRM - FLOWIK Automation/frontend/src/components/assistant/AssistantMotion.tsx"
    );
    expect(motion).toContain("/images/flowy/flowy-help.png");
    expect(motion).toContain("w-10 h-10");
  });
});
