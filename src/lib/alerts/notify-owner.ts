import { readServerEnv } from "@/lib/env";

const DEFAULT_N8N_NOTIFY_URL =
  "https://n8n-flowik-n8nrunnerpostgresollama-e64a7a-189-11-190-147.sslip.io/webhook/flowik-demo-affiliate-notify";
const DEFAULT_OWNER_WHATSAPP = "5541987850821@c.us";

export type OwnerAlertEvent = "demo_booking" | "affiliate_commission";

export async function notifyOwnerViaN8nOrWaha(params: {
  event: OwnerAlertEvent;
  data: Record<string, unknown>;
  message?: string;
}): Promise<{ delivered: boolean; channel: "n8n" | "waha_fallback" | "none" }> {
  const n8nUrl = (
    readServerEnv("N8N_DEMO_NOTIFY_WEBHOOK_URL") ||
    (readServerEnv("N8N_WEBHOOK_BASE_URL")
      ? `${readServerEnv("N8N_WEBHOOK_BASE_URL")!.replace(/\/+$/, "")}/webhook/flowik-demo-affiliate-notify`
      : "") ||
    DEFAULT_N8N_NOTIFY_URL
  ).trim();

  const ownerChatId = (
    readServerEnv("FLOWIK_OWNER_WHATSAPP_CHAT_ID") || DEFAULT_OWNER_WHATSAPP
  ).trim();
  const ownerSession = (readServerEnv("FLOWIK_OWNER_WAHA_SESSION") || "default").trim();

  const payload = {
    event: params.event,
    to: ownerChatId,
    session: ownerSession,
    data: params.data,
    ...(params.message ? { message: params.message } : {}),
  };

  // 1) Primary path: n8n published workflow 5JVfF2w4ZB8gw86j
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

  // 2) Fallback: direct WAHA API call if configured in server env
  const wahaBase = (readServerEnv("WAHA_API_URL") || "").trim().replace(/\/+$/, "");
  const wahaKey = (readServerEnv("WAHA_API_KEY") || "").trim();
  if (!wahaBase || !wahaKey) {
    return { delivered: false, channel: "none" };
  }

  const text =
    params.message ||
    (params.event === "demo_booking"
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
          `Plano: ${String(params.data.plan_slug || "-")}`,
          `Comissão: ${(Number(params.data.commission_amount_cents || 0) / 100).toFixed(2)}`,
        ].join("\n"));

  try {
    const res = await fetch(`${wahaBase}/api/sendText`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": wahaKey,
      },
      body: JSON.stringify({
        session: ownerSession,
        chatId: ownerChatId,
        text,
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
