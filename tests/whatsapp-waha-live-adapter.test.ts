import crypto from "crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HttpWahaAdapter,
  WahaCapacityError,
  WahaQrNotReadyError,
  WahaSessionNotFoundError,
  WahaUnavailableError,
  __setWahaAdapterForTests,
} from "@/lib/whatsapp/waha-adapter";
import {
  __setWhatsAppRepositoryForTests,
  type WhatsAppSessionRepository,
} from "@/lib/whatsapp/session-service";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { __resetRateLimitStateForTests } from "@/lib/security/rate-limit";

const mockAuthorize = vi.fn();
const mockEmitSecurityEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/security/authorize", () => ({
  authorizeWorkspaceRequest: (...args: unknown[]) => mockAuthorize(...args),
}));

vi.mock("@/lib/security/audit", () => ({
  emitSecurityEvent: (...args: unknown[]) => mockEmitSecurityEvent(...args),
}));

import { POST as postSession } from "@/app/api/integrations/whatsapp/session/route";

const TEST_BASE_URL = "https://waha.189-11-190-147.sslip.io";
const TEST_API_KEY = "test-live-waha-key-123456";
const TEST_HMAC = "test-live-waha-hmac-654321";
const TEST_CF_ID = "cf-client-id-abc";
const TEST_CF_SECRET = "cf-client-secret-xyz";
const WEBHOOK_URL = "https://app.flowik.online/api/webhooks/waha";

// Valid minimal PNG (>= 64 bytes with PNG magic signature)
const VALID_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(96, 0x42),
]);

