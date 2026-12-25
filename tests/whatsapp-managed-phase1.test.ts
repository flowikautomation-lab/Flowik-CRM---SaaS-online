import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateWorkspaceAccess } from "@config/access";
import {
  __resetRateLimitStateForTests,
} from "@/lib/security/rate-limit";
import {
  CURRENT_RISK_ACK_VERSION,
  formatMaskedPhone,
  type WhatsAppSessionRecord,
  type WhatsAppSessionStatus,
} from "@/lib/whatsapp/types";
import {
  assertPinnedWahaUrl,
} from "@/lib/whatsapp/waha-config";
import {
  MockWahaAdapter,
  __getMockWahaSessionsForTests,
  __resetMockWahaForTests,
  __setMockWahaUnavailable,
  __setWahaAdapterForTests,
} from "@/lib/whatsapp/waha-adapter";
import {
  __setWhatsAppRepositoryForTests,
  type WhatsAppSessionRepository,
} from "@/lib/whatsapp/session-service";
import type { OrganizationRole } from "@/types/saas";

// Mock auth + audit boundaries so route handlers execute their full real logic
const mockAuthorize = vi.fn();
const mockEmitSecurityEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/security/authorize", () => ({
  authorizeWorkspaceRequest: (...args: unknown[]) => mockAuthorize(...args),
}));

vi.mock("@/lib/security/audit", () => ({
  emitSecurityEvent: (...args: unknown[]) => mockEmitSecurityEvent(...args),
}));

import { POST as postSession } from "@/app/api/integrations/whatsapp/session/route";
import { GET as getQr } from "@/app/api/integrations/whatsapp/qr/route";
import { GET as getStatus } from "@/app/api/integrations/whatsapp/status/route";
import { POST as postDisconnect } from "@/app/api/integrations/whatsapp/disconnect/route";
import { POST as postWebhook } from "@/app/api/webhooks/waha/route";

const TEST_WAHA_URL = "https://waha.flowik.online";
const TEST_WAHA_API_KEY = "super-secret-waha-api-key-phase1-9988";
const TEST_HMAC_SECRET = "super-secret-waha-hmac-phase1-7766";

const WS_A = "11111111-1111-4111-8111-111111111111";
const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_OWNER_A = "00000000-0000-4000-8000-000000000001";

const WS_B = "22222222-2222-4222-8222-222222222222";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_OWNER_B = "00000000-0000-4000-8000-000000000002";

