import crypto from "crypto";
import { z } from "zod";
import { decryptField, encryptField } from "@/lib/security/crypto";
import { assertSafeExternalUrl } from "@/lib/security/validation";

export const CHANNEL_KEYS = [
  "whatsapp_waha",
  "whatsapp_meta",
  "instagram_direct",
  "facebook_messenger",
  "meta_ads",
  "tiktok_business",
  "google_calendar",
  "google_sheets",
  "google_business",
  "custom_email",
  "notion",
  "webhooks",
  "telegram",
  "olx",
  "webmotors",
] as const;

export type ChannelKey = (typeof CHANNEL_KEYS)[number];
export type ChannelStatus = "connected" | "disconnected" | "error";

export interface ChannelMeta {
  key: ChannelKey;
  group:
    | "whatsapp"
    | "instagram"
    | "facebook"
    | "meta_ads"
    | "tiktok_business"
    | "google_calendar"
    | "google_sheets"
    | "google_business"
    | "custom_email"
    | "notion"
    | "webhooks"
    | "telegram"
    | "olx"
    | "webmotors";
  label: string;
  providerLabel: string;
  supportsMetaChallenge: boolean;
}

export const CHANNEL_CATALOG: Record<ChannelKey, ChannelMeta> = {
  whatsapp_waha: {
    key: "whatsapp_waha",
    group: "whatsapp",
    label: "WhatsApp (WAHA)",
    providerLabel: "Instância WAHA própria",
    supportsMetaChallenge: false,
  },
  whatsapp_meta: {
    key: "whatsapp_meta",
    group: "whatsapp",
    label: "WhatsApp Cloud API",
    providerLabel: "API Oficial da Meta",
    supportsMetaChallenge: true,
  },
  instagram_direct: {
    key: "instagram_direct",
    group: "instagram",
    label: "Instagram Direct",
    providerLabel: "Meta Graph API",
    supportsMetaChallenge: true,
  },
  facebook_messenger: {
    key: "facebook_messenger",
    group: "facebook",
    label: "Facebook Messenger",
    providerLabel: "Meta Graph API",
    supportsMetaChallenge: true,
  },
  meta_ads: {
    key: "meta_ads",
    group: "meta_ads",
    label: "Meta Ads",
    providerLabel: "Meta Marketing API v21.0",
    supportsMetaChallenge: false,
  },
  tiktok_business: {
    key: "tiktok_business",
    group: "tiktok_business",
    label: "TikTok for Business",
    providerLabel: "TikTok Business API v1.3 (Lead Ads & DMs)",
    supportsMetaChallenge: false,
  },
  google_calendar: {
    key: "google_calendar",
    group: "google_calendar",
    label: "Google Calendar",
    providerLabel: "Google Calendar API v3",
    supportsMetaChallenge: false,
  },
  google_sheets: {
    key: "google_sheets",
    group: "google_sheets",
    label: "Google Sheets",
    providerLabel: "Google Sheets API v4",
    supportsMetaChallenge: false,
  },
  google_business: {
    key: "google_business",
    group: "google_business",
    label: "Google Meu Negócio",
    providerLabel: "Google Business Profile API",
    supportsMetaChallenge: false,
  },
  custom_email: {
    key: "custom_email",
    group: "webhooks",
    label: "E-mail Personalizado",
    providerLabel: "Resend / SMTP Domínio Próprio",
    supportsMetaChallenge: false,
  },
  notion: {
    key: "notion",
    group: "notion",
    label: "Notion",
    providerLabel: "Notion API (2022-06-28)",
    supportsMetaChallenge: false,
  },
  webhooks: {
    key: "webhooks",
    group: "webhooks",
    label: "Webhooks",
    providerLabel: "HTTP HTTPS + HMAC-SHA256",
    supportsMetaChallenge: false,
  },
  telegram: {
    key: "telegram",
    group: "telegram",
    label: "Telegram",
    providerLabel: "Telegram Bot API",
    supportsMetaChallenge: false,
  },
  olx: {
    key: "olx",
    group: "olx",
    label: "OLX",
    providerLabel: "API OLX & Webhook de Leads",
    supportsMetaChallenge: false,
  },
  webmotors: {
    key: "webmotors",
    group: "webmotors",
    label: "Webmotors",
    providerLabel: "API Webmotors & Webhook",
    supportsMetaChallenge: false,
  },
};

