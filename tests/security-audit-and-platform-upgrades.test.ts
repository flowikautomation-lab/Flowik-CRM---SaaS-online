import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_CATALOG } from "@config/plans";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildWhiteEmailHtml } from "@/lib/email/light-template";

describe("Security audit, white emails, multi-WA limits, custom plans, invoices, and 24h/48h follow-ups", () => {
  it("enforces updated WhatsApp limits (2/7/25) and user limits (3/15/50)", () => {
    expect(PLAN_CATALOG.start.limits.maxWhatsappNumbers).toBe(2);
    expect(PLAN_CATALOG.start.limits.maxUsers).toBe(3);

    expect(PLAN_CATALOG.professional.limits.maxWhatsappNumbers).toBe(7);
    expect(PLAN_CATALOG.professional.limits.maxUsers).toBe(15);

    expect(PLAN_CATALOG.business.limits.maxWhatsappNumbers).toBe(25);
    expect(PLAN_CATALOG.business.limits.maxUsers).toBe(50);
  });

  it("hardens robots.txt and sitemap.xml against leaking internal routes or wrong domain", () => {
    const r = robots();
    expect(r.sitemap).toContain("https://flowik.online/sitemap.xml");
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    const disallow = Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow];
    for (const secretPath of ["/api/", "/crm", "/admin", "/dev", "/convite", "/login", "/hours"]) {
      expect(disallow).toContain(secretPath);
    }

    const s = sitemap();
    const urls = s.map((entry) => entry.url);
    expect(urls.every((u) => u.startsWith("https://flowik.online"))).toBe(true);
    expect(urls.some((u) => u.includes("/integrations"))).toBe(false);
  });

  it("hardens proxy.ts to block /dev in production and avoid E2E bypass in production", () => {
    const src = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    expect(src).toContain('process.env.NODE_ENV === "production"');
    expect(src).toContain('pathname.startsWith("/dev/")');
    expect(src).toContain('"/hours"');
    expect(src).toContain('X-Robots-Tag');
    expect(src).toContain('process.env.NODE_ENV !== "production"');
  });

  it("removes internal subsystem leakage from public /api/health", () => {
    const src = fs.readFileSync(path.resolve("src/app/api/health/route.ts"), "utf8");
    expect(src).not.toContain("upstash_redis");
    expect(src).not.toContain("turnstile_active");
    expect(src).not.toContain("memory_fallback");
    expect(src).toContain("no-store");
  });

  it("renders crisp white/light Resend email templates across OTP, invites, and shared edge emails", () => {
    const white = buildWhiteEmailHtml({
      title: "Teste Claro",
      bodyHtml: "<p>Corpo</p>",
    });
    expect(white).toContain("background-color:#F8FAFC");
    expect(white).toContain("background-color:#FFFFFF");
    expect(white).not.toContain("#0D0D12");

    for (const file of [
      "src/lib/auth/email-otp.ts",
      "src/lib/auth/team-invites.ts",
      "supabase/functions/_shared/email.ts",
    ]) {
      const content = fs.readFileSync(path.resolve(file), "utf8");
      expect(content, `${file} must not keep dark email background`).not.toContain("background-color:#0D0D12");
      expect(content, `${file} must not keep dark email card`).not.toContain("background-color:#14161F");
    }
  });

  it("ships inviolable Super ADM triggers, invoice FORCE RLS, and 24h/48h follow-up seeds in migration 202612250001", () => {
    const sql = fs.readFileSync(
      path.resolve("supabase/migrations/202612250001_security_custom_plans_multi_wa_invoices_followup.sql"),
      "utf8"
    );
    expect(sql).toContain("protect_tenants_billing_columns");
    expect(sql).toContain("forbidden_billing_mutation");
    expect(sql).toContain("protect_profiles_super_admin");
    expect(sql).toContain("forbidden_privilege_escalation");
    expect(sql).toContain("ALTER TABLE public.invoice_settings FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.invoice_records FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE SELECT (api_token_encrypted)");
    expect(sql).toContain("Follow-up automático 24h");
    expect(sql).toContain("Follow-up automático 48h");
    expect(sql).toContain("fn_seed_default_followups");
  });

  it("enforces CSRF and Super ADM checks on admin & invoice API routes", () => {
    for (const file of [
      "src/app/api/admin/workspaces/limits/route.ts",
      "src/app/api/admin/users/route.ts",
      "src/app/api/invoices/settings/route.ts",
      "src/app/api/invoices/route.ts",
      "src/app/api/invoices/[id]/approve/route.ts",
      "src/app/api/reports/weekly/route.ts",
      "src/app/api/auth/register/route.ts",
      "src/app/api/auth/verify-otp/route.ts",
      "src/app/api/auth/resend-otp/route.ts",
    ]) {
      const content = fs.readFileSync(path.resolve(file), "utf8");
      expect(content, `${file} should call verifyCsrfOrigin`).toContain("verifyCsrfOrigin");
    }

    for (const adminFile of [
      "src/app/api/admin/workspaces/limits/route.ts",
      "src/app/api/admin/users/route.ts",
    ]) {
      const content = fs.readFileSync(path.resolve(adminFile), "utf8");
      expect(content).toContain("is_super_admin");
      expect(content).toContain("403");
    }
  });
});
