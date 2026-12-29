import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";

export interface OfferAutoOutreachInput {
  admin: SupabaseClient;
  offer: {
    id: string;
    tenant_id: string;
    nome: string;
    auto_ai_outreach_enabled?: boolean | null;
    auto_ai_outreach_stage_id?: string | null;
    auto_ai_outreach_prompt?: string | null;
  };
  sessionId: string;
  alreadySentAt?: string | null;
  matchedStageId: string | null;
  leadNome: string | null;
  leadEmail: string | null;
  leadTelefone: string | null;
  campaign: string | null;
  adId: string | null;
}

export interface OfferAutoOutreachResult {
  triggered: boolean;
  status: string;
  contactId?: string | null;
}

function normalizePhoneDigits(phone: string | null | undefined): string {
  return String(phone || "").replace(/\D/g, "");
}

async function generateOutreachMessage(params: {
  tenantName: string;
  agentName: string;
  agentPrompt: string;
  offerName: string;
  offerPrompt: string;
  leadNome: string | null;
  campaign: string | null;
}): Promise<string> {
  const firstName = params.leadNome ? params.leadNome.trim().split(/\s+/)[0] : "";
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const fallback = `${greeting} Vi que você demonstrou interesse em "${params.offerName}". Sou ${params.agentName} da ${params.tenantName}. Como posso te ajudar agora?`;

  const systemPrompt = [
    `Você é ${params.agentName}, assistente comercial da empresa "${params.tenantName}".`,
    `Escreva a PRIMEIRA mensagem curta (máximo 2 frases, português do Brasil, natural e cordial, sem emojis exagerados) para um lead que acabou de preencher o formulário da oferta "${params.offerName}".`,
    params.agentPrompt ? `Contexto da empresa/agente: ${params.agentPrompt.slice(0, 600)}` : "",
    params.offerPrompt ? `Instrução específica desta oferta: ${params.offerPrompt.slice(0, 600)}` : "",
    "Não invente preços nem descontos. Apenas acolha e faça uma pergunta aberta simples.",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Nome do lead: ${params.leadNome || "não informado"}`,
    params.campaign ? `Campanha de origem: ${params.campaign}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  if (geminiKey) {
    try {
      const model = (readServerEnv("GEMINI_MODEL") || "gemini-3.5-flash-lite").trim();
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.5, maxOutputTokens: 220 },
          }),
          signal: AbortSignal.timeout(8000),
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
          max_tokens: 220,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(8000),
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
          max_tokens: 220,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: AbortSignal.timeout(8000),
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

  return fallback;
}

/**
 * Triggers opt-in AI WhatsApp outreach for a lead captured inside an Offer funnel.
 * Strictly multi-tenant: scopes every query and write by offer.tenant_id.
 */
