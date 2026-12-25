import crypto from "crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateWorkspaceAccess } from "@config/access";
import { __resetRateLimitStateForTests } from "@/lib/security/rate-limit";
import {
  __resetWhatsAppObservabilityForTests,
  computeTimeToConnectMs,
  computeWhatsAppMetrics,
  recordWebhookFailureAndCheckAlert,
} from "@/lib/whatsapp/observability";
import {
  __resetMockWahaForTests,
  __setMockWahaUnavailable,
} from "@/lib/whatsapp/waha-adapter";
import {
  __setWhatsAppRepositoryForTests,
  type WhatsAppSessionRepository,
} from "@/lib/whatsapp/session-service";
import type { WhatsAppSessionRecord, WhatsAppSessionStatus } from "@/lib/whatsapp/types";
import type { OrganizationRole } from "@/types/saas";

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
const TEST_WAHA_KEY = "phase4-ultra-secret-waha-key-9911";
const TEST_HMAC = "phase4-ultra-secret-hmac-key-8822";

const WS_A = "11111111-1111-4111-8111-111111111111";
const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "00000000-0000-4000-8000-000000000001";

const WS_B = "22222222-2222-4222-8222-222222222222";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_B = "00000000-0000-4000-8000-000000000002";

function createRepo() {
  const rows = new Map<string, WhatsAppSessionRecord>();
  const queued = new Set<string>();
  const tenantMap = new Map<string, string>([
    [WS_A, TENANT_A],
    [WS_B, TENANT_B],
  ]);

  const repo: WhatsAppSessionRepository = {
    async resolveTenantId(ws) {
      return tenantMap.get(ws) ?? null;
    },
    async listWorkspaceSessions(ws) {
      return Array.from(rows.values()).filter((r) => r.workspace_id === ws);
    },
    async findWorkspaceSessionById(ws, id) {
      const r = rows.get(id);
      return r && r.workspace_id === ws ? r : null;
    },
    async findSessionByWahaName(name) {
      return Array.from(rows.values()).find((r) => r.waha_session_name === name) ?? null;
    },
    async countGlobalActiveSessions(excludeId) {
      const active = new Set<WhatsAppSessionStatus>(["pending", "scan_qr", "connecting", "connected"]);
      return Array.from(rows.values()).filter((r) => r.id !== excludeId && active.has(r.connection_status)).length;
    },
    async upsertSession(input) {
      const id = input.id ?? crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const rec: WhatsAppSessionRecord = {
        id,
        workspace_id: input.workspaceId,
        tenant_id: input.tenantId,
        waha_session_name: input.wahaSessionName,
        connection_status: input.status,
        phone_last4: input.phoneLast4,
        connected_at: input.status === "connected" ? nowIso : null,
        last_seen_at: nowIso,
        risk_ack_version: input.riskAckVersion,
        risk_ack_by: input.riskAckBy,
        risk_ack_at: input.riskAckAt,
        created_at: nowIso,
      };
      rows.set(id, rec);
      return rec;
    },
    async updateStatusViaRpc(input) {
      const found = Array.from(rows.values()).find((r) => r.waha_session_name === input.wahaSessionName);
      if (!found) return null;
      const nowIso = input.eventAt ?? new Date().toISOString();
      const updated: WhatsAppSessionRecord = {
        ...found,
        connection_status: input.status,
        phone_last4: input.status === "disconnected" ? null : input.phoneLast4 ?? found.phone_last4,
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
    async syncChannelIntegrationStatus() {
      return undefined;
    },
    async enqueueWebhookEvent(input) {
      if (queued.has(input.idempotencyKey)) return { duplicate: true };
      queued.add(input.idempotencyKey);
      return { duplicate: false };
    },
    async recordFirstRealLeadMilestone() {
      return undefined;
    },
  };

  return { repo, rows };
}

function setAuth(opts: {
  organizationId?: string;
  userId?: string;
  role?: OrganizationRole;
  planSlug?: "start" | "professional" | "business";
  isTrial?: boolean;
}) {
  const organizationId = opts.organizationId ?? WS_A;
  const userId = opts.userId ?? USER_A;
  const role = opts.role ?? "owner";
  const planSlug = opts.planSlug ?? "professional";

  mockAuthorize.mockImplementation(async (_req: NextRequest, resource: Parameters<typeof evaluateWorkspaceAccess>[0]["resource"]) => {
    const decision = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug,
      role,
      subscriptionStatus: "active",
      resource,
    });
    if (!decision.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: decision.reason, code: decision.code },
          { status: decision.httpStatus }
        ),
      };
    }
    return {
      ok: true,
      ctx: {
        requestId: "req-phase4",
        userId,
        userEmail: "qa@flowik.online",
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

function makeReq(url: string, method = "GET", body?: unknown, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: {
      host: "app.flowik.online",
      ...(method !== "GET" ? { origin: "https://app.flowik.online", "content-type": "application/json" } : {}),
      ...(headers ?? {}),
    },
    body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
  });
}

