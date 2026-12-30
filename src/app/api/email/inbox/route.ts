import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendTenantEmail } from "@/lib/email/provider";
import { generateEmailAiReply } from "@/lib/email/ai-email-agent";
import { escapeEmailHtml } from "@/lib/email/light-template";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { syncRecentGmailMessagesForOrg } from "@/lib/integrations/google-oauth";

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
  const threadId = (req.nextUrl.searchParams.get("thread_id") || "").trim();
  const filter = (req.nextUrl.searchParams.get("filter") || "all").trim();
  const box = (req.nextUrl.searchParams.get("box") || "inbox").trim();
  const forceSync = req.nextUrl.searchParams.get("sync") === "1";

  if (!tenantId) {
    return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
  }
  const auth = await authenticateTenant(tenantId);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (threadId) {
    const { data: messages, error } = await auth.admin
      .from("email_messages")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ messages: messages || [] });
  }

  // Auto-sync last 5 received + 5 sent from Gmail if Gmail is connected and requested or empty
  let syncedResult: { importedReceived: number; importedSent: number } | null = null;
  const { data: domainRow } = await auth.admin
    .from("email_domains")
    .select("organization_id, provider")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (domainRow?.provider === "gmail_oauth" && domainRow.organization_id) {
    const { data: ch } = await auth.admin
      .from("channel_integrations")
      .select("status, secrets_encrypted")
      .eq("organization_id", domainRow.organization_id)
      .eq("channel", "custom_email")
      .maybeSingle();
    const gmailActive = Boolean(ch && ch.status === "connected" && ch.secrets_encrypted);
    if (!gmailActive) {
      await auth.admin
        .from("email_domains")
        .delete()
        .eq("tenant_id", tenantId)
        .eq("provider", "gmail_oauth");
    } else {
      let shouldSync = forceSync;
      if (!shouldSync) {
        const { count } = await auth.admin
          .from("email_messages")
          .select("id", { count: "exact", head: true })
          .eq("tenant_id", tenantId);
        if ((count ?? 0) === 0) shouldSync = true;
      }
      if (shouldSync) {
        const s = await syncRecentGmailMessagesForOrg(
          auth.admin,
          domainRow.organization_id,
          tenantId,
          5
        ).catch(() => null);
        if (s?.ok) {
          syncedResult = {
            importedReceived: s.importedReceived,
            importedSent: s.importedSent,
          };
        }
      }
    }
  }

  if (box === "sent") {
    const { data: sentMessages, error } = await auth.admin
      .from("email_messages")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({
      sentMessages: sentMessages || [],
      ...(syncedResult ? { synced: syncedResult } : {}),
    });
  }

  let q = auth.admin
    .from("email_threads")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("last_message_at", { ascending: false })
    .limit(100);

  if (filter === "unread") q = q.eq("is_unread", true);
  if (filter === "ai_replied") q = q.eq("status", "ai_replied");
  if (filter === "pending") q = q.eq("status", "pending");

  const [{ data: threads, error }, { data: sentMessages }] = await Promise.all([
    q,
    auth.admin
      .from("email_messages")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("direction", "outbound")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    threads: threads || [],
    sentMessages: sentMessages || [],
    ...(syncedResult ? { synced: syncedResult } : {}),
  });
}

const postActionSchema = z.object({
  tenant_id: z.string().uuid(),
  thread_id: z.string().uuid(),
  action: z.enum(["reply", "forward", "generate_ai_draft"]),
  body_text: z.string().max(15000).optional(),
  to_email: z.string().trim().email().optional(),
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

  const parsed = postActionSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { tenant_id, thread_id, action, body_text, to_email } = parsed.data;
  const auth = await authenticateTenant(tenant_id);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data: thread } = await auth.admin
    .from("email_threads")
    .select("*")
    .eq("id", thread_id)
    .eq("tenant_id", tenant_id)
    .maybeSingle();

  if (!thread) {
    return NextResponse.json({ error: "Conversa não encontrada." }, { status: 404 });
  }

  if (action === "generate_ai_draft") {
    const { data: lastInbound } = await auth.admin
      .from("email_messages")
      .select("body_text, subject")
      .eq("tenant_id", tenant_id)
      .eq("thread_id", thread_id)
      .eq("direction", "inbound")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const draft = await generateEmailAiReply(auth.admin, tenant_id, {
      senderName: thread.participant_name,
      senderEmail: thread.participant_email,
      subject: lastInbound?.subject || thread.subject,
      bodyText: lastInbound?.body_text || thread.snippet || "",
    });

    await auth.admin
      .from("email_threads")
      .update({
        ai_draft_reply: draft,
        ai_draft_generated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", thread_id)
      .eq("tenant_id", tenant_id);

    return NextResponse.json({ ok: true, draft });
  }

  const textContent = (body_text || "").trim();
  if (!textContent) {
    return NextResponse.json({ error: "Escreva a mensagem antes de enviar." }, { status: 400 });
  }

  const targetEmail = action === "forward" ? to_email || "" : thread.participant_email;
  if (!targetEmail) {
    return NextResponse.json({ error: "Informe o destinatário." }, { status: 400 });
  }

  const subject =
    action === "forward" ? `Fwd: ${thread.subject}` : thread.subject.startsWith("Re:") ? thread.subject : `Re: ${thread.subject}`;
  const bodyHtml = textContent
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeEmailHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");

  const sendResult = await sendTenantEmail({
    admin: auth.admin,
    tenantId: tenant_id,
    to: targetEmail,
    subject,
    bodyHtml,
    bodyText: textContent,
    origin: req.nextUrl.origin,
    skipOptOutCheck: action === "reply",
  });

  if (!sendResult.ok) {
    return NextResponse.json(
      { error: sendResult.error || "Erro ao enviar e-mail." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data: domain } = await auth.admin
    .from("email_domains")
    .select("from_email")
    .eq("tenant_id", tenant_id)
    .maybeSingle();

  await auth.admin.from("email_messages").insert({
    tenant_id,
    thread_id,
    contact_id: thread.contact_id,
    direction: "outbound",
    sender_type: "human",
    from_email: domain?.from_email || "crm@flowik.online",
    to_email: targetEmail,
    subject,
    body_text: textContent,
    body_html: bodyHtml,
    external_message_id: sendResult.externalMessageId || null,
    delivery_status: "sent",
    created_at: nowIso,
  });

  await auth.admin
    .from("email_threads")
    .update({
      status: action === "reply" ? "replied" : thread.status,
      is_unread: false,
      ai_draft_reply: action === "reply" ? null : thread.ai_draft_reply,
      snippet: textContent.slice(0, 140),
      message_count: Number(thread.message_count || 0) + 1,
      last_message_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", thread_id)
    .eq("tenant_id", tenant_id);

  return NextResponse.json({ ok: true, external_message_id: sendResult.externalMessageId });
}

const patchThreadSchema = z.object({
  tenant_id: z.string().uuid(),
  thread_id: z.string().uuid(),
  is_unread: z.boolean().optional(),
  status: z.enum(["pending", "ai_replied", "replied", "archived"]).optional(),
});

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403 });
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = patchThreadSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  const auth = await authenticateTenant(parsed.data.tenant_id);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof parsed.data.is_unread === "boolean") patch.is_unread = parsed.data.is_unread;
  if (parsed.data.status) patch.status = parsed.data.status;

  const { error } = await auth.admin
    .from("email_threads")
    .update(patch)
    .eq("id", parsed.data.thread_id)
    .eq("tenant_id", parsed.data.tenant_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
