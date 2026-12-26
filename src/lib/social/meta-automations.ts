import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";

export type SocialRuleType =
  | "comment_to_dm"
  | "comment_auto_reply"
  | "live_keyword_dm"
  | "new_follower_dm"
  | "social_inbox_ai"
  | "birthday_reminder";

export interface MetaCommentEvent {
  platform: "instagram" | "facebook";
  commentId: string;
  postId: string | null;
  authorId: string | null;
  authorName: string | null;
  text: string;
  postCaption: string | null;
  isLiveComment?: boolean;
}

export interface MetaDirectMessageEvent {
  platform: "instagram" | "facebook";
  senderId: string;
  messageId: string;
  text: string;
  timestamp: string;
}

export interface MetaFollowerEvent {
  platform: "instagram" | "facebook";
  followerId: string;
  followerName: string | null;
  eventId: string;
  timestamp: string;
}

export interface SocialAutomationRuleRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  nome: string;
  plataforma: "instagram" | "facebook" | "whatsapp" | "all";
  tipo: SocialRuleType;
  ativo: boolean;
  palavras_chave: string[] | null;
  escopo_posts: "all" | "specific";
  post_ids: string[] | null;
  prompt_ia: string | null;
  tom_de_voz: string | null;
  mensagem_template: string | null;
  cupom_oferta: string | null;
  canal_aniversario: "whatsapp" | "instagram" | "facebook" | null;
  horario_envio: string | null;
  link_url?: string | null;
  link_label?: string | null;
  mensagens_picadas?: boolean | null;
  usar_ia?: boolean | null;
}

function normalizeMatchText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Appends a configured link cleanly to a social message if not already present.
 */
export function appendConfiguredLink(
  text: string,
  linkUrl?: string | null,
  linkLabel?: string | null
): string {
  const base = String(text || "").trim();
  const url = String(linkUrl || "").trim();
  if (!url) return base;
  if (base.includes(url)) return base;
  const label = String(linkLabel || "").trim();
  const linkLine = label ? `${label}: ${url}` : url;
  return base ? `${base}\n\n${linkLine}` : linkLine;
}

/**
 * Splits a social reply into sequential chat bubbles when mensagens_picadas is enabled.
 */
export function splitSocialMessages(text: string, splitEnabled: boolean): string[] {
  const clean = String(text || "").trim();
  if (!clean) return [];
  if (!splitEnabled) return [clean];

  const byParagraph = clean
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (byParagraph.length > 1) return byParagraph.slice(0, 6);

  const byLine = clean
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (byLine.length > 1) return byLine.slice(0, 6);

  // Split long single sentence blocks into up to 3 readable bubbles without breaking URLs
  const sentences = clean
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.length > 1 ? sentences.slice(0, 4) : [clean];
}

/**
 * Extracts comment webhook events from Instagram Graph API and Facebook Page feed/live webhooks.
 */
