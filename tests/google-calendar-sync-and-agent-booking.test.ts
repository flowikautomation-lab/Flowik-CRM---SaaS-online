import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Google Calendar OAuth, sync da Agenda e agendamento pela IA", () => {
  it("expande a constraint channel_integrations_channel_check para todos os canais", () => {
    const sql = read("supabase/migrations/202612220006_expand_channel_integrations_check.sql");
    for (const ch of [
      "google_calendar",
      "google_sheets",
      "notion",
      "webhooks",
      "telegram",
      "whatsapp_waha",
      "instagram_direct",
      "facebook_messenger",
    ]) {
      expect(sql).toContain(`'${ch}'::text`);
    }
  });

  it("valida erro de upsert e preserva refreshToken no callback OAuth Google", () => {
    const cb = read("src/app/api/integrations/google/callback/route.ts");
    expect(cb).toContain("const { error: upsertError }");
    expect(cb).toContain("reason=db_save_failed");
    expect(cb).toContain("preservedRefreshToken");
    expect(cb).toContain("decryptChannelSecrets");
  });

  it("implementa POST e PATCH com sync Google Calendar em /api/agenda/appointments", () => {
    const route = read("src/app/api/agenda/appointments/route.ts");
    expect(route).toContain("export async function POST");
    expect(route).toContain("export async function PATCH");
    expect(route).toContain("createGoogleCalendarEventDetailed");
    expect(route).toContain("updateGoogleCalendarEventForOrg");
    expect(route).toContain("deleteGoogleCalendarEventForOrg");
    expect(route).toContain("googleError");

    const agenda = read("CRM - FLOWIK Automation/frontend/src/pages/AgendaPage.tsx");
    expect(agenda).toContain("method: 'PATCH'");
    expect(agenda).toContain("'/api/agenda/appointments'");
    expect(agenda).toContain("googleCalConnected");
  });

  it("envia x-organization-id e destaca status verde Conectado em Integrações", () => {
    const page = read("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx");
    expect(page).toContain("reason=db_save_failed".replace("reason=", "") );
    expect(page).toContain("oauthReason === 'db_save_failed'");
    expect(page).toContain("params.set('org_id', currentTenant.organization_id)");
    expect(page).toContain("connectedEmail");
    expect(page).toContain("state.connected && <Check");
    expect(page).toContain("headers['x-organization-id'] = currentTenant.organization_id");
  });

  it("injeta disponibilidade de agenda e sincroniza Google Calendar no n8n-crm-bridge", () => {
    const handlers = read("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts");
    expect(handlers).toContain("[AGENDA E GOOGLE CALENDAR]");
    expect(handlers).toContain("Horários já ocupados nos próximos 7 dias");
    expect(handlers).toContain("gcalExplicitlyDisabled");
    expect(handlers).toContain("cfgObj.google_calendar?.enviar === false");

    const agentCtx = read("src/app/api/integrations/agent-context/route.ts");
    expect(agentCtx).toContain("N8N_WEBHOOK_HMAC_SECRET");
    expect(agentCtx).toContain("Agendado automaticamente pelo Agente de IA.");
  });
});
