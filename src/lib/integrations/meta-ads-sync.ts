import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptChannelSecrets } from "@/lib/integrations/channels";
import { assertSafeExternalUrl } from "@/lib/security/validation";

export interface MetaAdTargeting {
  ageMin: number | null;
  ageMax: number | null;
  genders: string[];
  locations: string[];
  interests: string[];
  behaviors: string[];
  customAudiences: string[];
  lookalikeAudiences: string[];
  placements: string[];
}

export interface MetaAdPageMetaTags {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  keywords?: string;
}

export interface MetaAdInsights {
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  reach: number;
}

export interface ParsedMetaCreative {
  creativeId: string | null;
  title: string | null;
  body: string | null;
  description: string | null;
  cta: string | null;
  thumbnailUrl: string | null;
  destinationUrl: string | null;
  urlTags: string | null;
  utmParams: Record<string, string>;
}

export interface EnrichedMetaAd {
  ad_account_id: string;
  campaign_id: string;
  campaign_name: string;
  campaign_objective: string | null;
  campaign_status: string | null;
  adset_id: string;
  adset_name: string;
  adset_status: string | null;
  ad_id: string;
  ad_name: string;
  ad_status: string;
  creative_id: string | null;
  creative_title: string | null;
  creative_body: string | null;
  creative_description: string | null;
  creative_cta: string | null;
  creative_thumbnail_url: string | null;
  destination_url: string | null;
  url_tags: string | null;
  utm_params: Record<string, string>;
  page_meta_tags: MetaAdPageMetaTags;
  targeting: MetaAdTargeting;
  insights: MetaAdInsights;
  last_synced_at: string;
}

export interface AdOptimizationInsight {
  id: string;
  area: "copy" | "criativo" | "segmentacao" | "rastreamento";
  severity: "info" | "warning" | "positive";
  title: string;
  description: string;
}

function toNum(raw: unknown): number {
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function pushUniqueStrings(target: Set<string>, items: unknown): void {
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (typeof item === "string" && item.trim()) {
      target.add(item.trim());
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const label =
        typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim()
          : typeof obj.key === "string" && obj.key.trim()
            ? obj.key.trim()
            : "";
      if (label) target.add(label);
    }
  }
}

export function parseMetaTargeting(raw: unknown): MetaAdTargeting {
  const empty: MetaAdTargeting = {
    ageMin: null,
    ageMax: null,
    genders: ["Todos"],
    locations: [],
    interests: [],
    behaviors: [],
    customAudiences: [],
    lookalikeAudiences: [],
    placements: [],
  };
  if (!raw || typeof raw !== "object") return empty;
  const t = raw as Record<string, unknown>;

  const ageMin = typeof t.age_min === "number" ? t.age_min : null;
  const ageMax = typeof t.age_max === "number" ? t.age_max : null;

  const genderSet = new Set<string>();
  if (Array.isArray(t.genders)) {
    for (const g of t.genders) {
      if (g === 1 || g === "1") genderSet.add("Masculino");
      else if (g === 2 || g === "2") genderSet.add("Feminino");
    }
  }
  const genders = genderSet.size > 0 ? Array.from(genderSet) : ["Todos"];

  const locations = new Set<string>();
  const geo = t.geo_locations;
  if (geo && typeof geo === "object") {
    const g = geo as Record<string, unknown>;
    pushUniqueStrings(locations, g.countries);
    pushUniqueStrings(locations, g.regions);
    pushUniqueStrings(locations, g.cities);
  }

  const interests = new Set<string>();
  const behaviors = new Set<string>();
  pushUniqueStrings(interests, t.interests);
  pushUniqueStrings(behaviors, t.behaviors);

  if (Array.isArray(t.flexible_spec)) {
    for (const spec of t.flexible_spec) {
      if (!spec || typeof spec !== "object") continue;
      const s = spec as Record<string, unknown>;
      pushUniqueStrings(interests, s.interests);
      pushUniqueStrings(behaviors, s.behaviors);
    }
  }

  const customAudiences = new Set<string>();
  const lookalikeAudiences = new Set<string>();
  if (Array.isArray(t.custom_audiences)) {
    for (const aud of t.custom_audiences) {
      if (!aud || typeof aud !== "object") continue;
      const a = aud as Record<string, unknown>;
      const name = typeof a.name === "string" ? a.name.trim() : "";
      const subtype = typeof a.subtype === "string" ? a.subtype.toUpperCase() : "";
      if (!name) continue;
      const lower = name.toLowerCase();
      if (
        subtype === "LOOKALIKE" ||
        lower.includes("lookalike") ||
        lower.includes("semelhante") ||
        lower.includes("lal ")
      ) {
        lookalikeAudiences.add(name);
      } else {
        customAudiences.add(name);
      }
    }
  }

  const placements = new Set<string>();
  pushUniqueStrings(placements, t.publisher_platforms);
  pushUniqueStrings(placements, t.facebook_positions);
  pushUniqueStrings(placements, t.instagram_positions);
  pushUniqueStrings(placements, t.device_platforms);

  return {
    ageMin,
    ageMax,
    genders,
    locations: Array.from(locations),
    interests: Array.from(interests),
    behaviors: Array.from(behaviors),
    customAudiences: Array.from(customAudiences),
    lookalikeAudiences: Array.from(lookalikeAudiences),
    placements: Array.from(placements),
  };
}

