import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

const DEFAULT_N8N_NOTIFY_URL =
  "https://n8n-flowik-n8nrunnerpostgresollama-e64a7a-189-11-190-147.sslip.io/webhook/flowik-demo-affiliate-notify";
const DEFAULT_OWNER_WHATSAPP = "5541987850821@c.us";
const DEFAULT_SUPPORT_EMAIL = "support@flowik.online";

export type OwnerAlertEvent = "demo_booking" | "demo_lead_welcome" | "affiliate_commission";

export function normalizeWhatsAppChatId(rawPhone: string): string | null {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  // Auto-prepend Brazil country code 55 for 10/11-digit local numbers
  const intl = digits.length <= 11 ? `55${digits}` : digits;
  return `${intl}@c.us`;
}

async function dispatchWhatsAppAlert(params: {
  event: OwnerAlertEvent;
  toChatId: string;
  data: Record<string, unknown>;
  fallbackText: string;
  message?: string;
}): Promise<{ delivered: boolean; channel: "n8n" | "waha_fallback" | "none" }> {
  const n8nUrl = (
    readServerEnv("N8N_DEMO_NOTIFY_WEBHOOK_URL") ||
    (readServerEnv("N8N_WEBHOOK_BASE_URL")
      ? `${readServerEnv("N8N_WEBHOOK_BASE_URL")!.replace(/\/+$/, "")}/webhook/flowik-demo-affiliate-notify`
      : "") ||
    DEFAULT_N8N_NOTIFY_URL
  ).trim();

  const ownerSession = (readServerEnv("FLOWIK_OWNER_WAHA_SESSION") || "default").trim();

  const payload = {
    event: params.event,
    to: params.toChatId,
    session: ownerSession,
    data: params.data,
    ...(params.message ? { message: params.message } : {}),
  };

  if (n8nUrl && /^https?:\/\//i.test(n8nUrl)) {
    try {
      const res = await fetch(n8nUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return { delivered: true, channel: "n8n" };
      }
    } catch {
      // Fall through to direct WAHA fallback
    }
  }

  const wahaBase = (readServerEnv("WAHA_API_URL") || "").trim().replace(/\/+$/, "");
  const wahaKey = (readServerEnv("WAHA_API_KEY") || "").trim();
  if (!wahaBase || !wahaKey) {
    return { delivered: false, channel: "none" };
  }

  try {
    const res = await fetch(`${wahaBase}/api/sendText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": wahaKey,
      },
      body: JSON.stringify({
        session: ownerSession,
        chatId: params.toChatId,
        text: params.message || params.fallbackText,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      return { delivered: true, channel: "waha_fallback" };
    }
  } catch {
    // Non-fatal
  }

  return { delivered: false, channel: "none" };
}

export async function notifyOwnerViaN8nOrWaha(params: {
  event: "demo_booking" | "affiliate_commission";
  data: Record<string, unknown>;
  message?: string;
}): Promise<{ delivered: boolean; channel: "n8n" | "waha_fallback" | "none" }> {
  const ownerChatId = (
    readServerEnv("FLOWIK_OWNER_WHATSAPP_CHAT_ID") || DEFAULT_OWNER_WHATSAPP
  ).trim();

  const fallbackText =
    params.event === "demo_booking"
      ? [
          "Novo agendamento Flowik CRM",
          `Nome: ${String(params.data.name || "-")}`,
          `WhatsApp: ${String(params.data.phone || "-")}`,
          `Empresa: ${String(params.data.company_name || "-")}`,
          `Nicho: ${String(params.data.niche || "-")}`,
          `Data/Horário: ${String(params.data.scheduled_label || params.data.scheduled_start || "-")}`,
        ].join("\n")
      : [
          "Nova comissão de Associado Flowik!",
          `Código: ${String(params.data.referral_code || "-")}`,
          `Nível: ${Number(params.data.tier) === 2 ? "Nível 2 (5%)" : "Nível 1 (20%)"}`,
          `Plano: ${String(params.data.plan_slug || "-")}`,
          `Comissão: ${(Number(params.data.commission_amount_cents || 0) / 100).toFixed(2)}`,
        ].join("\n");

  return dispatchWhatsAppAlert({
    event: params.event,
    toChatId: ownerChatId,
    data: params.data,
    fallbackText,
    message: params.message,
  });
}

export async function sendLeadWhatsAppWelcomeViaN8nOrWaha(params: {
  leadPhone: string;
  name: string;
  companyName: string;
  scheduledLabel: string;
}): Promise<{ delivered: boolean; channel: "n8n" | "waha_fallback" | "none" }> {
  const chatId = normalizeWhatsAppChatId(params.leadPhone);
  if (!chatId) return { delivered: false, channel: "none" };

  const firstName = params.name.trim().split(/\s+/)[0] || "olá";
  const fallbackText = [
    `Olá, ${firstName}! Seja bem-vindo(a) à Flowik CRM!`,
    "",
    "Recebemos seu agendamento de demonstração com sucesso:",
    `Empresa: ${params.companyName}`,
    `Data/Horário: ${params.scheduledLabel}`,
    "",
    "Um dos nossos assessores de atendimento entrará em contato com você por aqui em até 12h para confirmar todos os detalhes da reunião.",
  ].join("\n");

  return dispatchWhatsAppAlert({
    event: "demo_lead_welcome",
    toChatId: chatId,
    data: {
      name: params.name,
      company_name: params.companyName,
      scheduled_label: params.scheduledLabel,
    },
    fallbackText,
  });
}

export async function sendDemoBookingEmailToSupport(params: {
  source: string;
  name: string;
  phone: string;
  email?: string | null;
  companyName: string;
  role: string;
  niche: string;
  painPoint: string;
  scheduledLabel: string;
  googleEventLink?: string | null;
}): Promise<boolean> {
  const apiKey = readServerEnv("RESEND_API_KEY") || readServerEnv("EMAIL_PROVIDER_API_KEY");
  if (!apiKey) return false;

  const from =
    readServerEnv("EMAIL_FROM_ADDRESS") || "Flowik CRM <noreply@flowik.online>";
  const to = (readServerEnv("FLOWIK_DEMO_ALERT_EMAIL") || DEFAULT_SUPPORT_EMAIL).trim();
  const sourceLabel =
    params.source === "crm_advisory_promo"
      ? "Assessoria Gratuita (CRM)"
      : "Landing Page (Flowy AI)";

  const rows: Array<[string, string]> = [
    ["Origem", sourceLabel],
    ["Nome", params.name],
    ["WhatsApp", params.phone],
    ["E-mail", params.email || "Não informado"],
    ["Empresa", params.companyName],
    ["Função", params.role],
    ["Nicho", params.niche],
    ["Dor principal", params.painPoint],
    ["Data/Horário", params.scheduledLabel],
  ];

  const tableHtml = rows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;font-weight:600;color:#0F172A;width:140px;">${escapeEmailHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #E2E8F0;color:#334155;">${escapeEmailHtml(val)}</td></tr>`
    )
    .join("");

  const html = buildWhiteEmailHtml({
    eyebrow: "Flowik CRM · Novo Agendamento",
    title: `Demonstração agendada — ${escapeEmailHtml(params.companyName)}`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:1.6;">
        Um novo lead solicitou demonstração pelo assistente <strong>Flowy AI</strong>. Confira os detalhes abaixo:
      </p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #E2E8F0;border-radius:10px;overflow:hidden;font-size:13px;">
        ${tableHtml}
      </table>
      ${
        params.googleEventLink
          ? `<p style="margin:18px 0 0;font-size:13px;"><a href="${escapeEmailHtml(params.googleEventLink)}" style="color:#2563EB;font-weight:600;">Abrir evento no Google Calendar →</a></p>`
          : ""
      }`,
    footerNote: "Você também pode acompanhar este agendamento em Admin → Demonstrações.",
  });

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Nova demonstração agendada: ${params.companyName} (${params.scheduledLabel})`,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
