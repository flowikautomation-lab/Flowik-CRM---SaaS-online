import type { SupabaseClient } from "@supabase/supabase-js";
import { readServerEnv } from "@/lib/env";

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

export interface SocialAutomationRuleRow {
  id: string;
  tenant_id: string;
  organization_id: string | null;
  nome: string;
  plataforma: "instagram" | "facebook" | "whatsapp" | "all";
  tipo: "comment_to_dm" | "comment_auto_reply" | "birthday_reminder";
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
}

function normalizeMatchText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Extracts comment webhook events from Instagram Graph API and Facebook Page feed webhooks.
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

      // Facebook Page feed comment webhook
      if (
        channel === "facebook_messenger" &&
        field === "feed" &&
        String(value.item || "") === "comment" &&
        String(value.verb || "add") === "add"
      ) {
        const commentId = typeof value.comment_id === "string" ? value.comment_id : "";
        const text = typeof value.message === "string" ? value.message : "";
        if (!commentId || !text) continue;
        const from = (value.from ?? {}) as Record<string, unknown>;
        events.push({
          platform: "facebook",
          commentId,
          postId: typeof value.post_id === "string" ? value.post_id : null,
          authorId: typeof from.id === "string" ? from.id : null,
          authorName: typeof from.name === "string" ? from.name : null,
          text,
          postCaption: null,
        });
      }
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
  if (rule.tipo !== "comment_to_dm" && rule.tipo !== "comment_auto_reply") return false;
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

async function generateSocialAiReply(params: {
  tenantName: string;
  rule: SocialAutomationRuleRow;
  event: MetaCommentEvent;
}): Promise<string> {
  const firstName = params.event.authorName ? params.event.authorName.split(/\s+/)[0] : "";
  const isDm = params.rule.tipo === "comment_to_dm";
  const defaultTemplate = (params.rule.mensagem_template || "").trim();
  const fallback = defaultTemplate
    ? defaultTemplate.replace(/\{nome\}/gi, firstName || "você")
    : isDm
      ? `Olá${firstName ? `, ${firstName}` : ""}! Vi seu comentário sobre "${params.event.text.slice(0, 60)}" e te chamei aqui para te enviar todos os detalhes.`
      : `Obrigado pelo comentário${firstName ? `, ${firstName}` : ""}! Acabamos de te ajudar por aqui.`;

  const systemPrompt = [
    `Você é o assistente de redes sociais da empresa "${params.tenantName}".`,
    isDm
      ? "Escreva uma mensagem curta (até 2 frases) para enviar no Direct/Inbox a partir de um comentário."
      : "Escreva uma resposta pública curta (até 2 frases) ao comentário no post mantendo o contexto.",
    `Tom de voz: ${params.rule.tom_de_voz || "Amigável e consultivo"}.`,
    params.rule.prompt_ia ? `Instruções específicas: ${params.rule.prompt_ia.slice(0, 500)}` : "",
    "Idioma: português do Brasil. Não invente preços ou promessas não informadas.",
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Rede: ${params.event.platform}`,
    `Autor: ${params.event.authorName || "usuário"}`,
    params.event.postCaption ? `Legenda do post: ${params.event.postCaption.slice(0, 300)}` : "",
    `Comentário: ${params.event.text}`,
  ]
    .filter(Boolean)
    .join("\n");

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
            generationConfig: { temperature: 0.5, maxOutputTokens: 180 },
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
          max_tokens: 180,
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

  return fallback;
}

/**
 * Processes incoming Meta comment webhooks (Instagram / Facebook) and dispatches
 * automatic public replies or comment-to-DM messages strictly scoped to the tenant.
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
      .in("tipo", ["comment_to_dm", "comment_auto_reply"]),
    admin.from("tenants").select("nome").eq("id", integration.tenant_id).maybeSingle(),
  ]);

  const rules = (rulesData || []) as SocialAutomationRuleRow[];
  if (rules.length === 0) return { commentsProcessed: events.length, actionsSent: 0 };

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

      const aiReply = await generateSocialAiReply({
        tenantName: tenantRow?.nome || "nossa empresa",
        rule,
        event,
      });

      let status: "sent" | "failed" | "skipped" = "skipped";
      let errorMessage: string | null = null;

      if (!token) {
        status = "failed";
        errorMessage = "Token da Meta ausente para envio automático.";
      } else if (process.env.NODE_ENV === "test") {
        status = "sent";
      } else {
        try {
          if (rule.tipo === "comment_auto_reply") {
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
            } else {
              status = "failed";
              errorMessage = event.isLiveComment
                ? `Comentários de Live do Instagram aceitam resposta privada via Direct (HTTP ${res.status}).`
                : `Meta Graph API HTTP ${res.status}`;
            }
          } else {
            const url = `${graphHost}/v21.0/${encodeURIComponent(accountId)}/messages`;
            const res = await fetch(url, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                recipient: { comment_id: event.commentId },
                message: { text: aiReply },
              }),
              signal: AbortSignal.timeout(10000),
            });
            if (res.ok) {
              status = "sent";
            } else {
              status = "failed";
              errorMessage = `Meta Graph API DM HTTP ${res.status}`;
            }
          }
        } catch (err) {
          status = "failed";
          errorMessage = err instanceof Error ? err.message : "Erro ao chamar Meta Graph API.";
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
        ai_reply: aiReply.slice(0, 1000),
        status,
        error_message: errorMessage,
      });
    }
  }

  return { commentsProcessed: events.length, actionsSent };
}
