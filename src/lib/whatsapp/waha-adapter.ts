import crypto from "crypto";
import zlib from "zlib";
import { assertSafeExternalUrl } from "@/lib/security/validation";
import {
  extractPhoneLast4,
  mapWahaStatusToManagedStatus,
  type WhatsAppSessionStatus,
} from "@/lib/whatsapp/types";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
  type WahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";

export class WahaUnavailableError extends Error {
  readonly diagnosticCode?: string;

  constructor(message = "WAHA service unavailable", diagnosticCode?: string) {
    super(message);
    this.name = "WahaUnavailableError";
    this.diagnosticCode = diagnosticCode;
  }
}

export class WahaCapacityError extends Error {
  constructor(message = "WAHA upstream capacity reached") {
    super(message);
    this.name = "WahaCapacityError";
  }
}

export class WahaQrNotReadyError extends Error {
  readonly diagnosticCode?: string;

  constructor(message = "WAHA QR code not ready", diagnosticCode?: string) {
    super(message);
    this.name = "WahaQrNotReadyError";
    this.diagnosticCode = diagnosticCode;
  }
}

export class WahaSessionNotFoundError extends Error {
  constructor(message = "WAHA session not found") {
    super(message);
    this.name = "WahaSessionNotFoundError";
  }
}

export interface WahaSessionSnapshot {
  status: WhatsAppSessionStatus;
  phoneLast4: string | null;
}

export interface WahaQrResult {
  mimeType: "image/png";
  buffer: Buffer;
  expiresInSeconds: number;
}

export interface WahaServerVersionInfo {
  version: string;
  engine: string;
  tier: string;
  browser?: string | null;
}

export interface WahaProviderAdapter {
  readonly mode: "mock" | "live";
  getServerVersion?(): Promise<WahaServerVersionInfo>;
  createAndStartSession(opts: {
    sessionName: string;
    webhookUrl: string;
    webhookHmacSecret: string;
  }): Promise<WahaSessionSnapshot>;
  restartSession?(sessionName: string): Promise<WahaSessionSnapshot>;
  getQrImage(sessionName: string): Promise<WahaQrResult>;
  getSessionStatus(sessionName: string): Promise<WahaSessionSnapshot>;
  logoutAndDeleteSession(sessionName: string): Promise<void>;
}

const PNG_MAGIC_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WAHA_FETCH_TIMEOUT_MS = 12_000;

function isValidPngBuffer(buf: Buffer): boolean {
  return buf.length >= 64 && buf.subarray(0, 8).equals(PNG_MAGIC_BYTES);
}

// ============================================================================
// Pure-Node PNG generator for deterministic, crisp 256×256 mock QR images
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function isFinderCell(row: number, col: number, originR: number, originC: number): boolean | null {
  const r = row - originR;
  const c = col - originC;
  if (r < 0 || c < 0 || r > 6 || c > 6) return null;
  if (r === 0 || r === 6 || c === 0 || c === 6) return true;
  if (r >= 2 && r <= 4 && c >= 2 && c <= 4) return true;
  return false;
}

