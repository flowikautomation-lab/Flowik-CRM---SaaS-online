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
 * Periodic sweep across expired trials (capped at 50 active sessions per run).
 * Queries active WhatsApp sessions FIRST in a single call and returns immediately
 * when none are connected, eliminating repeated N+1 queries on idle ticks.
 */
export async function disconnectAllExpiredTrialSessions(
  admin: SupabaseClient
): Promise<{ workspacesChecked: number; disconnected: number; errors: number }> {
  const { data: activeSessions } = await admin
    .from("whatsapp_sessions")
    .select("id, tenant_id, session_name, waha_session_name")
    .or("connection_status.eq.connected,status.eq.WORKING")
    .limit(50);

  if (!activeSessions || activeSessions.length === 0) {
    return { workspacesChecked: 0, disconnected: 0, errors: 0 };
  }

  const tenantIds = Array.from(
    new Set(activeSessions.map((s) => String(s.tenant_id || "")).filter(Boolean))
  );
  if (tenantIds.length === 0) {
    return { workspacesChecked: 0, disconnected: 0, errors: 0 };
  }

  const { data: tenants } = await admin
    .from("tenants")
    .select("id, organization_id")
    .in("id", tenantIds);

  const orgIds = Array.from(
    new Set((tenants || []).map((t) => String(t.organization_id || "")).filter(Boolean))
  );
  if (orgIds.length === 0) {
    return { workspacesChecked: 0, disconnected: 0, errors: 0 };
  }

  const { data: subs } = await admin
    .from("subscriptions")
    .select("organization_id, status, trial_ends_at")
    .in("organization_id", orgIds);

  const expiredOrgIds = (subs || [])
    .filter((sub) => sub.organization_id && isSubscriptionExpiredTrial(sub))
    .map((sub) => String(sub.organization_id));

  if (expiredOrgIds.length === 0) {
    return { workspacesChecked: orgIds.length, disconnected: 0, errors: 0 };
  }

  let disconnected = 0;
  let errors = 0;
  for (const orgId of expiredOrgIds) {
    const res = await disconnectExpiredTrialSessionsForWorkspace(admin, orgId).catch(() => ({
      disconnected: 0,
      errors: 1,
    }));
    disconnected += res.disconnected;
    errors += res.errors;
  }

  return {
    workspacesChecked: expiredOrgIds.length,
    disconnected,
    errors,
  };
}
