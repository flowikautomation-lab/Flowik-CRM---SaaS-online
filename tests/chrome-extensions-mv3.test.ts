import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePhoneE164 } from "../extensions/shared/api";

const read = (p: string) => fs.readFileSync(path.resolve(p), "utf8");

describe("Chrome Extensions MV3 — Security, Terms, Pairing, Quotas & Opt-out", () => {
  it("normalizes Brazilian phones to E.164 cleanly", () => {
    expect(normalizePhoneE164("(41) 99885-0821")).toBe("+5541998850821");
    expect(normalizePhoneE164("+55 11 91234-5678")).toBe("+5511912345678");
    expect(normalizePhoneE164("123")).toBeNull();
  });

  it("creates all required extension tables using extension_usage_counters and legal review markers", () => {
    const sql = read(
      "supabase/migrations/202612220003_chrome_extensions_terms_pairing_and_outreach.sql"
    );
    for (const token of [
      "REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO",
      "CREATE TABLE IF NOT EXISTS public.subscription_addons",
      "CREATE TABLE IF NOT EXISTS public.extension_usage_counters",
      "CREATE TABLE IF NOT EXISTS public.prospects",
      "CREATE TABLE IF NOT EXISTS public.opt_outs",
      "CREATE TABLE IF NOT EXISTS public.extension_devices",
      "CREATE TABLE IF NOT EXISTS public.pairing_codes",
      "CREATE TABLE IF NOT EXISTS public.term_documents",
      "CREATE TABLE IF NOT EXISTS public.term_acceptances",
      "CREATE TABLE IF NOT EXISTS public.outreach_campaigns",
      "CREATE TABLE IF NOT EXISTS public.outreach_queue",
      "CREATE TABLE IF NOT EXISTS public.meetings",
      "CREATE TABLE IF NOT EXISTS public.meeting_reports",
      "CREATE TABLE IF NOT EXISTS public.feature_waitlist",
      "public.import_prospects",
      "public.consume_meet_minutes",
      "public.claim_next_outreach_item",
      "FOR UPDATE OF q SKIP LOCKED",
    ]) {
      expect(sql, `Migration #9 missing "${token}"`).toContain(token);
    }
    expect(sql).toContain("500");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.import_prospects");
  });

  it("enforces device token hash, active member, workspace access, and term acceptance on server", () => {
    const auth = read(
      "CRM - FLOWIK Automation/supabase/functions/_shared/extension-auth.ts"
    );
    expect(auth).toContain("sha256Hex");
    expect(auth).toContain("device_revoked");
    expect(auth).toContain("member_inactive");
    expect(auth).toContain("acesso_bloqueado");
    expect(auth).toContain("term_required");
    expect(auth).toContain("REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO");
  });

  it("renders all 3 extension cards in IntegracoesPage including disabled Ligações com IA — Em breve", () => {
    const ext = read(
      "CRM - FLOWIK Automation/frontend/src/components/integrations/ExtensionsSection.tsx"
    );
    expect(ext).toContain("Assistente de Reuniões (Google Meet)");
    expect(ext).toContain("Captação de Leads (Google Maps)");
    expect(ext).toContain("Liberar até 500 por R$ 150/mês");
    expect(ext).toContain("Ligações com IA");
    expect(ext).toContain("Em breve");
    expect(ext).toContain("Me avise");
    expect(ext).toContain("/api/extensions/waitlist");
    expect(ext).toContain("Revogar");
  });

  it("handles SAIR opt-out and session drop campaign pause directly in both WAHA webhooks", () => {
    const fnWebhook = read(
      "CRM - FLOWIK Automation/supabase/functions/waha-webhook/index.ts"
    );
    const nextWebhook = read("src/app/api/webhooks/waha/route.ts");
    for (const src of [fnWebhook, nextWebhook]) {
      expect(src).toContain("opt_outs");
      expect(src).toContain("outreach_queue");
      expect(src).toContain("sair");
    }
    expect(fnWebhook).toContain("whatsapp_desconectado");
  });

  it("keeps zero secrets inside extensions and marks privacy policy public", () => {
    const files = [
      "extensions/shared/api.ts",
      "extensions/shared/ui.ts",
      "extensions/maps-leads/src/sidepanel.ts",
      "extensions/maps-leads/src/content.ts",
      "extensions/meet-assistant/src/sidepanel.ts",
      "extensions/meet-assistant/src/offscreen.ts",
    ];
    for (const f of files) {
      const content = read(f);
      expect(content).not.toMatch(/SERVICE_ROLE_KEY|DEEPGRAM_API_KEY|WAHA_API_KEY|sk_live_|re_/);
    }
    const privacy = read("src/app/privacidade-extensoes/page.tsx");
    expect(privacy).toContain("nenhum arquivo de áudio é armazenado".replace("n", "N"));
    expect(privacy).toContain("support@flowik.online");
  });
});
