import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  extractEmailFromText,
  renderEmailVariables,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from "../src/lib/email/provider";
import { INTEGRATION_PLAN_ACCESS, TRIAL_ALLOWED_INTEGRATIONS } from "../config/access";
import { CHANNEL_KEYS, CHANNEL_CATALOG } from "../src/lib/integrations/channels";

describe("Email Provider helpers", () => {
  it("extracts real emails from WhatsApp messages and ignores WAHA JIDs", () => {
    expect(extractEmailFromText("Meu email é Maria.Silva+1@empresa.com.br, pode enviar!")).toBe(
      "maria.silva+1@empresa.com.br"
    );
    expect(extractEmailFromText("5541999999999@c.us")).toBeNull();
    expect(extractEmailFromText("123456@lid")).toBeNull();
    expect(extractEmailFromText("sem email aqui")).toBeNull();
  });

  it("renders dynamic template variables safely", () => {
    expect(
      renderEmailVariables("Olá, {{nome}}! Bem-vindo à {{ oferta }}.", {
        nome: "João",
        oferta: "Flowik Pro",
      })
    ).toBe("Olá, João! Bem-vindo à Flowik Pro.");
    expect(renderEmailVariables("Oi {{nome}} {{desconhecida}}", { nome: "Ana" })).toBe(
      "Oi Ana "
    );
  });

  it("signs and verifies unsubscribe HMAC tokens in constant time", () => {
    const tenantId = "11111111-1111-1111-1111-111111111111";
    const email = "cliente@exemplo.com";
    const sig = signUnsubscribeToken(tenantId, email);
    expect(verifyUnsubscribeToken(tenantId, email, sig)).toBe(true);
    expect(verifyUnsubscribeToken(tenantId, "outro@exemplo.com", sig)).toBe(false);
    expect(verifyUnsubscribeToken("other-tenant", email, sig)).toBe(false);
  });
});

describe("Migration 202612250005 — RLS, Realtime & channel check", () => {
  const mig = fs.readFileSync(
    path.resolve("supabase/migrations/202612250005_email_marketing_inbox_ai_digest.sql"),
    "utf8"
  );

  it("creates all 8 email tables with FORCE ROW LEVEL SECURITY and Realtime", () => {
    for (const table of [
      "email_domains",
      "email_threads",
      "email_messages",
      "email_templates",
      "email_campaigns",
      "email_campaign_recipients",
      "email_opt_outs",
      "email_daily_digests",
    ]) {
      expect(mig).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
    }
    expect(mig).toContain("FORCE ROW LEVEL SECURITY");
    expect(mig).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.email_threads");
    expect(mig).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.email_messages");
    expect(mig).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.email_daily_digests");
    expect(mig).toContain("'custom_email'::text");
    expect(mig).toContain("'emails'");
  });
});

describe("Custom Email channel registration & wiring", () => {
  it("registers custom_email in access matrix and channel catalog", () => {
    expect(CHANNEL_KEYS).toContain("custom_email");
    expect(CHANNEL_CATALOG.custom_email.label).toBe("E-mail Personalizado");
    expect(INTEGRATION_PLAN_ACCESS.custom_email.availability).toBe("active");
    expect(TRIAL_ALLOWED_INTEGRATIONS.has("custom_email")).toBe(true);
  });

  it("wires WhatsApp auto-extraction, Offers form trigger, and Emails UI tabs", () => {
    const waIngest = fs.readFileSync(path.resolve("src/lib/whatsapp/inbound-ingest.ts"), "utf8");
    expect(waIngest).toContain("extractEmailFromText");
    expect(waIngest).toContain("triggerWelcomeEmailForLead");

    const offersEvents = fs.readFileSync(
      path.resolve("src/app/api/offers/events/route.ts"),
      "utf8"
    );
    expect(offersEvents).toContain("triggerWelcomeEmailForLead");

    const emailsPage = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/EmailsPage.tsx"),
      "utf8"
    );
    expect(emailsPage).toContain("Caixa de Entrada");
    expect(emailsPage).toContain("Campanhas");
    expect(emailsPage).toContain("Agente de IA & Automações");
    expect(emailsPage).toContain("Resumo Diário (IA)");
    expect(emailsPage).toContain("postgres_changes");
  });
});
