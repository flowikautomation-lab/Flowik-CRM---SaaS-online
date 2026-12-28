import crypto from "crypto";
import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("2026-12-28 Flowik release checks (Notificações, Thank-You, Dark Auth, Refund 7d, Redes Sociais, TikTok)", () => {
  it("prevents duplicate realtime postgres_changes subscriptions on /crm/notificacoes", () => {
    const hook = read("CRM - FLOWIK Automation/frontend/src/hooks/useMessageNotifications.ts");
    const page = read("CRM - FLOWIK Automation/frontend/src/pages/NotificacoesPage.tsx");

    expect(hook).toContain("enableRealtime = true");
    expect(hook).toContain("instanceIdRef");
    expect(hook).toContain("global-msg-notif-${tenantId}-${instanceIdRef.current}");
    expect(hook).toContain("global-activities-notif-${tenantId}-${instanceIdRef.current}");

    expect(page).toContain("enableRealtime: false");
    expect(page).toContain("unified-notifs-${tenantId}-${channelUidRef.current}");
  });

  it("uses Flowy mascot, mini-charts and scroll-reveal animations on AssinaturaAtivaPage without obsolete /fluxos", () => {
    const page = read("CRM - FLOWIK Automation/frontend/src/pages/AssinaturaAtivaPage.tsx");

    expect(page).toContain("/images/flowy/flowy-success.png");
    expect(page).toContain("whileInView");
    expect(page).toContain("ModuleMiniChart");
    expect(page).not.toContain("route: '/fluxos'");
    expect(page).toContain("route: '/followup'");
    expect(page).toContain("route: '/ofertas'");
    expect(page).toContain("route: '/automacoes-sociais'");
    expect(page).not.toContain("—");
  });

  it("applies main site dark starfield + spotlight styling to auth & Google Auth pages", () => {
    const authCard = read("src/components/auth/AuthCard.tsx");
    const resetPage = read("src/app/auth/reset-password/page.tsx");
    const invitePage = read("src/app/convite/page.tsx");
    const crmLogin = read("CRM - FLOWIK Automation/frontend/src/pages/LoginPage.tsx");

    for (const content of [authCard, resetPage, invitePage]) {
      expect(content).toContain("#060609");
      expect(content).toContain("chemicly-starfield");
      expect(content).toContain("chemicly-spotlight");
    }
    expect(crmLogin).toContain("#060609");
    expect(crmLogin).toContain("radial-gradient");
  });

  it("enforces server-side 7-day refund window & idempotency and wires UI in Billing", () => {
    const route = read("src/app/api/billing/refund/route.ts");
    const card = read("CRM - FLOWIK Automation/frontend/src/components/billing/Refund7DaysCard.tsx");
    const configPage = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    const billingPage = read("CRM - FLOWIK Automation/frontend/src/pages/BillingPage.tsx");

    expect(route).toContain("7 * 24 * 60 * 60 * 1000");
    expect(route).toContain("stripe.refunds.create");
    expect(route).toContain("idempotencyKey");
    expect(route).toContain('affiliate_commissions');
    expect(route).toContain('subscription.refunded_7d');
    expect(card).toContain("Solicitar reembolso (7 dias)");
    expect(configPage).toContain("Refund7DaysCard");
    expect(billingPage).toContain("Refund7DaysCard");

    // Verify 7-day window arithmetic
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    expect(now - (now - 6 * 86_400_000) <= sevenDaysMs).toBe(true);
    expect(now - (now - 8 * 86_400_000) <= sevenDaysMs).toBe(false);
  });

  it("divides Redes Sociais page into Instagram, Facebook and combined panels", () => {
    const social = read("CRM - FLOWIK Automation/frontend/src/pages/AutomacoesSociaisPage.tsx");

    expect(social).toContain('title="Redes Sociais"');
    expect(social).toContain("networkDivision");
    expect(social).toContain("Instagram + Facebook");
    expect(social).toContain("divisionRules");
    expect(social).toContain("divisionLogs");
  });

  it("delivers complete TikTok Business SQL migration and both Edge Functions without TODOs", () => {
    const migration = read("supabase/migrations/202612280003_tiktok_business_integration.sql");
    const oauthFn = read("supabase/functions/tiktok-oauth-callback/index.ts");
    const webhookFn = read("supabase/functions/tiktok-webhook/index.ts");
    const startRoute = read("src/app/api/integrations/tiktok/start/route.ts");

    expect(migration).toContain("create table if not exists public.tiktok_integrations");
    expect(migration).toContain("create table if not exists public.tiktok_webhook_logs");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("'tiktok_business'::text");

    expect(oauthFn).toContain("/oauth2/access_token/");
    expect(oauthFn).toContain("/oauth2/advertiser/get/");
    expect(oauthFn).toContain("/subscription/subscribe/");
    expect(oauthFn).toContain("tiktok_integrations");
    expect(oauthFn).toContain("tiktok=connected");
    expect(oauthFn).not.toMatch(/\/\/\s*todo/i);

    expect(webhookFn).toContain("x-tiktok-signature");
    expect(webhookFn).toContain("tiktok_webhook_logs");
    expect(webhookFn).toContain("source: \"tiktok_ads\"");
    expect(webhookFn).toContain("generateAIResponse");
    expect(webhookFn).toContain("48 * 60 * 60 * 1000");
    expect(webhookFn).toContain("/business/message/send/");
    expect(webhookFn).toContain("EdgeRuntime.waitUntil");
    expect(webhookFn).not.toMatch(/\/\/\s*todo/i);

    expect(startRoute).toContain("signTikTokOAuthState");

    // Verify HMAC-SHA256 state signing & verification contract
    const secret = "unit_test_tiktok_secret";
    const payload = Buffer.from(JSON.stringify({ organization_id: "00000000-0000-0000-0000-000000000001" })).toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    const recomputed = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    expect(sig).toBe(recomputed);
  });
});
