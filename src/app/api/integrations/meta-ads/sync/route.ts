import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncMetaAdsCatalogForOrg } from "@/lib/integrations/meta-ads-sync";

const syncBodySchema = z.object({
  period: z.enum(["7d", "30d", "90d", "all"]).optional().default("30d"),
});

/**
 * POST /api/integrations/meta-ads/sync
 * Pulls real active/paused campaigns, adsets, targeting, creatives, UTMs, and landing page
 * meta tags from Meta Marketing API v21.0 and persists them into public.meta_ads_catalog.
 */
export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let canSync =
    auth.ctx.role === "owner" ||
    auth.ctx.role === "admin" ||
    auth.ctx.role === "manager";
  if (!canSync) {
    const { data: profile } = await admin
      .from("profiles")
      .select("is_super_admin")
      .eq("id", auth.ctx.userId)
      .maybeSingle();
    canSync = Boolean(profile?.is_super_admin);
  }
  if (!canSync) {
    return NextResponse.json(
      { error: "Somente Owner, Admin ou Manager podem sincronizar anúncios." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimit("api", `meta-ads:sync:${auth.ctx.organizationId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = syncBodySchema.safeParse(body);
  const period = parsed.success ? parsed.data.period : "30d";

  const { data: tenantRow } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", auth.ctx.organizationId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!tenantRow?.id) {
    return NextResponse.json({ error: "Tenant não encontrado." }, { status: 404 });
  }

  const result = await syncMetaAdsCatalogForOrg(
    admin,
    auth.ctx.organizationId,
    tenantRow.id,
    period
  );

  if (!result.ok) {
    return NextResponse.json(result, { status: result.tokenExpired ? 401 : 400 });
  }

  return NextResponse.json(result, { status: 200 });
}