export const CHANNEL_SECRET_FIELDS: Record<ChannelKey, readonly string[]> = {
  whatsapp_waha: ["apiKey"],
  whatsapp_meta: ["accessToken", "appSecret"],
  instagram_direct: ["accessToken", "appSecret"],
  facebook_messenger: ["pageAccessToken", "appSecret"],
  meta_ads: ["accessToken", "appSecret"],
  tiktok_business: ["accessToken", "refreshToken"],
  google_calendar: ["accessToken"],
  google_sheets: ["accessToken"],
  google_business: ["accessToken"],
  custom_email: ["apiKey", "smtpPassword"],
  notion: ["integrationToken"],
  webhooks: ["signingSecret"],
  telegram: ["botToken", "webhookSecret"],
  olx: ["accessToken", "webhookSecret"],
  webmotors: ["apiKey", "webhookSecret"],
};

const safeHttpsUrl = z
  .string()
  .trim()
  .url("Informe uma URL HTTPS válida.")
  .refine((value) => {
    try {
      assertSafeExternalUrl(value);
      return true;
    } catch {
      return false;
    }
  }, "A URL precisa usar HTTPS público e não pode apontar para IPs privados ou localhost.");

export const whatsappWahaSchema = z.object({
  instanceUrl: safeHttpsUrl,
  sessionName: z.string().trim().min(1, "Informe o nome da sessão WAHA.").max(128),
  apiKey: z.string().trim().min(1).max(512).optional(),
});

export const whatsappMetaSchema = z.object({
  phoneNumberId: z.string().trim().min(5, "Informe o Phone Number ID.").max(64),
  wabaId: z.string().trim().min(5, "Informe o WABA ID.").max(64),
  accessToken: z.string().trim().min(10).max(2048).optional(),
  appSecret: z.string().trim().min(8).max(512).optional(),
});

export const instagramDirectSchema = z.object({
  igAccountId: z.string().trim().min(5, "Informe o Instagram Business Account ID.").max(64),
  pageId: z.string().trim().max(64).optional(),
  accessToken: z.string().trim().min(10).max(2048).optional(),
  appSecret: z.string().trim().min(8).max(512).optional(),
});

export const facebookMessengerSchema = z.object({
  pageId: z.string().trim().min(5, "Informe o Page ID.").max(64),
  pageAccessToken: z.string().trim().min(10).max(2048).optional(),
  appSecret: z.string().trim().min(8).max(512).optional(),
});

export const metaAdsSchema = z.object({
  adAccountId: z.string().trim().min(3, "Informe o Ad Account ID (ex: act_123456).").max(64),
  accessToken: z.string().trim().min(10).max(2048).optional(),
  appSecret: z.string().trim().min(8).max(512).optional(),
});

export const tiktokBusinessSchema = z.object({
  tiktokBusinessId: z.string().trim().min(2).max(128).optional(),
  accessToken: z.string().trim().min(10).max(2048).optional(),
  refreshToken: z.string().trim().min(10).max(2048).optional(),
});

export const googleCalendarSchema = z.object({
  calendarId: z.string().trim().min(1).max(256).default("primary"),
  accessToken: z.string().trim().min(10).max(4096).optional(),
});

export const googleSheetsSchema = z.object({
  spreadsheetId: z.string().trim().min(10, "Informe o Spreadsheet ID do Google Sheets.").max(256),
  sheetName: z.string().trim().max(128).optional(),
  accessToken: z.string().trim().min(10).max(4096).optional(),
});

export const googleBusinessSchema = z.object({
  accountName: z.string().trim().max(256).optional(),
  locationName: z.string().trim().max(256).optional(),
  accessToken: z.string().trim().min(10).max(4096).optional(),
});

export const customEmailSchema = z.object({
  domainName: z.string().trim().min(3).max(255),
  fromEmail: z.string().trim().email(),
  fromName: z.string().trim().min(1).max(160),
  apiKey: z.string().trim().min(8).max(512).optional(),
  smtpPassword: z.string().trim().min(4).max(512).optional(),
});

export const notionSchema = z.object({
  databaseId: z.string().trim().max(128).optional(),
  integrationToken: z.string().trim().min(10).max(1024).optional(),
});

export const webhooksSchema = z.object({
  endpointUrl: safeHttpsUrl,
  events: z
    .string()
    .trim()
    .max(512)
    .default("lead.created,message.received,stage.changed"),
  signingSecret: z.string().trim().min(8).max(512).optional(),
});

