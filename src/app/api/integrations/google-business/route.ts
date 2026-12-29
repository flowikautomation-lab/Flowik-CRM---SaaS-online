import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncGoogleBusinessProfileAndReviews } from "@/lib/integrations/google-business";
import { readServerEnv } from "@/lib/env";

const mediaItemSchema = z.object({
  id: z.string().max(240),
  url: z.string().url().max(1500),
  category: z.string().max(64).default("EXTERIOR"),
  description: z.string().max(400).optional().default(""),
});

const productItemSchema = z.object({
  id: z.string().max(120),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().max(100).optional().default("Produto"),
  price_label: z.string().trim().max(80).optional().default("Sob consulta"),
  description: z.string().trim().max(600).optional().default(""),
  image_url: z.string().max(1500).optional().nullable(),
});

const updateProfileSchema = z.object({
  business_title: z.string().trim().max(200).optional().nullable(),
  primary_phone: z.string().trim().max(64).optional().nullable(),
  website_url: z.string().trim().max(500).optional().nullable(),
  address_text: z.string().trim().max(500).optional().nullable(),
  business_hours_text: z.string().trim().max(500).optional().nullable(),
  description: z.string().trim().max(2000).optional().nullable(),
  maps_url: z.string().trim().max(1000).optional().nullable(),
  primary_category: z.string().trim().max(160).optional().nullable(),
  logo_url: z.string().trim().max(1500).optional().nullable(),
  cover_url: z.string().trim().max(1500).optional().nullable(),
  photos: z.array(mediaItemSchema).max(40).optional(),
  products: z.array(productItemSchema).max(60).optional(),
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

function computeBusinessKpis(
  reviews: Array<{
    star_rating?: number | null;
    reply_status?: string | null;
    reply_text?: string | null;
    ai_draft_reply?: string | null;
  }>,
  lastSyncedAt?: string | null,
  lastError?: string | null
) {
  const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let totalStars = 0;
  let repliedCount = 0;
  let pendingCount = 0;
  let draftReadyCount = 0;

  for (const r of reviews) {
    const stars = Math.min(5, Math.max(1, Math.round(Number(r.star_rating || 5))));
    breakdown[stars] = (breakdown[stars] || 0) + 1;
    totalStars += stars;
    if (r.reply_status === "replied" || r.reply_text) {
      repliedCount += 1;
    } else if (r.reply_status === "draft_ready" || r.ai_draft_reply) {
      draftReadyCount += 1;
      pendingCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0 ? Number((totalStars / totalReviews).toFixed(2)) : 0;
  const responseRatePct =
    totalReviews > 0 ? Math.round((repliedCount / totalReviews) * 100) : 0;
  const positivePct =
    totalReviews > 0
      ? Math.round(((breakdown[5] + breakdown[4]) / totalReviews) * 100)
      : 0;

  return {
    totalReviews,
    averageRating,
    ratingBreakdown: breakdown,
    repliedCount,
    pendingCount,
    draftReadyCount,
    responseRatePct,
    positivePct,
    lastSyncedAt: lastSyncedAt || null,
    lastError: lastError || null,
  };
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

  const list = reviews || [];
  const kpis = computeBusinessKpis(list, integration?.last_synced_at, integration?.last_error);

  return NextResponse.json({
    connected: integration?.status === "connected",
    integrationStatus: integration?.status || "disconnected",
    connectedEmail:
      (integration?.public_config as Record<string, unknown> | null)?.connectedEmail || null,
    profile: profile || null,
    reviews: list,
    kpis,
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
    return NextResponse.json(
      { error: "Dados inválidos.", details: parsed.error.flatten() },
      { status: 400 }
    );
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

  let body: { action?: string } = {};
  try {
    body = (await req.json()) as { action?: string };
  } catch {
    body = {};
  }

  if (body.action === "ai_insights" || body.action === "ai_diagnostic") {
    const [{ data: profile }, { data: reviews }] = await Promise.all([
      admin.from("google_business_profiles").select("*").eq("tenant_id", tenantId).maybeSingle(),
      admin
        .from("google_business_reviews")
        .select("reviewer_name, star_rating, comment, reply_status")
        .eq("tenant_id", tenantId)
        .order("review_created_at", { ascending: false })
        .limit(40),
    ]);

    const list = reviews || [];
    const kpis = computeBusinessKpis(list);
    const photos = Array.isArray(profile?.photos) ? profile.photos : [];
    const products = Array.isArray(profile?.products) ? profile.products : [];
    const descLen = String(profile?.description || "").trim().length;
    const hasLogo = Boolean(profile?.logo_url);
    const hasCover = Boolean(profile?.cover_url);
    const hasTitle = Boolean(profile?.business_title);
    const hasCategory = Boolean(profile?.primary_category);
    const hasAddress = Boolean(profile?.address_text);
    const hasPhone = Boolean(profile?.primary_phone);
    const hasSite = Boolean(profile?.website_url);

    const idScore =
      (hasTitle ? 8 : 0) +
      (hasCategory ? 5 : 0) +
      (hasAddress ? 3 : 0) +
      (hasPhone ? 2 : 0) +
      (hasSite ? 2 : 0);
    const descScore = descLen >= 250 ? 20 : descLen >= 100 ? 14 : descLen > 0 ? 8 : 2;
    const mediaScore = Math.min(
      20,
      (hasLogo ? 6 : 0) + (hasCover ? 5 : 0) + Math.min(9, photos.length * 2)
    );
    const catScore = Math.min(20, products.length >= 6 ? 20 : products.length * 3 + (products.length > 0 ? 2 : 0));
    const repScore =
      list.length === 0
        ? 4
        : Math.min(20, Math.round((kpis.averageRating / 5) * 10 + (kpis.responseRatePct / 100) * 10));
    const totalScore = Math.max(0, Math.min(100, idScore + descScore + mediaScore + catScore + repScore));

    const toStatus = (score: number): "otimo" | "atencao" | "critico" =>
      score >= 16 ? "otimo" : score >= 10 ? "atencao" : "critico";

    const suggestedDescription = `${profile?.business_title || "Sua empresa"}${
      profile?.primary_category ? ` é referência em ${profile.primary_category}` : ""
    }${profile?.address_text ? ` em ${profile.address_text}` : ""}. Atendimento ágil, consultivo e focado em resultados reais. Entre em contato pelo WhatsApp, confira nossos serviços e solicite uma avaliação personalizada!`;

    const diagnosticSections = [
      {
        id: "identidade",
        title: "Nome Comercial & Categorias",
        score: idScore,
        maxScore: 20,
        status: toStatus(idScore),
        currentSummary: hasTitle
          ? `Nome: ${profile?.business_title}. Categoria: ${profile?.primary_category || "não informada"}.`
          : "Ficha ainda sem nome comercial ou categoria sincronizada.",
        recommendation: !hasCategory
          ? "Defina uma categoria principal exata e mantenha endereço, telefone e site atualizados para aparecer nas buscas locais."
          : !hasSite || !hasPhone
            ? "Preencha telefone e site oficiais para aumentar ligações e cliques diretos no Google Maps."
            : "Excelente base cadastral. Inclua o principal serviço no subtítulo se fizer sentido para SEO local.",
        actionTab: "settings",
      },
      {
        id: "descricao",
        title: "Descrição & SEO Local",
        score: descScore,
        maxScore: 20,
        status: toStatus(descScore),
        currentSummary:
          descLen > 0
            ? `Descrição atual com ${descLen} caracteres.`
            : "Nenhuma descrição comercial encontrada na sua ficha.",
        recommendation:
          descLen < 200
            ? "Amplie a descrição para pelo menos 250 caracteres com cidade, diferenciais e palavras-chave do seu serviço."
            : "Boa descrição! Reforce chamadas para ação e principais serviços oferecidos.",
        actionTab: "settings",
      },
      {
        id: "midia",
        title: "Logo, Capa & Galeria de Fotos",
        score: mediaScore,
        maxScore: 20,
        status: toStatus(mediaScore),
        currentSummary: `${hasLogo ? "Logo configurada" : "Sem logo"} · ${
          hasCover ? "Capa ativa" : "Sem foto de capa"
        } · ${photos.length} foto(s) sincronizada(s).`,
        recommendation:
          !hasLogo || !hasCover || photos.length < 5
            ? "Adicione logo em alta resolução, foto de capa e pelo menos 5 fotos reais da equipe, fachada e entregas para elevar cliques."
            : "Ótimo acervo visual! Publique novas fotos mensalmente para manter relevância no Google.",
        actionTab: "catalog",
      },
      {
        id: "catalogo",
        title: "Produtos, Serviços & Precificação",
        score: catScore,
        maxScore: 20,
        status: toStatus(catScore),
        currentSummary:
          products.length > 0
            ? `${products.length} item(ns) cadastrado(s) no catálogo da ficha.`
            : "Nenhum produto ou serviço com preço encontrado ainda.",
        recommendation:
          products.length < 4
            ? "Cadastre seus principais produtos/serviços com descrição clara e faixa de preço para pré-qualificar leads antes do WhatsApp."
            : "Catálogo estruturado. Mantenha preços e descrições atualizados para o agente de IA consultar.",
        actionTab: "catalog",
      },
      {
        id: "reputacao",
        title: "Avaliações & Velocidade de Resposta",
        score: repScore,
        maxScore: 20,
        status: toStatus(repScore),
        currentSummary:
          list.length > 0
            ? `Nota ${kpis.averageRating.toFixed(1)} em ${kpis.totalReviews} avaliações (${kpis.responseRatePct}% respondidas).`
            : "Nenhuma avaliação registrada ainda.",
        recommendation:
          kpis.pendingCount > 0
            ? `Responda as ${kpis.pendingCount} avaliações pendentes citando o nome do cliente e o serviço prestado.`
            : "Ative o Piloto Automático IA para responder novas avaliações em minutos e aumentar sua nota média.",
        actionTab: "reviews",
      },
    ];

    let summary =
      list.length === 0
        ? `Sua ficha atingiu ${totalScore}/100 no diagnóstico inicial. Preencha fotos, descrição, catálogo de preços e sincronize suas avaliações para subir no ranking local.`
        : `Diagnóstico ${totalScore}/100: nota média ${kpis.averageRating.toFixed(1)} em ${kpis.totalReviews} avaliações (${kpis.positivePct}% positivas) e ${kpis.responseRatePct}% de taxa de resposta.`;
    let strengths = diagnosticSections
      .filter((s) => s.status === "otimo")
      .map((s) => `${s.title}: ${s.currentSummary}`);
    if (strengths.length === 0) {
      strengths = ["Ficha conectada ao Flowik CRM e pronta para otimização guiada por IA."];
    }
    let actions = diagnosticSections
      .filter((s) => s.status !== "otimo")
      .map((s) => `${s.title}: ${s.recommendation}`);

    const geminiKey =
      readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
      readServerEnv("GEMINI_API_KEY") ||
      readServerEnv("GOOGLE_AI_API_KEY");
    const openaiKey = readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");

    if (geminiKey || openaiKey) {
      const prompt = `Você é um especialista em SEO Local e Google Meu Negócio.
Empresa: ${profile?.business_title || "Empresa"}
Categoria: ${profile?.primary_category || "Não informada"}
Endereço: ${profile?.address_text || "Não informado"}
Descrição atual (${descLen} chars): ${String(profile?.description || "vazia").slice(0, 400)}
Fotos: ${photos.length} (Logo: ${hasLogo ? "sim" : "não"}, Capa: ${hasCover ? "sim" : "não"})
Produtos/serviços: ${products.length}
Avaliações: ${kpis.totalReviews} (média ${kpis.averageRating}, ${kpis.responseRatePct}% respondidas)
Pontuação atual: ${totalScore}/100

Retorne APENAS JSON válido (sem travessões):
{"summary":"resumo executivo em 2 frases","suggestedDescription":"descrição SEO pronta de 250-350 caracteres para copiar e colar","strengths":["ponto forte 1","ponto forte 2"],"actions":["ação prática 1","ação prática 2","ação prática 3"]}`;

      try {
        let rawText = "";
        if (geminiKey) {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.4,
                  maxOutputTokens: 450,
                  responseMimeType: "application/json",
                },
              }),
              signal: AbortSignal.timeout(12000),
            }
          );
          if (res.ok) {
            const j = (await res.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            rawText = j.candidates?.[0]?.content?.parts?.[0]?.text || "";
          }
        } else if (openaiKey) {
          const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${openaiKey.trim()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "gpt-4o-mini",
              messages: [{ role: "user", content: prompt }],
              response_format: { type: "json_object" },
              max_tokens: 450,
            }),
            signal: AbortSignal.timeout(12000),
          });
          if (res.ok) {
            const j = (await res.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            rawText = j.choices?.[0]?.message?.content || "";
          }
        }

        if (rawText) {
          const parsedAi = JSON.parse(rawText) as {
            summary?: string;
            suggestedDescription?: string;
            strengths?: string[];
            actions?: string[];
          };
          if (parsedAi.summary) summary = parsedAi.summary;
          if (Array.isArray(parsedAi.strengths) && parsedAi.strengths.length > 0) {
            strengths = parsedAi.strengths.slice(0, 4);
          }
          if (Array.isArray(parsedAi.actions) && parsedAi.actions.length > 0) {
            actions = parsedAi.actions.slice(0, 5);
          }
          const finalDiagnostic = {
            score: totalScore,
            overallStatus: totalScore >= 80 ? "otimo" : totalScore >= 55 ? "atencao" : "critico",
            summary,
            suggestedDescription: parsedAi.suggestedDescription || suggestedDescription,
            strengths,
            actions,
            sections: diagnosticSections,
            generatedAt: new Date().toISOString(),
          };
          await admin
            .from("google_business_profiles")
            .update({ ai_diagnostic: finalDiagnostic, updated_at: new Date().toISOString() })
            .eq("tenant_id", tenantId);
          return NextResponse.json({ ok: true, insights: finalDiagnostic });
        }
      } catch {
        // Fall through to deterministic real-data diagnostic
      }
    }

    const fallbackDiagnostic = {
      score: totalScore,
      overallStatus: totalScore >= 80 ? "otimo" : totalScore >= 55 ? "atencao" : "critico",
      summary,
      suggestedDescription,
      strengths,
      actions,
      sections: diagnosticSections,
      generatedAt: new Date().toISOString(),
    };
    await admin
      .from("google_business_profiles")
      .update({ ai_diagnostic: fallbackDiagnostic, updated_at: new Date().toISOString() })
      .eq("tenant_id", tenantId);
    return NextResponse.json({ ok: true, insights: fallbackDiagnostic });
  }

  const result = await syncGoogleBusinessProfileAndReviews({
    admin,
    organizationId: auth.ctx.organizationId,
    tenantId,
  });

  if (!result.ok) {
    const errText = result.error || "Falha ao sincronizar Google Meu Negócio.";
    const isQuotaPending =
      /429|cota|quota|api access|libera[cç][aã]o/i.test(errText);
    await admin
      .from("channel_integrations")
      .update({ last_error: errText })
      .eq("organization_id", auth.ctx.organizationId)
      .eq("channel", "google_business");
    return NextResponse.json(
      { ok: false, quotaPending: isQuotaPending, error: errText },
      { status: isQuotaPending ? 200 : 400 }
    );
  }

  await admin
    .from("channel_integrations")
    .update({ last_error: null, last_synced_at: new Date().toISOString() })
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "google_business");

  return NextResponse.json(result);
}
