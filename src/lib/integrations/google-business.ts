import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import { getValidGoogleTokenForOrg } from "@/lib/integrations/google-oauth";

const STAR_RATING_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

function parseStarRating(raw: unknown): number {
  if (typeof raw === "number" && raw >= 1 && raw <= 5) return Math.round(raw);
  if (typeof raw === "string") {
    const mapped = STAR_RATING_MAP[raw.toUpperCase()];
    if (mapped) return mapped;
    const num = Number(raw);
    if (num >= 1 && num <= 5) return Math.round(num);
  }
  return 5;
}

/**
 * Generates a warm, personalized PT-BR reply to a Google Business review,
 * ALWAYS explicitly citing the reviewer's name.
 */
export async function generateGoogleReviewAiReply(params: {
  businessName: string;
  reviewerName: string;
  starRating: number;
  comment: string | null;
  tone?: string | null;
  instructions?: string | null;
}): Promise<string> {
  const safeName = params.reviewerName.trim() || "cliente";
  const firstName = safeName.split(/\s+/)[0] || safeName;
  const fallback =
    params.starRating >= 4
      ? `Muito obrigado pela sua avaliação, ${firstName}! Ficamos muito felizes com o seu retorno sobre a ${params.businessName}. Conte sempre conosco!`
      : `Olá, ${firstName}. Obrigado por compartilhar sua experiência com a ${params.businessName}. Lamentamos que algo não tenha saído como esperado e gostaríamos de conversar para resolver da melhor forma possível.`;

  const systemPrompt = [
    `Você é o responsável pelo atendimento da empresa "${params.businessName}" no Google Meu Negócio.`,
    `Escreva uma resposta humana, empática e natural em português do Brasil (2 a 3 frases) para uma avaliação de ${params.starRating} estrela(s).`,
    `REGRA OBRIGATÓRIA: Cite explicitamente o nome da pessoa que avaliou ("${safeName}" ou "${firstName}") na resposta.`,
    `Tom de voz: ${params.tone || "Cordial, humano e profissional"}.`,
    params.instructions ? `Instruções adicionais da empresa: ${params.instructions.slice(0, 500)}` : "",
    "Não invente descontos ou promessas financeiras.",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = `Autor da avaliação: ${safeName}\nNota: ${params.starRating}/5\nComentário: ${params.comment || "(Avaliação sem comentário escrito)"}`;

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  if (geminiKey) {
    try {
      const model = (readServerEnv("GEMINI_MODEL") || "gemini-2.0-flash").trim();
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.5, maxOutputTokens: 250 },
          }),
          signal: AbortSignal.timeout(10000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    } catch {
      // fall through
    }
  }

  const openaiKey =
    readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");
  if (openaiKey) {
    try {
      const model = (readServerEnv("OPENAI_MODEL") || "gpt-4o-mini").trim();
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.5,
          max_tokens: 250,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    } catch {
      // fall through
    }
  }

  return fallback;
}

/**
 * Publishes a reply to a Google Business Profile review using the org's OAuth token.
 */
export async function publishGoogleReviewReply(params: {
  admin: SupabaseClient;
  organizationId: string;
  tenantId: string;
  reviewId: string;
  replyText: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { admin, organizationId, tenantId, reviewId, replyText } = params;
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_business");
  if (!auth) {
    return {
      ok: false,
      error: "Google Meu Negócio não está conectado ou o token expirou.",
    };
  }

  const { data: review } = await admin
    .from("google_business_reviews")
    .select("*")
    .eq("id", reviewId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!review) {
    return { ok: false, error: "Avaliação não encontrada." };
  }

  const { data: profile } = await admin
    .from("google_business_profiles")
    .select("account_name, location_name")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const locationName = String(profile?.location_name || "").trim();
  const accountName = String(profile?.account_name || "").trim();
  if (!locationName || !accountName) {
    return {
      ok: false,
      error: "Perfil do Google Meu Negócio sem account/location sincronizado.",
    };
  }

  const reviewResource = review.external_review_id.startsWith("accounts/")
    ? review.external_review_id
    : `${accountName}/${locationName}/reviews/${review.external_review_id}`;
  const url = `https://mybusiness.googleapis.com/v4/${reviewResource}/reply`;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ comment: replyText }),
    signal: AbortSignal.timeout(12000),
  });

  const nowIso = new Date().toISOString();
  if (!res.ok) {
    const errMsg = `Google Business API HTTP ${res.status}`;
    await admin
      .from("google_business_reviews")
      .update({ reply_status: "failed", error_message: errMsg, updated_at: nowIso })
      .eq("id", reviewId)
      .eq("tenant_id", tenantId);
    return { ok: false, error: errMsg };
  }

  await admin
    .from("google_business_reviews")
    .update({
      reply_text: replyText,
      reply_status: "replied",
      replied_at: nowIso,
      error_message: null,
      updated_at: nowIso,
    })
    .eq("id", reviewId)
    .eq("tenant_id", tenantId);

  return { ok: true };
}

