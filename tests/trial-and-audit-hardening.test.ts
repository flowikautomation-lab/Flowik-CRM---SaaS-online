import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateIntegrationAccess } from "../config/access";
import { TRIAL_LIMITS, getEffectiveWorkspaceLimits } from "../config/plans";

describe("Trial Enforcement, 503 Prevention, and Audio/Avatar Audit Hardening", () => {
  it("enforces strict 3-day trial limits including 50 WhatsApp messages", () => {
    expect(TRIAL_LIMITS.durationDays).toBe(3);
    expect(TRIAL_LIMITS.maxLeads).toBe(50);
    expect(TRIAL_LIMITS.maxAiCredits).toBe(50);
    expect(TRIAL_LIMITS.maxWhatsappMessages).toBe(50);
    expect(TRIAL_LIMITS.maxWhatsappNumbers).toBe(1);

    const eff = getEffectiveWorkspaceLimits({ planSlug: "professional", isTrialing: true });
    expect(eff.maxLeadsPerMonth).toBe(50);
    expect(eff.aiCreditsMonthly).toBe(50);
    expect(eff.maxWhatsappMessages).toBe(50);
    expect(eff.maxWhatsappNumbers).toBe(1);
    expect(eff.automationsEnabled).toBe(false);
    expect(eff.customStages).toBe(false);
    expect(eff.maxRpm).toBe(10);
  });

  it("allows WhatsApp, Google Calendar, Google Sheets, and Webhooks during trial and blocks remaining integrations server-side", () => {
    for (const ch of [
      "whatsapp_waha",
      "whatsapp_meta",
      "google_calendar",
      "google_sheets",
      "webhooks",
    ] as const) {
      const allowed = evaluateIntegrationAccess({
        planSlug: "start",
        role: "owner",
        channel: ch,
        isMutation: true,
        isTrial: true,
      });
      expect(allowed.allowed).toBe(true);
    }

    for (const ch of [
      "notion",
      "telegram",
      "instagram_direct",
      "facebook_messenger",
    ] as const) {
      const blocked = evaluateIntegrationAccess({
        planSlug: "business",
        role: "owner",
        channel: ch,
        isMutation: true,
        isTrial: true,
      });
      expect(blocked.allowed).toBe(false);
      expect(blocked.httpStatus).toBe(403);
      expect(blocked.code).toBe("plan_required");
    }
  });

  it("includes static build-inlined NEXT_PUBLIC_SUPABASE_* fallbacks to avoid Cloudflare 503s", () => {
    const adminSrc = fs.readFileSync(path.resolve("src/lib/supabase/admin.ts"), "utf8");
    const serverSrc = fs.readFileSync(path.resolve("src/lib/supabase/server.ts"), "utf8");
    const proxySrc = fs.readFileSync(path.resolve("src/proxy.ts"), "utf8");
    const fwdSrc = fs.readFileSync(path.resolve("src/lib/whatsapp/webhook-forwarder.ts"), "utf8");

    expect(adminSrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_URL");
    expect(serverSrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_URL");
    expect(serverSrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(proxySrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_URL");
    expect(proxySrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(fwdSrc).toContain("process.env.NEXT_PUBLIC_SUPABASE_URL");
  });

  it("enforces trial UX caps and upgrade routing in Consumo, Integracoes, LockedPageGate, and TrialBanner", () => {
    const consumoSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/ConsumoPage.tsx"),
      "utf8"
    );
    const integracoesSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx"),
      "utf8"
    );
    const gateSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/access/LockedPageGate.tsx"),
      "utf8"
    );
    const bannerSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/access/TrialBanner.tsx"),
      "utf8"
    );

    expect(consumoSrc).toContain("useAccess");
    expect(consumoSrc).toContain("isTrial ? 50");
    expect(consumoSrc).toContain("Trial Gratuito (3 dias)");

    expect(integracoesSrc).toContain("app.id === 'whatsapp'");
    expect(integracoesSrc).toContain("/configuracoes?tab=billing");
    expect(integracoesSrc).not.toContain("/configuracoes?tab=plano");

    expect(gateSrc).toContain("/configuracoes?tab=billing");
    expect(gateSrc).toContain("Assinar plano e desbloquear");
    expect(gateSrc).not.toContain("navigate('/billing')");

    expect(bannerSrc).toContain("/configuracoes?tab=billing");
    expect(bannerSrc).not.toContain("navigate('/billing')");
  });

  it("handles WORKING/connected status, audio convert:true, Content-Length, and trial cap in Inbox media APIs", () => {
    const avatarSrc = fs.readFileSync(
      path.resolve("src/app/api/inbox/avatar/[contactId]/route.ts"),
      "utf8"
    );
    const mediaSrc = fs.readFileSync(
      path.resolve("src/app/api/inbox/media/[messageId]/route.ts"),
      "utf8"
    );
    const sendMediaSrc = fs.readFileSync(
      path.resolve("src/app/api/inbox/send-media/route.ts"),
      "utf8"
    );
    const wahaSendSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/waha-send/index.ts"),
      "utf8"
    );

    expect(avatarSrc).toContain("connection_status.eq.connected,status.eq.WORKING");
    expect(mediaSrc).toContain('"Content-Length": String(buffer.byteLength)');
    expect(sendMediaSrc).toContain("connection_status.eq.connected,status.eq.WORKING");
    expect(sendMediaSrc).toContain("convert: true");
    expect(sendMediaSrc).toContain("trial_quota_exceeded");
    expect(wahaSendSrc).toContain("trial_quota_exceeded");
    expect(wahaSendSrc).toContain("connection_status.eq.connected,status.eq.WORKING");
  });
});
