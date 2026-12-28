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

  it("supports direct Stripe checkout flow via custom /checkout page end-to-end", () => {
    const postAuth = read("src/lib/auth/post-auth.ts");
    const postLogin = read("src/app/api/auth/post-login/route.ts");
    const callback = read("src/app/auth/callback/route.ts");
    const authCard = read("src/components/auth/AuthCard.tsx");
    const cfgPage = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    const checkoutPage = read("src/app/checkout/page.tsx");
    const checkoutView = read("src/components/billing/CustomCheckoutView.tsx");
    const subIntent = read("src/app/api/billing/subscription-intent/route.ts");
    const confirmSub = read("src/app/api/billing/confirm-subscription/route.ts");

    expect(postAuth).toContain("/checkout?plan=");
    expect(postLogin).toContain('mode: z.enum(["trial", "direct"])');
    expect(callback).toContain('searchParams.get("mode")');
    expect(authCard).toContain("flowik_checkout_mode");
    expect(cfgPage).toContain("/checkout?plan=");
    expect(checkoutPage).toContain("CustomCheckoutView");
    expect(checkoutView).toContain("PaymentElement");
    expect(subIntent).toContain("verifyCsrfOrigin");
    expect(subIntent).toContain("checkRateLimit");
    expect(confirmSub).toContain("isOwnerOrAdmin");
    expect(confirmSub).toContain("refresh_workspace_entitlements");
  });
});

