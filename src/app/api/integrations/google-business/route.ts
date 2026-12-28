import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncGoogleBusinessProfileAndReviews } from "@/lib/integrations/google-business";
import { readServerEnv } from "@/lib/env";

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

  if (body.action === "ai_insights") {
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

    const fallbackInsights = {
      summary:
        list.length === 0
          ? "Sincronize sua ficha do Google Meu Negócio para receber diagnósticos baseados nas avaliações reais dos seus clientes."
          : `Sua ficha possui nota média ${kpis.averageRating.toFixed(1)} em ${kpis.totalReviews} avaliações (${kpis.positivePct}% positivas) e taxa de resposta de ${kpis.responseRatePct}%.`,
      strengths: [
        kpis.positivePct >= 80
          ? `Alto índice de aprovação (${kpis.positivePct}% de avaliações 4★ e 5★).`
          : "Ficha ativa pronta para fortalecer autoridade local com respostas rápidas.",
        profile?.auto_reply_enabled
          ? "Piloto automático de respostas com IA ativo para acelerar tempo de resposta."
          : "Ative respostas assistidas ou automáticas por IA para elevar sua taxa de resposta.",
      ],
      actions: [
        kpis.pendingCount > 0
          ? `Responder ${kpis.pendingCount} avaliação(ões) pendente(s) com palavras-chave do seu serviço.`
          : "Manter ritmo constante de pedidos de avaliação após atendimentos concluídos.",
        !profile?.description
          ? "Preencher a descrição comercial da ficha com diferenciais e cidade de atuação para SEO local."
          : "Revisar horários e link do site periodicamente para aumentar cliques em rotas e ligações.",
      ],
    };

    const geminiKey = readServerEnv("GEMINI_API_KEY") || readServerEnv("GOOGLE_AI_API_KEY");
    const openaiKey = readServerEnv("OPENAI_API_KEY");

    if (list.length > 0 && (geminiKey || openaiKey)) {
      const sampleText = list
        .slice(0, 15)
        .map(
          (r) =>
            `${r.star_rating}★ (${r.reply_status === "replied" ? "respondida" : "pendente"}): ${String(r.comment || "sem comentário").slice(0, 160)}`
        )
        .join("\n");

      const prompt = `Analise a ficha do Google Meu Negócio "${profile?.business_title || "Empresa"}" (nota média ${kpis.averageRating}, ${kpis.totalReviews} avaliações, taxa de resposta ${kpis.responseRatePct}%).
Avaliações recentes:
${sampleText}

Retorne APENAS um JSON válido com:
{"summary":"resumo em 1-2 frases","strengths":["ponto forte 1","ponto forte 2"],"actions":["ação prática 1","ação prática 2","ação prática 3"]}`;

      try {
        let rawText = "";
        if (geminiKey) {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.4,
                  maxOutputTokens: 350,
                  responseMimeType: "application/json",
                },
              }),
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
              Authorization: `Bearer ${openaiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "gpt-4o-mini",
              messages: [{ role: "user", content: prompt }],
              response_format: { type: "json_object" },
              max_tokens: 350,
            }),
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
            strengths?: string[];
            actions?: string[];
          };
          if (parsedAi.summary) {
            return NextResponse.json({
              ok: true,
              insights: {
                summary: parsedAi.summary,
                strengths: Array.isArray(parsedAi.strengths)
                  ? parsedAi.strengths.slice(0, 4)
                  : fallbackInsights.strengths,
                actions: Array.isArray(parsedAi.actions)
                  ? parsedAi.actions.slice(0, 4)
                  : fallbackInsights.actions,
              },
            });
          }
        }
      } catch {
        // Fallback to deterministic real-data insights
      }
    }

    return NextResponse.json({ ok: true, insights: fallbackInsights });
  }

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
