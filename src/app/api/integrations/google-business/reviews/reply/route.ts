import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  generateGoogleReviewAiReply,
  publishGoogleReviewReply,
} from "@/lib/integrations/google-business";

const replyActionSchema = z.object({
  review_id: z.string().uuid(),
  action: z.enum(["generate_draft", "publish"]),
  reply_text: z.string().trim().min(2).max(2000).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, nome")
    .eq("organization_id", auth.ctx.organizationId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!tenant) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = replyActionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { data: review } = await admin
    .from("google_business_reviews")
    .select("*")
    .eq("id", parsed.data.review_id)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (!review) {
    return NextResponse.json({ error: "Avaliação não encontrada." }, { status: 404 });
  }

  if (parsed.data.action === "generate_draft") {
    const { data: profile } = await admin
      .from("google_business_profiles")
      .select("business_title, reply_tone, reply_instructions")
      .eq("tenant_id", tenant.id)
      .maybeSingle();

    const draft = await generateGoogleReviewAiReply({
      businessName: profile?.business_title || tenant.nome || "nossa empresa",
      reviewerName: review.reviewer_name,
      starRating: review.star_rating,
      comment: review.comment,
      tone: profile?.reply_tone,
      instructions: profile?.reply_instructions,
    });

    await admin
      .from("google_business_reviews")
      .update({
        ai_draft_reply: draft,
        reply_status: review.reply_status === "replied" ? "replied" : "draft_ready",
        updated_at: new Date().toISOString(),
      })
      .eq("id", review.id)
      .eq("tenant_id", tenant.id);

    return NextResponse.json({ ok: true, draft });
  }

  const textToPublish = (parsed.data.reply_text || review.ai_draft_reply || "").trim();
  if (!textToPublish) {
    return NextResponse.json(
      { error: "Informe ou gere uma resposta antes de publicar." },
      { status: 400 }
    );
  }

  const result = await publishGoogleReviewReply({
    admin,
    organizationId: auth.ctx.organizationId,
    tenantId: tenant.id,
    reviewId: review.id,
    replyText: textToPublish,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, published: true });
}
