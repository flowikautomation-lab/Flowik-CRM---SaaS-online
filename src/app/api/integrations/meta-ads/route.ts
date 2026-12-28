import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptChannelSecrets } from "@/lib/integrations/channels";

interface StoredAdAccount {
  id: string;
  accountId: string;
  name: string;
  currency: string;
  accountStatus: number;
}

interface RawInsightRow {
  spend?: string;
  impressions?: string;
  clicks?: string;
  ctr?: string;
  cpc?: string;
  cpm?: string;
  reach?: string;
}

function toNum(raw: unknown): number {
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function mapPeriodToPreset(period: string | null): string {
  switch (period) {
    case "7d":
      return "last_7d";
    case "90d":
      return "last_90d";
    case "all":
      return "maximum";
    case "30d":
    default:
      return "last_30d";
  }
}

function emptyPayload() {
  return {
    connected: false,
    tokenExpired: false,
    adAccounts: [] as StoredAdAccount[],
    selectedAccount: null as StoredAdAccount | null,
    summary: null,
    campaigns: [],
    ads: [],
    campaignNamesById: {} as Record<string, string>,
    adsetNamesById: {} as Record<string, string>,
    adNamesById: {} as Record<string, string>,
    spendByCampaignId: {} as Record<string, number>,
    spendByAdId: {} as Record<string, number>,
    clicksByAdId: {} as Record<string, number>,
    catalogAds: [] as Array<Record<string, unknown>>,
    pixel: {
      id: null as string | null,
      name: null as string | null,
      autoConfigured: false,
      pixels: [] as Array<{ id: string; name: string }>,
    },
  };
}

/**
 * GET /api/integrations/meta-ads?period=7d|30d|90d|all
 * Fetches real-time spend, clicks, impressions, CTR, CPC, and campaign/ad names
 * from Meta Marketing API v21.0 scoped strictly to the authenticated tenant.
 */
export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", {
    skipCsrf: true,
  });
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `meta-ads:read:${auth.ctx.userId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: row } = await admin
    .from("channel_integrations")
    .select("id, status, public_config, secrets_encrypted")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "meta_ads")
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) {
    return NextResponse.json(emptyPayload());
  }

  let secrets: Record<string, string> = {};
  try {
    secrets = decryptChannelSecrets(
      auth.ctx.organizationId,
      "meta_ads",
      row.secrets_encrypted
    );
  } catch {
    return NextResponse.json({
      ...emptyPayload(),
      connected: true,
      tokenExpired: true,
      error: "Não foi possível ler as credenciais do Meta Ads. Reconecte sua conta.",
    });
  }

  const accessToken = (secrets.accessToken || "").trim();
  const publicConfig = (row.public_config as Record<string, unknown>) || {};
  const rawAccountId = String(publicConfig.adAccountId || "").trim();
  if (!accessToken || !rawAccountId) {
    return NextResponse.json(emptyPayload());
  }

  const adAccountId = rawAccountId.startsWith("act_")
    ? rawAccountId
    : `act_${rawAccountId}`;
  const storedAccounts: StoredAdAccount[] = Array.isArray(publicConfig.adAccounts)
    ? (publicConfig.adAccounts as StoredAdAccount[])
    : [
        {
          id: adAccountId,
          accountId: adAccountId.replace(/^act_/, ""),
          name: String(publicConfig.adAccountName || adAccountId),
          currency: String(publicConfig.currency || "BRL"),
          accountStatus: 1,
        },
      ];

  const selectedAccount =
    storedAccounts.find((a) => a.id === adAccountId) || {
      id: adAccountId,
      accountId: adAccountId.replace(/^act_/, ""),
      name: String(publicConfig.adAccountName || adAccountId),
      currency: String(publicConfig.currency || "BRL"),
      accountStatus: 1,
    };

  const preset = mapPeriodToPreset(req.nextUrl.searchParams.get("period"));
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json",
  };

  const [summaryRes, campaignsRes, adsRes] = await Promise.all([
    fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(adAccountId)}/insights?fields=spend,impressions,clicks,ctr,cpc,cpm,reach&date_preset=${encodeURIComponent(preset)}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(12000) }
    ).catch(() => null),
    fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(adAccountId)}/campaigns?fields=id,name,status,effective_status,objective,insights.date_preset(${encodeURIComponent(preset)}){spend,impressions,clicks,ctr,cpc}&limit=50`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(12000) }
    ).catch(() => null),
    fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(adAccountId)}/ads?fields=id,name,status,effective_status,url_tags,adset{id,name,status},campaign{id,name,status,objective},creative{id,title,body,thumbnail_url,image_url,call_to_action_type,link_url,object_story_spec},insights.date_preset(${encodeURIComponent(preset)}){spend,impressions,clicks,ctr,cpc}&limit=100`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(12000) }
    ).catch(() => null),
  ]);

  const anyUnauthorized = [summaryRes, campaignsRes, adsRes].some(
    (r) => r && (r.status === 401 || r.status === 403)
  );
  if (anyUnauthorized) {
    return NextResponse.json({
      ...emptyPayload(),
      connected: true,
      tokenExpired: true,
      adAccounts: storedAccounts,
      selectedAccount,
      error: "Token Meta Ads expirado ou sem permissão ads_read. Clique em Reconectar Meta Ads.",
    });
  }

  let summary = {
    spend: 0,
    impressions: 0,
    clicks: 0,
    ctr: 0,
    cpc: 0,
    cpm: 0,
    reach: 0,
  };

  if (summaryRes?.ok) {
    const json = (await summaryRes.json().catch(() => ({}))) as {
      data?: RawInsightRow[];
      error?: { code?: number };
    };
    if (json.error?.code === 190) {
      return NextResponse.json({
        ...emptyPayload(),
        connected: true,
        tokenExpired: true,
        adAccounts: storedAccounts,
        selectedAccount,
        error: "Token Meta Ads expirado. Clique em Reconectar Meta Ads.",
      });
    }
    const first = json.data?.[0];
    if (first) {
      summary = {
        spend: toNum(first.spend),
        impressions: toNum(first.impressions),
        clicks: toNum(first.clicks),
        ctr: toNum(first.ctr),
        cpc: toNum(first.cpc),
        cpm: toNum(first.cpm),
        reach: toNum(first.reach),
      };
    }
  }

  const campaignNamesById: Record<string, string> = {};
  const adsetNamesById: Record<string, string> = {};
  const adNamesById: Record<string, string> = {};
  const spendByCampaignId: Record<string, number> = {};
  const spendByAdId: Record<string, number> = {};
  const clicksByAdId: Record<string, number> = {};

  const campaigns: Array<Record<string, unknown>> = [];
  if (campaignsRes?.ok) {
    const json = (await campaignsRes.json().catch(() => ({}))) as {
      data?: Array<Record<string, unknown>>;
    };
    for (const c of json.data || []) {
      const id = String(c.id || "");
      const name = String(c.name || id);
      if (!id) continue;
      campaignNamesById[id] = name;
      const ins = ((c.insights as { data?: RawInsightRow[] } | undefined)?.data?.[0] ||
        {}) as RawInsightRow;
      const spend = toNum(ins.spend);
      spendByCampaignId[id] = spend;
      campaigns.push({
        id,
        name,
        status: String(c.effective_status || c.status || "UNKNOWN"),
        objective: String(c.objective || ""),
        spend,
        impressions: toNum(ins.impressions),
        clicks: toNum(ins.clicks),
        ctr: toNum(ins.ctr),
        cpc: toNum(ins.cpc),
      });
    }
  }

  const ads: Array<Record<string, unknown>> = [];
  if (adsRes?.ok) {
    const json = (await adsRes.json().catch(() => ({}))) as {
      data?: Array<Record<string, unknown>>;
    };
    for (const a of json.data || []) {
      const id = String(a.id || "");
      const name = String(a.name || id);
      if (!id) continue;
      adNamesById[id] = name;

      const camp = a.campaign as { id?: string; name?: string } | undefined;
      if (camp?.id && camp?.name) {
        campaignNamesById[String(camp.id)] = String(camp.name);
      }
      const adset = a.adset as { id?: string; name?: string } | undefined;
      if (adset?.id && adset?.name) {
        adsetNamesById[String(adset.id)] = String(adset.name);
      }

      const ins = ((a.insights as { data?: RawInsightRow[] } | undefined)?.data?.[0] ||
        {}) as RawInsightRow;
      const spend = toNum(ins.spend);
      const clicks = toNum(ins.clicks);
      spendByAdId[id] = spend;
      clicksByAdId[id] = clicks;

      const creative = (a.creative || {}) as {
        id?: string;
        title?: string;
        body?: string;
        thumbnail_url?: string;
        image_url?: string;
        call_to_action_type?: string;
        link_url?: string;
        object_story_spec?: {
          link_data?: {
            message?: string;
            name?: string;
            description?: string;
            link?: string;
            picture?: string;
          };
          video_data?: {
            message?: string;
            title?: string;
            image_url?: string;
            call_to_action?: { value?: { link?: string } };
          };
        };
      };
      const linkData = creative.object_story_spec?.link_data;
      const videoData = creative.object_story_spec?.video_data;
      const creativeTitle =
        creative.title || linkData?.name || videoData?.title || null;
      const creativeBody =
        creative.body || linkData?.message || videoData?.message || null;
      const creativeThumb =
        creative.image_url ||
        creative.thumbnail_url ||
        linkData?.picture ||
        videoData?.image_url ||
        null;
      const destinationUrl =
        creative.link_url ||
        linkData?.link ||
        videoData?.call_to_action?.value?.link ||
        null;
      const urlTags = typeof a.url_tags === "string" ? a.url_tags : null;

      ads.push({
        id,
        name,
        campaignId: camp?.id ? String(camp.id) : null,
        campaignName: camp?.name ? String(camp.name) : null,
        campaignStatus: String((camp as { status?: string } | undefined)?.status || ""),
        campaignObjective: String((camp as { objective?: string } | undefined)?.objective || ""),
        adsetId: adset?.id ? String(adset.id) : null,
        adsetName: adset?.name ? String(adset.name) : null,
        adsetStatus: String((adset as { status?: string } | undefined)?.status || ""),
        status: String(a.effective_status || a.status || "UNKNOWN"),
        rawStatus: String(a.status || a.effective_status || "PAUSED"),
        creativeId: creative.id ? String(creative.id) : null,
        creativeTitle,
        creativeBody,
        creativeDescription: linkData?.description || null,
        creativeCta: creative.call_to_action_type || null,
        creativeThumbnailUrl: creativeThumb,
        destinationUrl,
        urlTags,
        spend,
        impressions: toNum(ins.impressions),
        clicks,
        ctr: toNum(ins.ctr),
        cpc: toNum(ins.cpc),
      });
    }
  }

  const { data: tenantRow } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", auth.ctx.organizationId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  let catalogAds: Array<Record<string, unknown>> = [];
  if (tenantRow?.id) {
    // Auto-sync live ads into meta_ads_catalog while preserving CRM offer links & edits
    if (ads.length > 0) {
      const nowIso = new Date().toISOString();
      const { data: existingRows } = await admin
        .from("meta_ads_catalog")
        .select("ad_id, offer_id, tracking_url, last_edited_in_crm_at")
        .eq("tenant_id", tenantRow.id);
      const existingMap = new Map(
        (existingRows || []).map((e) => [String(e.ad_id), e])
      );

      for (const a of ads.slice(0, 60)) {
        const adIdStr = String(a.id);
        const existing = existingMap.get(adIdStr);
        await admin
          .from("meta_ads_catalog")
          .upsert(
            {
              tenant_id: tenantRow.id,
              organization_id: auth.ctx.organizationId,
              ad_account_id: adAccountId,
              campaign_id: (a.campaignId as string | null) || null,
              campaign_name: (a.campaignName as string | null) || null,
              campaign_objective: (a.campaignObjective as string | null) || null,
              campaign_status: (a.campaignStatus as string | null) || null,
              adset_id: (a.adsetId as string | null) || null,
              adset_name: (a.adsetName as string | null) || null,
              adset_status: (a.adsetStatus as string | null) || null,
              ad_id: adIdStr,
              ad_name: String(a.name || adIdStr),
              ad_status: String(a.status || "PAUSED"),
              creative_id: (a.creativeId as string | null) || null,
              creative_title: (a.creativeTitle as string | null) || null,
              creative_body: (a.creativeBody as string | null) || null,
              creative_description: (a.creativeDescription as string | null) || null,
              creative_cta: (a.creativeCta as string | null) || null,
              creative_thumbnail_url: (a.creativeThumbnailUrl as string | null) || null,
              destination_url: (a.destinationUrl as string | null) || null,
              url_tags: (a.urlTags as string | null) || null,
              insights: {
                spend: a.spend,
                impressions: a.impressions,
                clicks: a.clicks,
                ctr: a.ctr,
                cpc: a.cpc,
              },
              offer_id: existing?.offer_id || null,
              tracking_url: existing?.tracking_url || null,
              last_synced_at: nowIso,
              updated_at: nowIso,
            },
            { onConflict: "tenant_id,ad_id" }
          );
      }
    }

    const { data: catRows } = await admin
      .from("meta_ads_catalog")
      .select("*")
      .eq("tenant_id", tenantRow.id)
      .order("ad_status", { ascending: true })
      .order("last_synced_at", { ascending: false })
      .limit(100);
    catalogAds = (catRows || []) as Array<Record<string, unknown>>;
    for (const c of catalogAds) {
      if (typeof c.campaign_id === "string" && typeof c.campaign_name === "string") {
        campaignNamesById[c.campaign_id] = c.campaign_name;
      }
      if (typeof c.adset_id === "string" && typeof c.adset_name === "string") {
        adsetNamesById[c.adset_id] = c.adset_name;
      }
      if (typeof c.ad_id === "string" && typeof c.ad_name === "string") {
        adNamesById[c.ad_id] = c.ad_name;
      }
    }
  }

  const rawPixels = Array.isArray(publicConfig.metaPixels)
    ? (publicConfig.metaPixels as Array<{ id?: string; name?: string }>)
        .filter((p) => typeof p?.id === "string" && p.id.trim().length > 0)
        .map((p) => ({
          id: String(p.id),
          name: typeof p.name === "string" && p.name.trim() ? p.name.trim() : `Pixel ${p.id}`,
        }))
    : [];

  return NextResponse.json({
    connected: true,
    tokenExpired: false,
    adAccounts: storedAccounts,
    selectedAccount,
    summary,
    campaigns,
    ads,
    campaignNamesById,
    adsetNamesById,
    adNamesById,
    spendByCampaignId,
    spendByAdId,
    clicksByAdId,
    catalogAds,
    pixel: {
      id: typeof publicConfig.metaPixelId === "string" ? publicConfig.metaPixelId : null,
      name: typeof publicConfig.metaPixelName === "string" ? publicConfig.metaPixelName : null,
      autoConfigured: Boolean(publicConfig.metaPixelId || publicConfig.capiConfigured),
      pixels: rawPixels,
    },
  });
}

const switchAccountSchema = z.object({
  action: z.literal("switch_account").optional(),
  adAccountId: z.string().trim().min(3).max(64),
});

const updateAdSchema = z.object({
  action: z.literal("update_ad"),
  adId: z.string().trim().min(3).max(64),
  adName: z.string().trim().min(1).max(200).optional(),
  status: z.enum(["ACTIVE", "PAUSED"]).optional(),
  creativeTitle: z.string().trim().max(255).optional().nullable(),
  creativeBody: z.string().trim().max(4000).optional().nullable(),
  destinationUrl: z.string().trim().max(1000).optional().nullable(),
  urlTags: z.string().trim().max(1000).optional().nullable(),
  offerId: z.string().uuid().optional().nullable(),
});

function buildOfferTrackingUrl(params: {
  destinationUrl?: string | null;
  offerDomain?: string | null;
  adId: string;
  adName?: string | null;
  campaignId?: string | null;
  campaignName?: string | null;
  adsetId?: string | null;
}): { trackingUrl: string; urlTags: string } {
  const safeBase = (() => {
    const raw = (params.destinationUrl || "").trim();
    if (raw && /^https?:\/\//i.test(raw)) return raw;
    if (params.offerDomain) {
      const dom = params.offerDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      return `https://${dom}`;
    }
    return "https://flowik.online";
  })();

  const tags = new URLSearchParams({
    utm_source: "meta",
    utm_medium: "paid_social",
    utm_campaign: params.campaignName || params.campaignId || "campanha_meta",
    utm_content: params.adName || params.adId,
    ad_id: params.adId,
  });
  if (params.campaignId) tags.set("campaign_id", params.campaignId);
  if (params.adsetId) tags.set("adset_id", params.adsetId);

  let trackingUrl = `${safeBase}${safeBase.includes("?") ? "&" : "?"}${tags.toString()}`;
  try {
    const u = new URL(safeBase);
    tags.forEach((v, k) => u.searchParams.set(k, v));
    trackingUrl = u.toString();
  } catch {
    // Keep fallback string
  }

  return { trackingUrl, urlTags: tags.toString() };
}

