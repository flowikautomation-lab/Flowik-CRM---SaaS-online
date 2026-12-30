import crypto from "crypto";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import {
  decryptChannelSecrets,
  encryptChannelSecrets,
  buildMaskedSecrets,
} from "@/lib/integrations/channels";
import type { SupabaseClient } from "@supabase/supabase-js";

export type GoogleOAuthApp =
  | "google_calendar"
  | "google_sheets"
  | "google_business"
  | "google_mail";
export type GoogleOAuthReturnTo =
  | "/crm/integracoes"
  | "/onboarding"
  | "/crm/google-meu-negocio"
  | "/crm/emails";

export interface GoogleOAuthState {
  organizationId: string;
  tenantId: string | null;
  userId: string;
  app: GoogleOAuthApp;
  returnTo?: GoogleOAuthReturnTo;
  ts: number;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

const GOOGLE_SCOPES: Record<GoogleOAuthApp, string> = {
  google_calendar: "openid email https://www.googleapis.com/auth/calendar.events",
  google_sheets: "openid email https://www.googleapis.com/auth/spreadsheets",
  google_business: "openid email https://www.googleapis.com/auth/business.manage",
  google_mail:
    "openid email https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
};

function getGoogleClientConfig(): { clientId: string; clientSecret: string } | null {
  const clientId =
    (
      readServerEnv("GOOGLE_INTEGRATIONS_CLIENT_ID") ||
      readServerEnv("GOOGLE_OAUTH_CLIENT_ID") ||
      ""
    ).trim();
  const clientSecret =
    (
      readServerEnv("GOOGLE_INTEGRATIONS_CLIENT_SECRET") ||
      readServerEnv("GOOGLE_OAUTH_CLIENT_SECRET") ||
      ""
    ).trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(getGoogleClientConfig());
}

function getStateSigningKey(): string {
  const raw =
    readServerEnv("AUTOMATION_SECRETS_MASTER_KEY") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY") ||
    readServerEnv("GOOGLE_INTEGRATIONS_CLIENT_SECRET") ||
    readServerEnv("GOOGLE_OAUTH_CLIENT_SECRET") ||
    "";
  if (!raw) {
    throw new Error("Missing state signing secret for Google OAuth.");
  }
  return raw;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

export function signGoogleOAuthState(payload: Omit<GoogleOAuthState, "ts">): string {
  const full: GoogleOAuthState = { ...payload, ts: Date.now() };
  const encoded = base64UrlEncode(JSON.stringify(full));
  const sig = crypto
    .createHmac("sha256", getStateSigningKey())
    .update(encoded, "utf8")
    .digest();
  return `${encoded}.${base64UrlEncode(sig)}`;
}

export function verifyGoogleOAuthState(rawState: string): GoogleOAuthState | null {
  const parts = rawState.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sigB64] = parts;
  if (!encoded || !sigB64) return null;

  try {
    const expectedSig = base64UrlEncode(
      crypto
        .createHmac("sha256", getStateSigningKey())
        .update(encoded, "utf8")
        .digest()
    );
    const a = Buffer.from(sigB64, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(base64UrlDecode(encoded)) as GoogleOAuthState;
    if (
      !parsed ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.userId !== "string" ||
      (parsed.app !== "google_calendar" &&
        parsed.app !== "google_sheets" &&
        parsed.app !== "google_business" &&
        parsed.app !== "google_mail") ||
      typeof parsed.ts !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.ts > STATE_TTL_MS || Date.now() - parsed.ts < -60_000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function resolveGoogleRedirectUri(requestOrigin: string): string {
  const appOrigin = resolvePublicAppOrigin(requestOrigin).replace(/\/+$/, "");
  return `${appOrigin}/api/integrations/google/callback`;
}

export function buildGoogleAuthUrl(
  app: GoogleOAuthApp,
  requestOrigin: string,
  state: string
): string | null {
  const creds = getGoogleClientConfig();
  if (!creds) return null;

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", creds.clientId);
  url.searchParams.set("redirect_uri", resolveGoogleRedirectUri(requestOrigin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES[app]);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("prompt", "select_account consent");
  url.searchParams.set("state", state);
  return url.toString();
}

async function safeFetch(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      redirect: "manual",
      signal: controller.signal,
    });
    if (res.status >= 300 && res.status < 400) {
      throw new Error("Unexpected redirect from upstream Google API");
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function exchangeGoogleCodeForTokens(
  code: string,
  requestOrigin: string
): Promise<{ accessToken: string; refreshToken: string | null; expiresAt: number }> {
  const creds = getGoogleClientConfig();
  if (!creds) throw new Error("Google OAuth not configured");

  const body = new URLSearchParams({
    code,
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    redirect_uri: resolveGoogleRedirectUri(requestOrigin),
    grant_type: "authorization_code",
  });

  const res = await safeFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status})`);
  }

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) throw new Error("Missing access_token from Google");

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || null,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
}

export async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresAt: number }> {
  const creds = getGoogleClientConfig();
  if (!creds) throw new Error("Google OAuth not configured");

  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    grant_type: "refresh_token",
  });

  const res = await safeFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Google token refresh failed (${res.status})`);
  }

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) throw new Error("Missing refreshed access_token");

  return {
    accessToken: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await safeFetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string };
    return typeof data.email === "string" ? data.email : null;
  } catch {
    return null;
  }
}

