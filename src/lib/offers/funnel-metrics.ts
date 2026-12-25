export interface OfferStageMetricInput {
  id: string;
  nome: string;
  cor: string;
  icone: string;
  event_name: string;
  url_match?: string | null;
  ordem: number;
  is_conversao: boolean;
}

export interface OfferSessionMetricInput {
  id: string;
  current_stage_id: string | null;
  reached_stage_ids: string[] | null;
  converted_at: string | null;
  utm_source?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  ad_id?: string | null;
  adset_id?: string | null;
  campaign_id?: string | null;
  first_seen_at?: string | null;
  last_seen_at?: string | null;
}

export interface StageFunnelMetric {
  stage: OfferStageMetricInput;
  reachedCount: number;
  currentCount: number;
  advanceRate: number;
  dropoffCount: number;
  dropoffRate: number;
  overallRate: number;
}

export interface AdAttributionRow {
  key: string;
  campaign: string;
  adset: string;
  ad: string;
  utmSource: string;
  sessions: number;
  conversions: number;
  conversionRate: number;
}

export interface OfferFunnelMetricsResult {
  stages: StageFunnelMetric[];
  totalSessions: number;
  totalConversions: number;
  overallConversionRate: number;
  attributionBreakdown: AdAttributionRow[];
}

export function normalizeEventName(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeOfferFunnelMetrics(
  stagesInput: OfferStageMetricInput[],
  sessionsInput: OfferSessionMetricInput[]
): OfferFunnelMetricsResult {
  const orderedStages = [...stagesInput].sort((a, b) => a.ordem - b.ordem);
  const conversionStageIds = new Set(
    orderedStages.filter((s) => s.is_conversao).map((s) => s.id)
  );

  const totalSessions = sessionsInput.length;
  let totalConversions = 0;

  const reachedMap = new Map<string, number>();
  const currentMap = new Map<string, number>();
  for (const s of orderedStages) {
    reachedMap.set(s.id, 0);
    currentMap.set(s.id, 0);
  }

  const adMap = new Map<string, AdAttributionRow>();

  for (const session of sessionsInput) {
    const reachedSet = new Set<string>(session.reached_stage_ids || []);
    if (session.current_stage_id) {
      reachedSet.add(session.current_stage_id);
      currentMap.set(
        session.current_stage_id,
        (currentMap.get(session.current_stage_id) || 0) + 1
      );
    }

    for (const stageId of reachedSet) {
      if (reachedMap.has(stageId)) {
        reachedMap.set(stageId, (reachedMap.get(stageId) || 0) + 1);
      }
    }

    const isConverted =
      Boolean(session.converted_at) ||
      Array.from(reachedSet).some((id) => conversionStageIds.has(id));
    if (isConverted) {
      totalConversions += 1;
    }

    const campaign = (session.campaign_id || session.utm_campaign || "Sem campanha").trim();
    const adset = (session.adset_id || session.utm_term || "Sem conjunto").trim();
    const ad = (session.ad_id || session.utm_content || "Sem anúncio").trim();
    const utmSource = (session.utm_source || "direto").trim();
    const key = `${campaign}||${adset}||${ad}`;

    const existing = adMap.get(key);
    if (existing) {
      existing.sessions += 1;
      if (isConverted) existing.conversions += 1;
    } else {
      adMap.set(key, {
        key,
        campaign,
        adset,
        ad,
        utmSource,
        sessions: 1,
        conversions: isConverted ? 1 : 0,
        conversionRate: 0,
      });
    }
  }

  const firstStageCount =
    orderedStages.length > 0 ? reachedMap.get(orderedStages[0].id) || 0 : 0;
  const baselineForOverall = firstStageCount > 0 ? firstStageCount : totalSessions;

  const stages: StageFunnelMetric[] = orderedStages.map((stage, idx) => {
    const reachedCount = reachedMap.get(stage.id) || 0;
    const currentCount = currentMap.get(stage.id) || 0;

    if (idx === 0) {
      return {
        stage,
        reachedCount,
        currentCount,
        advanceRate: reachedCount > 0 ? 100 : 0,
        dropoffCount: 0,
        dropoffRate: 0,
        overallRate: baselineForOverall > 0 ? round1((reachedCount / baselineForOverall) * 100) : 0,
      };
    }

    const prevReached = reachedMap.get(orderedStages[idx - 1].id) || 0;
    const advanceRate = prevReached > 0 ? round1((reachedCount / prevReached) * 100) : 0;
    const dropoffCount = Math.max(0, prevReached - reachedCount);
    const dropoffRate = prevReached > 0 ? round1((dropoffCount / prevReached) * 100) : 0;
    const overallRate =
      baselineForOverall > 0 ? round1((reachedCount / baselineForOverall) * 100) : 0;

    return {
      stage,
      reachedCount,
      currentCount,
      advanceRate,
      dropoffCount,
      dropoffRate,
      overallRate,
    };
  });

  const attributionBreakdown = Array.from(adMap.values())
    .map((row) => ({
      ...row,
      conversionRate: row.sessions > 0 ? round1((row.conversions / row.sessions) * 100) : 0,
    }))
    .sort((a, b) => b.sessions - a.sessions || b.conversions - a.conversions);

  const overallConversionRate =
    totalSessions > 0 ? round1((totalConversions / totalSessions) * 100) : 0;

  return {
    stages,
    totalSessions,
    totalConversions,
    overallConversionRate,
    attributionBreakdown,
  };
}
