import { readServerEnv } from "@/lib/env";
import { buildWhiteEmailHtml, escapeEmailHtml } from "@/lib/email/light-template";

const DEFAULT_N8N_NOTIFY_URL =
  "https://n8n-flowik-n8nrunnerpostgresollama-e64a7a-189-11-190-147.sslip.io/webhook/flowik-demo-affiliate-notify";
const DEFAULT_WAHA_BASE_URL = "https://waha.189-11-190-147.sslip.io";
const DEFAULT_OWNER_WHATSAPP = "5541987850821@c.us";
const DEFAULT_SUPPORT_EMAIL = "support@flowik.online";

export type OwnerAlertEvent =
  | "demo_booking"
  | "demo_lead_welcome"
  | "affiliate_commission"
  | "plan_purchase_welcome"
  | "plan_purchase_owner_alert";

export function normalizeWhatsAppChatId(rawPhone: string): string | null {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  // Auto-prepend Brazil country code 55 for 10/11-digit local numbers
  const intl = digits.length <= 11 ? `55${digits}` : digits;
  return `${intl}@c.us`;
}

async function sendViaSupabaseBridgeWaha(params: {
  session: string;
  chatId: string;
  text: string;
}): Promise<boolean> {
  const supabaseUrl = (
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    readServerEnv("SUPABASE_URL") ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const serviceRoleKey = (readServerEnv("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const bridgeSecret = (readServerEnv("N8N_BRIDGE_SECRET") || "").trim();
  if (!supabaseUrl || (!serviceRoleKey && !bridgeSecret)) return false;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (serviceRoleKey) headers["Authorization"] = `Bearer ${serviceRoleKey}`;
  if (bridgeSecret) headers["x-flowik-bridge-secret"] = bridgeSecret;

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/n8n-crm-bridge`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: "send_waha_text",
        session: params.session,
        chatId: params.chatId,
        text: params.text,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function dispatchWhatsAppAlert(params: {
  event: OwnerAlertEvent;
  toChatId: string;
  sessionName?: string | null;
  data: Record<string, unknown>;
  fallbackText: string;
  message?: string;
}): Promise<{ delivered: boolean; channel: "waha_direct" | "waha_bridge" | "n8n" | "none" }> {
  const ownerSession = (
    params.sessionName ||
    readServerEnv("FLOWIK_OWNER_WAHA_SESSION") ||
    "default"
  ).trim();
  const textToSend = params.message || params.fallbackText;

  // 1) Direct WAHA call from server runtime when WAHA_API_KEY is available
  const wahaBase = (
    readServerEnv("WAHA_BASE_URL") ||
    readServerEnv("WAHA_API_URL") ||
    DEFAULT_WAHA_BASE_URL
  )
    .trim()
    .replace(/\/+$/, "");
  const wahaKey = (readServerEnv("WAHA_API_KEY") || "").trim();
  const cfId = (readServerEnv("CF_ACCESS_CLIENT_ID") || "").trim();
  const cfSecret = (readServerEnv("CF_ACCESS_CLIENT_SECRET") || "").trim();

  if (wahaBase && wahaKey && ownerSession) {
    const digits = params.toChatId.split("@")[0].replace(/\D/g, "");
    const candidates = [params.toChatId];
    if (digits.startsWith("55") && digits.length === 13 && digits[4] === "9") {
      candidates.push(`${digits.slice(0, 4)}${digits.slice(5)}@c.us`);
    }
    for (const chatId of candidates) {
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "X-Api-Key": wahaKey,
        };
        if (cfId && cfSecret) {
          headers["CF-Access-Client-Id"] = cfId;
          headers["CF-Access-Client-Secret"] = cfSecret;
        }
        const res = await fetch(`${wahaBase}/api/sendText`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            session: ownerSession,
            chatId,
            text: textToSend,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          return { delivered: true, channel: "waha_direct" };
        }
      } catch {
        // Continue to next candidate / bridge fallback
      }
    }
  }

  // 2) Supabase n8n-crm-bridge fallback (holds WAHA_BASE_URL + WAHA_API_KEY in Edge Secrets)
  if (ownerSession) {
    const sentViaBridge = await sendViaSupabaseBridgeWaha({
      session: ownerSession,
      chatId: params.toChatId,
      text: textToSend,
    });
    if (sentViaBridge) {
      return { delivered: true, channel: "waha_bridge" };
    }
  }

  // 3) Optional n8n notification webhook fallback
  const n8nUrl = (
    readServerEnv("N8N_DEMO_NOTIFY_WEBHOOK_URL") ||
    (readServerEnv("N8N_WEBHOOK_BASE_URL")
      ? `${readServerEnv("N8N_WEBHOOK_BASE_URL")!.replace(/\/+$/, "")}/webhook/flowik-demo-affiliate-notify`
      : "") ||
    DEFAULT_N8N_NOTIFY_URL
  ).trim();

  if (n8nUrl && /^https?:\/\//i.test(n8nUrl)) {
    try {
      const res = await fetch(n8nUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event: params.event,
          to: params.toChatId,
          session: ownerSession,
          data: params.data,
          message: textToSend,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        return { delivered: true, channel: "n8n" };
      }
    } catch {
      // Non-fatal
    }
  }

  return { delivered: false, channel: "none" };
}

export async function notifyOwnerViaN8nOrWaha(params: {
  event: "demo_booking" | "affiliate_commission";
  data: Record<string, unknown>;
  sessionName?: string | null;
  message?: string;
}): Promise<{ delivered: boolean; channel: "waha_direct" | "waha_bridge" | "n8n" | "none" }> {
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
          params.data.google_meet_link
            ? `Reunião (Meet): ${String(params.data.google_meet_link)}`
            : params.data.google_event_link
              ? `Agenda: ${String(params.data.google_event_link)}`
              : "",
        ]
          .filter(Boolean)
          .join("\n")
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
    sessionName: params.sessionName,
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
  meetingLink?: string | null;
  painPoint?: string | null;
  sessionName?: string | null;
  customText?: string;
}): Promise<{
  delivered: boolean;
  channel: "waha_direct" | "waha_bridge" | "n8n" | "none";
  messageText: string;
}> {
  const firstName = params.name.trim().split(/\s+/)[0] || "olá";
  const defaultText = [
    `Olá, ${firstName}! Seja muito bem-vindo(a) à Flowik CRM!`,
    "",
    "Sua demonstração/assessoria está confirmada para:",
    `• Empresa: ${params.companyName}`,
    `• Data e horário: ${params.scheduledLabel}`,
    params.meetingLink ? `• Link da reunião: ${params.meetingLink}` : "",
    "",
    params.painPoint
      ? `Já vi aqui que seu foco principal é "${params.painPoint}". Enquanto nosso horário chega, posso te ajudar com alguma dúvida ou já ir adiantando os detalhes por aqui?`
      : "Enquanto o horário da reunião chega, pode responder por aqui se tiver qualquer dúvida que já vou te ajudando!",
  ]
    .filter((line, idx, arr) => !(line === "" && (idx === 0 || arr[idx - 1] === "")))
    .join("\n");

  const messageText = params.customText?.trim() || defaultText;
  const chatId = normalizeWhatsAppChatId(params.leadPhone);
  if (!chatId) {
    return { delivered: false, channel: "none", messageText };
  }

  const res = await dispatchWhatsAppAlert({
    event: "demo_lead_welcome",
    toChatId: chatId,
    sessionName: params.sessionName,
    data: {
      name: params.name,
      company_name: params.companyName,
      scheduled_label: params.scheduledLabel,
      meeting_link: params.meetingLink || null,
    },
    fallbackText: messageText,
    message: messageText,
  });

  return { ...res, messageText };
}

export async function sendPlanPurchaseWhatsAppCongratulations(params: {
  buyerPhone: string;
  buyerName?: string | null;
  planName: string;
  billingIntervalLabel: string;
  amountFormatted?: string | null;
  sessionName?: string | null;
}): Promise<{
  delivered: boolean;
  channel: "waha_direct" | "waha_bridge" | "n8n" | "none";
  messageText: string;
}> {
  const firstName = params.buyerName?.trim().split(/\s+/)[0] || "parceiro(a)";
  const messageText = [
    `Parabéns, ${firstName}! Seja muito bem-vindo(a) oficialmente ao Flowik CRM!`,
    "",
    "Recebemos a confirmação do seu pagamento via Stripe:",
    `• Plano: ${params.planName} (${params.billingIntervalLabel})`,
    params.amountFormatted ? `• Valor confirmado: ${params.amountFormatted}` : "",
    "",
    "Todos os módulos do seu plano já estão liberados no seu painel. Se quiser ajuda na configuração inicial, é só responder esta mensagem por aqui!",
  ]
    .filter((line, idx, arr) => !(line === "" && (idx === 0 || arr[idx - 1] === "")))
    .join("\n");

  const chatId = normalizeWhatsAppChatId(params.buyerPhone);
  if (!chatId) {
    return { delivered: false, channel: "none", messageText };
  }

  const res = await dispatchWhatsAppAlert({
    event: "plan_purchase_welcome",
    toChatId: chatId,
    sessionName: params.sessionName,
    data: {
      buyer_name: params.buyerName || null,
      plan_name: params.planName,
      billing_interval: params.billingIntervalLabel,
      amount_formatted: params.amountFormatted || null,
    },
    fallbackText: messageText,
    message: messageText,
  });

  return { ...res, messageText };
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