export function extractMetaCommentEvents(
  channel: "instagram_direct" | "facebook_messenger",
  payload: Record<string, unknown>
): MetaCommentEvent[] {
  const events: MetaCommentEvent[] = [];
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const rawEntry of entries) {
    const entry = (rawEntry ?? {}) as Record<string, unknown>;
    const changes = Array.isArray(entry.changes) ? entry.changes : [];

    for (const rawChange of changes) {
      const change = (rawChange ?? {}) as Record<string, unknown>;
      const field = String(change.field || "");
      const value = (change.value ?? {}) as Record<string, unknown>;

      // Instagram comment and live_comments webhooks
      if (
        channel === "instagram_direct" &&
        (field === "comments" || field === "live_comments")
      ) {
        const commentId = typeof value.id === "string" ? value.id : "";
        const text = typeof value.text === "string" ? value.text : "";
        if (!commentId || !text) continue;
        const from = (value.from ?? {}) as Record<string, unknown>;
        const media = (value.media ?? {}) as Record<string, unknown>;
        const postId =
          typeof media.id === "string"
            ? media.id
            : typeof value.media_id === "string"
              ? value.media_id
              : null;
        events.push({
          platform: "instagram",
          commentId,
          postId,
          authorId: typeof from.id === "string" ? from.id : null,
          authorName:
            typeof from.username === "string"
              ? from.username
              : typeof from.name === "string"
                ? from.name
                : null,
          text,
          postCaption: typeof media.caption === "string" ? media.caption : null,
          isLiveComment: field === "live_comments",
        });
      }

      // Facebook Page feed & live video comment webhooks
      if (
        channel === "facebook_messenger" &&
        (field === "feed" || field === "live_videos") &&
        (field === "live_videos" ||
          (String(value.item || "") === "comment" &&
            String(value.verb || "add") === "add"))
      ) {
        const commentId =
          typeof value.comment_id === "string"
            ? value.comment_id
            : typeof value.id === "string"
              ? value.id
              : "";
        const text =
          typeof value.message === "string"
            ? value.message
            : typeof value.text === "string"
              ? value.text
              : "";
        if (!commentId || !text) continue;
        const from = (value.from ?? {}) as Record<string, unknown>;
        const isLive =
          field === "live_videos" ||
          Boolean(value.video_id) ||
          Boolean(value.is_live) ||
          String(value.broadcast_status || "").toUpperCase() === "LIVE";
        events.push({
          platform: "facebook",
          commentId,
          postId:
            typeof value.post_id === "string"
              ? value.post_id
              : typeof value.video_id === "string"
                ? value.video_id
                : null,
          authorId: typeof from.id === "string" ? from.id : null,
          authorName: typeof from.name === "string" ? from.name : null,
          text,
          postCaption: null,
          isLiveComment: isLive,
        });
      }
    }
  }

  return events;
}

/**
 * Extracts inbound Direct / Messenger messages (ignoring echo messages).
 */
export function extractMetaDirectMessages(
  channel: "instagram_direct" | "facebook_messenger",
  payload: Record<string, unknown>
): MetaDirectMessageEvent[] {
  const platform: "instagram" | "facebook" =
    channel === "instagram_direct" ? "instagram" : "facebook";
  const events: MetaDirectMessageEvent[] = [];
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const rawEntry of entries) {
    const entry = (rawEntry ?? {}) as Record<string, unknown>;
    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const rawItem of messaging) {
      const item = (rawItem ?? {}) as Record<string, unknown>;
      const message = (item.message ?? null) as Record<string, unknown> | null;
      if (!message || message.is_echo) continue;
      const text = typeof message.text === "string" ? message.text.trim() : "";
      if (!text) continue;
      const sender = (item.sender ?? {}) as Record<string, unknown>;
      const senderId = typeof sender.id === "string" ? sender.id.trim() : "";
      if (!senderId) continue;
      const messageId =
        typeof message.mid === "string" && message.mid.trim()
          ? message.mid.trim()
          : `${platform}-${senderId}-${String(item.timestamp || Date.now())}`;
      const tsNum = Number(item.timestamp);
      const timestamp = Number.isFinite(tsNum) && tsNum > 0
        ? new Date(tsNum < 1e12 ? tsNum * 1000 : tsNum).toISOString()
        : new Date().toISOString();

      events.push({
        platform,
        senderId,
        messageId,
        text,
        timestamp,
      });
    }
  }

  return events;
}

/**
 * Extracts new-follower events from Meta webhooks (changes[].field === follows/followers
 * or messaging[] follow referral events).
 */
