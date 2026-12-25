import { NextRequest } from "next/server";
import { z } from "zod";
import { getEffectiveWorkspaceLimits } from "@config/plans";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import {
  CURRENT_RISK_ACK_VERSION,
  formatMaskedPhone,
  generateManagedSessionName,
  isActiveWhatsAppStatus,
} from "@/lib/whatsapp/types";
import { getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { getWahaAdapter } from "@/lib/whatsapp/waha-adapter";
import {
  createSupabaseWhatsAppRepository,
  jsonNoStore,
} from "@/lib/whatsapp/session-service";

const memberConnectSchema = z.object({
  acceptRisk: z.literal(true),
  displayName: z.string().trim().min(1).max(80).optional(),
  riskAckVersion: z.string().trim().min(1).max(32).optional(),
});

async function resolveActiveMemberContext(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: jsonNoStore({ error: "Serviço indisponível." }, { status: 503 }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: jsonNoStore({ error: "Não autenticado." }, { status: 401 }) };
  }

  const orgId = req.headers.get("x-organization-id")?.trim() || null;
  let tenantQuery = admin.from("tenants").select("id, organization_id");
  if (orgId) {
    tenantQuery = tenantQuery.eq("organization_id", orgId);
  }
  const { data: tenantRows } = orgId
    ? await tenantQuery.limit(1)
    : await admin
        .from("tenant_members")
        .select("tenant:tenants!inner(id, organization_id)")
        .eq("user_id", user.id)
        .eq("ativo", true)
        .limit(1);

  let tenantId: string | null = null;
  let organizationId: string | null = orgId;
  if (orgId && Array.isArray(tenantRows) && tenantRows[0]) {
    tenantId = String((tenantRows[0] as { id: string }).id);
  } else if (!orgId && Array.isArray(tenantRows) && tenantRows[0]) {
    const tObj = (tenantRows[0] as { tenant?: { id: string; organization_id: string } | Array<{ id: string; organization_id: string }> }).tenant;
    const picked = Array.isArray(tObj) ? tObj[0] : tObj;
    tenantId = picked?.id ?? null;
    organizationId = picked?.organization_id ?? null;
  }

  if (!tenantId || !organizationId) {
    return { error: jsonNoStore({ error: "Workspace não encontrado." }, { status: 403 }) };
  }

  const { data: member } = await admin
    .from("tenant_members")
    .select("role, ativo")
    .eq("tenant_id", tenantId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member || member.ativo === false) {
    return { error: jsonNoStore({ error: "Sem permissão neste workspace." }, { status: 403 }) };
  }

  return { admin, user, tenantId, organizationId, role: String(member.role) };
}

/**
 * GET /api/integrations/whatsapp/member
 * Strictly restricted view for team members: returns ONLY the device name and phone
 * number of WhatsApp sessions delegated to them (or connected by them).
 */
