import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const RESERVED_SLUGS = new Set([
  "api",
  "crm",
  "login",
  "signup",
  "admin",
  "app",
  "auth",
  "pricing",
  "precos",
  "integracoes",
  "ofertas",
  "settings",
  "billing",
  "checkout",
]);

const fieldSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(64).regex(/^[a-z0-9_]+$/),
  label: z.string().trim().min(1).max(120),
  type: z.enum(["text", "tel", "email", "textarea", "select"]),
  placeholder: z.string().max(160).optional().default(""),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
});

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/, "Use apenas letras minúsculas, números e hífens (mín. 3 caracteres).")
  .refine((v) => !RESERVED_SLUGS.has(v), "Esse endereço é reservado. Escolha outro nome.");

const createFormSchema = z.object({
  id: z.string().uuid().optional(),
  slug: slugSchema,
  title: z.string().trim().min(2, "Informe um título.").max(140),
  subtitle: z.string().trim().max(400).optional().nullable(),
  button_label: z.string().trim().min(1).max(60).optional().default("Enviar"),
  success_message: z.string().trim().min(2).max(400).optional().default("Recebemos seus dados! Em breve nossa equipe entra em contato."),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#2563EB"),
  background_style: z.enum(["light", "dark", "gradient"]).optional().default("light"),
  card_style: z.enum(["elevated", "bordered", "minimal"]).optional().default("elevated"),
  fields: z.array(fieldSchema).min(1, "Adicione ao menos 1 campo.").max(20),
  auto_ai_contact: z.boolean().optional().default(true),
  ai_outreach_prompt: z.string().trim().max(1000).optional().nullable(),
  offer_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

async function resolveTenantId(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  orgId: string
): Promise<string | null> {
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
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: forms, error } = await admin
    .from("lead_forms")
    .select("*")
    .eq("organization_id", auth.ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ forms: forms || [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) {
    return NextResponse.json({ error: "Tenant não encontrado." }, { status: 404 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createFormSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;

  // Verify linked offer belongs strictly to this tenant
  let safeOfferId: string | null = null;
  if (d.offer_id) {
    const { data: offerRow } = await admin
      .from("offers")
      .select("id")
      .eq("id", d.offer_id)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!offerRow?.id) {
      return NextResponse.json({ error: "Oferta vinculada não pertence a este workspace." }, { status: 403 });
    }
    safeOfferId = String(offerRow.id);
  }

  const payload = {
    tenant_id: tenantId,
    organization_id: auth.ctx.organizationId,
    slug: d.slug,
    title: d.title,
    subtitle: d.subtitle || null,
    button_label: d.button_label,
    success_message: d.success_message,
    accent_color: d.accent_color,
    background_style: d.background_style,
    card_style: d.card_style,
    fields: d.fields,
    auto_ai_contact: d.auto_ai_contact,
    ai_outreach_prompt: d.ai_outreach_prompt || null,
    offer_id: safeOfferId,
    is_active: d.is_active,
    updated_at: new Date().toISOString(),
  };

  const query = d.id
    ? admin
        .from("lead_forms")
        .update(payload)
        .eq("id", d.id)
        .eq("organization_id", auth.ctx.organizationId)
        .select("*")
        .single()
    : admin.from("lead_forms").insert(payload).select("*").single();

  const { data: saved, error } = await query;
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "Já existe um formulário usando essa rota /f/" + d.slug + ". Escolha outro nome." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, form: saved }, { status: d.id ? 200 : 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const id = req.nextUrl.searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { error } = await admin
    .from("lead_forms")
    .delete()
    .eq("id", id)
    .eq("organization_id", auth.ctx.organizationId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
