import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Reads a server-side environment variable or Cloudflare Worker binding/secret at runtime.
 * Prefers Cloudflare Workers runtime `env` via `getCloudflareContext()`, then falls back
 * to dynamic `process.env[key]` lookup so Next.js cannot statically inline `undefined`
 * at build time when Build variables are omitted.
 */
export function readServerEnv(key: string): string | undefined {
  try {
    const ctx = getCloudflareContext();
    const cfEnv = ctx?.env as Record<string, unknown> | undefined;
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === "string" && cfVal.length > 0) {
      return cfVal;
    }
  } catch {
    // Outside Cloudflare Workers request context (local Node dev / Vitest / build)
  }

  const envMap = process.env as Record<string, string | undefined>;
  const nodeVal = envMap[key];
  return typeof nodeVal === "string" && nodeVal.length > 0 ? nodeVal : undefined;
}

function isLocalhostHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

/**
 * Resolves the public application origin for server-generated redirects (e.g. Stripe Checkout/Portal).
 * Prevents a stray `NEXT_PUBLIC_APP_URL=http://localhost:3000` from hijacking production redirects.
 */
export function resolvePublicAppOrigin(requestOrigin: string): string {
  const cleanRequestOrigin = requestOrigin.trim().replace(/\/+$/, "");
  const configured = (
    readServerEnv("NEXT_PUBLIC_APP_URL") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (!configured) {
    return cleanRequestOrigin;
  }

  try {
    const reqUrl = new URL(cleanRequestOrigin);
    const cfgUrl = new URL(configured);
    if (isLocalhostHostname(cfgUrl.hostname) && !isLocalhostHostname(reqUrl.hostname)) {
      return cleanRequestOrigin;
    }
    return configured;
  } catch {
    return cleanRequestOrigin;
  }
}
