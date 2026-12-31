import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { extractWahaInboundMessage } from "@/lib/whatsapp/inbound-ingest";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import {
  hasRecentGreetingOrReply,
  stripDuplicateGreeting,
} from "@/lib/whatsapp/greeting-guard";
import { isSuperAdminWhatsAppSender } from "@/lib/whatsapp/super-admin-sender";
import {
  detectImplicitHandoffFromText,
  isUninformedContactOrNumber,
  isVerificationCodeOrSystemMessage,
} from "@/lib/whatsapp/inbound-safety";

export interface DirectAiFallbackResult {
  handled: boolean;
  reason?: string;
  provider?: "gemini" | "openai" | "anthropic" | "handoff_notice";
  sent?: boolean;
}

const LLM_TIMEOUT_MS = 12_000;
const WAHA_TIMEOUT_MS = 10_000;

async function callGeminiDirect(
  apiKey: string,
  systemPrompt: string,
  userMessage: string,
  inlineAudio?: { mimeType: string; data: string } | null
): Promise<string | null> {
  const model = (readServerEnv("GEMINI_MODEL") || "gemini-2.0-flash").trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const userParts: Array<Record<string, unknown>> = inlineAudio
      ? [
          {
            text: "Ouça o áudio enviado pelo cliente e responda diretamente em português do Brasil de forma natural, rápida e objetiva.",
          },
          {
            inlineData: {
              mimeType: inlineAudio.mimeType,
              data: inlineAudio.data,
            },
          },
        ]
      : [{ text: userMessage }];

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: userParts }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 500 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiDirect(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string | null> {
  const model = (readServerEnv("OPENAI_MODEL") || "gpt-4o-mini").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: 500,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || "";
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropicDirect(
  apiKey: string,
  systemPrompt: string,
  userMessage: string
): Promise<string | null> {
  const model = (readServerEnv("ANTHROPIC_MODEL") || "claude-3-5-haiku-latest").trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 500,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text =
      data.content?.find((c) => c.type === "text")?.text?.trim() || "";
    return text || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAudioAsInlineData(
  mediaUrl: string
): Promise<{ mimeType: string; data: string } | null> {
  try {
    const config = getWahaRuntimeConfig();
    const pinnedUrl = assertPinnedWahaUrl(mediaUrl, config.baseUrl);
    const headers: Record<string, string> = { ...buildCfAccessHeaders(config) };
    if (config.apiKey) headers["X-Api-Key"] = config.apiKey;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(pinnedUrl.toString(), {
        headers,
        redirect: "manual",
        signal: controller.signal,
      });
      if (res.status >= 300 && res.status < 400) return null;
      if (!res.ok) return null;
      const rawMime = (res.headers.get("content-type") || "audio/ogg").split(";")[0].trim();
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null;
      return { mimeType: rawMime || "audio/ogg", data: buf.toString("base64") };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

async function generateFallbackReply(
  systemPrompt: string,
  userMessage: string,
  inlineAudio?: { mimeType: string; data: string } | null
): Promise<{ text: string; provider: "gemini" | "openai" | "anthropic" } | null> {
  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GOOGLE_API_KEY") ||
    readServerEnv("GEMINI_API_KEY");
  if (geminiKey) {
    const text = await callGeminiDirect(geminiKey.trim(), systemPrompt, userMessage, inlineAudio);
    if (text) return { text, provider: "gemini" };
  }
  if (inlineAudio) return null;

  const openaiKey =
    readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");
  if (openaiKey) {
    const text = await callOpenAiDirect(openaiKey.trim(), systemPrompt, userMessage);
    if (text) return { text, provider: "openai" };
  }

  const anthropicKey =
    readServerEnv("LLM_ANTHROPIC_API_KEY_PRIMARY") || readServerEnv("ANTHROPIC_API_KEY");
  if (anthropicKey) {
    const text = await callAnthropicDirect(anthropicKey.trim(), systemPrompt, userMessage);
    if (text) return { text, provider: "anthropic" };
  }

  return null;
}

/**
 * Direct server-side AI reply fallback invoked automatically when n8n is unreachable,
 * returns an error, or is misconfigured. Strictly multi-tenant (scoped by tenantId).
 */
export async function runDirectAiReplyFallback(params: {
  admin: SupabaseClient;
  tenantId: string | null;
  sessionName: string;
  contactId: string | null;
  eventData: Record<string, unknown>;
}): Promise<DirectAiFallbackResult> {
  if (process.env.NODE_ENV === "test") {
    return { handled: false, reason: "test_env" };
  }
  if (!params.tenantId || !params.contactId) {
    return { handled: false, reason: "missing_tenant_or_contact" };
  }

  const extracted = extractWahaInboundMessage(params.eventData);
  if (!extracted || !extracted.conteudo) {
    return { handled: false, reason: "no_inbound_message" };
  }

  // Never auto-reply to messages sent from the Super Admin's WhatsApp number
  const isSuperSender = await isSuperAdminWhatsAppSender(params.admin, [
    extracted.chatId,
    extracted.telefone,
  ]);
  if (isSuperSender) {
    return { handled: false, reason: "super_admin_sender" };
  }

  const [{ data: tenant }, { data: contact }] = await Promise.all([
    params.admin
      .from("tenants")
      .select("id, organization_id, nome, timezone, ia_ativa, ia_prompt, business_address, google_maps_url, crm_preferences")
      .eq("id", params.tenantId)
      .maybeSingle(),
    params.admin
      .from("contacts")
      .select("id, nome, empresa, telefone, chat_id, ia_pausada, notas")
      .eq("id", params.contactId)
      .eq("tenant_id", params.tenantId)
      .maybeSingle(),
  ]);

  if (!tenant || !contact) {
    return { handled: false, reason: "tenant_or_contact_not_found" };
  }
  if (
    isUninformedContactOrNumber({
      contactName: contact.nome,
      pushName: extracted.nome,
      phone: contact.telefone || extracted.telefone,
      chatId: contact.chat_id || extracted.chatId,
    })
  ) {
    return { handled: false, reason: "uninformed_contact_blocked" };
  }
  if (isVerificationCodeOrSystemMessage(extracted.conteudo)) {
    return { handled: false, reason: "verification_code_blocked" };
  }
  if (!tenant.ia_ativa || contact.ia_pausada) {
    return { handled: false, reason: "ai_paused" };
  }

  const [{ data: agentRows }, { data: recentMsgs }] = await Promise.all([
    params.admin
      .from("ai_agents")
      .select("id, nome, personalidade, prompt, empresa_info, faq, objecoes")
      .eq("tenant_id", params.tenantId)
      .eq("ativo", true)
      .order("criado_em", { ascending: true })
      .limit(1),
    params.admin
      .from("messages")
      .select("direcao, remetente, conteudo, criado_em")
      .eq("tenant_id", params.tenantId)
      .eq("contact_id", params.contactId)
      .order("criado_em", { ascending: false })
      .limit(8),
  ]);

  const agent = agentRows?.[0] ?? null;
  const [{ data: knowledge }, { data: products }] = await Promise.all([
    agent?.id
      ? params.admin
          .from("agent_knowledge")
          .select("titulo, conteudo")
          .eq("tenant_id", params.tenantId)
          .eq("agent_id", agent.id)
          .limit(10)
      : Promise.resolve({ data: [] as Array<{ titulo: string; conteudo: string | null }> }),
    params.admin
      .from("products")
      .select("nome, preco, descricao")
      .eq("tenant_id", params.tenantId)
      .eq("ativo", true)
      .limit(15),
  ]);

  const empInfo = (
    agent?.empresa_info && typeof agent.empresa_info === "object" && !Array.isArray(agent.empresa_info)
      ? agent.empresa_info
      : {}
  ) as Record<string, unknown>;
  const prefLoc = (
    ((tenant.crm_preferences as Record<string, unknown> | null)?.business_location as Record<string, unknown>) ||
    {}
  );
  const address = String(tenant.business_address || prefLoc.address || empInfo.localizacao || "").trim();
  const mapsUrl = String(tenant.google_maps_url || prefLoc.google_maps_url || empInfo.google_maps_url || "").trim();

  const alreadyGreetedRecently = hasRecentGreetingOrReply(recentMsgs || []);

  const contextParts: string[] = [
    `Você é ${agent?.nome || "o assistente comercial"} da empresa "${tenant.nome}".`,
    "Responda em português do Brasil de forma natural, útil, objetiva e cordial, em até 3 frases.",
  ];
  if (alreadyGreetedRecently) {
    contextParts.push(
      'REGRA DE CONTINUIDADE: você já respondeu/cumprimentou este cliente recentemente. NÃO repita saudações ("Bom dia", "Boa tarde", "Boa noite", "Olá", "Oi", "Tudo bem?"). Vá direto ao ponto da resposta.'
    );
  }
  contextParts.push(
    "REGRA DE TRANSBORDO E PARADA DA IA: se você não souber responder com certeza usando as informações acima, se o cliente pedir atendimento humano, ou se identificar outro robô/assunto fora do nicho da empresa, avise brevemente que um especialista humano vai assumir e termine sua resposta exatamente com [[TRANSBORDO:motivo curto]]."
  );
  if (agent?.personalidade) contextParts.push(`Tom/Personalidade: ${agent.personalidade}`);
  if (agent?.prompt) contextParts.push(`Instruções: ${agent.prompt}`);
  else if (tenant.ia_prompt) contextParts.push(`Instruções: ${tenant.ia_prompt}`);
  if (address) contextParts.push(`Endereço da empresa: ${address}`);
  if (mapsUrl) {
    contextParts.push(
      `Link do Google Maps: ${mapsUrl} (sempre envie exatamente este link se o cliente pedir localização ou endereço).`
    );
  }
  if (knowledge && knowledge.length > 0) {
    contextParts.push(
      "Base de conhecimento:\n" +
        knowledge.map((k) => `- ${k.titulo}: ${(k.conteudo || "").slice(0, 300)}`).join("\n")
    );
  }
  if (products && products.length > 0) {
    contextParts.push(
      "Produtos/Serviços ativos:\n" +
        products
          .map((p) => `- ${p.nome}${p.preco != null ? ` (R$ ${p.preco})` : ""}: ${(p.descricao || "").slice(0, 140)}`)
          .join("\n")
    );
  }

  const historyLines = (recentMsgs || [])
    .slice()
    .reverse()
    .map((m) => `${m.direcao === "in" ? "Cliente" : "Atendente"}: ${(m.conteudo || "").slice(0, 300)}`)
    .join("\n");

  const userPrompt = historyLines
    ? `Histórico recente:\n${historyLines}\n\nNova mensagem do cliente: ${extracted.conteudo}`
    : extracted.conteudo;

  const inlineAudio =
    extracted.tipo === "audio" && extracted.mediaUrl
      ? await fetchAudioAsInlineData(extracted.mediaUrl)
      : null;

  const llmReply = await generateFallbackReply(contextParts.join("\n\n"), userPrompt, inlineAudio);

  // Never notify regular users or customers about LLM failures.
  // Alert ONLY the platform super-admin (admin.temp) via Administração (n8n_workflow_errors + security_events).
  if (!llmReply) {
    try {
      await Promise.allSettled([
        params.admin.from("n8n_workflow_errors").insert({
          workflow_id: "ai-fallback-llm",
          workflow_name: "LLM indisponível (Fallback IA)",
          execution_id: `fallback-${Date.now()}`,
          last_node: "generateFallbackReply",
          error_message: `Nenhum provedor LLM respondeu para o workspace "${tenant.nome}" (${params.tenantId}).`,
          details: {
            notify_admin_email: "admin.temp",
            tenant_id: params.tenantId,
            contact_id: params.contactId,
            severity: "critical",
          },
        }),
        params.admin.from("security_events").insert({
          event_type: "llm_unavailable_admin_alert",
          resource: "ai:fallback",
          severity: "critical",
          actor_type: "system",
          metadata: {
            notify_admin: "admin.temp",
            tenant_id: params.tenantId,
            tenant_name: tenant.nome,
            contact_id: params.contactId,
          },
        }),
      ]);
    } catch {
      // Non-fatal
    }
    return { handled: false, reason: "llm_unavailable_admin_notified" };
  }

  let rawReply = stripDuplicateGreeting(llmReply.text, alreadyGreetedRecently);
  let handoffReason = "";
  let handoffCategory: "nao_soube_responder" | "ajuda" = "nao_soube_responder";
  let shouldPauseForHandoff = false;

  const tagMatch = rawReply.match(/\[\[TRANSBORDO:([\s\S]*?)\]\]/i);
  if (tagMatch) {
    shouldPauseForHandoff = true;
    handoffReason = tagMatch[1].trim().slice(0, 280) || "A IA solicitou atendimento humano.";
    rawReply = rawReply.replace(tagMatch[0], "").trim();
  }

  const implicit = detectImplicitHandoffFromText(rawReply, extracted.conteudo);
  if (!shouldPauseForHandoff && implicit.shouldPause) {
    shouldPauseForHandoff = true;
    handoffCategory = implicit.category;
    handoffReason = implicit.reason;
  }

  const replyText =
    rawReply ||
    "Vou transferir você para um especialista da nossa equipe continuar o atendimento por aqui.";
  const provider = llmReply.provider;

  // Send via WAHA directly (resolving @lid to canonical @c.us via telefone)
  let sent = false;
  try {
    const config = getWahaRuntimeConfig();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...buildCfAccessHeaders(config),
    };
    if (config.apiKey) headers["X-Api-Key"] = config.apiKey;

    const targetChatId = resolveWahaOutboundChatId(
      contact.chat_id || extracted.chatId,
      contact.telefone || extracted.telefone
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WAHA_TIMEOUT_MS);
    try {
      const sendRes = await fetch(`${config.baseUrl}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: params.sessionName,
          chatId: targetChatId,
          text: replyText,
        }),
        signal: controller.signal,
      });
      sent = sendRes.ok;
      if (!sendRes.ok) {
        try {
          await params.admin.from("security_events").insert({
            event_type: "waha_fallback_send_failed",
            resource: "ai:fallback",
            severity: "warning",
            actor_type: "system",
            metadata: {
              tenant_id: params.tenantId,
              contact_id: params.contactId,
              status: sendRes.status,
              used_cus_jid: targetChatId.endsWith("@c.us"),
            },
          });
        } catch {
          // Non-fatal diagnostic log
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    sent = false;
  }

  // Always persist outbound message in CRM Inbox so team sees what happened
  await params.admin.from("messages").insert({
    tenant_id: params.tenantId,
    contact_id: params.contactId,
    direcao: "out",
    remetente: "ia",
    tipo: "texto",
    conteudo: replyText,
  });

  const contactUpdate: Record<string, unknown> = {
    ultima_msg_em: new Date().toISOString(),
    ultima_msg_preview: replyText.slice(0, 120),
  };
  if (shouldPauseForHandoff) {
    contactUpdate.ia_pausada = true;
    contactUpdate.notas = [
      (contact as { notas?: string | null }).notas || "",
      `[IA Transbordo ${new Date().toISOString()}] ${handoffReason}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  await params.admin
    .from("contacts")
    .update(contactUpdate)
    .eq("id", params.contactId)
    .eq("tenant_id", params.tenantId);

  if (shouldPauseForHandoff && tenant.organization_id) {
    try {
      const { data: access } = await params.admin.rpc("tenant_access_internal", {
        p_tenant: params.tenantId,
      });
      if (access !== "trial") {
        const contactDisplay = contact.nome || contact.telefone || "Lead WhatsApp";
        await params.admin.from("activities").insert({
          organization_id: tenant.organization_id,
          tenant_id: params.tenantId,
          contact_id: params.contactId,
          activity_type:
            handoffCategory === "nao_soube_responder" ? "transbordo_duvida" : "transbordo_ajuda",
          transbordo_tipo: handoffCategory,
          title:
            handoffCategory === "nao_soube_responder"
              ? `IA não soube responder — ${contactDisplay}`
              : `IA precisa de ajuda — ${contactDisplay}`,
          description: handoffReason || "A IA pausou o atendimento e solicitou intervenção humana.",
          pergunta_lead: extracted.conteudo.slice(0, 600),
          motivo_ia: handoffReason || null,
          completed: false,
        });
      }
    } catch {
      // Non-fatal: AI is already paused on the contact
    }
  }

  return { handled: true, provider, sent };
}