function collectUtmParams(
  destinationUrl: string | null,
  urlTags: string | null
): Record<string, string> {
  const out: Record<string, string> = {};
  const keys = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "campaign_id",
    "adset_id",
    "ad_id",
    "fbclid",
  ];

  const absorb = (sp: URLSearchParams) => {
    for (const [k, v] of sp.entries()) {
      const lower = k.toLowerCase();
      if (keys.includes(lower) || lower.startsWith("utm_")) {
        if (v.trim()) out[lower] = v.trim();
      }
    }
  };

  if (destinationUrl) {
    try {
      const parsed = new URL(destinationUrl);
      absorb(parsed.searchParams);
    } catch {
      // ignore invalid URL query parsing
    }
  }
  if (urlTags) {
    try {
      const cleanTags = urlTags.replace(/^\?/, "");
      absorb(new URLSearchParams(cleanTags));
    } catch {
      // ignore malformed url_tags
    }
  }

  return out;
}

export function parseMetaCreative(raw: unknown): ParsedMetaCreative {
  if (!raw || typeof raw !== "object") {
    return {
      creativeId: null,
      title: null,
      body: null,
      description: null,
      cta: null,
      thumbnailUrl: null,
      destinationUrl: null,
      urlTags: null,
      utmParams: {},
    };
  }

  const c = raw as Record<string, unknown>;
  const story = (c.object_story_spec || {}) as Record<string, unknown>;
  const linkData = (story.link_data || {}) as Record<string, unknown>;
  const videoData = (story.video_data || {}) as Record<string, unknown>;
  const feed = (c.asset_feed_spec || {}) as Record<string, unknown>;

  const firstFeedText = (key: string): string | null => {
    const arr = feed[key];
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const item = arr[0] as Record<string, unknown>;
    return typeof item?.text === "string" && item.text.trim() ? item.text.trim() : null;
  };
  const firstFeedUrl = (): string | null => {
    const arr = feed.link_urls;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const item = arr[0] as Record<string, unknown>;
    return typeof item?.website_url === "string" && item.website_url.trim()
      ? item.website_url.trim()
      : null;
  };

  const title =
    (typeof c.title === "string" && c.title.trim()) ||
    (typeof linkData.name === "string" && linkData.name.trim()) ||
    (typeof videoData.title === "string" && videoData.title.trim()) ||
    firstFeedText("titles") ||
    null;

  const body =
    (typeof c.body === "string" && c.body.trim()) ||
    (typeof linkData.message === "string" && linkData.message.trim()) ||
    (typeof videoData.message === "string" && videoData.message.trim()) ||
    firstFeedText("bodies") ||
    null;

  const description =
    (typeof linkData.description === "string" && linkData.description.trim()) ||
    firstFeedText("descriptions") ||
    null;

  const cta =
    (typeof c.call_to_action_type === "string" && c.call_to_action_type.trim()) ||
    (typeof (linkData.call_to_action as Record<string, unknown> | undefined)?.type === "string" &&
      String((linkData.call_to_action as Record<string, unknown>).type).trim()) ||
    (typeof (videoData.call_to_action as Record<string, unknown> | undefined)?.type === "string" &&
      String((videoData.call_to_action as Record<string, unknown>).type).trim()) ||
    null;

  const videoCtaValue = (
    (videoData.call_to_action as Record<string, unknown> | undefined)?.value || {}
  ) as Record<string, unknown>;

  const destinationUrl =
    (typeof linkData.link === "string" && linkData.link.trim()) ||
    (typeof videoCtaValue.link === "string" && videoCtaValue.link.trim()) ||
    firstFeedUrl() ||
    null;

  const urlTags =
    typeof c.url_tags === "string" && c.url_tags.trim() ? c.url_tags.trim() : null;

  const thumbnailUrl =
    (typeof c.image_url === "string" && c.image_url.trim()) ||
    (typeof c.thumbnail_url === "string" && c.thumbnail_url.trim()) ||
    (typeof videoData.image_url === "string" && videoData.image_url.trim()) ||
    null;

  return {
    creativeId: typeof c.id === "string" ? c.id : null,
    title,
    body,
    description,
    cta,
    thumbnailUrl,
    destinationUrl,
    urlTags,
    utmParams: collectUtmParams(destinationUrl, urlTags),
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | undefined {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re1 = new RegExp(
    `<meta[^>]*${attrName}\\s*=\\s*["']${escaped}["'][^>]*content\\s*=\\s*["']([^"']*)["'][^>]*>`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]*content\\s*=\\s*["']([^"']*)["'][^>]*${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
    "i"
  );
  const match = html.match(re1) || html.match(re2);
  if (!match?.[1]) return undefined;
  const decoded = decodeHtmlEntities(match[1]);
  return decoded ? decoded.slice(0, 320) : undefined;
}

export async function fetchLandingPageMetaTags(
  rawUrl: string
): Promise<MetaAdPageMetaTags> {
  try {
    const safeUrl = assertSafeExternalUrl(rawUrl);
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      headers: {
        "User-Agent": "FlowikBot/1.0 (+https://flowik.online)",
        Accept: "text/html",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return {};
    const ctype = res.headers.get("content-type") || "";
    if (!ctype.toLowerCase().includes("text/html")) return {};
    const html = (await res.text()).slice(0, 128_000);

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1]
      ? decodeHtmlEntities(titleMatch[1]).slice(0, 200)
      : undefined;

    return {
      title,
      description: extractMetaContent(html, "name", "description"),
      ogTitle: extractMetaContent(html, "property", "og:title"),
      ogDescription: extractMetaContent(html, "property", "og:description"),
      keywords: extractMetaContent(html, "name", "keywords"),
    };
  } catch {
    return {};
  }
}

export function buildAdOptimizationInsights(
  ad: Pick<
    EnrichedMetaAd,
    "creative_title" | "destination_url" | "utm_params" | "page_meta_tags" | "targeting" | "insights"
  >,
  funnelStats: { sessions: number; conversions: number; currency?: string }
): AdOptimizationInsight[] {
  const insights: AdOptimizationInsight[] = [];
  const hasUtms =
    Boolean(ad.utm_params.utm_campaign) ||
    Boolean(ad.utm_params.ad_id) ||
    Boolean(ad.utm_params.campaign_id);

  if (!hasUtms && ad.destination_url) {
    insights.push({
      id: "missing-utms",
      area: "rastreamento",
      severity: "warning",
      title: "Parâmetros UTM ausentes no anúncio",
      description:
        "Adicione utm_campaign, campaign_id e ad_id nos parâmetros de URL deste anúncio na Meta para atribuir cada sessão e conversão com precisão.",
    });
  }

  if (ad.insights.impressions >= 500 && ad.insights.ctr < 1.0) {
    insights.push({
      id: "low-ctr",
      area: "criativo",
      severity: "warning",
      title: `CTR abaixo de 1% (${ad.insights.ctr.toFixed(2)}%)`,
      description:
        "O criativo ou gancho inicial está gerando pouco clique. Teste uma nova headline ou primeiro frame focado na dor principal do público segmentado.",
    });
  } else if (ad.insights.impressions >= 500 && ad.insights.ctr >= 2.0) {
    insights.push({
      id: "strong-ctr",
      area: "criativo",
      severity: "positive",
      title: `Excelente CTR (${ad.insights.ctr.toFixed(2)}%)`,
      description:
        "O criativo tem boa atração sobre este público. Considere duplicar o conjunto para público semelhante (Lookalike) e escalar gradualmente.",
    });
  }

  if (ad.insights.clicks >= 30 && funnelStats.sessions === 0) {
    insights.push({
      id: "clicks-no-sessions",
      area: "rastreamento",
      severity: "warning",
      title: "Cliques na Meta sem sessões no funil",
      description: `Este anúncio recebeu ${ad.insights.clicks} cliques, mas nenhuma sessão chegou ao CRM. Confirme se o Pixel Flowik está instalado na página de destino e se ad_id={{ad.id}} está configurado.`,
    });
  }

  if (funnelStats.sessions >= 15 && funnelStats.conversions === 0) {
    insights.push({
      id: "sessions-no-conversion",
      area: "copy",
      severity: "warning",
      title: "Visitantes chegam, mas não convertem",
      description: `Com ${funnelStats.sessions} sessões reais e 0 conversões, revise o alinhamento (message match) entre a promessa do anúncio e o título da página de destino.`,
    });
  }

  if (
    ad.creative_title &&
    ad.page_meta_tags.title &&
    !ad.page_meta_tags.title.toLowerCase().includes(ad.creative_title.toLowerCase().slice(0, 12))
  ) {
    insights.push({
      id: "message-match",
      area: "copy",
      severity: "info",
      title: "Oportunidade de Message Match",
      description: `O título do anúncio ("${ad.creative_title.slice(0, 48)}") difere do título da página ("${ad.page_meta_tags.title.slice(0, 48)}"). Alinhar as duas promessas costuma reduzir o abandono inicial.`,
    });
  }

  if (
    ad.targeting.interests.length === 0 &&
    ad.targeting.customAudiences.length === 0 &&
    ad.targeting.lookalikeAudiences.length === 0
  ) {
    insights.push({
      id: "broad-targeting",
      area: "segmentacao",
      severity: "info",
      title: "Segmentação ampla (Advantage+ / aberta)",
      description:
        "Sem interesses ou públicos personalizados explícitos. Isso funciona bem quando o criativo qualifica o público — garanta uma copy bem específica para filtrar curiosos.",
    });
  }

  return insights;
}

function mapPeriodToPreset(period: string): string {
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

export async function syncMetaAdsCatalogForOrg(
  admin: SupabaseClient,
  organizationId: string,
  tenantId: string,
  period = "30d"
): Promise<{
  ok: boolean;
  tokenExpired?: boolean;
  error?: string;
  syncedCount: number;
  activeCount: number;
  adAccountId?: string;
  adAccountName?: string;
  ads: EnrichedMetaAd[];
}> {
  const { data: row } = await admin
    .from("channel_integrations")
    .select("id, status, public_config, secrets_encrypted")
    .eq("organization_id", organizationId)
    .eq("channel", "meta_ads")
    .maybeSingle();

  if (!row || row.status !== "connected" || !row.secrets_encrypted) {
    return {
      ok: false,
      error: "Meta Ads não está conectado neste workspace.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  let secrets: Record<string, string>;
  try {
    secrets = decryptChannelSecrets(organizationId, "meta_ads", row.secrets_encrypted);
  } catch {
    return {
      ok: false,
      tokenExpired: true,
      error: "Credenciais do Meta Ads inválidas. Reconecte sua conta.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  const accessToken = (secrets.accessToken || "").trim();
  const publicConfig = (row.public_config as Record<string, unknown>) || {};
  const rawAccountId = String(publicConfig.adAccountId || "").trim();
  if (!accessToken || !rawAccountId) {
    return {
      ok: false,
      error: "Conta de anúncios não configurada.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  const adAccountId = rawAccountId.startsWith("act_") ? rawAccountId : `act_${rawAccountId}`;
  const adAccountName = String(publicConfig.adAccountName || adAccountId);
  const preset = mapPeriodToPreset(period);

  const filtering = encodeURIComponent(
    JSON.stringify([
      {
        field: "effective_status",
        operator: "IN",
        value: ["ACTIVE", "PAUSED", "IN_PROCESS", "WITH_ISSUES"],
      },
    ])
  );
  const fields = encodeURIComponent(
    `id,name,status,effective_status,campaign{id,name,objective,status,effective_status},adset{id,name,status,effective_status,targeting},creative{id,name,title,body,thumbnail_url,image_url,call_to_action_type,url_tags,object_story_spec,asset_feed_spec},insights.date_preset(${preset}){spend,impressions,clicks,ctr,cpc,cpm,reach}`
  );

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(adAccountId)}/ads?filtering=${filtering}&fields=${fields}&limit=100`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    }
  ).catch(() => null);

  if (!res) {
    return {
      ok: false,
      error: "Não foi possível comunicar com a Meta Marketing API.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      tokenExpired: true,
      error: "Token do Meta Ads expirado ou sem permissão ads_read. Reconecte sua conta.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  const json = (await res.json().catch(() => ({}))) as {
    data?: Array<Record<string, unknown>>;
    error?: { code?: number; message?: string };
  };

  if (json.error?.code === 190) {
    return {
      ok: false,
      tokenExpired: true,
      error: "Token do Meta Ads expirado. Clique em Reconectar Meta Ads.",
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      error: json.error?.message || `Meta API retornou erro HTTP ${res.status}.`,
      syncedCount: 0,
      activeCount: 0,
      ads: [],
    };
  }

  const rawAds = json.data || [];
  const nowIso = new Date().toISOString();

  // Deduplicate landing URLs (up to 15 unique URLs per sync) for meta-tag enrichment
  const parsedCreatives = rawAds.map((a) => parseMetaCreative(a.creative));
  const uniqueUrls = Array.from(
    new Set(
      parsedCreatives
        .map((c) => c.destinationUrl)
        .filter((u): u is string => Boolean(u && u.startsWith("https://")))
    )
  ).slice(0, 15);

  const metaTagsMap = new Map<string, MetaAdPageMetaTags>();
  await Promise.all(
    uniqueUrls.map(async (url) => {
      const tags = await fetchLandingPageMetaTags(url);
      metaTagsMap.set(url, tags);
    })
  );

  const enrichedAds: EnrichedMetaAd[] = [];
  let activeCount = 0;

  for (let i = 0; i < rawAds.length; i += 1) {
    const raw = rawAds[i];
    const adId = String(raw.id || "").trim();
    if (!adId) continue;
    const camp = (raw.campaign || {}) as Record<string, unknown>;
    const adset = (raw.adset || {}) as Record<string, unknown>;
    const creative = parsedCreatives[i];
    const targeting = parseMetaTargeting(adset.targeting);
    const insightRow = (((raw.insights as { data?: Array<Record<string, unknown>> } | undefined)
      ?.data?.[0]) || {}) as Record<string, unknown>;

    const adStatus = String(raw.effective_status || raw.status || "UNKNOWN").toUpperCase();
    if (adStatus === "ACTIVE") activeCount += 1;

    const pageMetaTags = creative.destinationUrl
      ? metaTagsMap.get(creative.destinationUrl) || {}
      : {};

    enrichedAds.push({
      ad_account_id: adAccountId,
      campaign_id: String(camp.id || ""),
      campaign_name: String(camp.name || camp.id || "Campanha"),
      campaign_objective: typeof camp.objective === "string" ? camp.objective : null,
      campaign_status: String(camp.effective_status || camp.status || "") || null,
      adset_id: String(adset.id || ""),
      adset_name: String(adset.name || adset.id || "Conjunto"),
      adset_status: String(adset.effective_status || adset.status || "") || null,
      ad_id: adId,
      ad_name: String(raw.name || adId),
      ad_status: adStatus,
      creative_id: creative.creativeId,
      creative_title: creative.title,
      creative_body: creative.body,
      creative_description: creative.description,
      creative_cta: creative.cta,
      creative_thumbnail_url: creative.thumbnailUrl,
      destination_url: creative.destinationUrl,
      url_tags: creative.urlTags,
      utm_params: creative.utmParams,
      page_meta_tags: pageMetaTags,
      targeting,
      insights: {
        spend: toNum(insightRow.spend),
        impressions: toNum(insightRow.impressions),
        clicks: toNum(insightRow.clicks),
        ctr: toNum(insightRow.ctr),
        cpc: toNum(insightRow.cpc),
        cpm: toNum(insightRow.cpm),
        reach: toNum(insightRow.reach),
      },
      last_synced_at: nowIso,
    });
  }

  if (enrichedAds.length > 0) {
    const dbRows = enrichedAds.map((ad) => ({
      tenant_id: tenantId,
      organization_id: organizationId,
      ...ad,
      updated_at: nowIso,
    }));

    const { error: upsertErr } = await admin
      .from("meta_ads_catalog")
      .upsert(dbRows, { onConflict: "tenant_id,ad_id" });

    if (upsertErr) {
      return {
        ok: false,
        error: `Erro ao salvar anúncios sincronizados: ${upsertErr.message}`,
        syncedCount: 0,
        activeCount: 0,
        ads: [],
      };
    }
  }

  return {
    ok: true,
    syncedCount: enrichedAds.length,
    activeCount,
    adAccountId,
    adAccountName,
    ads: enrichedAds,
  };
}
