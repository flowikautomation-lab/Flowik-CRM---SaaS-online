import { NextRequest } from "next/server";
import { getEffectiveWorkspaceLimits } from "@config/plans";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CURRENT_RISK_ACK_VERSION,
  isActiveWhatsAppStatus,
  toSafeWhatsAppSessionDTO,
} from "@/lib/whatsapp/types";
import {
  createSupabaseWhatsAppRepository,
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
 * GET /api/integrations/whatsapp/status
 * Reads session status STRICTLY from the database (never calls WAHA directly).
 * Returns masked phone, safe timestamps, and workspace plan limits.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:whatsapp:read", { skipCsrf: true });
  if (!auth.ok) return attachNoStore(auth.response);

  const userRl = await checkRateLimit("whatsapp_status_read", `user:${auth.ctx.userId}`);
  if (!userRl.allowed) {
    return withNoStoreRateLimit(userRl, "Muitas consultas de status. Aguarde instantes.");
  }
  const wsRl = await checkRateLimit("whatsapp_status_read", `ws:${auth.ctx.organizationId}`);
  if (!wsRl.allowed) {
    return withNoStoreRateLimit(wsRl, "Muitas consultas de status no workspace.");
  }

  const repoOverride = getWhatsAppSessionRepository();
  const repo = repoOverride ?? (() => {
    const admin = createSupabaseAdminClient();
    return admin ? createSupabaseWhatsAppRepository(admin) : null;
  })();

  if (!repo) {
    return jsonNoStore(
      { error: "Não foi possível consultar o status agora. Tente novamente em instantes.", code: "db_unavailable" },
      { status: 503 }
    );
  }

  const sessions = await repo.listWorkspaceSessions(auth.ctx.organizationId);
  const safeSessions = sessions.map(toSafeWhatsAppSessionDTO);
  const activeNumbers = sessions.filter((s) => isActiveWhatsAppStatus(s.connection_status)).length;
  const limits = getEffectiveWorkspaceLimits({
    planSlug: auth.ctx.entitlements.planSlug,
    isTrialing: auth.ctx.entitlements.isTrial,
  });

  return jsonNoStore({
    session: safeSessions[0] ?? null,
    sessions: safeSessions,
    planLimit: {
      maxNumbers: limits.maxWhatsappNumbers,
      activeNumbers,
    },
    riskAckVersion: CURRENT_RISK_ACK_VERSION,
  });
}