function renderMockQrPng(seed: string): Buffer {
  const modules = 25;
  const quiet = 3;
  const totalModules = modules + quiet * 2;
  const scale = 8;
  const size = totalModules * scale;
  const canvasSize = 256;
  const offset = Math.floor((canvasSize - size) / 2);

  const hash = crypto.createHash("sha256").update(seed).digest();
  const matrix: boolean[][] = Array.from({ length: modules }, () =>
    Array.from({ length: modules }, () => false)
  );

  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      const f1 = isFinderCell(r, c, 0, 0);
      const f2 = isFinderCell(r, c, 0, modules - 7);
      const f3 = isFinderCell(r, c, modules - 7, 0);
      if (f1 !== null) matrix[r][c] = f1;
      else if (f2 !== null) matrix[r][c] = f2;
      else if (f3 !== null) matrix[r][c] = f3;
      else {
        const idx = (r * modules + c) % (hash.length * 8);
        const byte = hash[Math.floor(idx / 8)];
        matrix[r][c] = ((byte >> (idx % 8)) & 1) === 1;
      }
    }
  }

  const stride = 1 + canvasSize * 3;
  const raw = Buffer.alloc(stride * canvasSize, 0xff);
  for (let y = 0; y < canvasSize; y++) {
    raw[y * stride] = 0;
    const my = Math.floor((y - offset) / scale) - quiet;
    if (my < 0 || my >= modules) continue;
    for (let x = 0; x < canvasSize; x++) {
      const mx = Math.floor((x - offset) / scale) - quiet;
      if (mx < 0 || mx >= modules) continue;
      if (matrix[my][mx]) {
        const px = y * stride + 1 + x * 3;
        raw[px] = 0x0d;
        raw[px + 1] = 0x0d;
        raw[px + 2] = 0x12;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(canvasSize, 0);
  ihdr.writeUInt32BE(canvasSize, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    PNG_MAGIC_BYTES,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================================
// Mock WAHA Adapter (development/unit tests — zero external network calls)
// ============================================================================

interface MockSessionEntry {
  status: WhatsAppSessionStatus;
  phoneLast4: string | null;
  qrRotation: number;
  webhookUrl: string;
}

const mockSessions = new Map<string, MockSessionEntry>();
let mockUnavailable = false;

export class MockWahaAdapter implements WahaProviderAdapter {
  readonly mode = "mock" as const;

  async getServerVersion(): Promise<WahaServerVersionInfo> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    return {
      version: "mock-2026.1",
      engine: "NOWEB",
      tier: "PLUS",
      browser: null,
    };
  }

  async createAndStartSession(opts: {
    sessionName: string;
    webhookUrl: string;
    webhookHmacSecret: string;
  }): Promise<WahaSessionSnapshot> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    const existing = mockSessions.get(opts.sessionName);
    if (existing && existing.status === "connected") {
      return { status: existing.status, phoneLast4: existing.phoneLast4 };
    }
    const entry: MockSessionEntry = {
      status: "scan_qr",
      phoneLast4: null,
      qrRotation: (existing?.qrRotation ?? 0) + 1,
      webhookUrl: opts.webhookUrl,
    };
    mockSessions.set(opts.sessionName, entry);
    return { status: entry.status, phoneLast4: entry.phoneLast4 };
  }

  async restartSession(sessionName: string): Promise<WahaSessionSnapshot> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    const entry = mockSessions.get(sessionName);
    if (!entry) {
      throw new WahaSessionNotFoundError("Mock session not found");
    }
    entry.status = "scan_qr";
    entry.qrRotation += 1;
    return { status: entry.status, phoneLast4: entry.phoneLast4 };
  }

  async getQrImage(sessionName: string): Promise<WahaQrResult> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    const entry = mockSessions.get(sessionName);
    if (!entry) {
      throw new WahaSessionNotFoundError("Mock session not found");
    }
    if (entry.status === "connected") {
      throw new WahaQrNotReadyError("Session already connected");
    }
    entry.qrRotation += 1;
    const buffer = renderMockQrPng(`${sessionName}:rot:${entry.qrRotation}`);
    return {
      mimeType: "image/png",
      buffer,
      expiresInSeconds: 20,
    };
  }

  async getSessionStatus(sessionName: string): Promise<WahaSessionSnapshot> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    const entry = mockSessions.get(sessionName);
    if (!entry) {
      throw new WahaSessionNotFoundError("Mock session not found");
    }
    return { status: entry.status, phoneLast4: entry.phoneLast4 };
  }

  async logoutAndDeleteSession(sessionName: string): Promise<void> {
    if (mockUnavailable) {
      throw new WahaUnavailableError("Simulated WAHA outage");
    }
    mockSessions.delete(sessionName);
  }
}

// ============================================================================
// Live HTTP WAHA Adapter (NOWEB + HMAC webhooks + host pinning + redirect block)
// ============================================================================

function parseWahaSnapshot(raw: unknown, defaultStatus: WhatsAppSessionStatus): WahaSessionSnapshot {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const me = obj.me && typeof obj.me === "object" ? (obj.me as Record<string, unknown>) : {};
  const status = obj.status ? mapWahaStatusToManagedStatus(obj.status) : defaultStatus;
  const phoneLast4 = extractPhoneLast4(me.id ?? me.user);
  return { status, phoneLast4 };
}