export function extractMetaFollowerEvents(
  channel: "instagram_direct" | "facebook_messenger",
  payload: Record<string, unknown>
): MetaFollowerEvent[] {
  const platform: "instagram" | "facebook" =
    channel === "instagram_direct" ? "instagram" : "facebook";
  const events: MetaFollowerEvent[] = [];
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const rawEntry of entries) {
    const entry = (rawEntry ?? {}) as Record<string, unknown>;
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const rawChange of changes) {
      const change = (rawChange ?? {}) as Record<string, unknown>;
      const field = String(change.field || "").toLowerCase();
      if (field !== "follows" && field !== "followers" && field !== "new_follower") continue;
      const value = (change.value ?? {}) as Record<string, unknown>;
      const followerId = String(
        value.follower_id ||
          value.user_id ||
          (value.from as Record<string, unknown> | undefined)?.id ||
          value.id ||
          ""
      ).trim();
      if (!followerId) continue;
      const from = (value.from ?? {}) as Record<string, unknown>;
      const followerName =
        typeof from.username === "string"
          ? from.username
          : typeof from.name === "string"
            ? from.name
            : typeof value.username === "string"
              ? value.username
              : typeof value.name === "string"
                ? value.name
                : null;
      const eventId = `follow:${platform}:${followerId}:${String(value.id || value.created_time || "")}`;
      events.push({
        platform,
        followerId,
        followerName,
        eventId,
        timestamp: new Date().toISOString(),
      });
    }

    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const rawItem of messaging) {
      const item = (rawItem ?? {}) as Record<string, unknown>;
      const optin = (item.optin ?? null) as Record<string, unknown> | null;
      const postback = (item.postback ?? null) as Record<string, unknown> | null;
      const refStr = String(
        optin?.type || postback?.payload || ""
      ).toLowerCase();
      if (!refStr.includes("follow")) continue;
      const sender = (item.sender ?? {}) as Record<string, unknown>;
      const followerId = typeof sender.id === "string" ? sender.id.trim() : "";
      if (!followerId) continue;
      events.push({
        platform,
        followerId,
        followerName: null,
        eventId: `follow-msg:${platform}:${followerId}:${String(item.timestamp || "")}`,
        timestamp: new Date().toISOString(),
      });
    }
  }

  return events;
}

/**
 * Evaluates whether a Social Automation rule matches an incoming Meta comment event.
 */
export function matchesSocialRule(
  rule: Pick<
    SocialAutomationRuleRow,
    "ativo" | "plataforma" | "tipo" | "escopo_posts" | "post_ids" | "palavras_chave"
  >,
  event: MetaCommentEvent
): boolean {
  if (!rule.ativo) return false;
  if (
    rule.tipo !== "comment_to_dm" &&
    rule.tipo !== "comment_auto_reply" &&
    rule.tipo !== "live_keyword_dm"
  ) {
    return false;
  }
  if (rule.tipo === "live_keyword_dm" && !event.isLiveComment) return false;
  if (rule.plataforma !== "all" && rule.plataforma !== event.platform) return false;

  if (rule.escopo_posts === "specific") {
    const allowedPosts = (rule.post_ids || []).map((id) => id.trim()).filter(Boolean);
    if (allowedPosts.length === 0 || !event.postId) return false;
    if (!allowedPosts.includes(event.postId)) return false;
  }

  const keywords = (rule.palavras_chave || []).map(normalizeMatchText).filter(Boolean);
  if (keywords.length > 0) {
    const normalizedText = normalizeMatchText(event.text);
    const hit = keywords.some((kw) => normalizedText.includes(kw));
    if (!hit) return false;
  }

  return true;
}

async function callConfiguredLlm(systemPrompt: string, userPrompt: string): Promise<string | null> {
  if (process.env.NODE_ENV === "test") return null;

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
      // fallback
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
      // fallback
    }
  }

  return null;
}