export async function getValidGoogleTokenForOrg(
  admin: SupabaseClient,
  organizationId: string,
  channel: GoogleOAuthApp,
  dbChannelOverride?: string
): Promise<{ accessToken: string; publicConfig: Record<string, unknown> } | null> {
  const dbChannel = dbChannelOverride || channel;
  const { data: row } = await admin
    .from("channel_integrations")
    .select("id, status, sync_enabled, public_config, secrets_encrypted")
    .eq("organization_id", organizationId)
    .eq("channel", dbChannel)
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) {
    return null;
  }

  let secrets: Record<string, string>;
  try {
    secrets = decryptChannelSecrets(organizationId, dbChannel as never, row.secrets_encrypted);
  } catch {
    return null;
  }

  let accessToken = secrets.accessToken || "";
  const refreshToken = secrets.refreshToken || "";
  const expiresAt = Number(secrets.expiresAt || 0);

  if (refreshToken && expiresAt > 0 && Date.now() >= expiresAt - 60_000) {
    try {
      const refreshed = await refreshGoogleAccessToken(refreshToken);
      accessToken = refreshed.accessToken;
      const mergedSecrets = {
        ...secrets,
        accessToken: refreshed.accessToken,
        expiresAt: String(refreshed.expiresAt),
      };
      await admin
        .from("channel_integrations")
        .update({
          secrets_encrypted: encryptChannelSecrets(organizationId, dbChannel as never, mergedSecrets),
          secrets_masked: buildMaskedSecrets(mergedSecrets),
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    } catch {
      return null;
    }
  }

  if (!accessToken) return null;
  return {
    accessToken,
    publicConfig: (row.public_config as Record<string, unknown>) || {},
  };
}

export type GoogleCalendarEventResult =
  | { ok: true; googleEventId: string; htmlLink: string | null; meetLink?: string | null }
  | { ok: false; error: string; notConnected?: boolean };

async function recordCalendarSyncStatus(
  admin: SupabaseClient,
  organizationId: string,
  lastError: string | null
): Promise<void> {
  try {
    const patch: Record<string, unknown> = lastError
      ? { last_error: lastError.slice(0, 300), updated_at: new Date().toISOString() }
      : { last_synced_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() };
    await admin
      .from("channel_integrations")
      .update(patch)
      .eq("organization_id", organizationId)
      .eq("channel", "google_calendar");
  } catch {
    // Non-blocking audit update
  }
}

async function readGoogleApiErrorMessage(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string } | string
    }
    const raw =
      typeof body?.error === "string"
        ? body.error
        : typeof body?.error?.message === "string"
          ? body.error.message
          : null
    if (!raw) return null
    return raw.replace(/\s+/g, " ").trim().slice(0, 180)
  } catch {
    return null
  }
}

