#!/usr/bin/env node
/**
 * Live WAHA smoke-test script (server-side / CLI only).
 * NEVER prints WAHA_API_KEY, WAHA_WEBHOOK_HMAC_SECRET, or QR bytes/base64.
 *
 * Usage:
 *   node scripts/verify-waha-live.mjs
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DEFAULT_TEST_BASE_URL = "https://waha.189-11-190-147.sslip.io";

function loadEnvLocalIfPresent() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    if (process.env[key] !== undefined) continue;
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function assertHttpsOrigin(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("WAHA_BASE_URL must use HTTPS.");
  }
  return parsed.origin;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  loadEnvLocalIfPresent();

  const rawBaseUrl = (process.env.WAHA_BASE_URL || DEFAULT_TEST_BASE_URL).trim().replace(/\/+$/, "");
  const origin = assertHttpsOrigin(rawBaseUrl);
  const apiKey = process.env.WAHA_API_KEY?.trim() || "";
  const hmacSecret = process.env.WAHA_WEBHOOK_HMAC_SECRET?.trim() || "";
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://app.flowik.online")
    .trim()
    .replace(/\/+$/, "");
  const webhookUrl = `${appOrigin}/api/webhooks/waha`;

  const cfHeaders = {};
  if (process.env.CF_ACCESS_CLIENT_ID?.trim() && process.env.CF_ACCESS_CLIENT_SECRET?.trim()) {
    cfHeaders["CF-Access-Client-Id"] = process.env.CF_ACCESS_CLIENT_ID.trim();
    cfHeaders["CF-Access-Client-Secret"] = process.env.CF_ACCESS_CLIENT_SECRET.trim();
  }

  console.log(`[WAHA smoke] Target host: ${origin}`);

  // 1. Public health check (/ping)
  const pingRes = await fetch(`${origin}/ping`, {
    headers: cfHeaders,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  console.log(`[WAHA smoke] GET /ping -> HTTP ${pingRes.status}`);
  if (!pingRes.ok) {
    process.exitCode = 1;
    return;
  }

  // 2. If WAHA_API_KEY is missing, verify auth gate and exit cleanly with code 2
  if (!apiKey) {
    const probeRes = await fetch(`${origin}/api/server/version`, {
      headers: cfHeaders,
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    console.log(`[WAHA smoke] GET /api/server/version (unauthenticated) -> HTTP ${probeRes.status}`);
    console.log("");
    console.log("WAHA_API_KEY is not configured in .env.local (or current environment).");
    console.log("To run the full authenticated lifecycle smoke test (version -> create -> QR -> status -> logout/stop/delete):");
    console.log("  1. Set WAHA_BASE_URL=https://waha.189-11-190-147.sslip.io");
    console.log("  2. Set WAHA_API_KEY=<your-waha-api-key>");
    console.log("  3. Set WAHA_WEBHOOK_HMAC_SECRET=<your-hmac-secret>");
    console.log("  4. Re-run: node scripts/verify-waha-live.mjs");
    process.exitCode = 2;
    return;
  }

  const authHeaders = {
    "X-Api-Key": apiKey,
    ...cfHeaders,
  };

  // 3. Authenticated version check
  let verRes = await fetch(`${origin}/api/server/version`, {
    headers: { ...authHeaders, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  let verEndpoint = "/api/server/version";
  if (verRes.status === 404) {
    verEndpoint = "/api/version";
    verRes = await fetch(`${origin}/api/version`, {
      headers: { ...authHeaders, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  }

  if (!verRes.ok) {
    console.error(`[WAHA smoke] ${verEndpoint} failed -> HTTP ${verRes.status}`);
    process.exitCode = 1;
    return;
  }
  const versionInfo = await verRes.json().catch(() => ({}));
  console.log(
    `[WAHA smoke] ${verEndpoint} -> HTTP ${verRes.status} | version=${versionInfo.version ?? "unknown"} engine=${versionInfo.engine ?? "unknown"} tier=${versionInfo.tier ?? "unknown"}`
  );

  // 4. Create & start temporary smoke-test session
  const tempSessionName = `ws_smoke_${crypto.randomBytes(4).toString("hex")}`;
  const effectiveHmac = hmacSecret || crypto.randomBytes(24).toString("hex");
  const sessionPayload = {
    name: tempSessionName,
    start: true,
    config: {
      noweb: { store: { enabled: true, fullSync: false } },
      webhooks: [
        {
          url: webhookUrl,
          events: ["message", "session.status"],
          hmac: { key: effectiveHmac },
          retries: { policy: "exponential", delaySeconds: 2, attempts: 5 },
        },
      ],
    },
  };

  let created = false;
  try {
    let createRes = await fetch(`${origin}/api/sessions`, {
      method: "POST",
      headers: { ...authHeaders, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(sessionPayload),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });

    if (createRes.status === 404 || createRes.status === 405) {
      createRes = await fetch(`${origin}/api/sessions/start`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: tempSessionName, config: sessionPayload.config }),
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
    }

    if (!createRes.ok) {
      const errText = (await createRes.text().catch(() => "")).toLowerCase();
      if (createRes.status === 422 && (errText.includes("core") || errText.includes("default"))) {
        console.log("[WAHA smoke] Create session returned HTTP 422 -> tier appears to be CORE (1-session 'default' limit).");
        process.exitCode = 0;
        return;
      }
      console.error(`[WAHA smoke] Session create failed -> HTTP ${createRes.status}`);
      process.exitCode = 1;
      return;
    }

    created = true;
    const createJson = await createRes.json().catch(() => ({}));
    console.log(`[WAHA smoke] Created session -> HTTP ${createRes.status} | status=${createJson.status ?? "unknown"}`);

    // 5. Poll QR image (up to 5 attempts, 2s apart) — NEVER print QR content
    let qrVerified = false;
    const encoded = encodeURIComponent(tempSessionName);
    for (let attempt = 1; attempt <= 5; attempt++) {
      await sleep(2_000);
      const qrRes = await fetch(`${origin}/api/${encoded}/auth/qr?format=image`, {
        headers: { ...authHeaders, Accept: "image/png" },
        redirect: "error",
        signal: AbortSignal.timeout(12_000),
      });

      if (qrRes.ok) {
        const ct = (qrRes.headers.get("content-type") || "").toLowerCase();
        let buf;
        if (ct.includes("application/json")) {
          const j = await qrRes.json().catch(() => ({}));
          buf = Buffer.from(String(j.data || "").replace(/^data:image\/png;base64,/i, ""), "base64");
        } else {
          buf = Buffer.from(await qrRes.arrayBuffer());
        }
        const validPng = buf.length >= 64 && buf.subarray(0, 8).equals(PNG_MAGIC);
        console.log(
          `[WAHA smoke] QR attempt ${attempt} -> HTTP ${qrRes.status} | ct=${ct || "unknown"} bytes=${buf.length} validPng=${validPng}`
        );
        if (validPng) {
          qrVerified = true;
          break;
        }
      } else {
        console.log(`[WAHA smoke] QR attempt ${attempt} -> HTTP ${qrRes.status}`);
      }
    }

    // 6. Status check
    const statusRes = await fetch(`${origin}/api/sessions/${encoded}`, {
      headers: { ...authHeaders, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    const statusJson = await statusRes.json().catch(() => ({}));
    console.log(`[WAHA smoke] Status check -> HTTP ${statusRes.status} | status=${statusJson.status ?? "unknown"}`);

    if (!qrVerified) {
      console.warn("[WAHA smoke] Warning: valid PNG QR was not ready within 5 polling attempts.");
    }
  } finally {
    if (created) {
      const encoded = encodeURIComponent(tempSessionName);
      for (const [label, method, endpoint] of [
        ["logout", "POST", `/api/sessions/${encoded}/logout`],
        ["stop", "POST", `/api/sessions/${encoded}/stop`],
        ["delete", "DELETE", `/api/sessions/${encoded}`],
      ]) {
        try {
          const r = await fetch(`${origin}${endpoint}`, {
            method,
            headers: { ...authHeaders, Accept: "application/json" },
            redirect: "error",
            signal: AbortSignal.timeout(10_000),
          });
          console.log(`[WAHA smoke] Cleanup ${label} -> HTTP ${r.status}`);
        } catch {
          console.warn(`[WAHA smoke] Cleanup ${label} encountered network error.`);
        }
      }
      try {
        const verifyGone = await fetch(`${origin}/api/sessions/${encoded}`, {
          headers: { ...authHeaders, Accept: "application/json" },
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        });
        console.log(`[WAHA smoke] Verify deleted -> HTTP ${verifyGone.status} (expected 404)`);
      } catch {
        console.warn("[WAHA smoke] Verify deleted encountered network error.");
      }
    }
  }
}

main().catch((err) => {
  console.error(`[WAHA smoke] Unexpected error: ${err instanceof Error ? err.message : "unknown"}`);
  process.exitCode = 1;
});
