import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ACTIVE_ONBOARDING_STEP_KEYS, getNextStepKey } from "../config/onboarding";
import { checkoutRequestSchema } from "../src/lib/security/validation";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Onboarding Light Mode, Super Admin Responses, WAHA Trial Cleanup & Guided Tour", () => {
  it("removes funnel step from ACTIVE_ONBOARDING_STEP_KEYS (5 steps total)", () => {
    expect(ACTIVE_ONBOARDING_STEP_KEYS).toEqual([
      "welcome",
      "whatsapp",
      "knowledge",
      "qualification",
      "team",
    ]);
    expect(ACTIVE_ONBOARDING_STEP_KEYS).not.toContain("funnel");
    expect(getNextStepKey("qualification", "start")).toBe("team");
    expect(getNextStepKey("qualification", "professional")).toBe("team");
    expect(getNextStepKey("qualification", "business")).toBe("team");
  });

  it("defines semantic --onb-* theme tokens and stronger grid backdrop in globals.css", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("--onb-bg: #f5f7fb;");
    expect(css).toContain("--onb-surface: #ffffff;");
    expect(css).toContain("--onb-text: #0f172a;");
    expect(css).toContain("--onb-pill-bg: #0f172a;");
    expect(css).toContain("rgba(15, 23, 42, 0.095)");
    expect(css).toContain(".flowik-logo-word");
    expect(css).toContain(".flowik-logo-crm");
    expect(css).toContain("#6d28d9");
  });

  it("renders Flowik in black and CRM in strong purple in FlowikLogo light mode", () => {
    const logo = read("src/components/brand/FlowikLogo.tsx");
    expect(logo).toContain('tone?: "dark" | "light"');
    expect(logo).toContain("flowik-logo-word");
    expect(logo).toContain("flowik-logo-crm");
    expect(logo).toContain("text-[#0F172A]");
    expect(logo).toContain("text-[#6D28D9]");
    expect(logo).toContain("brightness-0");
  });

  it("redirects completed users and super admins away from /onboarding (one-time rule)", () => {
    const page = read("src/app/onboarding/page.tsx");
    expect(page).toContain("snapshot.onboardingCompleted");
    expect(page).toContain('redirect("/crm/dashboard")');
    expect(page).toContain("is_super_admin");
  });

  it("wires live WAHA session + QR retry polling inside OnboardingShell", () => {
    const shell = read("src/components/onboarding/OnboardingShell.tsx");
    expect(shell).toContain("/api/integrations/whatsapp/session");
    expect(shell).toContain("/api/integrations/whatsapp/qr?format=json");
    expect(shell).toContain("/api/integrations/whatsapp/status?sync=1");
    expect(shell).toContain('tone={onboardingTheme}');
    expect(shell).toContain('theme={onboardingTheme}');
    expect(shell).toContain("bg-[var(--onb-bg)]");
  });

  it("protects onboarding_responses with FORCE ROW LEVEL SECURITY strictly for Super Admin", () => {
    const sql = read("supabase/migrations/202612250002_onboarding_responses_and_trial_waha_guard.sql");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.onboarding_responses");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON TABLE public.onboarding_responses FROM public, anon, authenticated");
    expect(sql).toContain("USING (public.is_super_admin())");

    const api = read("src/app/api/admin/onboarding-responses/route.ts");
    expect(api).toContain("if (!callerProfile?.is_super_admin)");
    expect(api).toContain('"Acesso restrito ao Super Admin."');
    expect(api).toContain("403");
    expect(api).toContain("unauthorized_super_admin_access");

    const adminPage = read("CRM - FLOWIK Automation/frontend/src/pages/AdminPage.tsx");
    expect(adminPage).toContain("Respostas Onboarding");
    expect(adminPage).toContain("/api/admin/onboarding-responses");
  });

  it("disconnects active WAHA sessions automatically on expired trial across all 3 hooks", () => {
    const cleanup = read("src/lib/whatsapp/trial-cleanup.ts");
    expect(cleanup).toContain("disconnectExpiredTrialSessionsForWorkspace");
    expect(cleanup).toContain("disconnectAllExpiredTrialSessions");
    expect(cleanup).toContain("adapter.logoutAndDeleteSession");
    expect(cleanup).toContain("trial_expired_whatsapp_disconnected");

    expect(read("src/app/api/access/route.ts")).toContain("disconnectExpiredTrialSessionsForWorkspace");
    expect(read("src/app/api/integrations/whatsapp/status/route.ts")).toContain(
      "disconnectExpiredTrialSessionsForWorkspace"
    );
    expect(read("src/app/api/followup/dispatch/route.ts")).toContain("disconnectAllExpiredTrialSessions");
  });

  it("normalizes checkoutRequestSchema case/aliases and updates TrialExpiredScreen to PT-BR with checkoutUrl", () => {
    expect(
      checkoutRequestSchema.parse({
        planSlug: "start",
        billingInterval: "MONTHLY",
        currency: "BRL",
      })
    ).toEqual({
      planSlug: "start",
      billingInterval: "monthly",
      currency: "brl",
    });

    expect(
      checkoutRequestSchema.parse({
        planSlug: "pro",
        billingInterval: "yearly",
        currency: "BRL",
      })
    ).toEqual({
      planSlug: "professional",
      billingInterval: "annual",
      currency: "brl",
    });

    const trialScreen = read(
      "CRM - FLOWIK Automation/frontend/src/components/access/TrialExpiredScreen.tsx"
    );
    expect(trialScreen).toContain("data.checkoutUrl");
    expect(trialScreen).toContain("currency: 'brl'");
    expect(trialScreen).toContain("Até 2 números de WhatsApp conectados");
    expect(trialScreen).toContain("Até 7 números de WhatsApp com roteamento por equipe");
    expect(trialScreen).toContain("Até 25 números de WhatsApp conectados");
    expect(trialScreen).toContain("Nota Fiscal sob aprovação");
    expect(trialScreen).not.toContain("—");

    const settingsPage = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    expect(settingsPage).toContain("Expirado");
  });

  it("uses semantic --crm-* theme tokens in CrmGuidedTour so light mode contrast is crisp", () => {
    const tour = read(
      "CRM - FLOWIK Automation/frontend/src/components/onboarding/CrmGuidedTour.tsx"
    );
    expect(tour).toContain("bg-[var(--crm-surface)]");
    expect(tour).toContain("bg-[var(--crm-surface-2)]");
    expect(tour).toContain("border-[var(--crm-border-strong)]");
    expect(tour).toContain("text-[var(--crm-text)]");
    expect(tour).toContain("text-[var(--crm-text-muted)]");
    expect(tour).toContain("bg-[var(--crm-primary-pill)]");
    expect(tour).not.toContain("bg-[#12141D]/95");
    expect(tour).not.toContain("bg-[#0D0F16]");
  });
});
