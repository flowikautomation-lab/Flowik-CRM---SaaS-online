import { NextRequest } from "next/server";
import { getEffectiveWorkspaceLimits } from "@config/plans";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CURRENT_RISK_ACK_VERSION,
  generateManagedSessionName,
  isActiveWhatsAppStatus,
  toSafeWhatsAppSessionDTO,
} from "@/lib/whatsapp/types";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import {
  WahaCapacityError,
  WahaSessionNotFoundError,
  WahaUnavailableError,
  getWahaAdapter,
} from "@/lib/whatsapp/waha-adapter";
import {
  createSessionBodySchema,
  createSupabaseWhatsAppRepository,
  detectUntrustedOverrideKeys,
  getWhatsAppSessionRepository,
  jsonNoStore,
  updateSessionMetadataSchema,
} from "@/lib/whatsapp/session-service";

function withNoStoreRateLimit(rl: Awaited<ReturnType<typeof checkRateLimit>>, msg: string) {
  const res = buildRateLimitResponse(rl, msg);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

function attachNoStore(res: Response) {
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}

/**
 * POST /api/integrations/whatsapp/session
 * Creates or reuses the workspace's managed WhatsApp QR session.
 * Strictly owner/admin, CSRF-protected, requires explicit risk acknowledgment,
 * enforces plan limits and global MAX_WAHA_SESSIONS capacity.
 * Ignores any WAHA URL, API key, session name, or webhook URL passed by the client.
 */
export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:whatsapp:manage");
  if (!auth.ok) return attachNoStore(auth.response);

  const userRl = await checkRateLimit("whatsapp_session_mutate", `user:${auth.ctx.userId}`);
  if (!userRl.allowed) {
    return withNoStoreRateLimit(userRl, "Muitas tentativas. Aguarde alguns segundos.");
  }
  const wsRl = await checkRateLimit("whatsapp_session_mutate", `ws:${auth.ctx.organizationId}`);
  if (!wsRl.allowed) {
    return withNoStoreRateLimit(wsRl, "Muitas tentativas no workspace. Aguarde alguns segundos.");
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonNoStore(
      { error: "Não foi possível processar a solicitação.", code: "invalid_json" },
      { status: 400 }
    );
  }

  // Audit & ignore any attempt to override infrastructure settings from the client
  const untrustedKeys = detectUntrustedOverrideKeys(rawBody);
  if (untrustedKeys.length > 0) {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_untrusted_override_ignored",
      resource: "api:whatsapp:manage",
      severity: "warning",
      ipAddress: auth.ctx.ipAddress,
      metadata: { ignoredKeys: untrustedKeys },
    });
  }

  const parsed = createSessionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_session_blocked",
      resource: "api:whatsapp:manage",
      severity: "info",
      ipAddress: auth.ctx.ipAddress,
      metadata: { reason: "risk_ack_required" },
    });
    return jsonNoStore(
      {
        error: "Confirme a ciência de risco antes de gerar o QR code.",
        code: "risk_ack_required",
      },
      { status: 400 }
    );
  }

  const repoOverride = getWhatsAppSessionRepository();
  const repo = repoOverride ?? (() => {
    const admin = createSupabaseAdminClient();
    return admin ? createSupabaseWhatsAppRepository(admin) : null;
  })();

  if (!repo) {
    return jsonNoStore(
      { error: "Não foi possível gerar o QR agora. Tente novamente em instantes.", status: "error", code: "db_unavailable" },
      { status: 503 }
    );
  }

  let config;
  try {
    config = getWahaRuntimeConfig(req.nextUrl.origin);
  } catch {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_session_failed",
      resource: "api:whatsapp:manage",
      severity: "critical",
      ipAddress: auth.ctx.ipAddress,
      metadata: { reason: "invalid_waha_config" },
    });
    return jsonNoStore(
      { error: "Não foi possível gerar o QR agora. Tente novamente em instantes.", status: "error", code: "waha_unavailable" },
      { status: 503 }
    );
  }

  const forceNew = Boolean(parsed.data.forceNew);
  const existingSessions = await repo.listWorkspaceSessions(auth.ctx.organizationId);
  const activeSessions = existingSessions.filter((s) => isActiveWhatsAppStatus(s.connection_status));
  const reusable = !forceNew ? existingSessions[0] ?? null : null;
  const adapter = getWahaAdapter();

  // Reconcile reusable connected session directly against live WAHA before returning early
  if (reusable && reusable.connection_status === "connected" && !forceNew) {
    if (adapter.mode === "live") {
      try {
        const liveSnap = await adapter.getSessionStatus(reusable.waha_session_name);
        if (liveSnap.status === "connected") {
          return jsonNoStore(
            { session: toSafeWhatsAppSessionDTO(reusable), reused: true },
            { status: 200 }
          );
        }
        await repo.updateStatusViaRpc({
          wahaSessionName: reusable.waha_session_name,
          status: liveSnap.status,
          phoneLast4: liveSnap.phoneLast4,
        });
        await repo.syncChannelIntegrationStatus({
          workspaceId: auth.ctx.organizationId,
          tenantId: reusable.tenant_id,
          status: liveSnap.status === "failed" ? "error" : "disconnected",
          actorUserId: auth.ctx.userId,
        });
        reusable.connection_status = liveSnap.status;
      } catch (err) {
        if (err instanceof WahaSessionNotFoundError) {
          await repo.updateStatusViaRpc({
            wahaSessionName: reusable.waha_session_name,
            status: "disconnected",
            phoneLast4: null,
          });
          await repo.syncChannelIntegrationStatus({
            workspaceId: auth.ctx.organizationId,
            tenantId: reusable.tenant_id,
            status: "disconnected",
            actorUserId: auth.ctx.userId,
          });
          reusable.connection_status = "disconnected";
          reusable.phone_last4 = null;
          reusable.connected_at = null;
        } else {
          return jsonNoStore(
            { session: toSafeWhatsAppSessionDTO(reusable), reused: true },
            { status: 200 }
          );
        }
      }
    } else {
      return jsonNoStore(
        { session: toSafeWhatsAppSessionDTO(reusable), reused: true },
        { status: 200 }
      );
    }
  }

  const limits = getEffectiveWorkspaceLimits({
    planSlug: auth.ctx.entitlements.planSlug,
    isTrialing: auth.ctx.entitlements.isTrial,
  });
  const customMaxWa = Number(auth.ctx.entitlements.effectiveLimits?.maxWhatsappNumbers);
  const maxNumbers =
    Number.isFinite(customMaxWa) && customMaxWa > 0
      ? Math.floor(customMaxWa)
      : limits.maxWhatsappNumbers;

  const isReusableAlreadyActive = Boolean(reusable && isActiveWhatsAppStatus(reusable.connection_status));
  const projectedActiveCount = isReusableAlreadyActive
    ? activeSessions.length
    : activeSessions.length + 1;

  if (projectedActiveCount > maxNumbers) {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_session_blocked",
      resource: "api:whatsapp:manage",
      severity: "warning",
      ipAddress: auth.ctx.ipAddress,
      metadata: { reason: "plan_limit_exceeded", activeCount: activeSessions.length, maxNumbers },
    });
    return jsonNoStore(
      {
        error: `Limite de números de WhatsApp do seu plano atingido (${maxNumbers}).`,
        status: "plan_limit",
        code: "plan_limit_exceeded",
        maxNumbers,
      },
      { status: 403 }
    );
  }

  const globalActiveCount = await repo.countGlobalActiveSessions(reusable?.id);
  if (globalActiveCount >= config.maxSessions) {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_capacity_exceeded",
      resource: "api:whatsapp:manage",
      severity: "warning",
      ipAddress: auth.ctx.ipAddress,
      metadata: { globalActiveCount, maxSessions: config.maxSessions },
    });
    return jsonNoStore(
      {
        error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
        status: "no_capacity",
        code: "no_capacity",
      },
      { status: 503 }
    );
  }

  const tenantId = reusable?.tenant_id ?? (await repo.resolveTenantId(auth.ctx.organizationId));
  if (!tenantId) {
    return jsonNoStore(
      {
        error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
        status: "error",
        code: "tenant_not_found",
      },
      { status: 404 }
    );
  }

  // Validate optional team/member routing targets belong strictly to this tenant
  const adminClient = createSupabaseAdminClient();
  let safeAssignedTeamId: string | null | undefined = parsed.data.assignedTeamId;
  let safeAssignedUserId: string | null | undefined = parsed.data.assignedUserId;
  if (adminClient && safeAssignedTeamId) {
    const { data: teamCheck } = await adminClient
      .from("teams")
      .select("id")
      .eq("id", safeAssignedTeamId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!teamCheck) {
      return jsonNoStore(
        { error: "Equipe selecionada não pertence a este workspace.", code: "invalid_team" },
        { status: 403 }
      );
    }
  }
  if (adminClient && safeAssignedUserId) {
    const { data: memberCheck } = await adminClient
      .from("tenant_members")
      .select("user_id")
      .eq("user_id", safeAssignedUserId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!memberCheck) {
      return jsonNoStore(
        { error: "Membro selecionado não pertence a este workspace.", code: "invalid_member" },
        { status: 403 }
      );
    }
  }

  const managedSessionName = reusable?.waha_session_name || generateManagedSessionName();
  let effectiveSessionName = managedSessionName;
  let snapshot;
  try {
    snapshot = await adapter.createAndStartSession({
      sessionName: managedSessionName,
      webhookUrl: config.webhookPublicUrl,
      webhookHmacSecret: config.webhookHmacSecret || "",
    });
  } catch (err) {
    let fallbackDiagnosticCode: string | undefined;
    if (err instanceof WahaCapacityError && managedSessionName !== "default") {
      // WAHA Core supports only a single session named "default".
      // Claim it strictly if NO other workspace holds an active "default" session.
      let canTryDefault = true;
      try {
        const existingDefault = await repo.findSessionByWahaName("default");
        if (
          existingDefault &&
          existingDefault.workspace_id !== auth.ctx.organizationId &&
          isActiveWhatsAppStatus(existingDefault.connection_status)
        ) {
          try {
            const liveDefault = await adapter.getSessionStatus("default");
            if (isActiveWhatsAppStatus(liveDefault.status)) {
              canTryDefault = false;
            } else {
              await repo.updateStatusViaRpc({
                wahaSessionName: "default",
                status: liveDefault.status,
                phoneLast4: liveDefault.phoneLast4,
              });
            }
          } catch (defaultErr) {
            if (defaultErr instanceof WahaSessionNotFoundError) {
              await repo.updateStatusViaRpc({
                wahaSessionName: "default",
                status: "disconnected",
                phoneLast4: null,
              });
            } else {
              canTryDefault = false;
            }
          }
        }
      } catch {
        canTryDefault = false;
      }

      if (canTryDefault) {
        try {
          snapshot = await adapter.createAndStartSession({
            sessionName: "default",
            webhookUrl: config.webhookPublicUrl,
            webhookHmacSecret: config.webhookHmacSecret || "",
          });
          effectiveSessionName = "default";
        } catch (defaultCreateErr) {
          if (defaultCreateErr instanceof WahaUnavailableError) {
            fallbackDiagnosticCode = defaultCreateErr.diagnosticCode;
          }
          snapshot = undefined;
        }
      }
    }

    if (!snapshot) {
      const safeConfigMeta = {
        adapterVersion: "v2_manual_redirect",
        usingDefaultBaseUrl: config.usingDefaultBaseUrl,
        baseUrlIsSslip: config.baseUrl === "https://waha.189-11-190-147.sslip.io",
        baseUrlHasPath: (() => {
          try {
            return new URL(config.baseUrl).pathname !== "/";
          } catch {
            return false;
          }
        })(),
        hasCfAccessHeaders: Boolean(config.cfAccessClientId && config.cfAccessClientSecret),
      };

      if (err instanceof WahaCapacityError) {
        await emitSecurityEvent({
          organizationId: auth.ctx.organizationId,
          requestId: auth.ctx.requestId,
          actorUserId: auth.ctx.userId,
          eventType: "whatsapp_capacity_exceeded",
          resource: "api:whatsapp:manage",
          severity: "warning",
          ipAddress: auth.ctx.ipAddress,
          metadata: {
            reason: "waha_upstream_capacity",
            ...safeConfigMeta,
            ...(fallbackDiagnosticCode ? { diagnosticCode: fallbackDiagnosticCode } : {}),
          },
        });
        return jsonNoStore(
          {
            error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
            status: "no_capacity",
            code: "no_capacity",
          },
          { status: 503 }
        );
      }

      const isUnavailable = err instanceof WahaUnavailableError;
      const diagnosticCode =
        err instanceof WahaUnavailableError ? err.diagnosticCode : undefined;
      await emitSecurityEvent({
        organizationId: auth.ctx.organizationId,
        requestId: auth.ctx.requestId,
        actorUserId: auth.ctx.userId,
        eventType: "whatsapp_session_failed",
        resource: "api:whatsapp:manage",
        severity: "warning",
        ipAddress: auth.ctx.ipAddress,
        metadata: {
          reason: isUnavailable ? "waha_unavailable" : "adapter_error",
          ...safeConfigMeta,
          ...(diagnosticCode ? { diagnosticCode } : {}),
        },
      });
      return jsonNoStore(
        {
          error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
          status: "error",
          code: "waha_unavailable",
        },
        { status: 503 }
      );
    }
  }

  const nowIso = new Date().toISOString();
  const saved = await repo.upsertSession({
    id: reusable?.id,
    workspaceId: auth.ctx.organizationId,
    tenantId,
    userId: auth.ctx.userId,
    createdByUserId: reusable?.created_by_user_id ?? auth.ctx.userId,
    ...(parsed.data.displayName !== undefined
      ? { displayName: parsed.data.displayName }
      : {}),
    ...(safeAssignedTeamId !== undefined
      ? { assignedTeamId: safeAssignedTeamId }
      : {}),
    ...(safeAssignedUserId !== undefined
      ? { assignedUserId: safeAssignedUserId }
      : {}),
    wahaSessionName: effectiveSessionName,
    status: snapshot.status,
    phoneLast4: snapshot.phoneLast4,
    riskAckVersion: parsed.data.riskAckVersion || CURRENT_RISK_ACK_VERSION,
    riskAckBy: auth.ctx.userId,
    riskAckAt: nowIso,
  });

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: reusable ? "whatsapp_session_reused" : "whatsapp_session_created",
    resource: "api:whatsapp:manage",
    severity: "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: {
      sessionId: saved.id,
      status: saved.connection_status,
      riskAckVersion: saved.risk_ack_version,
      mode: adapter.mode,
    },
  });

  return jsonNoStore(
    { session: toSafeWhatsAppSessionDTO(saved), reused: Boolean(reusable) },
    { status: reusable ? 200 : 201 }
  );
}

