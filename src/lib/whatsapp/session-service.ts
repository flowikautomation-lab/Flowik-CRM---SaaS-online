import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_WHATSAPP_STATUSES,
  NO_STORE_HEADERS,
  extractPhoneLast4,
  mapManagedStatusToLegacyEnum,
  type WhatsAppSessionRecord,
  type WhatsAppSessionStatus,
} from "@/lib/whatsapp/types";

// ============================================================================
// Request validation schemas (strip unknown keys so caller overrides are ignored)
// ============================================================================

export const createSessionBodySchema = z.object({
  acceptRisk: z.literal(true),
  riskAckVersion: z.string().trim().min(1).max(32).optional(),
  forceNew: z.boolean().optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
  assignedTeamId: z.string().uuid().nullable().optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
});

export const updateSessionMetadataSchema = z.object({
  sessionId: z.string().uuid(),
  displayName: z.string().trim().max(80).nullable().optional(),
  assignedTeamId: z.string().uuid().nullable().optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
});

export const disconnectBodySchema = z.object({
  sessionId: z.string().uuid().optional(),
});

const UNTRUSTED_OVERRIDE_KEYS = [
  "wahaUrl",
  "waha_url",
  "baseUrl",
  "base_url",
  "instanceUrl",
  "instance_url",
  "apiKey",
  "api_key",
  "wahaApiKey",
  "waha_api_key",
  "sessionName",
  "session_name",
  "wahaSessionName",
  "waha_session_name",
  "webhookUrl",
  "webhook_url",
  "webhookSecret",
  "webhook_secret",
] as const;

export function detectUntrustedOverrideKeys(rawBody: unknown): string[] {
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return [];
  }
  const obj = rawBody as Record<string, unknown>;
  return UNTRUSTED_OVERRIDE_KEYS.filter((k) => k in obj);
}

// ============================================================================
// Response helpers enforcing Cache-Control: no-store
// ============================================================================

export function jsonNoStore(body: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  for (const [k, v] of Object.entries(NO_STORE_HEADERS)) {
    headers.set(k, v);
  }
  return NextResponse.json(body, { ...init, headers });
}

export function pngNoStore(buffer: Buffer, extraHeaders?: Record<string, string>): NextResponse {
  const headers = new Headers();
  for (const [k, v] of Object.entries(NO_STORE_HEADERS)) {
    headers.set(k, v);
  }
  headers.set("Content-Type", "image/png");
  headers.set("Content-Length", String(buffer.byteLength));
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers,
  });
}

// ============================================================================
// Webhook HMAC verification & payload helpers
// ============================================================================

const SECRET_QUERY_KEYS = new Set([
  "secret",
  "token",
  "apikey",
  "api_key",
  "key",
  "hmac",
  "signature",
  "waha_key",
]);

