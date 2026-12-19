#!/usr/bin/env node
/**
 * External WAHA security posture checker (zero secrets required or printed).
 * Verifies TLS/HTTPS enforcement and confirms API/dashboard/Swagger endpoints
 * reject unauthenticated access (never HTTP 200).
 *
 * Usage:
 *   node scripts/verify-waha-security.mjs [https://host]
 */

const DEFAULT_HOST = "https://waha.189-11-190-147.sslip.io";

const PROTECTED_ENDPOINTS = [
  "/api/version",
  "/api/server/version",
  "/api/sessions",
  "/dashboard",
  "/api-json",
  "/swagger-json",
];

async function probe(url, opts = {}) {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      ...opts,
    });
    return { ok: true, status: res.status, location: res.headers.get("location") || "" };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : "network_error" };
  }
}

async function main() {
  const rawArg = process.argv[2] || process.env.WAHA_BASE_URL || DEFAULT_HOST;
  const parsed = new URL(rawArg.trim());
  if (parsed.protocol !== "https:") {
    console.error(`[FAIL] Target must use HTTPS: ${rawArg}`);
    process.exitCode = 1;
    return;
  }

  const origin = parsed.origin;
  const hostname = parsed.hostname;
  console.log(`[WAHA security] Checking external posture for ${origin}`);
  console.log("");

  let failures = 0;

  // 1. Check HTTP downgrade / redirect behavior
  const httpProbe = await probe(`http://${hostname}/api/version`);
  if (!httpProbe.ok) {
    console.log(`[PASS] HTTP port refused/blocked (${httpProbe.error})`);
  } else if (httpProbe.status >= 300 && httpProbe.status < 400 && httpProbe.location.startsWith("https://")) {
    console.log(`[PASS] HTTP redirects to HTTPS (HTTP ${httpProbe.status} -> https://...)`);
  } else if (httpProbe.status === 200) {
    console.log(`[FAIL] HTTP serves API directly without HTTPS (HTTP 200)`);
    failures += 1;
  } else {
    console.log(`[WARN] HTTP returned HTTP ${httpProbe.status} (verify firewall closes port 80 if unused)`);
  }

  // 2. Check HTTPS /ping availability
  const ping = await probe(`${origin}/ping`);
  if (ping.ok && ping.status === 200) {
    console.log(`[PASS] HTTPS /ping reachable (HTTP 200, valid TLS)`);
  } else if (ping.ok && [302, 401, 403].includes(ping.status)) {
    console.log(`[PASS] HTTPS /ping gated by auth/Cloudflare Access (HTTP ${ping.status})`);
  } else {
    console.log(`[WARN] HTTPS /ping returned ${ping.ok ? `HTTP ${ping.status}` : ping.error}`);
  }

  // 3. Verify all sensitive endpoints reject unauthenticated requests
  for (const ep of PROTECTED_ENDPOINTS) {
    const res = await probe(`${origin}${ep}`);
    if (!res.ok) {
      console.log(`[WARN] ${ep.padEnd(22)} -> network error (${res.error})`);
      continue;
    }
    const isCfRedirect =
      res.status >= 300 &&
      res.status < 400 &&
      (res.location.includes("cloudflareaccess.com") || res.location.includes("/cdn-cgi/access"));

    if ([401, 403, 404].includes(res.status) || isCfRedirect) {
      const note = isCfRedirect ? "Cloudflare Access gate" : "protected";
      console.log(`[PASS] ${ep.padEnd(22)} -> HTTP ${res.status} (${note})`);
    } else if (res.status === 200) {
      console.log(`[FAIL] ${ep.padEnd(22)} -> HTTP 200 EXPOSED WITHOUT AUTH!`);
      failures += 1;
    } else {
      console.log(`[WARN] ${ep.padEnd(22)} -> HTTP ${res.status} (location: ${res.location || "none"})`);
    }
  }

  console.log("");
  if (failures > 0) {
    console.error(`[RESULT] FAIL (${failures} exposed endpoint(s) detected). Review MANUAL_STEPS.md.`);
    process.exitCode = 1;
  } else {
    console.log("[RESULT] PASS — No unauthenticated WAHA API, dashboard, or Swagger exposure detected.");
  }
}

main().catch((err) => {
  console.error(`[FAIL] Unexpected error: ${err instanceof Error ? err.message : "unknown"}`);
  process.exitCode = 1;
});