export async function createGoogleCalendarEventDetailed(
  admin: SupabaseClient,
  organizationId: string,
  opts: {
    summary: string;
    description?: string | null;
    startIso: string;
    endIso: string;
    timeZone?: string;
    createMeetLink?: boolean;
  }
): Promise<GoogleCalendarEventResult> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_calendar");
  if (!auth) {
    return {
      ok: false,
      notConnected: true,
      error: "Google Calendar não está conectado ou o token expirou.",
    };
  }

  const calendarId = String(auth.publicConfig.calendarId || "primary").trim() || "primary";
  const baseEndpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
  const endpoint = opts.createMeetLink ? `${baseEndpoint}?conferenceDataVersion=1` : baseEndpoint;

  let res: Response;
  try {
    res = await safeFetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: opts.summary,
        description: opts.description || undefined,
        start: {
          dateTime: opts.startIso,
          timeZone: opts.timeZone || "America/Sao_Paulo",
        },
        end: {
          dateTime: opts.endIso,
          timeZone: opts.timeZone || "America/Sao_Paulo",
        },
        ...(opts.createMeetLink
          ? {
              conferenceData: {
                createRequest: {
                  requestId: crypto.randomUUID(),
                  conferenceSolutionKey: { type: "hangoutsMeet" },
                },
              },
            }
          : {}),
      }),
    });
  } catch {
    const msg = "Falha de rede ao comunicar com o Google Calendar.";
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  if (!res.ok) {
    const apiMsg = await readGoogleApiErrorMessage(res);
    const baseMsg =
      res.status === 401
        ? "AutorizaÃ§Ã£o do Google Calendar expirou. Reconecte em IntegraÃ§Ãµes."
        : res.status === 403
        ? "Sem permissÃ£o para criar eventos no Google Calendar."
        : `Google Calendar retornou erro HTTP ${res.status}.`;
    const msg = apiMsg ? `${baseMsg} (${apiMsg})` : baseMsg;
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  const data = (await res.json()) as {
    id?: string;
    htmlLink?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
  };
  if (!data.id) {
    const msg = "Google Calendar não retornou o ID do evento criado.";
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  const meetEntry = (data.conferenceData?.entryPoints || []).find(
    (ep) => ep?.entryPointType === "video" && typeof ep.uri === "string"
  );
  const meetLink = opts.createMeetLink
    ? data.hangoutLink || meetEntry?.uri || null
    : null;

  await recordCalendarSyncStatus(admin, organizationId, null);
  return {
    ok: true,
    googleEventId: data.id,
    htmlLink: data.htmlLink || null,
    meetLink,
  };
}

export async function createGoogleCalendarEventForOrg(
  admin: SupabaseClient,
  organizationId: string,
  opts: {
    summary: string;
    description?: string | null;
    startIso: string;
    endIso: string;
    timeZone?: string;
    createMeetLink?: boolean;
  }
): Promise<{ googleEventId: string; htmlLink: string | null; meetLink: string | null } | null> {
  const result = await createGoogleCalendarEventDetailed(admin, organizationId, opts);
  if (!result.ok) return null;
  return { googleEventId: result.googleEventId, htmlLink: result.htmlLink, meetLink: result.meetLink || null };
}

export async function updateGoogleCalendarEventForOrg(
  admin: SupabaseClient,
  organizationId: string,
  googleEventId: string,
  opts: {
    summary: string;
    description?: string | null;
    startIso: string;
    endIso: string;
    timeZone?: string;
  }
): Promise<GoogleCalendarEventResult> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_calendar");
  if (!auth) {
    return {
      ok: false,
      notConnected: true,
      error: "Google Calendar nÃ£o estÃ¡ conectado ou o token expirou.",
    };
  }

  const calendarId = String(auth.publicConfig.calendarId || "primary").trim() || "primary";
  const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(googleEventId)}`;

  let res: Response;
  try {
    res = await safeFetch(endpoint, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: opts.summary,
        description: opts.description ?? "",
        start: {
          dateTime: opts.startIso,
          timeZone: opts.timeZone || "America/Sao_Paulo",
        },
        end: {
          dateTime: opts.endIso,
          timeZone: opts.timeZone || "America/Sao_Paulo",
        },
      }),
    });
  } catch {
    const msg = "Falha de rede ao atualizar evento no Google Calendar.";
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  if (!res.ok) {
    const apiMsg = await readGoogleApiErrorMessage(res);
    const baseMsg = `Google Calendar retornou erro HTTP ${res.status} ao atualizar evento.`;
    const msg = apiMsg ? `${baseMsg} (${apiMsg})` : baseMsg;
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  const data = (await res.json().catch(() => ({}))) as { id?: string; htmlLink?: string };
  await recordCalendarSyncStatus(admin, organizationId, null);
  return { ok: true, googleEventId: data.id || googleEventId, htmlLink: data.htmlLink || null };
}

export async function deleteGoogleCalendarEventForOrg(
  admin: SupabaseClient,
  organizationId: string,
  googleEventId: string
): Promise<{ ok: boolean; error?: string; notConnected?: boolean }> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_calendar");
  if (!auth) {
    return { ok: false, notConnected: true, error: "Google Calendar nÃ£o estÃ¡ conectado." };
  }

  const calendarId = String(auth.publicConfig.calendarId || "primary").trim() || "primary";
  const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(googleEventId)}`;

  try {
    const res = await safeFetch(endpoint, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${auth.accessToken}` },
    });
    if (res.ok || res.status === 404 || res.status === 410) {
      await recordCalendarSyncStatus(admin, organizationId, null);
      return { ok: true };
    }
    const msg = `Google Calendar retornou erro HTTP ${res.status} ao remover evento.`;
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  } catch {
    const msg = "Falha de rede ao remover evento no Google Calendar.";
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }
}

export interface GoogleSheetAiConfig {
  readEnabled: boolean;
  writeLeadsEnabled: boolean;
  writeSalesEnabled: boolean;
  updateStockEnabled: boolean;
  salesSheetName: string;
  productColumn: string;
  stockColumn: string;
  columnsHint: string;
  writeColumns: string[];
}

export const DEFAULT_GOOGLE_SHEET_AI_CONFIG: GoogleSheetAiConfig = {
  readEnabled: true,
  writeLeadsEnabled: true,
  writeSalesEnabled: false,
  updateStockEnabled: false,
  salesSheetName: "Vendas",
  productColumn: "Produto",
  stockColumn: "Estoque",
  columnsHint: "Produto | PreÃ§o | Estoque | DescriÃ§Ã£o",
  writeColumns: ["data", "cliente", "telefone", "produto", "quantidade", "valor", "status"],
};

export function normalizeGoogleSheetAiConfig(raw: unknown): GoogleSheetAiConfig {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cols = Array.isArray(obj.writeColumns)
    ? obj.writeColumns.map((c) => String(c).trim()).filter(Boolean)
    : DEFAULT_GOOGLE_SHEET_AI_CONFIG.writeColumns;
  return {
    readEnabled: obj.readEnabled !== false,
    writeLeadsEnabled: obj.writeLeadsEnabled !== false,
    writeSalesEnabled: Boolean(obj.writeSalesEnabled),
    updateStockEnabled: Boolean(obj.updateStockEnabled),
    salesSheetName:
      typeof obj.salesSheetName === "string" && obj.salesSheetName.trim()
        ? obj.salesSheetName.trim().slice(0, 80)
        : "Vendas",
    productColumn:
      typeof obj.productColumn === "string" && obj.productColumn.trim()
        ? obj.productColumn.trim().slice(0, 60)
        : "Produto",
    stockColumn:
      typeof obj.stockColumn === "string" && obj.stockColumn.trim()
        ? obj.stockColumn.trim().slice(0, 60)
        : "Estoque",
    columnsHint:
      typeof obj.columnsHint === "string" ? obj.columnsHint.trim().slice(0, 240) : "",
    writeColumns: cols.length > 0 ? cols : DEFAULT_GOOGLE_SHEET_AI_CONFIG.writeColumns,
  };
}

export interface GoogleSheetDetails {
  connected: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string | null;
  activeTab: string;
  availableTabs: string[];
  headers: string[];
  rows: string[][];
  aiConfig: GoogleSheetAiConfig;
  error?: string;
}

export async function getGoogleSheetDetailsForOrg(
  admin: SupabaseClient,
  organizationId: string,
  opts?: { spreadsheetId?: string; sheetName?: string; maxRows?: number }
): Promise<GoogleSheetDetails> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) {
    return {
      connected: false,
      spreadsheetId: "",
      spreadsheetTitle: "",
      spreadsheetUrl: null,
      activeTab: "",
      availableTabs: [],
      headers: [],
      rows: [],
      aiConfig: DEFAULT_GOOGLE_SHEET_AI_CONFIG,
      error: "Google Sheets nÃ£o estÃ¡ conectado neste workspace.",
    };
  }

  const aiConfig = normalizeGoogleSheetAiConfig(auth.publicConfig.aiConfig);
  const spreadsheetId = String(
    opts?.spreadsheetId?.trim() || auth.publicConfig.spreadsheetId || ""
  ).trim();
  if (!spreadsheetId) {
    return {
      connected: true,
      spreadsheetId: "",
      spreadsheetTitle: "",
      spreadsheetUrl: null,
      activeTab: "",
      availableTabs: [],
      headers: [],
      rows: [],
      aiConfig,
      error: "Informe o ID da planilha Google Sheets para prÃ©-visualizar.",
    };
  }

  const metaEndpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties(title,sheetId)`;
  const metaRes = await safeFetch(metaEndpoint, {
    method: "GET",
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });

  if (!metaRes.ok) {
    const msg = await readGoogleApiErrorMessage(metaRes);
    return {
      connected: true,
      spreadsheetId,
      spreadsheetTitle: "",
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
      activeTab: "",
      availableTabs: [],
      headers: [],
      rows: [],
      aiConfig,
      error: msg || `NÃ£o foi possÃ­vel acessar a planilha (HTTP ${metaRes.status}).`,
    };
  }

  const metaJson = (await metaRes.json().catch(() => ({}))) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  };

  const spreadsheetTitle = String(metaJson.properties?.title || "Planilha Google Sheets");
  const availableTabs = (metaJson.sheets || [])
    .map((s) => String(s.properties?.title || "").trim())
    .filter(Boolean);

  const requestedTab = String(opts?.sheetName?.trim() || auth.publicConfig.sheetName || "").trim();
  const activeTab =
    requestedTab && availableTabs.includes(requestedTab)
      ? requestedTab
      : availableTabs[0] || requestedTab || "Sheet1";

  const maxRows = Math.max(5, Math.min(100, opts?.maxRows ?? 50));
  const range = `${activeTab}!A1:P${maxRows}`;
  const valEndpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const valRes = await safeFetch(valEndpoint, {
    method: "GET",
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });

  let headers: string[] = [];
  let rows: string[][] = [];
  if (valRes.ok) {
    const valJson = (await valRes.json().catch(() => ({}))) as { values?: string[][] };
    const all = Array.isArray(valJson.values) ? valJson.values : [];
    if (all.length > 0) {
      headers = (all[0] || []).map((c) => String(c ?? ""));
      rows = all.slice(1).map((r) => (r || []).map((c) => String(c ?? "")));
    }
  }

  return {
    connected: true,
    spreadsheetId,
    spreadsheetTitle,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
    activeTab,
    availableTabs,
    headers,
    rows,
    aiConfig,
  };
}

export async function readGoogleSheetPreviewForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<string | null> {
  const details = await getGoogleSheetDetailsForOrg(admin, organizationId, { maxRows: 45 });
  if (!details.connected || !details.aiConfig.readEnabled) return null;
  if (details.headers.length === 0 && details.rows.length === 0) return null;

  const lines: string[] = [];
  lines.push(`Planilha: ${details.spreadsheetTitle} (Aba: ${details.activeTab})`);
  if (details.aiConfig.columnsHint) {
    lines.push(`Colunas esperadas: ${details.aiConfig.columnsHint}`);
  }
  lines.push(details.headers.join(" | "));
  for (const r of details.rows.slice(0, 40)) {
    lines.push(r.join(" | "));
  }
  return lines.join("\n").slice(0, 4000);
}

export async function appendGoogleSheetRowForOrg(
  admin: SupabaseClient,
  organizationId: string,
  values: string[],
  overrideSheetName?: string
): Promise<boolean> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) return false;

  const aiConfig = normalizeGoogleSheetAiConfig(auth.publicConfig.aiConfig);
  if (!overrideSheetName && !aiConfig.writeLeadsEnabled) return false;

  const spreadsheetId = String(auth.publicConfig.spreadsheetId || "").trim();
  if (!spreadsheetId) return false;
  const sheetName = String(
    overrideSheetName || auth.publicConfig.sheetName || "Leads"
  ).trim() || "Leads";
  const range = `${sheetName}!A:Z`;

  const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`;
  const res = await safeFetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [values] }),
  });
  return res.ok;
}

export async function appendGoogleSheetSaleRowForOrg(
  admin: SupabaseClient,
  organizationId: string,
  sale: {
    cliente?: string;
    telefone?: string;
    produto?: string;
    quantidade?: number;
    valor?: number | string;
    status?: string;
    resumo?: string;
  }
): Promise<{ ok: boolean; stockUpdated: boolean }> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) return { ok: false, stockUpdated: false };

  const aiConfig = normalizeGoogleSheetAiConfig(auth.publicConfig.aiConfig);
  if (!aiConfig.writeSalesEnabled) return { ok: false, stockUpdated: false };

  const spreadsheetId = String(auth.publicConfig.spreadsheetId || "").trim();
  if (!spreadsheetId) return { ok: false, stockUpdated: false };

  const fieldValues: Record<string, string> = {
    data: new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
    cliente: sale.cliente || "Cliente",
    telefone: sale.telefone || "",
    produto: sale.produto || "",
    quantidade: String(sale.quantidade ?? 1),
    valor: sale.valor != null ? String(sale.valor) : "",
    status: sale.status || "Venda confirmada",
    resumo: sale.resumo || "",
  };
  const row = aiConfig.writeColumns.map((col) => fieldValues[col] ?? "");
  const wrote = await appendGoogleSheetRowForOrg(
    admin,
    organizationId,
    row,
    aiConfig.salesSheetName || "Vendas"
  );

  let stockUpdated = false;
  if (aiConfig.updateStockEnabled && sale.produto) {
    stockUpdated = await decrementGoogleSheetStockForOrg(
      admin,
      organizationId,
      sale.produto,
      Math.max(1, Number(sale.quantidade || 1))
    ).catch(() => false);
  }

  return { ok: wrote, stockUpdated };
}

function columnIndexToLetter(idx: number): string {
  let n = idx;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export async function decrementGoogleSheetStockForOrg(
  admin: SupabaseClient,
  organizationId: string,
  productName: string,
  quantity: number
): Promise<boolean> {
  const details = await getGoogleSheetDetailsForOrg(admin, organizationId, { maxRows: 100 });
  if (!details.connected || !details.spreadsheetId || details.headers.length === 0) return false;
  if (!details.aiConfig.updateStockEnabled) return false;

  const prodColName = details.aiConfig.productColumn.toLowerCase();
  const stockColName = details.aiConfig.stockColumn.toLowerCase();
  const prodIdx = details.headers.findIndex((h) => h.toLowerCase().includes(prodColName));
  const stockIdx = details.headers.findIndex((h) => h.toLowerCase().includes(stockColName));
  if (prodIdx < 0 || stockIdx < 0) return false;

  const target = productName.trim().toLowerCase();
  const rowIdx = details.rows.findIndex((r) =>
    String(r[prodIdx] || "").trim().toLowerCase().includes(target)
  );
  if (rowIdx < 0) return false;

  const rawQty = String(details.rows[rowIdx][stockIdx] || "").replace(/[^\d.-]/g, "");
  const currentStock = Number(rawQty);
  if (!Number.isFinite(currentStock)) return false;

  const nextStock = Math.max(0, currentStock - Math.max(1, Math.floor(quantity)));
  const cellA1 = `${details.activeTab}!${columnIndexToLetter(stockIdx)}${rowIdx + 2}`;

  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) return false;

  const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(details.spreadsheetId)}/values/${encodeURIComponent(cellA1)}?valueInputOption=USER_ENTERED`;
  const res = await safeFetch(endpoint, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [[nextStock]] }),
  });
  return res.ok;
}

