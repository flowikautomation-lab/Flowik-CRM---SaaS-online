import { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  WahaQrNotReadyError,
  WahaSessionNotFoundError,
  WahaUnavailableError,
  getWahaAdapter,
} from "@/lib/whatsapp/waha-adapter";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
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
  let ctxOrganizationId: string;
  let ctxUserId: string;
  let ctxRequestId: string;
  let ctxIpAddress: string;
  let isMemberFallback = false;

  if (auth.ok) {
    ctxOrganizationId = auth.ctx.organizationId;
    ctxUserId = auth.ctx.userId;
    ctxRequestId = auth.ctx.requestId;
    ctxIpAddress = auth.ctx.ipAddress;
  } else {
    // Allow active team members to fetch the QR ONLY for a session they own/were delegated
    const requestedOrgId = req.headers.get("x-organization-id");
    const requestedSessionCheck = req.nextUrl.searchParams.get("sessionId");
    if (
      auth.response.status !== 403 ||
      !requestedOrgId ||
      !requestedSessionCheck ||
      !sessionIdParamSchema.safeParse(requestedSessionCheck).success
    ) {
      return attachNoStore(auth.response);
    }
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    if (!supabase || !admin) return attachNoStore(auth.response);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return attachNoStore(auth.response);
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", requestedOrgId)
      .limit(1)
      .maybeSingle();
    if (!tenantRow?.id) return attachNoStore(auth.response);
    const { data: memberRow } = await admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantRow.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!memberRow || memberRow.ativo === false) return attachNoStore(auth.response);
    ctxOrganizationId = requestedOrgId;
    ctxUserId = user.id;
    ctxRequestId = req.headers.get("x-request-id") || crypto.randomUUID();
    ctxIpAddress = req.headers.get("cf-connecting-ip") || "0.0.0.0";
    isMemberFallback = true;
  }

  // Dual rate limit: 1 QR per 3s AND 10 QR per minute, scoped to both user and workspace
  const userBurst = await checkRateLimit("whatsapp_qr_burst", `user:${ctxUserId}`);
  if (!userBurst.allowed) {
    return withNoStoreRateLimit(userBurst, "Aguarde alguns segundos antes de gerar outro QR.");
  }
  const wsBurst = await checkRateLimit("whatsapp_qr_burst", `ws:${ctxOrganizationId}`);
  if (!wsBurst.allowed) {
    return withNoStoreRateLimit(wsBurst, "Aguarde alguns segundos antes de gerar outro QR.");
  }
  const userMin = await checkRateLimit("whatsapp_qr_minute", `user:${ctxUserId}`);
  if (!userMin.allowed) {
    return withNoStoreRateLimit(userMin, "Limite de atualizações do QR atingido. Tente em 1 minuto.");
  }
  const wsMin = await checkRateLimit("whatsapp_qr_minute", `ws:${ctxOrganizationId}`);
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
    ? await repo.findWorkspaceSessionById(ctxOrganizationId, requestedSessionId)
    : (await repo.listWorkspaceSessions(ctxOrganizationId))[0] ?? null;

  if (
    isMemberFallback &&
    session &&
    session.created_by_user_id !== ctxUserId &&
    session.assigned_user_id !== ctxUserId &&
    session.user_id !== ctxUserId
  ) {
    return jsonNoStore({ error: "Sem permissão para esta conexão." }, { status: 403 });
  }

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
  const autoHeal = req.nextUrl.searchParams.get("autoHeal") !== "0";
  let qr;
  try {
    qr = await adapter.getQrImage(session.waha_session_name);
  } catch (err) {
    let liveSessionStatus: string | undefined;
    let qrDiagnosticCode: string | undefined =
      err instanceof WahaQrNotReadyError
        ? err.diagnosticCode
        : err instanceof WahaUnavailableError
          ? err.diagnosticCode
          : undefined;
    let autoHealed = false;

    if (err instanceof WahaSessionNotFoundError) {
      await repo.updateStatusViaRpc({
        wahaSessionName: session.waha_session_name,
        status: "disconnected",
        phoneLast4: null,
      });
      await repo.syncChannelIntegrationStatus({
        workspaceId: ctxOrganizationId,
        tenantId: session.tenant_id,
        status: "disconnected",
        actorUserId: ctxUserId,
      });
    } else if (err instanceof WahaQrNotReadyError && adapter.mode === "live") {
      try {
        const liveStatus = await adapter.getSessionStatus(session.waha_session_name);
        liveSessionStatus = liveStatus.status;

        if (liveStatus.status === "connected") {
          await repo.updateStatusViaRpc({
            wahaSessionName: session.waha_session_name,
            status: "connected",
            phoneLast4: liveStatus.phoneLast4,
          });
          await repo.syncChannelIntegrationStatus({
            workspaceId: ctxOrganizationId,
            tenantId: session.tenant_id,
            status: "connected",
            actorUserId: ctxUserId,
          });
          return jsonNoStore(
            { error: "WhatsApp já está conectado.", status: "connected", code: "already_connected" },
            { status: 409 }
          );
        }

        // Auto-heal sessions stuck in FAILED or STOPPED state right on the server
        if (
          autoHeal &&
          !isMemberFallback &&
          (liveStatus.status === "failed" || liveStatus.status === "disconnected")
        ) {
          try {
            const config = getWahaRuntimeConfig(req.nextUrl.origin);
            const restarted = await adapter.createAndStartSession({
              sessionName: session.waha_session_name,
              webhookUrl: config.webhookPublicUrl,
              webhookHmacSecret: config.webhookHmacSecret || "",
            });
            liveSessionStatus = restarted.status;
            await repo.updateStatusViaRpc({
              wahaSessionName: session.waha_session_name,
              status: restarted.status,
              phoneLast4: restarted.phoneLast4,
            });
            autoHealed = true;
            await new Promise((r) => setTimeout(r, 1_500));
            qr = await adapter.getQrImage(session.waha_session_name);
          } catch (healErr) {
            if (healErr instanceof WahaQrNotReadyError) {
              qrDiagnosticCode = healErr.diagnosticCode ?? qrDiagnosticCode;
            } else if (healErr instanceof WahaUnavailableError) {
              qrDiagnosticCode = healErr.diagnosticCode ?? qrDiagnosticCode;
            }
          }
        }
      } catch {
        // Proceed with qr_not_ready error below
      }
    }

    if (!qr) {
      const code =
        err instanceof WahaSessionNotFoundError
          ? "session_not_found"
          : err instanceof WahaQrNotReadyError
            ? "qr_not_ready"
            : err instanceof WahaUnavailableError
              ? "waha_unavailable"
              : "qr_unavailable";

      await emitSecurityEvent({
        organizationId: ctxOrganizationId,
        requestId: ctxRequestId,
        actorUserId: ctxUserId,
        eventType: "whatsapp_qr_failed",
        resource: "api:whatsapp:read",
        severity: "warning",
        ipAddress: ctxIpAddress,
        metadata: {
          sessionId: session.id,
          reason: code,
          ...(liveSessionStatus ? { sessionStatus: liveSessionStatus } : {}),
          ...(qrDiagnosticCode ? { diagnosticCode: qrDiagnosticCode } : {}),
          ...(autoHealed ? { autoHealed: true } : {}),
        },
      });

      return jsonNoStore(
        {
          error: "Não foi possível gerar o QR agora. Tente novamente em instantes.",
          status: "error",
          code,
          ...(liveSessionStatus ? { sessionStatus: liveSessionStatus } : {}),
          ...(autoHealed ? { autoHealed: true } : {}),
        },
        { status: 503 }
      );
    }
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
      organizationId: ctxOrganizationId,
      requestId: ctxRequestId,
      actorUserId: ctxUserId,
      eventType: "whatsapp_qr_expired",
      resource: "api:whatsapp:read",
      severity: "info",
      ipAddress: ctxIpAddress,
      metadata: { sessionId: session.id, reason: qrReason },
    });
  }

  // Keep DB in sync with WAHA QR readiness so silent status polls never hide a live QR behind "connecting"
  if (session.connection_status !== "scan_qr") {
    await repo
      .updateStatusViaRpc({
        wahaSessionName: session.waha_session_name,
        status: "scan_qr",
        phoneLast4: null,
      })
      .catch(() => undefined);
  }

  // Emit audit log strictly WITHOUT QR bytes/base64 or session name
  await emitSecurityEvent({
    organizationId: ctxOrganizationId,
    requestId: ctxRequestId,
    actorUserId: ctxUserId,
    eventType: "whatsapp_qr_generated",
    resource: "api:whatsapp:read",
    severity: "info",
    ipAddress: ctxIpAddress,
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