export async function GET(req: NextRequest) {
  const ctx = await resolveActiveMemberContext(req);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("whatsapp_status_read", `mem:${ctx.user.id}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const { data: memberTeams } = await ctx.admin
    .from("team_members")
    .select("team_id")
    .eq("tenant_id", ctx.tenantId)
    .eq("user_id", ctx.user.id);
  const teamIds = (memberTeams || []).map((t) => t.team_id);

  const { data: allSessions } = await ctx.admin
    .from("whatsapp_sessions")
    .select(
      "id, display_name, phone_last4, connection_status, assigned_team_id, assigned_user_id, created_by_user_id, user_id"
    )
    .eq("tenant_id", ctx.tenantId)
    .order("created_at", { ascending: false });

  const all = allSessions || [];
  const visible = all.filter(
    (s) =>
      s.assigned_user_id === ctx.user.id ||
      s.created_by_user_id === ctx.user.id ||
      s.user_id === ctx.user.id ||
      (s.assigned_team_id && teamIds.includes(s.assigned_team_id))
  );

  const visibleTeamIds = Array.from(
    new Set(visible.map((s) => s.assigned_team_id).filter((v): v is string => Boolean(v)))
  );
  const { data: teamRows } =
    visibleTeamIds.length > 0
      ? await ctx.admin.from("teams").select("id, nome").in("id", visibleTeamIds)
      : { data: [] as Array<{ id: string; nome: string }> };
  const teamMap = new Map((teamRows || []).map((t) => [t.id, t.nome]));

  const entitlements = await getServerWorkspaceEntitlements(ctx.organizationId);
  const limits = getEffectiveWorkspaceLimits({
    planSlug: entitlements.planSlug,
    isTrialing: entitlements.isTrial,
  });
  const customMaxWa = Number(entitlements.effectiveLimits?.maxWhatsappNumbers);
  const maxNumbers =
    Number.isFinite(customMaxWa) && customMaxWa > 0
      ? Math.floor(customMaxWa)
      : limits.maxWhatsappNumbers;
  const activeCount = all.filter((s) =>
    isActiveWhatsAppStatus(String(s.connection_status || "disconnected") as Parameters<typeof isActiveWhatsAppStatus>[0])
  ).length;

  return jsonNoStore({
    sessions: visible.map((s) => ({
      id: s.id,
      displayName: s.display_name || "Aparelho WhatsApp",
      phoneMasked: formatMaskedPhone(s.phone_last4),
      phoneLast4: s.phone_last4 || null,
      status: s.connection_status,
      assignedTeamName: s.assigned_team_id ? teamMap.get(s.assigned_team_id) ?? null : null,
    })),
    canConnectOwnNumber: !entitlements.readOnly && activeCount < maxNumbers,
    planLimit: {
      activeNumbers: activeCount,
      maxNumbers,
    },
  });
}

/**
 * POST /api/integrations/whatsapp/member
 * Allows a team member to connect a WhatsApp number strictly counted against
 * the workspace manager's plan limit.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return jsonNoStore({ error: "CSRF validation failed." }, { status: 403 });
  }
  const ctx = await resolveActiveMemberContext(req);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("whatsapp_session_mutate", `mem:${ctx.user.id}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return jsonNoStore({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = memberConnectSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      { error: "Confirme a ciência de risco antes de conectar.", code: "risk_ack_required" },
      { status: 400 }
    );
  }

  const entitlements = await getServerWorkspaceEntitlements(ctx.organizationId);
  if (entitlements.readOnly) {
    return jsonNoStore(
      { error: "O workspace do gestor está em modo leitura.", code: "read_only_workspace" },
      { status: 403 }
    );
  }

  const limits = getEffectiveWorkspaceLimits({
    planSlug: entitlements.planSlug,
    isTrialing: entitlements.isTrial,
  });
  const customMaxWa = Number(entitlements.effectiveLimits?.maxWhatsappNumbers);
  const maxNumbers =
    Number.isFinite(customMaxWa) && customMaxWa > 0
      ? Math.floor(customMaxWa)
      : limits.maxWhatsappNumbers;

  const repo = createSupabaseWhatsAppRepository(ctx.admin);
  const existing = await repo.listWorkspaceSessions(ctx.organizationId);
  const activeCount = existing.filter((s) => isActiveWhatsAppStatus(s.connection_status)).length;
  if (activeCount >= maxNumbers) {
    return jsonNoStore(
      {
        error: `Limite de números do plano do gestor atingido (${maxNumbers}).`,
        code: "plan_limit_exceeded",
        maxNumbers,
      },
      { status: 403 }
    );
  }

  const config = getWahaRuntimeConfig(req.nextUrl.origin);
  const adapter = getWahaAdapter();
  const managedSessionName = generateManagedSessionName();
  const snapshot = await adapter.createAndStartSession({
    sessionName: managedSessionName,
    webhookUrl: config.webhookPublicUrl,
    webhookHmacSecret: config.webhookHmacSecret || "",
  });

  const saved = await repo.upsertSession({
    workspaceId: ctx.organizationId,
    tenantId: ctx.tenantId,
    userId: ctx.user.id,
    createdByUserId: ctx.user.id,
    assignedUserId: ctx.user.id,
    displayName: parsed.data.displayName || "Meu WhatsApp",
    wahaSessionName: managedSessionName,
    status: snapshot.status,
    phoneLast4: snapshot.phoneLast4,
    riskAckVersion: parsed.data.riskAckVersion || CURRENT_RISK_ACK_VERSION,
    riskAckBy: ctx.user.id,
    riskAckAt: new Date().toISOString(),
  });

  return jsonNoStore(
    {
      session: {
        id: saved.id,
        displayName: saved.display_name || "Meu WhatsApp",
        phoneMasked: formatMaskedPhone(saved.phone_last4),
        phoneLast4: saved.phone_last4,
        status: saved.connection_status,
      },
    },
    { status: 201 }
  );
}
