import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  detectImplicitHandoffFromText,
  isUninformedContactOrNumber,
  isVerificationCodeOrSystemMessage,
} from "@/lib/whatsapp/inbound-safety";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Testimonials branding, founder Mateus H. Costa & real client portraits", () => {
  it("replaces all Nexa mentions with Flowik CRM and renders Mateus H. Costa + 6 real portraits", () => {
    const src = read("src/components/landing/TestimonialsSection.tsx");
    expect(src).not.toMatch(/nexa/i);
    expect(src).toContain("Mateus H. Costa");
    expect(src).toContain("Founder • Flowik CRM");
    expect(src).toContain("/images/founder-mateus.webp");
    expect(fs.existsSync(path.join(root, "public/images/founder-mateus.webp"))).toBe(true);

    for (const file of [
      "juliana.webp",
      "mateo.webp",
      "camila.webp",
      "lucas.webp",
      "mariana.webp",
      "diego.webp",
    ]) {
      expect(fs.existsSync(path.join(root, "public/images/testimonials", file))).toBe(true);
      expect(src).toContain(`/images/testimonials/${file}`);
    }
  });
});

describe("WhatsApp AI safety guards & guaranteed handoff pause", () => {
  it("blocks 'não informado', empty phones, and Meta verification system numbers", () => {
    expect(
      isUninformedContactOrNumber({ contactName: "não informado", phone: "5541999998888" })
    ).toBe(true);
    expect(
      isUninformedContactOrNumber({ pushName: "nao informado", phone: "5541999998888" })
    ).toBe(true);
    expect(isUninformedContactOrNumber({ phone: "447710173736" })).toBe(true);
    expect(isUninformedContactOrNumber({ phone: "", chatId: "" })).toBe(true);
    expect(
      isUninformedContactOrNumber({ contactName: "Maria Silva", phone: "5541999998888" })
    ).toBe(false);
  });

  it("blocks OTP/verification codes and Meta business association messages", () => {
    expect(
      isVerificationCodeOrSystemMessage("50459 é o teu código do Instagram. Não o partilhes.")
    ).toBe(true);
    expect(
      isVerificationCodeOrSystemMessage(
        "A tua conta do WhatsApp foi associada com sucesso ao teu perfil do Instagram e adicionada ao portefólio de negócios Flowik Automation."
      )
    ).toBe(true);
    expect(isVerificationCodeOrSystemMessage("Your verification code is 849201")).toBe(true);
    expect(
      isVerificationCodeOrSystemMessage("Oi, quero saber o preço do plano de R$ 825 por mês.")
    ).toBe(false);
  });

  it("detects implicit handoff and bot loops to pause AI automatically", () => {
    expect(
      detectImplicitHandoffFromText("Vou transferir você para um atendente humano agora.").shouldPause
    ).toBe(true);
    expect(
      detectImplicitHandoffFromText("Parece que houve uma confusão de sistemas por aqui.").shouldPause
    ).toBe(true);
    expect(
      detectImplicitHandoffFromText(
        "Como posso ajudar?",
        "Olá! Notei que você enviou uma mensagem automática referente a outra plataforma."
      ).shouldPause
    ).toBe(true);
    expect(
      detectImplicitHandoffFromText("Nosso plano Start custa R$ 825 por mês.").shouldPause
    ).toBe(false);
  });

  it("wires safety guards and handoff pause into WAHA webhook, fallback, and both handlers.ts copies", () => {
    expect(read("src/app/api/webhooks/waha/route.ts")).toContain("waha_unsafe_or_otp_ai_skipped");
    const fallback = read("src/lib/whatsapp/ai-fallback.ts");
    expect(fallback).toContain("uninformed_contact_blocked");
    expect(fallback).toContain("verification_code_blocked");
    expect(fallback).toContain("ia_pausada = true");
    for (const rel of [
      "supabase/functions/n8n-crm-bridge/handlers.ts",
      "CRM - FLOWIK Automation/supabase/functions/n8n-crm-bridge/handlers.ts",
    ]) {
      const code = read(rel);
      expect(code).toContain('return await skip("uninformed_contact_blocked")');
      expect(code).toContain('return await skip("verification_code_blocked")');
      expect(code).toContain("const implicitHandoff = detectImplicitHandoffFromText(");
      expect(code).toContain("const effectiveHandoff = resolvedHandoff;");
    }
  });
});

describe("Tráfego & Funil lead creation, WAHA outreach, and Pipeline rich drawer", () => {
  it("removes invalid contacts columns from auto-outreach and events route", () => {
    const outreach = read("src/lib/offers/auto-outreach.ts");
    expect(outreach).toContain("export async function ensureOfferLeadContact");
    expect(outreach).toContain('canal: "Tráfego & Funil"');
    expect(outreach).toContain('lead_temperature: "quente"');
    expect(outreach).toContain("connection_status.eq.connected");
    expect(outreach).not.toContain('origem: "meta_ads_oferta"');
    expect(outreach).not.toContain('temperatura: "quente"');
    expect(outreach).not.toMatch(/\n\s+email:\s*input\.leadEmail/);

    const events = read("src/app/api/offers/events/route.ts");
    expect(events).toContain("ensureOfferLeadContact");
    expect(events).not.toContain('.ilike("email", leadEmail)');
  });

  it("displays AI summary, notes, last message, and AI status in Pipeline side drawer", () => {
    const pipeline = read("CRM - FLOWIK Automation/frontend/src/pages/PipelinePage.tsx");
    expect(pipeline).toContain("intent_summary");
    expect(pipeline).toContain("Resumo da IA");
    expect(pipeline).toContain("Nota / Anotações internas");
    expect(pipeline).toContain("editLeadNotes");
    expect(pipeline).toContain("ultima_msg_preview");
    expect(pipeline).toContain("ia_pausada");
  });
});
