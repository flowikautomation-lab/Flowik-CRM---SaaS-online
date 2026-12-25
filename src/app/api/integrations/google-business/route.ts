import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncGoogleBusinessProfileAndReviews } from "@/lib/integrations/google-business";

const updateProfileSchema = z.object({
  business_title: z.string().trim().max(200).optional().nullable(),
  primary_phone: z.string().trim().max(64).optional().nullable(),
  website_url: z.string().trim().max(500).optional().nullable(),
  address_text: z.string().trim().max(500).optional().nullable(),
  business_hours_text: z.string().trim().max(500).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  auto_reply_enabled: z.boolean().optional(),
  reply_tone: z.string().trim().max(200).optional(),
  reply_instructions: z.string().trim().max(1500).optional().nullable(),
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
  return data?.id ?? null;
}

export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  const [{ data: integration }, { data: profile }, { data: reviews }] = await Promise.all([
    admin
      .from("channel_integrations")
      .select("status, public_config, last_synced_at, last_error")
      .eq("organization_id", auth.ctx.organizationId)
      .eq("channel", "google_business")
      .maybeSingle(),
    admin
      .from("google_business_profiles")
      .select("*")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("google_business_reviews")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("review_created_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return NextResponse.json({
    connected: integration?.status === "connected",
    integrationStatus: integration?.status || "disconnected",
    connectedEmail:
      (integration?.public_config as Record<string, unknown> | null)?.connectedEmail || null,
    profile: profile || null,
    reviews: reviews || [],
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos.", details: parsed.error.flatten() }, { status: 400 });
  }

  const { data: saved, error } = await admin
    .from("google_business_profiles")
    .upsert(
      {
        tenant_id: tenantId,
        organization_id: auth.ctx.organizationId,
        ...parsed.data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tenant_id" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, profile: saved });
}

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  const result = await syncGoogleBusinessProfileAndReviews({
    admin,
    organizationId: auth.ctx.organizationId,
    tenantId,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json(result);
}
