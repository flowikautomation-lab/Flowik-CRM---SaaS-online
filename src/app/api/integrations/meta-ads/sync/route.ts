import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptChannelSecrets } from "@/lib/integrations/channels";
import { syncMetaAdsCatalogForOrg } from "@/lib/integrations/meta-ads-sync";
import { autoProvisionMetaPixelAndOffer } from "@/lib/integrations/meta-ads-pixel";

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

  // Refresh Meta Pixels and auto-bind to offers missing meta_pixel_id
  let pixelInfo: {
    id: string | null;
    name: string | null;
    autoConfigured: boolean;
    pixels: Array<{ id: string; name: string; isUnavailable?: boolean }>;
  } | null = null;

  try {
    const { data: metaRow } = await admin
      .from("channel_integrations")
      .select("id, public_config, secrets_encrypted")
      .eq("organization_id", auth.ctx.organizationId)
      .eq("channel", "meta_ads")
      .maybeSingle();

    if (metaRow?.secrets_encrypted) {
      const secrets = decryptChannelSecrets(
        auth.ctx.organizationId,
        "meta_ads",
        metaRow.secrets_encrypted
      );
      const accessToken = (secrets.accessToken || "").trim();
      const pubCfg = (metaRow.public_config as Record<string, unknown>) || {};
      const adAccountId = String(result.adAccountId || pubCfg.adAccountId || "").trim();

      if (accessToken && adAccountId) {
        const provisioned = await autoProvisionMetaPixelAndOffer({
          admin,
          tenantId: tenantRow.id,
          adAccountId,
          accessToken,
        });
        const nowIso = new Date().toISOString();
        const mappedPixels = provisioned.pixels.map((p) => ({
          id: p.id,
          name: p.name,
          isUnavailable: p.isUnavailable,
        }));
        await admin
          .from("channel_integrations")
          .update({
            public_config: {
              ...pubCfg,
              metaPixelId: provisioned.primaryPixel?.id ?? (pubCfg.metaPixelId ?? null),
              metaPixelName: provisioned.primaryPixel?.name ?? (pubCfg.metaPixelName ?? null),
              metaPixels: mappedPixels.length > 0 ? mappedPixels : (pubCfg.metaPixels ?? []),
              capiConfigured: Boolean(provisioned.primaryPixel || pubCfg.metaPixelId),
              pixelAutoConfiguredAt: nowIso,
            },
            updated_at: nowIso,
          })
          .eq("id", metaRow.id)
          .eq("organization_id", auth.ctx.organizationId);

        pixelInfo = {
          id: provisioned.primaryPixel?.id ?? (typeof pubCfg.metaPixelId === "string" ? pubCfg.metaPixelId : null),
          name: provisioned.primaryPixel?.name ?? (typeof pubCfg.metaPixelName === "string" ? pubCfg.metaPixelName : null),
          autoConfigured: Boolean(provisioned.primaryPixel || pubCfg.metaPixelId),
          pixels: mappedPixels,
        };
      }
    }
  } catch {
    // Non-blocking pixel refresh
  }

  return NextResponse.json({ ...result, pixel: pixelInfo }, { status: 200 });
}
