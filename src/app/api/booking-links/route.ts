import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const slugRegex = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const designSchema = z.object({
  company_name: z.string().trim().max(120).optional().nullable(),
  logo_url: z.string().trim().max(600).optional().nullable(),
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  bg_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  footer_text: z.string().trim().max(200).optional().nullable(),
  button_label: z.string().trim().max(80).optional().nullable(),
});

const createSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(slugRegex, "Slug deve ter letras minúsculas, números e hífens (3 a 64 caracteres)."),
  titulo: z.string().trim().min(2).max(120),
  descricao: z.string().trim().max(500).optional().nullable(),
  duracao_minutos: z.number().int().min(10).max(240).default(30),
  buffer_minutos: z.number().int().min(0).max(120).default(10),
  dias_semana: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([1, 2, 3, 4, 5]),
  hora_inicio: z.string().regex(hhmmRegex).default("09:00"),
  hora_fim: z.string().regex(hhmmRegex).default("18:00"),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0066FF"),
  is_active: z.boolean().default(true),
  send_whatsapp_confirmation: z.boolean().default(true),
  design: designSchema.optional(),
});

const patchSchema = createSchema.partial().extend({
  id: z.string().uuid(),
});

async function resolveTenantId(admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>, orgId: string) {
  const { data } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", orgId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ? String(data.id) : null;
}

export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:notifications:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const { data, error } = await admin
    .from("booking_links")
    .select("*")
    .eq("organization_id", auth.ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ links: data || [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:offers:outreach:update");
  if (!auth.ok) return auth.response;
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }
  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant não encontrado." }, { status: 404 });
  }

  const { data, error } = await admin
    .from("booking_links")
    .insert({
      ...parsed.data,
      tenant_id: tenantId,
      organization_id: auth.ctx.organizationId,
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Este link (/a/...) já está em uso. Escolha outro." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, link: data });
}

export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:offers:outreach:update");
  if (!auth.ok) return auth.response;
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const { id, ...fields } = parsed.data;
  const { data, error } = await admin
    .from("booking_links")
    .update(fields)
    .eq("id", id)
    .eq("organization_id", auth.ctx.organizationId)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Este link (/a/...) já está em uso." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, link: data });
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:offers:outreach:update");
  if (!auth.ok) return auth.response;
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ error: "id obrigatório." }, { status: 400 });

  const { error } = await admin
    .from("booking_links")
    .delete()
    .eq("id", id)
    .eq("organization_id", auth.ctx.organizationId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
