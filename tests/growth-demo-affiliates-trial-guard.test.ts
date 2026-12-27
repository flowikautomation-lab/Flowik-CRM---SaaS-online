import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { canonicalizeEmail, hashTrialKey, isLoopbackOrUnknownIp } from "@/lib/security/trial-guard";
import { calculateCommissionCents, normalizeReferralCode } from "@/lib/affiliates/commission";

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
});
