import crypto from "crypto";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";

export type MetaOAuthApp =
  | "meta_social"
  | "instagram_direct"
  | "facebook_messenger"
  | "meta_ads";

export interface MetaOAuthState {
  organizationId: string;
  tenantId: string | null;
  userId: string;
  app: MetaOAuthApp;
  returnTo?: "/crm/integracoes" | "/crm/trafego-funil" | "/crm/ofertas";
  ts: number;
}

export interface MetaAdAccount {
  id: string;
  accountId: string;
  name: string;
  currency: string;
  accountStatus: number;
  timezoneName: string | null;
}

export interface MetaManagedPage {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  instagramAccount: {
    id: string;
    username: string | null;
    name: string | null;
  } | null;
}

export interface MetaInstagramAccount {
  id: string;
  username: string | null;
  name: string | null;
}

export interface MetaAppConfig {
  appId: string;
  appSecret: string;
  configId: string | null;
  igConfigId: string | null;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

export const META_FACEBOOK_ONLY_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "pages_messaging",
] as const;

export const META_ADS_SCOPES = [
  "ads_read",
  "business_management",
] as const;

export const META_OAUTH_SCOPES = [
  ...META_FACEBOOK_ONLY_SCOPES,
  "instagram_basic",
  "instagram_manage_comments",
  "instagram_manage_messages",
] as const;

export function getMetaAppConfig(): MetaAppConfig | null {
  const appId = (readServerEnv("META_APP_ID") || readServerEnv("FACEBOOK_APP_ID") || "").trim();
  const appSecret = (
    readServerEnv("META_APP_SECRET") ||
    readServerEnv("FACEBOOK_APP_SECRET") ||
    ""
  ).trim();
  const configId =
    (
      readServerEnv("META_OAUTH_CONFIG_ID") ||
      readServerEnv("FACEBOOK_OAUTH_CONFIG_ID") ||
      ""
    ).trim() || null;
  const igConfigId =
    (
      readServerEnv("META_IG_OAUTH_CONFIG_ID") ||
      readServerEnv("INSTAGRAM_OAUTH_CONFIG_ID") ||
      ""
    ).trim() || null;

  if (!appId || !appSecret) return null;
  return { appId, appSecret, configId, igConfigId };
}

export function isMetaOAuthConfigured(): boolean {
  return Boolean(getMetaAppConfig());
}

export function getMetaWebhookVerifyToken(): string {
  return (
    readServerEnv("META_WEBHOOK_VERIFY_TOKEN") ||
    readServerEnv("AUTOMATION_WEBHOOK_SECRET") ||
    readServerEnv("CRON_SECRET") ||
    ""
  ).trim();
}

