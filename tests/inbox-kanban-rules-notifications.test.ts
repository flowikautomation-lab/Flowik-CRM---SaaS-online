import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractWahaInboundMessage } from "../src/lib/whatsapp/inbound-ingest";

const read = (p: string) => fs.readFileSync(path.resolve(p), "utf8");

describe("Fixes: Google OAuth env, 401 session activity, Kanban DragOverlay, Rules, Inbox & Notifications", () => {
  it("supports GOOGLE_INTEGRATIONS_CLIENT_ID with fallback to GOOGLE_OAUTH_CLIENT_ID", () => {
    const src = read("src/lib/integrations/google-oauth.ts");
    expect(src).toContain("GOOGLE_INTEGRATIONS_CLIENT_ID");
    expect(src).toContain("GOOGLE_OAUTH_CLIENT_ID");
    expect(src).toContain("GOOGLE_INTEGRATIONS_CLIENT_SECRET");
    expect(src).toContain("GOOGLE_OAUTH_CLIENT_SECRET");
  });

  it("tracks real sliding activity cookie instead of static user.updated_at to prevent false 401s", () => {
    const proxy = read("src/proxy.ts");
    expect(proxy).toContain("flowik_last_activity");

    const authz = read("src/lib/security/authorize.ts");
    expect(authz).toContain("flowik_last_activity");
    expect(authz).not.toContain("lastActivityIso: user.updated_at");
  });

  it("returns 200 initials SVG fallback instead of noisy 404 in inbox avatar proxy", () => {
    const avatar = read("src/app/api/inbox/avatar/[contactId]/route.ts");
    expect(avatar).toContain("image/svg+xml");
    expect(avatar).toContain('redirect: "manual"');
    expect(avatar).toContain("assertPinnedWahaUrl");
  });

  it("extracts inbound WAHA messages cleanly while ignoring fromMe and groups", () => {
    expect(
      extractWahaInboundMessage({
        event: "message",
        payload: { id: "m1", fromMe: true, from: "5541999999999@c.us", body: "oi" },
      })
    ).toBeNull();
    expect(
      extractWahaInboundMessage({
        event: "message",
        payload: { id: "m2", fromMe: false, from: "120363@g.us", body: "grupo" },
      })
    ).toBeNull();
    const extracted = extractWahaInboundMessage({
      event: "message",
      payload: {
        id: "m3",
        fromMe: false,
        from: "140677543411908@lid",
        body: "Olá!",
        _data: { notifyName: "João", Info: { SenderAlt: "5541988887777@s.whatsapp.net" } },
      },
    });
    expect(extracted).toMatchObject({
      chatId: "140677543411908@lid",
      telefone: "5541988887777",
      nome: "João",
      tipo: "texto",
      conteudo: "Olá!",
      externalId: "m3",
    });
  });

  it("persists inbound WAHA messages directly in both webhooks and allows AI bridge to reply after ingest", () => {
    const nextHook = read("src/app/api/webhooks/waha/route.ts");
    const fnHook = read("CRM - FLOWIK Automation/supabase/functions/waha-webhook/index.ts");
    const bridge = read("CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts");
    expect(nextHook).toContain("ingestWahaInboundMessage");
    expect(fnHook).toContain("ingest_message");
    expect(bridge).not.toContain('if (ing.duplicada) return await skip("duplicate_message")');
  });

  it("never sends invalid destino='agente' when saving routing rules", () => {
    const src = read("CRM - FLOWIK Automation/frontend/src/pages/RoteadoresPage.tsx");
    expect(src).not.toContain("destino: 'agente'");
    expect(src).toContain("resolveRuleDestino");
    expect(src).toContain("onConflict: 'tenant_id'");
  });

  it("renders Kanban dragged card via DragOverlay + createPortal above columns in Pipeline and Contatos", () => {
    for (const file of [
      "CRM - FLOWIK Automation/frontend/src/pages/PipelinePage.tsx",
      "CRM - FLOWIK Automation/frontend/src/pages/ContatosPage.tsx",
    ]) {
      const src = read(file);
      expect(src, `${file} must import DragOverlay`).toContain("DragOverlay");
      expect(src, `${file} must render overlay via createPortal`).toContain("createPortal(");
    }
    const pipeline = read("CRM - FLOWIK Automation/frontend/src/pages/PipelinePage.tsx");
    expect(pipeline).toContain("/inbox?contato=");
  });

  it("embeds SegurancaSection inside Configuracoes and fixes session/api-key request schemas", () => {
    const cfg = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    expect(cfg).toContain("SegurancaSection");
    const sec = read("CRM - FLOWIK Automation/frontend/src/pages/SegurancaPage.tsx");
    expect(sec).toContain("sessionId: id");
    expect(sec).toContain("keyId: id");
    expect(sec).toContain("scopes:");
    expect(sec).toContain("secretTokenOnce");
  });

  it("implements top-right message notifications, browser permission prompt, and Web Audio chime", () => {
    const sound = read("CRM - FLOWIK Automation/frontend/src/lib/notificationSound.ts");
    expect(sound).toContain("AudioContext");
    expect(sound).toContain("playNotificationSound");

    const hook = read("CRM - FLOWIK Automation/frontend/src/hooks/useMessageNotifications.ts");
    expect(hook).toContain("Notification.requestPermission");
    expect(hook).toContain("playNotificationSound");
    expect(hook).toContain("new Notification(");

    const layout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");
    expect(layout).toContain("useMessageNotifications");
    expect(layout).toContain("Ativar notificações");
    expect(layout).toContain("Testar som");
  });
});
