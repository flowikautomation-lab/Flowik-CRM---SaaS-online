import crypto from "crypto";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";

export interface InstagramOAuthState {
  organizationId: string;
  tenantId: string | null;
  userId: string;
  returnTo?: "/crm/integracoes";
  ts: number;
}

export interface InstagramAppConfig {
  appId: string;
  appSecret: string;
}

export interface InstagramProfileInfo {
  igAccountId: string;
  username: string | null;
  name: string | null;
  accountType: string | null;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15_000;

export const INSTAGRAM_OAUTH_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
] as const;

export function getInstagramAppConfig(): InstagramAppConfig | null {
  const appId = (
    readServerEnv("INSTAGRAM_APP_ID") ||
    readServerEnv("META_INSTAGRAM_APP_ID") ||
    ""
  ).trim();
  const appSecret = (
    readServerEnv("INSTAGRAM_APP_SECRET") ||
    readServerEnv("META_INSTAGRAM_APP_SECRET") ||
    ""
  ).trim();

  if (!appId || !appSecret) return null;
  return { appId, appSecret };
}

export function isInstagramOAuthConfigured(): boolean {
  return Boolean(getInstagramAppConfig());
}

function getStateSigningKey(): string {
  const raw =
    readServerEnv("AUTOMATION_SECRETS_MASTER_KEY") ||
    readServerEnv("FLOWIK_ENCRYPTION_MASTER_KEY") ||
    readServerEnv("INSTAGRAM_APP_SECRET") ||
    readServerEnv("META_INSTAGRAM_APP_SECRET") ||
    readServerEnv("META_APP_SECRET") ||
    "";
  if (!raw) {
    throw new Error("Missing state signing secret for Instagram OAuth.");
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

export function signInstagramOAuthState(
  payload: Omit<InstagramOAuthState, "ts">
): string {
  const full: InstagramOAuthState = { ...payload, ts: Date.now() };
  const encoded = base64UrlEncode(JSON.stringify(full));
  const sig = crypto
    .createHmac("sha256", getStateSigningKey())
    .update(encoded, "utf8")
    .digest();
  return `${encoded}.${base64UrlEncode(sig)}`;
}

export function verifyInstagramOAuthState(
  rawState: string
): InstagramOAuthState | null {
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

    const parsed = JSON.parse(base64UrlDecode(encoded)) as InstagramOAuthState;
    if (
      !parsed ||
      typeof parsed.organizationId !== "string" ||
      typeof parsed.userId !== "string" ||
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

export function resolveInstagramRedirectUri(requestOrigin: string): string {
  const appOrigin = resolvePublicAppOrigin(requestOrigin).replace(/\/+$/, "");
  return `${appOrigin}/api/integrations/instagram/callback`;
}

export function buildInstagramAuthUrl(
  requestOrigin: string,
  state: string
): string | null {
  const creds = getInstagramAppConfig();
  if (!creds) return null;

  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("enable_fb_login", "0");
  url.searchParams.set("force_authentication", "1");
  url.searchParams.set("client_id", creds.appId);
  url.searchParams.set("redirect_uri", resolveInstagramRedirectUri(requestOrigin));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", INSTAGRAM_OAUTH_SCOPES.join(","));
  url.searchParams.set("state", state);
  return url.toString();
}

async function safeIgFetch(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (res.status >= 300 && res.status < 400) {
    throw new Error("Unexpected redirect from upstream Instagram API");
  }
  return res;
}

export async function exchangeInstagramCodeForToken(
  code: string,
  requestOrigin: string
): Promise<{ accessToken: string; userId: string | null; expiresIn: number | null }> {
  const creds = getInstagramAppConfig();
  if (!creds) throw new Error("Instagram OAuth not configured");

  const body = new URLSearchParams({
    client_id: creds.appId,
    client_secret: creds.appSecret,
    grant_type: "authorization_code",
    redirect_uri: resolveInstagramRedirectUri(requestOrigin),
    code,
  });

  const shortRes = await safeIgFetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!shortRes.ok) {
    throw new Error(`Instagram token exchange failed (${shortRes.status})`);
  }

  const shortData = (await shortRes.json()) as {
    access_token?: string;
    user_id?: string | number;
    data?: Array<{ access_token?: string; user_id?: string | number }>;
  };
  const firstEntry = Array.isArray(shortData.data) ? shortData.data[0] : undefined;
  const shortToken = shortData.access_token || firstEntry?.access_token || "";
  const rawUserId = shortData.user_id ?? firstEntry?.user_id;
  const userId = rawUserId !== undefined && rawUserId !== null ? String(rawUserId) : null;

  if (!shortToken) {
    throw new Error("Missing access_token from Instagram");
  }

  // Upgrade to 60-day long-lived token when supported; fall back cleanly otherwise.
  try {
    const longUrl = new URL("https://graph.instagram.com/access_token");
    longUrl.searchParams.set("grant_type", "ig_exchange_token");
    longUrl.searchParams.set("client_secret", creds.appSecret);
    longUrl.searchParams.set("access_token", shortToken);

    const longRes = await safeIgFetch(longUrl.toString(), { method: "GET" });
    if (longRes.ok) {
      const longData = (await longRes.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (longData.access_token) {
        return {
          accessToken: longData.access_token,
          userId,
          expiresIn: typeof longData.expires_in === "number" ? longData.expires_in : null,
        };
      }
    }
  } catch {
    // Keep short-lived token fallback
  }

  return {
    accessToken: shortToken,
    userId,
    expiresIn: null,
  };
}

export async function fetchInstagramProfile(
  accessToken: string
): Promise<InstagramProfileInfo> {
  const url = `https://graph.instagram.com/v21.0/me?fields=user_id,id,username,name,account_type&access_token=${encodeURIComponent(accessToken)}`;
  const res = await safeIgFetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Instagram /me profile fetch failed (${res.status})`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const igAccountId = String(data.user_id || data.id || "").trim();
  if (!igAccountId) {
    throw new Error("Missing Instagram account ID in /me response");
  }

  return {
    igAccountId,
    username:
      typeof data.username === "string" && data.username.trim()
        ? data.username.trim()
        : null,
    name:
      typeof data.name === "string" && data.name.trim() ? data.name.trim() : null,
    accountType:
      typeof data.account_type === "string" && data.account_type.trim()
        ? data.account_type.trim()
        : null,
  };
}

export async function subscribeInstagramAccountWebhooks(
  igAccountId: string,
  accessToken: string
): Promise<boolean> {
  try {
    const endpoint = `https://graph.instagram.com/v21.0/${encodeURIComponent(igAccountId)}/subscribed_apps?subscribed_fields=comments,live_comments,messages&access_token=${encodeURIComponent(accessToken)}`;
    const res = await safeIgFetch(endpoint, { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}