async function buildSocialRuleReply(params: {
  tenantName: string;
  rule: SocialAutomationRuleRow;
  platform: "instagram" | "facebook";
  authorName: string | null;
  triggerText: string;
  contextLabel: string;
  postCaption?: string | null;
}): Promise<string> {
  const firstName = params.authorName ? params.authorName.split(/\s+/)[0] : "";
  const defaultTemplate = (params.rule.mensagem_template || "").trim();
  const baseTemplate = defaultTemplate
    ? defaultTemplate.replace(/\{nome\}/gi, firstName || "você")
    : params.rule.tipo === "new_follower_dm"
      ? `Olá${firstName ? `, ${firstName}` : ""}! Obrigado por seguir a ${params.tenantName}. Como podemos te ajudar hoje?`
      : params.rule.tipo === "live_keyword_dm"
        ? `Olá${firstName ? `, ${firstName}` : ""}! Vi seu comentário na live e te enviei o que você pediu por aqui.`
        : params.rule.tipo === "social_inbox_ai"
          ? `Olá${firstName ? `, ${firstName}` : ""}! Recebemos sua mensagem e já vou te ajudar.`
          : params.rule.tipo === "comment_to_dm"
            ? `Olá${firstName ? `, ${firstName}` : ""}! Vi seu comentário sobre "${params.triggerText.slice(0, 60)}" e te chamei aqui para te enviar todos os detalhes.`
            : `Obrigado pelo comentário${firstName ? `, ${firstName}` : ""}! Acabamos de te ajudar por aqui.`;

  let finalText = baseTemplate;
  const shouldUseAi = params.rule.usar_ia !== false;

  if (shouldUseAi) {
    const systemPrompt = [
      `Você é o assistente de redes sociais da empresa "${params.tenantName}".`,
      params.rule.tipo === "comment_auto_reply"
        ? "Escreva uma resposta pública curta (até 2 frases) ao comentário no post mantendo o contexto."
        : "Escreva uma mensagem direta acolhedora e objetiva (até 3 frases).",
      params.rule.mensagens_picadas
        ? "Separe ideias em parágrafos curtos (linha em branco) para serem enviadas em mensagens picadas."
        : "",
      `Tom de voz: ${params.rule.tom_de_voz || "Amigável e consultivo"}.`,
      params.rule.prompt_ia ? `Instruções específicas: ${params.rule.prompt_ia.slice(0, 500)}` : "",
      defaultTemplate ? `Use como base a mensagem configurada: "${defaultTemplate}"` : "",
      "Idioma: português do Brasil. Não invente preços ou promessas não informadas.",
    ]
      .filter(Boolean)
      .join("\n");

    const userPrompt = [
      `Rede: ${params.platform}`,
      `Origem: ${params.contextLabel}`,
      `Autor: ${params.authorName || "usuário"}`,
      params.postCaption ? `Legenda: ${params.postCaption.slice(0, 300)}` : "",
      `Mensagem/Comentário: ${params.triggerText}`,
    ]
      .filter(Boolean)
      .join("\n");

    const generated = await callConfiguredLlm(systemPrompt, userPrompt);
    if (generated) finalText = generated;
  }

  return appendConfiguredLink(finalText, params.rule.link_url, params.rule.link_label);
}

/**
 * Ensures a contact row exists in public.contacts for Instagram/Facebook users and
 * logs every inbound/outbound message into public.messages tagged with channel & origin
 * so everything is visible in /crm/inbox.
 */
export async function upsertSocialContactAndLogMessage(params: {
  admin: SupabaseClient;
  tenantId: string;
  platform: "instagram" | "facebook";
  externalUserId: string;
  authorName?: string | null;
  direcao: "in" | "out";
  remetente: "lead" | "ia" | "humano";
  conteudo: string;
  origemEvento: string;
  externalMessageId?: string | null;
  timestamp?: string;
}): Promise<{ contactId: string | null; iaPausada: boolean }> {
  const {
    admin,
    tenantId,
    platform,
    externalUserId,
    authorName,
    direcao,
    remetente,
    conteudo,
    origemEvento,
    externalMessageId,
    timestamp,
  } = params;

  const prefix = platform === "instagram" ? "ig" : "fb";
  const chatId = `${prefix}:${externalUserId}`;
  const nowIso = timestamp || new Date().toISOString();

  const { data: existing } = await admin
    .from("contacts")
    .select("id, nome, ia_pausada, nao_lidas")
    .eq("tenant_id", tenantId)
    .eq("chat_id", chatId)
    .maybeSingle();

  let contactId: string | null = existing?.id ?? null;
  const iaPausada = Boolean(existing?.ia_pausada);

  if (!contactId) {
    const displayName =
      authorName?.trim() ||
      `${platform === "instagram" ? "Instagram" : "Facebook"} ${externalUserId.slice(-6)}`;
    const { data: created } = await admin
      .from("contacts")
      .insert({
        tenant_id: tenantId,
        chat_id: chatId,
        canal: platform,
        nome: displayName,
        ultima_msg_em: nowIso,
        ultima_msg_preview: conteudo.slice(0, 120),
        nao_lidas: direcao === "in" ? 1 : 0,
      })
      .select("id")
      .maybeSingle();
    contactId = created?.id ?? null;
  } else {
    const patch: Record<string, unknown> = {
      canal: platform,
      ultima_msg_em: nowIso,
      ultima_msg_preview: conteudo.slice(0, 120),
    };
    if (direcao === "in") {
      patch.nao_lidas = Number(existing?.nao_lidas || 0) + 1;
    }
    if (authorName?.trim() && (!existing?.nome || existing.nome.startsWith("Instagram ") || existing.nome.startsWith("Facebook "))) {
      patch.nome = authorName.trim();
    }
    await admin
      .from("contacts")
      .update(patch)
      .eq("id", contactId)
      .eq("tenant_id", tenantId);
  }

  if (contactId) {
    await admin.from("messages").insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao,
      remetente,
      tipo: "texto",
      conteudo,
      canal: platform,
      origem_evento: origemEvento,
      external_id: externalMessageId || null,
      enviada_em: nowIso,
    });
  }

  return { contactId, iaPausada };
}