function makeInMemoryRepo() {
  const rows = new Map<string, WhatsAppSessionRecord>();
  const queuedKeys = new Set<string>();
  const syncedIntegrations = new Map<string, string>();
  const tenantByWs = new Map<string, string>([
    [WS_A, TENANT_A],
    [WS_B, TENANT_B],
  ]);

  const repo: WhatsAppSessionRepository = {
    async resolveTenantId(workspaceId) {
      return tenantByWs.get(workspaceId) ?? null;
    },
    async listWorkspaceSessions(workspaceId) {
      return Array.from(rows.values())
        .filter((r) => r.workspace_id === workspaceId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async findWorkspaceSessionById(workspaceId, sessionId) {
      const r = rows.get(sessionId);
      return r && r.workspace_id === workspaceId ? r : null;
    },
    async findSessionByWahaName(wahaSessionName) {
      return (
        Array.from(rows.values()).find((r) => r.waha_session_name === wahaSessionName) ?? null
      );
    },
    async countGlobalActiveSessions(excludeSessionId) {
      const active = new Set<WhatsAppSessionStatus>([
        "pending",
        "scan_qr",
        "connecting",
        "connected",
      ]);
      return Array.from(rows.values()).filter(
        (r) => r.id !== excludeSessionId && active.has(r.connection_status)
      ).length;
    },
    async upsertSession(input) {
      const nowIso = new Date().toISOString();
      const id = input.id ?? crypto.randomUUID();
      const prev = rows.get(id);
      const record: WhatsAppSessionRecord = {
        id,
        workspace_id: input.workspaceId,
        tenant_id: input.tenantId,
        waha_session_name: input.wahaSessionName,
        connection_status: input.status,
        phone_last4: input.phoneLast4,
        connected_at: prev?.connected_at ?? (input.status === "connected" ? nowIso : null),
        last_seen_at: nowIso,
        risk_ack_version: input.riskAckVersion,
        risk_ack_by: input.riskAckBy,
        risk_ack_at: input.riskAckAt,
        created_at: prev?.created_at ?? nowIso,
      };
      rows.set(id, record);
      return record;
    },
    async updateStatusViaRpc(input) {
      const found = Array.from(rows.values()).find(
        (r) => r.waha_session_name === input.wahaSessionName
      );
      if (!found) return null;
      const nowIso = input.eventAt ?? new Date().toISOString();
      const updated: WhatsAppSessionRecord = {
        ...found,
        connection_status: input.status,
        phone_last4:
          input.status === "disconnected"
            ? null
            : input.phoneLast4 !== undefined && input.phoneLast4 !== null
              ? input.phoneLast4
              : found.phone_last4,
        connected_at:
          input.status === "connected"
            ? found.connected_at ?? nowIso
            : input.status === "disconnected"
              ? null
              : found.connected_at,
        last_seen_at: nowIso,
      };
      rows.set(found.id, updated);
      return updated;
    },
    async syncChannelIntegrationStatus(input) {
      syncedIntegrations.set(input.workspaceId, input.status);
    },
    async enqueueWebhookEvent(input) {
      if (queuedKeys.has(input.idempotencyKey)) {
        return { duplicate: true };
      }
      queuedKeys.add(input.idempotencyKey);
      return { duplicate: false };
    },
    async recordFirstRealLeadMilestone() {
      // no-op in unit tests
    },
  };

  return { repo, rows, syncedIntegrations, queuedKeys };
}

function setAuthorizedUser(opts: {
  userId?: string;
  organizationId?: string;
  role?: OrganizationRole;
  planSlug?: "start" | "professional" | "business";
  isTrial?: boolean;
}) {
  const organizationId = opts.organizationId ?? WS_A;
  const userId = opts.userId ?? USER_OWNER_A;
  const role = opts.role ?? "owner";
  const planSlug = opts.planSlug ?? "start";

  mockAuthorize.mockImplementation(async (req: NextRequest) => {
    // Enforce basic CSRF origin check just like authorizeWorkspaceRequest
    const origin = req.headers.get("origin");
    if (req.method !== "GET" && origin && !origin.includes("app.flowik.online")) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Forbidden cross-origin request", code: "csrf_rejected" },
          { status: 403 }
        ),
      };
    }
    return {
      ok: true,
      ctx: {
        requestId: "req-test-1",
        userId,
        userEmail: "owner@test.com",
        organizationId,
        role,
        mfaLevel: "aal2",
        lastSignInAt: new Date().toISOString(),
        entitlements: {
          planSlug,
          subscriptionStatus: "active",
          effectiveLimits: {},
          enabledFeatures: [],
          isTrial: Boolean(opts.isTrial),
          readOnly: false,
          aiPaused: false,
          trialEndsAt: null,
        },
        ipAddress: "127.0.0.1",
      },
    };
  });
}

function makeReq(url: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }) {
  const method = init?.method ?? "GET";
  const headers = new Headers({
    host: "app.flowik.online",
    ...(method !== "GET" ? { origin: "https://app.flowik.online" } : {}),
    ...(init?.headers ?? {}),
  });
  let bodyStr: string | undefined;
  if (init?.body !== undefined) {
    bodyStr = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
  }
  return new NextRequest(url, {
    method,
    headers,
    body: bodyStr,
  });
}

function assertNoSensitiveLeakage(res: Response, text: string, extraForbidden: string[] = []) {
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(text).not.toContain(TEST_WAHA_API_KEY);
  expect(text).not.toContain(TEST_WAHA_URL);
  expect(text).not.toContain(TEST_HMAC_SECRET);
  expect(text).not.toMatch(/ws_[0-9a-f]{32}/);
  for (const forbidden of extraForbidden) {
    if (forbidden) expect(text).not.toContain(forbidden);
  }
}

