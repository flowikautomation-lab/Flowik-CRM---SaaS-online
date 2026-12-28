import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { smartPersonalizeEmail, sendTenantEmail } from "@/lib/email/provider";
import { verifyCsrfOrigin } from "@/lib/security/session";

async function authenticateTenant(tenantId: string) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Auth unavailable", status: 503 as const };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", status: 401 as const };

  const admin = createSupabaseAdminClient();
  if (!admin) return { error: "Database unavailable", status: 503 as const };

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("user_id, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  const activeMember = Boolean(member && member.ativo !== false);
  if (!activeMember && !profile?.is_super_admin) {
    return { error: "Forbidden", status: 403 as const };
  }
  return { admin, user };
}

export async function GET(req: NextRequest) {
  const tenantId = (req.nextUrl.searchParams.get("tenant_id") || "").trim();
  if (!tenantId) {
    return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
  }
  const auth = await authenticateTenant(tenantId);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [campaignsRes, templatesRes, optOutsRes, stagesRes, contactsRes] = await Promise.all([
    auth.admin
      .from("email_campaigns")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
    auth.admin
      .from("email_templates")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(50),
    auth.admin
      .from("email_opt_outs")
      .select("*")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(100),
    auth.admin
      .from("pipeline_stages")
      .select("id, nome")
      .eq("tenant_id", tenantId)
      .order("ordem", { ascending: true }),
    auth.admin
      .from("contacts")
      .select("id, nome, email, origem, temperatura, tags, stage_id")
      .eq("tenant_id", tenantId)
      .not("email", "is", null)
      .limit(500),
  ]);

  return NextResponse.json({
    campaigns: campaignsRes.data || [],
    templates: templatesRes.data || [],
    optOuts: optOutsRes.data || [],
    stages: stagesRes.data || [],
    contactsWithEmailCount: (contactsRes.data || []).length,
  });
}

