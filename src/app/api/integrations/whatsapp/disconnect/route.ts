import { NextRequest } from "next/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  WahaSessionNotFoundError,
  WahaUnavailableError,
  getWahaAdapter,
} from "@/lib/whatsapp/waha-adapter";
import {
  createSupabaseWhatsAppRepository,
  disconnectBodySchema,
  getWhatsAppSessionRepository,
  jsonNoStore,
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
 * POST /api/integrations/whatsapp/disconnect
 * Stops, logs out, and deletes the workspace session on WAHA, updates the DB via
 * least-privilege RPC, syncs channel_integrations, and records an audit event.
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

  let parsedSessionId: string | undefined;
  const rawText = await req.text();
  if (rawText.trim().length > 0) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return jsonNoStore(
        { error: "Não foi possível processar a solicitação.", code: "invalid_json" },
        { status: 400 }
      );
    }
    const parsed = disconnectBodySchema.safeParse(rawJson);
    if (!parsed.success) {
      return jsonNoStore(
        { error: "Identificador de sessão inválido.", code: "invalid_session_id" },
        { status: 400 }
      );
    }
    parsedSessionId = parsed.data.sessionId;
  }

  const repoOverride = getWhatsAppSessionRepository();
  const repo = repoOverride ?? (() => {
    const admin = createSupabaseAdminClient();
    return admin ? createSupabaseWhatsAppRepository(admin) : null;
  })();

  if (!repo) {
    return jsonNoStore(
      { error: "Não foi possível desconectar agora. Tente novamente em instantes.", code: "db_unavailable" },
      { status: 503 }
    );
  }

  const session = parsedSessionId
    ? await repo.findWorkspaceSessionById(auth.ctx.organizationId, parsedSessionId)
    : (await repo.listWorkspaceSessions(auth.ctx.organizationId))[0] ?? null;

  if (!session) {
    return jsonNoStore(
      { error: "Nenhuma sessão de WhatsApp encontrada.", code: "session_not_found" },
      { status: 404 }
    );
  }

  const adapter = getWahaAdapter();
  try {
    await adapter.logoutAndDeleteSession(session.waha_session_name);
  } catch (err) {
    if (!(err instanceof WahaSessionNotFoundError)) {
      const reason = err instanceof WahaUnavailableError ? "waha_unavailable" : "adapter_error";
      await emitSecurityEvent({
        organizationId: auth.ctx.organizationId,
        requestId: auth.ctx.requestId,
        actorUserId: auth.ctx.userId,
        eventType: "whatsapp_disconnect_failed",
        resource: "api:whatsapp:manage",
        severity: "warning",
        ipAddress: auth.ctx.ipAddress,
        metadata: { sessionId: session.id, reason },
      });
      return jsonNoStore(
        {
          error: "Não foi possível desconectar agora. Tente novamente em instantes.",
          status: "error",
          code: reason,
        },
        { status: 502 }
      );
    }
  }

  await repo.updateStatusViaRpc({
    wahaSessionName: session.waha_session_name,
    status: "disconnected",
    phoneLast4: null,
  });

  await repo.syncChannelIntegrationStatus({
    workspaceId: auth.ctx.organizationId,
    tenantId: session.tenant_id,
    status: "disconnected",
    actorUserId: auth.ctx.userId,
  });

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: "whatsapp_session_disconnected",
    resource: "api:whatsapp:manage",
    severity: "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: { sessionId: session.id },
  });

  return jsonNoStore({
    ok: true,
    status: "disconnected",
    sessionId: session.id,
  });
}
