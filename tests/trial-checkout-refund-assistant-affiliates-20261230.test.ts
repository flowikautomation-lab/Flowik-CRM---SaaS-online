import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { ASSISTANT_WEEKLY_CHAR_LIMITS } from "../config/plans";
import {
  AFFILIATE_COMMISSION_MAX_MONTHS,
  AFFILIATE_TERMS_TEXT,
  calculateCappedCommissionBaseCents,
  calculateCommissionCents,
} from "@/lib/affiliates/commission";
import {
  expandBrazilianPhoneVariants,
  isSuperAdminWhatsAppSender,
} from "@/lib/whatsapp/super-admin-sender";
import type { SupabaseClient } from "@supabase/supabase-js";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Trial quota 500, unlocked Flowy AI & Funil, seamless blur", () => {
  it("sets trial assistant quota to 500 in config/plans.ts and migration 0004", () => {
    expect(ASSISTANT_WEEKLY_CHAR_LIMITS.trial).toBe(500);
    const sql = read(
      "supabase/migrations/202612300004_trial_assistant_500_funnel_unlock_and_affiliate_cap.sql"
    );
    expect(sql).toContain("slug IN ('assistente', 'funil')");
    expect(sql).toContain("v_chars_limit := 500;");
  });

  it("unlocks assistente and funil during trial in AccessContext and caps ConsumoPage at 500", () => {
    const access = read(
      "CRM - FLOWIK Automation/frontend/src/contexts/AccessContext.tsx"
    );
    expect(access).toContain("slug === 'assistente' || slug === 'funil'");

    const consumo = read(
      "CRM - FLOWIK Automation/frontend/src/pages/ConsumoPage.tsx"
    );
    expect(consumo).toContain("Math.min(500, Math.max(1, assistantUsage.chars_limit))");
    expect(consumo).toContain("chars_limit: 500");
  });

  it("blends locked page blur smoothly into TrialBanner using theme tokens", () => {
    const reqPage = read(
      "CRM - FLOWIK Automation/frontend/src/components/access/RequirePage.tsx"
    );
    const gate = read(
      "CRM - FLOWIK Automation/frontend/src/components/access/LockedPageGate.tsx"
    );
    expect(reqPage).toContain("linear-gradient(to bottom, transparent 0%, black 64px, black 100%)");
    expect(gate).toContain("backdrop-blur-[10px]");
    expect(gate).toContain("var(--crm-surface)");
  });
});

describe("Trial barrier preventing AI handoff cards in activities", () => {
  it("guards both n8n-crm-bridge handlers.ts copies and proposals API on trial", () => {
    for (const rel of [
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts",
      "supabase/functions/n8n-crm-bridge/handlers.ts",
    ]) {
      const code = read(rel);
      expect(code).toContain("async function isTenantOnTrial(");
      expect(code).toContain("[RESTRIÇÃO DE PERÍODO TRIAL]");
      expect(code).toContain("if (!tenantIsTrial && effectiveHandoff && orgId && !proposalAccepted)");
      expect(code).toContain("if (!tenantIsTrial && proposalAccepted && orgId)");
    }

    const proposals = read("src/app/api/proposals/route.ts");
    expect(proposals).toContain("if (!isTrialWorkspace)");
  });
});

describe("Flowy AI chat bug fix and responsive animations", () => {
  it("removes conflicting repeat Infinity exit animation that prevented thread from mounting", () => {
    const page = read(
      "CRM - FLOWIK Automation/frontend/src/pages/OSIntelligencePage.tsx"
    );
    expect(page).not.toContain("exit={{ x: -120, y: 60, scale: 0.45, opacity: 0.25 }}");
    expect(page).not.toContain('<AnimatePresence mode="wait" initial={false}>');
    expect(page).toContain("y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }");
    expect(page).toContain("chars_limit: 500");
  });
});

describe("Custom checkout light mode + grid (logged-in only) and 12x BRL installments", () => {
  it("applies onboarding grid light mode only when logged in or from=app", () => {
    const checkout = read("src/components/billing/CustomCheckoutView.tsx");
    expect(checkout).toContain("onboarding-root");
    expect(checkout).toContain("onboarding-grid-backdrop");
    expect(checkout).toContain("FLOWIK_STRIPE_LIGHT_APPEARANCE");
    expect(checkout).toContain('searchParams.get("from") === "app"');
    expect(checkout).toContain("ou em até 12x de");

    const cfg = read("CRM - FLOWIK Automation/frontend/src/pages/ConfiguracoesPage.tsx");
    expect(cfg).toContain("&from=app");

    const pricing = read("src/components/landing/PricingSection.tsx");
    expect(pricing).toContain("ou em até 12x de");
  });

  it("supports BRL upfront 12x installments with recurring fallback in subscription-intent", () => {
    const intent = read("src/app/api/billing/subscription-intent/route.ts");
    expect(intent).toContain("installments: {");
    expect(intent).toContain("installments_upfront");
    expect(intent).toContain("installmentsFallback = true");
  });
});