describe("Landing, Pricing, AI CRM & Features Overhaul", () => {
  it("HeroSection restores AI model support badge, removes travessão and 3-pillar strip", () => {
    const hero = read("src/components/landing/HeroSection.tsx");
    expect(hero).toContain("Apresentando Suporte a Modelos de IA");
    expect(hero).not.toContain("—");
    expect(hero).not.toContain("Atendimento 24/7");
    expect(hero).toContain("Começar com 3 dias grátis");
    const demo = read("src/components/landing/FlowikCrmDemoReel.tsx");
    expect(demo).toContain("pointer-events-none");
    expect(demo).toContain("/images/demo-avatars/lead-1.jpg");
    expect(demo).toContain("/images/demo-avatars/lead-6.jpg");
    expect(demo).toContain("w-[54px]");
    expect(demo).toContain("Mariana Costa");
    expect(demo).toContain("/flowik-mark.svg");
    expect(demo).not.toContain("msgChannel");

    const oauth = read("src/lib/integrations/google-oauth.ts");
    expect(oauth).toContain("google_mail");
    expect(oauth).toContain("sendGmailOAuthEmailForOrg");
    expect(oauth).toContain("appendGoogleSheetSaleRowForOrg");
    expect(oauth).toContain("decrementGoogleSheetStockForOrg");

    const sheetsModal = read(
      "CRM - FLOWIK Automation/frontend/src/components/integrations/GoogleSheetsPreviewModal.tsx"
    );
    expect(sheetsModal).toContain("Pré-visualização");
    expect(sheetsModal).toContain("writeSalesEnabled");
    expect(sheetsModal).toContain("updateStockEnabled");

    const emailPanel = read(
      "CRM - FLOWIK Automation/frontend/src/components/integrations/CustomEmailPanel.tsx"
    );
    expect(emailPanel).toContain("Conectar com Google");
    expect(emailPanel).toContain("smtp.hostinger.com");
    expect(emailPanel).toContain("google_mail");
  });

  it("removes legacy English mock data (Elena Vance, Northstar Logistics, AI Voice) from marketing views and dicts", () => {
    const targets = [
      "src/components/landing/HeroSection.tsx",
      "src/components/landing/FlowikCrmDemoReel.tsx",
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

  it("offers clean dual CTAs routing to /checkout and 5-category expanded comparison table in PricingSection", () => {
    const pricing = read("src/components/landing/PricingSection.tsx");
    expect(pricing).toContain("mode=trial");
    expect(pricing).toContain("/checkout?plan=");
    expect(pricing).toContain("Começar com 3 dias grátis");
    expect(pricing).toContain('"Comprar agora"');
    expect(pricing).not.toContain("(sem teste)");
    expect(pricing).not.toContain("Vai direto para o pagamento Stripe");
    expect(pricing).not.toContain("3 dias grátis ou");
    expect(pricing).not.toContain("Depois ");
    expect(pricing).toContain("1. Capacidade, Canais e Cotas");
    expect(pricing).toContain("2. Agentes de IA, Atendimento e Pós-venda");
    expect(pricing).toContain("3. Redes Sociais, Meta Ads e E-mail Marketing");
    expect(pricing).toContain("4. Vendas, Agenda e Integrações");
    expect(pricing).toContain("5. Gestão, BI e Segurança Enterprise");
    expect(pricing).toContain("Números de WhatsApp conectados");
  });

  it("CRM AppLayout supports collapsible sidebar divisions persisted in localStorage", () => {
    const layout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");
    expect(layout).toContain("collapsedGroups");
    expect(layout).toContain("toggleGroupCollapsed");
    expect(layout).toContain("aria-expanded={!isGroupCollapsed}");
    expect(layout).toContain("ChevronDown");
  });

  it("includes Meta Business Partner badge in Navbar, ChannelsShowcaseSection on Home, Customized pricing WhatsApp CTA, 3-image login loop, and unified trial CTA", () => {
    const navbar = read("src/components/landing/Navbar.tsx");
    expect(navbar).toContain("Meta Business Partner");
    expect(navbar).toContain("max-w-6xl");

    const homePage = read("src/app/page.tsx");
    const channels = read("src/components/landing/ChannelsShowcaseSection.tsx");
    expect(homePage).toContain("ChannelsShowcaseSection");
    expect(channels).toContain("Conecte todos os canais que seus clientes já usam.");
    expect(channels).toContain("WhatsApp");
    expect(channels).toContain("Instagram");
    expect(channels).toContain("Facebook");
    expect(channels).not.toContain("—");

    const pricing = read("src/components/landing/PricingSection.tsx");
    expect(pricing).toContain("Customizado para sua empresa");
    expect(pricing).toContain("https://wa.me/5541987850821?text=");

    const ai = read("src/components/landing/AiCrmPageView.tsx");
    expect(ai).not.toContain("Veja a qualificação de leads funcionando na prática");

    for (const rel of [
      "src/components/landing/HeroSection.tsx",
      "src/components/landing/PricingSection.tsx",
      "src/components/landing/FeaturesPageView.tsx",
      "src/components/landing/AiCrmPageView.tsx",
    ]) {
      expect(read(rel), `${rel} should use unified CTA`).not.toContain("Testar 3 dias grátis");
    }

    const authCard = read("src/components/auth/AuthCard.tsx");
    expect(authCard).toContain("/images/login-backdrop.png");
    expect(authCard).toContain("/images/login-backdrop-2.png");
    expect(authCard).toContain("/images/login-backdrop-3.png");
    expect(fs.existsSync(path.resolve("public/images/login-backdrop-2.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/images/login-backdrop-3.png"))).toBe(true);
  });

  it("prevents post-checkout reload loop, skips onboarding for paid plans, removes inbox bubble channel badges, moves Conexoes to Integrations modal, and wires landing pixel", () => {
    const tenantCtx = read("CRM - FLOWIK Automation/frontend/src/contexts/TenantContext.tsx");
    expect(tenantCtx).toContain("silent?: boolean");
    expect(tenantCtx).toContain("fetchTenants({ silent: opts?.silent ?? true })");

    const activePage = read("CRM - FLOWIK Automation/frontend/src/pages/AssinaturaAtivaPage.tsx");
    expect(activePage).toContain("flowik:confirmed-tx:");
    expect(activePage).toContain("replaceState");

    const app = read("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(app).toContain("hasActivePaidPlan");
    expect(app).toContain('path="/conexoes" element={<Navigate to="/integracoes?open=whatsapp"');

    const onboarding = read("src/app/onboarding/page.tsx");
    expect(onboarding).toContain("hasActivePaidPlan");

    const inbox = read("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx");
    expect(inbox).not.toContain("msgChannel.className");

    const nav = read("CRM - FLOWIK Automation/frontend/src/config/navigation.ts");
    expect(nav).not.toContain("crmPath: '/conexoes'");

    const integracoes = read("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx");
    expect(integracoes).toContain("WhatsAppConnectionsModal");
    expect(integracoes).toContain("integracoes-whatsapp-card");

    const pixelUrl =
      "https://flowik.online/api/offers/pixel.js?key=1fa6ee13f69a48cd94d4fa9018f9edafee47aa29aaac495f9945d139b967f4bd";
    for (const rel of [
      "src/app/page.tsx",
      "src/app/pricing/page.tsx",
      "src/app/features/page.tsx",
      "src/app/ai/page.tsx",
    ]) {
      expect(read(rel), `${rel} should include the exact offer pixel script`).toContain(pixelUrl);
    }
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

  it("FeaturesPageView uses FlowikIntegrationsShowcase and the 3 generated dark-mode visuals", () => {
    const features = read("src/components/landing/FeaturesPageView.tsx");
    expect(features).toContain("FlowikIntegrationsShowcase");
    expect(features).toContain("/images/features/multichannel-ai-hub.png");
    expect(features).toContain("/images/features/neural-offers-funnel.png");
    expect(features).toContain("/images/features/bi-roi-dashboard.png");
    expect(fs.existsSync(path.resolve("public/images/features/multichannel-ai-hub.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/images/features/neural-offers-funnel.png"))).toBe(true);
    expect(fs.existsSync(path.resolve("public/images/features/bi-roi-dashboard.png"))).toBe(true);
  });
});
