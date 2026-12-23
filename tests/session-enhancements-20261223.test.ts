import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { resolveSmartRoute } from "@/lib/routing/smart-router";

const ROOT = process.cwd();

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Smart dynamic multi-tenant routing brain", () => {
  const members = [
    {
      user_id: "u-paulo",
      nome: "Paulo Silva",
      cargo: "Especialista",
      especialidade: "Rinoplastia",
      palavras_chave: ["nariz", "septoplastia"],
      aceita_relotacao: true,
      ativo: true,
    },
    {
      user_id: "u-ana",
      nome: "Ana Costa",
      cargo: "Closer",
      especialidade: "Implantes",
      palavras_chave: ["implante dentario"],
      aceita_relotacao: false,
      ativo: true,
    },
  ];

  const agents = [
    {
      id: "a-sdr",
      nome: "Consultor SDR",
      tipo: "atendimento",
      especialidade: "Vendas",
      palavras_chave_roteamento: ["orcamento", "plano"],
      aceita_relotacao: true,
      ativo: true,
    },
    {
      id: "a-sup",
      nome: "Suporte Técnico",
      tipo: "suporte",
      especialidade: "Suporte",
      palavras_chave_roteamento: ["erro", "chamado"],
      aceita_relotacao: true,
      ativo: true,
    },
  ];

  it("routes directly to a team member when requested by name", () => {
    const res = resolveSmartRoute({
      message: "Olá, gostaria de falar com o Paulo por favor",
      members,
      agents,
    });
    expect(res.targetType).toBe("member");
    expect(res.targetId).toBe("u-paulo");
    expect(res.confidence).toBeGreaterThanOrEqual(0.8);
  });

  it("routes directly to a team member when requested by specialty", () => {
    const res = resolveSmartRoute({
      message: "Quero agendar uma avaliação de rinoplastia",
      members,
      agents,
    });
    expect(res.targetType).toBe("member");
    expect(res.targetId).toBe("u-paulo");
  });

  it("respects aceita_relotacao = false on team members", () => {
    const res = resolveSmartRoute({
      message: "Quero falar com a Ana sobre implantes",
      members,
      agents,
    });
    expect(res.targetId).not.toBe("u-ana");
  });

  it("routes between specialized AI agents (SDR -> Suporte)", () => {
    const res = resolveSmartRoute({
      message: "Estou com um erro no sistema e preciso abrir um chamado de suporte",
      members,
      agents,
      currentAgentId: "a-sdr",
    });
    expect(res.targetType).toBe("agent");
    expect(res.targetId).toBe("a-sup");
  });
});

describe("Trial 403 fix, Light mode default, chunk recovery & new pages", () => {
  it("migration allows trialing workspaces in tenant_has_active_subscription", () => {
    const sql = readRel(
      "supabase/migrations/202612230001_trial_rls_fix_reminders_followup_routing.sql"
    );
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.tenant_has_active_subscription");
    expect(sql).toContain("IN ('pago', 'trial')");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.reminders");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.follow_up_rules");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.follow_up_queue");
    expect(sql).toContain("auto_create_appointment_reminder");
    expect(sql).toContain("'lembretes'");
    expect(sql).toContain("'followup'");
  });

  it("CRM and Onboarding default to light mode", () => {
    const themeCtx = readRel("CRM - FLOWIK Automation/frontend/src/contexts/ThemeContext.tsx");
    expect(themeCtx).toContain("=== 'dark' ? 'dark' : 'light'");

    const indexHtml = readRel("CRM - FLOWIK Automation/frontend/index.html");
    expect(indexHtml).toContain("=== 'dark' ? 'dark' : 'light'");

    const shell = readRel("src/components/onboarding/OnboardingShell.tsx");
    expect(shell).toContain('useState<"light" | "dark">("light")');
    expect(shell).toContain("data-onboarding-theme={onboardingTheme}");
  });

  it("registers stale chunk auto-reload and Lembretes/FollowUp routes", () => {
    const app = readRel("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(app).toContain("vite:preloadError");
    expect(app).toContain('path="/lembretes"');
    expect(app).toContain('path="/followup"');
  });

  it("Configuracoes Billing uses landing page Portuguese pricing bullets and capitalized plan names", () => {
    const cfg = readRel("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    expect(cfg).toContain("IA responde cada novo lead no WhatsApp dia e noite");
    expect(cfg).toContain("Fluxos de qualificação automatizados: a IA pergunta, pontua e roteia");
    expect(cfg).toContain("Capacidade para 6.000 leads, 50 assentos e 15.000 créditos de IA/mês");
    expect(cfg).toContain("replace(/^./, (c) => c.toUpperCase())");
  });
});
