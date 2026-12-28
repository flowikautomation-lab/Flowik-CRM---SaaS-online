import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { smartPersonalizeEmail, sendTenantEmail } from "@/lib/email/provider";

async function callLlmText(systemPrompt: string, userPrompt: string): Promise<string | null> {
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
            generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
          }),
          signal: AbortSignal.timeout(12000),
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
          temperature: 0.4,
          max_tokens: 700,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(12000),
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

  const anthropicKey =
    readServerEnv("LLM_ANTHROPIC_API_KEY_PRIMARY") || readServerEnv("ANTHROPIC_API_KEY");
  if (anthropicKey) {
    try {
      const model = (readServerEnv("ANTHROPIC_MODEL") || "claude-3-5-haiku-latest").trim();
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey.trim(),
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 700,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          content?: Array<{ type?: string; text?: string }>;
        };
        const text = json.content?.find((c) => c.type === "text")?.text?.trim();
        if (text) return text;
      }
    } catch {
      // fall through
    }
  }

  return null;
}

export async function generateEmailAiReply(
  admin: SupabaseClient,
  tenantId: string,
  params: {
    senderName?: string | null;
    senderEmail: string;
    subject: string;
    bodyText: string;
  }
): Promise<string> {
  const [{ data: tenant }, { data: domain }, { data: agent }] = await Promise.all([
    admin.from("tenants").select("nome").eq("id", tenantId).maybeSingle(),
    admin
      .from("email_domains")
      .select("ai_prompt, ai_tone, from_name")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("ai_agents")
      .select("nome, prompt")
      .eq("tenant_id", tenantId)
      .eq("ativo", true)
      .order("criado_em", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  const companyName = domain?.from_name || tenant?.nome || "nossa equipe";
  const firstName = (params.senderName || params.senderEmail.split("@")[0] || "cliente")
    .trim()
    .split(/\s+/)[0];

  const fallback = `Olá, ${firstName}!\n\nRecebemos sua mensagem sobre "${params.subject}" e agradecemos o contato com a ${companyName}. Nossa equipe já está analisando os detalhes e vai retornar com uma resposta completa em breve.\n\nAbraços,\n${companyName}`;

  const systemPrompt = [
    `Você é o assistente de e-mail da empresa "${companyName}"${agent?.nome ? ` (${agent.nome})` : ""}.`,
    `Tom de voz: ${domain?.ai_tone || "Cordial, consultivo e objetivo"}.`,
    domain?.ai_prompt ? `Instruções específicas para e-mail: ${domain.ai_prompt.slice(0, 700)}` : "",
    agent?.prompt ? `Contexto do agente: ${agent.prompt.slice(0, 500)}` : "",
    "Escreva uma resposta pronta para envio em português do Brasil, educada, clara e objetiva. Não invente preços, descontos ou prazos não informados.",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = `De: ${params.senderName || ""} <${params.senderEmail}>\nAssunto: ${params.subject}\nMensagem:\n${params.bodyText.slice(0, 2000)}`;
  const generated = await callLlmText(systemPrompt, userPrompt);
  return generated || fallback;
}

/**
 * Triggers automatic welcome email when captured via form or extracted from WhatsApp.
 */
export async function triggerWelcomeEmailForLead(
  admin: SupabaseClient,
  tenantId: string,
  params: {
    source: "form" | "whatsapp";
    email: string;
    nome?: string | null;
    oferta?: string | null;
    contactId?: string | null;
    origin?: string;
  }
): Promise<{ sent: boolean; reason?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail) return { sent: false, reason: "empty_email" };

  const { data: domain } = await admin
    .from("email_domains")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!domain) return { sent: false, reason: "no_email_domain" };
  if (params.source === "form" && !domain.auto_welcome_form_enabled) {
    return { sent: false, reason: "form_welcome_disabled" };
  }
  if (params.source === "whatsapp" && !domain.auto_welcome_whatsapp_enabled) {
    return { sent: false, reason: "whatsapp_welcome_disabled" };
  }

  // Deduplicate welcome email per tenant+recipient
  const { data: existingThread } = await admin
    .from("email_threads")
    .select("id")
    .eq("tenant_id", tenantId)
    .ilike("participant_email", cleanEmail)
    .limit(1)
    .maybeSingle();

  if (existingThread?.id) {
    return { sent: false, reason: "already_contacted" };
  }

  const vars = {
    nome: (params.nome || "").trim().split(/\s+/)[0] || "cliente",
    oferta: params.oferta || "nossa solução",
    empresa: domain.from_name || "nossa equipe",
  };
  const subject = smartPersonalizeEmail(
    domain.welcome_subject || "Bem-vindo(a)! Recebemos seu contato",
    vars,
    { isSubject: true }
  );
  const bodyHtml = smartPersonalizeEmail(
    domain.welcome_body_html || "Olá!\n\nRecebemos seu contato. Nossa equipe já está à disposição para te ajudar no que precisar.",
    vars,
    { convertPlainTextToHtml: true }
  );

  const sendResult = await sendTenantEmail({
    admin,
    tenantId,
    to: cleanEmail,
    subject,
    bodyHtml,
    eyebrow: domain.from_name,
    origin: params.origin,
  });

  if (!sendResult.ok) {
    return { sent: false, reason: sendResult.error || sendResult.status };
  }

  const nowIso = new Date().toISOString();
  const { data: thread } = await admin
    .from("email_threads")
    .insert({
      tenant_id: tenantId,
      contact_id: params.contactId || null,
      subject,
      participant_email: cleanEmail,
      participant_name: params.nome || null,
      status: "ai_replied",
      is_unread: false,
      snippet: bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140),
      message_count: 1,
      last_message_at: nowIso,
    })
    .select("id")
    .single();

  if (thread?.id) {
    await admin.from("email_messages").insert({
      tenant_id: tenantId,
      thread_id: thread.id,
      contact_id: params.contactId || null,
      direction: "outbound",
      sender_type: "ai",
      from_email: domain.from_email,
      to_email: cleanEmail,
      subject,
      body_html: bodyHtml,
      body_text: bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      external_message_id: sendResult.externalMessageId || null,
      delivery_status: "sent",
      created_at: nowIso,
    });
  }

  return { sent: true };
}

/**
 * Generates and persists the 24h AI Daily Email Digest for a tenant.
 * Optionally delivers a compact summary via the tenant's active WhatsApp session.
 */
export async function generateDailyEmailDigestForTenant(
  admin: SupabaseClient,
  tenantId: string
): Promise<{
  ok: boolean;
  digest?: Record<string, unknown>;
  error?: string;
}> {
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const digestDate = new Date().toISOString().slice(0, 10);

  const [{ data: inboundMsgs }, { data: domain }, { data: tenant }] = await Promise.all([
    admin
      .from("email_messages")
      .select("id, from_email, subject, body_text, created_at")
      .eq("tenant_id", tenantId)
      .eq("direction", "inbound")
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("email_domains")
      .select("daily_digest_send_whatsapp, from_name")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin.from("tenants").select("nome").eq("id", tenantId).maybeSingle(),
  ]);

  const msgs = inboundMsgs || [];
  const totalReceived = msgs.length;

  let hotLeadsCount = 0;
  let urgentCount = 0;
  let complaintsCount = 0;
  const highlights: string[] = [];
  const recommendedActions: string[] = [];

  for (const m of msgs) {
    const txt = `${m.subject || ""} ${m.body_text || ""}`.toLowerCase();
    if (/pre[çc]o|or[çc]amento|comprar|fechar|proposta|valor|contratar/.test(txt)) {
      hotLeadsCount += 1;
      if (highlights.length < 5) {
        highlights.push(`Oportunidade: ${m.from_email} — ${m.subject}`);
      }
    }
    if (/urgente|hoje|agora|prazo|imediato|ajuda/.test(txt)) {
      urgentCount += 1;
    }
    if (/reclama|erro|problema|cancelar|reembolso|insatisfeito|nao funciona|não funciona/.test(txt)) {
      complaintsCount += 1;
      if (highlights.length < 5) {
        highlights.push(`Reclamação/Atenção: ${m.from_email} — ${m.subject}`);
      }
    }
  }

  let summaryMarkdown = "";
  if (totalReceived === 0) {
    summaryMarkdown =
      "Nenhum e-mail recebido nas últimas 24 horas. Sua caixa de entrada está em dia.";
    recommendedActions.push("Revise suas campanhas ou o formulário de Ofertas para captar novos contatos.");
  } else {
    const aiSummary = await callLlmText(
      `Você é um analista comercial da empresa "${tenant?.nome || domain?.from_name || "Flowik"}". Analise os e-mails das últimas 24h e escreva um resumo executivo curto em português do Brasil (máximo 5 linhas) destacando leads quentes, dúvidas urgentes, reclamações e as 2 principais ações recomendadas.`,
      msgs
        .slice(0, 25)
        .map((m) => `De: ${m.from_email} | Assunto: ${m.subject} | Trecho: ${(m.body_text || "").slice(0, 220)}`)
        .join("\n")
    );
    summaryMarkdown =
      aiSummary ||
      `Nas últimas 24h foram recebidos ${totalReceived} e-mail(s), sendo ${hotLeadsCount} com sinal de oportunidade comercial, ${urgentCount} urgente(s) e ${complaintsCount} reclamação(ões).`;

    if (hotLeadsCount > 0) {
      recommendedActions.push(`Priorizar resposta para ${hotLeadsCount} lead(s) com intenção comercial.`);
    }
    if (complaintsCount > 0) {
      recommendedActions.push(`Tratar imediatamente ${complaintsCount} possível(is) reclamação(ões).`);
    }
    if (recommendedActions.length === 0) {
      recommendedActions.push("Revisar as threads pendentes na aba Caixa de Entrada.");
    }
  }

  let sentWhatsapp = false;
  if (domain?.daily_digest_send_whatsapp && totalReceived > 0 && process.env.NODE_ENV !== "test") {
    const { data: waSession } = await admin
      .from("whatsapp_sessions")
      .select("session_name, waha_session_name, numero")
      .eq("tenant_id", tenantId)
      .or("connection_status.eq.connected,status.eq.WORKING")
      .order("atualizado_em", { ascending: false })
      .limit(1)
      .maybeSingle();

    const phone = String(waSession?.numero || "").replace(/\D/g, "");
    const sessionName = waSession?.waha_session_name || waSession?.session_name || "";
    if (sessionName && phone.length >= 10) {
      try {
        const cfg = getWahaRuntimeConfig();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          ...buildCfAccessHeaders(cfg),
        };
        if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;
        const text = `Resumo Diário de E-mails (${digestDate})\nRecebidos: ${totalReceived} | Quentes: ${hotLeadsCount} | Urgentes: ${urgentCount} | Reclamações: ${complaintsCount}\n\n${summaryMarkdown.slice(0, 800)}`;
        const res = await fetch(`${cfg.baseUrl}/api/sendText`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            session: sessionName,
            chatId: resolveWahaOutboundChatId(null, phone),
            text,
          }),
          signal: AbortSignal.timeout(10000),
        });
        sentWhatsapp = res.ok;
      } catch {
        sentWhatsapp = false;
      }
    }
  }

  const { data: saved, error } = await admin
    .from("email_daily_digests")
    .upsert(
      {
        tenant_id: tenantId,
        digest_date: digestDate,
        total_received: totalReceived,
        hot_leads_count: hotLeadsCount,
        urgent_count: urgentCount,
        complaints_count: complaintsCount,
        summary_markdown: summaryMarkdown,
        highlights,
        recommended_actions: recommendedActions,
        sent_whatsapp: sentWhatsapp,
      },
      { onConflict: "tenant_id,digest_date" }
    )
    .select("*")
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, digest: saved as Record<string, unknown> };
}
