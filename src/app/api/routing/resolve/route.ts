import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { resolveSmartRoute } from "@/lib/routing/smart-router";

const BodySchema = z.object({
  tenant_id: z.string().uuid(),
  message: z.string().min(1).max(4000),
  contact_id: z.string().uuid().optional(),
  current_agent_id: z.string().uuid().nullable().optional(),
  apply: z.boolean().optional().default(true),
});

function eqConst(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function authorize(req: NextRequest, tenantId: string) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return { error: NextResponse.json({ error: "db_unavailable" }, { status: 503 }) };
  }

  const bridgeHeader = req.headers.get("x-flowik-bridge-secret") || "";
  const secrets = [
    readServerEnv("N8N_BRIDGE_SECRET"),
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET"),
    readServerEnv("N8N_WEBHOOK_HMAC_SECRET"),
  ].filter((s): s is string => Boolean(s));
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY") || "";

  if (
    (bridgeHeader && secrets.some((s) => eqConst(bridgeHeader, s))) ||
    (bearer && serviceRoleKey && eqConst(bearer, serviceRoleKey))
  ) {
    return { admin, isInternal: true, userId: null as string | null };
  }

  if (!verifyCsrfOrigin(req)) {
    return { error: NextResponse.json({ error: "CSRF validation failed" }, { status: 403 }) };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: NextResponse.json({ error: "auth_unavailable" }, { status: 503 }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!profile?.is_super_admin && (!member || member.ativo === false)) {
    return { error: NextResponse.json({ error: "Sem permissão." }, { status: 403 }) };
  }

  const rl = await checkRateLimit("api", `routing-resolve:${tenantId}:${user.id}`, {
    limit: 60,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return { error: buildRateLimitResponse(rl) };
  }

  return { admin, isInternal: false, userId: user.id };
}

/**
 * POST /api/routing/resolve
 * Multi-tenant smart routing brain: inspects an inbound message against the tenant's
 * eligible team members (name, cargo, specialty, keywords) and specialized AI agents,
 * optionally assigning the contact immediately.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const { tenant_id, message, contact_id, current_agent_id, apply } = parsed.data;
  const auth = await authorize(req, tenant_id);
  if ("error" in auth) return auth.error;

  const [{ data: rawMembers }, { data: rawAgents }] = await Promise.all([
    auth.admin
      .from("tenant_members")
      .select("user_id, ativo, cargo, especialidade, descricao_atendimento, palavras_chave, aceita_relotacao")
      .eq("tenant_id", tenant_id),
    auth.admin
      .from("ai_agents")
      .select("id, nome, tipo, ativo, especialidade, palavras_chave_roteamento, aceita_relotacao")
      .eq("tenant_id", tenant_id),
  ]);

  const userIds = (rawMembers || []).map((m) => m.user_id).filter(Boolean);
  const { data: profiles } =
    userIds.length > 0
      ? await auth.admin.from("profiles").select("id, nome, full_name, email").in("id", userIds)
      : { data: [] as Array<{ id: string; nome?: string | null; full_name?: string | null; email?: string | null }> };

  const profileMap = new Map(
    (profiles || []).map((p) => [
      p.id,
      p.nome || p.full_name || (p.email ? p.email.split("@")[0] : null),
    ])
  );

  const members = (rawMembers || []).map((m) => ({
    user_id: m.user_id,
    nome: profileMap.get(m.user_id) || null,
    cargo: m.cargo ?? null,
    especialidade: m.especialidade ?? null,
    descricao_atendimento: m.descricao_atendimento ?? null,
    palavras_chave: Array.isArray(m.palavras_chave) ? m.palavras_chave : [],
    aceita_relotacao: m.aceita_relotacao ?? true,
    ativo: m.ativo ?? true,
  }));

  const agents = (rawAgents || []).map((a) => ({
    id: a.id,
    nome: a.nome,
    tipo: a.tipo ?? null,
    especialidade: a.especialidade ?? null,
    palavras_chave_roteamento: Array.isArray(a.palavras_chave_roteamento)
      ? a.palavras_chave_roteamento
      : [],
    aceita_relotacao: a.aceita_relotacao ?? true,
    ativo: a.ativo ?? true,
  }));

  const decision = resolveSmartRoute({
    message,
    members,
    agents,
    currentAgentId: current_agent_id,
  });

  if (apply && contact_id && decision.targetType === "member" && decision.targetId) {
    await auth.admin
      .from("contacts")
      .update({
        assigned_user_id: decision.targetId,
        ia_pausada: true,
      })
      .eq("id", contact_id)
      .eq("tenant_id", tenant_id);

    await auth.admin.from("reminders").insert({
      tenant_id,
      contact_id,
      titulo: `Lead relotado para ${decision.targetName || "membro da equipe"}`,
      conteudo: decision.reason || "Transferência dinâmica realizada pelo cérebro de roteamento.",
      cor: "roxo",
      lembrar_em: new Date().toISOString(),
      origem: "ia",
      tipo: "geral",
    });
  }

  return NextResponse.json(
    { ok: true, decision },
    { headers: { "Cache-Control": "no-store" } }
  );
}
