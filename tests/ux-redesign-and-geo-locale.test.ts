import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  detectLocaleFromAcceptLanguage,
  detectLocaleFromCountry,
  resolveInitialLocale,
} from "@/i18n/config";

describe("Geo Country Language Detection & UX Redesign", () => {
  it("maps ISO country codes to pt-BR, es, and en accurately", () => {
    expect(detectLocaleFromCountry("BR")).toBe("pt-BR");
    expect(detectLocaleFromCountry("pt")).toBe("pt-BR");
    expect(detectLocaleFromCountry("AO")).toBe("pt-BR");
    expect(detectLocaleFromCountry("ES")).toBe("es");
    expect(detectLocaleFromCountry("MX")).toBe("es");
    expect(detectLocaleFromCountry("AR")).toBe("es");
    expect(detectLocaleFromCountry("US")).toBe("en");
    expect(detectLocaleFromCountry("GB")).toBe("en");
    expect(detectLocaleFromCountry("XX")).toBeNull();
    expect(detectLocaleFromCountry(null)).toBeNull();
  });

  it("prioritizes query > cookie > country header > accept-language > default", () => {
    expect(
      resolveInitialLocale({
        queryLang: "es",
        cookieLocale: "pt-BR",
        countryCode: "US",
        acceptLanguage: "en-US",
      })
    ).toBe("es");
    expect(
      resolveInitialLocale({
        cookieLocale: "pt-BR",
        countryCode: "US",
      })
    ).toBe("pt-BR");
    expect(
      resolveInitialLocale({
        countryCode: "BR",
        acceptLanguage: "en-US,en;q=0.9",
      })
    ).toBe("pt-BR");
    expect(
      resolveInitialLocale({
        countryCode: "MX",
        acceptLanguage: "en-US,en;q=0.9",
      })
    ).toBe("es");
    expect(
      resolveInitialLocale({
        acceptLanguage: "pt-BR,pt;q=0.9",
      })
    ).toBe("pt-BR");
    expect(detectLocaleFromAcceptLanguage("es-ES,es;q=0.8")).toBe("es");
    expect(detectLocaleFromAcceptLanguage("fr-FR")).toBe("en");
  });

  it("upgrades ConsumoPage: removes Envios de e-mail, tracks AI credits from outbound messages, adds mini charts, and links to Settings Billing tab", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/ConsumoPage.tsx"),
      "utf8"
    );
    expect(src).not.toContain("Envios de e-mail");
    expect(src).toContain("Math.max(aiUsageSum, counterCredits, outboundRows.length)");
    expect(src).toContain("AreaChart");
    expect(src).toContain('/configuracoes?tab=billing');
    expect(src).not.toContain("${LANDING_URL}/billing");
  });

  it("animates DashboardPage and QualificationGauge with Framer Motion", () => {
    const dash = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/DashboardPage.tsx"),
      "utf8"
    );
    const widgets = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/dashboard/DashboardWidgets.tsx"),
      "utf8"
    );
    expect(dash).toContain("framer-motion");
    expect(dash).toContain("AnimatedMetricValue");
    expect(dash).toContain("AnimatePresence");
    expect(widgets).toContain("motion.line");
    expect(widgets).toContain("AnimatedMetricValue");
  });

  it("consolidates standalone /billing route into /crm/configuracoes?tab=billing", () => {
    const billingPage = fs.readFileSync(path.resolve("src/app/billing/page.tsx"), "utf8");
    const checkoutRoute = fs.readFileSync(path.resolve("src/app/api/billing/checkout/route.ts"), "utf8");
    const portalRoute = fs.readFileSync(path.resolve("src/app/api/billing/portal/route.ts"), "utf8");
    expect(billingPage).toContain("redirect(`/crm/configuracoes?");
    expect(checkoutRoute).toContain("/crm/configuracoes?tab=billing&checkout=canceled");
    expect(portalRoute).toContain("/crm/configuracoes?tab=billing");
  });

  it("uses login-backdrop.png and returning-user cookie for AuthCard + proxy", () => {
    const authCard = fs.readFileSync(path.resolve("src/components/auth/AuthCard.tsx"), "utf8");
    const proxy = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    expect(authCard).toContain("/images/login-backdrop.png");
    expect(authCard).toContain("flowik_returning_user=1");
    expect(proxy).toContain("flowik_returning_user");
    expect(proxy).toContain('loginUrl.pathname = "/login"');
  });

  it("implements country/language and annual revenue steps in Onboarding with Framer Motion icon transitions", () => {
    const early = fs.readFileSync(
      path.resolve("src/components/onboarding/steps/StepEarlyStages.tsx"),
      "utf8"
    );
    const shell = fs.readFileSync(
      path.resolve("src/components/onboarding/OnboardingShell.tsx"),
      "utf8"
    );
    expect(early).toContain("ONBOARDING_COUNTRIES");
    expect(early).toContain("ANNUAL_REVENUE_OPTIONS");
    expect(early).toContain("Qual o faturamento anual da sua empresa?");
    expect(shell).toContain("welcomeSubStep");
    expect(shell).toContain("renderStepMedallionIcon");
    expect(shell).toContain("AnimatePresence");
  });
});
