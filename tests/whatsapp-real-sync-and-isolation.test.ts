import crypto from "crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import {
  HttpWahaAdapter,
  WahaCapacityError,
  WahaSessionNotFoundError,
  __setWahaAdapterForTests,
  type WahaProviderAdapter,
} from "@/lib/whatsapp/waha-adapter";
import {
  __setWhatsAppRepositoryForTests,
  type WhatsAppSessionRepository,
} from "@/lib/whatsapp/session-service";
import type { WhatsAppSessionRecord, WhatsAppSessionStatus } from "@/lib/whatsapp/types";
import { __resetRateLimitStateForTests } from "@/lib/security/rate-limit";

const mockAuthorize = vi.fn();
const mockEmitSecurityEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/security/authorize", () => ({
  authorizeWorkspaceRequest: (...args: unknown[]) => mockAuthorize(...args),
}));

vi.mock("@/lib/security/audit", () => ({
  emitSecurityEvent: (...args: unknown[]) => mockEmitSecurityEvent(...args),
}));

import { GET as getStatus } from "@/app/api/integrations/whatsapp/status/route";
import { POST as postSession } from "@/app/api/integrations/whatsapp/session/route";

const WS_A = "11111111-1111-4111-8111-111111111111";
const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "00000000-0000-4000-8000-000000000001";
const WS_B = "22222222-2222-4222-8222-222222222222";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeRepo(seed: WhatsAppSessionRecord[] = []) {
  const rows = new Map<string, WhatsAppSessionRecord>(seed.map((s) => [s.id, { ...s }]));
  const synced: Array<{ workspaceId: string; status: string }> = [];

  const repo: WhatsAppSessionRepository = {
    resolveTenantId: async (ws) => (ws === WS_A ? TENANT_A : ws === WS_B ? TENANT_B : null),
    listWorkspaceSessions: async (ws) =>
      Array.from(rows.values()).filter((r) => r.workspace_id === ws),
    findWorkspaceSessionById: async (ws, id) => {
      const r = rows.get(id);
      return r && r.workspace_id === ws ? r : null;
    },
    findSessionByWahaName: async (name) =>
      Array.from(rows.values()).find((r) => r.waha_session_name === name) ?? null,
    countGlobalActiveSessions: async (excludeId) => {
      const active = new Set<WhatsAppSessionStatus>(["pending", "scan_qr", "connecting", "connected"]);
      return Array.from(rows.values()).filter((r) => r.id !== excludeId && active.has(r.connection_status)).length;
    },
    upsertSession: async (input) => {
      const id = input.id ?? crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const rec: WhatsAppSessionRecord = {
        id,
        workspace_id: input.workspaceId,
        tenant_id: input.tenantId,
        user_id: input.userId ?? null,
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
    updateStatusViaRpc: async (input) => {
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
    syncChannelIntegrationStatus: async (input) => {
      synced.push({ workspaceId: input.workspaceId, status: input.status });
    },
    enqueueWebhookEvent: async () => ({ duplicate: false }),
    recordFirstRealLeadMilestone: async () => undefined,
  };

  return { repo, rows, synced };
}

function authorizeAs(wsId: string, userId = USER_A) {
  mockAuthorize.mockResolvedValue({
    ok: true,
    ctx: {
      requestId: "req-sync-1",
      userId,
      userEmail: "owner@flowik.online",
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
}

describe("WAHA live sync, Core default isolation, and zero-mock hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitStateForTests();
    authorizeAs(WS_A);
  });

  afterEach(() => {
    __setWahaAdapterForTests(null);
    __setWhatsAppRepositoryForTests(null);
  });

  it("reconciles deleted WAHA session (404) to disconnected immediately on GET /status", async () => {
    const stale: WhatsAppSessionRecord = {
      id: "aaaa0000-0000-4000-8000-000000000001",
      workspace_id: WS_A,
      tenant_id: TENANT_A,
      user_id: USER_A,
      waha_session_name: "ws_deleted_remote",
      connection_status: "connected",
      phone_last4: "0821",
      connected_at: "2026-12-18T21:47:54.000Z",
      last_seen_at: "2026-12-18T21:47:54.000Z",
      risk_ack_version: "2026-12-19.v1",
      risk_ack_by: USER_A,
      risk_ack_at: "2026-12-18T21:47:00.000Z",
      created_at: "2026-12-18T21:47:00.000Z",
    };
    const { repo, rows, synced } = makeRepo([stale]);
    __setWhatsAppRepositoryForTests(repo);

    const liveAdapter: WahaProviderAdapter = {
      mode: "live",
      createAndStartSession: async () => ({ status: "scan_qr", phoneLast4: null }),
      getQrImage: async () => {
        throw new WahaSessionNotFoundError();
      },
      getSessionStatus: async () => {
        throw new WahaSessionNotFoundError("not found on WAHA");
      },
      logoutAndDeleteSession: async () => undefined,
    };
    __setWahaAdapterForTests(liveAdapter);

    const res = await getStatus(
      new NextRequest("https://flowik.online/api/integrations/whatsapp/status?sync=1")
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      session: { status: string; phoneLast4: string | null };
      planLimit: { activeNumbers: number };
      syncStatus: string;
    };

    expect(body.syncStatus).toBe("live_ok");
    expect(body.session.status).toBe("disconnected");
    expect(body.session.phoneLast4).toBeNull();
    expect(body.planLimit.activeNumbers).toBe(0);
    expect(rows.get(stale.id)?.connection_status).toBe("disconnected");
    expect(synced).toEqual([{ workspaceId: WS_A, status: "disconnected" }]);
  });

  it("claims 'default' safely on WAHA Core 422 when free, and blocks cross-tenant takeover when busy", async () => {
    const { repo: repoFree, rows: rowsFree } = makeRepo([]);
    __setWhatsAppRepositoryForTests(repoFree);

    const coreFreeAdapter: WahaProviderAdapter = {
      mode: "live",
      createAndStartSession: async ({ sessionName }) => {
        if (sessionName !== "default") throw new WahaCapacityError("WAHA Core only default");
        return { status: "scan_qr", phoneLast4: null };
      },
      getQrImage: async () => {
        throw new Error("unused");
      },
      getSessionStatus: async () => {
        throw new WahaSessionNotFoundError();
      },
      logoutAndDeleteSession: async () => undefined,
    };
    __setWahaAdapterForTests(coreFreeAdapter);

    const okRes = await postSession(
      new NextRequest("https://flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        headers: { origin: "https://flowik.online", "content-type": "application/json" },
        body: JSON.stringify({ acceptRisk: true }),
      })
    );
    expect(okRes.status).toBe(201);
    const saved = Array.from(rowsFree.values())[0];
    expect(saved.waha_session_name).toBe("default");
    expect(saved.user_id).toBe(USER_A);

    // Now WS_B tries while WS_A owns active "default" -> MUST be blocked (503 no_capacity)
    authorizeAs(WS_B, "00000000-0000-4000-8000-000000000002");
    const busyAdapter: WahaProviderAdapter = {
      ...coreFreeAdapter,
      getSessionStatus: async () => ({ status: "connected", phoneLast4: "0821" }),
    };
    __setWahaAdapterForTests(busyAdapter);

    const blockedRes = await postSession(
      new NextRequest("https://flowik.online/api/integrations/whatsapp/session", {
        method: "POST",
        headers: { origin: "https://flowik.online", "content-type": "application/json" },
        body: JSON.stringify({ acceptRisk: true }),
      })
    );
    expect(blockedRes.status).toBe(503);
    expect(await blockedRes.json()).toMatchObject({ status: "no_capacity", code: "no_capacity" });
  });

  it("never resolves WAHA_MODE to mock when NODE_ENV is production and resolves localhost webhook origin safely", () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevMode = process.env.WAHA_MODE;
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;

    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.WAHA_MODE;
      process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

      const cfg = getWahaRuntimeConfig("https://flowik.online");
      expect(cfg.mode).toBe("live");
      expect(cfg.webhookPublicUrl).toBe("https://flowik.online/api/webhooks/waha");
      expect(HttpWahaAdapter).toBeDefined();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevMode !== undefined) process.env.WAHA_MODE = prevMode;
      else delete process.env.WAHA_MODE;
      if (prevAppUrl !== undefined) process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
      else delete process.env.NEXT_PUBLIC_APP_URL;
    }
  });

  it("enforces static hygiene guards for webhook runtime env, Realtime sync, empty state, and zero fake sessions", () => {
    const webhookSrc = fs.readFileSync(path.resolve("src/app/api/webhooks/waha/route.ts"), "utf-8");
    expect(webhookSrc).toContain('readServerEnv("WAHA_WEBHOOK_HMAC_SECRET")');

    const conexoesSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/ConexoesPage.tsx"),
      "utf-8"
    );
    expect(conexoesSrc).toContain("/api/integrations/whatsapp/status?sync=1");
    expect(conexoesSrc).toContain("postgres_changes");
    expect(conexoesSrc).toContain("activeSessions.length === 0");
    expect(conexoesSrc).not.toContain("seu-projeto.supabase.co");

    const usuarioSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/UsuarioPage.tsx"),
      "utf-8"
    );
    expect(usuarioSrc).not.toContain("current-device");

    const tenantCtxSrc = fs.readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/contexts/TenantContext.tsx"),
      "utf-8"
    );
    expect(tenantCtxSrc).toContain("from('tenant_members')");
    expect(tenantCtxSrc).toContain("ownTenantIds");

    const migrationSrc = fs.readFileSync(
      path.resolve("supabase/migrations/202612210001_whatsapp_sessions_user_isolation_and_sync.sql"),
      "utf-8"
    );
    expect(migrationSrc).toContain("add column if not exists user_id");
    expect(migrationSrc).toContain("force row level security");
    expect(migrationSrc).toContain("idx_whatsapp_sessions_waha_name_active_uq");
  });
});
