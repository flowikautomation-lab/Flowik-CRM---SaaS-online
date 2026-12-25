import { NextRequest } from "next/server";
import { getEffectiveWorkspaceLimits } from "@config/plans";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CURRENT_RISK_ACK_VERSION,
  isActiveWhatsAppStatus,
  toSafeWhatsAppSessionDTO,
  type WhatsAppSessionRecord,
} from "@/lib/whatsapp/types";
import {
  WahaSessionNotFoundError,
  getWahaAdapter,
} from "@/lib/whatsapp/waha-adapter";
import {
  createSupabaseWhatsAppRepository,
  getWhatsAppSessionRepository,
  jsonNoStore,
} from "@/lib/whatsapp/session-service";
import { disconnectExpiredTrialSessionsForWorkspace } from "@/lib/whatsapp/trial-cleanup";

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
 * Reads workspace sessions from DB and reconciles active sessions (or latest when
 * `?sync=1`) in real time against the live WAHA server so deleted/stopped sessions
 * immediately transition to `disconnected` in Postgres and the UI.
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

  const adminForCleanup = createSupabaseAdminClient();
  if (adminForCleanup && auth.ctx.entitlements.isTrial) {
    await disconnectExpiredTrialSessionsForWorkspace(
      adminForCleanup,
      auth.ctx.organizationId
    ).catch(() => undefined);
  }

  const rawSessions = await repo.listWorkspaceSessions(auth.ctx.organizationId);
  const adapter = getWahaAdapter();
  const forceSync = req.nextUrl.searchParams.get("sync") === "1";

  let sessions: WhatsAppSessionRecord[] = rawSessions;
  let syncStatus: "live_ok" | "waha_unreachable" | "db_only" = "db_only";

  if (adapter.mode === "live" && rawSessions.length > 0) {
    const toCheck = rawSessions.filter(
      (s, idx) => s.connection_status !== "disconnected" || (forceSync && idx === 0)
    );

    if (toCheck.length > 0) {
      let hadUnreachable = false;
      const checkIds = new Set(toCheck.map((s) => s.id));
      const updatedMap = new Map<string, WhatsAppSessionRecord>();

      await Promise.all(
        toCheck.map(async (sess) => {
          try {
            const live = await adapter.getSessionStatus(sess.waha_session_name);
            const statusChanged = live.status !== sess.connection_status;
            const phoneChanged = Boolean(live.phoneLast4 && live.phoneLast4 !== sess.phone_last4);

            if (statusChanged || phoneChanged) {
              const nowIso = new Date().toISOString();
              await repo.updateStatusViaRpc({
                wahaSessionName: sess.waha_session_name,
                status: live.status,
                phoneLast4: live.phoneLast4,
                eventAt: nowIso,
              });
              if (statusChanged) {
                await repo.syncChannelIntegrationStatus({
                  workspaceId: auth.ctx.organizationId,
                  tenantId: sess.tenant_id,
                  status:
                    live.status === "connected"
                      ? "connected"
                      : live.status === "failed"
                        ? "error"
                        : "disconnected",
                  actorUserId: auth.ctx.userId,
                });
              }
              updatedMap.set(sess.id, {
                ...sess,
                connection_status: live.status,
                phone_last4:
                  live.status === "disconnected"
                    ? null
                    : (live.phoneLast4 ?? sess.phone_last4),
                connected_at:
                  live.status === "connected"
                    ? (sess.connected_at ?? nowIso)
                    : live.status === "disconnected"
                      ? null
                      : sess.connected_at,
                last_seen_at: nowIso,
              });
            }
          } catch (err) {
            if (err instanceof WahaSessionNotFoundError) {
              if (sess.connection_status !== "disconnected") {
                const nowIso = new Date().toISOString();
                await repo.updateStatusViaRpc({
                  wahaSessionName: sess.waha_session_name,
                  status: "disconnected",
                  phoneLast4: null,
                  eventAt: nowIso,
                });
                await repo.syncChannelIntegrationStatus({
                  workspaceId: auth.ctx.organizationId,
                  tenantId: sess.tenant_id,
                  status: "disconnected",
                  actorUserId: auth.ctx.userId,
                });
                updatedMap.set(sess.id, {
                  ...sess,
                  connection_status: "disconnected",
                  phone_last4: null,
                  connected_at: null,
                  last_seen_at: nowIso,
                });
              }
            } else {
              hadUnreachable = true;
            }
          }
        })
      );

      sessions = rawSessions.map((s) => (checkIds.has(s.id) && updatedMap.has(s.id) ? updatedMap.get(s.id)! : s));
      syncStatus = hadUnreachable ? "waha_unreachable" : "live_ok";
    }
  }

  const teamNameMap = new Map<string, string>();
  const userNameMap = new Map<string, string>();
  const admin = createSupabaseAdminClient();
  if (admin && sessions.length > 0) {
    const teamIds = Array.from(
      new Set(sessions.map((s) => s.assigned_team_id).filter((v): v is string => Boolean(v)))
    );
    const userIds = Array.from(
      new Set(sessions.map((s) => s.assigned_user_id).filter((v): v is string => Boolean(v)))
    );
    const [teamsRes, usersRes] = await Promise.all([
      teamIds.length > 0
        ? admin.from("teams").select("id, nome").in("id", teamIds)
        : Promise.resolve({ data: [] as Array<{ id: string; nome: string }> }),
      userIds.length > 0
        ? admin.from("profiles").select("id, nome, full_name").in("id", userIds)
        : Promise.resolve({ data: [] as Array<{ id: string; nome: string | null; full_name: string | null }> }),
    ]);
    for (const t of teamsRes.data || []) teamNameMap.set(t.id, t.nome);
    for (const u of usersRes.data || []) {
      const label = u.nome || u.full_name;
      if (label) userNameMap.set(u.id, label);
    }
  }

  const safeSessions = sessions.map((s) =>
    toSafeWhatsAppSessionDTO(s, {
      assignedTeamName: s.assigned_team_id ? teamNameMap.get(s.assigned_team_id) ?? null : null,
      assignedUserName: s.assigned_user_id ? userNameMap.get(s.assigned_user_id) ?? null : null,
    })
  );
  const activeSafeSessions = safeSessions.filter((s) => isActiveWhatsAppStatus(s.status));
  const activeNumbers = activeSafeSessions.length;
  const limits = getEffectiveWorkspaceLimits({
    planSlug: auth.ctx.entitlements.planSlug,
    isTrialing: auth.ctx.entitlements.isTrial,
  });
  const customMaxWa = Number(auth.ctx.entitlements.effectiveLimits?.maxWhatsappNumbers);
  const maxNumbers =
    Number.isFinite(customMaxWa) && customMaxWa > 0
      ? Math.floor(customMaxWa)
      : limits.maxWhatsappNumbers;

  return jsonNoStore({
    session: activeSafeSessions[0] ?? safeSessions[0] ?? null,
    sessions: safeSessions,
    syncStatus,
    planLimit: {
      maxNumbers,
      activeNumbers,
    },
    riskAckVersion: CURRENT_RISK_ACK_VERSION,
  });
}