export async function sendGmailOAuthEmailForOrg(
  admin: SupabaseClient,
  organizationId: string,
  params: {
    fromName: string;
    fromEmail: string;
    to: string;
    replyTo?: string | null;
    subject: string;
    html: string;
    unsubscribeUrl?: string;
  }
): Promise<{ ok: boolean; externalMessageId?: string | null; error?: string }> {
  const auth = await getValidGoogleTokenForOrg(
    admin,
    organizationId,
    "google_mail",
    "custom_email"
  );
  if (!auth) {
    return {
      ok: false,
      error: "Gmail nÃ£o estÃ¡ conectado ou o token expirou. Reconecte com Google.",
    };
  }

  const encodedSubject = `=?UTF-8?B?${Buffer.from(params.subject, "utf8").toString("base64")}?=`;
  const safeFromName = params.fromName.replace(/[\r\n"<>]/g, " ").trim();
  const safeTo = params.to.replace(/[\r\n]/g, "").trim();
  const headers = [
    `From: "${safeFromName}" <${params.fromEmail}>`,
    `To: ${safeTo}`,
    ...(params.replyTo ? [`Reply-To: ${params.replyTo.replace(/[\r\n]/g, "").trim()}`] : []),
    `Subject: ${encodedSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=UTF-8",
    ...(params.unsubscribeUrl ? [`List-Unsubscribe: <${params.unsubscribeUrl}>`] : []),
  ];
  const rawMessage = `${headers.join("\r\n")}\r\n\r\n${params.html}`;
  const rawEncoded = base64UrlEncode(Buffer.from(rawMessage, "utf8"));

  const res = await safeFetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw: rawEncoded }),
  });

  if (!res.ok) {
    const msg = await readGoogleApiErrorMessage(res);
    return { ok: false, error: msg || `Gmail API HTTP ${res.status}` };
  }

  const data = (await res.json().catch(() => ({}))) as { id?: string };
  return { ok: true, externalMessageId: data.id || null };
}

export async function readNotionSummaryForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<string | null> {
  const { data: row } = await admin
    .from("channel_integrations")
    .select("status, public_config, secrets_encrypted")
    .eq("organization_id", organizationId)
    .eq("channel", "notion")
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) return null;

  let token = "";
  try {
    const secrets = decryptChannelSecrets(organizationId, "notion", row.secrets_encrypted);
    token = secrets.integrationToken || "";
  } catch {
    return null;
  }
  const databaseId = String((row.public_config as Record<string, unknown>)?.databaseId || "").trim();
  if (!token || !databaseId) return null;

  const res = await safeFetch(`https://api.notion.com/v1/databases/${encodeURIComponent(databaseId)}/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ page_size: 15 }),
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    results?: Array<{ properties?: Record<string, { type?: string; title?: Array<{ plain_text?: string }>; rich_text?: Array<{ plain_text?: string }>; number?: number | null }> }>;
  };
  const lines: string[] = [];
  for (const page of data.results || []) {
    const props = page.properties || {};
    const fields: string[] = [];
    for (const [key, prop] of Object.entries(props)) {
      if (prop.type === "title" && prop.title?.length) {
        fields.push(`${key}: ${prop.title.map((t) => t.plain_text || "").join("")}`);
      } else if (prop.type === "rich_text" && prop.rich_text?.length) {
        fields.push(`${key}: ${prop.rich_text.map((t) => t.plain_text || "").join("")}`);
      } else if (prop.type === "number" && prop.number != null) {
        fields.push(`${key}: ${prop.number}`);
      }
    }
    if (fields.length > 0) lines.push(`- ${fields.join(" | ")}`);
  }
  return lines.length > 0 ? lines.join("\n").slice(0, 2000) : null;
}

export async function appendNotionLeadForOrg(
  admin: SupabaseClient,
  organizationId: string,
  opts: { name: string; phone?: string; summary?: string; temperature?: string }
): Promise<boolean> {
  const { data: row } = await admin
    .from("channel_integrations")
    .select("status, public_config, secrets_encrypted")
    .eq("organization_id", organizationId)
    .eq("channel", "notion")
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) return false;
  let token = "";
  try {
    const secrets = decryptChannelSecrets(organizationId, "notion", row.secrets_encrypted);
    token = secrets.integrationToken || "";
  } catch {
    return false;
  }
  const databaseId = String((row.public_config as Record<string, unknown>)?.databaseId || "").trim();
  if (!token || !databaseId) return false;

  const res = await safeFetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      parent: { database_id: databaseId },
      properties: {
        Name: {
          title: [{ text: { content: opts.name.slice(0, 120) } }],
        },
      },
      children: [
        {
          object: "block",
          type: "paragraph",
          paragraph: {
            rich_text: [
              {
                type: "text",
                text: {
                  content: `Telefone: ${opts.phone || "â€”"} | Temperatura: ${opts.temperature || "morno"}\n${opts.summary || ""}`.slice(0, 1800),
                },
              },
            ],
          },
        },
      ],
    }),
  });
  return res.ok;
}