function getGraphContext(
  integration: {
    channel: "instagram_direct" | "facebook_messenger";
    public_config?: Record<string, unknown> | null;
  },
  secrets: Record<string, string>
) {
  const token =
    integration.channel === "instagram_direct"
      ? secrets.accessToken || ""
      : secrets.pageAccessToken || secrets.accessToken || "";
  const accountId = String(
    integration.public_config?.igAccountId || integration.public_config?.pageId || "me"
  ).trim();
  const graphHost =
    integration.channel === "instagram_direct" &&
    integration.public_config?.apiHost === "graph.instagram.com"
      ? "https://graph.instagram.com"
      : "https://graph.facebook.com";
  return { token, accountId, graphHost };
}

async function sendMetaDmChunks(params: {
  graphHost: string;
  accountId: string;
  token: string;
  recipient: { id?: string; comment_id?: string };
  chunks: string[];
}): Promise<{ ok: boolean; sentChunks: string[]; errorMessage: string | null }> {
  const sentChunks: string[] = [];
  if (!params.token) {
    return { ok: false, sentChunks, errorMessage: "Token da Meta ausente para envio automático." };
  }
  if (process.env.NODE_ENV === "test") {
    return { ok: true, sentChunks: params.chunks, errorMessage: null };
  }

  for (let i = 0; i < params.chunks.length; i += 1) {
    const chunk = params.chunks[i];
    const url = `${params.graphHost}/v21.0/${encodeURIComponent(params.accountId)}/messages`;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          recipient: params.recipient,
          message: { text: chunk },
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        return {
          ok: sentChunks.length > 0,
          sentChunks,
          errorMessage: `Meta Graph API DM HTTP ${res.status}`,
        };
      }
      sentChunks.push(chunk);
      // Small delay for natural sequential delivery when sending split messages
      if (i < params.chunks.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 650));
      }
    } catch (err) {
      return {
        ok: sentChunks.length > 0,
        sentChunks,
        errorMessage: err instanceof Error ? err.message : "Erro ao chamar Meta Graph API.",
      };
    }
  }

  return { ok: true, sentChunks, errorMessage: null };
}

/**
 * Processes incoming Meta comment webhooks (Instagram / Facebook / Lives) and dispatches
 * automatic public replies or comment-to-DM messages strictly scoped to the tenant.
 * Mirrors DM conversations into public.contacts + public.messages so they show in /crm/inbox.
 */
