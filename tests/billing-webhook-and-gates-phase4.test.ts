import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Fase 4 — Multi-gateway billing Edge Functions & realtime trial gates UI", () => {
  it("implements billing-webhook with generic HMAC-SHA256 adapter, Stripe adapter, idempotency and all 5 transitions", () => {
    const webhook = readFileSync(path.resolve("supabase/functions/billing-webhook/index.ts"), "utf-8");
    const generic = readFileSync(
      path.resolve("supabase/functions/billing-webhook/adapters/generic.ts"),
      "utf-8"
    );
    const stripe = readFileSync(
      path.resolve("supabase/functions/billing-webhook/adapters/stripe.ts"),
      "utf-8"
    );

    expect(generic).toContain("BILLING_WEBHOOK_SIG_HEADER");
    expect(generic).toContain("BILLING_WEBHOOK_SECRET");
    expect(generic).toContain("HMAC");
    expect(generic).toContain("status: 401");

    expect(stripe).toContain("stripe-signature");
    expect(stripe).toContain("MAX_REPLAY_AGE_SECONDS = 300");
    expect(stripe).toContain("status: 401");

    expect(webhook).toContain("billing_events");
    expect(webhook).toContain("23505");
    expect(webhook).toContain("duplicate: true");
    expect(webhook).toContain("pagamento_aprovado");
    expect(webhook).toContain("assinatura_ativada");
    expect(webhook).toContain("renovacao");
    expect(webhook).toContain("pagamento_atrasado");
    expect(webhook).toContain("cancelamento");
    expect(webhook).toContain("reembolso");
    expect(webhook).toContain("chargeback");
  });

  it("protects billing-checkout (owner/admin) and admin-set-subscription (super admin + audit)", () => {
    const checkout = readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/billing-checkout/index.ts"),
      "utf-8"
    );
    expect(checkout).toContain("roles: ['owner', 'admin']");
    expect(checkout).toContain("tenant_id");

    const adminSub = readFileSync(
      path.resolve("CRM - FLOWIK Automation/supabase/functions/admin-set-subscription/index.ts"),
      "utf-8"
    );
    expect(adminSub).toContain("is_super_admin");
    expect(adminSub).toContain("billing_events");
    expect(adminSub).toContain("admin_manual");
  });

  it("wires realtime AccessProvider, TrialBanner, TrialExpiredScreen and Framer Motion LockedPageGate", () => {
    const accessCtx = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/contexts/AccessContext.tsx"),
      "utf-8"
    );
    expect(accessCtx).toContain("get_access_state");
    expect(accessCtx).toContain("refetchOnWindowFocus: true");
    expect(accessCtx).toContain("table: 'subscriptions'");

    const gate = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/access/LockedPageGate.tsx"),
      "utf-8"
    );
    expect(gate).toContain("framer-motion");
    expect(gate).toContain("useReducedMotion");
    expect(gate).toContain("backdrop-blur-[8px]");
    expect(gate).toContain("Assinar plano e desbloquear");
    expect(gate).toContain("Voltar ao Dashboard");

    const banner = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/access/TrialBanner.tsx"),
      "utf-8"
    );
    expect(banner).toContain("flowik:trial-banner-dismissed");
    expect(banner).toContain("Seu trial termina em");

    const expired = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/components/access/TrialExpiredScreen.tsx"),
      "utf-8"
    );
    expect(expired).toContain("Seu período de teste terminou");
    expect(expired).toContain("/api/billing/checkout");

    const app = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/App.tsx"),
      "utf-8"
    );
    expect(app).toContain("<AccessProvider>");
    expect(app).toContain('<RequirePage slug="funil">');
    expect(app).toContain('<Route path="/produtos" element={<Navigate to="/roteadores?tab=produtos" replace />} />');
    expect(app).toContain('<RequirePage slug="agenda">');
  });
});
