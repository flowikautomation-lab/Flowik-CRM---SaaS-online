import { assertSafeExternalUrl } from "@/lib/security/validation";

export type WahaMode = "mock" | "live";

export interface WahaRuntimeConfig {
  mode: WahaMode;
  baseUrl: string;
  apiKey: string | null;
  webhookHmacSecret: string | null;
  webhookPublicUrl: string;
  maxSessions: number;
  cfAccessClientId: string | null;
  cfAccessClientSecret: string | null;
}

const DEFAULT_MAX_WAHA_SESSIONS = 10;
const DEFAULT_WAHA_BASE_URL = "https://waha.flowik.online";

/**
 * Ensures any outbound WAHA request URL strictly shares the exact origin
 * (scheme + hostname + port) of the server-configured `WAHA_BASE_URL`.
 * Prevents SSRF and cross-host redirects.
 */
export function assertPinnedWahaUrl(targetUrl: string, configuredBaseUrl: string): URL {
  const base = assertSafeExternalUrl(configuredBaseUrl);
  const target = assertSafeExternalUrl(targetUrl);

  if (target.origin !== base.origin) {
    throw new Error("WAHA outbound request blocked: host mismatch against WAHA_BASE_URL.");
  }

  return target;
}

export function buildCfAccessHeaders(config: Pick<WahaRuntimeConfig, "cfAccessClientId" | "cfAccessClientSecret">): Record<string, string> {
  if (!config.cfAccessClientId || !config.cfAccessClientSecret) {
    return {};
  }
  return {
    "CF-Access-Client-Id": config.cfAccessClientId,
    "CF-Access-Client-Secret": config.cfAccessClientSecret,
  };
}

export function getWahaRuntimeConfig(): WahaRuntimeConfig {
  const mode: WahaMode = process.env.WAHA_MODE === "live" ? "live" : "mock";
  const rawBaseUrl = (process.env.WAHA_BASE_URL || DEFAULT_WAHA_BASE_URL).trim().replace(/\/+$/, "");

  // Validate configured URL strictly via SSRF guard (HTTPS, no private/metadata hosts)
  const validatedBase = assertSafeExternalUrl(rawBaseUrl);
  const baseUrl = `${validatedBase.origin}${validatedBase.pathname}`.replace(/\/+$/, "");

  const rawMax = Number(process.env.MAX_WAHA_SESSIONS ?? DEFAULT_MAX_WAHA_SESSIONS);
  const maxSessions =
    Number.isFinite(rawMax) && Number.isInteger(rawMax) && rawMax > 0
      ? rawMax
      : DEFAULT_MAX_WAHA_SESSIONS;

  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://app.flowik.online")
    .trim()
    .replace(/\/+$/, "");

  return {
    mode,
    baseUrl,
    apiKey: process.env.WAHA_API_KEY?.trim() || null,
    webhookHmacSecret: process.env.WAHA_WEBHOOK_HMAC_SECRET?.trim() || null,
    webhookPublicUrl: `${appOrigin}/api/webhooks/waha`,
    maxSessions,
    cfAccessClientId: process.env.CF_ACCESS_CLIENT_ID?.trim() || null,
    cfAccessClientSecret: process.env.CF_ACCESS_CLIENT_SECRET?.trim() || null,
  };
}
