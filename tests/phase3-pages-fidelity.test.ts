import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  INTEGRATION_PLAN_ACCESS,
  evaluateIntegrationAccess,
} from "../config/access";
import {
  normalizeInboundLeadPayload,
  parseChannelConfig,
} from "@/lib/integrations/channels";

describe("Phase 3 — Usuário, Integrações, Configurações & Official Support", () => {
  it("enforces exact plan-tier gating for integrations catalog", () => {
    // Start allows Google Calendar, Google Sheets, and WhatsApp
    for (const ch of ["google_calendar", "google_sheets", "whatsapp_waha", "whatsapp_meta"] as const) {
      expect(
        evaluateIntegrationAccess({
          planSlug: "start",
          role: "owner",
          channel: ch,
          isMutation: true,
        }).allowed
      ).toBe(true);
    }

    // Start denies Notion, Webhooks, Telegram, Instagram Direct, Facebook Messenger
    for (const ch of [
      "notion",
      "webhooks",
      "telegram",
      "instagram_direct",
      "facebook_messenger",
    ] as const) {
      const decision = evaluateIntegrationAccess({
        planSlug: "start",
        role: "owner",
        channel: ch,
        isMutation: true,
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("plan_required");
      expect(decision.minimumPlan).toBe("professional");
    }

    // Professional & Business allow all 8 active apps for owner/admin
    for (const plan of ["professional", "business"] as const) {
      for (const ch of [
        "google_calendar",
        "google_sheets",
        "whatsapp_waha",
        "whatsapp_meta",
        "notion",
        "webhooks",
        "telegram",
        "instagram_direct",
        "facebook_messenger",
      ] as const) {
        expect(
          evaluateIntegrationAccess({
            planSlug: plan,
            role: "admin",
            channel: ch,
            isMutation: true,
          }).allowed
        ).toBe(true);
      }
    }

    // Non-owner/admin denied mutations even on Business
    expect(
      evaluateIntegrationAccess({
        planSlug: "business",
        role: "agent",
        channel: "notion",
        isMutation: true,
      })
    ).toMatchObject({ allowed: false, code: "role_forbidden" });

    // OLX & Webmotors are coming_soon across ALL plans
    for (const ch of ["olx", "webmotors"] as const) {
      expect(INTEGRATION_PLAN_ACCESS[ch].availability).toBe("coming_soon");
      const decision = evaluateIntegrationAccess({
        planSlug: "business",
        role: "owner",
        channel: ch,
        isMutation: true,
      });
      expect(decision.allowed).toBe(false);
      expect(decision.code).toBe("feature_coming_soon");
    }
  });

  it("validates schemas and SSRF guardrails for new integrations", () => {
    const gcal = parseChannelConfig("google_calendar", {
      calendarId: "primary",
      accessToken: "ya29.test-token-value-123",
    });
    expect(gcal.publicConfig.calendarId).toBe("primary");
    expect(gcal.secrets.accessToken).toBe("ya29.test-token-value-123");

    const sheets = parseChannelConfig("google_sheets", {
      spreadsheetId: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
      sheetName: "Leads",
      accessToken: "ya29.sheets-token-123",
    });
    expect(sheets.publicConfig.sheetName).toBe("Leads");

    const notion = parseChannelConfig("notion", {
      databaseId: "db-123",
      integrationToken: "ntn_secret_1234567890",
    });
    expect(notion.secrets.integrationToken).toBe("ntn_secret_1234567890");

    const wh = parseChannelConfig("webhooks", {
      endpointUrl: "https://hooks.flowik.online/inbound",
      signingSecret: "supersecretkey",
    });
    expect(wh.publicConfig.endpointUrl).toBe("https://hooks.flowik.online/inbound");
    expect(() =>
      parseChannelConfig("webhooks", { endpointUrl: "http://127.0.0.1:8080/hook" })
    ).toThrow();

    const tg = parseChannelConfig("telegram", {
      botToken: "123456789:AAHtestBotToken12345",
    });
    expect(tg.secrets.botToken).toBe("123456789:AAHtestBotToken12345");

    const tgLead = normalizeInboundLeadPayload("telegram", {
      message: {
        message_id: 99,
        from: { first_name: "Ana", last_name: "Silva", username: "anasilva" },
        text: "Quero falar com vendas",
      },
    });
    expect(tgLead?.name).toBe("Ana Silva");
    expect(tgLead?.message).toBe("Quero falar com vendas");
  });

  it("includes official support channels, Usuário, Integrações, and Configurações fidelity markers", () => {
    const appLayout = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx"),
      "utf8"
    );
    const appShell = fs.readFileSync(path.resolve("src/components/crm/AppShell.tsx"), "utf8");
    expect(appLayout).toContain("support@flowik.online");
    expect(appLayout).toContain("554198850821");
    expect(appShell).toContain("support@flowik.online");
    expect(appShell).toContain("554198850821");

    const usuario = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/UsuarioPage.tsx"),
      "utf8"
    );
    for (const marker of [
      "UsuarioSkeleton",
      "Informações do perfil",
      "Status da conta",
      "Segurança",
      "Zona de perigo",
      "Alterar senha",
      "Autenticação em dois fatores",
      "Sessões ativas",
      "EXCLUIR",
      "profileSchema",
    ]) {
      expect(usuario, `UsuarioPage missing "${marker}"`).toContain(marker);
    }

    const integracoes = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx"),
      "utf8"
    );
    for (const marker of [
      "IntegracoesSkeleton",
      "Todos os apps",
      "Conectados",
      "Desconectados",
      "Google Calendar",
      "Google Sheets",
      "WhatsApp",
      "Notion",
      "Webhooks",
      "Telegram",
      "Instagram Direct",
      "Facebook Messenger",
      "OLX",
      "Webmotors",
      "Em breve",
      "Avisar-me",
      "Confirmar desconexão",
    ]) {
      expect(integracoes, `IntegracoesPage missing "${marker}"`).toContain(marker);
    }

    const config = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx"),
      "utf8"
    );
    for (const marker of [
      "ConfiguracoesSkeleton",
      "Conta",
      "Notificações",
      "Privacidade e Segurança",
      "Auditoria",
      "Billing",
      "Localização",
      "Uso do ciclo",
      "Método de notificação",
      "Som das notificações",
      "Volume do som de notificação",
    ]) {
      expect(config, `ConfiguracoesPage missing "${marker}"`).toContain(marker);
    }
    expect(config, "ConfiguracoesPage must NOT offer SMS notifications").not.toMatch(/\bSMS\b/);
    expect(config, "ConfiguracoesPage must NOT contain Etapas do funil section").not.toContain("Etapas do funil");
    expect(config, "ConfiguracoesPage must NOT contain Equipe tab").not.toContain("{ id: 'equipe'");
  });
});