export const telegramSchema = z.object({
  botToken: z.string().trim().min(15).max(256).optional(),
  webhookSecret: z.string().trim().min(8).max(256).optional(),
});

export const olxSchema = z.object({
  apiBaseUrl: safeHttpsUrl.default("https://apps.olx.com.br"),
  clientId: z.string().trim().min(2, "Informe o Client ID da OLX.").max(256),
  accountId: z.string().trim().max(128).optional(),
  accessToken: z.string().trim().min(8).max(2048).optional(),
  webhookSecret: z.string().trim().min(6).max(512).optional(),
});

export const webmotorsSchema = z.object({
  apiBaseUrl: safeHttpsUrl.default("https://portal.webmotors.com.br"),
  dealerId: z.string().trim().min(1, "Informe o Dealer ID (Loja) da Webmotors.").max(128),
  apiKey: z.string().trim().min(8).max(2048).optional(),
  webhookSecret: z.string().trim().min(6).max(512).optional(),
});

export const CHANNEL_SAVE_REQUEST_SCHEMA = z.object({
  channel: z.enum(CHANNEL_KEYS),
  syncEnabled: z.boolean().optional().default(true),
  validateNow: z.boolean().optional().default(true),
  config: z.record(z.string(), z.unknown()),
});

export const CHANNEL_TEST_REQUEST_SCHEMA = z.object({
  channel: z.enum(CHANNEL_KEYS),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const CHANNEL_TOGGLE_REQUEST_SCHEMA = z.object({
  channel: z.enum(CHANNEL_KEYS),
  syncEnabled: z.boolean(),
});

export function parseChannelConfig(
  channel: ChannelKey,
  rawConfig: Record<string, unknown>
): { publicConfig: Record<string, string>; secrets: Record<string, string> } {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawConfig)) {
    if (typeof v === "string" && v.trim() === "") continue;
    cleaned[k] = v;
  }

  let parsed: Record<string, unknown>;
  switch (channel) {
    case "whatsapp_waha":
      parsed = whatsappWahaSchema.parse(cleaned);
      break;
    case "whatsapp_meta":
      parsed = whatsappMetaSchema.parse(cleaned);
      break;
    case "instagram_direct":
      parsed = instagramDirectSchema.parse(cleaned);
      break;
    case "facebook_messenger":
      parsed = facebookMessengerSchema.parse(cleaned);
      break;
    case "meta_ads":
      parsed = metaAdsSchema.parse(cleaned);
      break;
    case "tiktok_business":
      parsed = tiktokBusinessSchema.parse(cleaned);
      break;
    case "google_calendar":
      parsed = googleCalendarSchema.parse(cleaned);
      break;
    case "google_sheets":
      parsed = googleSheetsSchema.parse(cleaned);
      break;
    case "google_business":
      parsed = googleBusinessSchema.parse(cleaned);
      break;
    case "custom_email":
      parsed = customEmailSchema.parse(cleaned);
      break;
    case "notion":
      parsed = notionSchema.parse(cleaned);
      break;
    case "webhooks":
      parsed = webhooksSchema.parse(cleaned);
      break;
    case "telegram":
      parsed = telegramSchema.parse(cleaned);
      break;
    case "olx":
      parsed = olxSchema.parse(cleaned);
      break;
    case "webmotors":
      parsed = webmotorsSchema.parse(cleaned);
      break;
  }

  const secretKeys = new Set(CHANNEL_SECRET_FIELDS[channel]);
  const publicConfig: Record<string, string> = {};
  const secrets: Record<string, string> = {};

  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v !== "string" || v.length === 0) continue;
    if (secretKeys.has(k)) {
      secrets[k] = v;
    } else {
      publicConfig[k] = v;
    }
  }

  return { publicConfig, secrets };
}

export function maskSecretValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return "";
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export function buildMaskedSecrets(secrets: Record<string, string>): Record<string, string> {
  const masked: Record<string, string> = {};
  for (const [k, v] of Object.entries(secrets)) {
    if (v && v.trim().length > 0) {
      masked[k] = maskSecretValue(v);
    }
  }
  return masked;
}

export function encryptChannelSecrets(
  organizationId: string,
  channel: ChannelKey,
  secrets: Record<string, string>
): string {
  return encryptField(JSON.stringify(secrets), `${organizationId}:${channel}`);
}