function isCoreLimitMessage(status: number, text: string): boolean {
  if (status !== 422 && status !== 400 && status !== 403) return false;
  const lower = text.toLowerCase();
  return (
    lower.includes("core") ||
    lower.includes("waha core") ||
    lower.includes("plus version") ||
    lower.includes("waha plus") ||
    lower.includes("only 'default'") ||
    lower.includes('only "default"') ||
    lower.includes("only one session") ||
    (lower.includes("default") && lower.includes("session"))
  );
}

function isAlreadyExistsMessage(status: number, text: string): boolean {
  if (status === 409) return true;
  if (status !== 422) return false;
  const lower = text.toLowerCase();
  return lower.includes("already exists") || lower.includes("already started");
}

function buildWahaSessionConfig(
  opts: { webhookUrl: string; webhookHmacSecret: string },
  includeNoweb = true
) {
  return {
    ...(includeNoweb
      ? {
          noweb: {
            store: {
              enabled: true,
              fullSync: false,
            },
          },
        }
      : {}),
    webhooks: [
      {
        url: opts.webhookUrl,
        events: ["message", "session.status"],
        hmac: {
          key: opts.webhookHmacSecret,
        },
        retries: {
          policy: "exponential",
          delaySeconds: 2,
          attempts: 5,
        },
      },
    ],
  };
}

export class HttpWahaAdapter implements WahaProviderAdapter {
  readonly mode = "live" as const;

  private requireConfig(): WahaRuntimeConfig & { apiKey: string } {
    let config: WahaRuntimeConfig;
    try {
      config = getWahaRuntimeConfig();
    } catch {
      throw new WahaUnavailableError("Invalid WAHA configuration", "invalid_config");
    }
    if (!config.apiKey) {
      throw new WahaUnavailableError(
        "WAHA_API_KEY is not configured for live mode",
        "missing_api_key"
      );
    }
    return { ...config, apiKey: config.apiKey };
  }

