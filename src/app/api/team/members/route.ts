import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const patchMemberSchema = z.object({
  tenant_id: z.string().uuid(),
  user_id: z.string().uuid(),
  role: z.enum(["owner", "admin", "agente"]).optional(),
  allowed_pages: z.array(z.string().min(1).max(60)).nullable().optional(),
  recebe_leads: z.boolean().optional(),
  ativo: z.boolean().optional(),
  team_ids: z.array(z.string().uuid()).optional(),
  cargo: z.string().max(120).nullable().optional(),
  especialidade: z.string().max(200).nullable().optional(),
  descricao_atendimento: z.string().max(600).nullable().optional(),
  palavras_chave: z.array(z.string().min(1).max(60)).max(30).optional(),
  aceita_relotacao: z.boolean().optional(),
});

async function authorize(tenantId: string, targetUserId: string) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Serviço indisponível." }, { status: 503 }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  }
  const [{ data: actor }, { data: target }, { data: profile }, { data: tenant }] =
    await Promise.all([
      admin
        .from("tenant_members")
        .select("role, ativo")
        .eq("tenant_id", tenantId)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin
        .from("tenant_members")
        .select("role")
        .eq("tenant_id", tenantId)
        .eq("user_id", targetUserId)
        .maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
      admin.from("tenants").select("id, organization_id").eq("id", tenantId).maybeSingle(),
    ]);

  const isSuper = Boolean(profile?.is_super_admin);
  const isOwner = actor?.role === "owner";
  const isAdmin = actor?.role === "admin";
  if (!isSuper && (!actor || actor.ativo === false || (!isOwner && !isAdmin))) {
    return { error: NextResponse.json({ error: "Sem permissão." }, { status: 403 }) };
  }
  if (!target) {
    return { error: NextResponse.json({ error: "Membro não encontrado." }, { status: 404 }) };
  }
  if (target.role === "owner" && !isSuper && !isOwner) {
    return {
      error: NextResponse.json({ error: "Somente o Owner pode alterar outro Owner." }, { status: 403 }),
    };
  }
  return { admin, user, tenant, isSuper, isOwner };
}

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = patchMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const data = parsed.data;
  const ctx = await authorize(data.tenant_id, data.user_id);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `team-members:${ctx.user.id}`, {
    limit: 40,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (data.role === "owner" && !ctx.isSuper && !ctx.isOwner) {
    return NextResponse.json({ error: "Somente o Owner pode promover para Owner." }, { status: 403 });
  }

  // Validate cross-tenant ownership of every requested team_id BEFORE modifying memberships
  const requestedTeamIds =
    data.team_ids !== undefined ? Array.from(new Set(data.team_ids)) : undefined;
  if (requestedTeamIds && requestedTeamIds.length > 0) {
    const { data: ownedTeams } = await ctx.admin
      .from("teams")
      .select("id")
      .eq("tenant_id", data.tenant_id)
      .in("id", requestedTeamIds);
    const ownedSet = new Set((ownedTeams || []).map((t) => t.id));
    if (requestedTeamIds.some((id) => !ownedSet.has(id))) {
      return NextResponse.json(
        { error: "Uma ou mais equipes não pertencem a este workspace." },
        { status: 403 }
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (data.role !== undefined) patch.role = data.role;
  if (data.allowed_pages !== undefined) patch.allowed_pages = data.allowed_pages;
  if (data.recebe_leads !== undefined) patch.recebe_leads = data.recebe_leads;
  if (data.ativo !== undefined) patch.ativo = data.ativo;
  if (data.cargo !== undefined) patch.cargo = data.cargo?.trim() || null;
  if (data.especialidade !== undefined) patch.especialidade = data.especialidade?.trim() || null;
  if (data.descricao_atendimento !== undefined) {
    patch.descricao_atendimento = data.descricao_atendimento?.trim() || null;
  }
  if (data.palavras_chave !== undefined) {
    patch.palavras_chave = Array.from(
      new Set(data.palavras_chave.map((k) => k.trim()).filter(Boolean))
    );
  }
  if (data.aceita_relotacao !== undefined) patch.aceita_relotacao = data.aceita_relotacao;

  if (Object.keys(patch).length > 0) {
    const { error: uErr } = await ctx.admin
      .from("tenant_members")
      .update(patch)
      .eq("tenant_id", data.tenant_id)
      .eq("user_id", data.user_id);
    if (uErr) {
      return NextResponse.json({ error: "Erro ao atualizar membro." }, { status: 500 });
    }
  }

  if (data.ativo === false) {
    await ctx.admin
      .from("extension_devices")
      .update({
        status: "revogado",
        revoked_at: new Date().toISOString(),
        revoked_by: ctx.user.id,
      })
      .eq("tenant_id", data.tenant_id)
      .eq("user_id", data.user_id)
      .eq("status", "ativo");
  }

  if (requestedTeamIds !== undefined) {
    await ctx.admin
      .from("team_members")
      .delete()
      .eq("tenant_id", data.tenant_id)
      .eq("user_id", data.user_id);
    if (requestedTeamIds.length > 0) {
      await ctx.admin.from("team_members").insert(
        requestedTeamIds.map((teamId) => ({
          team_id: teamId,
          tenant_id: data.tenant_id,
          user_id: data.user_id,
          recebe_leads: data.recebe_leads ?? true,
        }))
      );
    }
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
  }
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  const userId = req.nextUrl.searchParams.get("user_id") || "";
  if (!z.string().uuid().safeParse(tenantId).success || !z.string().uuid().safeParse(userId).success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }
  const ctx = await authorize(tenantId, userId);
  if ("error" in ctx) return ctx.error;

  const rl = await checkRateLimit("api", `team-members:${ctx.user.id}`, {
    limit: 40,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  if (userId === ctx.user.id) {
    return NextResponse.json({ error: "Você não pode remover seu próprio acesso." }, { status: 400 });
  }

  await ctx.admin
    .from("extension_devices")
    .update({
      status: "revogado",
      revoked_at: new Date().toISOString(),
      revoked_by: ctx.user.id,
    })
    .eq("tenant_id", tenantId)
    .eq("user_id", userId)
    .eq("status", "ativo");

  await ctx.admin
    .from("team_members")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("user_id", userId);

  const { error: delErr } = await ctx.admin
    .from("tenant_members")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("user_id", userId);

  if (delErr) {
    return NextResponse.json({ error: "Erro ao remover membro." }, { status: 500 });
  }

  if (ctx.tenant?.organization_id) {
    await ctx.admin
      .from("organization_members")
      .delete()
      .eq("organization_id", ctx.tenant.organization_id)
      .eq("user_id", userId);
    await ctx.admin
      .from("user_sessions")
      .delete()
      .eq("organization_id", ctx.tenant.organization_id)
      .eq("user_id", userId);
  }

  await ctx.admin.from("audit_logs").insert({
    tenant_id: tenantId,
    user_id: ctx.user.id,
    user_email: ctx.user.email ?? null,
    acao: "REVOKE_MEMBER_ACCESS",
    tabela: "tenant_members",
    registro_id: userId,
    detalhes: { revoked_user_id: userId },
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
