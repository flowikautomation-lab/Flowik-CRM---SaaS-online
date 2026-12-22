import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

describe("Activities contrast, notifications and Assistente Flowik contracts", () => {
  it("defines light and dark semantic purple and warning border tokens", () => {
    const css = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/index.css"),
      "utf8"
    );
    expect(css).toContain("--crm-warning-border:");
    expect(css).toContain("--crm-purple-text:");
    expect(css).toContain("--crm-purple-soft:");
    expect(css).toContain("--crm-purple-border:");
  });

  it("removes low-contrast hard-coded dark hex colors from ActivitiesPage", () => {
    const src = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/pages/ActivitiesPage.tsx"),
      "utf8"
    );
    expect(src).not.toContain("text-[#FDE68A]");
    expect(src).not.toContain("text-[#E9D5FF]");
    expect(src).not.toContain("text-[#C084FC]");
    expect(src).not.toContain("bg-black/20");
    expect(src).toContain("--crm-warning-text");
    expect(src).toContain("--crm-purple-text");
  });

  it("subscribes to activities globally in useMessageNotifications", () => {
    const src = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/hooks/useMessageNotifications.ts"),
      "utf8"
    );
    expect(src).toContain("table: 'activities'");
    expect(src).toContain("pendingActivitiesCount");
    expect(src).toContain("onOpenActivities");
  });

  it("supports Bearer service role key in agent-context and appointments routes", () => {
    const ctxRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/agent-context/route.ts"),
      "utf8"
    );
    const apptRoute = fs.readFileSync(
      path.join(root, "src/app/api/agenda/appointments/route.ts"),
      "utf8"
    );
    expect(ctxRoute).toContain('readServerEnv("SUPABASE_SERVICE_ROLE_KEY")');
    expect(apptRoute).toContain('readServerEnv("SUPABASE_SERVICE_ROLE_KEY")');
  });

  it("exposes multi-tenant edit and integration proposal tools in crm-ai-assistant", () => {
    const fn = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/supabase/functions/crm-ai-assistant/index.ts"),
      "utf8"
    );
    for (const toolName of [
      "listar_agentes_ia",
      "editar_agente_ia",
      "listar_fluxos",
      "gerenciar_fluxo",
      "atualizar_configuracoes_crm",
      "propor_integracao",
    ]) {
      expect(fn).toContain(`'${toolName}'`);
    }
    expect(fn).toContain("origem: 'ia'");
  });
});