describe("Stripe webhooks, post-payment Resend & WhatsApp notifications, and refund fixes", () => {
  it("handles payment_intent.succeeded, charge.refunded, billing_events audit, and notifications in webhook", () => {
    const wh = read("src/app/api/webhooks/stripe/route.ts");
    expect(wh).toContain('"payment_intent.succeeded"');
    expect(wh).toContain('"charge.refunded"');
    expect(wh).toContain("recordBillingEventAudit");
    expect(wh).toContain("dispatchPostPaymentNotifications");
    expect(wh).toContain("cancelPendingAffiliateCommissionsForOrg");

    const confirm = read("src/app/api/billing/confirm-subscription/route.ts");
    expect(confirm).toContain("paymentIntentId");
    expect(confirm).not.toContain('sub.status === "trialing" ||');
  });

  it("portals refund modal to document.body and fixes affiliate cancellation & org sync on backend", () => {
    const card = read("CRM - FLOWIK Automation/frontend/src/components/billing/Refund7DaysCard.tsx");
    expect(card).toContain("createPortal(");
    expect(card).toContain("document.body");
    expect(card).toContain("x-organization-id");

    const api = read("src/app/api/billing/refund/route.ts");
    expect(api).toContain('expand: ["data.payments"]');
    expect(api).toContain('"affiliate_referrals"');
    expect(api).toContain('status: "cancelled"');
    expect(api).not.toContain('.eq("referred_organization_id", authz.ctx.organizationId)\n      .eq("status", "pending")');
  });
});

describe("Affiliates 20% of 4 monthly installments rule, UI clarity & larger mascot", () => {
  it("caps commission base at 4 monthly installments (never entire annual/biennial sale)", () => {
    expect(AFFILIATE_COMMISSION_MAX_MONTHS).toBe(4);
    expect(AFFILIATE_TERMS_TEXT).toContain("4 mensalidades");

    // Start annual R$ 8.250 -> capped at 4 * R$ 825 = R$ 3.300 -> 20% = R$ 660
    const startCap = calculateCappedCommissionBaseCents({
      planSlug: "start",
      currency: "BRL",
      saleAmountCents: 825000,
    });
    expect(startCap).toBe(330000);
    expect(calculateCommissionCents(startCap, 2000)).toBe(66000);

    // Professional biennial R$ 52.690 -> capped at 4 * R$ 2.745 = R$ 10.980 -> 20% = R$ 2.196
    const proCap = calculateCappedCommissionBaseCents({
      planSlug: "professional",
      currency: "BRL",
      saleAmountCents: 5269000,
    });
    expect(proCap).toBe(1098000);
    expect(calculateCommissionCents(proCap, 2000)).toBe(219600);

    // Business annual R$ 60.500 -> capped at 4 * R$ 6.050 = R$ 24.200 -> 20% = R$ 4.840
    const bizCap = calculateCappedCommissionBaseCents({
      planSlug: "business",
      currency: "BRL",
      saleAmountCents: 6050000,
    });
    expect(bizCap).toBe(2420000);
    expect(calculateCommissionCents(bizCap, 2000)).toBe(484000);

    // Already paid 4 monthly installments -> 0 remaining cap
    const exhausted = calculateCappedCommissionBaseCents({
      planSlug: "start",
      currency: "BRL",
      saleAmountCents: 82500,
      previousPaidBaseCents: 330000,
    });
    expect(exhausted).toBe(0);
  });

  it("shows enlarged mascot, 4-monthly rule, real R$ payouts and keeps public page constraints", () => {
    const crmPage = read("CRM - FLOWIK Automation/frontend/src/pages/AssociadosPage.tsx");
    expect(crmPage).toContain("w-44 h-44 sm:w-52 sm:h-52");
    expect(crmPage).toContain("Quanto você ganha por venda (20% de 4 mensalidades)");
    expect(crmPage).toContain("Total ganho (R$)");
    expect(crmPage).toContain("Você ganhou (R$)");

    const pub = read("src/components/landing/AssociatesPageView.tsx");
    expect(pub).toContain("20% de 4 mensalidades");
    expect(pub).toContain("R$ 660");
    expect(pub).toContain("R$ 2.196");
    expect(pub).toContain("R$ 4.840");
    expect(pub).not.toContain("Lei nº");
    expect(pub).not.toContain("LGPD");
    // Plaque images exist and are rendered in the cards
    for (const file of [
      "placa-silver-25.webp",
      "placa-gold-50.webp",
      "placa-black-diamond-100.webp",
    ]) {
      expect(fs.existsSync(path.join(root, "public/images/placas", file))).toBe(true);
      expect(pub).toContain(`/images/placas/${file}`);
    }
    // Parenthetical disclaimers live ONLY in FAQS, not in hero/steps/cards
    const faqIdx = pub.indexOf("const FAQS = [");
    const heroIdx = pub.indexOf("export function AssociatesPageView()");
    const beforeFaq = pub.slice(0, faqIdx);
    const afterHero = pub.slice(heroIdx);
    const faqSection = pub.slice(faqIdx, heroIdx);
    expect(beforeFaq).not.toContain("não sobre o valor inteiro");
    expect(beforeFaq).not.toContain("limitado a 4 mensalidades");
    expect(afterHero).not.toContain("não sobre o valor inteiro");
    expect(afterHero).not.toContain("também limitado a 4 mensalidades");
    expect(faqSection).toContain("e não 20% do valor total de um contrato anual ou bienal");
    expect(faqSection).toContain("também limitado a 4 mensalidades");
  });
});