/**
 * PATCH /api/integrations/meta-ads
 * - Default / action="switch_account": Switches the active Meta Ad Account (IDOR-safe).
 * - action="update_ad": Edits an ad in the CRM (name, status ACTIVE/PAUSED, headline,
 *   copy, destination URL, UTMs) and links it to a real-time Offer Funnel.
 */
export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  // Branch A: Edit ad & link to real-time Offer funnel
  const adParsed = updateAdSchema.safeParse(body);
  if (adParsed.success) {
    const d = adParsed.data;
    const { data: tenantRow } = await admin
      .from("tenants")
      .select("id")
      .eq("organization_id", auth.ctx.organizationId)
      .order("criado_em", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!tenantRow?.id) {
      return NextResponse.json({ error: "Workspace não encontrado." }, { status: 404 });
    }

    const { data: existingAd } = await admin
      .from("meta_ads_catalog")
      .select("*")
      .eq("tenant_id", tenantRow.id)
      .eq("ad_id", d.adId)
      .maybeSingle();

    if (!existingAd) {
      return NextResponse.json({ error: "Anúncio não encontrado neste workspace." }, { status: 404 });
    }

    let linkedOfferDomain: string | null = null;
    if (d.offerId) {
      const { data: offerRow } = await admin
        .from("offers")
        .select("id, dominio")
        .eq("id", d.offerId)
        .eq("tenant_id", tenantRow.id)
        .maybeSingle();
      if (!offerRow) {
        return NextResponse.json({ error: "Funil/Oferta não pertence a este workspace." }, { status: 403 });
      }
      linkedOfferDomain = offerRow.dominio || null;
    }

    const nextDestUrl =
      d.destinationUrl !== undefined ? d.destinationUrl : existingAd.destination_url;
    const nextAdName = d.adName ?? existingAd.ad_name;
    const built = buildOfferTrackingUrl({
      destinationUrl: nextDestUrl,
      offerDomain: linkedOfferDomain,
      adId: d.adId,
      adName: nextAdName,
      campaignId: existingAd.campaign_id,
      campaignName: existingAd.campaign_name,
      adsetId: existingAd.adset_id,
    });
    const finalUrlTags = d.urlTags?.trim() || built.urlTags;
    const finalTrackingUrl = built.trackingUrl;

    // Attempt live sync to Meta Marketing API if connected
    let metaSynced = false;
    let metaNote = "Alterações salvas no CRM.";
    const { data: row } = await admin
      .from("channel_integrations")
      .select("secrets_encrypted, status")
      .eq("organization_id", auth.ctx.organizationId)
      .eq("channel", "meta_ads")
      .maybeSingle();

    if (row?.status === "connected" && row.secrets_encrypted) {
      try {
        const secrets = decryptChannelSecrets(
          auth.ctx.organizationId,
          "meta_ads",
          row.secrets_encrypted
        );
        const token = (secrets.accessToken || "").trim();
        if (token) {
          const form = new URLSearchParams();
          if (d.adName) form.set("name", d.adName);
          if (d.status) form.set("status", d.status);
          if (finalUrlTags) form.set("url_tags", finalUrlTags);
          const metaRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(d.adId)}`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/x-www-form-urlencoded",
              },
              body: form.toString(),
              signal: AbortSignal.timeout(10000),
            }
          );
          if (metaRes.ok) {
            metaSynced = true;
            metaNote =
              d.creativeTitle !== undefined || d.creativeBody !== undefined
                ? "Status, nome e UTMs atualizados na Meta Ads! Copy/título salvos no CRM (para alterar o criativo já publicado, a Meta exige permissão ads_management)."
                : "Anúncio atualizado em tempo real na Meta Ads e no CRM!";
          } else {
            const errJson = (await metaRes.json().catch(() => ({}))) as {
              error?: { message?: string };
            };
            metaNote = `Salvo no CRM. A Meta retornou: ${errJson.error?.message || `HTTP ${metaRes.status}`}`;
          }
        }
      } catch {
        metaNote = "Salvo no CRM. Não foi possível comunicar com a Meta Ads neste momento.";
      }
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await admin
      .from("meta_ads_catalog")
      .update({
        ad_name: nextAdName,
        ad_status: d.status ?? existingAd.ad_status,
        creative_title:
          d.creativeTitle !== undefined ? d.creativeTitle : existingAd.creative_title,
        creative_body:
          d.creativeBody !== undefined ? d.creativeBody : existingAd.creative_body,
        destination_url: nextDestUrl,
        url_tags: finalUrlTags,
        offer_id: d.offerId !== undefined ? d.offerId : existingAd.offer_id,
        tracking_url: finalTrackingUrl,
        last_edited_in_crm_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", existingAd.id)
      .eq("tenant_id", tenantRow.id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, ad: updated, metaSynced, metaNote });
  }

  // Branch B: Switch active Meta Ad Account
  const parsed = switchAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const { data: row } = await admin
    .from("channel_integrations")
    .select("id, public_config")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "meta_ads")
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "Meta Ads não conectado." }, { status: 404 });
  }

  const publicConfig = (row.public_config as Record<string, unknown>) || {};
  const accounts: StoredAdAccount[] = Array.isArray(publicConfig.adAccounts)
    ? (publicConfig.adAccounts as StoredAdAccount[])
    : [];
  const target = accounts.find((a) => a.id === parsed.data.adAccountId);
  if (!target) {
    return NextResponse.json(
      { error: "Conta de anúncios não pertence à autorização deste workspace." },
      { status: 403 }
    );
  }

  const { error: upErr } = await admin
    .from("channel_integrations")
    .update({
      public_config: {
        ...publicConfig,
        adAccountId: target.id,
        accountId: target.accountId,
        adAccountName: target.name,
        currency: target.currency,
        connectedAccountName: target.name,
      },
      updated_by: auth.ctx.userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("organization_id", auth.ctx.organizationId);

  if (upErr) {
    return NextResponse.json({ error: upErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, selectedAccount: target });
}

/**
 * DELETE /api/integrations/meta-ads
 * Disconnects Meta Ads and removes encrypted OAuth tokens for this tenant.
 */
export async function DELETE(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { error: delErr } = await admin
    .from("channel_integrations")
    .update({
      status: "disconnected",
      sync_enabled: false,
      secrets_encrypted: null,
      secrets_masked: {},
      last_error: null,
      updated_by: auth.ctx.userId,
      updated_at: new Date().toISOString(),
    })
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "meta_ads");

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