export async function processMetaCommentWebhook(params: {
  admin: SupabaseClient;
  integration: {
    id: string;
    organization_id: string;
    tenant_id: string | null;
    channel: "instagram_direct" | "facebook_messenger";
    public_config?: Record<string, unknown> | null;
  };
  secrets: Record<string, string>;
  payload: Record<string, unknown>;
}): Promise<{ commentsProcessed: number; actionsSent: number }> {
  const { admin, integration, secrets, payload } = params;
  if (!integration.tenant_id) return { commentsProcessed: 0, actionsSent: 0 };

  const events = extractMetaCommentEvents(integration.channel, payload);
  if (events.length === 0) return { commentsProcessed: 0, actionsSent: 0 };

  const [{ data: rulesData }, { data: tenantRow }] = await Promise.all([
    admin
      .from("social_automation_rules")
      .select("*")
      .eq("tenant_id", integration.tenant_id)
      .eq("ativo", true)
      .in("tipo", ["comment_to_dm", "comment_auto_reply", "live_keyword_dm"]),
    admin.from("tenants").select("nome").eq("id", integration.tenant_id).maybeSingle(),
  ]);

  const rules = (rulesData || []) as SocialAutomationRuleRow[];
  if (rules.length === 0) return { commentsProcessed: events.length, actionsSent: 0 };

  const { token, accountId, graphHost } = getGraphContext(integration, secrets);
  let actionsSent = 0;

  for (const event of events) {
    for (const rule of rules) {
      if (!matchesSocialRule(rule, event)) continue;

      const externalKey = `${event.platform}:${event.commentId}:${rule.tipo}`;
      const { data: existingLog } = await admin
        .from("social_automation_logs")
        .select("id")
        .eq("tenant_id", integration.tenant_id)
        .eq("rule_id", rule.id)
        .eq("external_id", externalKey)
        .maybeSingle();
      if (existingLog?.id) continue;

      const originLabel = event.isLiveComment
        ? event.platform === "instagram"
          ? "live_instagram"
          : "live_facebook"
        : "comentario";

      const aiReply = await buildSocialRuleReply({
        tenantName: tenantRow?.nome || "nossa empresa",
        rule,
        platform: event.platform,
        authorName: event.authorName,
        triggerText: event.text,
        contextLabel: originLabel,
        postCaption: event.postCaption,
      });

      let status: "sent" | "failed" | "skipped" = "skipped";
      let errorMessage: string | null = null;
      let sentChunks: string[] = [];

      if (rule.tipo === "comment_auto_reply") {
        if (!token) {
          status = "failed";
          errorMessage = "Token da Meta ausente para envio automático.";
        } else if (process.env.NODE_ENV === "test") {
          status = "sent";
          sentChunks = [aiReply];
        } else {
          try {
            const url = `${graphHost}/v21.0/${encodeURIComponent(event.commentId)}/replies`;
            const res = await fetch(url, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ message: aiReply }),
              signal: AbortSignal.timeout(10000),
            });
            if (res.ok) {
              status = "sent";
              sentChunks = [aiReply];
            } else {
              status = "failed";
              errorMessage = event.isLiveComment
                ? `Comentários de Live aceitam resposta privada via Direct (HTTP ${res.status}).`
                : `Meta Graph API HTTP ${res.status}`;
            }
          } catch (err) {
            status = "failed";
            errorMessage = err instanceof Error ? err.message : "Erro ao chamar Meta Graph API.";
          }
        }
      } else {
        const chunks = splitSocialMessages(aiReply, Boolean(rule.mensagens_picadas));
        const sendRes = await sendMetaDmChunks({
          graphHost,
          accountId,
          token,
          recipient: { comment_id: event.commentId },
          chunks,
        });
        status = sendRes.ok ? "sent" : "failed";
        errorMessage = sendRes.errorMessage;
        sentChunks = sendRes.sentChunks;

        // Mirror trigger comment & sent DM(s) into unified Inbox tagged with channel
        if (event.authorId) {
          await upsertSocialContactAndLogMessage({
            admin,
            tenantId: integration.tenant_id,
            platform: event.platform,
            externalUserId: event.authorId,
            authorName: event.authorName,
            direcao: "in",
            remetente: "lead",
            conteudo: event.text,
            origemEvento: originLabel,
            externalMessageId: `${externalKey}:in`,
          });

          for (let i = 0; i < sentChunks.length; i += 1) {
            await upsertSocialContactAndLogMessage({
              admin,
              tenantId: integration.tenant_id,
              platform: event.platform,
              externalUserId: event.authorId,
              authorName: event.authorName,
              direcao: "out",
              remetente: "ia",
              conteudo: sentChunks[i],
              origemEvento: originLabel,
              externalMessageId: `${externalKey}:out:${i}`,
            });
          }
        }
      }

      if (status === "sent") actionsSent += 1;

      await admin.from("social_automation_logs").insert({
        tenant_id: integration.tenant_id,
        rule_id: rule.id,
        plataforma: event.platform,
        tipo: rule.tipo,
        external_id: externalKey,
        author_name: event.authorName,
        trigger_text: event.text.slice(0, 400),
        ai_reply: (sentChunks.join("\n\n") || aiReply).slice(0, 1000),
        status,
        error_message: errorMessage,
      });
    }
  }

  return { commentsProcessed: events.length, actionsSent };
}