describe("Follow-up refinements: Associados copy, AI formatting, loose mascot, meeting link, Super Admin guard", () => {
  it("cleans Associados header copy and removes base totals (R$ 3.300 etc.) from cards", () => {
    const crmPage = read("CRM - FLOWIK Automation/frontend/src/pages/AssociadosPage.tsx");
    expect(crmPage).not.toContain("(não do valor total anual/bienal)");
    expect(crmPage).not.toContain("R$ 3.300");
    expect(crmPage).not.toContain("R$ 10.980");
    expect(crmPage).not.toContain("R$ 24.200");
    expect(crmPage).toContain("<strong>{rate1Pct}% do valor de 4 mensalidades</strong> e <strong>+{rate2Pct}%</strong> nas vendas da sua rede.");
  });

  it("formats Assistente Flowik cleanly without em-dashes, excess emojis, or circle around mascot", () => {
    const ui = read("CRM - FLOWIK Automation/frontend/src/pages/OSIntelligencePage.tsx");
    expect(ui).toContain("sanitizeAssistantDisplayText");
    expect(ui).not.toContain("rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border)] flex items-center justify-center p-0.5 mt-0.5 overflow-hidden");
    expect(ui).toContain('width={40}');
    expect(ui).toContain('w-10 h-10 sm:w-11 sm:h-11 object-contain');

    const fn = read("CRM - FLOWIK Automation/supabase/functions/crm-ai-assistant/index.ts");
    expect(fn).toContain("NÃO use travessões (— ou –) nem linhas divisórias (---)");
    expect(fn).toContain("NÃO use emojis decorativos");
  });

  it("always generates an effective meeting/calendar link for demo booking confirmations", () => {
    const route = read("src/app/api/public/demo-booking/route.ts");
    expect(route).toContain("buildGoogleCalendarTemplateLink");
    expect(route).toContain("effectiveMeetingLink");
    expect(route).toContain("meetingLink: effectiveMeetingLink");
  });

  it("recognizes ONLY Super Admin WhatsApp numbers across BR 12/13-digit variants and skips AI auto-reply", async () => {
    const variants13 = expandBrazilianPhoneVariants("5541987850821@c.us");
    expect(variants13).toContain("5541987850821");
    expect(variants13).toContain("554187850821");

    const mockAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({ limit: async () => ({ data: [] }) }),
          in: () => ({ limit: async () => ({ data: [] }) }),
        }),
      }),
      auth: { admin: { getUserById: async () => ({ data: { user: null } }) } },
    } as unknown as SupabaseClient;

    expect(await isSuperAdminWhatsAppSender(mockAdmin, ["5541987850821@c.us"])).toBe(true);
    expect(await isSuperAdminWhatsAppSender(mockAdmin, ["554187850821@c.us"])).toBe(true);
    expect(await isSuperAdminWhatsAppSender(mockAdmin, ["5511999998888@c.us"])).toBe(false);

    const wahaRoute = read("src/app/api/webhooks/waha/route.ts");
    expect(wahaRoute).toContain("waha_super_admin_sender_ai_skipped");
    const fallback = read("src/lib/whatsapp/ai-fallback.ts");
    expect(fallback).toContain("super_admin_sender");
    for (const rel of [
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts",
      "supabase/functions/n8n-crm-bridge/handlers.ts",
    ]) {
      expect(read(rel)).toContain('return await skip("super_admin_sender")');
    }
  });
});

