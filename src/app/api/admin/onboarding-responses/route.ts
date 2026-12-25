import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export interface AdminOnboardingResponseItem {
  id: string;
  user_id: string;
  workspace_id: string;
  tenant_id: string | null;
  user_email: string | null;
  user_name: string | null;
  organization_name: string | null;
  completed: boolean;
  completed_at: string | null;
  updated_at: string;
  answers: {
    welcome?: {
      country?: string;
      language?: string;
      timezone?: string;
      annualRevenue?: string;
      segment?: string;
      goal?: string;
      businessAddress?: string;
      googleMapsUrl?: string;
    };
    knowledge?: {
      description?: string;
      tone?: string;
      faqs?: string;
      skills?: Array<{ nome?: string; descricao?: string }>;
      products?: Array<{ nome?: string; preco?: number | null; descricao?: string }>;
      integracoesConfig?: Record<string, { ler?: boolean; enviar?: boolean }>;
    };
    qualification?: {
      questions?: string[];
    };
    team?: {
      invites?: Array<{ email?: string; role?: string }>;
      skipped?: boolean;
    };
  };
  source: "onboarding_responses" | "workspace_state";
}

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * GET /api/admin/onboarding-responses
 * Strictly restricted to authenticated users with profiles.is_super_admin === true.
 * Returns real onboarding responses merged with historical workspace state rows.
 */