/**
 * PATCH /api/integrations/whatsapp/session
 * Updates a session's display name and team/member routing (owner/admin only).
 */
export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:whatsapp:manage");
  if (!auth.ok) return attachNoStore(auth.response);

  const rl = await checkRateLimit("whatsapp_session_mutate", `patch:${auth.ctx.userId}`);
  if (!rl.allowed) {
    return withNoStoreRateLimit(rl, "Muitas atualizações. Aguarde alguns segundos.");
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonNoStore({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateSessionMetadataSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore({ error: "Dados inválidos para atualizar a conexão." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const repoOverride = getWhatsAppSessionRepository();
  const repo = repoOverride ?? (admin ? createSupabaseWhatsAppRepository(admin) : null);
  if (!repo || !repo.updateSessionMetadata) {
    return jsonNoStore({ error: "Serviço indisponível." }, { status: 503 });
  }

  const existing = await repo.findWorkspaceSessionById(
    auth.ctx.organizationId,
    parsed.data.sessionId
  );
  if (!existing) {
    return jsonNoStore({ error: "Conexão não encontrada." }, { status: 404 });
  }

  if (admin && parsed.data.assignedTeamId) {
    const { data: teamCheck } = await admin
      .from("teams")
      .select("id")
      .eq("id", parsed.data.assignedTeamId)
      .eq("tenant_id", existing.tenant_id)
      .maybeSingle();
    if (!teamCheck) {
      return jsonNoStore({ error: "Equipe não pertence a este workspace." }, { status: 403 });
    }
  }

  if (admin && parsed.data.assignedUserId) {
    const { data: memberCheck } = await admin
      .from("tenant_members")
      .select("user_id")
      .eq("user_id", parsed.data.assignedUserId)
      .eq("tenant_id", existing.tenant_id)
      .maybeSingle();
    if (!memberCheck) {
      return jsonNoStore({ error: "Membro não pertence a este workspace." }, { status: 403 });
    }
  }

  const updated = await repo.updateSessionMetadata({
    workspaceId: auth.ctx.organizationId,
    sessionId: parsed.data.sessionId,
    displayName: parsed.data.displayName !== undefined ? (parsed.data.displayName?.trim() || null) : undefined,
    assignedTeamId: parsed.data.assignedTeamId,
    assignedUserId: parsed.data.assignedUserId,
  });

  if (!updated) {
    return jsonNoStore({ error: "Falha ao atualizar conexão." }, { status: 404 });
  }

  return jsonNoStore({ ok: true, session: toSafeWhatsAppSessionDTO(updated) });
}
