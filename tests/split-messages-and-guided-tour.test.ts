import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Mensagens picadas & Tour guiado pós-onboarding", () => {
  it("adiciona colunas mensagens_picadas e crm_tour_completed_at na migração", () => {
    const sql = read("supabase/migrations/202612220005_agent_split_messages_and_crm_tour.sql");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS mensagens_picadas boolean NOT NULL DEFAULT true");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS crm_tour_completed_at timestamptz");

    const dbTypes = read("CRM - FLOWIK Automation/frontend/src/types/database.ts");
    expect(dbTypes).toContain("mensagens_picadas: boolean");
    expect(dbTypes).toContain("crm_tour_completed_at: string | null");
  });

  it("implementa consolidate_inbound e adiamento de crédito no n8n-crm-bridge", () => {
    const indexTs = read("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/index.ts");
    expect(indexTs).toContain("handleConsolidateInbound");
    expect(indexTs).toContain('if (action === "consolidate_inbound")');

    const handlersTs = read("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts");
    expect(handlersTs).toContain("export async function handleConsolidateInbound");
    expect(handlersTs).toContain("mensagens_picadas");
    expect(handlersTs).toContain("mensagensPicadas");
    expect(handlersTs).toContain("debounceSeconds");
    expect(handlersTs).toContain('order("criado_em", { ascending: false })');
    expect(handlersTs).toContain("merged_into_newer_message");
    expect(handlersTs).toContain("reserve_and_debit_ai_credits");
    expect(handlersTs).toContain("ESTILO DE ENVIO — MENSAGENS PICADAS: SIM");
    expect(handlersTs).toContain("ESTILO DE ENVIO — MENSAGENS PICADAS: NÃO");
    expect(handlersTs).not.toMatch(/admin\.rpc\([^)]*\)\.catch\(/);
    expect(handlersTs).toContain('p_status: "failed"');
  });

  it("expõe a seção Mensagens picadas (Sim / Não) e persiste no Agente de IA", () => {
    const roteadores = read("CRM - FLOWIK Automation/frontend/src/pages/RoteadoresPage.tsx");
    expect(roteadores).toContain("Mensagens picadas");
    expect(roteadores).toContain("mensagens_picadas: true");
    expect(roteadores).toContain("mensagens_picadas: agentToSave.mensagens_picadas !== false");
    expect(roteadores).toContain("SegmentedControl");
    expect(roteadores).toContain("{ value: 'sim', label: 'Sim' }");
    expect(roteadores).toContain("{ value: 'nao', label: 'Não' }");
  });

  it("implementa tour guiado spotlight com 6 passos, persistência e replay no menu do usuário", () => {
    const tour = read(
      "CRM - FLOWIK Automation/frontend/src/components/onboarding/CrmGuidedTour.tsx"
    );
    expect(tour).toContain("flowik-crm-tour-mask");
    expect(tour).toContain("Escape");
    expect(tour).toContain("ArrowRight");
    expect(tour).toContain("ArrowLeft");
    for (const target of ["dashboard", "agentes", "inbox", "pipeline", "integracoes"]) {
      expect(tour).toContain(`target: '${target}'`);
    }
    expect(tour).toContain("integracoes-whatsapp-card");

    const layout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");
    expect(layout).toContain("data-tour={item.slug}");
    expect(layout).toContain("CrmGuidedTour");
    expect(layout).toContain("Tour guiado");
    expect(layout).toContain("crm_tour_completed_at");
    expect(layout).toContain("flowik:crm-tour-completed:");

    const auth = read("CRM - FLOWIK Automation/frontend/src/contexts/AuthContext.tsx");
    expect(auth).toContain("markTourCompletedLocal");
    expect(auth).toContain("refreshProfile");
  });
});
