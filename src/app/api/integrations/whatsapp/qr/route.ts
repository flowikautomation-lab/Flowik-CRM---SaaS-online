import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  WahaQrNotReadyError,
  WahaSessionNotFoundError,
  WahaUnavailableError,
  getWahaAdapter,
} from "@/lib/whatsapp/waha-adapter";
import {
  createSupabaseWhatsAppRepository,
  getWhatsAppSessionRepository,
  jsonNoStore,
  pngNoStore,
} from "@/lib/whatsapp/session-service";

const sessionIdParamSchema = z.string().uuid();
const qrReasonParamSchema = z.enum(["initial", "refresh", "expired", "manual"]);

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
 * GET /api/integrations/whatsapp/qr
 * Fetches the QR code image from WAHA server-side and streams it to the browser
 * with `Cache-Control: no-store`. Never persists or logs QR bytes/base64,
 * never places QR data in URLs, and never exposes WAHA URL, key, or session name.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:whatsapp:read", { skipCsrf: true });
  if (!auth.ok) return attachNoStore(auth.response);

  // Dual rate limit: 1 QR per 3s AND 10 QR per minute, scoped to both user and workspace
  const userBurst = await checkRateLimit("whatsapp_qr_burst", `user:${auth.ctx.userId}`);
  if (!userBurst.allowed) {
    return withNoStoreRateLimit(userBurst, "Aguarde alguns segundos antes de gerar outro QR.");
  }
  const wsBurst = await checkRateLimit("whatsapp_qr_burst", `ws:${auth.ctx.organizationId}`);
  if (!wsBurst.allowed) {
    return withNoStoreRateLimit(wsBurst, "Aguarde alguns segundos antes de gerar outro QR.");
  }
  const userMin = await checkRateLimit("whatsapp_qr_minute", `user:${auth.ctx.userId}`);
  if (!userMin.allowed) {
    return withNoStoreRateLimit(userMin, "Limite de atualizações do QR atingido. Tente em 1 minuto.");
  }
  const wsMin = await checkRateLimit("whatsapp_qr_minute", `ws:${auth.ctx.organizationId}`);
  if (!wsMin.allowed) {
    return withNoStoreRateLimit(wsMin, "Limite de atualizações do QR no workspace atingido.");
  }

  const requestedSessionId = req.nextUrl.searchParams.get("sessionId");
  if (requestedSessionId !== null && !sessionIdParamSchema.safeParse(requestedSessionId).success) {
    return jsonNoStore(
      { error: "Identificador de sessão inválido.", code: "invalid_session_id" },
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

  const session = requestedSessionId
    ? await repo.findWorkspaceSessionById(auth.ctx.organizationId, requestedSessionId)
    : (await repo.listWorkspaceSessions(auth.ctx.organizationId))[0] ?? null;

  if (!session || !session.risk_ack_at) {
    return jsonNoStore(
      {
        error: "Sessão não encontrada. Confirme o aviso e gere um novo QR code.",
        code: "session_not_found",
      },
      { status: 404 }
    );
  }

  if (session.connection_status === "connected") {
    return jsonNoStore(
      { error: "WhatsApp já está conectado.", status: "connected", code: "already_connected" },
      { status: 409 }
    );
  }

  const adapter = getWahaAdapter();
  let qr;
  try {
    qr = await adapter.getQrImage(session.waha_session_name);
  } catch (err) {
    if (err instanceof WahaSessionNotFoundError) {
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
    } else if (err instanceof WahaQrNotReadyError && adapter.mode === "live") {
      try {
        const liveStatus = await adapter.getSessionStatus(session.waha_session_name);
        if (liveStatus.status === "connected") {
          await repo.updateStatusViaRpc({
            wahaSessionName: session.waha_session_name,
            status: "connected",
            phoneLast4: liveStatus.phoneLast4,
          });
          await repo.syncChannelIntegrationStatus({
            workspaceId: auth.ctx.organizationId,
            tenantId: session.tenant_id,
            status: "connected",
            actorUserId: auth.ctx.userId,
          });
          return jsonNoStore(
            { error: "WhatsApp já está conectado.", status: "connected", code: "already_connected" },
            { status: 409 }
          );
        }
      } catch {
        // Proceed with qr_not_ready error below
      }
    }

    const code =
      err instanceof WahaSessionNotFoundError
        ? "session_not_found"
        : err instanceof WahaQrNotReadyError
          ? "qr_not_ready"
          : err instanceof WahaUnavailableError
            ? "waha_unavailable"
            : "qr_unavailable";

    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_qr_failed",
      resource: "api:whatsapp:read",
      severity: "warning",
      ipAddress: auth.ctx.ipAddress,
      metadata: { sessionId: session.id, reason: code },
    });

    return jsonNoStore(
      {
        error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
        status: "error",
        code,
      },
      { status: 503 }
    );
  }

  const formatParam = req.nextUrl.searchParams.get("format");
  const acceptHeader = req.headers.get("accept") || "";
  const wantsJson =
    formatParam === "json" ||
    (!formatParam && acceptHeader.includes("application/json") && !acceptHeader.includes("image/png"));

  const requestedReason = req.nextUrl.searchParams.get("reason");
  const parsedReason = requestedReason
    ? qrReasonParamSchema.safeParse(requestedReason)
    : null;
  const qrReason = parsedReason?.success ? parsedReason.data : "initial";

  // Track QR expiration/refresh metrics strictly WITHOUT QR bytes or session name
  if (qrReason === "expired" || qrReason === "refresh") {
    await emitSecurityEvent({
      organizationId: auth.ctx.organizationId,
      requestId: auth.ctx.requestId,
      actorUserId: auth.ctx.userId,
      eventType: "whatsapp_qr_expired",
      resource: "api:whatsapp:read",
      severity: "info",
      ipAddress: auth.ctx.ipAddress,
      metadata: { sessionId: session.id, reason: qrReason },
    });
  }

  // Emit audit log strictly WITHOUT QR bytes/base64 or session name
  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: "whatsapp_qr_generated",
    resource: "api:whatsapp:read",
    severity: "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: { sessionId: session.id, format: wantsJson ? "json" : "png", reason: qrReason },
  });

  if (wantsJson) {
    return jsonNoStore({
      imageDataUrl: `data:image/png;base64,${qr.buffer.toString("base64")}`,
      expiresInSeconds: qr.expiresInSeconds,
      status: "scan_qr",
    });
  }

  return pngNoStore(qr.buffer, {
    "X-QR-Expires-In": String(qr.expiresInSeconds),
  });
}
