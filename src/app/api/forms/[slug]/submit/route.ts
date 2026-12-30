import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { triggerOfferAiOutreach } from "@/lib/offers/auto-outreach";

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function sanitizePageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed.slice(0, 1000);
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString().slice(0, 1500);
  } catch {
    return null;
  }
  return null;
}

const submitSchema = z.object({
  answers: z
    .record(z.string().min(1).max(64), z.string().max(2000))
    .refine((obj) => Object.keys(obj).length <= 30, "Muitos campos enviados."),
  utm_source: z.string().max(200).optional().nullable(),
  utm_campaign: z.string().max(200).optional().nullable(),
  page_url: z.string().max(1500).optional().nullable(),
  _hp: z.string().max(200).optional(), // honeypot
});

function pickFieldValue(
  answers: Record<string, string>,
  keys: string[]
): string | null {
  for (const k of keys) {
    const v = answers[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(cleanSlug)) {
    return NextResponse.json({ error: "Formulário não encontrado." }, { status: 404 });
  }

  const clientIp =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const rl = await checkRateLimit("api", `form:${cleanSlug}:${clientIp}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitos envios seguidos. Aguarde alguns instantes.");
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = submitSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  // Honeypot triggered: silently accept without writing
  if (parsed.data._hp && parsed.data._hp.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });
  }

  const { data: form } = await admin
    .from("lead_forms")
    .select("*")
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!form) {
    return NextResponse.json({ error: "Formulário não encontrado ou inativo." }, { status: 404 });
  }

  const answers = parsed.data.answers || {};
  const leadName = pickFieldValue(answers, ["nome", "name", "full_name", "nome_completo"]);
  const leadPhone = pickFieldValue(answers, ["telefone", "whatsapp", "phone", "celular"]);
  const leadEmail = pickFieldValue(answers, ["email", "e_mail"])?.toLowerCase() || null;
  const phoneDigits = leadPhone ? leadPhone.replace(/\D/g, "") : "";
  const hasValidPhone = phoneDigits.length >= 10;

  let contactId: string | null = null;
  if (hasValidPhone || leadEmail) {
    if (leadEmail) {
      const { data: existing } = await admin
        .from("contacts")
        .select("id")
        .eq("tenant_id", form.tenant_id)
        .ilike("email", escapeIlike(leadEmail))
        .limit(1)
        .maybeSingle();
      if (existing?.id) contactId = String(existing.id);
    }
    if (!contactId && hasValidPhone) {
      const suffix = escapeIlike(phoneDigits.slice(-8));
      const { data: byPhone } = await admin
        .from("contacts")
        .select("id, telefone")
        .eq("tenant_id", form.tenant_id)
        .ilike("telefone", `%${suffix}%`)
        .limit(5);
      const exact = (byPhone || []).find((c) =>
        String(c.telefone || "").replace(/\D/g, "").endsWith(phoneDigits.slice(-9))
      );
      if (exact?.id) contactId = String(exact.id);
    }

    const answerNotes = Object.entries(answers)
      .filter(([, v]) => String(v || "").trim())
      .map(([k, v]) => `${k}: ${String(v).trim()}`)
      .join(" | ")
      .slice(0, 1200);

    if (!contactId) {
      const { data: createdContact } = await admin
        .from("contacts")
        .insert({
          tenant_id: form.tenant_id,
          nome: leadName || "Lead de formulário",
          telefone: hasValidPhone ? phoneDigits : null,
          email: leadEmail,
          origem: `form:${form.slug}`,
          tags: ["formulario", `form:${form.slug}`],
          notas: answerNotes || null,
          ia_pausada: false,
          ultima_msg_em: new Date().toISOString(),
        })
        .select("id")
        .maybeSingle();
      if (createdContact?.id) contactId = String(createdContact.id);
    }

    await admin
      .from("leads")
      .insert({
        organization_id: form.organization_id,
        name: leadName || "Lead de formulário",
        phone: hasValidPhone ? phoneDigits : null,
        email: leadEmail,
        source: `form:${form.slug}`,
        status: "new",
        ai_summary: answerNotes || `Lead capturado no formulário "${form.title}"`,
      })
      .then(() => undefined, () => undefined);
  }

  let aiContacted = false;
  let aiStatus = "disabled";

  if (form.auto_ai_contact && hasValidPhone) {
    try {
      const outreachRes = await triggerOfferAiOutreach({
        admin,
        offer: {
          id: form.offer_id || form.id,
          tenant_id: form.tenant_id,
          nome: form.title,
          auto_ai_outreach_enabled: true,
          auto_ai_outreach_stage_id: null,
          auto_ai_outreach_prompt: form.ai_outreach_prompt || null,
        },
        sessionId: `form_${form.id}_${Date.now()}`,
        alreadySentAt: null,
        matchedStageId: null,
        leadNome: leadName,
        leadEmail,
        leadTelefone: phoneDigits,
        campaign: parsed.data.utm_campaign || `form:${form.slug}`,
        adId: null,
      });
      aiContacted = outreachRes.triggered;
      aiStatus = outreachRes.status;
    } catch {
      aiStatus = "error";
    }
  }

  await admin.from("lead_form_submissions").insert({
    form_id: form.id,
    tenant_id: form.tenant_id,
    contact_id: contactId,
    lead_name: leadName,
    lead_phone: hasValidPhone ? phoneDigits : leadPhone,
    lead_email: leadEmail,
    answers,
    ai_contacted: aiContacted,
    ai_contact_status: aiStatus,
    utm_source: parsed.data.utm_source || null,
    utm_campaign: parsed.data.utm_campaign || null,
    page_url: sanitizePageUrl(parsed.data.page_url),
  });

  await admin
    .from("lead_forms")
    .update({
      submissions_count: Number(form.submissions_count || 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", form.id);

  // If linked to an Offer funnel, log a conversion event into offer_events
  if (form.offer_id) {
    const { data: stage } = await admin
      .from("offer_stages")
      .select("id, ordem")
      .eq("offer_id", form.offer_id)
      .eq("tenant_id", form.tenant_id)
      .ilike("event_name", "%form%")
      .order("ordem", { ascending: true })
      .limit(1)
      .maybeSingle();

    await admin
      .from("offer_events")
      .insert({
        tenant_id: form.tenant_id,
        offer_id: form.offer_id,
        stage_id: stage?.id || null,
        event_name: "lead_form",
        page_url: sanitizePageUrl(parsed.data.page_url) || `/f/${form.slug}`,
        utm_source: parsed.data.utm_source || `form:${form.slug}`,
        utm_campaign: parsed.data.utm_campaign || null,
        properties: { form_id: form.id, form_slug: form.slug, lead_name: leadName, lead_phone: phoneDigits },
      })
      .then(() => undefined, () => undefined);
  }

  return NextResponse.json({
    ok: true,
    successMessage: form.success_message,
    aiContacted,
  });
}