const createCampaignSchema = z.object({
  action: z.enum(["send_campaign", "create_template", "delete_template"]).default("send_campaign"),
  tenant_id: z.string().uuid(),
  nome: z.string().trim().min(1).max(200).optional(),
  subject: z.string().trim().min(1).max(240).optional(),
  body_html: z.string().min(1).max(50000).optional(),
  categoria: z.enum(["boas_vindas", "nutricao", "campanha", "entrega"]).optional(),
  template_id: z.string().uuid().optional(),
  scheduled_at: z.string().optional().nullable(),
  segment_filters: z
    .object({
      stage_id: z.string().optional().nullable(),
      origem: z.string().optional().nullable(),
      temperatura: z.string().optional().nullable(),
      tag: z.string().optional().nullable(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403 });
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = createCampaignSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const data = parsed.data;
  const auth = await authenticateTenant(data.tenant_id);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (data.action === "create_template") {
    if (!data.nome || !data.subject || !data.body_html) {
      return NextResponse.json({ error: "Preencha nome, assunto e corpo do template." }, { status: 400 });
    }
    const { data: tpl, error } = await auth.admin
      .from("email_templates")
      .insert({
        tenant_id: data.tenant_id,
        nome: data.nome,
        categoria: data.categoria || "campanha",
        subject: data.subject,
        body_html: data.body_html,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, template: tpl });
  }

  if (data.action === "delete_template") {
    if (!data.template_id) return NextResponse.json({ error: "template_id obrigatório." }, { status: 400 });
    await auth.admin
      .from("email_templates")
      .delete()
      .eq("id", data.template_id)
      .eq("tenant_id", data.tenant_id);
    return NextResponse.json({ ok: true });
  }

  if (!data.nome || !data.subject || !data.body_html) {
    return NextResponse.json({ error: "Preencha nome, assunto e conteúdo da campanha." }, { status: 400 });
  }

  const filters = data.segment_filters || {};
  let contactsQuery = auth.admin
    .from("contacts")
    .select("id, nome, email, origem, temperatura, tags, stage_id")
    .eq("tenant_id", data.tenant_id)
    .not("email", "is", null)
    .limit(500);

  if (filters.stage_id) contactsQuery = contactsQuery.eq("stage_id", filters.stage_id);
  if (filters.origem) contactsQuery = contactsQuery.ilike("origem", `%${filters.origem}%`);
  if (filters.temperatura) contactsQuery = contactsQuery.eq("temperatura", filters.temperatura);

  const [{ data: rawContacts }, { data: optOuts }] = await Promise.all([
    contactsQuery,
    auth.admin.from("email_opt_outs").select("email").eq("tenant_id", data.tenant_id),
  ]);

  const optOutSet = new Set((optOuts || []).map((o) => String(o.email).toLowerCase()));
  const tagFilter = (filters.tag || "").trim().toLowerCase();

  const seen = new Set<string>();
  const recipients = (rawContacts || []).filter((c) => {
    const email = String(c.email || "").trim().toLowerCase();
    if (!email || !email.includes("@") || seen.has(email) || optOutSet.has(email)) return false;
    if (tagFilter) {
      const tags = Array.isArray(c.tags) ? c.tags.map((t: unknown) => String(t).toLowerCase()) : [];
      if (!tags.some((t) => t.includes(tagFilter))) return false;
    }
    seen.add(email);
    return true;
  });

  const isScheduled =
    Boolean(data.scheduled_at) && new Date(String(data.scheduled_at)).getTime() > Date.now() + 60_000;

  const { data: campaign, error: campErr } = await auth.admin
    .from("email_campaigns")
    .insert({
      tenant_id: data.tenant_id,
      nome: data.nome,
      subject: data.subject,
      body_html: data.body_html,
      segment_filters: filters,
      status: isScheduled ? "scheduled" : "sending",
      scheduled_at: isScheduled ? data.scheduled_at : null,
      total_recipients: recipients.length,
    })
    .select("*")
    .single();

  if (campErr || !campaign) {
    return NextResponse.json({ error: campErr?.message || "Erro ao criar campanha." }, { status: 500 });
  }

  if (isScheduled) {
    if (recipients.length > 0) {
      await auth.admin.from("email_campaign_recipients").insert(
        recipients.map((r) => ({
          tenant_id: data.tenant_id,
          campaign_id: campaign.id,
          contact_id: r.id,
          email: String(r.email).trim().toLowerCase(),
          nome: r.nome || null,
          status: "queued",
        }))
      );
    }
    return NextResponse.json({ ok: true, campaign, scheduled: true, total_recipients: recipients.length });
  }

  // Send immediately (capped batch to respect Worker runtime budgets)
  let sentCount = 0;
  let failedCount = 0;
  const nowIso = new Date().toISOString();

  for (const r of recipients.slice(0, 100)) {
    const email = String(r.email).trim().toLowerCase();
    const vars = {
      nome: (r.nome || "").trim().split(/\s+/)[0] || "cliente",
      oferta: data.nome,
    };
    const renderedSubject = smartPersonalizeEmail(data.subject, vars, { isSubject: true });
    const renderedHtml = smartPersonalizeEmail(data.body_html, vars, {
      convertPlainTextToHtml: true,
    });

    const res = await sendTenantEmail({
      admin: auth.admin,
      tenantId: data.tenant_id,
      to: email,
      subject: renderedSubject,
      bodyHtml: renderedHtml,
      origin: req.nextUrl.origin,
    });

    if (res.ok) {
      sentCount += 1;
    } else {
      failedCount += 1;
    }

    await auth.admin.from("email_campaign_recipients").insert({
      tenant_id: data.tenant_id,
      campaign_id: campaign.id,
      contact_id: r.id,
      email,
      nome: r.nome || null,
      external_message_id: res.externalMessageId || null,
      status: res.ok ? "sent" : res.status === "unsubscribed" ? "unsubscribed" : "failed",
      sent_at: res.ok ? nowIso : null,
      error_message: res.error || null,
    });
  }

  const { data: updated } = await auth.admin
    .from("email_campaigns")
    .update({
      status: failedCount > 0 && sentCount === 0 ? "failed" : "sent",
      sent_at: nowIso,
      sent_count: sentCount,
      failed_count: failedCount,
      updated_at: nowIso,
    })
    .eq("id", campaign.id)
    .eq("tenant_id", data.tenant_id)
    .select("*")
    .single();

  return NextResponse.json({
    ok: true,
    campaign: updated || campaign,
    sent_count: sentCount,
    failed_count: failedCount,
    total_recipients: recipients.length,
  });
}