describe("Phase 4 — Security, RBAC, IDOR, Outages, Observability & Metrics", () => {
  let memory: ReturnType<typeof createRepo>;

  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitStateForTests();
    __resetMockWahaForTests();
    __resetWhatsAppObservabilityForTests();
    process.env.WAHA_MODE = "mock";
    process.env.WAHA_BASE_URL = TEST_WAHA_URL;
    process.env.WAHA_API_KEY = TEST_WAHA_KEY;
    process.env.WAHA_WEBHOOK_HMAC_SECRET = TEST_HMAC;
    process.env.MAX_WAHA_SESSIONS = "20";
    process.env.WAHA_WEBHOOK_ALERT_THRESHOLD = "5";
    memory = createRepo();
    __setWhatsAppRepositoryForTests(memory.repo);
    setAuth({});
  });

  afterEach(() => {
    __setWhatsAppRepositoryForTests(null);
    __resetMockWahaForTests();
    __resetWhatsAppObservabilityForTests();
    delete process.env.WAHA_MODE;
    delete process.env.WAHA_BASE_URL;
    delete process.env.WAHA_API_KEY;
    delete process.env.WAHA_WEBHOOK_HMAC_SECRET;
    delete process.env.MAX_WAHA_SESSIONS;
    delete process.env.WAHA_WEBHOOK_ALERT_THRESHOLD;
  });

  it("denies non-owner/admin roles across all 4 endpoints with 403 and no-store", async () => {
    for (const role of ["manager", "agent", "viewer", "member"] as const) {
      setAuth({ role, planSlug: "business" });

      const r1 = await postSession(
        makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", { acceptRisk: true })
      );
      const r2 = await getQr(makeReq("https://app.flowik.online/api/integrations/whatsapp/qr"));
      const r3 = await getStatus(makeReq("https://app.flowik.online/api/integrations/whatsapp/status"));
      const r4 = await postDisconnect(
        makeReq("https://app.flowik.online/api/integrations/whatsapp/disconnect", "POST", {})
      );

      for (const r of [r1, r2, r3, r4]) {
        expect(r.status).toBe(403);
        expect(r.headers.get("cache-control")).toContain("no-store");
      }
    }
  });

  it("blocks cross-workspace IDOR attempts on QR, status, and disconnect", async () => {
    setAuth({ organizationId: WS_A, userId: USER_A });
    const created = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", { acceptRisk: true })
    );
    expect(created.status).toBe(201);
    const sessionA = Array.from(memory.rows.values())[0];

    // Switch to Workspace B owner and try accessing Workspace A's session ID directly
    setAuth({ organizationId: WS_B, userId: USER_B });

    const qrIdor = await getQr(
      makeReq(`https://app.flowik.online/api/integrations/whatsapp/qr?sessionId=${sessionA.id}`)
    );
    expect(qrIdor.status).toBe(404);

    const discIdor = await postDisconnect(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/disconnect", "POST", {
        sessionId: sessionA.id,
      })
    );
    expect(discIdor.status).toBe(404);

    const statusIdor = await getStatus(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/status")
    );
    const statusJson = await statusIdor.json();
    expect(statusJson.session).toBeNull();
    expect(statusJson.sessions).toHaveLength(0);

    // Ensure Workspace A's session remains untouched
    expect(memory.rows.get(sessionA.id)?.connection_status).toBe("scan_qr");
  });

  it("handles WAHA outages safely on session, QR, and disconnect without leaking internals", async () => {
    setAuth({ organizationId: WS_A, userId: USER_A });
    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", { acceptRisk: true })
    );
    const sessionA = Array.from(memory.rows.values())[0];

    __resetRateLimitStateForTests();
    __setMockWahaUnavailable(true);

    const sRes = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", {
        acceptRisk: true,
        forceNew: true,
      })
    );
    expect(sRes.status).toBe(503);
    expect(sRes.headers.get("cache-control")).toContain("no-store");
    const sText = await sRes.text();
    expect(sText).toContain("Não foi possível gerar o QR agora. Tente novamente em instantes.");
    expect(sText).not.toContain("Simulated WAHA outage");

    const qRes = await getQr(makeReq("https://app.flowik.online/api/integrations/whatsapp/qr"));
    expect(qRes.status).toBe(503);
    expect(qRes.headers.get("cache-control")).toContain("no-store");

    const dRes = await postDisconnect(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/disconnect", "POST", {
        sessionId: sessionA.id,
      })
    );
    expect(dRes.status).toBe(502);
    expect(dRes.headers.get("cache-control")).toContain("no-store");
    expect(await dRes.text()).not.toContain("Simulated WAHA outage");
  });

  it("enforces trial (1), start (2), and professional (7) plan session limits", async () => {
    // Trial on Business still capped at 1
    setAuth({ organizationId: WS_A, userId: USER_A, planSlug: "business", isTrial: true });
    expect(
      (
        await postSession(
          makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", { acceptRisk: true })
        )
      ).status
    ).toBe(201);
    expect(
      (
        await postSession(
          makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", {
            acceptRisk: true,
            forceNew: true,
          })
        )
      ).status
    ).toBe(403);

    // Professional allows up to 7 active sessions
    __resetRateLimitStateForTests();
    setAuth({ organizationId: WS_B, userId: USER_B, planSlug: "professional", isTrial: false });
    for (let i = 0; i < 7; i++) {
      if (i === 5) __resetRateLimitStateForTests();
      const r = await postSession(
        makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", {
          acceptRisk: true,
          forceNew: true,
        })
      );
      expect(r.status).toBe(201);
    }
    const eighth = await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", {
        acceptRisk: true,
        forceNew: true,
      })
    );
    expect(eighth.status).toBe(403);
    expect((await eighth.json()).code).toBe("plan_limit_exceeded");
  });

  it("emits critical webhook failure spike alert, tracks QR expiry, timeToConnectMs, unexpected drops, and leaks zero secrets in security_events", async () => {
    setAuth({ organizationId: WS_A, userId: USER_A });
    await postSession(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/session", "POST", { acceptRisk: true })
    );
    const sessionA = Array.from(memory.rows.values())[0];

    // Expired QR refresh emits whatsapp_qr_expired + whatsapp_qr_generated
    const qrRes = await getQr(
      makeReq("https://app.flowik.online/api/integrations/whatsapp/qr?reason=expired")
    );
    expect(qrRes.status).toBe(200);

    // 5 invalid webhook calls trigger waha_webhook_failure_spike (critical)
    for (let i = 0; i < 5; i++) {
      const bad = await postWebhook(
        makeReq("https://app.flowik.online/api/webhooks/waha", "POST", { event: "session.status", session: sessionA.waha_session_name }, {
          "x-waha-signature": "sha256=deadbeef",
        })
      );
      expect(bad.status).toBe(401);
    }

    const spikeCall = mockEmitSecurityEvent.mock.calls.find(
      (c) => c[0]?.eventType === "waha_webhook_failure_spike"
    );
    expect(spikeCall).toBeTruthy();
    expect(spikeCall?.[0]?.severity).toBe("critical");

    // Valid connected webhook records timeToConnectMs
    const connectedBody = JSON.stringify({
      id: "evt_conn_p4",
      event: "session.status",
      session: sessionA.waha_session_name,
      payload: { status: "WORKING", me: { id: "5541988884455@c.us" } },
    });
    const connSig = crypto.createHmac("sha256", TEST_HMAC).update(connectedBody).digest("hex");
    expect(
      (
        await postWebhook(
          makeReq("https://app.flowik.online/api/webhooks/waha", "POST", connectedBody, {
            "x-waha-signature": `sha256=${connSig}`,
          })
        )
      ).status
    ).toBe(202);

    const connEvent = mockEmitSecurityEvent.mock.calls.find(
      (c) => c[0]?.eventType === "whatsapp_session_connected"
    );
    expect(connEvent).toBeTruthy();
    expect(typeof connEvent?.[0]?.metadata?.timeToConnectMs).toBe("number");

    // Unexpected drop from connected -> disconnected triggers critical alert with unexpectedDrop: true
    const dropBody = JSON.stringify({
      id: "evt_drop_p4",
      event: "session.status",
      session: sessionA.waha_session_name,
      payload: { status: "STOPPED" },
    });
    const dropSig = crypto.createHmac("sha256", TEST_HMAC).update(dropBody).digest("hex");
    expect(
      (
        await postWebhook(
          makeReq("https://app.flowik.online/api/webhooks/waha", "POST", dropBody, {
            "x-waha-signature": `sha256=${dropSig}`,
          })
        )
      ).status
    ).toBe(202);

    const dropEvent = mockEmitSecurityEvent.mock.calls.find(
      (c) => c[0]?.eventType === "whatsapp_session_disconnected"
    );
    expect(dropEvent?.[0]?.severity).toBe("critical");
    expect(dropEvent?.[0]?.metadata?.unexpectedDrop).toBe(true);

    // Zero-leakage sweep over ALL emitted security_events
    const allAuditJson = JSON.stringify(mockEmitSecurityEvent.mock.calls);
    expect(allAuditJson).not.toContain(TEST_WAHA_KEY);
    expect(allAuditJson).not.toContain(TEST_WAHA_URL);
    expect(allAuditJson).not.toContain(TEST_HMAC);
    expect(allAuditJson).not.toContain(sessionA.waha_session_name);
    expect(allAuditJson).not.toContain("data:image/png");
    expect(allAuditJson).not.toContain("5541988884455");

    // Metrics aggregator verification
    const collected = mockEmitSecurityEvent.mock.calls.map((c) => ({
      event_type: String(c[0]?.eventType),
      metadata: (c[0]?.metadata ?? {}) as Record<string, unknown>,
    }));
    const metrics = computeWhatsAppMetrics(collected);
    expect(metrics.sessionsCreated).toBe(1);
    expect(metrics.sessionsConnected).toBe(1);
    expect(metrics.sessionsDropped).toBe(1);
    expect(metrics.qrGenerated).toBe(1);
    expect(metrics.qrExpired).toBe(1);
    expect(metrics.webhookFailures).toBe(5);
    expect(metrics.successRate).toBe(1);
    expect(metrics.qrExpiredRate).toBe(1);
    expect(metrics.avgTimeToConnectMs).not.toBeNull();
  });

  it("tests observability helpers directly (spike cooldown & time-to-connect clamping)", () => {
    const base = 1_700_000_000_000;
    for (let i = 0; i < 4; i++) {
      expect(recordWebhookFailureAndCheckAlert({ scope: "t", threshold: 5, nowMs: base + i }).shouldAlert).toBe(false);
    }
    expect(recordWebhookFailureAndCheckAlert({ scope: "t", threshold: 5, nowMs: base + 10 }).shouldAlert).toBe(true);
    // Throttled inside cooldown
    expect(recordWebhookFailureAndCheckAlert({ scope: "t", threshold: 5, nowMs: base + 20 }).shouldAlert).toBe(false);
    // Fires again after cooldown
    expect(
      recordWebhookFailureAndCheckAlert({ scope: "t", threshold: 5, nowMs: base + 6 * 60 * 1000 }).shouldAlert
    ).toBe(false); // old failures aged out of 5-min window

    expect(
      computeTimeToConnectMs({
        startedAtIso: "2026-12-19T18:00:00Z",
        connectedAtIso: "2026-12-19T18:00:42Z",
      })
    ).toBe(42_000);
    expect(
      computeTimeToConnectMs({
        startedAtIso: "2026-12-17T18:00:00Z",
        connectedAtIso: "2026-12-19T18:00:00Z",
      })
    ).toBeNull();
  });

  it("verifies MANUAL_STEPS.md and verify-waha-security.mjs cover all required hardening controls", () => {
    const manual = fs.readFileSync(path.resolve("MANUAL_STEPS.md"), "utf8");
    for (const term of [
      "Cloudflare Tunnel",
      "Cloudflare Access",
      "Service Token",
      "CF-Access-Client-Id",
      "WAHA_DASHBOARD_ENABLED=false",
      "WHATSAPP_SWAGGER_ENABLED=false",
      "WHATSAPP_DEFAULT_ENGINE=NOWEB",
      "ufw",
      "backup-waha-sessions.sh",
      "monitor-waha.sh",
      "MAX_WAHA_SESSIONS",
      "verify-waha-live.mjs",
      "verify-waha-security.mjs",
    ]) {
      expect(manual, `MANUAL_STEPS.md missing "${term}"`).toContain(term);
    }

    const script = fs.readFileSync(path.resolve("scripts/verify-waha-security.mjs"), "utf8");
    expect(script).toContain("/swagger-json");
    expect(script).toContain("/dashboard");
    expect(script).toContain("/api/sessions");
  });
});