export function decryptChannelSecrets(
  organizationId: string,
  channel: ChannelKey,
  envelope: string | null | undefined
): Record<string, string> {
  if (!envelope) return {};
  const json = decryptField(envelope, `${organizationId}:${channel}`);
  const parsed = JSON.parse(json) as unknown;
  if (!parsed || typeof parsed !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export interface LiveTestResult {
  ok: boolean;
  status: ChannelStatus;
  httpStatus?: number;
  identity?: Record<string, string>;
  error?: string;
  testedAt: string;
}

async function safeReadJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const data = (await res.json()) as unknown;
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function extractApiError(data: Record<string, unknown> | null, fallback: string): string {
  if (!data) return fallback;
  const nestedErr = data.error;
  if (typeof nestedErr === "string" && nestedErr) return nestedErr;
  if (nestedErr && typeof nestedErr === "object") {
    const msg = (nestedErr as Record<string, unknown>).message;
    if (typeof msg === "string" && msg) return msg;
  }
  if (typeof data.description === "string" && data.description) return data.description;
  if (typeof data.message === "string" && data.message) return data.message;
  return fallback;
}

export async function testChannelConnectionLive(
  channel: ChannelKey,
  publicConfig: Record<string, string>,
  secrets: Record<string, string>
): Promise<LiveTestResult> {
  const testedAt = new Date().toISOString();

  try {
    let url: URL;
    let method: "GET" | "POST" = "GET";
    let body: string | undefined;
    const headers: Record<string, string> = { Accept: "application/json" };

    switch (channel) {
      case "whatsapp_waha": {
        const instanceUrl = publicConfig.instanceUrl?.replace(/\/+$/, "");
        const sessionName = publicConfig.sessionName;
        const apiKey = secrets.apiKey;
        if (!instanceUrl || !sessionName || !apiKey) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais WAHA incompletas (URL HTTPS, sessão e API Key são obrigatórios).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(`${instanceUrl}/api/sessions/${encodeURIComponent(sessionName)}`);
        headers["X-Api-Key"] = apiKey;
        break;
      }

      case "whatsapp_meta": {
        const phoneNumberId = publicConfig.phoneNumberId;
        const accessToken = secrets.accessToken;
        if (!phoneNumberId || !accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais WhatsApp Cloud API incompletas (Phone Number ID e Access Token obrigatórios).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}?fields=verified_name,display_phone_number,quality_rating`
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "instagram_direct": {
        const igAccountId = publicConfig.igAccountId;
        const accessToken = secrets.accessToken;
        if (!accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Instagram Direct incompletas (Access Token obrigatório).",
            testedAt,
          };
        }
        if (publicConfig.apiHost === "graph.instagram.com") {
          url = assertSafeExternalUrl(
            "https://graph.instagram.com/v21.0/me?fields=user_id,username,name"
          );
          headers["Authorization"] = `Bearer ${accessToken}`;
          break;
        }
        if (!igAccountId) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Instagram Direct incompletas (IG Account ID e Access Token obrigatórios).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(igAccountId)}?fields=id,username,name`
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "facebook_messenger": {
        const pageId = publicConfig.pageId;
        const pageAccessToken = secrets.pageAccessToken;
        if (!pageId || !pageAccessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Facebook Messenger incompletas (Page ID e Page Access Token obrigatórios).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}?fields=id,name`
        );
        headers["Authorization"] = `Bearer ${pageAccessToken}`;
        break;
      }

      case "meta_ads": {
        const rawAdAccountId = (publicConfig.adAccountId || "").trim();
        const accessToken = secrets.accessToken;
        if (!rawAdAccountId || !accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Meta Ads incompletas (Ad Account ID e Access Token obrigatórios).",
            testedAt,
          };
        }
        const normalizedId = rawAdAccountId.startsWith("act_")
          ? rawAdAccountId
          : `act_${rawAdAccountId}`;
        url = assertSafeExternalUrl(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(normalizedId)}?fields=id,account_id,name,currency,account_status`
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "google_calendar": {
        const calendarId = publicConfig.calendarId || "primary";
        const accessToken = secrets.accessToken;
        if (!accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Informe o Access Token OAuth do Google Calendar (escopo calendar.events).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}`
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "google_sheets": {
        const spreadsheetId = publicConfig.spreadsheetId;
        const accessToken = secrets.accessToken;
        if (!spreadsheetId || !accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Google Sheets incompletas (Spreadsheet ID e Access Token obrigatórios).",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title`
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "google_business": {
        const accessToken = secrets.accessToken;
        if (!accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Conecte sua conta pelo botão OAuth do Google Meu Negócio.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          "https://mybusinessaccountmanagement.googleapis.com/v1/accounts"
        );
        headers["Authorization"] = `Bearer ${accessToken}`;
        break;
      }

      case "custom_email": {
        const apiKey = secrets.apiKey;
        if (!apiKey) {
          return {
            ok: false,
            status: "error",
            error: "Configure sua chave API do provedor de e-mail na aba E-mail Personalizado.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl("https://api.resend.com/domains");
        headers["Authorization"] = `Bearer ${apiKey}`;
        break;
      }

      case "notion": {
        const integrationToken = secrets.integrationToken;
        if (!integrationToken) {
          return {
            ok: false,
            status: "error",
            error: "Informe o Internal Integration Token do Notion.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl("https://api.notion.com/v1/users/me");
        headers["Authorization"] = `Bearer ${integrationToken}`;
        headers["Notion-Version"] = "2022-06-28";
        break;
      }

      case "webhooks": {
        const endpointUrl = publicConfig.endpointUrl;
        if (!endpointUrl) {
          return {
            ok: false,
            status: "error",
            error: "Informe uma URL HTTPS pública para o Webhook.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(endpointUrl);
        method = "POST";
        body = JSON.stringify({
          event: "integration.ping",
          source: "flowik_crm",
          sentAt: testedAt,
        });
        headers["Content-Type"] = "application/json";
        headers["X-Flowik-Event"] = "integration.ping";
        if (secrets.signingSecret) {
          const sig = crypto
            .createHmac("sha256", secrets.signingSecret)
            .update(body, "utf8")
            .digest("hex");
          headers["X-Flowik-Signature-256"] = `sha256=${sig}`;
        }
        break;
      }

      case "telegram": {
        const botToken = secrets.botToken;
        if (!botToken) {
          return {
            ok: false,
            status: "error",
            error: "Informe o Bot Token fornecido pelo @BotFather.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl(
          `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`
        );
        break;
      }

      case "olx": {
        const rawBase = (publicConfig.apiBaseUrl || "https://apps.olx.com.br").replace(/\/+$/, "");
        const clientId = publicConfig.clientId;
        const accessToken = secrets.accessToken;
        if (!clientId || !accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais OLX incompletas (Client ID e Access Token obrigatórios).",
            testedAt,
          };
        }
        const parsedBase = assertSafeExternalUrl(rawBase);
        url =
          parsedBase.pathname === "/" || parsedBase.pathname === ""
            ? assertSafeExternalUrl(`${parsedBase.origin}/autoupload/api/v1/user`)
            : parsedBase;
        headers["Authorization"] = `Bearer ${accessToken}`;
        headers["X-Client-Id"] = clientId;
        break;
      }

      case "webmotors": {
        const rawBase = (publicConfig.apiBaseUrl || "https://portal.webmotors.com.br").replace(/\/+$/, "");
        const dealerId = publicConfig.dealerId;
        const apiKey = secrets.apiKey;
        if (!dealerId || !apiKey) {
          return {
            ok: false,
            status: "error",
            error: "Credenciais Webmotors incompletas (Dealer ID e API Key obrigatórios).",
            testedAt,
          };
        }
        const parsedBase = assertSafeExternalUrl(rawBase);
        url =
          parsedBase.pathname === "/" || parsedBase.pathname === ""
            ? assertSafeExternalUrl(`${parsedBase.origin}/api/v1/dealers/${encodeURIComponent(dealerId)}`)
            : parsedBase;
        headers["Authorization"] = `Bearer ${apiKey}`;
        headers["X-Api-Key"] = apiKey;
        headers["X-Dealer-Id"] = dealerId;
        break;
      }

      case "tiktok_business": {
        const accessToken = secrets.accessToken;
        if (!accessToken) {
          return {
            ok: false,
            status: "error",
            error: "Conecte sua conta TikTok for Business pelo botão de autorização OAuth.",
            testedAt,
          };
        }
        url = assertSafeExternalUrl("https://business-api.tiktok.com/open_api/v1.3/business/get/");
        headers["Access-Token"] = accessToken;
        break;
      }
    }

    const res = await fetch(url.toString(), {
      method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (res.status >= 300 && res.status < 400) {
      return {
        ok: false,
        status: "error",
        httpStatus: res.status,
        error: "Redirecionamento HTTP bloqueado por segurança durante o teste de conexão.",
        testedAt,
      };
    }

    const data = await safeReadJson(res);
    if (!res.ok) {
      return {
        ok: false,
        status: "error",
        httpStatus: res.status,
        error: extractApiError(data, `Falha HTTP ${res.status} ao validar ${CHANNEL_CATALOG[channel].label}.`),
        testedAt,
      };
    }

    const identity: Record<string, string> = {};
    if (data) {
      for (const field of [
        "name",
        "username",
        "verified_name",
        "display_phone_number",
        "quality_rating",
        "status",
        "email",
        "summary",
      ]) {
        if (typeof data[field] === "string" && data[field]) {
          identity[field] = data[field] as string;
        }
      }
      if (data.properties && typeof data.properties === "object") {
        const title = (data.properties as Record<string, unknown>).title;
        if (typeof title === "string" && title) identity.title = title;
      }
      if (data.result && typeof data.result === "object") {
        const tg = data.result as Record<string, unknown>;
        if (typeof tg.username === "string" && tg.username) identity.username = `@${tg.username}`;
        if (typeof tg.first_name === "string" && tg.first_name) identity.name = tg.first_name;
      }
      if (typeof data.id === "string" || typeof data.id === "number") {
        identity.id = String(data.id);
      }
    }

    return {
      ok: true,
      status: "connected",
      httpStatus: res.status,
      identity,
      testedAt,
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === "TimeoutError"
          ? "Tempo esgotado (10s) ao tentar conectar com o servidor externo."
          : err.message
        : "Erro de rede ao validar conexão.";
    return {
      ok: false,
      status: "error",
      error: message,
      testedAt,
    };
  }
}

export function verifyMetaHubSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) return false;
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith("sha256=")) return false;
  const receivedHex = trimmed.slice(7).toLowerCase();
  const expectedHex = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  const a = Buffer.from(receivedHex, "utf8");
  const b = Buffer.from(expectedHex, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface NormalizedInboundLead {
  externalId: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  message: string | null;
  source: string;
}

export function normalizeInboundLeadPayload(
  channel: ChannelKey,
  payload: Record<string, unknown>
): NormalizedInboundLead | null {
  switch (channel) {
    case "google_calendar":
    case "google_sheets":
    case "google_business":
    case "custom_email":
    case "meta_ads":
    case "tiktok_business":
    case "notion":
      return null;

    case "telegram": {
      const msg = (payload.message && typeof payload.message === "object"
        ? payload.message
        : payload.edited_message && typeof payload.edited_message === "object"
          ? payload.edited_message
          : null) as Record<string, unknown> | null;
      if (!msg) return null;
      const from = (msg.from && typeof msg.from === "object" ? msg.from : {}) as Record<string, unknown>;
      const first = typeof from.first_name === "string" ? from.first_name : "";
      const last = typeof from.last_name === "string" ? from.last_name : "";
      const fullName = `${first} ${last}`.trim();
      const username = typeof from.username === "string" ? `@${from.username}` : "";
      const text = typeof msg.text === "string" ? msg.text : null;
      return {
        externalId: typeof msg.message_id === "number" || typeof msg.message_id === "string" ? String(msg.message_id) : null,
        name: fullName || username || "Lead Telegram",
        phone: null,
        email: null,
        message: text,
        source: "telegram",
      };
    }

    case "webhooks": {
      const name = typeof payload.name === "string" ? payload.name : typeof payload.nome === "string" ? payload.nome : "";
      const email = typeof payload.email === "string" ? payload.email : null;
      const phone = typeof payload.phone === "string" ? payload.phone : typeof payload.telefone === "string" ? payload.telefone : null;
      const message = typeof payload.message === "string" ? payload.message : typeof payload.mensagem === "string" ? payload.mensagem : null;
      if (!name && !email && !phone) return null;
      return {
        externalId: typeof payload.id === "string" || typeof payload.id === "number" ? String(payload.id) : null,
        name: name || "Lead Webhook",
        phone,
        email,
        message,
        source: "webhooks",
      };
    }

    case "whatsapp_meta":
    case "instagram_direct":
    case "facebook_messenger": {
      const entries = Array.isArray(payload.entry) ? payload.entry : [];
      const firstEntry = (entries[0] ?? {}) as Record<string, unknown>;
      const changes = Array.isArray(firstEntry.changes) ? firstEntry.changes : [];
      const messaging = Array.isArray(firstEntry.messaging) ? firstEntry.messaging : [];

      if (changes.length > 0) {
        const value = ((changes[0] as Record<string, unknown>).value ?? {}) as Record<string, unknown>;
        const contacts = Array.isArray(value.contacts) ? value.contacts : [];
        const messages = Array.isArray(value.messages) ? value.messages : [];
        const firstContact = (contacts[0] ?? {}) as Record<string, unknown>;
        const firstMsg = (messages[0] ?? {}) as Record<string, unknown>;
        const profile = (firstContact.profile ?? {}) as Record<string, unknown>;
        const textObj = (firstMsg.text ?? {}) as Record<string, unknown>;

        if (!firstMsg.id && !firstContact.wa_id) return null;
        return {
          externalId: typeof firstMsg.id === "string" ? firstMsg.id : null,
          name:
            typeof profile.name === "string" && profile.name
              ? profile.name
              : typeof firstContact.wa_id === "string"
                ? firstContact.wa_id
                : "Lead Meta",
          phone: typeof firstMsg.from === "string" ? firstMsg.from : typeof firstContact.wa_id === "string" ? firstContact.wa_id : null,
          email: null,
          message: typeof textObj.body === "string" ? textObj.body : null,
          source: channel,
        };
      }

      if (messaging.length > 0) {
        const firstEvent = (messaging[0] ?? {}) as Record<string, unknown>;
        const sender = (firstEvent.sender ?? {}) as Record<string, unknown>;
        const msg = (firstEvent.message ?? {}) as Record<string, unknown>;
        if (!sender.id && !msg.mid) return null;
        return {
          externalId: typeof msg.mid === "string" ? msg.mid : null,
          name: typeof sender.id === "string" ? `Meta User ${sender.id.slice(-6)}` : "Lead Meta",
          phone: null,
          email: null,
          message: typeof msg.text === "string" ? msg.text : null,
          source: channel,
        };
      }
      return null;
    }

    case "whatsapp_waha": {
      const inner = (payload.payload && typeof payload.payload === "object"
        ? payload.payload
        : payload) as Record<string, unknown>;
      const from = typeof inner.from === "string" ? inner.from : null;
      const body = typeof inner.body === "string" ? inner.body : null;
      if (!from && !body) return null;
      return {
        externalId: typeof inner.id === "string" ? inner.id : typeof payload.id === "string" ? payload.id : null,
        name:
          typeof inner.notifyName === "string" && inner.notifyName
            ? inner.notifyName
            : from
              ? from.replace(/@.+$/, "")
              : "Lead WhatsApp",
        phone: from ? from.replace(/@.+$/, "") : null,
        email: null,
        message: body,
        source: "whatsapp_waha",
      };
    }

    case "olx":
    case "webmotors": {
      const lead = (payload.lead && typeof payload.lead === "object"
        ? payload.lead
        : payload.data && typeof payload.data === "object"
          ? payload.data
          : payload) as Record<string, unknown>;
      const buyer = (lead.buyer && typeof lead.buyer === "object"
        ? lead.buyer
        : lead.customer && typeof lead.customer === "object"
          ? lead.customer
          : lead) as Record<string, unknown>;

      const name =
        typeof buyer.name === "string" && buyer.name
          ? buyer.name
          : typeof lead.nome === "string" && lead.nome
            ? lead.nome
            : "";
      const phone =
        typeof buyer.phone === "string"
          ? buyer.phone
          : typeof lead.telefone === "string"
            ? lead.telefone
            : typeof lead.phone === "string"
              ? lead.phone
              : null;
      const email =
        typeof buyer.email === "string"
          ? buyer.email
          : typeof lead.email === "string"
            ? lead.email
            : null;
      const message =
        typeof lead.message === "string"
          ? lead.message
          : typeof lead.mensagem === "string"
            ? lead.mensagem
            : typeof lead.adTitle === "string"
              ? lead.adTitle
              : null;

      if (!name && !phone && !email) return null;
      return {
        externalId:
          typeof lead.id === "string" || typeof lead.id === "number"
            ? String(lead.id)
            : typeof payload.id === "string" || typeof payload.id === "number"
              ? String(payload.id)
              : null,
        name: name || (channel === "olx" ? "Lead OLX" : "Lead Webmotors"),
        phone,
        email,
        message,
        source: channel,
      };
    }
  }
}
