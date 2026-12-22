import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizePhoneE164 } from "../extensions/shared/api";

const read = (p: string) => fs.readFileSync(path.resolve(p), "utf8");

describe("Chrome Extensions MV3 — Admin-Only Flowik Prospecting & Real-Time Meet Assistant", () => {
  it("normalizes Brazilian phones to E.164 cleanly", () => {
    expect(normalizePhoneE164("(41) 99885-0821")).toBe("+5541998850821");
    expect(normalizePhoneE164("+55 11 91234-5678")).toBe("+5511912345678");
    expect(normalizePhoneE164("123")).toBeNull();
  });

  it("keeps migration #9 tables and migration #10 super-admin unlimited quotas", () => {
    const sql9 = read(
      "supabase/migrations/202612220003_chrome_extensions_terms_pairing_and_outreach.sql"
    );
    for (const token of [
      "REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO",
      "CREATE TABLE IF NOT EXISTS public.extension_usage_counters",
      "CREATE TABLE IF NOT EXISTS public.extension_devices",
      "CREATE TABLE IF NOT EXISTS public.pairing_codes",
      "CREATE TABLE IF NOT EXISTS public.outreach_campaigns",
      "CREATE TABLE IF NOT EXISTS public.outreach_queue",
      "CREATE TABLE IF NOT EXISTS public.meetings",
      "CREATE TABLE IF NOT EXISTS public.meeting_reports",
    ]) {
      expect(sql9, `Migration #9 missing "${token}"`).toContain(token);
    }

    const sql10 = read(
      "supabase/migrations/202612220004_super_admin_private_extensions.sql"
    );
    expect(sql10).toContain("is_super_admin = true");
    expect(sql10).toContain("50000");
    expect(sql10).toContain("99999");
    expect(sql10).toContain("REVOKE ALL ON FUNCTION public.import_prospects");
    expect(sql10).toContain("REVOKE ALL ON FUNCTION public.consume_meet_minutes");
  });

  it("restricts extensions UI and API routes exclusively to super-admin", () => {
    const page = read(
      "CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx"
    );
    expect(page).toContain("profile?.is_super_admin ? <ExtensionsSection /> : null");

    const ext = read(
      "CRM - FLOWIK Automation/frontend/src/components/integrations/ExtensionsSection.tsx"
    );
    expect(ext).toContain("Extensões Privadas Flowik");
    expect(ext).toContain("Exclusivo Admin");
    expect(ext).not.toContain("Atenção: enviar muitas mensagens");
    expect(ext).not.toContain("Liberar até 500 por R$ 150/mês");

    for (const route of [
      "src/app/api/extensions/status/route.ts",
      "src/app/api/extensions/pairing-code/route.ts",
      "src/app/api/extensions/devices/route.ts",
    ]) {
      const src = read(route);
      expect(src, `${route} must require is_super_admin`).toContain("profile?.is_super_admin !== true");
    }
  });

  it("enforces device token hash, super-admin guard, and preserves non-admin term checks in server auth", () => {
    const auth = read(
      "CRM - FLOWIK Automation/supabase/functions/_shared/extension-auth.ts"
    );
    expect(auth).toContain("sha256Hex");
    expect(auth).toContain("device_revoked");
    expect(auth).toContain("member_inactive");
    expect(auth).toContain("admin_only");
    expect(auth).toContain("acesso_bloqueado");
    expect(auth).toContain("term_required");
    expect(auth).toContain("isSuperAdmin");
  });

  it("optimizes Google Maps extension: no sponsored noise, no warnings, no SAIR, auto-prospecting enabled", () => {
    const content = read("extensions/maps-leads/src/content.ts");
    expect(content).toContain("isSponsoredCard");
    expect(content).toContain("patrocinado");
    expect(content).toContain("\\uE000-\\uF8FF");
    expect(content).toContain("waitForDetailsPane");

    const sidepanel = read("extensions/maps-leads/src/sidepanel.ts");
    expect(sidepanel).not.toContain("WARNING_HTML");
    expect(sidepanel).not.toContain("Responda SAIR");
    expect(sidepanel).toContain("auto_send_now: true");
    expect(sidepanel).toContain("Iniciar Prospecção");

    const campaignFn = read(
      "CRM - FLOWIK Automation/supabase/functions/maps-campaign/index.ts"
    );
    expect(campaignFn).not.toContain("Responda SAIR");
    expect(campaignFn).toContain("auto_send_now");
  });

  it("optimizes Google Meet extension: mic selector (internal/external), Web Speech PT-BR, and live Meet captions", () => {
    const sidepanel = read("extensions/meet-assistant/src/sidepanel.ts");
    expect(sidepanel).toContain("enumerateDevices");
    expect(sidepanel).toContain("webkitSpeechRecognition");
    expect(sidepanel).toContain("permissions.html");
    expect(sidepanel).toContain("LOCAL_OBJECTION_REGEX");

    const manifest = read("extensions/meet-assistant/public/manifest.json");
    expect(manifest).toContain("captions.js");
    expect(manifest).toContain("https://meet.google.com/*");

    const captions = read("extensions/meet-assistant/src/captions.ts");
    expect(captions).toContain("FLOWIK_MEET_TRANSCRIPT");
    expect(captions).toContain("MutationObserver");
  });

  it("keeps zero secrets inside extensions and preserves WAHA webhook opt-out handler", () => {
    const files = [
      "extensions/shared/api.ts",
      "extensions/shared/ui.ts",
      "extensions/maps-leads/src/sidepanel.ts",
      "extensions/maps-leads/src/content.ts",
      "extensions/meet-assistant/src/sidepanel.ts",
      "extensions/meet-assistant/src/offscreen.ts",
      "extensions/meet-assistant/src/captions.ts",
      "extensions/meet-assistant/src/permissions.ts",
    ];
    for (const f of files) {
      const content = read(f);
      expect(content).not.toMatch(/SERVICE_ROLE_KEY|DEEPGRAM_API_KEY|WAHA_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|sk_live_|re_/);
    }

    const fnWebhook = read(
      "CRM - FLOWIK Automation/supabase/functions/waha-webhook/index.ts"
    );
    expect(fnWebhook).toContain("opt_outs");
    expect(fnWebhook).toContain("whatsapp_desconectado");
  });
});