function getStateSigningKey(): string {
  const raw =
    readServerEnv("AUTOMATION_SECRETS_MASTER_KEY") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY") ||
    readServerEnv("META_APP_SECRET") ||
    readServerEnv("FACEBOOK_APP_SECRET") ||
    "";
  if (!raw) {
    throw new Error("Missing state signing secret for Meta OAuth.");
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

export function signMetaOAuthState(payload: Omit<MetaOAuthState, "ts">): string {
  const full: MetaOAuthState = { ...payload, ts: Date.now() };
  const encoded = base64UrlEncode(JSON.stringify(full));
  const sig = crypto
    .createHmac("sha256", getStateSigningKey())
    .update(encoded, "utf8")
    .digest();
  return `${encoded}.${base64UrlEncode(sig)}`;
}

export function verifyMetaOAuthState(rawState: string): MetaOAuthState | null {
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

    const parsed = JSON.parse(base64UrlDecode(encoded)) as MetaOAuthState;
    if (
      !parsed ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.userId !== "string" ||
      (parsed.app !== "meta_social" &&
        parsed.app !== "instagram_direct" &&
        parsed.app !== "facebook_messenger" &&
        parsed.app !== "meta_ads") ||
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

export function resolveMetaRedirectUri(requestOrigin: string): string {
  const appOrigin = resolvePublicAppOrigin(requestOrigin).replace(/\/+$/, "");
  return `${appOrigin}/api/integrations/meta/callback`;
}

export function buildMetaAuthUrl(
  requestOrigin: string,
  state: string,
  app: MetaOAuthApp = "meta_social"
): string | null {
  const creds = getMetaAppConfig();
  if (!creds) return null;

  const url = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  url.searchParams.set("client_id", creds.appId);
  url.searchParams.set("redirect_uri", resolveMetaRedirectUri(requestOrigin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  url.searchParams.set("auth_type", "rerequest");

  if (app === "meta_ads") {
    const adsConfigId = (readServerEnv("META_ADS_OAUTH_CONFIG_ID") || "").trim();
    if (adsConfigId) {
      url.searchParams.set("config_id", adsConfigId);
      url.searchParams.set("override_default_response_type", "true");
    } else {
      url.searchParams.set("scope", META_ADS_SCOPES.join(","));
    }
    return url.toString();
  }

  if (app === "facebook_messenger") {
    const fbOnlyConfigId = (readServerEnv("META_FB_OAUTH_CONFIG_ID") || "").trim();
    if (fbOnlyConfigId) {
      url.searchParams.set("config_id", fbOnlyConfigId);
      url.searchParams.set("override_default_response_type", "true");
    } else {
      url.searchParams.set("scope", META_FACEBOOK_ONLY_SCOPES.join(","));
    }
    return url.toString();
  }

  if (app === "instagram_direct") {
    if (creds.igConfigId) {
      url.searchParams.set("config_id", creds.igConfigId);
      url.searchParams.set("override_default_response_type", "true");
      url.searchParams.set("prompt", "login");
    } else if (creds.configId) {
      url.searchParams.set("config_id", creds.configId);
      url.searchParams.set("override_default_response_type", "true");
    } else {
      url.searchParams.set("scope", META_OAUTH_SCOPES.join(","));
    }
    return url.toString();
  }

  if (creds.configId) {
    url.searchParams.set("config_id", creds.configId);
    url.searchParams.set("override_default_response_type", "true");
  } else {
    url.searchParams.set("scope", META_OAUTH_SCOPES.join(","));
  }

  return url.toString();
}

async function safeMetaFetch(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (res.status >= 300 && res.status < 400) {
    throw new Error("Unexpected redirect from upstream Meta API");
  }
  return res;
}

export async function exchangeMetaCodeForUserToken(
  code: string,
  requestOrigin: string
): Promise<{ accessToken: string; expiresIn: number | null }> {
  const creds = getMetaAppConfig();
  if (!creds) throw new Error("Meta OAuth not configured");

  const tokenUrl = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", creds.appId);
  tokenUrl.searchParams.set("client_secret", creds.appSecret);
  tokenUrl.searchParams.set("redirect_uri", resolveMetaRedirectUri(requestOrigin));
  tokenUrl.searchParams.set("code", code);

  const shortRes = await safeMetaFetch(tokenUrl.toString(), { method: "GET" });
  if (!shortRes.ok) {
    throw new Error(`Meta token exchange failed (${shortRes.status})`);
  }

  const shortData = (await shortRes.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!shortData.access_token) {
    throw new Error("Missing access_token from Meta");
  }

  // Upgrade to long-lived user token when available; fall back cleanly if Meta rejects it.
  try {
    const longUrl = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", creds.appId);
    longUrl.searchParams.set("client_secret", creds.appSecret);
    longUrl.searchParams.set("fb_exchange_token", shortData.access_token);

    const longRes = await safeMetaFetch(longUrl.toString(), { method: "GET" });
    if (longRes.ok) {
      const longData = (await longRes.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (longData.access_token) {
        return {
          accessToken: longData.access_token,
          expiresIn: typeof longData.expires_in === "number" ? longData.expires_in : null,
        };
      }
    }
  } catch {
    // Keep short-lived token fallback
  }

  return {
    accessToken: shortData.access_token,
    expiresIn: typeof shortData.expires_in === "number" ? shortData.expires_in : null,
  };
}

export function parseMetaPagesResponse(raw: unknown): MetaManagedPage[] {
  if (!raw || typeof raw !== "object") return [];
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const pages: MetaManagedPage[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const pageId = typeof row.id === "string" ? row.id.trim() : "";
    const pageAccessToken = typeof row.access_token === "string" ? row.access_token.trim() : "";
    if (!pageId || !pageAccessToken) continue;

    const pageName = typeof row.name === "string" && row.name.trim() ? row.name.trim() : `Página ${pageId}`;
    const igRaw = row.instagram_business_account;
    let instagramAccount: MetaManagedPage["instagramAccount"] = null;
    if (igRaw && typeof igRaw === "object") {
      const ig = igRaw as Record<string, unknown>;
      const igId = typeof ig.id === "string" ? ig.id.trim() : "";
      if (igId) {
        instagramAccount = {
          id: igId,
          username: typeof ig.username === "string" && ig.username.trim() ? ig.username.trim() : null,
          name: typeof ig.name === "string" && ig.name.trim() ? ig.name.trim() : null,
        };
      }
    }

    pages.push({ pageId, pageName, pageAccessToken, instagramAccount });
  }

  return pages;
}

export async function fetchMetaPagesAndInstagram(
  userAccessToken: string
): Promise<MetaManagedPage[]> {
  const url =
    "https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,name}&limit=50";

  const res = await safeMetaFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${userAccessToken}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Meta /me/accounts failed (${res.status})`);
  }

  const json = (await res.json()) as unknown;
  return parseMetaPagesResponse(json);
}

export function selectPrimaryMetaPage(pages: MetaManagedPage[]): MetaManagedPage | null {
  if (!Array.isArray(pages) || pages.length === 0) return null;
  const withInstagram = pages.find((p) => p.instagramAccount !== null);
  return withInstagram ?? pages[0] ?? null;
}

export async function subscribeMetaPageWebhooks(
  pageId: string,
  pageAccessToken: string
): Promise<boolean> {
  try {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/subscribed_apps`;
    const body = new URLSearchParams({
      subscribed_fields: "messages,messaging_postbacks,feed",
    });
    const res = await safeMetaFetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pageAccessToken}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function parseMetaAdAccountsResponse(raw: unknown): MetaAdAccount[] {
  if (!raw || typeof raw !== "object") return [];
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const accounts: MetaAdAccount[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const rawId = String(row.id || row.account_id || "").trim();
    if (!rawId) continue;

    const normalizedId = rawId.startsWith("act_") ? rawId : `act_${rawId}`;
    const accountId =
      typeof row.account_id === "string" && row.account_id.trim()
        ? row.account_id.trim()
        : normalizedId.replace(/^act_/, "");
    const name =
      typeof row.name === "string" && row.name.trim()
        ? row.name.trim()
        : `Conta ${accountId}`;
    const currency =
      typeof row.currency === "string" && row.currency.trim()
        ? row.currency.trim().toUpperCase()
        : "BRL";
    const accountStatus = Number(row.account_status ?? 0) || 0;
    const timezoneName =
      typeof row.timezone_name === "string" && row.timezone_name.trim()
        ? row.timezone_name.trim()
        : null;

    accounts.push({
      id: normalizedId,
      accountId,
      name,
      currency,
      accountStatus,
      timezoneName,
    });
  }

  return accounts;
}

export async function fetchMetaAdAccounts(
  userAccessToken: string
): Promise<MetaAdAccount[]> {
  const url =
    "https://graph.facebook.com/v21.0/me/adaccounts?fields=id,account_id,name,currency,account_status,timezone_name&limit=50";

  const res = await safeMetaFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${userAccessToken}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Meta /me/adaccounts failed (${res.status})`);
  }

  const json = (await res.json()) as unknown;
  return parseMetaAdAccountsResponse(json);
}

export function selectPrimaryMetaAdAccount(
  accounts: MetaAdAccount[]
): MetaAdAccount | null {
  if (!Array.isArray(accounts) || accounts.length === 0) return null;
  const active = accounts.find((a) => a.accountStatus === 1);
  return active ?? accounts[0] ?? null;
}

export function extractTargetIdsFromDebugToken(
  raw: unknown,
  scopePrefixes: string[]
): string[] {
  if (!raw || typeof raw !== "object") return [];
  const data = (raw as { data?: unknown }).data;
  if (!data || typeof data !== "object") return [];
  const granular = (data as { granular_scopes?: unknown }).granular_scopes;
  if (!Array.isArray(granular)) return [];

  const found = new Set<string>();
  for (const item of granular) {
    if (!item || typeof item !== "object") continue;
    const entry = item as { scope?: unknown; target_ids?: unknown };
    const scope = typeof entry.scope === "string" ? entry.scope : "";
    const matches = scopePrefixes.some(
      (prefix) => scope === prefix || scope.startsWith(prefix)
    );
    if (!matches || !Array.isArray(entry.target_ids)) continue;
    for (const rawId of entry.target_ids) {
      const id = String(rawId || "").trim();
      if (id) found.add(id);
    }
  }
  return Array.from(found);
}

/**
 * Discovers Instagram Professional accounts granted via Meta Unified Login (SUAT),
 * even when no Facebook Page is linked to the account.
 */
export async function fetchUnifiedInstagramAccounts(
  accessToken: string
): Promise<MetaInstagramAccount[]> {
  const results = new Map<string, MetaInstagramAccount>();

  // 1) Try /me/assigned_instagram_accounts first (standard for Business SUAT)
  try {
    const res = await safeMetaFetch(
      "https://graph.facebook.com/v21.0/me/assigned_instagram_accounts?fields=id,username,name&limit=50",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      }
    );
    if (res.ok) {
      const json = (await res.json().catch(() => ({}))) as { data?: unknown };
      if (Array.isArray(json.data)) {
        for (const item of json.data) {
          if (!item || typeof item !== "object") continue;
          const row = item as Record<string, unknown>;
          const id = String(row.id || "").trim();
          if (!id) continue;
          results.set(id, {
            id,
            username:
              typeof row.username === "string" && row.username.trim()
                ? row.username.trim()
                : null,
            name:
              typeof row.name === "string" && row.name.trim()
                ? row.name.trim()
                : null,
          });
        }
      }
    }
  } catch {
    // Fall through to debug_token discovery
  }

  if (results.size > 0) {
    return Array.from(results.values());
  }

  // 2) Fallback: inspect granular_scopes via /debug_token to find granted IG asset IDs
  const creds = getMetaAppConfig();
  if (!creds) return [];

  try {
    const appToken = `${creds.appId}|${creds.appSecret}`;
    const debugUrl = new URL("https://graph.facebook.com/v21.0/debug_token");
    debugUrl.searchParams.set("input_token", accessToken);
    debugUrl.searchParams.set("access_token", appToken);

    const debugRes = await safeMetaFetch(debugUrl.toString(), { method: "GET" });
    if (!debugRes.ok) return [];

    const debugJson = (await debugRes.json().catch(() => ({}))) as unknown;
    const igIds = extractTargetIdsFromDebugToken(debugJson, [
      "instagram_basic",
      "instagram_manage_messages",
      "instagram_manage_comments",
      "instagram_content_publish",
    ]).slice(0, 5);

    for (const igId of igIds) {
      try {
        const profileRes = await safeMetaFetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}?fields=id,username,name`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: "application/json",
            },
          }
        );
        if (profileRes.ok) {
          const p = (await profileRes.json().catch(() => ({}))) as Record<string, unknown>;
          results.set(igId, {
            id: igId,
            username:
              typeof p.username === "string" && p.username.trim()
                ? p.username.trim()
                : null,
            name:
              typeof p.name === "string" && p.name.trim() ? p.name.trim() : null,
          });
        } else {
          results.set(igId, { id: igId, username: null, name: null });
        }
      } catch {
        results.set(igId, { id: igId, username: null, name: null });
      }
    }
  } catch {
    return [];
  }

  return Array.from(results.values());
}

export interface MetaAdPixel {
  id: string;
  name: string;
  lastFiredTime: string | null;
  isUnavailable: boolean;
}

export function parseMetaAdPixelsResponse(raw: unknown): MetaAdPixel[] {
  if (!raw || typeof raw !== "object") return [];
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const pixels: MetaAdPixel[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = String(row.id || "").trim();
    if (!id) continue;
    pixels.push({
      id,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : `Pixel ${id}`,
      lastFiredTime:
        typeof row.last_fired_time === "string" && row.last_fired_time.trim()
          ? row.last_fired_time.trim()
          : null,
      isUnavailable: Boolean(row.is_unavailable),
    });
  }
  return pixels;
}

export async function fetchMetaAdPixels(
  adAccountId: string,
  accessToken: string
): Promise<MetaAdPixel[]> {
  const normalizedId = adAccountId.startsWith("act_")
    ? adAccountId
    : `act_${adAccountId}`;
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(normalizedId)}/adspixels?fields=id,name,last_fired_time,is_unavailable&limit=20`;

  const res = await safeMetaFetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    return [];
  }

  const json = (await res.json().catch(() => ({}))) as unknown;
  return parseMetaAdPixelsResponse(json);
}

export async function subscribeMetaInstagramWebhooks(
  igAccountId: string,
  accessToken: string
): Promise<boolean> {
  try {
    const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(igAccountId)}/subscribed_apps`;
    const body = new URLSearchParams({
      subscribed_fields: "comments,live_comments,messages",
    });
    const res = await safeMetaFetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
