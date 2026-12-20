import { assertSafeExternalUrl } from "@/lib/security/validation";
import { readServerEnv } from "@/lib/env";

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
  const mode: WahaMode = readServerEnv("WAHA_MODE") === "live" ? "live" : "mock";
  const rawBaseUrl = (readServerEnv("WAHA_BASE_URL") || DEFAULT_WAHA_BASE_URL)
    .trim()
    .replace(/\/+$/, "");

  // Validate configured URL strictly via SSRF guard (HTTPS, no private/metadata hosts)
  const validatedBase = assertSafeExternalUrl(rawBaseUrl);
  const baseUrl = `${validatedBase.origin}${validatedBase.pathname}`.replace(/\/+$/, "");

  const rawMax = Number(readServerEnv("MAX_WAHA_SESSIONS") ?? DEFAULT_MAX_WAHA_SESSIONS);
  const maxSessions =
    Number.isFinite(rawMax) && Number.isInteger(rawMax) && rawMax > 0
      ? rawMax
      : DEFAULT_MAX_WAHA_SESSIONS;

  const appOrigin = (readServerEnv("NEXT_PUBLIC_APP_URL") || "https://app.flowik.online")
    .trim()
    .replace(/\/+$/, "");

  return {
    mode,
    baseUrl,
    apiKey: readServerEnv("WAHA_API_KEY")?.trim() || null,
    webhookHmacSecret: readServerEnv("WAHA_WEBHOOK_HMAC_SECRET")?.trim() || null,
    webhookPublicUrl: `${appOrigin}/api/webhooks/waha`,
    maxSessions,
    cfAccessClientId: readServerEnv("CF_ACCESS_CLIENT_ID")?.trim() || null,
    cfAccessClientSecret: readServerEnv("CF_ACCESS_CLIENT_SECRET")?.trim() || null,
  };
}
