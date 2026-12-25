import type { SupabaseClient } from "@supabase/supabase-js";
import { emitSecurityEvent } from "@/lib/security/audit";
import { getWahaAdapter } from "@/lib/whatsapp/waha-adapter";

function isSubscriptionExpiredTrial(sub: {
  status?: string | null;
  trial_ends_at?: string | null;
}): boolean {
  if (!sub) return false;
  if (sub.status === "expired" || sub.status === "incomplete_expired") return true;
  if (sub.status === "trialing" && sub.trial_ends_at) {
    const endsAt = new Date(sub.trial_ends_at).getTime();
    return Number.isFinite(endsAt) && endsAt <= Date.now();
  }
  return false;
}

/**
 * Disconnects and deletes active WAHA sessions for a single workspace whose trial has expired,
 * then marks whatsapp_sessions and channel_integrations as disconnected in Postgres.
 * Safe and idempotent: returns immediately if no active sessions remain in the DB.
 */
export async function disconnectExpiredTrialSessionsForWorkspace(
  admin: SupabaseClient,
  organizationId: string
): Promise<{ disconnected: number; errors: number }> {
  if (!organizationId) return { disconnected: 0, errors: 0 };

  const { data: sub } = await admin
    .from("subscriptions")
    .select("status, trial_ends_at")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!sub || !isSubscriptionExpiredTrial(sub)) {
    return { disconnected: 0, errors: 0 };
  }

  const { data: tenantRow } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!tenantRow?.id) return { disconnected: 0, errors: 0 };
  const tenantId = String(tenantRow.id);

  const { data: activeSessions } = await admin
    .from("whatsapp_sessions")
    .select("id, session_name, waha_session_name, status, connection_status")
    .eq("tenant_id", tenantId);

  const toDisconnect = (activeSessions || []).filter((s) => {
    const st = String(s.connection_status || s.status || "").toLowerCase();
    return st && st !== "disconnected" && st !== "stopped";
  });

  if (toDisconnect.length === 0) {
    return { disconnected: 0, errors: 0 };
  }

  const adapter = getWahaAdapter();
  const nowIso = new Date().toISOString();
  let disconnected = 0;
  let errors = 0;

  for (const sess of toDisconnect) {
    const wahaName = String(sess.waha_session_name || sess.session_name || "").trim();
    if (wahaName) {
      try {
        await adapter.logoutAndDeleteSession(wahaName);
      } catch {
        errors += 1;
      }
    }

    try {
      await admin
        .from("whatsapp_sessions")
        .update({
          status: "STOPPED",
          connection_status: "disconnected",
          qr_code: null,
          phone_last4: null,
          connected_at: null,
          desconectado_em: nowIso,
          last_seen_at: nowIso,
        })
        .eq("id", sess.id);
      disconnected += 1;
    } catch {
      errors += 1;
    }
  }

  await admin
    .from("channel_integrations")
    .update({ status: "disconnected", updated_at: nowIso })
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp");

  await emitSecurityEvent({
    organizationId,
    requestId: `trial-cleanup-${Date.now()}`,
    actorUserId: null,
    eventType: "trial_expired_whatsapp_disconnected",
    resource: "service:whatsapp:trial-cleanup",
    severity: "info",
    ipAddress: "internal",
    metadata: { disconnected, errors },
  }).catch(() => undefined);

  return { disconnected, errors };
}

/**
 * Periodic sweep across expired trials (capped at 20 workspaces per run so Worker runtime stays fast).
 */
export async function disconnectAllExpiredTrialSessions(
  admin: SupabaseClient
): Promise<{ workspacesChecked: number; disconnected: number; errors: number }> {
  const nowIso = new Date().toISOString();

  const { data: expiredSubs } = await admin
    .from("subscriptions")
    .select("organization_id, status, trial_ends_at")
    .or(`status.eq.expired,status.eq.incomplete_expired,and(status.eq.trialing,trial_ends_at.lte.${nowIso})`)
    .limit(20);

  if (!expiredSubs || expiredSubs.length === 0) {
    return { workspacesChecked: 0, disconnected: 0, errors: 0 };
  }

  let disconnected = 0;
  let errors = 0;
  for (const sub of expiredSubs) {
    if (!sub.organization_id) continue;
    const res = await disconnectExpiredTrialSessionsForWorkspace(
      admin,
      String(sub.organization_id)
    ).catch(() => ({ disconnected: 0, errors: 1 }));
    disconnected += res.disconnected;
    errors += res.errors;
  }

  return {
    workspacesChecked: expiredSubs.length,
    disconnected,
    errors,
  };
}
