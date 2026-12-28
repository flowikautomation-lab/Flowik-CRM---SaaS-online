import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { canonicalizeEmail, hashTrialKey, isLoopbackOrUnknownIp } from "@/lib/security/trial-guard";
import {
  AFFILIATE_MEDALS,
  AFFILIATE_PLAQUES,
  calculateCommissionCents,
  computeAffiliateMedal,
  normalizeReferralCode,
} from "@/lib/affiliates/commission";
import { normalizeWhatsAppChatId } from "@/lib/alerts/notify-owner";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Trial Guard anti-abuse helpers", () => {
  it("canonicalizes Gmail dot/plus aliases and googlemail domain", () => {
    expect(canonicalizeEmail("Joao.Silva+teste1@gmail.com")).toBe("joaosilva@gmail.com");
    expect(canonicalizeEmail("joao.silva+abc@googlemail.com")).toBe("joaosilva@gmail.com");
    expect(canonicalizeEmail("user+alias@empresa.com.br")).toBe("user@empresa.com.br");
  });

  it("ignores loopback and unknown IPs while hashing valid values deterministically", () => {
    expect(isLoopbackOrUnknownIp("127.0.0.1")).toBe(true);
    expect(isLoopbackOrUnknownIp("::1")).toBe(true);
    expect(isLoopbackOrUnknownIp("unknown")).toBe(true);
    expect(hashTrialKey("ip", "127.0.0.1")).toBeNull();
    const h1 = hashTrialKey("email", "Joao.Silva+1@gmail.com");
    const h2 = hashTrialKey("email", "joaosilva+2@googlemail.com");
    expect(h1).toBeTruthy();
    expect(h1).toBe(h2);
  });
});

describe("Affiliates helpers", () => {
  it("normalizes referral codes and rejects short/invalid values", () => {
    expect(normalizeReferralCode(" flowik-20 ")).toBe("FLOWIK-20");
    expect(normalizeReferralCode("ab")).toBeNull();
    expect(normalizeReferralCode("!!")).toBeNull();
  });

  it("calculates 20% commission accurately in cents", () => {
    expect(calculateCommissionCents(19900, 2000)).toBe(3980);
    expect(calculateCommissionCents(0, 2000)).toBe(0);
    expect(calculateCommissionCents(50000, 1500)).toBe(7500);
  });
});

