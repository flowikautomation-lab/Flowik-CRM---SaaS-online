import { assertSafeExternalUrl } from "@/lib/security/validation";
import { readServerEnv, resolvePublicAppOrigin } from "@/lib/env";

export type WahaMode = "mock" | "live";

export interface WahaRuntimeConfig {
  mode: WahaMode;
  baseUrl: string;
  usingDefaultBaseUrl: boolean;
  apiKey: string | null;
  webhookHmacSecret: string | null;
  webhookPublicUrl: string;
  maxSessions: number;
  cfAccessClientId: string | null;
  cfAccessClientSecret: string | null;
}

const DEFAULT_MAX_WAHA_SESSIONS = 200;
const DEFAULT_WAHA_BASE_URL = "https://waha.189-11-190-147.sslip.io";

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

export function getWahaRuntimeConfig(requestOrigin?: string): WahaRuntimeConfig {
  const configuredMode = readServerEnv("WAHA_MODE");
  const mode: WahaMode =
    process.env.NODE_ENV === "test"
      ? configuredMode === "live"
        ? "live"
        : "mock"
      : "live";
  const envBaseUrl = readServerEnv("WAHA_BASE_URL")?.trim();
  const usingDefaultBaseUrl = !envBaseUrl;
  const rawBaseUrl = (envBaseUrl || DEFAULT_WAHA_BASE_URL)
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

  const fallbackOrigin =
    requestOrigin?.trim() ||
    readServerEnv("NEXT_PUBLIC_APP_URL") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://flowik.online";
  const appOrigin = resolvePublicAppOrigin(fallbackOrigin).replace(/\/+$/, "");

  return {
    mode,
    baseUrl,
    usingDefaultBaseUrl,
    apiKey: readServerEnv("WAHA_API_KEY")?.trim() || null,
    webhookHmacSecret: readServerEnv("WAHA_WEBHOOK_HMAC_SECRET")?.trim() || null,
    webhookPublicUrl: `${appOrigin}/api/webhooks/waha`,
    maxSessions,
    cfAccessClientId: readServerEnv("CF_ACCESS_CLIENT_ID")?.trim() || null,
    cfAccessClientSecret: readServerEnv("CF_ACCESS_CLIENT_SECRET")?.trim() || null,
  };
}
