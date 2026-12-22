import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => fs.readFileSync(path.resolve(p), "utf8");

describe("CRM Expansion — Handoff Activities, Funnel, Agent Subsections, Google OAuth & Lead Temp", () => {
  it("defines Migration #7 schema columns, app_pages updates, and refresh_cold_leads RPC", () => {
    const sql = read(
      "supabase/migrations/202612220001_handoff_funnel_agent_sections_and_google_oauth.sql"
    );
    for (const token of [
      "delay_resposta_segundos",
      "empresa_info",
      "faq",
      "objecoes",
      "integracoes_config",
      "planilhas_conhecimento",
      "objetivo",
      "regras_ia",
      "criterio_avanco",
      "dias_esfriar",
      "temperatura_padrao",
      "transbordo_tipo",
      "pergunta_lead",
      "motivo_ia",
      "resolvido_em",
      "comprou",
      "refresh_cold_leads",
      "REVOKE ALL ON FUNCTION public.refresh_cold_leads",
    ]) {
      expect(sql, `Migration #7 missing "${token}"`).toContain(token);
    }
  });

  it("keeps Google OAuth and outbound adapters Cloudflare Workers safe (redirect: manual)", () => {
    const lib = read("src/lib/integrations/google-oauth.ts");
    expect(lib).toContain('redirect: "manual"');
    expect(lib).not.toContain('redirect: "error"');
    expect(lib).toContain("buildGoogleAuthUrl");
    expect(lib).toContain("createGoogleCalendarEventForOrg");
    expect(lib).toContain("readGoogleSheetPreviewForOrg");
    expect(lib).toContain("appendGoogleSheetRowForOrg");

    const startRoute = read("src/app/api/integrations/google/start/route.ts");
    expect(startRoute).toContain("buildGoogleAuthUrl");
    const cbRoute = read("src/app/api/integrations/google/callback/route.ts");
    expect(cbRoute).toContain("google_oauth=connected");
  });

  it("renews ActivitiesPage into Central de Transbordo with two distinct card colors", () => {
    const src = read("CRM - FLOWIK Automation/frontend/src/pages/ActivitiesPage.tsx");
    expect(src).toContain("transbordo_ajuda");
    expect(src).toContain("transbordo_duvida");
    expect(src).toContain("Assumir no Inbox");
    expect(src).toContain("Resolver e retomar IA");
  });

  it("adds green toggle fix and 1-click Google OAuth login in IntegracoesPage", () => {
    const src = read("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx");
    expect(src).toContain("Continuar com Google");
    expect(src).toContain("/api/integrations/google/start");
    expect(src).toContain("google_oauth");
    expect(src).toContain("primaryDto?.syncEnabled !== false");
  });

  it("embeds Billing tab beside Localização inside ConfiguracoesPage using monthly_price", () => {
    const src = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    expect(src).toContain("{ id: 'localizacao', label: 'Localização' }");
    expect(src).toContain("{ id: 'billing', label: 'Billing' }");
    expect(src).toContain("monthly_price");
    expect(src).not.toContain("price_monthly");
    expect(src).toContain("/api/billing/checkout");
  });

  it("adds Empresa, FAQ, Objeções, Produtos, Integrações, and reply delay to Agentes modal", () => {
    const page = read("CRM - FLOWIK Automation/frontend/src/pages/RoteadoresPage.tsx");
    const subs = read("CRM - FLOWIK Automation/frontend/src/components/agents/AgentSubsections.tsx");
    for (const tabId of ["empresa", "faq", "objecoes", "produtos", "integracoes"]) {
      expect(page).toContain(`'${tabId}'`);
    }
    expect(page).toContain("delay_resposta_segundos");
    expect(page).toContain("empresa_info");
    expect(page).toContain("planilhas_conhecimento");
    expect(page).toContain("integracoes_config");
    expect(subs).toContain("AGENT_CATALOG_INTEGRATIONS");
    expect(subs).toContain("Consultar");
    expect(subs).toContain("Enviar dados");
    expect(subs).toContain("Enviar planilha (CSV)");
  });

  it("ships FunilPage and routes Agenda creation through /api/agenda/appointments", () => {
    const funil = read("CRM - FLOWIK Automation/frontend/src/pages/FunilPage.tsx");
    expect(funil).toContain("regras_ia");
    expect(funil).toContain("criterio_avanco");
    expect(funil).toContain("dias_esfriar");
    expect(funil).toContain("temperatura_padrao");

    const agenda = read("CRM - FLOWIK Automation/frontend/src/pages/AgendaPage.tsx");
    expect(agenda).toContain("/api/agenda/appointments");
    expect(agenda).toContain("google_event_id");
    expect(agenda).toContain("Google Calendar");
  });

  it("prioritizes comprou, lead_temperature, and temp:* tags in classifyLeadQualification", () => {
    const helpers = read("CRM - FLOWIK Automation/frontend/src/lib/dashboard-helpers.ts");
    expect(helpers).toContain("contact.comprou === true");
    expect(helpers).toContain("contact.lead_temperature");
    expect(helpers).toContain("temp:frio");
    expect(helpers).toContain("temp:quente");

    const contatos = read("CRM - FLOWIK Automation/frontend/src/pages/ContatosPage.tsx");
    expect(contatos).toContain("Comprou / Cliente fechado");
    expect(contatos).toContain("Temperatura do lead");
  });
});