  private async wahaFetch(
    endpointPath: string,
    init: RequestInit = {}
  ): Promise<Response> {
    const config = this.requireConfig();
    const pinnedUrl = assertPinnedWahaUrl(`${config.baseUrl}${endpointPath}`, config.baseUrl);

    const headers = new Headers(init.headers);
    headers.set("X-Api-Key", config.apiKey);
    for (const [k, v] of Object.entries(buildCfAccessHeaders(config))) {
      headers.set(k, v);
    }

    const useLocalAbort = !init.signal;
    const controller = useLocalAbort ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), WAHA_FETCH_TIMEOUT_MS)
      : null;

    try {
      const res = await fetch(pinnedUrl.toString(), {
        ...init,
        headers,
        cache: "no-store",
        redirect: "manual",
        signal: init.signal ?? controller!.signal,
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location") || "";
        let targetKind = "unknown";
        if (location.toLowerCase().includes("cloudflareaccess.com")) {
          targetKind = "cf_access";
        } else if (location) {
          try {
            const resolved = new URL(location, pinnedUrl);
            targetKind = resolved.origin === pinnedUrl.origin ? "same_origin" : "cross_origin";
          } catch {
            targetKind = "invalid_location";
          }
        }
        throw new WahaUnavailableError(
          "WAHA unexpected redirect",
          `http_redirect_${res.status}_${targetKind}`
        );
      }
      return res;
    } catch (err) {
      if (err instanceof WahaUnavailableError) throw err;
      const errName = err instanceof Error ? err.name : "";
      const errMsg = err instanceof Error ? err.message.toLowerCase() : "";
      let code = "fetch_throw_error";
      if (controller?.signal.aborted || errName === "AbortError" || errName === "TimeoutError") {
        code = "fetch_throw_timeout";
      } else if (errMsg.includes("redirect")) {
        code = "fetch_throw_redirect";
      } else if (errName === "TypeError") {
        code = "fetch_throw_typeerror";
      }
      throw new WahaUnavailableError("WAHA request failed", code);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async getServerVersion(): Promise<WahaServerVersionInfo> {
    let res = await this.wahaFetch("/api/server/version", {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (res.status === 404) {
      res = await this.wahaFetch("/api/version", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
    }

    if (!res.ok) {
      throw new WahaUnavailableError(
        `WAHA version check returned HTTP ${res.status}`,
        `http_${res.status}`
      );
    }

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      version: typeof data.version === "string" ? data.version : "unknown",
      engine: typeof data.engine === "string" ? data.engine : "unknown",
      tier: typeof data.tier === "string" ? data.tier : "unknown",
      browser: typeof data.browser === "string" ? data.browser : null,
    };
  }

  async createAndStartSession(opts: {
    sessionName: string;
    webhookUrl: string;
    webhookHmacSecret: string;
  }): Promise<WahaSessionSnapshot> {
    if (!opts.webhookHmacSecret || opts.webhookHmacSecret.trim().length === 0) {
      throw new WahaUnavailableError(
        "WAHA_WEBHOOK_HMAC_SECRET is required in live mode",
        "missing_hmac_secret"
      );
    }

    // Validate webhook target strictly (HTTPS, non-private/metadata)
    assertSafeExternalUrl(opts.webhookUrl);

    const encoded = encodeURIComponent(opts.sessionName);
    const sessionConfig = buildWahaSessionConfig(
      {
        webhookUrl: opts.webhookUrl,
        webhookHmacSecret: opts.webhookHmacSecret,
      },
      true
    );
    const genericSessionConfig = buildWahaSessionConfig(
      {
        webhookUrl: opts.webhookUrl,
        webhookHmacSecret: opts.webhookHmacSecret,
      },
      false
    );

    const postCreateSession = (configBody: Record<string, unknown>) =>
      this.wahaFetch("/api/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name: opts.sessionName,
          start: true,
          config: configBody,
        }),
      });

    let createRes = await postCreateSession(sessionConfig);

    if (createRes.ok) {
      const json = await createRes.json().catch(() => ({}));
      return parseWahaSnapshot(json, "scan_qr");
    }

    let errText = await createRes.text().catch(() => "");

    if (isCoreLimitMessage(createRes.status, errText)) {
      throw new WahaCapacityError("WAHA Core single-session limit reached");
    }

    // GOWS / WEBJS engine fallback: retry once without `noweb` block on 400/422
    if (
      (createRes.status === 400 || createRes.status === 422) &&
      !isAlreadyExistsMessage(createRes.status, errText)
    ) {
      createRes = await postCreateSession(genericSessionConfig);
      if (createRes.ok) {
        const json = await createRes.json().catch(() => ({}));
        return parseWahaSnapshot(json, "scan_qr");
      }
      errText = await createRes.text().catch(() => "");
      if (isCoreLimitMessage(createRes.status, errText)) {
        throw new WahaCapacityError("WAHA Core single-session limit reached");
      }
    }

    if (isAlreadyExistsMessage(createRes.status, errText)) {
      // Update config (best-effort on older builds / stop-and-retry on 422)
      let putRes = await this.wahaFetch(`/api/sessions/${encoded}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ name: opts.sessionName, config: sessionConfig }),
      });

      if (putRes.status === 422) {
        await this.wahaFetch(`/api/sessions/${encoded}/stop`, {
          method: "POST",
          headers: { Accept: "application/json" },
        }).catch(() => undefined);

        putRes = await this.wahaFetch(`/api/sessions/${encoded}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ name: opts.sessionName, config: genericSessionConfig }),
        });
      }

      if (
        !putRes.ok &&
        putRes.status !== 400 &&
        putRes.status !== 404 &&
        putRes.status !== 405 &&
        putRes.status !== 422
      ) {
        throw new WahaUnavailableError(
          `WAHA session update returned HTTP ${putRes.status}`,
          `http_${putRes.status}`
        );
      }

      const startRes = await this.wahaFetch(`/api/sessions/${encoded}/start`, {
        method: "POST",
        headers: { Accept: "application/json" },
      });
      if (!startRes.ok && startRes.status !== 409 && startRes.status !== 422) {
        throw new WahaUnavailableError(
          `WAHA session start returned HTTP ${startRes.status}`,
          `http_${startRes.status}`
        );
      }

      let snap = await this.getSessionStatus(opts.sessionName);

      // Self-heal stuck FAILED / STOPPED sessions on WAHA 2026.x
      if (snap.status === "failed" || snap.status === "disconnected") {
        const restartRes = await this.wahaFetch(`/api/sessions/${encoded}/restart`, {
          method: "POST",
          headers: { Accept: "application/json" },
        }).catch(() => null);

        if (restartRes && restartRes.ok) {
          snap = await this.getSessionStatus(opts.sessionName).catch(() => snap);
        }

        if (snap.status === "failed") {
          await this.logoutAndDeleteSession(opts.sessionName).catch(() => undefined);
          const recreateRes = await postCreateSession(genericSessionConfig);
          if (recreateRes.ok) {
            const recreated = await recreateRes.json().catch(() => ({}));
            return parseWahaSnapshot(recreated, "scan_qr");
          }
          throw new WahaUnavailableError(
            `WAHA session recreate returned HTTP ${recreateRes.status}`,
            "session_failed"
          );
        }
      }

      return snap;
    }

    // Legacy WAHA 2024.x fallback without POST /api/sessions
    if (createRes.status === 404 || createRes.status === 405) {
      const legacyRes = await this.wahaFetch("/api/sessions/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name: opts.sessionName,
          config: sessionConfig,
        }),
      });

      if (legacyRes.ok) {
        const json = await legacyRes.json().catch(() => ({}));
        return parseWahaSnapshot(json, "scan_qr");
      }

      const legacyErr = await legacyRes.text().catch(() => "");
      if (isCoreLimitMessage(legacyRes.status, legacyErr)) {
        throw new WahaCapacityError("WAHA Core single-session limit reached");
      }
      throw new WahaUnavailableError(
        `WAHA legacy start returned HTTP ${legacyRes.status}`,
        `http_${legacyRes.status}`
      );
    }

    throw new WahaUnavailableError(
      `WAHA session create returned HTTP ${createRes.status}`,
      `http_${createRes.status}`
    );
  }

  async restartSession(sessionName: string): Promise<WahaSessionSnapshot> {
    const encoded = encodeURIComponent(sessionName);
    const restartRes = await this.wahaFetch(`/api/sessions/${encoded}/restart`, {
      method: "POST",
      headers: { Accept: "application/json" },
    }).catch(() => null);

    if (restartRes && restartRes.ok) {
      const json = await restartRes.json().catch(() => ({}));
      return parseWahaSnapshot(json, "connecting");
    }

    const startRes = await this.wahaFetch(`/api/sessions/${encoded}/start`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    if (startRes.status === 404) {
      throw new WahaSessionNotFoundError("WAHA session not found");
    }
    if (!startRes.ok && startRes.status !== 409 && startRes.status !== 422) {
      throw new WahaUnavailableError(
        `WAHA session start returned HTTP ${startRes.status}`,
        `http_${startRes.status}`
      );
    }
    return this.getSessionStatus(sessionName);
  }

  async getQrImage(sessionName: string): Promise<WahaQrResult> {
    const encoded = encodeURIComponent(sessionName);
    const res = await this.wahaFetch(`/api/${encoded}/auth/qr?format=image`, {
      method: "GET",
      headers: { Accept: "image/png, application/json" },
    });

    if (res.status === 404) {
      throw new WahaSessionNotFoundError("WAHA session not found");
    }
    if (res.status === 409 || res.status === 422) {
      const bodyText = await res.text().catch(() => "");
      const lower = bodyText.toLowerCase();
      const hint = lower.includes("starting")
        ? "session_starting"
        : lower.includes("failed")
          ? "session_failed"
          : lower.includes("stopped")
            ? "session_stopped"
            : lower.includes("working")
              ? "session_working"
              : lower.includes("status")
                ? "session_status_mismatch"
                : `http_${res.status}`;
      throw new WahaQrNotReadyError(`WAHA QR code not ready (${hint})`, hint);
    }
    if (!res.ok) {
      throw new WahaUnavailableError(
        `WAHA QR fetch returned HTTP ${res.status}`,
        `http_${res.status}`
      );
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    let buffer: Buffer;
    if (contentType.includes("application/json")) {
      const json = (await res.json().catch(() => ({}))) as { data?: string };
      if (!json.data || typeof json.data !== "string") {
        throw new WahaQrNotReadyError("WAHA returned empty QR payload", "empty_json_payload");
      }
      const cleanBase64 = json.data.replace(/^data:image\/png;base64,/i, "").trim();
      buffer = Buffer.from(cleanBase64, "base64");
    } else {
      buffer = Buffer.from(await res.arrayBuffer());
    }

    if (!isValidPngBuffer(buffer)) {
      throw new WahaQrNotReadyError("WAHA returned invalid PNG QR image", "invalid_png");
    }

    return {
      mimeType: "image/png",
      buffer,
      expiresInSeconds: 20,
    };
  }

  async getSessionStatus(sessionName: string): Promise<WahaSessionSnapshot> {
    const encoded = encodeURIComponent(sessionName);
    const res = await this.wahaFetch(`/api/sessions/${encoded}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (res.status === 404) {
      throw new WahaSessionNotFoundError("WAHA session not found");
    }
    if (!res.ok) {
      throw new WahaUnavailableError(`WAHA status check returned HTTP ${res.status}`);
    }

    const json = await res.json().catch(() => ({}));
    return parseWahaSnapshot(json, "disconnected");
  }

  async logoutAndDeleteSession(sessionName: string): Promise<void> {
    const encoded = encodeURIComponent(sessionName);

    const logoutRes = await this.wahaFetch(`/api/sessions/${encoded}/logout`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    if (!logoutRes.ok && logoutRes.status !== 404 && logoutRes.status !== 422) {
      throw new WahaUnavailableError(`WAHA logout returned HTTP ${logoutRes.status}`);
    }

    const stopRes = await this.wahaFetch(`/api/sessions/${encoded}/stop`, {
      method: "POST",
      headers: { Accept: "application/json" },
    });
    if (!stopRes.ok && stopRes.status !== 404 && stopRes.status !== 422) {
      throw new WahaUnavailableError(`WAHA stop returned HTTP ${stopRes.status}`);
    }

    const deleteRes = await this.wahaFetch(`/api/sessions/${encoded}`, {
      method: "DELETE",
      headers: { Accept: "application/json" },
    });
    if (!deleteRes.ok && deleteRes.status !== 404) {
      throw new WahaUnavailableError(`WAHA delete returned HTTP ${deleteRes.status}`);
    }
  }
}

const defaultMockAdapter = new MockWahaAdapter();
const defaultHttpAdapter = new HttpWahaAdapter();
let overrideAdapter: WahaProviderAdapter | null = null;

export function getWahaAdapter(): WahaProviderAdapter {
  if (overrideAdapter) return overrideAdapter;
  if (process.env.NODE_ENV !== "test") return defaultHttpAdapter;
  const config = getWahaRuntimeConfig();
  return config.mode === "live" ? defaultHttpAdapter : defaultMockAdapter;
}

export function __setWahaAdapterForTests(adapter: WahaProviderAdapter | null): void {
  overrideAdapter = adapter;
}

export function __resetMockWahaForTests(): void {
  mockSessions.clear();
  mockUnavailable = false;
  overrideAdapter = null;
}

export function __setMockWahaUnavailable(flag: boolean): void {
  mockUnavailable = flag;
}

export function __setMockWahaSessionState(
  sessionName: string,
  status: WhatsAppSessionStatus,
  phoneLast4: string | null = null
): void {
  const prev = mockSessions.get(sessionName);
  mockSessions.set(sessionName, {
    status,
    phoneLast4,
    qrRotation: prev?.qrRotation ?? 1,
    webhookUrl: prev?.webhookUrl ?? "https://app.flowik.online/api/webhooks/waha",
  });
}

export function __getMockWahaSessionsForTests(): Map<string, MockSessionEntry> {
  return mockSessions;
}
