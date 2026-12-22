import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NAVIGATION_ITEMS } from "../src/config/navigation";

describe("Agents knowledge/skills, inbox media, flows execution, billing plans, and Horários removal", () => {
  it("removes standalone Horários page and redirects /horarios & /hours to Agentes", () => {
    const spaHorariosPath = path.resolve(
      "CRM - FLOWIK Automation/frontend/src/pages/HorariosPage.tsx"
    );
    expect(fs.existsSync(spaHorariosPath)).toBe(false);

    const nextNav = fs.readFileSync(path.resolve("src/config/navigation.ts"), "utf8");
    const spaNav = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/config/navigation.ts"),
      "utf8"
    );
    expect(NAVIGATION_ITEMS.some((i) => i.slug === "horarios")).toBe(false);
    expect(nextNav).not.toContain("slug: 'horarios'");
    expect(spaNav).not.toContain("slug: 'horarios'");

    const hoursPage = fs.readFileSync(path.resolve("src/app/hours/page.tsx"), "utf8");
    expect(hoursPage).toContain('redirect("/crm/roteadores")');

    const appTsx = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/App.tsx"),
      "utf8"
    );
    expect(appTsx).toContain(
      '<Route path="/horarios" element={<Navigate to="/roteadores" replace />} />'
    );
  });

  it("flushes unsaved knowledge/skill drafts, scopes by tenant_id, and checks errors in RoteadoresPage", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/RoteadoresPage.tsx"),
      "utf8"
    );
    expect(src).toContain("handleConfirmSave");
    expect(src).toContain("delKnowErr");
    expect(src).toContain("insKnowErr");
    expect(src).toContain("delSkillErr");
    expect(src).toContain("insSkillErr");
    expect(src).toContain(".eq('tenant_id', currentTenant.id)");
    expect(src).toContain("Prompt de introdução e identidade do agente");
    expect(src).toContain("setEditingTab('horarios')");
    expect(src).toContain("webhook_url");
  });

  it("wires InboxPage to render authenticated media proxy for photos/audio and upload/record media", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx"),
      "utf8"
    );
    expect(src).toContain("/api/inbox/media/${msg.id}");
    expect(src).toContain("<audio");
    expect(src).toContain("controls");
    expect(src).toContain("/api/inbox/send-media");
    expect(src).toContain("MediaRecorder");
    expect(src).toContain("lightboxUrl");
  });

  it("keeps media proxy route multi-tenant safe and Cloudflare Workers compatible", () => {
    const mediaRoute = fs.readFileSync(
      path.resolve("src/app/api/inbox/media/[messageId]/route.ts"),
      "utf8"
    );
    expect(mediaRoute).toContain("assertPinnedWahaUrl");
    expect(mediaRoute).toContain('redirect: "manual"');
    expect(mediaRoute).not.toContain('redirect: "error"');
    expect(mediaRoute).toContain("storage://inbox-media/");
    expect(mediaRoute).toContain("tenant_members");

    const sendRoute = fs.readFileSync(
      path.resolve("src/app/api/inbox/send-media/route.ts"),
      "utf8"
    );
    expect(sendRoute).toContain('redirect: "manual"');
    expect(sendRoute).not.toContain('redirect: "error"');
    expect(sendRoute).toContain("/api/sendImage");
    expect(sendRoute).toContain("/api/sendVoice");
    expect(sendRoute).toContain("inbox-media");
  });

  it("persists structured definicao and executes flows via /api/flows/execute in FluxosPage", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/FluxosPage.tsx"),
      "utf8"
    );
    expect(src).toContain("definicao: defJson");
    expect(src).toContain("/api/flows/execute");
    expect(src).toContain("pipeline_stages");
    expect(src).toContain("Testar fluxo");
    expect(src).toContain("Executar agora");
  });

  it("fixes the 400 error on BillingPage by selecting monthly_price instead of price_monthly", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/BillingPage.tsx"),
      "utf8"
    );
    expect(src).toContain("monthly_price");
    expect(src).not.toContain("price_monthly");
  });

  it("injects multi-tenant identity, knowledge, skills, horarios, and active flows in n8n-crm-bridge", () => {
    const src = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts"),
      "utf8"
    );
    expect(src).toContain("agent_knowledge");
    expect(src).toContain("agent_skills");
    expect(src).toContain("automation_flows");
    expect(src).toContain("evaluateAgentHours");
    expect(src).toContain("IDENTIDADE OBRIGATÓRIA DO AGENTE");
    expect(src).toContain("waha_session_name.eq.");
    expect(src).toContain("identityFingerprint");
  });

  it("updates CSP for media playback and microphone recording in src/proxy.ts", () => {
    const src = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    expect(src).toContain("media-src 'self' blob: data:");
    expect(src).toContain("microphone=(self)");
  });
});
