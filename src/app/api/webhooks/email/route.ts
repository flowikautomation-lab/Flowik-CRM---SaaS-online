import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendTenantEmail } from "@/lib/email/provider";
import { generateEmailAiReply } from "@/lib/email/ai-email-agent";
import { escapeEmailHtml } from "@/lib/email/light-template";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";

const MAX_BODY_BYTES = 512 * 1024; // 512 KB

function parseSenderEmail(raw: string): { email: string; name: string | null } {
  const m = raw.match(/^(.*?)<([^>]+)>$/);
  if (m) {
    return {
      name: m[1].replace(/["']/g, "").trim() || null,
      email: m[2].trim().toLowerCase(),
    };
  }
  return { email: raw.trim().toLowerCase(), name: null };
}

/**
 * POST /api/webhooks/email?token=<webhook_secret_token>
 * Handles:
 *  1) Delivery telemetry webhooks (Resend: delivered, opened, clicked, bounced, complained)
 *  2) Inbound email messages (grouped into email_threads + AI draft/autopilot)
 */
export async function POST(req: NextRequest) {
  const rl = await checkRateLimit("webhook", `email_webhook:${extractClientIp(req)}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Rate limit exceeded");
  }

  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const token = (
    req.headers.get("x-webhook-secret") ||
    req.headers.get("x-flowik-webhook-secret") ||
    bearer ||
    req.nextUrl.searchParams.get("token") ||
    ""
  ).trim();
  if (!token || token.length < 16 || token.length > 256) {
    return NextResponse.json({ error: "Missing webhook token" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const { data: domain } = await admin
    .from("email_domains")
    .select("*")
    .eq("webhook_secret_token", token)
    .maybeSingle();

  const storedToken = String(domain?.webhook_secret_token || "");
  const tokenBuf = Buffer.from(token);
  const storedBuf = Buffer.from(storedToken);
  if (
    !domain ||
    storedBuf.length !== tokenBuf.length ||
    !timingSafeEqual(tokenBuf, storedBuf)
  ) {
    return NextResponse.json({ error: "Invalid webhook token" }, { status: 403 });
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = String(payload.type || payload.event || "").toLowerCase();
  const data = (payload.data && typeof payload.data === "object"
    ? payload.data
    : payload) as Record<string, unknown>;
  const nowIso = new Date().toISOString();

  // 1) Delivery status webhooks from Resend
  if (
    eventType === "email.delivered" ||
    eventType === "email.opened" ||
    eventType === "email.clicked" ||
    eventType === "email.bounced" ||
    eventType === "email.complained"
  ) {
    const emailId = String(data.email_id || data.id || "").trim();
    const mappedStatus =
      eventType === "email.delivered"
        ? "delivered"
        : eventType === "email.opened"
          ? "opened"
          : eventType === "email.clicked"
            ? "clicked"
            : eventType === "email.bounced"
              ? "bounced"
              : "complained";

    if (emailId) {
      const msgPatch: Record<string, unknown> = { delivery_status: mappedStatus };
      if (mappedStatus === "opened") msgPatch.opened_at = nowIso;
      if (mappedStatus === "clicked") msgPatch.clicked_at = nowIso;
      if (mappedStatus === "bounced") msgPatch.bounced_at = nowIso;

      await admin
        .from("email_messages")
        .update(msgPatch)
        .eq("tenant_id", domain.tenant_id)
        .eq("external_message_id", emailId);

      const { data: recipient } = await admin
        .from("email_campaign_recipients")
        .select("id, campaign_id, email, status")
        .eq("tenant_id", domain.tenant_id)
        .eq("external_message_id", emailId)
        .maybeSingle();

      if (recipient?.id) {
        const recPatch: Record<string, unknown> = { status: mappedStatus };
        if (mappedStatus === "delivered") recPatch.delivered_at = nowIso;
        if (mappedStatus === "opened") recPatch.opened_at = nowIso;
        if (mappedStatus === "clicked") recPatch.clicked_at = nowIso;
        if (mappedStatus === "bounced") recPatch.bounced_at = nowIso;

        await admin
          .from("email_campaign_recipients")
          .update(recPatch)
          .eq("id", recipient.id)
          .eq("tenant_id", domain.tenant_id);

        // Recalculate campaign counters accurately
        const { data: allRecs } = await admin
          .from("email_campaign_recipients")
          .select("status, delivered_at, opened_at, clicked_at, bounced_at")
          .eq("campaign_id", recipient.campaign_id)
          .eq("tenant_id", domain.tenant_id);

        if (allRecs) {
          await admin
            .from("email_campaigns")
            .update({
              delivered_count: allRecs.filter((r) => Boolean(r.delivered_at) || r.status === "delivered").length,
              opened_count: allRecs.filter((r) => Boolean(r.opened_at) || r.status === "opened").length,
              clicked_count: allRecs.filter((r) => Boolean(r.clicked_at) || r.status === "clicked").length,
              bounced_count: allRecs.filter((r) => Boolean(r.bounced_at) || r.status === "bounced").length,
              updated_at: nowIso,
            })
            .eq("id", recipient.campaign_id)
            .eq("tenant_id", domain.tenant_id);
        }

        if (mappedStatus === "bounced" || mappedStatus === "complained") {
          await admin.from("email_opt_outs").upsert(
            {
              tenant_id: domain.tenant_id,
              email: recipient.email.toLowerCase(),
              reason: mappedStatus,
            },
            { onConflict: "tenant_id,email" }
          );
        }
      }
    }

    return NextResponse.json({ ok: true, handled: eventType });
  }

  // 2) Inbound email message (from Resend Inbound or custom SMTP forwarder)
  const rawFrom = String(data.from || "");
  if (!rawFrom) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  const sender = parseSenderEmail(rawFrom);
  const toField = Array.isArray(data.to) ? String(data.to[0] || "") : String(data.to || domain.from_email);
  const subject = String(data.subject || "(Sem assunto)").trim().slice(0, 240);
  const bodyText = String(data.text || data.body_text || "").trim();
  const bodyHtml = String(data.html || data.body_html || "").trim();
  const snippet = (bodyText || bodyHtml.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 140);

  // Link to existing contact strictly inside tenant
  const { data: contact } = await admin
    .from("contacts")
    .select("id, nome")
    .eq("tenant_id", domain.tenant_id)
    .ilike("email", sender.email)
    .limit(1)
    .maybeSingle();

  const { data: existingThread } = await admin
    .from("email_threads")
    .select("*")
    .eq("tenant_id", domain.tenant_id)
    .ilike("participant_email", sender.email)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let threadId: string;
  let prevMsgCount = 0;
  if (existingThread?.id) {
    threadId = existingThread.id;
    prevMsgCount = Number(existingThread.message_count || 0);
  } else {
    const { data: created, error: createErr } = await admin
      .from("email_threads")
      .insert({
        tenant_id: domain.tenant_id,
        contact_id: contact?.id || null,
        subject,
        participant_email: sender.email,
        participant_name: sender.name || contact?.nome || null,
        status: "pending",
        is_unread: true,
        snippet,
        message_count: 1,
        last_message_at: nowIso,
      })
      .select("id")
      .single();
    if (createErr || !created?.id) {
      return NextResponse.json({ error: "Failed to create thread" }, { status: 500 });
    }
    threadId = created.id;
  }

  await admin.from("email_messages").insert({
    tenant_id: domain.tenant_id,
    thread_id: threadId,
    contact_id: contact?.id || existingThread?.contact_id || null,
    direction: "inbound",
    sender_type: "lead",
    from_email: sender.email,
    to_email: toField,
    subject,
    body_text: bodyText || snippet,
    body_html: bodyHtml || null,
    external_message_id: String(data.email_id || data.message_id || "") || null,
    delivery_status: "received",
    created_at: nowIso,
  });

  await admin
    .from("email_threads")
    .update({
      subject: existingThread ? existingThread.subject : subject,
      status: "pending",
      is_unread: true,
      snippet,
      message_count: prevMsgCount + 1,
      last_message_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", threadId)
    .eq("tenant_id", domain.tenant_id);

  // Run AI Email Agent according to tenant's configured ai_mode
  if (domain.ai_mode === "draft" || domain.ai_mode === "autopilot") {
    const aiReply = await generateEmailAiReply(admin, domain.tenant_id, {
      senderName: sender.name || contact?.nome || null,
      senderEmail: sender.email,
      subject,
      bodyText: bodyText || snippet,
    });

    if (domain.ai_mode === "draft") {
      await admin
        .from("email_threads")
        .update({
          ai_draft_reply: aiReply,
          ai_draft_generated_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", threadId)
        .eq("tenant_id", domain.tenant_id);
    } else if (domain.ai_mode === "autopilot") {
      const replyHtml = aiReply
        .split(/\n{2,}/)
        .map((p) => `<p>${escapeEmailHtml(p).replace(/\n/g, "<br/>")}</p>`)
        .join("");
      const sent = await sendTenantEmail({
        admin,
        tenantId: domain.tenant_id,
        to: sender.email,
        subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
        bodyHtml: replyHtml,
        bodyText: aiReply,
        origin: req.nextUrl.origin,
      });
      if (sent.ok) {
        await admin.from("email_messages").insert({
          tenant_id: domain.tenant_id,
          thread_id: threadId,
          contact_id: contact?.id || existingThread?.contact_id || null,
          direction: "outbound",
          sender_type: "ai",
          from_email: domain.from_email,
          to_email: sender.email,
          subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
          body_text: aiReply,
          body_html: replyHtml,
          external_message_id: sent.externalMessageId || null,
          delivery_status: "sent",
        });
        await admin
          .from("email_threads")
          .update({
            status: "ai_replied",
            is_unread: false,
            message_count: prevMsgCount + 2,
            snippet: aiReply.slice(0, 140),
            last_message_at: new Date().toISOString(),
          })
          .eq("id", threadId)
          .eq("tenant_id", domain.tenant_id);
      }
    }
  }

  return NextResponse.json({ ok: true, inbound: true, thread_id: threadId });
}
