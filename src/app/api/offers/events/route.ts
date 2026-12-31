import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";
import { normalizeEventName } from "@/lib/offers/funnel-metrics";
import { matchOfferStage } from "@/lib/offers/stage-matcher";
import {
  ensureOfferLeadContact,
  triggerOfferAiOutreach,
} from "@/lib/offers/auto-outreach";
import { triggerWelcomeEmailForLead } from "@/lib/email/ai-email-agent";
import { decryptChannelSecrets } from "@/lib/integrations/channels";
import { forwardEventToMetaCapi } from "@/lib/integrations/meta-ads-pixel";

const TRACKING_KEY_REGEX = /^[a-f0-9]{24,128}$/i;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-offer-key",
  "Cache-Control": "no-store",
};

const optionalStr = (max = 500) => z.string().trim().max(max).optional().nullable();

const eventPayloadSchema = z.object({
  key: optionalStr(160),
  tracking_key: optionalStr(160),
  visitor_id: z.string().trim().min(3).max(160),
  event_name: z.string().trim().min(1).max(100),
  page_url: optionalStr(2048),
  referrer: optionalStr(2048),
  utm_source: optionalStr(255),
  utm_medium: optionalStr(255),
  utm_campaign: optionalStr(255),
  utm_content: optionalStr(255),
  utm_term: optionalStr(255),
  ad_id: optionalStr(255),
  adset_id: optionalStr(255),
  campaign_id: optionalStr(255),
  fbclid: optionalStr(512),
  lead_nome: optionalStr(200),
  name: optionalStr(200),
  lead_email: optionalStr(254),
  email: optionalStr(254),
  lead_telefone: optionalStr(64),
  phone: optionalStr(64),
  properties: z.record(z.string(), z.unknown()).optional(),
});

