import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  NAVIGATION_ITEMS,
  getVisibleNavigationGroups,
} from "../src/config/navigation";

describe("Phase 5 (Part C) — Single navigation source, equal menu for all roles, and missing pages", () => {
  it("keeps src/config/navigation.ts and CRM SPA navigation.ts in exact parity", () => {
    const nextNav = fs.readFileSync(path.resolve("src/config/navigation.ts"), "utf8");
    const spaNav = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/config/navigation.ts"),
      "utf8"
    );
    expect(spaNav).toBe(nextNav);
  });

  it("includes all required Part C pages (with standalone horarios, produtos, billing, seguranca, and auditoria moved/removed) plus funil and /admin marked superAdminOnly", () => {
    const slugs = new Set(NAVIGATION_ITEMS.map((i) => i.slug));
    const required = [
      "dashboard",
      "inbox",
      "emails",
      "leads",
      "pipeline",
      "funil",
      "ofertas",
      "agenda",
      "followup",
      "automacoes-sociais",
      "activities",
      "assistente",
      "integracoes",
      "equipe",
      "google-meu-negocio",
      "associados",
      "configuracoes",
      "admin",
    ];
    for (const slug of required) {
      expect(slugs.has(slug), `Missing navigation slug "${slug}"`).toBe(true);
    }
    expect(slugs.has("fluxos")).toBe(false);
    expect(slugs.has("horarios")).toBe(false);
    expect(slugs.has("produtos")).toBe(false);
    expect(slugs.has("billing")).toBe(false);
    expect(slugs.has("seguranca")).toBe(false);
    expect(slugs.has("auditoria")).toBe(false);

    const adminItem = NAVIGATION_ITEMS.find((i) => i.slug === "admin");
    expect(adminItem?.superAdminOnly).toBe(true);
    expect(adminItem?.crmPath).toBe("/admin");
  });

  it("exposes the identical full menu for owner, admin, and agente (only /admin differs for super admin)", () => {
    const standardGroups = getVisibleNavigationGroups(false);
    const superGroups = getVisibleNavigationGroups(true);

    const standardSlugs = standardGroups.flatMap((g) => g.items.map((i) => i.slug));
    const superSlugs = superGroups.flatMap((g) => g.items.map((i) => i.slug));

    expect(standardSlugs).not.toContain("admin");
    expect(superSlugs).toContain("admin");
    expect(superSlugs.filter((s) => s !== "admin")).toEqual(standardSlugs);
  });

  it("maps every non-admin navigation slug to a seeded app_pages row in Migration #3, #7, or #11", () => {
    const mig3 = fs.readFileSync(
      path.resolve("supabase/migrations/202612210003_trial_plans_app_pages_and_rls.sql"),
      "utf8"
    );
    const mig7 = fs.readFileSync(
      path.resolve("supabase/migrations/202612220001_handoff_funnel_agent_sections_and_google_oauth.sql"),
      "utf8"
    );
    const mig11 = fs.readFileSync(
      path.resolve("supabase/migrations/202612230001_trial_rls_fix_reminders_followup_routing.sql"),
      "utf8"
    );
    const migOffers = fs.readFileSync(
      path.resolve("supabase/migrations/202612250003_offers_meta_ads_funnel_tracker.sql"),
      "utf8"
    );
    const migSocialGbp = fs.readFileSync(
      path.resolve("supabase/migrations/202612250004_offers_ai_outreach_social_gbp_voice.sql"),
      "utf8"
    );
    const migEmail = fs.readFileSync(
      path.resolve("supabase/migrations/202612250005_email_marketing_inbox_ai_digest.sql"),
      "utf8"
    );
    const migGrowth = fs.readFileSync(
      path.resolve("supabase/migrations/202612270003_triggers_demo_trial_affiliates.sql"),
      "utf8"
    );
    const migGmb = fs.readFileSync(
      path.resolve("supabase/migrations/202612270005_affiliates_admin_payouts_and_gmb.sql"),
      "utf8"
    );
    const migOverhaul = fs.readFileSync(
      path.resolve("supabase/migrations/202612280001_emails_notifications_gmb_ads_quotas.sql"),
      "utf8"
    );
    const combined = `${mig3}\n${mig7}\n${mig11}\n${migOffers}\n${migSocialGbp}\n${migEmail}\n${migGrowth}\n${migGmb}\n${migOverhaul}`;
    for (const item of NAVIGATION_ITEMS) {
      if (item.superAdminOnly) continue;
      expect(
        combined.includes(`('${item.slug}',`) || combined.includes(`'${item.slug}'`),
        `Slug "${item.slug}" not found in app_pages seed`
      ).toBe(true);
    }
  });

  it("wires CRM SPA routes behind RequirePage in App.tsx and redirects /horarios, /produtos, /billing, /seguranca, and /auditoria", () => {
    const appTsx = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/App.tsx"),
      "utf8"
    );
    const expected: Array<[string, string]> = [
      ["/leads", 'slug="leads"'],
      ["/emails", 'slug="emails"'],
      ["/pipeline", 'slug="pipeline"'],
      ["/funil", 'slug="funil"'],
      ["/ofertas", 'slug="ofertas"'],
      ["/followup", 'slug="followup"'],
      ["/notificacoes", 'slug="notificacoes"'],
      ["/automacoes-sociais", 'slug="automacoes-sociais"'],
      ["/activities", 'slug="activities"'],
      ["/equipe", 'slug="equipe"'],
    ];
    for (const [route, guard] of expected) {
      expect(appTsx).toContain(`path="${route}"`);
      expect(appTsx).toContain(guard);
    }
    expect(appTsx).toContain(
      '<Route path="/fluxos" element={<Navigate to="/followup" replace />} />'
    );
    expect(appTsx).toContain(
      '<Route path="/horarios" element={<Navigate to="/roteadores" replace />} />'
    );
    expect(appTsx).toContain(
      '<Route path="/produtos" element={<Navigate to="/roteadores?tab=produtos" replace />} />'
    );
    expect(appTsx).toContain(
      '<Route path="/billing" element={<Navigate to="/configuracoes?tab=billing" replace />} />'
    );
    expect(appTsx).toContain(
      '<Route path="/seguranca" element={<Navigate to="/configuracoes?tab=seguranca" replace />} />'
    );
    expect(appTsx).toContain(
      '<Route path="/auditoria" element={<Navigate to="/configuracoes?tab=auditoria" replace />} />'
    );
  });

  it("enforces read-only role UX inside Equipe, Auditoria, Billing, Fluxos, and Seguranca", () => {
    const pages = [
      "EquipePage.tsx",
      "AuditoriaPage.tsx",
      "BillingPage.tsx",
      "SegurancaPage.tsx",
    ];
    for (const file of pages) {
      const content = fs.readFileSync(
        path.resolve(`CRM - FLOWIK Automation/frontend/src/pages/${file}`),
        "utf8"
      );
      expect(content, `${file} should check canManageWorkspace`).toContain("canManageWorkspace");
    }
  });

  it("defines business_hours, automation_flows, audit_logs, triggers, list_tenant_members, and restrictive RLS in Migration #4", () => {
    const mig4 = fs.readFileSync(
      path.resolve("supabase/migrations/202612210004_part_c_business_hours_activities_audit_flows.sql"),
      "utf8"
    );
    for (const token of [
      "CREATE TABLE IF NOT EXISTS public.business_hours",
      "CREATE TABLE IF NOT EXISTS public.automation_flows",
      "CREATE TABLE IF NOT EXISTS public.audit_logs",
      "CREATE OR REPLACE FUNCTION public.fn_audit_log_trigger()",
      "CREATE OR REPLACE FUNCTION public.list_tenant_members(p_tenant uuid)",
      "CREATE OR REPLACE FUNCTION public.sync_activity_tenant_org()",
      "REVOKE ALL ON FUNCTION public.fn_audit_log_trigger() FROM public, anon, authenticated;",
      "REVOKE ALL ON FUNCTION public.sync_activity_tenant_org() FROM public, anon, authenticated;",
      "business_hours_plano_ins",
      "automation_flows_plano_ins",
      "tenant_members_plano_ins",
      "FORCE ROW LEVEL SECURITY",
    ]) {
      expect(mig4, `Migration #4 should contain "${token}"`).toContain(token);
    }
  });

  it("bypasses locks for super admin in AppShell and PlanGateCard", () => {
    const appShell = fs.readFileSync(path.resolve("src/components/crm/AppShell.tsx"), "utf8");
    const gate = fs.readFileSync(path.resolve("src/components/crm/PlanGateCard.tsx"), "utf8");
    expect(appShell).toContain("getVisibleNavigationGroups");
    expect(appShell).toContain("if (ctx?.isSuperAdmin || !resource");
    expect(gate).toContain("if (ctx.isSuperAdmin)");
  });
});