/**
 * Processes inbound Instagram Direct / Facebook Messenger messages:
 * 1) Always persists inbound messages into public.contacts + public.messages for /crm/inbox.
 * 2) When IA is not paused on the contact and an active social_inbox_ai rule matches,
 *    replies automatically (with configurable link and split messages) and mirrors into Inbox.
 */
export async function processMetaDirectMessageWebhook(params: {
  admin: SupabaseClient;
  integration: {
    id: string;
    organization_id: string;
    tenant_id: string | null;
    channel: "instagram_direct" | "facebook_messenger";
    public_config?: Record<string, unknown> | null;
  };
  secrets: Record<string, string>;
  payload: Record<string, unknown>;
}): Promise<{ messagesProcessed: number; repliesSent: number }> {
  const { admin, integration, secrets, payload } = params;
  if (!integration.tenant_id) return { messagesProcessed: 0, repliesSent: 0 };

  const events = extractMetaDirectMessages(integration.channel, payload);
  if (events.length === 0) return { messagesProcessed: 0, repliesSent: 0 };

  const [{ data: rulesData }, { data: tenantRow }] = await Promise.all([
    admin
      .from("social_automation_rules")
      .select("*")
      .eq("tenant_id", integration.tenant_id)
      .eq("ativo", true)
      .eq("tipo", "social_inbox_ai"),
    admin.from("tenants").select("nome").eq("id", integration.tenant_id).maybeSingle(),
  ]);

  const rules = (rulesData || []) as SocialAutomationRuleRow[];
  const { token, accountId, graphHost } = getGraphContext(integration, secrets);

  let repliesSent = 0;

  for (const event of events) {
    const originEvento =
      event.platform === "instagram" ? "instagram_direct" : "facebook_messenger";

    const { iaPausada } = await upsertSocialContactAndLogMessage({
      admin,
      tenantId: integration.tenant_id,
      platform: event.platform,
      externalUserId: event.senderId,
      direcao: "in",
      remetente: "lead",
      conteudo: event.text,
      origemEvento: originEvento,
      externalMessageId: event.messageId,
      timestamp: event.timestamp,
    });

    if (iaPausada) continue;

    const matchingRule = rules.find(
      (r) => r.plataforma === "all" || r.plataforma === event.platform
    );
    if (!matchingRule) continue;

    const externalKey = `dm:${event.platform}:${event.messageId}`;
    const { data: existingLog } = await admin
      .from("social_automation_logs")
      .select("id")
      .eq("tenant_id", integration.tenant_id)
      .eq("rule_id", matchingRule.id)
      .eq("external_id", externalKey)
      .maybeSingle();
    if (existingLog?.id) continue;

    const replyText = await buildSocialRuleReply({
      tenantName: tenantRow?.nome || "nossa empresa",
      rule: matchingRule,
      platform: event.platform,
      authorName: null,
      triggerText: event.text,
      contextLabel: originEvento,
    });

    const chunks = splitSocialMessages(replyText, Boolean(matchingRule.mensagens_picadas));
    const sendRes = await sendMetaDmChunks({
      graphHost,
      accountId,
      token,
      recipient: { id: event.senderId },
      chunks,
    });

    for (let i = 0; i < sendRes.sentChunks.length; i += 1) {
      await upsertSocialContactAndLogMessage({
        admin,
        tenantId: integration.tenant_id,
        platform: event.platform,
        externalUserId: event.senderId,
        direcao: "out",
        remetente: "ia",
        conteudo: sendRes.sentChunks[i],
        origemEvento: originEvento,
        externalMessageId: `${externalKey}:out:${i}`,
      });
    }

    if (sendRes.ok) repliesSent += 1;

    await admin.from("social_automation_logs").insert({
      tenant_id: integration.tenant_id,
      rule_id: matchingRule.id,
      plataforma: event.platform,
      tipo: "social_inbox_ai",
      external_id: externalKey,
      author_name: event.senderId,
      trigger_text: event.text.slice(0, 400),
      ai_reply: (sendRes.sentChunks.join("\n\n") || replyText).slice(0, 1000),
      status: sendRes.ok ? "sent" : "failed",
      error_message: sendRes.errorMessage,
    });
  }

  return { messagesProcessed: events.length, repliesSent };
}

