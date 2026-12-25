import crypto from "crypto";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";
import {
  decryptChannelSecrets,
  encryptChannelSecrets,
  buildMaskedSecrets,
} from "@/lib/integrations/channels";
import type { SupabaseClient } from "@supabase/supabase-js";

export type GoogleOAuthApp = "google_calendar" | "google_sheets" | "google_business";
export type GoogleOAuthReturnTo = "/crm/integracoes" | "/onboarding";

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
        parsed.app !== "google_business") ||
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
  channel: GoogleOAuthApp
): Promise<{ accessToken: string; publicConfig: Record<string, unknown> } | null> {
  const { data: row } = await admin
    .from("channel_integrations")
    .select("id, status, sync_enabled, public_config, secrets_encrypted")
    .eq("organization_id", organizationId)
    .eq("channel", channel)
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) {
    return null;
  }

  let secrets: Record<string, string>;
  try {
    secrets = decryptChannelSecrets(organizationId, channel, row.secrets_encrypted);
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
          secrets_encrypted: encryptChannelSecrets(organizationId, channel, mergedSecrets),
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
  | { ok: true; googleEventId: string; htmlLink: string | null }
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
  const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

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
        ? "Autorização do Google Calendar expirou. Reconecte em Integrações."
        : res.status === 403
        ? "Sem permissão para criar eventos no Google Calendar."
        : `Google Calendar retornou erro HTTP ${res.status}.`;
    const msg = apiMsg ? `${baseMsg} (${apiMsg})` : baseMsg;
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  const data = (await res.json()) as { id?: string; htmlLink?: string };
  if (!data.id) {
    const msg = "Google Calendar não retornou o ID do evento criado.";
    await recordCalendarSyncStatus(admin, organizationId, msg);
    return { ok: false, error: msg };
  }

  await recordCalendarSyncStatus(admin, organizationId, null);
  return { ok: true, googleEventId: data.id, htmlLink: data.htmlLink || null };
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
  }
): Promise<{ googleEventId: string; htmlLink: string | null } | null> {
  const result = await createGoogleCalendarEventDetailed(admin, organizationId, opts);
  if (!result.ok) return null;
  return { googleEventId: result.googleEventId, htmlLink: result.htmlLink };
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
      error: "Google Calendar não está conectado ou o token expirou.",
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
    return { ok: false, notConnected: true, error: "Google Calendar não está conectado." };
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

export async function readGoogleSheetPreviewForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<string | null> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) return null;

  const spreadsheetId = String(auth.publicConfig.spreadsheetId || "").trim();
  if (!spreadsheetId) return null;
  const sheetName = String(auth.publicConfig.sheetName || "Sheet1").trim() || "Sheet1";
  const range = `${sheetName}!A1:H40`;

  const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const res = await safeFetch(endpoint, {
    method: "GET",
    headers: { Authorization: `Bearer ${auth.accessToken}` },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as { values?: string[][] };
  const rows = data.values || [];
  if (rows.length === 0) return null;
  return rows
    .slice(0, 30)
    .map((r) => r.join(" | "))
    .join("\n")
    .slice(0, 2500);
}

export async function appendGoogleSheetRowForOrg(
  admin: SupabaseClient,
  organizationId: string,
  values: string[]
): Promise<boolean> {
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_sheets");
  if (!auth) return false;

  const spreadsheetId = String(auth.publicConfig.spreadsheetId || "").trim();
  if (!spreadsheetId) return false;
  const sheetName = String(auth.publicConfig.sheetName || "Leads").trim() || "Leads";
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
                  content: `Telefone: ${opts.phone || "—"} | Temperatura: ${opts.temperature || "morno"}\n${opts.summary || ""}`.slice(0, 1800),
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