export async function triggerOfferAiOutreach(
  input: OfferAutoOutreachInput
): Promise<OfferAutoOutreachResult> {
  const { admin, offer } = input;
  if (!offer.auto_ai_outreach_enabled) {
    return { triggered: false, status: "disabled" };
  }
  if (input.alreadySentAt) {
    return { triggered: false, status: "already_sent" };
  }

  const digits = normalizePhoneDigits(input.leadTelefone);
  if (digits.length < 10) {
    return { triggered: false, status: "missing_phone" };
  }

  if (
    offer.auto_ai_outreach_stage_id &&
    input.matchedStageId !== offer.auto_ai_outreach_stage_id
  ) {
    return { triggered: false, status: "stage_mismatch" };
  }

  const nowIso = new Date().toISOString();
  const tenantId = offer.tenant_id;

  // Ensure contact exists inside same tenant
  let contactId: string | null = null;
  const suffix = digits.slice(-8);
  const { data: existingContacts } = await admin
    .from("contacts")
    .select("id, telefone, nome")
    .eq("tenant_id", tenantId)
    .ilike("telefone", `%${suffix}%`)
    .limit(5);

  const matchedContact = (existingContacts || []).find((c) =>
    normalizePhoneDigits(c.telefone).endsWith(digits.slice(-9))
  );

  if (matchedContact?.id) {
    contactId = matchedContact.id;
  } else {
    const normalizedBrazilPhone =
      digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    const { data: createdContact } = await admin
      .from("contacts")
      .insert({
        tenant_id: tenantId,
        nome: input.leadNome || `Lead ${offer.nome}`,
        email: input.leadEmail || null,
        telefone: normalizedBrazilPhone,
        chat_id: `${normalizedBrazilPhone}@c.us`,
        origem: "meta_ads_oferta",
        temperatura: "quente",
        tags: ["oferta", ...(input.campaign ? [`camp:${input.campaign.slice(0, 32)}`] : [])],
      })
      .select("id")
      .maybeSingle();
    contactId = createdContact?.id ?? null;
  }

  if (contactId) {
    await admin
      .from("offer_sessions")
      .update({ contact_id: contactId })
      .eq("id", input.sessionId)
      .eq("tenant_id", tenantId);
  }

  // Find active WhatsApp session for this tenant
  const { data: waSession } = await admin
    .from("whatsapp_sessions")
    .select("session_name, waha_session_name, status")
    .eq("tenant_id", tenantId)
    .in("status", ["WORKING", "connected", "ONLINE"])
    .order("atualizado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  const resolvedSessionName = String(
    (waSession as { waha_session_name?: string | null; session_name?: string | null } | null)
      ?.waha_session_name ||
      waSession?.session_name ||
      ""
  ).trim();

  if (!resolvedSessionName) {
    await admin
      .from("offer_sessions")
      .update({ auto_outreach_status: "no_whatsapp_session" })
      .eq("id", input.sessionId)
      .eq("tenant_id", tenantId);
    return { triggered: false, status: "no_whatsapp_session", contactId };
  }

  const [{ data: tenantRow }, { data: agentRows }] = await Promise.all([
    admin.from("tenants").select("nome, ia_prompt").eq("id", tenantId).maybeSingle(),
    admin
      .from("ai_agents")
      .select("id, nome, tipo, prompt, empresa_info")
      .eq("tenant_id", tenantId)
      .eq("ativo", true)
      .order("criado_em", { ascending: true }),
  ]);

  const activeAgents = (agentRows || []) as Array<{
    id: string;
    nome?: string | null;
    tipo?: string | null;
    prompt?: string | null;
    empresa_info?: Record<string, unknown> | null;
  }>;
  const agentRow =
    activeAgents.find((a) => String(a.nome || "").toLowerCase().includes("atendimento comercial")) ||
    activeAgents.find((a) => a.tipo === "atendimento") ||
    activeAgents[0] ||
    null;

  const siteFormCfg =
    agentRow?.empresa_info &&
    typeof agentRow.empresa_info === "object" &&
    (agentRow.empresa_info as Record<string, unknown>).site_form_config &&
    typeof (agentRow.empresa_info as Record<string, unknown>).site_form_config === "object"
      ? ((agentRow.empresa_info as Record<string, unknown>).site_form_config as {
          splitMessages?: boolean;
          messages?: string[];
          aiFollowupPrompt?: string;
        })
      : null;

  const firstName = input.leadNome ? input.leadNome.trim().split(/\s+/)[0] : "";
  const interpolate = (tpl: string) =>
    tpl
      .replace(/\{nome\}/gi, firstName || "tudo bem")
      .replace(/\{oferta\}/gi, offer.nome)
      .trim();

  const customBubbles = Array.isArray(siteFormCfg?.messages)
    ? siteFormCfg.messages.map((m) => interpolate(String(m || ""))).filter(Boolean)
    : [];

  let bubblesToSend: string[] = [];
  if (customBubbles.length > 0) {
    bubblesToSend = siteFormCfg?.splitMessages === false ? [customBubbles.join("\n\n")] : customBubbles;
  } else {
    const replyText = await generateOutreachMessage({
      tenantName: tenantRow?.nome || "nossa equipe",
      agentName: agentRow?.nome || "nosso assistente",
      agentPrompt: agentRow?.prompt || tenantRow?.ia_prompt || "",
      offerName: offer.nome,
      offerPrompt: siteFormCfg?.aiFollowupPrompt || offer.auto_ai_outreach_prompt || "",
      leadNome: input.leadNome,
      campaign: input.campaign,
    });
    bubblesToSend = [replyText];
  }

  if (process.env.NODE_ENV === "test") {
    await admin
      .from("offer_sessions")
      .update({ auto_outreach_sent_at: nowIso, auto_outreach_status: "sent" })
      .eq("id", input.sessionId)
      .eq("tenant_id", tenantId);
    return { triggered: true, status: "sent", contactId };
  }

  let sentCount = 0;
  let lastSentExternalId: string | null = null;
  const config = getWahaRuntimeConfig();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...buildCfAccessHeaders(config),
  };
  if (config.apiKey) headers["X-Api-Key"] = config.apiKey;

  const normalizedDigits =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const chatId = resolveWahaOutboundChatId(null, normalizedDigits);

  for (let i = 0; i < bubblesToSend.length; i++) {
    const bubble = bubblesToSend[i];
    if (!bubble) continue;
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 900));
    }
    let bubbleSent = false;
    let bubbleExtId: string | null = null;
    try {
      const res = await fetch(`${config.baseUrl}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: resolvedSessionName,
          chatId,
          text: bubble,
        }),
        signal: AbortSignal.timeout(10000),
      });
      bubbleSent = res.ok;
      if (res.ok) {
        const json = (await res.json().catch(() => null)) as { id?: string | { _serialized?: string } } | null;
        if (typeof json?.id === "string") bubbleExtId = json.id;
        else if (json?.id && typeof json.id === "object" && typeof json.id._serialized === "string") {
          bubbleExtId = json.id._serialized;
        }
        sentCount += 1;
        lastSentExternalId = bubbleExtId;
      }
    } catch {
      bubbleSent = false;
    }

    if (contactId) {
      await admin.from("messages").insert({
        tenant_id: tenantId,
        contact_id: contactId,
        direcao: "out",
        remetente: "ia",
        tipo: "texto",
        conteudo: bubble,
        external_id: bubbleExtId,
        ack_status: bubbleSent ? "sent" : "failed",
      });
    }
  }

  const sent = sentCount > 0;
  const finalStatus = sent ? "sent" : "failed";
  const previewText = bubblesToSend[bubblesToSend.length - 1] || bubblesToSend[0] || "";
  void lastSentExternalId;

  if (contactId && previewText) {
    await admin
      .from("contacts")
      .update({ ultima_msg_em: nowIso, ultima_msg_preview: previewText.slice(0, 120) })
      .eq("id", contactId)
      .eq("tenant_id", tenantId);
  }

  await admin
    .from("offer_sessions")
    .update({
      auto_outreach_sent_at: sent ? nowIso : null,
      auto_outreach_status: finalStatus,
    })
    .eq("id", input.sessionId)
    .eq("tenant_id", tenantId);

  return { triggered: sent, status: finalStatus, contactId };
}
