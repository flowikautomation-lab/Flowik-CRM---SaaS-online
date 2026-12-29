import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const paramsSchema = z.object({
  id: z.string().uuid(),
});

const patchSchema = z.object({
  auto_ai_outreach_enabled: z.boolean(),
  auto_ai_outreach_stage_id: z.string().uuid().nullable().optional(),
  auto_ai_outreach_prompt: z.string().max(2000).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authorizeWorkspaceRequest(req, "api:offers:outreach:update");
  if (!auth.ok) return auth.response;

  const rawParams = await context.params;
  const parsedParams = paramsSchema.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Oferta inválida." }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsedBody = patchSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });
  }

  // Strictly scope to the authenticated workspace's tenant(s)
  const { data: tenants } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", auth.ctx.organizationId);

  const allowedTenantIds = new Set((tenants || []).map((t) => String(t.id)));
  if (allowedTenantIds.size === 0) {
    return NextResponse.json({ error: "Workspace sem tenant ativo." }, { status: 403 });
  }

  const { data: existing } = await admin
    .from("offers")
    .select("id, tenant_id, auto_ai_outreach_stage_id, auto_ai_outreach_prompt")
    .eq("id", parsedParams.data.id)
    .maybeSingle();

  if (!existing || !allowedTenantIds.has(String(existing.tenant_id))) {
    return NextResponse.json({ error: "Oferta não encontrada." }, { status: 404 });
  }

  const updatePayload: {
    auto_ai_outreach_enabled: boolean;
    auto_ai_outreach_stage_id?: string | null;
    auto_ai_outreach_prompt?: string | null;
  } = {
    auto_ai_outreach_enabled: parsedBody.data.auto_ai_outreach_enabled,
  };

  if (parsedBody.data.auto_ai_outreach_stage_id !== undefined) {
    updatePayload.auto_ai_outreach_stage_id = parsedBody.data.auto_ai_outreach_stage_id;
  }
  if (parsedBody.data.auto_ai_outreach_prompt !== undefined) {
    updatePayload.auto_ai_outreach_prompt =
      parsedBody.data.auto_ai_outreach_prompt?.trim() || null;
  }

  const { data: updated, error } = await admin
    .from("offers")
    .update(updatePayload)
    .eq("id", existing.id)
    .eq("tenant_id", existing.tenant_id)
    .select("id, auto_ai_outreach_enabled, auto_ai_outreach_stage_id, auto_ai_outreach_prompt")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message || "Falha ao persistir configuração no banco." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { ok: true, offer: updated },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