/**
 * Processes new-follower events and sends automated welcome DMs tagged into /crm/inbox.
 */
export async function processMetaFollowerWebhook(params: {
  admin: SupabaseClient;
  integration: {
    id: string;
    organization_id: string;
    tenant_id: string | null;
    channel: "instagram_direct" | "facebook_messenger";
    public_config?: Record<string, unknown> | null;
  };
  secrets: Record<string, string>;
  payload: Record<string, unknown>;
}): Promise<{ followersProcessed: number; actionsSent: number }> {
  const { admin, integration, secrets, payload } = params;
  if (!integration.tenant_id) return { followersProcessed: 0, actionsSent: 0 };

  const events = extractMetaFollowerEvents(integration.channel, payload);
  if (events.length === 0) return { followersProcessed: 0, actionsSent: 0 };

  const [{ data: rulesData }, { data: tenantRow }] = await Promise.all([
    admin
      .from("social_automation_rules")
      .select("*")
      .eq("tenant_id", integration.tenant_id)
      .eq("ativo", true)
      .eq("tipo", "new_follower_dm"),
    admin.from("tenants").select("nome").eq("id", integration.tenant_id).maybeSingle(),
  ]);

  const rules = (rulesData || []) as SocialAutomationRuleRow[];
  if (rules.length === 0) return { followersProcessed: events.length, actionsSent: 0 };

  const { token, accountId, graphHost } = getGraphContext(integration, secrets);
  let actionsSent = 0;

  for (const event of events) {
    for (const rule of rules) {
      if (rule.plataforma !== "all" && rule.plataforma !== event.platform) continue;

      const { data: existingLog } = await admin
        .from("social_automation_logs")
        .select("id")
        .eq("tenant_id", integration.tenant_id)
        .eq("rule_id", rule.id)
        .eq("external_id", event.eventId)
        .maybeSingle();
      if (existingLog?.id) continue;

      const welcomeText = await buildSocialRuleReply({
        tenantName: tenantRow?.nome || "nossa empresa",
        rule,
        platform: event.platform,
        authorName: event.followerName,
        triggerText: "Começou a seguir o perfil",
        contextLabel: "novo_seguidor",
      });

      const chunks = splitSocialMessages(welcomeText, Boolean(rule.mensagens_picadas));
      const sendRes = await sendMetaDmChunks({
        graphHost,
        accountId,
        token,
        recipient: { id: event.followerId },
        chunks,
      });

      for (let i = 0; i < sendRes.sentChunks.length; i += 1) {
        await upsertSocialContactAndLogMessage({
          admin,
          tenantId: integration.tenant_id,
          platform: event.platform,
          externalUserId: event.followerId,
          authorName: event.followerName,
          direcao: "out",
          remetente: "ia",
          conteudo: sendRes.sentChunks[i],
          origemEvento: "novo_seguidor",
          externalMessageId: `${event.eventId}:out:${i}`,
        });
      }

      if (sendRes.ok) actionsSent += 1;

      await admin.from("social_automation_logs").insert({
        tenant_id: integration.tenant_id,
        rule_id: rule.id,
        plataforma: event.platform,
        tipo: "new_follower_dm",
        external_id: event.eventId,
        author_name: event.followerName || event.followerId,
        trigger_text: "Novo seguidor",
        ai_reply: (sendRes.sentChunks.join("\n\n") || welcomeText).slice(0, 1000),
        status: sendRes.ok ? "sent" : "failed",
        error_message: sendRes.errorMessage,
      });
    }
  }

  return { followersProcessed: events.length, actionsSent };
}