/**
 * Syncs Google Business Profile basic info and reviews from Google APIs into Supabase.
 * Automatically generates AI drafts (and optionally publishes if auto_reply_enabled is true).
 */
export async function syncGoogleBusinessProfileAndReviews(params: {
  admin: SupabaseClient;
  organizationId: string;
  tenantId: string;
}): Promise<{ ok: boolean; reviewsSynced: number; autoReplied: number; error?: string }> {
  const { admin, organizationId, tenantId } = params;
  const auth = await getValidGoogleTokenForOrg(admin, organizationId, "google_business");
  if (!auth) {
    return {
      ok: false,
      reviewsSynced: 0,
      autoReplied: 0,
      error: "Google Meu Negócio não está conectado ou o token OAuth expirou.",
    };
  }

  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  let accountsRes: Response;
  try {
    accountsRes = await fetch(
      "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
      { headers, signal: AbortSignal.timeout(12000) }
    );
  } catch {
    return { ok: false, reviewsSynced: 0, autoReplied: 0, error: "Falha de rede ao consultar Google." };
  }

  if (!accountsRes.ok) {
    const errBody = await accountsRes.text().catch(() => "");
    if (accountsRes.status === 429 || /quota/i.test(errBody)) {
      return {
        ok: false,
        reviewsSynced: 0,
        autoReplied: 0,
        error:
          "Cota da API Business Profile zerada (HTTP 429). É necessário solicitar liberação de acesso da API no formulário oficial do Google Business Profile API Access.",
      };
    }
    if (accountsRes.status === 403) {
      return {
        ok: false,
        reviewsSynced: 0,
        autoReplied: 0,
        error:
          "Acesso negado (HTTP 403). Ative 'My Business Account Management API', 'My Business Business Information API' e 'Google My Business API' no Google Cloud Console.",
      };
    }
    return {
      ok: false,
      reviewsSynced: 0,
      autoReplied: 0,
      error: `Google Business Account API HTTP ${accountsRes.status}. Verifique as APIs e a aprovação do projeto no Google Cloud.`,
    };
  }

  const accountsData = (await accountsRes.json()) as {
    accounts?: Array<{ name?: string; accountName?: string }>;
  };
  const allAccounts = (accountsData.accounts || []).filter((a) => Boolean(a?.name));
  if (allAccounts.length === 0) {
    return {
      ok: false,
      reviewsSynced: 0,
      autoReplied: 0,
      error: "Nenhuma conta do Google Meu Negócio encontrada neste e-mail Google.",
    };
  }

  // Search all returned accounts (personal + organization groups) to find the first with a location
  let firstAccount = allAccounts[0];
  let accountName = firstAccount.name!;
  let locationsRes: Response | null = null;
  let pickedLocData: { locations?: Array<Record<string, unknown>> } | null = null;

  for (const acc of allAccounts.slice(0, 6)) {
    const res = await fetch(
      `https://mybusinessbusinessinformation.googleapis.com/v1/${acc.name}/locations?readMask=name,title,phoneNumbers,websiteUri,storefrontAddress,profile,categories,regularHours,metadata,serviceItems`,
      { headers, signal: AbortSignal.timeout(12000) }
    );
    if (res.ok) {
      const data = (await res.json()) as { locations?: Array<Record<string, unknown>> };
      if (Array.isArray(data.locations) && data.locations.length > 0) {
        firstAccount = acc;
        accountName = acc.name!;
        locationsRes = res;
        pickedLocData = data;
        break;
      }
      if (!locationsRes) {
        locationsRes = res;
        pickedLocData = data;
      }
    } else if (!locationsRes) {
      locationsRes = res;
    }
  }

  let locationName: string | null = null;
  let businessTitle: string | null = firstAccount.accountName || null;
  let primaryPhone: string | null = null;
  let websiteUrl: string | null = null;
  let addressText: string | null = null;
  let description: string | null = null;
  let mapsUrl: string | null = null;
  let primaryCategory: string | null = null;
  let categories: string[] = [];
  let regularHours: Array<{ day: string; open: string; close: string }> = [];
  let businessHoursText: string | null = null;
  let remoteProducts: Array<{
    id: string;
    name: string;
    category: string;
    price_label: string;
    description: string;
    image_url?: string | null;
  }> = [];

  const DAY_PT: Record<string, string> = {
    MONDAY: "Segunda",
    TUESDAY: "Terça",
    WEDNESDAY: "Quarta",
    THURSDAY: "Quinta",
    FRIDAY: "Sexta",
    SATURDAY: "Sábado",
    SUNDAY: "Domingo",
  };

  if (locationsRes && locationsRes.ok) {
    const locData = (pickedLocData || (await locationsRes.json())) as {
      locations?: Array<{
        name?: string;
        title?: string;
        phoneNumbers?: { primaryPhone?: string };
        websiteUri?: string;
        storefrontAddress?: { addressLines?: string[]; locality?: string; administrativeArea?: string };
        profile?: { description?: string };
        metadata?: { mapsUri?: string };
        categories?: {
          primaryCategory?: { displayName?: string };
          additionalCategories?: Array<{ displayName?: string }>;
        };
        regularHours?: {
          periods?: Array<{
            openDay?: string;
            openTime?: { hours?: number; minutes?: number };
            closeTime?: { hours?: number; minutes?: number };
          }>;
        };
        serviceItems?: Array<{
          freeFormServiceItem?: {
            label?: { displayName?: string; description?: string };
            category?: string;
          };
          structuredServiceItem?: {
            serviceTypeId?: string;
            description?: string;
          };
          price?: {
            currencyCode?: string;
            units?: string | number;
            nanos?: number;
          };
        }>;
      }>;
    };
    const firstLoc = locData.locations?.[0];
    if (firstLoc) {
      locationName = firstLoc.name || null;
      businessTitle = firstLoc.title || businessTitle;
      primaryPhone = firstLoc.phoneNumbers?.primaryPhone || null;
      websiteUrl = firstLoc.websiteUri || null;
      mapsUrl = firstLoc.metadata?.mapsUri || null;
      const addrParts = [
        ...(firstLoc.storefrontAddress?.addressLines || []),
        firstLoc.storefrontAddress?.locality,
        firstLoc.storefrontAddress?.administrativeArea,
      ].filter(Boolean);
      addressText = addrParts.length > 0 ? addrParts.join(", ") : null;
      description = firstLoc.profile?.description || null;

      if (firstLoc.categories?.primaryCategory?.displayName) {
        primaryCategory = firstLoc.categories.primaryCategory.displayName;
        categories.push(primaryCategory);
      }
      for (const extra of firstLoc.categories?.additionalCategories || []) {
        if (extra.displayName && !categories.includes(extra.displayName)) {
          categories.push(extra.displayName);
        }
      }

      if (Array.isArray(firstLoc.regularHours?.periods)) {
        const fmtTime = (t?: { hours?: number; minutes?: number }) => {
          const hh = String(t?.hours ?? 0).padStart(2, "0");
          const mm = String(t?.minutes ?? 0).padStart(2, "0");
          return `${hh}:${mm}`;
        };
        regularHours = firstLoc.regularHours.periods
          .filter((p) => p.openDay)
          .map((p) => ({
            day: DAY_PT[String(p.openDay).toUpperCase()] || String(p.openDay),
            open: fmtTime(p.openTime),
            close: fmtTime(p.closeTime),
          }));
        if (regularHours.length > 0) {
          businessHoursText = regularHours
            .slice(0, 7)
            .map((h) => `${h.day}: ${h.open} às ${h.close}`)
            .join(" | ");
        }
      }

      if (Array.isArray(firstLoc.serviceItems)) {
        remoteProducts = firstLoc.serviceItems
          .map((item, idx) => {
            const name =
              item.freeFormServiceItem?.label?.displayName ||
              item.structuredServiceItem?.serviceTypeId ||
              "";
            if (!name.trim()) return null;
            let priceLabel = "Sob consulta";
            if (item.price?.units !== undefined) {
              const val = Number(item.price.units || 0) + Number(item.price.nanos || 0) / 1e9;
              if (Number.isFinite(val) && val > 0) {
                try {
                  priceLabel = new Intl.NumberFormat("pt-BR", {
                    style: "currency",
                    currency: item.price.currencyCode || "BRL",
                  }).format(val);
                } catch {
                  priceLabel = `R$ ${val.toFixed(2)}`;
                }
              }
            }
            return {
              id: `gbp-srv-${idx}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12)}`,
              name: name.trim(),
              category: item.freeFormServiceItem?.category || primaryCategory || "Serviço",
              price_label: priceLabel,
              description:
                item.freeFormServiceItem?.label?.description ||
                item.structuredServiceItem?.description ||
                "",
            };
          })
          .filter((v): v is NonNullable<typeof v> => v !== null);
      }
    }
  }

  let logoUrl: string | null = null;
  let coverUrl: string | null = null;
  let remotePhotos: Array<{
    id: string;
    url: string;
    category: string;
    description: string;
  }> = [];

  if (locationName) {
    try {
      const mediaRes = await fetch(
        `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/media?pageSize=30`,
        { headers, signal: AbortSignal.timeout(10000) }
      );
      if (mediaRes.ok) {
        const mediaJson = (await mediaRes.json()) as {
          mediaItems?: Array<{
            name?: string;
            googleUrl?: string;
            thumbnailUrl?: string;
            description?: string;
            locationAssociation?: { category?: string };
          }>;
        };
        for (const item of mediaJson.mediaItems || []) {
          const url = item.googleUrl || item.thumbnailUrl || "";
          if (!url) continue;
          const cat = String(item.locationAssociation?.category || "EXTERIOR").toUpperCase();
          if ((cat === "LOGO" || cat === "PROFILE") && !logoUrl) {
            logoUrl = url;
          } else if (cat === "COVER" && !coverUrl) {
            coverUrl = url;
          }
          remotePhotos.push({
            id: item.name || `photo-${remotePhotos.length}`,
            url,
            category: cat,
            description: item.description || "",
          });
        }
      }
    } catch {
      // Media endpoint may be empty or restricted on some accounts; keep syncing profile & reviews
    }
  }

  const nowIso = new Date().toISOString();
  const { data: existingProfile } = await admin
    .from("google_business_profiles")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const mergedProducts =
    remoteProducts.length > 0
      ? remoteProducts
      : Array.isArray(existingProfile?.products)
        ? existingProfile.products
        : [];
  const mergedPhotos =
    remotePhotos.length > 0
      ? remotePhotos
      : Array.isArray(existingProfile?.photos)
        ? existingProfile.photos
        : [];
  const mergedCategories =
    categories.length > 0
      ? categories
      : Array.isArray(existingProfile?.categories)
        ? existingProfile.categories
        : [];
  const mergedHours =
    regularHours.length > 0
      ? regularHours
      : Array.isArray(existingProfile?.regular_hours)
        ? existingProfile.regular_hours
        : [];

  const { data: upsertedProfile } = await admin
    .from("google_business_profiles")
    .upsert(
      {
        tenant_id: tenantId,
        organization_id: organizationId,
        account_name: accountName,
        location_name: locationName || existingProfile?.location_name || null,
        business_title: businessTitle || existingProfile?.business_title || null,
        primary_phone: primaryPhone || existingProfile?.primary_phone || null,
        website_url: websiteUrl || existingProfile?.website_url || null,
        address_text: addressText || existingProfile?.address_text || null,
        business_hours_text: businessHoursText || existingProfile?.business_hours_text || null,
        description: description || existingProfile?.description || null,
        maps_url: mapsUrl || existingProfile?.maps_url || null,
        primary_category: primaryCategory || existingProfile?.primary_category || null,
        categories: mergedCategories,
        regular_hours: mergedHours,
        logo_url: logoUrl || existingProfile?.logo_url || null,
        cover_url: coverUrl || existingProfile?.cover_url || null,
        photos: mergedPhotos,
        products: mergedProducts,
        auto_reply_enabled: Boolean(existingProfile?.auto_reply_enabled),
        reply_tone: existingProfile?.reply_tone || "Cordial, humano e profissional",
        reply_instructions: existingProfile?.reply_instructions || null,
        last_synced_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: "tenant_id" }
    )
    .select("*")
    .single();

  if (!locationName) {
    return { ok: true, reviewsSynced: 0, autoReplied: 0 };
  }

  const reviewsRes = await fetch(
    `https://mybusiness.googleapis.com/v4/${accountName}/${locationName}/reviews?pageSize=50`,
    { headers, signal: AbortSignal.timeout(12000) }
  );

  if (!reviewsRes.ok) {
    return { ok: true, reviewsSynced: 0, autoReplied: 0 };
  }

  const reviewsJson = (await reviewsRes.json()) as {
    reviews?: Array<{
      name?: string;
      reviewId?: string;
      reviewer?: { displayName?: string; profilePhotoUrl?: string };
      starRating?: string | number;
      comment?: string;
      createTime?: string;
      reviewReply?: { comment?: string; updateTime?: string };
    }>;
  };

  const remoteReviews = reviewsJson.reviews || [];
  let reviewsSynced = 0;
  let autoReplied = 0;

  for (const r of remoteReviews) {
    const extId = r.reviewId || r.name;
    if (!extId) continue;

    const reviewerName = r.reviewer?.displayName || "Cliente Google";
    const starRating = parseStarRating(r.starRating);
    const hasRemoteReply = Boolean(r.reviewReply?.comment);

    const { data: existingReview } = await admin
      .from("google_business_reviews")
      .select("id, reply_status, ai_draft_reply")
      .eq("tenant_id", tenantId)
      .eq("external_review_id", extId)
      .maybeSingle();

    const { data: savedReview } = await admin
      .from("google_business_reviews")
      .upsert(
        {
          tenant_id: tenantId,
          organization_id: organizationId,
          external_review_id: extId,
          reviewer_name: reviewerName,
          reviewer_photo_url: r.reviewer?.profilePhotoUrl || null,
          star_rating: starRating,
          comment: r.comment || null,
          review_created_at: r.createTime || nowIso,
          reply_text: r.reviewReply?.comment || null,
          reply_status: hasRemoteReply
            ? "replied"
            : existingReview?.reply_status === "draft_ready"
              ? "draft_ready"
              : "pending",
          replied_at: r.reviewReply?.updateTime || null,
          updated_at: nowIso,
        },
        { onConflict: "tenant_id,external_review_id" }
      )
      .select("*")
      .single();

    reviewsSynced += 1;

    if (
      savedReview &&
      !hasRemoteReply &&
      !existingReview?.ai_draft_reply &&
      upsertedProfile?.auto_reply_enabled
    ) {
      const draft = await generateGoogleReviewAiReply({
        businessName: upsertedProfile.business_title || "nossa empresa",
        reviewerName,
        starRating,
        comment: r.comment || null,
        tone: upsertedProfile.reply_tone,
        instructions: upsertedProfile.reply_instructions,
      });
      await admin
        .from("google_business_reviews")
        .update({ ai_draft_reply: draft, reply_status: "draft_ready", updated_at: nowIso })
        .eq("id", savedReview.id)
        .eq("tenant_id", tenantId);

      const pub = await publishGoogleReviewReply({
        admin,
        organizationId,
        tenantId,
        reviewId: savedReview.id,
        replyText: draft,
      });
      if (pub.ok) autoReplied += 1;
    }
  }

  return { ok: true, reviewsSynced, autoReplied };
}