describe("Phase 2 — HttpWahaAdapter Live Contract Tests", () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;
  let adapter: HttpWahaAdapter;

  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitStateForTests();
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    process.env.WAHA_MODE = "live";
    process.env.WAHA_BASE_URL = TEST_BASE_URL;
    process.env.WAHA_API_KEY = TEST_API_KEY;
    process.env.WAHA_WEBHOOK_HMAC_SECRET = TEST_HMAC;
    process.env.CF_ACCESS_CLIENT_ID = TEST_CF_ID;
    process.env.CF_ACCESS_CLIENT_SECRET = TEST_CF_SECRET;
    process.env.NEXT_PUBLIC_APP_URL = "https://app.flowik.online";

    adapter = new HttpWahaAdapter();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    __setWahaAdapterForTests(null);
    __setWhatsAppRepositoryForTests(null);
    delete process.env.WAHA_MODE;
    delete process.env.WAHA_BASE_URL;
    delete process.env.WAHA_API_KEY;
    delete process.env.WAHA_WEBHOOK_HMAC_SECRET;
    delete process.env.CF_ACCESS_CLIENT_ID;
    delete process.env.CF_ACCESS_CLIENT_SECRET;
  });

  it("createAndStartSession sends NOWEB store, HMAC webhook, exponential retries, X-Api-Key, CF headers, and redirect:manual", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "SCAN_QR_CODE", me: null }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "ws_abc123",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot).toEqual({ status: "scan_qr", phoneLast4: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${TEST_BASE_URL}/api/sessions`);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");

    const headers = init.headers as Headers;
    expect(headers.get("x-api-key")).toBe(TEST_API_KEY);
    expect(headers.get("cf-access-client-id")).toBe(TEST_CF_ID);
    expect(headers.get("cf-access-client-secret")).toBe(TEST_CF_SECRET);

    const payload = JSON.parse(String(init.body));
    expect(payload.name).toBe("ws_abc123");
    expect(payload.start).toBe(true);
    expect(payload.config.noweb.store.enabled).toBe(true);
    expect(payload.config.webhooks[0]).toEqual({
      url: WEBHOOK_URL,
      events: ["message", "session.status"],
      hmac: { key: TEST_HMAC },
      retries: { policy: "exponential", delaySeconds: 2, attempts: 5 },
    });
  });

  it("handles 409 already exists by PUT config -> POST start -> GET status", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("already exists", { status: 409 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: "WORKING", me: { id: "5541999994321@c.us" } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "ws_existing",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot).toEqual({ status: "connected", phoneLast4: "4321" });
    expect(fetchMock.mock.calls.map((c) => `${c[1].method} ${c[0]}`)).toEqual([
      `POST ${TEST_BASE_URL}/api/sessions`,
      `PUT ${TEST_BASE_URL}/api/sessions/ws_existing`,
      `POST ${TEST_BASE_URL}/api/sessions/ws_existing/start`,
      `GET ${TEST_BASE_URL}/api/sessions/ws_existing`,
    ]);
    const putBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(putBody.name).toBe("ws_existing");
    expect(putBody.config.webhooks[0].url).toBe(WEBHOOK_URL);
  });

  it("falls back to legacy POST /api/sessions/start when POST /api/sessions returns 404/405", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("Not found", { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "STARTING" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        })
      );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "ws_legacy",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot.status).toBe("connecting");
    expect(fetchMock.mock.calls[1][0]).toBe(`${TEST_BASE_URL}/api/sessions/start`);
  });

  it("throws WahaCapacityError on WAHA Core 422 limit and maps to 503 no_capacity in route", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "WAHA Core supports only one default session" }), {
        status: 422,
      })
    );

    await expect(
      adapter.createAndStartSession({
        sessionName: "ws_second",
        webhookUrl: WEBHOOK_URL,
        webhookHmacSecret: TEST_HMAC,
      })
    ).rejects.toBeInstanceOf(WahaCapacityError);

    // Also verify POST /api/integrations/whatsapp/session maps WahaCapacityError -> 503 no_capacity
    const wsId = "11111111-1111-4111-8111-111111111111";
    mockAuthorize.mockResolvedValue({
      ok: true,
      ctx: {
        requestId: "req-cap-1",
        userId: "00000000-0000-4000-8000-000000000001",
        userEmail: "owner@test.com",
        organizationId: wsId,
        role: "owner",
        mfaLevel: "aal2",
        lastSignInAt: new Date().toISOString(),
        entitlements: {
          planSlug: "business",
          subscriptionStatus: "active",
          effectiveLimits: {},
          enabledFeatures: [],
          isTrial: false,
          readOnly: false,
          aiPaused: false,
          trialEndsAt: null,
        },
        ipAddress: "127.0.0.1",
      },
    });

    const repo: WhatsAppSessionRepository = {
      resolveTenantId: async () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      listWorkspaceSessions: async () => [],
      findWorkspaceSessionById: async () => null,
      findSessionByWahaName: async () => null,
      countGlobalActiveSessions: async () => 0,
      upsertSession: async () => {
        throw new Error("should not persist");
      },
      updateStatusViaRpc: async () => null,
      syncChannelIntegrationStatus: async () => undefined,
      enqueueWebhookEvent: async () => ({ duplicate: false }),
      recordFirstRealLeadMilestone: async () => undefined,
    };
    __setWhatsAppRepositoryForTests(repo);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "WAHA Core supports only one default session" }), {
        status: 422,
      })
    );

    const res = await postSession(
      new NextRequest("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        headers: {
          host: "app.flowik.online",
          origin: "https://app.flowik.online",
          "content-type": "application/json",
        },
        body: JSON.stringify({ acceptRisk: true }),
      })
    );
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("WAHA Core");
    expect(text).not.toContain(TEST_API_KEY);
    expect(JSON.parse(text)).toMatchObject({ status: "no_capacity", code: "no_capacity" });
  });

  it("fails closed when WAHA_API_KEY or WAHA_WEBHOOK_HMAC_SECRET is missing", async () => {
    delete process.env.WAHA_API_KEY;
    await expect(adapter.getServerVersion()).rejects.toBeInstanceOf(WahaUnavailableError);

    process.env.WAHA_API_KEY = TEST_API_KEY;
    await expect(
      adapter.createAndStartSession({
        sessionName: "ws_nohmac",
        webhookUrl: WEBHOOK_URL,
        webhookHmacSecret: "",
      })
    ).rejects.toBeInstanceOf(WahaUnavailableError);
  });

  it("getQrImage parses binary PNG and JSON base64, rejects invalid bytes, and maps error statuses", async () => {
    // 1. Raw binary PNG
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(VALID_PNG), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    );
    const binQr = await adapter.getQrImage("ws_1");
    expect(binQr.buffer.equals(VALID_PNG)).toBe(true);
    expect(binQr.expiresInSeconds).toBe(20);

    // 2. JSON base64 payload
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ mimetype: "image/png", data: VALID_PNG.toString("base64") }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const jsonQr = await adapter.getQrImage("ws_1");
    expect(jsonQr.buffer.equals(VALID_PNG)).toBe(true);

    // 3. Corrupted non-PNG bytes -> WahaQrNotReadyError
    fetchMock.mockResolvedValueOnce(
      new Response(Buffer.from("not-a-png-image-payload"), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    );
    await expect(adapter.getQrImage("ws_1")).rejects.toBeInstanceOf(WahaQrNotReadyError);

    // 4. 404 -> WahaSessionNotFoundError
    fetchMock.mockResolvedValueOnce(new Response("missing", { status: 404 }));
    await expect(adapter.getQrImage("ws_missing")).rejects.toBeInstanceOf(WahaSessionNotFoundError);

    // 5. 422 -> WahaQrNotReadyError
    fetchMock.mockResolvedValueOnce(new Response("not ready", { status: 422 }));
    await expect(adapter.getQrImage("ws_1")).rejects.toBeInstanceOf(WahaQrNotReadyError);

    // 6. 500 -> WahaUnavailableError
    fetchMock.mockResolvedValueOnce(new Response("boom", { status: 500 }));
    await expect(adapter.getQrImage("ws_1")).rejects.toBeInstanceOf(WahaUnavailableError);
  });

  it("logoutAndDeleteSession executes logout -> stop -> delete and tolerates 404/422 on logout/stop", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("already logged out", { status: 422 }))
      .mockResolvedValueOnce(new Response("already stopped", { status: 404 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));

    await adapter.logoutAndDeleteSession("ws_teardown");
    expect(fetchMock.mock.calls.map((c) => `${c[1].method} ${c[0]}`)).toEqual([
      `POST ${TEST_BASE_URL}/api/sessions/ws_teardown/logout`,
      `POST ${TEST_BASE_URL}/api/sessions/ws_teardown/stop`,
      `DELETE ${TEST_BASE_URL}/api/sessions/ws_teardown`,
    ]);

    // Delete 500 -> WahaUnavailableError
    fetchMock
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("internal error", { status: 500 }));

    await expect(adapter.logoutAndDeleteSession("ws_fail")).rejects.toBeInstanceOf(
      WahaUnavailableError
    );
  });

  it("retries POST /api/sessions without noweb when GOWS/WEBJS rejects noweb config with 422", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "unknown property noweb" }), { status: 422 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "SCAN_QR_CODE" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        })
      );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "default",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot).toEqual({ status: "scan_qr", phoneLast4: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondPayload = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondPayload.config.noweb).toBeUndefined();
    expect(secondPayload.config.webhooks[0].url).toBe(WEBHOOK_URL);
  });

  it("self-heals PUT 422 by stopping session first and retrying PUT without noweb", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("already exists", { status: 409 }))
      .mockResolvedValueOnce(new Response("session running", { status: 422 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "SCAN_QR_CODE" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "default",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot).toEqual({ status: "scan_qr", phoneLast4: null });
    expect(fetchMock.mock.calls.map((c) => `${c[1].method} ${c[0]}`)).toEqual([
      `POST ${TEST_BASE_URL}/api/sessions`,
      `PUT ${TEST_BASE_URL}/api/sessions/default`,
      `POST ${TEST_BASE_URL}/api/sessions/default/stop`,
      `PUT ${TEST_BASE_URL}/api/sessions/default`,
      `POST ${TEST_BASE_URL}/api/sessions/default/start`,
      `GET ${TEST_BASE_URL}/api/sessions/default`,
    ]);
  });

  it("self-heals a stuck FAILED session by restarting, then deleting and recreating cleanly", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("already exists", { status: 409 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "FAILED" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "FAILED" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "SCAN_QR_CODE" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        })
      );

    const snapshot = await adapter.createAndStartSession({
      sessionName: "default",
      webhookUrl: WEBHOOK_URL,
      webhookHmacSecret: TEST_HMAC,
    });

    expect(snapshot).toEqual({ status: "scan_qr", phoneLast4: null });
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(`${TEST_BASE_URL}/api/sessions`);
  });

  it("getServerVersion uses /api/server/version and falls back to /api/version on 404", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ version: "2024.12.1", engine: "NOWEB", tier: "PLUS" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    const ver = await adapter.getServerVersion();
    expect(ver).toEqual({
      version: "2024.12.1",
      engine: "NOWEB",
      tier: "PLUS",
      browser: null,
    });
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      `${TEST_BASE_URL}/api/server/version`,
      `${TEST_BASE_URL}/api/version`,
    ]);
  });

  it("rejects insecure HTTP or private WAHA_BASE_URL values", async () => {
    process.env.WAHA_BASE_URL = "http://waha.189-11-190-147.sslip.io";
    await expect(adapter.getServerVersion()).rejects.toBeInstanceOf(WahaUnavailableError);

    process.env.WAHA_BASE_URL = "https://127.0.0.1:3000";
    await expect(adapter.getServerVersion()).rejects.toBeInstanceOf(WahaUnavailableError);
    expect(crypto.randomBytes(1).length).toBe(1);
  });

  it("uses the live sslip.io host as default WAHA_BASE_URL when env var is unset", () => {
    delete process.env.WAHA_BASE_URL;
    const cfg = getWahaRuntimeConfig("https://flowik.online");
    expect(cfg.baseUrl).toBe("https://waha.189-11-190-147.sslip.io");
    expect(cfg.usingDefaultBaseUrl).toBe(true);
  });

  it("rejects 3xx redirects without following them and preserves granular diagnosticCode", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "https://evil.example/steal" },
      })
    );

    await expect(
      adapter.createAndStartSession({
        sessionName: "ws_redirect_test",
        webhookUrl: WEBHOOK_URL,
        webhookHmacSecret: TEST_HMAC,
      })
    ).rejects.toMatchObject({
      name: "WahaUnavailableError",
      diagnosticCode: "http_redirect_302_cross_origin",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.redirect).toBe("manual");
  });

  it("classifies Cloudflare Access login redirects as http_redirect_302_cf_access", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/waha" },
      })
    );

    await expect(
      adapter.createAndStartSession({
        sessionName: "ws_cf_access_redirect_test",
        webhookUrl: WEBHOOK_URL,
        webhookHmacSecret: TEST_HMAC,
      })
    ).rejects.toMatchObject({
      name: "WahaUnavailableError",
      diagnosticCode: "http_redirect_302_cf_access",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