function cleanStr(val: string | null | undefined, max = 500): string | null {
  if (!val) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function normalizePhoneDigits(val: string | null | undefined): string | null {
  if (!val) return null;
  const digits = val.replace(/\D/g, "");
  return digits.length >= 8 ? digits : null;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    const text = await request.text();
    if (!text || text.length > 65536) {
      return NextResponse.json(
        { error: "Payload inválido ou excede o limite" },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    rawBody = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { error: "JSON inválido" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const parsed = eventPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados do evento inválidos", details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const data = parsed.data;
  const trackingKey = cleanStr(
    request.headers.get("x-offer-key") ||
      request.nextUrl.searchParams.get("key") ||
      data.key ||
      data.tracking_key,
    160
  );

  if (!trackingKey || !TRACKING_KEY_REGEX.test(trackingKey)) {
    return NextResponse.json(
      { error: "Chave de rastreamento ausente ou inválida" },
      { status: 401, headers: CORS_HEADERS }
    );
  }

  const supabase = createSupabaseAdminClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Serviço de banco indisponível" },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const clientIp =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  const rl = await checkRateLimit("webhook", `offer:${trackingKey.slice(0, 12)}:${clientIp}`);
  if (!rl.allowed) {
    const res = buildRateLimitResponse(rl, "Muitos eventos enviados em pouco tempo");
    Object.entries(CORS_HEADERS).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }

  const { data: offer, error: offerError } = await supabase
    .from("offers")
    .select(
      "id, tenant_id, nome, ativo, meta_pixel_id, auto_ai_outreach_enabled, auto_ai_outreach_stage_id, auto_ai_outreach_prompt"
    )
    .eq("tracking_key", trackingKey)
    .maybeSingle();

  if (offerError || !offer || !offer.ativo) {
    return NextResponse.json(
      { error: "Oferta não encontrada ou inativa" },
      { status: 404, headers: CORS_HEADERS }
    );
  }

  const normalizedEvent = normalizeEventName(data.event_name) || "custom_event";
  const pageUrl = cleanStr(data.page_url, 2048);
  const referrer = cleanStr(data.referrer, 2048);
  const utmSource = cleanStr(data.utm_source, 255);
  const utmMedium = cleanStr(data.utm_medium, 255);
  const utmCampaign = cleanStr(data.utm_campaign, 255);
  const utmContent = cleanStr(data.utm_content, 255);
  const utmTerm = cleanStr(data.utm_term, 255);
  const adId = cleanStr(data.ad_id, 255);
  const adsetId = cleanStr(data.adset_id, 255);
  const campaignId = cleanStr(data.campaign_id, 255);
  const fbclid = cleanStr(data.fbclid, 512);
  const leadNome = cleanStr(data.lead_nome || data.name, 200);
  const leadEmail = cleanStr((data.lead_email || data.email)?.toLowerCase(), 254);
  const leadTelefone = cleanStr(data.lead_telefone || data.phone, 64);
  const userAgent = cleanStr(request.headers.get("user-agent"), 512);

  // Load offer stages ordered by ordem
  const { data: stages } = await supabase
    .from("offer_stages")
    .select("id, nome, event_name, url_match, ordem, is_conversao")
    .eq("offer_id", offer.id)
    .eq("tenant_id", offer.tenant_id)
    .order("ordem", { ascending: true });

  const stageList = stages || [];
  const matchedStage = matchOfferStage(stageList, normalizedEvent, pageUrl);

  // Auto-link to existing contact strictly inside the same tenant (by phone — contacts has no email column)
  let matchedContactId: string | null = null;
  if (leadTelefone) {
    const digits = normalizePhoneDigits(leadTelefone);
    if (digits) {
      const suffix = digits.slice(-8);
      const { data: byPhone } = await supabase
        .from("contacts")
        .select("id, telefone")
        .eq("tenant_id", offer.tenant_id)
        .ilike("telefone", `%${suffix}%`)
        .limit(5);
      const exact = (byPhone || []).find((c) => {
        const cd = (c.telefone || "").replace(/\D/g, "");
        return cd.endsWith(digits.slice(-9)) || cd.endsWith(digits.slice(-8));
      });
      if (exact?.id) matchedContactId = exact.id;
    }
  }

  const nowIso = new Date().toISOString();

  // Find existing session for (offer_id, visitor_id)
  const { data: existingSession } = await supabase
    .from("offer_sessions")
    .select("*")
    .eq("offer_id", offer.id)
    .eq("visitor_id", data.visitor_id)
    .maybeSingle();

  // Lightweight live-presence heartbeat: refresh last_seen_at without polluting offer_events
  if (normalizedEvent === "heartbeat" && existingSession) {
    await supabase
      .from("offer_sessions")
      .update({ last_seen_at: nowIso })
      .eq("id", existingSession.id)
      .eq("tenant_id", offer.tenant_id);

    return NextResponse.json(
      { ok: true, session_id: existingSession.id, heartbeat: true },
      { status: 200, headers: CORS_HEADERS }
    );
  }

  let sessionId: string;
  let existingAutoOutreachSentAt: string | null = null;
  let resolvedLeadTelefone: string | null = leadTelefone;

  if (!existingSession) {
    const reachedIds = matchedStage ? [matchedStage.id] : [];
    const stageTimestamps = matchedStage ? { [matchedStage.id]: nowIso } : {};
    const { data: created, error: createErr } = await supabase
      .from("offer_sessions")
      .insert({
        tenant_id: offer.tenant_id,
        offer_id: offer.id,
        visitor_id: data.visitor_id,
        contact_id: matchedContactId,
        lead_nome: leadNome,
        lead_email: leadEmail,
        lead_telefone: leadTelefone,
        current_stage_id: matchedStage?.id || null,
        current_stage_ordem: matchedStage ? matchedStage.ordem : -1,
        max_stage_ordem: matchedStage ? matchedStage.ordem : -1,
        reached_stage_ids: reachedIds,
        stage_timestamps: stageTimestamps,
        utm_source: utmSource,
        utm_medium: utmMedium,
        utm_campaign: utmCampaign,
        utm_content: utmContent,
        utm_term: utmTerm,
        ad_id: adId,
        adset_id: adsetId,
        campaign_id: campaignId,
        fbclid,
        referrer,
        landing_url: pageUrl,
        user_agent: userAgent,
        first_seen_at: nowIso,
        last_seen_at: nowIso,
        converted_at: matchedStage?.is_conversao ? nowIso : null,
      })
      .select("id")
      .single();

    if (createErr || !created) {
      return NextResponse.json(
        { error: "Erro ao registrar sessão da oferta" },
        { status: 500, headers: CORS_HEADERS }
      );
    }
    sessionId = created.id;
  } else {
    const reachedSet = new Set<string>(existingSession.reached_stage_ids || []);
    const stageTimestamps: Record<string, string> = {
      ...((existingSession.stage_timestamps as Record<string, string> | null) || {}),
    };

    let nextCurrentStageId = existingSession.current_stage_id;
    let nextCurrentStageOrdem = existingSession.current_stage_ordem ?? -1;
    let nextMaxStageOrdem = existingSession.max_stage_ordem ?? -1;
    let nextConvertedAt = existingSession.converted_at;

    if (matchedStage) {
      reachedSet.add(matchedStage.id);
      if (!stageTimestamps[matchedStage.id]) {
        stageTimestamps[matchedStage.id] = nowIso;
      }
      if (matchedStage.ordem >= nextCurrentStageOrdem || nextCurrentStageId === null) {
        nextCurrentStageId = matchedStage.id;
        nextCurrentStageOrdem = matchedStage.ordem;
      }
      if (matchedStage.ordem > nextMaxStageOrdem) {
        nextMaxStageOrdem = matchedStage.ordem;
      }
      if (matchedStage.is_conversao && !nextConvertedAt) {
        nextConvertedAt = nowIso;
      }
    }

    // Preserve first-touch attribution; only fill blank fields
    const { error: updateErr } = await supabase
      .from("offer_sessions")
      .update({
        contact_id: existingSession.contact_id || matchedContactId,
        lead_nome: leadNome || existingSession.lead_nome,
        lead_email: leadEmail || existingSession.lead_email,
        lead_telefone: leadTelefone || existingSession.lead_telefone,
        current_stage_id: nextCurrentStageId,
        current_stage_ordem: nextCurrentStageOrdem,
        max_stage_ordem: nextMaxStageOrdem,
        reached_stage_ids: Array.from(reachedSet),
        stage_timestamps: stageTimestamps,
        utm_source: existingSession.utm_source || utmSource,
        utm_medium: existingSession.utm_medium || utmMedium,
        utm_campaign: existingSession.utm_campaign || utmCampaign,
        utm_content: existingSession.utm_content || utmContent,
        utm_term: existingSession.utm_term || utmTerm,
        ad_id: existingSession.ad_id || adId,
        adset_id: existingSession.adset_id || adsetId,
        campaign_id: existingSession.campaign_id || campaignId,
        fbclid: existingSession.fbclid || fbclid,
        referrer: existingSession.referrer || referrer,
        landing_url: existingSession.landing_url || pageUrl,
        last_seen_at: nowIso,
        converted_at: nextConvertedAt,
      })
      .eq("id", existingSession.id)
      .eq("tenant_id", offer.tenant_id);

    if (updateErr) {
      return NextResponse.json(
        { error: "Erro ao atualizar sessão da oferta" },
        { status: 500, headers: CORS_HEADERS }
      );
    }
    sessionId = existingSession.id;
    existingAutoOutreachSentAt =
      (existingSession.auto_outreach_sent_at as string | null) || null;
    resolvedLeadTelefone =
      leadTelefone || (existingSession.lead_telefone as string | null) || null;
  }

  const resolvedLeadNome = leadNome || (existingSession?.lead_nome as string | null) || null;
  const resolvedLeadEmail = leadEmail || (existingSession?.lead_email as string | null) || null;
  const resolvedExistingContactId =
    matchedContactId || (existingSession?.contact_id as string | null) || null;

  // Guarantee contact + Pipeline card creation whenever form/lead data arrives
  const ensuredContactId =
    resolvedLeadTelefone || resolvedLeadNome || resolvedLeadEmail
      ? await ensureOfferLeadContact({
          admin: supabase,
          tenantId: offer.tenant_id,
          offerName: offer.nome || "Oferta",
          sessionId,
          existingContactId: resolvedExistingContactId,
          leadNome: resolvedLeadNome,
          leadEmail: resolvedLeadEmail,
          leadTelefone: resolvedLeadTelefone,
          campaign: campaignId || utmCampaign,
          adId,
          pageUrl,
        }).catch(() => resolvedExistingContactId)
      : resolvedExistingContactId;

  const outreachResult = await triggerOfferAiOutreach({
    admin: supabase,
    offer: {
      id: offer.id,
      tenant_id: offer.tenant_id,
      nome: offer.nome || "Oferta",
      auto_ai_outreach_enabled: offer.auto_ai_outreach_enabled,
      auto_ai_outreach_stage_id: offer.auto_ai_outreach_stage_id,
      auto_ai_outreach_prompt: offer.auto_ai_outreach_prompt,
    },
    sessionId,
    alreadySentAt: existingAutoOutreachSentAt,
    existingContactId: ensuredContactId,
    matchedStageId: matchedStage?.id || null,
    leadNome: resolvedLeadNome,
    leadEmail: resolvedLeadEmail,
    leadTelefone: resolvedLeadTelefone,
    campaign: campaignId || utmCampaign,
    adId,
    pageUrl,
  }).catch(() => ({ triggered: false, status: "error", contactId: ensuredContactId }));

  if (leadEmail) {
    void triggerWelcomeEmailForLead(supabase, offer.tenant_id, {
      source: "form",
      email: leadEmail,
      nome: resolvedLeadNome,
      oferta: offer.nome || "Oferta",
      contactId: outreachResult.contactId || ensuredContactId,
      origin: request.nextUrl.origin,
    }).catch(() => undefined);
  }

  const { data: insertedEvent, error: eventErr } = await supabase
    .from("offer_events")
    .insert({
      tenant_id: offer.tenant_id,
      offer_id: offer.id,
      session_id: sessionId,
      stage_id: matchedStage?.id || null,
      event_name: normalizedEvent,
      page_url: pageUrl,
      referrer,
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      utm_content: utmContent,
      utm_term: utmTerm,
      ad_id: adId,
      adset_id: adsetId,
      campaign_id: campaignId,
      fbclid,
      properties: data.properties || {},
      created_at: nowIso,
    })
    .select("id")
    .single();

  if (eventErr || !insertedEvent) {
    return NextResponse.json(
      { error: "Erro ao gravar evento da oferta" },
      { status: 500, headers: CORS_HEADERS }
    );
  }

  // Best-effort server-side forwarding to Meta Conversions API (CAPI)
  void (async () => {
    try {
      const { data: metaRow } = await supabase
        .from("channel_integrations")
        .select("organization_id, public_config, secrets_encrypted")
        .eq("tenant_id", offer.tenant_id)
        .eq("channel", "meta_ads")
        .eq("status", "connected")
        .limit(1)
        .maybeSingle();

      if (!metaRow?.secrets_encrypted || !metaRow.organization_id) return;
      const pubCfg = (metaRow.public_config as Record<string, unknown>) || {};
      const pixelId =
        (typeof offer.meta_pixel_id === "string" && offer.meta_pixel_id.trim()) ||
        (typeof pubCfg.metaPixelId === "string" && pubCfg.metaPixelId.trim()) ||
        "";
      if (!pixelId) return;

      const secrets = decryptChannelSecrets(
        metaRow.organization_id,
        "meta_ads",
        metaRow.secrets_encrypted
      );
      const accessToken = (secrets.accessToken || "").trim();
      if (!accessToken) return;

      await forwardEventToMetaCapi({
        pixelId,
        accessToken,
        eventName: normalizedEvent,
        eventId: insertedEvent.id,
        pageUrl,
        email: leadEmail,
        phone: leadTelefone,
        fbclid,
        clientIp,
        userAgent,
      });
    } catch {
      // Non-blocking CAPI forward
    }
  })();

  return NextResponse.json(
    {
      ok: true,
      session_id: sessionId,
      event_id: insertedEvent.id,
      stage_id: matchedStage?.id || null,
      matched_stage_name: matchedStage?.nome || null,
      contact_id: outreachResult.contactId || ensuredContactId || null,
      auto_outreach_status: outreachResult.status,
    },
    { status: 201, headers: CORS_HEADERS }
  );
}