describe("Phase 1 — Managed WhatsApp QR Migration, Security & API Routes", () => {
  let memoryRepo: ReturnType<typeof makeInMemoryRepo>;

  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitStateForTests();
    __resetMockWahaForTests();
    process.env.WAHA_MODE = "mock";
    process.env.WAHA_BASE_URL = TEST_WAHA_URL;
    process.env.WAHA_API_KEY = TEST_WAHA_API_KEY;
    process.env.WAHA_WEBHOOK_HMAC_SECRET = TEST_HMAC_SECRET;
    process.env.MAX_WAHA_SESSIONS = "10";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.flowik.online";
    memoryRepo = makeInMemoryRepo();
    __setWhatsAppRepositoryForTests(memoryRepo.repo);
    setAuthorizedUser({});
  });

  afterEach(() => {
    __setWhatsAppRepositoryForTests(null);
    __resetMockWahaForTests();
    delete process.env.WAHA_MODE;
    delete process.env.WAHA_BASE_URL;
    delete process.env.WAHA_API_KEY;
    delete process.env.WAHA_WEBHOOK_HMAC_SECRET;
    delete process.env.MAX_WAHA_SESSIONS;
  });

  it("defines additive migration and rollback SQL with strict RLS, least-privilege RPC, and zero secret columns", () => {
    const migPath = path.resolve(
      process.cwd(),
      "supabase/migrations/202612190002_whatsapp_sessions_managed_qr.sql"
    );
    const rollbackPath = path.resolve(
      process.cwd(),
      "supabase/migrations/rollbacks/202612190002_whatsapp_sessions_managed_qr.rollback.sql"
    );

    const mig = fs.readFileSync(migPath, "utf8");
    const rollback = fs.readFileSync(rollbackPath, "utf8");

    for (const col of [
      "workspace_id",
      "waha_session_name",
      "connection_status",
      "phone_last4",
      "connected_at",
      "last_seen_at",
      "risk_ack_version",
      "risk_ack_by",
      "risk_ack_at",
      "created_at",
    ]) {
      expect(mig).toContain(col);
      expect(rollback).toContain(col);
    }

    expect(mig).toContain("revoke insert, update, delete on table public.whatsapp_sessions from authenticated");
    expect(mig).toContain("has_org_role(workspace_id, array['owner', 'admin'])");
    expect(mig).toContain("update_whatsapp_session_status");
    expect(mig).toContain("grant execute on function public.update_whatsapp_session_status(text, text, text, timestamptz) to service_role");
    expect(mig).toContain("revoke all on function public.update_whatsapp_session_status(text, text, text, timestamptz) from public, anon, authenticated");
    expect(mig).toContain("supabase_realtime");
    expect(mig).toContain("whatsapp_sessions_safe");

    // Must not introduce columns holding QR codes, tokens, or API keys
    expect(mig).not.toMatch(/add column[^;]*\b(qr_code|qr_data|api_key|access_token)\b/i);
  });

  it("enforces owner/admin RBAC on api:whatsapp:read and api:whatsapp:manage in config/access.ts", () => {
    for (const resource of ["api:whatsapp:read", "api:whatsapp:manage"] as const) {
      expect(
        evaluateWorkspaceAccess({
          isAuthenticated: true,
          planSlug: "start",
          role: "owner",
          subscriptionStatus: "active",
          resource,
        }).allowed
      ).toBe(true);

      expect(
        evaluateWorkspaceAccess({
          isAuthenticated: true,
          planSlug: "professional",
          role: "admin",
          subscriptionStatus: "active",
          resource,
        }).allowed
      ).toBe(true);

      for (const deniedRole of ["manager", "agent", "viewer", "member"] as const) {
        expect(
          evaluateWorkspaceAccess({
            isAuthenticated: true,
            planSlug: "business",
            role: deniedRole,
            subscriptionStatus: "active",
            resource,
          }).allowed
        ).toBe(false);
      }

      expect(
        evaluateWorkspaceAccess({
          isAuthenticated: false,
          planSlug: "business",
          role: "owner",
          subscriptionStatus: "active",
          resource,
        }).allowed
      ).toBe(false);
    }
  });

  it("pins outbound WAHA URLs strictly to configured WAHA_BASE_URL origin", () => {
    expect(
      assertPinnedWahaUrl("https://waha.flowik.online/api/sessions", TEST_WAHA_URL).origin
    ).toBe(TEST_WAHA_URL);
    expect(() =>
      assertPinnedWahaUrl("https://evil.example.com/api/sessions", TEST_WAHA_URL)
    ).toThrow(/host mismatch/i);
    expect(() =>
      assertPinnedWahaUrl("http://waha.flowik.online/api/sessions", TEST_WAHA_URL)
    ).toThrow(/HTTPS/i);
    expect(() =>
      assertPinnedWahaUrl("https://169.254.169.254/latest/meta-data", TEST_WAHA_URL)
    ).toThrow(/SSRF/i);
  });

  it("POST /api/integrations/whatsapp/session requires risk ack, ignores untrusted URL/key/sessionName, and leaks no infra details", async () => {
    // Missing acceptRisk -> 400
    const missingAck = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: false },
      })
    );
    expect(missingAck.status).toBe(400);
    const missingAckText = await missingAck.text();
    assertNoSensitiveLeakage(missingAck, missingAckText);
    expect(JSON.parse(missingAckText).code).toBe("risk_ack_required");

    // CSRF foreign origin -> 403
    const csrfRes = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        headers: { origin: "https://attacker.example.com" },
        body: { acceptRisk: true },
      })
    );
    expect(csrfRes.status).toBe(403);
    assertNoSensitiveLeakage(csrfRes, await csrfRes.text());

    // Malicious override fields ignored & audited
    const created = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: {
          acceptRisk: true,
          wahaUrl: "https://attacker-waha.example.com",
          baseUrl: "https://127.0.0.1:9999",
          apiKey: "attacker-key",
          sessionName: "attacker-session",
          webhookUrl: "https://attacker.example.com/hook",
        },
      })
    );
    expect(created.status).toBe(201);
    const createdText = await created.text();
    assertNoSensitiveLeakage(created, createdText, [
      "attacker-waha.example.com",
      "attacker-key",
      "attacker-session",
    ]);

    const body = JSON.parse(createdText);
    expect(body.session.status).toBe("scan_qr");
    expect(body.session.riskAckVersion).toBe(CURRENT_RISK_ACK_VERSION);
    expect(body.session.riskAckAt).toBeTruthy();

    // Ensure server generated random ws_<32hex> name instead of attacker-session
    const stored = Array.from(memoryRepo.rows.values())[0];
    expect(stored.waha_session_name).toMatch(/^ws_[0-9a-f]{32}$/);
    expect(__getMockWahaSessionsForTests().has("attacker-session")).toBe(false);
    expect(__getMockWahaSessionsForTests().has(stored.waha_session_name)).toBe(true);

    expect(mockEmitSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "whatsapp_untrusted_override_ignored",
        severity: "warning",
      })
    );
    expect(mockEmitSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "whatsapp_session_created",
      })
    );
  });

  it("enforces per-plan WhatsApp number limits and global MAX_WAHA_SESSIONS capacity", async () => {
    // Start plan allows max 2 active numbers
    setAuthorizedUser({ planSlug: "start" });
    const first = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );
    expect(first.status).toBe(201);

    const secondAllowed = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true, forceNew: true },
      })
    );
    expect(secondAllowed.status).toBe(201);

    const thirdStart = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true, forceNew: true },
      })
    );
    expect(thirdStart.status).toBe(403);
    const thirdText = await thirdStart.text();
    assertNoSensitiveLeakage(thirdStart, thirdText);
    expect(JSON.parse(thirdText).code).toBe("plan_limit_exceeded");

    // Global MAX_WAHA_SESSIONS=2 blocks workspace B with no_capacity
    process.env.MAX_WAHA_SESSIONS = "2";
    setAuthorizedUser({ organizationId: WS_B, userId: USER_OWNER_B, planSlug: "business" });
    const capRes = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );
    expect(capRes.status).toBe(503);
    const capText = await capRes.text();
    assertNoSensitiveLeakage(capRes, capText);
    expect(JSON.parse(capText).status).toBe("no_capacity");
  });

  it("GET /api/integrations/whatsapp/qr streams PNG/JSON with no-store, rate limits burst & minute, and handles outages safely", async () => {
    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );

    const qrPng = await getQr(makeReq("https://app.flowik.online/api/integrations/whatsapp/qr"));
    expect(qrPng.status).toBe(200);
    expect(qrPng.headers.get("content-type")).toBe("image/png");
    expect(qrPng.headers.get("cache-control")).toContain("no-store");
    const pngBytes = Buffer.from(await qrPng.arrayBuffer());
    expect(pngBytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );

    // Immediate second request within 3s hits burst rate limit (429)
    const burstBlocked = await getQr(makeReq("https://app.flowik.online/api/integrations/whatsapp/qr"));
    expect(burstBlocked.status).toBe(429);
    expect(Number(burstBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    assertNoSensitiveLeakage(burstBlocked, await burstBlocked.text());

    // After resetting burst limiter, verify JSON data URL format & zero infra leakage
    __resetRateLimitStateForTests();
    const qrJson = await getQr(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/qr?format=json")
    );
    expect(qrJson.status).toBe(200);
    const qrJsonText = await qrJson.text();
    assertNoSensitiveLeakage(qrJson, qrJsonText);
    const parsedQr = JSON.parse(qrJsonText);
    expect(parsedQr.imageDataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(parsedQr.expiresInSeconds).toBe(20);

    // Verify audit log never stores QR bytes
    const qrAuditCall = mockEmitSecurityEvent.mock.calls.find(
      (call) => call[0]?.eventType === "whatsapp_qr_generated"
    );
    expect(qrAuditCall).toBeTruthy();
    expect(JSON.stringify(qrAuditCall?.[0])).not.toContain("data:image/png");

    // Simulate WAHA outage -> friendly PT-BR error without technical details
    __resetRateLimitStateForTests();
    __setMockWahaUnavailable(true);
    const outage = await getQr(makeReq("https://app.flowik.online/api/integrations/whatsapp/qr"));
    expect(outage.status).toBe(503);
    const outageText = await outage.text();
    assertNoSensitiveLeakage(outage, outageText);
    expect(JSON.parse(outageText).error).toBe(
      "Não foi possível gerar o QR agora. Tente novamente em instantes."
    );
  });

  it("GET /api/integrations/whatsapp/status reads strictly from DB (never calls WAHA) and isolates workspaces", async () => {
    const spyAdapter = new MockWahaAdapter();
    const statusSpy = vi.spyOn(spyAdapter, "getSessionStatus");
    const qrSpy = vi.spyOn(spyAdapter, "getQrImage");
    __setWahaAdapterForTests(spyAdapter);

    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );

    const session = Array.from(memoryRepo.rows.values())[0];
    await memoryRepo.repo.updateStatusViaRpc({
      wahaSessionName: session.waha_session_name,
      status: "connected",
      phoneLast4: "1234",
    });

    const statusRes = await getStatus(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/status")
    );
    expect(statusRes.status).toBe(200);
    const statusText = await statusRes.text();
    assertNoSensitiveLeakage(statusRes, statusText, [session.waha_session_name]);

    const body = JSON.parse(statusText);
    expect(body.session.status).toBe("connected");
    expect(body.session.phoneMasked).toBe(formatMaskedPhone("1234"));
    expect(statusSpy).not.toHaveBeenCalled();
    expect(qrSpy).not.toHaveBeenCalled();

    // Workspace B cannot see Workspace A's session
    setAuthorizedUser({ organizationId: WS_B, userId: USER_OWNER_B });
    const crossRes = await getStatus(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/status")
    );
    expect(crossRes.status).toBe(200);
    const crossBody = JSON.parse(await crossRes.text());
    expect(crossBody.session).toBeNull();
    expect(crossBody.sessions).toHaveLength(0);
  });

  it("POST /api/integrations/whatsapp/disconnect logs out & deletes WAHA session and updates DB", async () => {
    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );
    const session = Array.from(memoryRepo.rows.values())[0];
    expect(__getMockWahaSessionsForTests().has(session.waha_session_name)).toBe(true);

    const discRes = await postDisconnect(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/disconnect", {
        method: "POST",
        body: { sessionId: session.id },
      })
    );
    expect(discRes.status).toBe(200);
    const discText = await discRes.text();
    assertNoSensitiveLeakage(discRes, discText, [session.waha_session_name]);

    expect(__getMockWahaSessionsForTests().has(session.waha_session_name)).toBe(false);
    expect(memoryRepo.rows.get(session.id)?.connection_status).toBe("disconnected");
    expect(memoryRepo.syncedIntegrations.get(WS_A)).toBe("disconnected");
  });

  it("POST /api/webhooks/waha validates HMAC (SHA-256 & SHA-512), blocks secrets in URL, stale timestamps, unknown sessions, and deduplicates events", async () => {
    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        body: { acceptRisk: true },
      })
    );
    const session = Array.from(memoryRepo.rows.values())[0];

    // 1. Secret in query string -> 400
    const secretInUrl = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha?token=leak", {
        method: "POST",
        body: { event: "session.status", session: session.waha_session_name },
      })
    );
    expect(secretInUrl.status).toBe(400);
    assertNoSensitiveLeakage(secretInUrl, await secretInUrl.text());

    // 2. Invalid signature -> 401
    const badSig = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha", {
        method: "POST",
        headers: { "x-waha-signature": "sha256=deadbeef" },
        body: { event: "session.status", session: session.waha_session_name },
      })
    );
    expect(badSig.status).toBe(401);
    assertNoSensitiveLeakage(badSig, await badSig.text());

    // 3. Stale timestamp -> 400
    const stalePayload = JSON.stringify({
      event: "session.status",
      session: session.waha_session_name,
      payload: { status: "WORKING" },
    });
    const staleSig = crypto
      .createHmac("sha256", TEST_HMAC_SECRET)
      .update(stalePayload)
      .digest("hex");
    const staleRes = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha", {
        method: "POST",
        headers: {
          "x-waha-signature": `sha256=${staleSig}`,
          "x-waha-timestamp": String(Math.floor(Date.now() / 1000) - 900),
        },
        body: stalePayload,
      })
    );
    expect(staleRes.status).toBe(400);

    // 4. Unknown session -> 404
    const unknownBody = JSON.stringify({
      event: "session.status",
      session: "unknown_ws_session",
      payload: { status: "WORKING" },
    });
    const unknownSig = crypto
      .createHmac("sha256", TEST_HMAC_SECRET)
      .update(unknownBody)
      .digest("hex");
    const unknownRes = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha", {
        method: "POST",
        headers: { "x-waha-signature": `sha256=${unknownSig}` },
        body: unknownBody,
      })
    );
    expect(unknownRes.status).toBe(404);
    assertNoSensitiveLeakage(unknownRes, await unknownRes.text(), ["unknown_ws_session"]);

    // 5. Valid native WAHA x-webhook-hmac (SHA-512) -> 202 + updates DB to connected with phone_last4 only
    const goodBody = JSON.stringify({
      id: "evt_connected_001",
      event: "session.status",
      session: session.waha_session_name,
      payload: {
        status: "WORKING",
        me: { id: "5541988881234@c.us" },
      },
    });
    const goodSha512 = crypto
      .createHmac("sha512", TEST_HMAC_SECRET)
      .update(goodBody)
      .digest("hex");
    const okRes = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha", {
        method: "POST",
        headers: {
          "x-webhook-hmac": goodSha512,
          "x-webhook-hmac-algorithm": "sha512",
          "x-webhook-request-id": "evt_connected_001",
        },
        body: goodBody,
      })
    );
    expect(okRes.status).toBe(202);
    const okText = await okRes.text();
    assertNoSensitiveLeakage(okRes, okText, [session.waha_session_name, "5541988881234"]);
    expect(memoryRepo.rows.get(session.id)?.connection_status).toBe("connected");
    expect(memoryRepo.rows.get(session.id)?.phone_last4).toBe("1234");
    expect(memoryRepo.syncedIntegrations.get(WS_A)).toBe("connected");

    // 6. Duplicate webhook event id -> 202 duplicate: true
    const dupRes = await postWebhook(
      makeReq("https://app.flowik.online/api/webhooks/waha", {
        method: "POST",
        headers: {
          "x-webhook-hmac": goodSha512,
          "x-webhook-hmac-algorithm": "sha512",
          "x-webhook-request-id": "evt_connected_001",
        },
        body: goodBody,
      })
    );
    expect(dupRes.status).toBe(202);
    expect(JSON.parse(await dupRes.text()).duplicate).toBe(true);
  });
});