export async function GET(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return jsonNoStore({ error: "Serviço indisponível." }, 503);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonNoStore({ error: "Autenticação necessária." }, 401);
  }

  const rl = await checkRateLimit("api", `admin-onboarding-responses:${user.id}`, {
    limit: 60,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    const res = buildRateLimitResponse(rl, "Muitas requisições. Aguarde instantes.");
    res.headers.set("Cache-Control", "no-store, private");
    return res;
  }

  const { data: callerProfile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!callerProfile?.is_super_admin) {
    await emitSecurityEvent({
      organizationId: null,
      requestId,
      actorUserId: user.id,
      eventType: "unauthorized_super_admin_access",
      resource: "GET /api/admin/onboarding-responses",
      severity: "warning",
      ipAddress,
    }).catch(() => undefined);
    return jsonNoStore({ error: "Acesso restrito ao Super Admin." }, 403);
  }

  const [respRowsRes, stateRowsRes, progressRowsRes, orgsRes, profilesRes, tenantsRes] =
    await Promise.all([
      admin
        .from("onboarding_responses")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(300)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
      admin
        .from("onboarding_workspace_state")
        .select("workspace_id, personalization, completed_at, updated_at, created_at")
        .order("updated_at", { ascending: false })
        .limit(300)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
      admin
        .from("onboarding_progress")
        .select("workspace_id, user_id, step_key, metadata, completed_at")
        .limit(1500)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
      admin
        .from("organizations")
        .select("id, name, owner_id, business_segment, onboarding_completed, created_at")
        .limit(500)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
      admin
        .from("profiles")
        .select("id, email, nome, full_name, onboarding_concluido_em")
        .limit(500)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
      admin
        .from("tenants")
        .select("id, organization_id, nome")
        .limit(500)
        .then((r) => (r.error ? { data: [] as Record<string, unknown>[] } : r)),
    ]);

  const orgMap = new Map<string, Record<string, unknown>>();
  for (const o of (orgsRes.data || []) as Record<string, unknown>[]) {
    if (o.id) orgMap.set(String(o.id), o);
  }
  const profileMap = new Map<string, Record<string, unknown>>();
  for (const p of (profilesRes.data || []) as Record<string, unknown>[]) {
    if (p.id) profileMap.set(String(p.id), p);
  }
  const tenantByOrg = new Map<string, Record<string, unknown>>();
  for (const t of (tenantsRes.data || []) as Record<string, unknown>[]) {
    if (t.organization_id) tenantByOrg.set(String(t.organization_id), t);
  }

  const progressByWorkspace = new Map<string, Record<string, Record<string, unknown>>>();
  const userByWorkspace = new Map<string, string>();
  for (const pr of (progressRowsRes.data || []) as Record<string, unknown>[]) {
    const wsId = String(pr.workspace_id || "");
    const stepKey = String(pr.step_key || "");
    if (!wsId || !stepKey) continue;
    if (pr.user_id && !userByWorkspace.has(wsId)) {
      userByWorkspace.set(wsId, String(pr.user_id));
    }
    const bucket = progressByWorkspace.get(wsId) || {};
    bucket[stepKey] =
      pr.metadata && typeof pr.metadata === "object" && !Array.isArray(pr.metadata)
        ? (pr.metadata as Record<string, unknown>)
        : {};
    progressByWorkspace.set(wsId, bucket);
  }

  const itemsByWorkspace = new Map<string, AdminOnboardingResponseItem>();

  // 1) Primary source: dedicated public.onboarding_responses table
  for (const r of (respRowsRes.data || []) as Record<string, unknown>[]) {
    const wsId = String(r.workspace_id || "");
    const uid = String(r.user_id || "");
    if (!wsId || !uid) continue;
    const org = orgMap.get(wsId);
    const prof = profileMap.get(uid);
    const answers =
      r.answers && typeof r.answers === "object" && !Array.isArray(r.answers)
        ? (r.answers as AdminOnboardingResponseItem["answers"])
        : {};

    itemsByWorkspace.set(`${wsId}:${uid}`, {
      id: String(r.id || `${wsId}:${uid}`),
      user_id: uid,
      workspace_id: wsId,
      tenant_id: r.tenant_id ? String(r.tenant_id) : (tenantByOrg.get(wsId)?.id as string) || null,
      user_email:
        (r.user_email as string | null) || (prof?.email as string | null) || null,
      user_name:
        (r.user_name as string | null) ||
        (prof?.nome as string | null) ||
        (prof?.full_name as string | null) ||
        null,
      organization_name:
        (r.organization_name as string | null) ||
        (org?.name as string | null) ||
        (tenantByOrg.get(wsId)?.nome as string | null) ||
        null,
      completed: Boolean(r.completed || org?.onboarding_completed),
      completed_at:
        (r.completed_at as string | null) ||
        (prof?.onboarding_concluido_em as string | null) ||
        null,
      updated_at: String(r.updated_at || r.created_at || new Date().toISOString()),
      answers,
      source: "onboarding_responses",
    });
  }

  // 2) Backfill historical workspaces from onboarding_workspace_state + onboarding_progress
  for (const s of (stateRowsRes.data || []) as Record<string, unknown>[]) {
    const wsId = String(s.workspace_id || "");
    if (!wsId) continue;
    const org = orgMap.get(wsId);
    const uid = String(userByWorkspace.get(wsId) || org?.owner_id || "");
    if (!uid) continue;
    const composite = `${wsId}:${uid}`;
    if (itemsByWorkspace.has(composite)) continue;

    const prof = profileMap.get(uid);
    const stepsMeta = progressByWorkspace.get(wsId) || {};
    const personalization =
      s.personalization && typeof s.personalization === "object" && !Array.isArray(s.personalization)
        ? (s.personalization as Record<string, unknown>)
        : {};
    const welcomeMeta = { ...personalization, ...(stepsMeta.welcome || {}) };
    const qualMeta = stepsMeta.qualification || {};
    const knowledgeMeta = stepsMeta.knowledge || {};

    itemsByWorkspace.set(composite, {
      id: `state:${wsId}`,
      user_id: uid,
      workspace_id: wsId,
      tenant_id: (tenantByOrg.get(wsId)?.id as string) || null,
      user_email: (prof?.email as string | null) || null,
      user_name:
        (prof?.nome as string | null) || (prof?.full_name as string | null) || null,
      organization_name:
        (org?.name as string | null) || (tenantByOrg.get(wsId)?.nome as string | null) || null,
      completed: Boolean(
        s.completed_at || org?.onboarding_completed || prof?.onboarding_concluido_em
      ),
      completed_at:
        (s.completed_at as string | null) ||
        (prof?.onboarding_concluido_em as string | null) ||
        null,
      updated_at: String(s.updated_at || s.created_at || org?.created_at || new Date().toISOString()),
      answers: {
        welcome: Object.keys(welcomeMeta).length > 0 ? (welcomeMeta as AdminOnboardingResponseItem["answers"]["welcome"]) : undefined,
        knowledge:
          Object.keys(knowledgeMeta).length > 0
            ? (knowledgeMeta as AdminOnboardingResponseItem["answers"]["knowledge"])
            : undefined,
        qualification: Array.isArray(qualMeta.questions)
          ? { questions: qualMeta.questions as string[] }
          : undefined,
      },
      source: "workspace_state",
    });
  }

  const items = Array.from(itemsByWorkspace.values()).sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  return jsonNoStore({
    items,
    total: items.length,
    completedCount: items.filter((i) => i.completed).length,
  });
}
