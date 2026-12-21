import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Fase 3 — 3-day trial engine, app_pages, billing_events, restrictive RLS & waha-send", () => {
  const migrationSql = readFileSync(
    path.resolve("supabase/migrations/202612210003_trial_plans_app_pages_and_rls.sql"),
    "utf-8"
  );

  it("defines app_pages with exact B6 copy for all 7 required locked modules", () => {
    expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS public.app_pages");
    for (const copy of [
      "Fluxos de automação",
      "Horários de atendimento",
      "A linha do tempo de tudo que acontece com seus leads: tarefas, follow-ups e interações.",
      "Convide atendentes, defina papéis e distribua as conversas.",
      "Veja quem fez o quê e quando dentro do seu workspace.",
      "Acompanhe em tempo real os agendamentos que a IA faz para você.",
      "Cadastre o catálogo que a IA consulta para responder preço e estoque.",
    ]) {
      expect(migrationSql).toContain(copy);
    }
  });

  it("hardens subscriptions (read-only + FORCE RLS + Realtime) and billing_events (service_role only)", () => {
    expect(migrationSql).toContain("ALTER TABLE public.subscriptions FORCE ROW LEVEL SECURITY");
    expect(migrationSql).toContain(
      "REVOKE INSERT, UPDATE, DELETE ON TABLE public.subscriptions FROM public, anon, authenticated"
    );
    expect(migrationSql).toContain("ALTER TABLE public.subscriptions REPLICA IDENTITY FULL");
    expect(migrationSql).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.subscriptions");
    expect(migrationSql).toContain("CREATE TRIGGER tenants_trial");
    expect(migrationSql).toContain("CREATE TABLE IF NOT EXISTS public.billing_events");
    expect(migrationSql).toContain(
      "REVOKE ALL ON TABLE public.billing_events FROM public, anon, authenticated"
    );
  });

  it("creates source-of-truth functions and restrictive write RLS policies", () => {
    expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION public.tenant_access(t uuid)");
    expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION public.page_liberada(t uuid, p_slug text)");
    expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION public.org_page_liberada(p_org_id uuid, p_slug text)");
    expect(migrationSql).toContain("CREATE OR REPLACE FUNCTION public.get_access_state(p_tenant uuid)");
    expect(migrationSql).toContain("AS RESTRICTIVE FOR INSERT TO authenticated");
    expect(migrationSql).toContain("AS RESTRICTIVE FOR UPDATE TO authenticated");
    expect(migrationSql).toContain("AS RESTRICTIVE FOR DELETE TO authenticated");
    expect(migrationSql).toContain("'acesso_ativo', v_acesso_ativo");
    expect(migrationSql).toContain("'ia_permitida', v_acesso_ativo AND NOT coalesce(c.ia_pausada, false)");
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION public.sync_subscription_tenant_link() FROM public, anon, authenticated");
    expect(migrationSql).toContain("REVOKE ALL ON FUNCTION public.tenant_start_trial() FROM public, anon, authenticated");
  });

  it("enforces tenant_access check in waha-send Edge Function before sending WhatsApp messages", () => {
    const wahaSend = readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/waha-send/index.ts"),
      "utf-8"
    );
    expect(wahaSend).toContain("rpc('tenant_access'");
    expect(wahaSend).toContain("accessLevel === 'bloqueado'");
    expect(wahaSend).toContain("subscription_blocked");
    expect(wahaSend).toContain("403");
  });
});