export interface CalendarBusySlot {
  start: string;
  end: string;
}

export async function listGoogleCalendarBusySlotsForOrg(
  admin: SupabaseClient,
  organizationId: string,
  opts: { timeMinIso: string; timeMaxIso: string }
): Promise<{ connected: boolean; busy: CalendarBusySlot[]; error?: string }> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_calendar");
  if (!auth) {
    return { connected: false, busy: [] };
  }

  const calendarId = String(auth.publicConfig.calendarId || "primary").trim() || "primary";

  // 1) Try FreeBusy endpoint first
  try {
    const fbRes = await safeFetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        timeMin: opts.timeMinIso,
        timeMax: opts.timeMaxIso,
        timeZone: "America/Sao_Paulo",
        items: [{ id: calendarId }],
      }),
    });

    if (fbRes.ok) {
      const fbData = (await fbRes.json().catch(() => ({}))) as {
        calendars?: Record<string, { busy?: Array<{ start?: string; end?: string }> }>;
      };
      const busyList = fbData.calendars?.[calendarId]?.busy || [];
      return {
        connected: true,
        busy: busyList
          .filter((b): b is { start: string; end: string } => Boolean(b.start && b.end))
          .map((b) => ({ start: b.start, end: b.end })),
      };
    }
    // If 403 / insufficient scope (calendar.events), fall through to events list below
  } catch {
    // Fall through to events list below
  }

  // 2) Fallback: list calendar events with calendar.events scope
  try {
    const params = new URLSearchParams({
      timeMin: opts.timeMinIso,
      timeMax: opts.timeMaxIso,
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "100",
    });
    const evRes = await safeFetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${auth.accessToken}` },
      }
    );
    if (!evRes.ok) {
      return {
        connected: true,
        busy: [],
        error: `Google Calendar events HTTP ${evRes.status}`,
      };
    }
    const evData = (await evRes.json().catch(() => ({}))) as {
      items?: Array<{
        status?: string;
        transparency?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      }>;
    };
    const busy: CalendarBusySlot[] = [];
    for (const item of evData.items || []) {
      if (item.status === "cancelled" || item.transparency === "transparent") continue;
      const start = item.start?.dateTime || (item.start?.date ? `${item.start.date}T00:00:00-03:00` : null);
      const end = item.end?.dateTime || (item.end?.date ? `${item.end.date}T23:59:59-03:00` : null);
      if (start && end) {
        busy.push({ start, end });
      }
    }
    return { connected: true, busy };
  } catch {
    return { connected: true, busy: [], error: "Google Calendar fetch error" };
  }
}

export async function saveGmailOAuthFromSupabaseLogin(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    tenantId: string | null;
    userId: string;
    email: string;
    fullName?: string | null;
    providerToken: string;
    providerRefreshToken?: string | null;
  }
): Promise<boolean> {
  if (!params.organizationId || !params.email || !params.providerToken) return false;
  const normalizedEmail = params.email.trim().toLowerCase();
  const domainPart = normalizedEmail.split("@")[1] || "gmail.com";
  const fromName = (params.fullName || normalizedEmail.split("@")[0] || "Flowik CRM").trim();
  const nowIso = new Date().toISOString();

  const { data: existing } = await admin
    .from("channel_integrations")
    .select("id, public_config, secrets_encrypted, webhook_token")
    .eq("organization_id", params.organizationId)
    .eq("channel", "custom_email")
    .maybeSingle();

  let preservedRefresh: string | null = null;
  if (!params.providerRefreshToken && existing?.secrets_encrypted) {
    try {
      const prev = decryptChannelSecrets(
        params.organizationId,
        "custom_email" as never,
        existing.secrets_encrypted
      );
      if (prev.refreshToken) preservedRefresh = prev.refreshToken;
    } catch {
      preservedRefresh = null;
    }
  }

  const effectiveRefresh = params.providerRefreshToken || preservedRefresh;
  const secretMap: Record<string, string> = {
    accessToken: params.providerToken,
    expiresAt: String(Date.now() + 55 * 60 * 1000),
    ...(effectiveRefresh ? { refreshToken: effectiveRefresh } : {}),
  };

  const encrypted = encryptChannelSecrets(
    params.organizationId,
    "custom_email" as never,
    secretMap
  );
  const masked = buildMaskedSecrets(secretMap);
  const existingPublic =
    (existing?.public_config as Record<string, unknown> | undefined) || {};
  const webhookToken =
    existing?.webhook_token || crypto.randomBytes(24).toString("base64url");

  const { error: chErr } = await admin.from("channel_integrations").upsert(
    {
      organization_id: params.organizationId,
      tenant_id: params.tenantId,
      channel: "custom_email",
      display_name: "E-mail (Gmail)",
      status: "connected",
      public_config: {
        ...existingPublic,
        authMethod: "oauth",
        provider: "gmail_oauth",
        connectedEmail: normalizedEmail,
        fromEmail: normalizedEmail,
        verified: true,
      },
      secrets_encrypted: encrypted,
      secrets_masked: masked,
      webhook_token: webhookToken,
      sync_enabled: true,
      last_tested_at: nowIso,
      last_error: null,
      updated_by: params.userId,
      updated_at: nowIso,
      ...(existing ? {} : { created_by: params.userId }),
    },
    { onConflict: "organization_id,channel" }
  );

  if (chErr) return false;

  if (params.tenantId) {
    await admin.from("email_domains").upsert(
      {
        tenant_id: params.tenantId,
        organization_id: params.organizationId,
        provider: "gmail_oauth",
        domain_name: domainPart,
        from_email: normalizedEmail,
        from_name: fromName,
        reply_to_email: normalizedEmail,
        spf_status: "verified",
        dkim_status: "verified",
        dmarc_status: "verified",
        verified: true,
        dns_records: [],
        updated_at: nowIso,
      },
      { onConflict: "tenant_id" }
    );
    await syncRecentGmailMessagesForOrg(
      admin,
      params.organizationId,
      params.tenantId,
      5
    ).catch(() => undefined);
  }

  return true;
}

function decodeGmailBase64Url(data: string | undefined): string {
  if (!data) return "";
  try {
    const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
    const pad = (4 - (normalized.length % 4)) % 4;
    return Buffer.from(normalized + "=".repeat(pad), "base64").toString("utf8");
  } catch {
    return "";
  }
}

function parseEmailAddressHeader(raw: string): { name: string | null; email: string } {
  const trimmed = (raw || "").trim();
  const angleMatch = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const name = angleMatch[1].replace(/^["']|["']$/g, "").trim() || null;
    const email = angleMatch[2].trim().toLowerCase();
    return { name, email };
  }
  const plainMatch = trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/);
  return {
    name: null,
    email: (plainMatch?.[0] || trimmed || "desconhecido@email.com").toLowerCase(),
  };
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractGmailBodies(payload: GmailPayloadPart | undefined): {
  bodyText: string;
  bodyHtml: string | null;
} {
  if (!payload) return { bodyText: "", bodyHtml: null };
  let text = "";
  let html: string | null = null;

  const walk = (part: GmailPayloadPart) => {
    const mime = (part.mimeType || "").toLowerCase();
    if (mime === "text/plain" && part.body?.data && !text) {
      text = decodeGmailBase64Url(part.body.data);
    } else if (mime === "text/html" && part.body?.data && !html) {
      html = decodeGmailBase64Url(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) walk(child);
    }
  };
  walk(payload);

  if (!text && html) {
    text = String(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  return {
    bodyText: text.slice(0, 12000),
    bodyHtml: html ? String(html).slice(0, 30000) : null,
  };
}

export async function syncRecentGmailMessagesForOrg(
  admin: SupabaseClient,
  organizationId: string,
  tenantId: string,
  maxPerBox = 5
): Promise<{
  ok: boolean;
  importedReceived: number;
  importedSent: number;
  error?: string;
}> {
  const auth = await getValidGoogleTokenForOrg(
    admin,
    organizationId,
    "google_mail",
    "custom_email"
  );
  if (!auth) {
    return {
      ok: false,
      importedReceived: 0,
      importedSent: 0,
      error: "Conta Gmail não conectada ou token expirado.",
    };
  }

  const ownerEmail = String(
    auth.publicConfig.connectedEmail || auth.publicConfig.fromEmail || ""
  )
    .trim()
    .toLowerCase();

  let importedReceived = 0;
  let importedSent = 0;

  const syncBox = async (query: "in:inbox" | "in:sent", direction: "inbound" | "outbound") => {
    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=${Math.min(10, Math.max(1, maxPerBox))}`;
    const listRes = await safeFetch(listUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${auth.accessToken}` },
    });
    if (!listRes.ok) return 0;

    const listJson = (await listRes.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string; threadId?: string }>;
    };
    const items = listJson.messages || [];
    let imported = 0;

    for (const item of items) {
      if (!item.id) continue;
      const extId = `gmail:${item.id}`;
      const { data: existingMsg } = await admin
        .from("email_messages")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("external_message_id", extId)
        .maybeSingle();
      if (existingMsg?.id) continue;

      const msgRes = await safeFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=full`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${auth.accessToken}` },
        }
      ).catch(() => null);
      if (!msgRes || !msgRes.ok) continue;

      const msgJson = (await msgRes.json().catch(() => ({}))) as {
        id?: string;
        snippet?: string;
        internalDate?: string;
        labelIds?: string[];
        payload?: GmailPayloadPart & {
          headers?: Array<{ name?: string; value?: string }>;
        };
      };

      const headers = msgJson.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => (h.name || "").toLowerCase() === name.toLowerCase())?.value || "";

      const fromParsed = parseEmailAddressHeader(getHeader("From"));
      const toParsed = parseEmailAddressHeader(getHeader("To"));
      const rawSubject = getHeader("Subject").trim() || "(Sem assunto)";
      const cleanSubject = rawSubject.replace(/^(re|fwd|enc):\s*/i, "").trim() || rawSubject;
      const createdIso = msgJson.internalDate
        ? new Date(Number(msgJson.internalDate)).toISOString()
        : new Date().toISOString();
      const isUnread =
        direction === "inbound" && Array.isArray(msgJson.labelIds)
          ? msgJson.labelIds.includes("UNREAD")
          : false;

      const participant = direction === "inbound" ? fromParsed : toParsed;
      const snippet = (msgJson.snippet || "").trim().slice(0, 260);
      const { bodyText, bodyHtml } = extractGmailBodies(msgJson.payload);

      // Find or create thread
      let threadId: string | null = null;
      const { data: existingThread } = await admin
        .from("email_threads")
        .select("id, message_count")
        .eq("tenant_id", tenantId)
        .eq("participant_email", participant.email)
        .ilike("subject", `%${cleanSubject.slice(0, 60)}%`)
        .order("last_message_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingThread?.id) {
        threadId = existingThread.id;
        await admin
          .from("email_threads")
          .update({
            snippet: snippet || bodyText.slice(0, 180),
            message_count: Number(existingThread.message_count || 0) + 1,
            last_message_at: createdIso,
            ...(isUnread ? { is_unread: true } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingThread.id);
      } else {
        const { data: contactMatch } = await admin
          .from("contacts")
          .select("id")
          .eq("tenant_id", tenantId)
          .ilike("email", participant.email)
          .limit(1)
          .maybeSingle();

        const { data: createdThread } = await admin
          .from("email_threads")
          .insert({
            tenant_id: tenantId,
            contact_id: contactMatch?.id || null,
            subject: rawSubject.slice(0, 200),
            participant_email: participant.email,
            participant_name: participant.name,
            status: direction === "outbound" ? "replied" : "pending",
            is_unread: isUnread,
            snippet: snippet || bodyText.slice(0, 180),
            message_count: 1,
            last_message_at: createdIso,
          })
          .select("id")
          .single();
        threadId = createdThread?.id || null;
      }

      if (!threadId) continue;

      const { error: msgErr } = await admin.from("email_messages").insert({
        tenant_id: tenantId,
        thread_id: threadId,
        direction,
        sender_type: direction === "inbound" ? "lead" : "human",
        from_email: fromParsed.email || ownerEmail || "gmail@flowik.online",
        to_email: toParsed.email || ownerEmail || "gmail@flowik.online",
        subject: rawSubject.slice(0, 240),
        body_text: bodyText || snippet,
        body_html: bodyHtml,
        external_message_id: extId,
        delivery_status: "delivered",
        created_at: createdIso,
      });
      if (!msgErr) imported += 1;
    }

    return imported;
  };

  try {
    importedReceived = await syncBox("in:inbox", "inbound");
    importedSent = await syncBox("in:sent", "outbound");
    return { ok: true, importedReceived, importedSent };
  } catch (err) {
    return {
      ok: false,
      importedReceived,
      importedSent,
      error: err instanceof Error ? err.message : "Falha ao sincronizar Gmail.",
    };
  }
}