describe("Inbox clean header and contact archiving", () => {
  it("adds arquivado/arquivado_em migration and updates InboxPage cleanly", () => {
    const sql = read("supabase/migrations/202612300005_contacts_archive_support.sql");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS arquivado boolean NOT NULL DEFAULT false");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS arquivado_em timestamptz");

    const inbox = read("CRM - FLOWIK Automation/frontend/src/pages/InboxPage.tsx");
    expect(inbox).not.toContain("{selectedContact.empresa ? <span>{selectedContact.empresa} ·</span> : null}");
    expect(inbox).toContain("filterMode === 'arquivadas'");
    expect(inbox).toContain("handleToggleArchive");
    expect(inbox).toContain("ArchiveRestore");
    expect(inbox).toContain("Vendo arquivadas");
    expect(inbox).toContain("Nenhuma conversa arquivada");
    expect(inbox).toContain("CnpjEnrichRow");
    // SensitiveValue stays inside "Dados do contato" right panel
    expect(inbox).toContain("<SensitiveValue value={selectedContact.telefone || selectedContact.chat_id} />");
  });
});

describe("Plaque zoom modal, varied AI mascots, and About storytelling", () => {
  it("adds transparent eye zoom button and Escape-closable lightbox modal on AssociatesPageView", () => {
    const pub = read("src/components/landing/AssociatesPageView.tsx");
    expect(pub).toContain("previewPlaque");
    expect(pub).toContain("<Eye className=\"w-4 h-4\" />");
    expect(pub).toContain('e.key === "Escape"');
    expect(pub).toContain("setPreviewPlaque(null)");
    expect(pub).toContain("Ampliar imagem da");
  });

  it("uses varied Flowy AI mascots on AiCrmPageView including flowy-acai without duplicating flowy-success", () => {
    const ai = read("src/components/landing/AiCrmPageView.tsx");
    for (const img of [
      "flowy-acai.png",
      "flowy-ai-glasses.png",
      "flowy-coffee.png",
      "flowy-tablet.png",
      "flowy-books-wave.png",
    ]) {
      expect(fs.existsSync(path.join(root, "public/images/flowy", img))).toBe(true);
      expect(ai).toContain(`/images/flowy/${img}`);
    }
    expect(ai).not.toContain("/images/flowy/flowy-success.png");
  });

  it("updates AboutPageView with team storytelling replacing conventional chatbots and subtle Flowik Automation link", () => {
    const about = read("src/components/landing/AboutPageView.tsx");
    expect(about).toContain("chatbot convencional");
    expect(about).toContain("Agente de IA");
    expect(about).toContain("Flowik Automation");
    expect(about).toContain('href="https://flowik.com.br"');
    expect(about).not.toContain("Tenho interesse");
  });
});

describe("Flowy AI voice transcription fallback and monthly quota accounting", () => {
  it("checks and deducts monthly quota and delegates to crm-ai-assistant when Cloudflare keys are absent", () => {
    const api = read("src/app/api/assistant/transcribe/route.ts");
    expect(api).toContain('supabase.rpc("get_ai_monthly_usage"');
    expect(api).toContain('admin.rpc("consume_ai_monthly_quota"');
    expect(api).toContain("/functions/v1/crm-ai-assistant");
    expect(api).toContain('action: "transcribe_audio"');

    const fn = read("CRM - FLOWIK Automation/supabase/functions/crm-ai-assistant/index.ts");
    expect(fn).toContain("if (actionType === 'transcribe_audio')");
    expect(fn).toContain("transcribeAudioWithProvider");
    expect(fn).toContain("userClient.rpc('get_ai_monthly_usage'");
    expect(fn).toContain("admin.rpc('consume_ai_monthly_quota'");

    const ui = read("CRM - FLOWIK Automation/frontend/src/pages/OSIntelligencePage.tsx");
    expect(ui).toContain("if (json.usage)");
    expect(ui).toContain("setDraft(json.text)");
  });
});
