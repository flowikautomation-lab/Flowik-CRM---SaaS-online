import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (rel: string) => fs.readFileSync(path.resolve(rel), "utf8");

describe("Automations & Stripe Sync Audit Fixes", () => {
  it("stripe-n8n-sync accepts x-flowik-bridge-secret and unlocks onboarding on active payment", () => {
    const indexSrc = read("supabase/functions/stripe-n8n-sync/index.ts");
    const handlersSrc = read("supabase/functions/stripe-n8n-sync/handlers.ts");
    expect(indexSrc).toContain('req.headers.get("x-flowik-bridge-secret")');
    expect(handlersSrc).toContain("trial_ends_at: null");
    expect(handlersSrc).toContain("onboarding_completed: true");
    expect(handlersSrc).toContain("onboarding_concluido_em");
  });

  it("n8n-crm-bridge supports dispatch_followups in both CRM and root copies", () => {
    const crmIndex = read("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/index.ts");
    const rootIndex = read("supabase/functions/n8n-crm-bridge/index.ts");
    const crmDispatch = read(
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/followup-dispatch.ts"
    );
    expect(crmIndex).toContain('action === "dispatch_followups"');
    expect(rootIndex).toContain('action === "dispatch_followups"');
    expect(crmDispatch).toContain("handleDispatchFollowups");
    expect(crmDispatch).toContain("disconnectExpiredTrialSessions");
  });

  it("supports direct Stripe checkout flow (skipping 3-day trial) end-to-end", () => {
    const postAuth = read("src/lib/auth/post-auth.ts");
    const postLogin = read("src/app/api/auth/post-login/route.ts");
    const callback = read("src/app/auth/callback/route.ts");
    const authCard = read("src/components/auth/AuthCard.tsx");
    const cfgPage = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");

    expect(postAuth).toContain("autocheckout=1");
    expect(postLogin).toContain('mode: z.enum(["trial", "direct"])');
    expect(callback).toContain('searchParams.get("mode")');
    expect(authCard).toContain("flowik_checkout_mode");
    expect(cfgPage).toContain("autocheckout");
    expect(cfgPage).toContain("autoCheckoutTriggeredRef");
  });
});

describe("Landing, Pricing, AI CRM & Features Overhaul", () => {
  it("removes legacy English mock data (Elena Vance, Northstar Logistics, AI Voice) from marketing views and dicts", () => {
    const targets = [
      "src/components/landing/HeroSection.tsx",
      "src/components/landing/ChemiclyBentoSection.tsx",
      "src/components/landing/FeaturesPageView.tsx",
      "src/components/landing/TestimonialsSection.tsx",
      "src/i18n/dictionaries/pt-BR.ts",
      "src/i18n/dictionaries/en.ts",
      "src/i18n/dictionaries/es.ts",
    ];
    for (const rel of targets) {
      const content = read(rel);
      expect(content, `${rel} should not contain Elena Vance`).not.toContain("Elena Vance");
      expect(content, `${rel} should not contain Northstar Logistics`).not.toContain(
        "Northstar Logistics"
      );
      expect(content, `${rel} should not contain AI Voice`).not.toContain("AI Voice");
    }
    const testimonials = read("src/components/landing/TestimonialsSection.tsx");
    for (const banned of ["Northstar", "Voz IA", "Vapi", "OS Intelligence"]) {
      expect(testimonials, `TestimonialsSection.tsx should not contain ${banned}`).not.toContain(
        banned
      );
    }
  });

  it("offers dual trial vs direct-buy CTAs and 5-category expanded comparison table in PricingSection", () => {
    const pricing = read("src/components/landing/PricingSection.tsx");
    expect(pricing).toContain("mode=trial");
    expect(pricing).toContain("mode=direct");
    expect(pricing).toContain("Testar 3 dias grátis");
    expect(pricing).toContain("Comprar agora (sem teste)");
    expect(pricing).toContain("1. Capacidade, Canais e Cotas");
    expect(pricing).toContain("2. Agentes de IA, Atendimento e Pós-venda");
    expect(pricing).toContain("3. Redes Sociais, Meta Ads e E-mail Marketing");
    expect(pricing).toContain("4. Vendas, Agenda e Integrações");
    expect(pricing).toContain("5. Gestão, BI e Segurança Enterprise");
    expect(pricing).toContain("Números de WhatsApp conectados");
  });

  it("AiCrmPageView showcases Flowy mascot, lead cooling speed data, Framer Motion, and strictly avoids conversion terminology", () => {
    const ai = read("src/components/landing/AiCrmPageView.tsx");
    expect(ai).toContain("framer-motion");
    expect(ai).toContain("/images/flowy/flowy-welcome.png");
    expect(ai).toContain("/images/flowy/flowy-assistant.png");
    expect(ai).toContain("/images/flowy/flowy-ai-glasses.png");
    expect(ai).toContain("0 a 5 segundos");
    expect(ai).toContain("300 segundos");
    expect(ai).toContain("qualificação de leads");
    expect(ai.toLowerCase()).not.toContain("conversão");
    expect(ai.toLowerCase()).not.toContain("conversion");
    expect(ai.toLowerCase()).not.toContain("conversión");
  });

  it("FeaturesPageView uses FlowikCrmDemoReel and the 3 generated dark-mode visuals", () => {
    const features = read("src/components/landing/FeaturesPageView.tsx");
    expect(features).toContain("FlowikCrmDemoReel");
    expect(features).toContain("/images/features/multichannel-ai-hub.png");
    expect(features).toContain("/images/features/neural-offers-funnel.png");
    expect(features).toContain("/images/features/bi-roi-dashboard.png");
    expect(fs.existsSync(path.resolve("public/images/features/multichannel-ai-hub.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/images/features/neural-offers-funnel.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/images/features/bi-roi-dashboard.png"))).toBe(true);
  });
});