export function hasSecretInQueryParams(url: URL): boolean {
  for (const key of url.searchParams.keys()) {
    if (SECRET_QUERY_KEYS.has(key.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function verifyWahaWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  algorithmHeader?: string | null;
  secret: string;
  defaultAlgorithm?: "sha256" | "sha512";
}): boolean {
  if (!params.signatureHeader || !params.secret) return false;

  const rawHeader = params.signatureHeader.trim().toLowerCase();
  let algorithm: "sha256" | "sha512" = params.defaultAlgorithm ?? "sha256";
  let cleanHex = rawHeader;

  if (rawHeader.startsWith("sha512=")) {
    algorithm = "sha512";
    cleanHex = rawHeader.slice("sha512=".length).trim();
  } else if (rawHeader.startsWith("sha256=")) {
    algorithm = "sha256";
    cleanHex = rawHeader.slice("sha256=".length).trim();
  } else if (params.algorithmHeader) {
    const alg = params.algorithmHeader.trim().toLowerCase();
    if (alg === "sha512") algorithm = "sha512";
    else if (alg === "sha256") algorithm = "sha256";
    else return false;
  }

  if (!/^[0-9a-f]+$/.test(cleanHex)) return false;

  const expected = crypto
    .createHmac(algorithm, params.secret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  const bufA = Buffer.from(cleanHex, "utf8");
  const bufB = Buffer.from(expected, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function extractWahaPhoneLast4(payload: Record<string, unknown> | undefined): string | null {
  if (!payload || typeof payload !== "object") return null;
  const me = payload.me as Record<string, unknown> | undefined;
  const candidates = [me?.id, me?.user, payload.phone, payload.wid, payload.number];
  for (const candidate of candidates) {
    const last4 = extractPhoneLast4(candidate);
    if (last4) return last4;
  }
  return null;
}

// ============================================================================
// Repository abstraction (Supabase Admin at runtime, injectable in Vitest)
// ============================================================================

export interface UpsertWhatsAppSessionInput {
  id?: string;
  workspaceId: string;
  tenantId: string;
  userId?: string | null;
  displayName?: string | null;
  assignedTeamId?: string | null;
  assignedUserId?: string | null;
  createdByUserId?: string | null;
  wahaSessionName: string;
  status: WhatsAppSessionStatus;
  phoneLast4: string | null;
  riskAckVersion: string;
  riskAckBy: string;
  riskAckAt: string;
}

export interface UpdateStatusRpcInput {
  wahaSessionName: string;
  status: WhatsAppSessionStatus;
  phoneLast4?: string | null;
  eventAt?: string;
}

export interface WhatsAppSessionRepository {
  resolveTenantId(workspaceId: string): Promise<string | null>;
  listWorkspaceSessions(workspaceId: string): Promise<WhatsAppSessionRecord[]>;
  findWorkspaceSessionById(workspaceId: string, sessionId: string): Promise<WhatsAppSessionRecord | null>;
  findSessionByWahaName(wahaSessionName: string): Promise<WhatsAppSessionRecord | null>;
  countGlobalActiveSessions(excludeSessionId?: string): Promise<number>;
  upsertSession(input: UpsertWhatsAppSessionInput): Promise<WhatsAppSessionRecord>;
  updateSessionMetadata?(input: {
    workspaceId: string;
    sessionId: string;
    displayName?: string | null;
    assignedTeamId?: string | null;
    assignedUserId?: string | null;
  }): Promise<WhatsAppSessionRecord | null>;
  updateStatusViaRpc(input: UpdateStatusRpcInput): Promise<WhatsAppSessionRecord | null>;
  syncChannelIntegrationStatus(input: {
    workspaceId: string;
    tenantId: string | null;
    status: "connected" | "disconnected" | "error";
    actorUserId?: string | null;
  }): Promise<void>;
  enqueueWebhookEvent(input: {
    workspaceId: string | null;
    idempotencyKey: string;
    payload: Record<string, unknown>;
  }): Promise<{ duplicate: boolean }>;
  recordFirstRealLeadMilestone(input: {
    workspaceId: string;
    tenantId: string;
  }): Promise<void>;
}

const SESSION_SELECT_COLUMNS =
  "id, workspace_id, tenant_id, user_id, display_name, assigned_team_id, assigned_user_id, created_by_user_id, waha_session_name, session_name, connection_status, status, phone_last4, connected_at, last_seen_at, risk_ack_version, risk_ack_by, risk_ack_at, created_at, criado_em";

function normalizeSessionRow(row: Record<string, unknown>): WhatsAppSessionRecord {
  const statusRaw = String(row.connection_status ?? "disconnected");
  return {
    id: String(row.id),
    workspace_id: row.workspace_id ? String(row.workspace_id) : null,
    tenant_id: String(row.tenant_id),
    user_id: row.user_id ? String(row.user_id) : null,
    display_name: row.display_name ? String(row.display_name) : null,
    assigned_team_id: row.assigned_team_id ? String(row.assigned_team_id) : null,
    assigned_user_id: row.assigned_user_id ? String(row.assigned_user_id) : null,
    created_by_user_id: row.created_by_user_id ? String(row.created_by_user_id) : null,
    waha_session_name: String(row.waha_session_name ?? row.session_name ?? ""),
    connection_status: statusRaw as WhatsAppSessionStatus,
    phone_last4: row.phone_last4 ? String(row.phone_last4) : null,
    connected_at: row.connected_at ? String(row.connected_at) : null,
    last_seen_at: row.last_seen_at ? String(row.last_seen_at) : null,
    risk_ack_version: row.risk_ack_version ? String(row.risk_ack_version) : null,
    risk_ack_by: row.risk_ack_by ? String(row.risk_ack_by) : null,
    risk_ack_at: row.risk_ack_at ? String(row.risk_ack_at) : null,
    created_at: String(row.created_at ?? row.criado_em ?? new Date().toISOString()),
  };
}

export function createSupabaseWhatsAppRepository(admin: SupabaseClient): WhatsAppSessionRepository {
  return {
    async resolveTenantId(workspaceId) {
      const { data } = await admin
        .from("tenants")
        .select("id")
        .eq("organization_id", workspaceId)
        .order("criado_em", { ascending: true })
        .limit(1)
        .maybeSingle();
      return data?.id ? String(data.id) : null;
    },

    async listWorkspaceSessions(workspaceId) {
      const { data, error } = await admin
        .from("whatsapp_sessions")
        .select(SESSION_SELECT_COLUMNS)
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row) => normalizeSessionRow(row as unknown as Record<string, unknown>));
    },

    async findWorkspaceSessionById(workspaceId, sessionId) {
      const { data, error } = await admin
        .from("whatsapp_sessions")
        .select(SESSION_SELECT_COLUMNS)
        .eq("workspace_id", workspaceId)
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw error;
      return data ? normalizeSessionRow(data as unknown as Record<string, unknown>) : null;
    },

    async findSessionByWahaName(wahaSessionName) {
      if (!/^[A-Za-z0-9._-]{1,128}$/.test(wahaSessionName)) {
        return null;
      }
      const { data: byManaged, error: managedErr } = await admin
        .from("whatsapp_sessions")
        .select(SESSION_SELECT_COLUMNS)
        .eq("waha_session_name", wahaSessionName)
        .limit(1)
        .maybeSingle();
      if (managedErr) throw managedErr;
      if (byManaged) {
        return normalizeSessionRow(byManaged as unknown as Record<string, unknown>);
      }
      const { data: byLegacy, error: legacyErr } = await admin
        .from("whatsapp_sessions")
        .select(SESSION_SELECT_COLUMNS)
        .eq("session_name", wahaSessionName)
        .limit(1)
        .maybeSingle();
      if (legacyErr) throw legacyErr;
      return byLegacy ? normalizeSessionRow(byLegacy as unknown as Record<string, unknown>) : null;
    },

    async countGlobalActiveSessions(excludeSessionId) {
      let query = admin
        .from("whatsapp_sessions")
        .select("id", { count: "exact", head: true })
        .in("connection_status", [...ACTIVE_WHATSAPP_STATUSES]);
      if (excludeSessionId) {
        query = query.neq("id", excludeSessionId);
      }
      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },

    async upsertSession(input) {
      const nowIso = new Date().toISOString();
      const payload = {
        ...(input.id ? { id: input.id } : {}),
        workspace_id: input.workspaceId,
        tenant_id: input.tenantId,
        ...(input.userId !== undefined ? { user_id: input.userId } : {}),
        ...(input.displayName !== undefined ? { display_name: input.displayName } : {}),
        ...(input.assignedTeamId !== undefined ? { assigned_team_id: input.assignedTeamId } : {}),
        ...(input.assignedUserId !== undefined ? { assigned_user_id: input.assignedUserId } : {}),
        ...(input.createdByUserId !== undefined ? { created_by_user_id: input.createdByUserId } : {}),
        waha_session_name: input.wahaSessionName,
        session_name: input.wahaSessionName,
        connection_status: input.status,
        status: mapManagedStatusToLegacyEnum(input.status),
        phone_last4: input.phoneLast4,
        risk_ack_version: input.riskAckVersion,
        risk_ack_by: input.riskAckBy,
        risk_ack_at: input.riskAckAt,
        last_seen_at: nowIso,
        atualizado_em: nowIso,
      };

      const { data, error } = input.id
        ? await admin
            .from("whatsapp_sessions")
            .update(payload)
            .eq("id", input.id)
            .eq("workspace_id", input.workspaceId)
            .select(SESSION_SELECT_COLUMNS)
            .single()
        : await admin
            .from("whatsapp_sessions")
            .insert(payload)
            .select(SESSION_SELECT_COLUMNS)
            .single();

      if (error || !data) {
        throw error ?? new Error("Failed to persist WhatsApp session");
      }
      return normalizeSessionRow(data as unknown as Record<string, unknown>);
    },

    async updateSessionMetadata(input) {
      const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
      if (input.displayName !== undefined) patch.display_name = input.displayName;
      if (input.assignedTeamId !== undefined) patch.assigned_team_id = input.assignedTeamId;
      if (input.assignedUserId !== undefined) patch.assigned_user_id = input.assignedUserId;
      const { data, error } = await admin
        .from("whatsapp_sessions")
        .update(patch)
        .eq("id", input.sessionId)
        .eq("workspace_id", input.workspaceId)
        .select(SESSION_SELECT_COLUMNS)
        .maybeSingle();
      if (error) throw error;
      return data ? normalizeSessionRow(data as unknown as Record<string, unknown>) : null;
    },

    async updateStatusViaRpc(input) {
      const { data, error } = await admin.rpc("update_whatsapp_session_status", {
        p_waha_session_name: input.wahaSessionName,
        p_status: input.status,
        p_phone_last4: input.phoneLast4 ?? null,
        p_event_at: input.eventAt ?? new Date().toISOString(),
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) return null;
      return normalizeSessionRow({
        ...row,
        waha_session_name: input.wahaSessionName,
        risk_ack_version: null,
        risk_ack_by: null,
        risk_ack_at: null,
        created_at: new Date().toISOString(),
      });
    },

    async syncChannelIntegrationStatus(input) {
      const nowIso = new Date().toISOString();
      await admin
        .from("channel_integrations")
        .update({
          status: input.status,
          sync_enabled: input.status === "connected",
          last_error: input.status === "error" ? "Conexão interrompida" : null,
          ...(input.actorUserId ? { updated_by: input.actorUserId } : {}),
          updated_at: nowIso,
        })
        .eq("organization_id", input.workspaceId)
        .eq("channel", "whatsapp_waha");
    },

    async enqueueWebhookEvent(input) {
      const { error } = await admin.from("webhook_ingestion_queue").insert({
        organization_id: input.workspaceId,
        source: "waha",
        idempotency_key: input.idempotencyKey,
        payload: input.payload,
        status: "queued",
      });
      if (error && error.code === "23505") {
        return { duplicate: true };
      }
      if (error) throw error;
      return { duplicate: false };
    },

    async recordFirstRealLeadMilestone(input) {
      const { data: tenantRow } = await admin
        .from("tenants")
        .select("organization_id, onboarding_completed")
        .eq("id", input.tenantId)
        .maybeSingle();

      if (tenantRow?.organization_id && tenantRow.onboarding_completed) {
        const { recordFirstRealLeadQualified } = await import("@/lib/onboarding/analytics");
        await recordFirstRealLeadQualified({
          workspaceId: String(tenantRow.organization_id),
          source: "whatsapp_waha",
        });
      }
    },
  };
}

let testRepositoryOverride: WhatsAppSessionRepository | null = null;

export function getWhatsAppSessionRepository(): WhatsAppSessionRepository | null {
  return testRepositoryOverride;
}

export function __setWhatsAppRepositoryForTests(repo: WhatsAppSessionRepository | null): void {
  testRepositoryOverride = repo;
}