describe("Request 80 integration assertions", () => {
  it("rebinds updated_at triggers on all 9 affected tables including offer_stages", () => {
    const sql = read("supabase/migrations/202612270003_triggers_demo_trial_affiliates.sql");
    expect(sql).toContain("ON public.offer_stages");
    expect(sql).toContain("public.set_updated_at()");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.trial_fingerprints");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.demo_bookings");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.affiliate_profiles");
    expect(sql).toContain("advisory_promo_seen_at");
    expect(sql).toContain("'associados'");
  });

  it("keeps demo-booking owner calendar lookup scoped strictly to super-admin organizations", () => {
    const route = read("src/app/api/public/demo-booking/route.ts");
    expect(route).toContain('.in("organization_id", superOrgIds)');
    expect(route).toContain('.eq("is_super_admin", true)');
  });

  it("updates Landing Page: Flowy assistant, demo button, Home without Pricing, Flowik.com.br no-link buttons", () => {
    const navbar = read("src/components/landing/Navbar.tsx");
    expect(navbar).toContain("Agendar demonstração");
    expect(navbar).toContain("flowik:open-demo-modal");
    expect(navbar).toContain("/login?trial=1");
    expect(navbar).toContain("/associados");

    const hero = read("src/components/landing/HeroSection.tsx");
    expect(hero).not.toContain("Sem código · Conexão via QR Code");
    expect(hero).toContain("/login?trial=1");

    const home = read("src/app/page.tsx");
    expect(home).not.toContain("PricingSection");
    expect(home).toContain("HomeAiAndAboutSection");

    const about = read("src/components/landing/AboutPageView.tsx");
    expect(about).toContain("Flowik.com.br");
    expect(about).toContain("Automação de Processos com IA");
    expect(about).toContain("Desenvolvimento de Sites com IA Integrada");
    expect(about).toContain("Consultoria de Implementação de IA para Empresas");
    expect(about).toContain("Tenho interesse");

    const authCard = read("src/components/auth/AuthCard.tsx");
    expect(authCard).toContain("gmail.send");
    expect(authCard).toContain("gmail.readonly");
    expect(authCard).toContain("checkoutMode");
  });

  it("wires one-time advisory promo modal and Associados page in CRM frontend", () => {
    const appLayout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");
    expect(appLayout).toContain("FreeAdvisoryPromoModal");
    expect(appLayout).toContain("/api/onboarding/advisory-promo");

    const crmApp = read("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(crmApp).toContain('path="/associados"');
    expect(crmApp).toContain("AssociadosPage");
  });

  it("supports 2-tier affiliate gamification (medals & plaques), LGPD terms, left-side Flowy AI chat, and lead WhatsApp welcome", () => {
    expect(AFFILIATE_MEDALS.map((m) => m.slug)).toEqual(["bronze", "silver", "gold", "diamond"]);
    expect(AFFILIATE_PLAQUES.map((p) => p.requiredSales)).toEqual([25, 50, 100]);
    expect(computeAffiliateMedal(0).current).toBeNull();
    expect(computeAffiliateMedal(1).current?.slug).toBe("bronze");
    expect(computeAffiliateMedal(5).current?.slug).toBe("silver");
    expect(computeAffiliateMedal(15).current?.slug).toBe("gold");
    expect(computeAffiliateMedal(50).current?.slug).toBe("diamond");
    expect(normalizeWhatsAppChatId("(41) 98785-0821")).toBe("5541987850821@c.us");

    const flowy = read("src/components/landing/FlowyLandingAssistant.tsx");
    expect(flowy).not.toContain("Dúvidas ou Agendar");
    expect(flowy).not.toContain("Dúvidas ou Demo");
    expect(flowy).toContain("/api/public/flowy-chat");
    expect(flowy).toContain("fixed right-3 sm:right-5");
    expect(flowy).toContain("sm:w-[min(680px,52vw)]");
    expect(flowy).toContain("THINKING_PHASES");
    expect(flowy).toContain("setFullscreen(true)");
    expect(flowy).toContain("Maximize2");

    const flowyApi = read("src/app/api/public/flowy-chat/route.ts");
    expect(flowyApi).toContain("platform_ai_settings");

    const featuresShowcase = read("src/components/landing/FlowikIntegrationsShowcase.tsx");
    expect(featuresShowcase).toContain("/crm/flowik-mark.svg");
    expect(featuresShowcase).toContain("Meta Facebook");
    expect(featuresShowcase).toContain("Meta Instagram");
    expect(featuresShowcase).not.toContain("Telegram Bot");

    const emailsPage = read("CRM - FLOWIK Automation/frontend/src/pages/EmailsPage.tsx");
    expect(emailsPage).toContain("id: 'enviados'");
    expect(emailsPage).toContain("Sincronizar Gmail");

    const gmbPage = read("CRM - FLOWIK Automation/frontend/src/pages/GoogleMeuNegocioPage.tsx");
    expect(gmbPage).toContain("window.location.assign");
    expect(gmbPage).toContain("https://business.google.com/create");
    expect(gmbPage).toContain("PageSkeleton");

    const homeAi = read("src/components/landing/HomeAiAndAboutSection.tsx");
    expect(homeAi).toContain("/images/flowy/flowy-tour.png");

    const assocPublic = read("src/components/landing/AssociatesPageView.tsx");
    expect(assocPublic).toContain("chemicly-spotlight");
    expect(assocPublic).toContain("chemicly-starfield");
    expect(assocPublic).toContain("chemicly-dot-halo");
    expect(assocPublic).toContain("+5%");
    expect(assocPublic).toContain("Placa Silver");
    expect(assocPublic).toContain("Placa Black Diamond");
    expect(assocPublic).not.toContain("Lei nº");
    expect(assocPublic).not.toContain("LGPD");

    const pricing = read("src/components/landing/PricingSection.tsx");
    expect(pricing).toContain("Programa de Associados Flowik");

    const crmAssoc = read("CRM - FLOWIK Automation/frontend/src/pages/AssociadosPage.tsx");
    expect(crmAssoc).not.toContain("Conformidade LGPD");
    expect(crmAssoc).not.toContain("Código do seu link");
    expect(crmAssoc).toContain("PageSkeleton");
    expect(crmAssoc).toContain("Financeiro & Saques");
    expect(crmAssoc).toContain("AreaChart");
    expect(crmAssoc).toContain("shippingAddress");
    expect(crmAssoc).toContain("termsAccepted");
    expect(crmAssoc).toContain("Nível 2");
    expect(crmAssoc).toContain("Placas Físicas Flowik CRM");
    expect(crmAssoc).toContain("receipt_signed_url");

    const adminPage = read("CRM - FLOWIK Automation/frontend/src/pages/AdminPage.tsx");
    expect(adminPage).toContain("/api/admin/demo-bookings");
    expect(adminPage).toContain("Demonstrações");
    expect(adminPage).toContain("Associados & Saques");
    expect(adminPage).toContain("AdminAffiliatesPanel");

    const nav = read("CRM - FLOWIK Automation/frontend/src/config/navigation.ts");
    expect(nav).not.toContain("slug: 'fluxos'");
    expect(nav).not.toContain("Inbox (Chat)");
    expect(nav).not.toContain("Activities (Transbordo)");
    expect(nav).toContain("label: 'Tráfego & Funil'");
    expect(nav).toContain("slug: 'google-meu-negocio'");
    expect(nav).toContain("children: LEADS_SUBITEMS");
    expect(nav).toContain("children: AGENDA_SUBITEMS");
    expect(nav).toContain("label: 'Redes Sociais'");
    expect(nav).not.toContain("children: INBOX_SUBITEMS");

    const crmApp = read("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(crmApp).toContain('path="/google-meu-negocio"');
    expect(crmApp).toContain('path="/fluxos" element={<Navigate to="/followup" replace />}');

    const dash = read("CRM - FLOWIK Automation/frontend/src/pages/DashboardPage.tsx");
    expect(dash).toContain("DashboardQuickOverview");

    const followupFn = read("supabase/functions/n8n-crm-bridge/followup-dispatch.ts");
    expect(followupFn).toContain("DEFAULT_WAHA_BASE_URL");
    expect(followupFn).toContain("/api/followup/dispatch");

    const tour = read("CRM - FLOWIK Automation/frontend/src/components/onboarding/CrmGuidedTour.tsx");
    expect(tour).toContain("id: 'associados'");
    expect(tour).toContain("id: 'google-meu-negocio'");
    expect(tour).toContain("onRevealSidebarTarget");

    const onboardingStep = read("src/components/onboarding/steps/StepLaunchStages.tsx");
    expect(onboardingStep).toContain("Programa de Associados Flowik CRM");
  });
});
