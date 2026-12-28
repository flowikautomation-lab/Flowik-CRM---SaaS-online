import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

declare const EdgeRuntime:
  | {
      waitUntil: (promise: Promise<unknown>) => void;
    }
  | undefined;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-tiktok-signature, tiktok-signature",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const TIKTOK_API_BASE = "https://business-api.tiktok.com/open_api/v1.3";
const MESSAGING_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

interface TikTokIntegrationRow {
  id: string;
  organization_id: string;
  tiktok_business_id: string;
  advertiser_ids: string[];
  access_token: string;
  refresh_token: string | null;
  token_expires_at: string | null;
  status: "active" | "expired" | "disconnected";
}

interface TikTokLeadField {
  name?: string;
  field_name?: string;
  label?: string;
  value?: string;
  values?: string[];
  field_value?: string;
}

interface TikTokWebhookPayload {
  event_id?: string;
  log_id?: string;
  id?: string;
  event?: string;
  event_type?: string;
  type?: string;
  create_time?: number | string;
  timestamp?: number | string;
  user_openid?: string;
  content?: string | Record<string, unknown>;
  entry?: Array<Record<string, unknown>>;
  lead_id?: string | number;
  advertiser_id?: string | number;
  page_id?: string | number;
  changes?: Array<{ field?: string; value?: Record<string, unknown> }>;
  data?: Record<string, unknown>;
  recipient_id?: string;
  sender_id?: string;
  conversation_id?: string;
  message?: {
    id?: string;
    message_id?: string;
    text?: string | { body?: string };
    timestamp?: number | string;
  };
  field_data?: TikTokLeadField[];
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function runInBackground(task: Promise<unknown>): void {
  if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") {
    EdgeRuntime.waitUntil(task);
    return;
  }
  void task.catch((err) => {
    console.error("[tiktok-webhook] background task error:", err);
  });
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase().replace(/^sha256=/, "");
  const cleanB = b.trim().toLowerCase().replace(/^sha256=/, "");
  if (cleanA.length !== cleanB.length || cleanA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < cleanA.length; i++) {
    diff |= cleanA.charCodeAt(i) ^ cleanB.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacHex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function computeSha256Hex(message: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message));
  return Array.from(new Uint8Array(hash))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTikTokSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;
  const header = signatureHeader.trim();

  // Format 1: timestamped "t=1700000000,s=<hex>"
  if (header.includes("t=") && header.includes("s=")) {
    const parts = Object.fromEntries(
      header
        .split(",")
        .map((pair) => pair.trim().split("="))
        .filter((kv) => kv.length === 2)
        .map(([k, v]) => [k.trim(), v.trim()])
    );
    const ts = parts.t;
    const sig = parts.s;
    if (!ts || !sig) return false;
    const expected = await computeHmacHex(`${ts}.${rawBody}`, secret);
    return timingSafeEqualHex(sig, expected);
  }

  // Format 2: direct HMAC-SHA256 hex digest of raw body
  const expectedDirect = await computeHmacHex(rawBody, secret);
  return timingSafeEqualHex(header, expectedDirect);
}

function getAdminClient(): SupabaseClient {
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function parseTimestampMs(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw < 10_000_000_000 ? raw * 1000 : raw;
  }
  if (typeof raw === "string" && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum)) {
      return asNum < 10_000_000_000 ? asNum * 1000 : asNum;
    }
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function extractParsedContent(payload: TikTokWebhookPayload): Record<string, unknown> {
  if (typeof payload.content === "string") {
    try {
      const parsed = JSON.parse(payload.content);
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  if (payload.content && typeof payload.content === "object") {
    return payload.content;
  }
  return {};
}

function resolveEventType(payload: TikTokWebhookPayload): string {
  const raw = String(
    payload.event_type ??
      payload.event ??
      payload.type ??
      payload.changes?.[0]?.field ??
      ""
  ).trim();

  if (!raw) {
    if (payload.lead_id || payload.data?.lead_id) return "LEAD";
    if (payload.message || payload.data?.message) return "im_receive_msg";
    return "unknown";
  }
  return raw;
}

function isLeadEvent(eventType: string, payload: TikTokWebhookPayload): boolean {
  const lower = eventType.toLowerCase();
  return (
    eventType === "LEAD" ||
    lower === "leadgen" ||
    lower === "lead_generation" ||
    lower === "lead" ||
    Boolean(payload.lead_id || payload.data?.lead_id || extractParsedContent(payload).lead_id)
  );
}

function isDirectMessageEvent(eventType: string, payload: TikTokWebhookPayload): boolean {
  const lower = eventType.toLowerCase();
  return (
    eventType === "im_receive_msg" ||
    lower === "im_receive_msg" ||
    lower === "direct_message" ||
    lower === "receive_message" ||
    lower === "message" ||
    Boolean(payload.message || payload.data?.message || extractParsedContent(payload).text)
  );
}

async function resolveTenantIdForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<string | null> {
  const { data } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", organizationId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function refreshAccessTokenIfNeeded(
  admin: SupabaseClient,
  integration: TikTokIntegrationRow
): Promise<string> {
  const expiresAtMs = integration.token_expires_at
    ? new Date(integration.token_expires_at).getTime()
    : Infinity;
  if (Date.now() < expiresAtMs - 5 * 60 * 1000) {
    return integration.access_token;
  }

  if (!integration.refresh_token) {
    await admin
      .from("tiktok_integrations")
      .update({ status: "expired" })
      .eq("id", integration.id);
    throw new Error("Token TikTok expirado e sem refresh_token disponível.");
  }

  const appId = Deno.env.get("TIKTOK_APP_ID") ?? "";
  const secret = Deno.env.get("TIKTOK_SECRET") ?? "";
  const res = await fetch(`${TIKTOK_API_BASE}/oauth2/refresh_token/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: appId,
      secret,
      refresh_token: integration.refresh_token,
    }),
  });

  const json = (await res.json()) as {
    code: number;
    message: string;
    data?: { access_token?: string; refresh_token?: string; expires_in?: number };
  };

  if (!res.ok || json.code !== 0 || !json.data?.access_token) {
    await admin
      .from("tiktok_integrations")
      .update({ status: "expired" })
      .eq("id", integration.id);
    throw new Error(`Falha ao renovar token TikTok: ${json.message}`);
  }

  const nextExpires = new Date(
    Date.now() + ((json.data.expires_in ?? 86_400 * 30) * 1000)
  ).toISOString();

  await admin
    .from("tiktok_integrations")
    .update({
      access_token: json.data.access_token,
      refresh_token: json.data.refresh_token ?? integration.refresh_token,
      token_expires_at: nextExpires,
      status: "active",
    })
    .eq("id", integration.id);

  return json.data.access_token;
}

function parseLeadFields(fields: TikTokLeadField[]): {
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
} {
  let name = "";
  let email: string | null = null;
  let phone: string | null = null;
  let company: string | null = null;

  for (const field of fields) {
    const key = String(field.name ?? field.field_name ?? field.label ?? "").toLowerCase();
    const rawVal =
      field.value ??
      field.field_value ??
      (Array.isArray(field.values) && field.values.length > 0 ? field.values[0] : "");
    const val = String(rawVal ?? "").trim();
    if (!val) continue;

    if (!name && (key.includes("name") || key.includes("nome"))) {
      name = val;
    } else if (!email && (key.includes("email") || key.includes("e-mail"))) {
      email = val;
    } else if (!phone && (key.includes("phone") || key.includes("tel") || key.includes("cel") || key.includes("whats"))) {
      phone = val;
    } else if (!company && (key.includes("company") || key.includes("empresa"))) {
      company = val;
    }
  }

  return {
    name: name || "Lead TikTok Ads",
    email,
    phone,
    company,
  };
}

async function fetchLeadDetailsFromTikTok(
  advertiserId: string,
  leadId: string,
  accessToken: string,
  fallbackFields: TikTokLeadField[]
): Promise<{
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  raw: Record<string, unknown>;
}> {
  const url = new URL(`${TIKTOK_API_BASE}/page/lead/get/`);
  url.searchParams.set("advertiser_id", advertiserId);
  url.searchParams.set("lead_id", leadId);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { "Access-Token": accessToken },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        code: number;
        data?: {
          lead_data?: TikTokLeadField[];
          fields?: TikTokLeadField[];
          list?: Array<{ lead_data?: TikTokLeadField[]; field_data?: TikTokLeadField[] }>;
        };
      };
      if (json.code === 0 && json.data) {
        const apiFields =
          json.data.lead_data ??
          json.data.fields ??
          json.data.list?.[0]?.lead_data ??
          json.data.list?.[0]?.field_data ??
          [];
        if (apiFields.length > 0) {
          return { ...parseLeadFields(apiFields), raw: json.data as Record<string, unknown> };
        }
      }
    }
  } catch (err) {
    console.warn("[tiktok-webhook] page/lead/get error, using inline payload:", err);
  }

  return { ...parseLeadFields(fallbackFields), raw: { fallbackFields } };
}

/**
 * Modular AI response generator invoked for inbound TikTok DMs.
 * Priority:
 *   1. Custom AI_AGENT_ENDPOINT_URL (e.g. n8n or Flowik AI webhook)
 *   2. Tenant's active ai_agents prompt + Gemini API (GEMINI_API_KEY)
 *   3. Tenant's active ai_agents prompt + OpenAI API (OPENAI_API_KEY)
 *   4. Clean contextual PT-BR fallback
 */
export async function generateAIResponse(
  organizationId: string,
  conversationId: string,
  userMessage: string
): Promise<string> {
  const customEndpoint = (Deno.env.get("AI_AGENT_ENDPOINT_URL") ?? "").trim();
  if (customEndpoint) {
    const endpointRes = await fetch(customEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(Deno.env.get("AI_AGENT_ENDPOINT_SECRET")
          ? { Authorization: `Bearer ${Deno.env.get("AI_AGENT_ENDPOINT_SECRET")}` }
          : {}),
      },
      body: JSON.stringify({
        organization_id: organizationId,
        conversation_id: conversationId,
        channel: "tiktok",
        message: userMessage,
      }),
    });
    if (endpointRes.ok) {
      const data = (await endpointRes.json()) as { reply?: string; message?: string; text?: string };
      const reply = (data.reply ?? data.message ?? data.text ?? "").trim();
      if (reply) return reply;
    }
  }

  const admin = getAdminClient();
  const tenantId = await resolveTenantIdForOrg(admin, organizationId);

  let systemPrompt =
    "Você é o assistente comercial da empresa no TikTok Direct. Responda de forma educada, objetiva e útil em português do Brasil, ajudando o cliente e conduzindo para agendamento ou qualificação.";
  let historyText = "";

  if (tenantId) {
    const { data: agent } = await admin
      .from("ai_agents")
      .select("nome, prompt_sistema, tom_voz")
      .eq("tenant_id", tenantId)
      .eq("ativo", true)
      .order("criado_em", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (agent?.prompt_sistema) {
      systemPrompt = `${agent.prompt_sistema}\nCanal atual: TikTok Direct. Responda de forma curta e natural.`;
    }

    const { data: contact } = await admin
      .from("contacts")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("chat_id", conversationId)
      .maybeSingle();

    if (contact?.id) {
      const { data: recentMsgs } = await admin
        .from("messages")
        .select("direcao, conteudo")
        .eq("tenant_id", tenantId)
        .eq("contact_id", contact.id)
        .order("criado_em", { ascending: false })
        .limit(8);

      if (Array.isArray(recentMsgs) && recentMsgs.length > 0) {
        historyText = recentMsgs
          .reverse()
          .map((m) => `${m.direcao === "in" ? "Cliente" : "Assistente"}: ${m.conteudo}`)
          .join("\n");
      }
    }
  }

  const geminiKey =
    (Deno.env.get("GEMINI_API_KEY") ?? Deno.env.get("GOOGLE_GENERATIVE_AI_API_KEY") ?? "").trim();
  if (geminiKey) {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: historyText
                    ? `Histórico recente:\n${historyText}\n\nNova mensagem do cliente: ${userMessage}`
                    : userMessage,
                },
              ],
            },
          ],
          generationConfig: { maxOutputTokens: 320, temperature: 0.5 },
        }),
      }
    );
    if (geminiRes.ok) {
      const data = (await geminiRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    }
  }

  const openaiKey = (Deno.env.get("OPENAI_API_KEY") ?? "").trim();
  if (openaiKey) {
    const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        max_tokens: 320,
        temperature: 0.5,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: historyText
              ? `Histórico recente:\n${historyText}\n\nNova mensagem: ${userMessage}`
              : userMessage,
          },
        ],
      }),
    });
    if (openaiRes.ok) {
      const data = (await openaiRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    }
  }

  return "Olá! Recebi sua mensagem pelo TikTok Direct. Nossa equipe já vai te responder com todos os detalhes!";
}

async function handleLeadAdsEvent(
  admin: SupabaseClient,
  eventId: string,
  payload: TikTokWebhookPayload
): Promise<void> {
  const content = extractParsedContent(payload);
  const changeVal = payload.changes?.[0]?.value ?? {};
  const dataObj = payload.data ?? {};

  const leadId = String(
    payload.lead_id ?? dataObj.lead_id ?? changeVal.lead_id ?? content.lead_id ?? ""
  ).trim();
  const advertiserId = String(
    payload.advertiser_id ??
      dataObj.advertiser_id ??
      changeVal.advertiser_id ??
      content.advertiser_id ??
      ""
  ).trim();

  if (!leadId || !advertiserId) {
    throw new Error(`Evento LEAD sem lead_id (${leadId}) ou advertiser_id (${advertiserId}).`);
  }

  const { data: integration, error: intErr } = await admin
    .from("tiktok_integrations")
    .select("*")
    .eq("status", "active")
    .contains("advertiser_ids", [advertiserId])
    .limit(1)
    .maybeSingle();

  if (intErr || !integration) {
    throw new Error(`Nenhuma integração TikTok ativa encontrada para advertiser_id ${advertiserId}.`);
  }

  const row = integration as TikTokIntegrationRow;
  const accessToken = await refreshAccessTokenIfNeeded(admin, row);

  const inlineFields = (payload.field_data ??
    dataObj.field_data ??
    changeVal.field_data ??
    content.field_data ??
    []) as TikTokLeadField[];

  const lead = await fetchLeadDetailsFromTikTok(advertiserId, leadId, accessToken, inlineFields);

  // Insert into public.leads
  const { error: leadInsertErr } = await admin.from("leads").insert({
    organization_id: row.organization_id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    company: lead.company,
    source: "tiktok_ads",
    status: "new",
    qualification_score: 50,
    ai_summary: `Lead capturado automaticamente via TikTok Lead Ads (advertiser ${advertiserId}, lead ${leadId}).`,
  });

  if (leadInsertErr) {
    throw new Error(`Erro ao inserir lead do TikTok Ads: ${leadInsertErr.message}`);
  }

  // Mirror into CRM public.contacts for immediate Inbox/Pipeline visibility
  const tenantId = await resolveTenantIdForOrg(admin, row.organization_id);
  if (tenantId) {
    const nowIso = new Date().toISOString();
    await admin.from("contacts").upsert(
      {
        tenant_id: tenantId,
        chat_id: `tiktok_lead:${leadId}`,
        nome: lead.name,
        telefone: lead.phone,
        canal: "tiktok_ads",
        tags: ["tiktok_ads"],
        ultima_msg_em: nowIso,
        ultima_msg_preview: lead.email
          ? `Lead Ads (${lead.email})`
          : "Novo lead via TikTok Ads",
        nao_lidas: 1,
      },
      { onConflict: "tenant_id,chat_id" }
    );
  }

  await admin
    .from("tiktok_webhook_logs")
    .update({ processed: true, organization_id: row.organization_id })
    .eq("event_id", eventId);
}

async function sendTikTokDirectMessage(
  accessToken: string,
  businessId: string,
  recipientId: string,
  conversationId: string,
  text: string
): Promise<{ messageId: string | null }> {
  const res = await fetch(`${TIKTOK_API_BASE}/business/message/send/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Access-Token": accessToken,
    },
    body: JSON.stringify({
      business_id: businessId,
      recipient_id: recipientId,
      conversation_id: conversationId,
      message_type: "TEXT",
      text: { body: text },
    }),
  });

  const json = (await res.json().catch(() => ({
    code: res.status,
    message: `HTTP ${res.status}`,
  }))) as {
    code: number;
    message: string;
    data?: { message_id?: string };
  };

  if (!res.ok || json.code !== 0) {
    throw new Error(`Falha ao enviar DM TikTok (code ${json.code}): ${json.message}`);
  }

  return { messageId: json.data?.message_id ?? null };
}

async function handleDirectMessageEvent(
  admin: SupabaseClient,
  eventId: string,
  payload: TikTokWebhookPayload
): Promise<void> {
  const content = extractParsedContent(payload);
  const dataObj = payload.data ?? {};
  const msgObj = (payload.message ?? dataObj.message ?? content) as Record<string, unknown>;

  const recipientId = String(
    payload.recipient_id ??
      dataObj.recipient_id ??
      payload.user_openid ??
      content.recipient_id ??
      ""
  ).trim();
  const senderId = String(
    payload.sender_id ?? dataObj.sender_id ?? content.sender_id ?? msgObj.from ?? ""
  ).trim();
  const conversationId = String(
    payload.conversation_id ??
      dataObj.conversation_id ??
      content.conversation_id ??
      `tiktok:${senderId}`
  ).trim();

  const textVal =
    typeof msgObj.text === "string"
      ? msgObj.text
      : (msgObj.text as { body?: string } | undefined)?.body ??
        (content.text as string | undefined) ??
        "";
  const userMessage = String(textVal ?? "").trim();

  if (!recipientId || !senderId || !userMessage) {
    await admin
      .from("tiktok_webhook_logs")
      .update({ processed: true })
      .eq("event_id", eventId);
    return;
  }

  // Ignore outbound echoes sent by the business account itself
  if (senderId === recipientId) {
    await admin
      .from("tiktok_webhook_logs")
      .update({ processed: true })
      .eq("event_id", eventId);
    return;
  }

  const { data: integration, error: intErr } = await admin
    .from("tiktok_integrations")
    .select("*")
    .eq("tiktok_business_id", recipientId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (intErr || !integration) {
    throw new Error(`Nenhuma integração TikTok ativa para tiktok_business_id ${recipientId}.`);
  }

  const row = integration as TikTokIntegrationRow;
  const tenantId = await resolveTenantIdForOrg(admin, row.organization_id);
  if (!tenantId) {
    throw new Error(`Tenant não encontrado para organization_id ${row.organization_id}.`);
  }

  const inboundAtMs = parseTimestampMs(
    msgObj.timestamp ?? payload.create_time ?? payload.timestamp
  );
  const inboundIso = new Date(inboundAtMs).toISOString();
  const externalMsgId = String(msgObj.message_id ?? msgObj.id ?? eventId);

  // Upsert contact inside CRM
  const { data: contactRow, error: contactErr } = await admin
    .from("contacts")
    .upsert(
      {
        tenant_id: tenantId,
        chat_id: conversationId,
        nome: `TikTok ${senderId.slice(0, 8)}`,
        canal: "tiktok",
        ultima_msg_em: inboundIso,
        ultima_msg_preview: userMessage.slice(0, 140),
        nao_lidas: 1,
      },
      { onConflict: "tenant_id,chat_id" }
    )
    .select("id, ia_pausada")
    .single();

  if (contactErr || !contactRow?.id) {
    throw new Error(`Erro ao registrar contato TikTok: ${contactErr?.message}`);
  }

  // Persist inbound message
  await admin.from("messages").insert({
    tenant_id: tenantId,
    contact_id: contactRow.id,
    direcao: "in",
    remetente: "lead",
    tipo: "texto",
    conteudo: userMessage,
    canal: "tiktok",
    external_id: externalMsgId,
    origem_evento: "tiktok_webhook",
    criado_em: inboundIso,
  });

  // Enforce 48h customer-service window and respect manual AI pause
  const within48h = Date.now() - inboundAtMs <= MESSAGING_WINDOW_MS;
  if (!within48h || contactRow.ia_pausada) {
    await admin
      .from("tiktok_webhook_logs")
      .update({ processed: true, organization_id: row.organization_id })
      .eq("event_id", eventId);
    return;
  }

  const accessToken = await refreshAccessTokenIfNeeded(admin, row);
  const aiReply = await generateAIResponse(row.organization_id, conversationId, userMessage);
  const sent = await sendTikTokDirectMessage(
    accessToken,
    row.tiktok_business_id,
    senderId,
    conversationId,
    aiReply
  );

  const nowIso = new Date().toISOString();
  await admin.from("messages").insert({
    tenant_id: tenantId,
    contact_id: contactRow.id,
    direcao: "out",
    remetente: "ia",
    tipo: "texto",
    conteudo: aiReply,
    canal: "tiktok",
    external_id: sent.messageId ?? undefined,
    origem_evento: "tiktok_ai_reply",
    enviada_em: nowIso,
  });

  await admin
    .from("contacts")
    .update({
      ultima_msg_em: nowIso,
      ultima_msg_preview: aiReply.slice(0, 140),
    })
    .eq("id", contactRow.id)
    .eq("tenant_id", tenantId);

  await admin
    .from("tiktok_webhook_logs")
    .update({ processed: true, organization_id: row.organization_id })
    .eq("event_id", eventId);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  // Optional challenge handshake during webhook registration
  if (req.method === "GET") {
    const url = new URL(req.url);
    const challenge = url.searchParams.get("challenge");
    if (challenge) {
      return new Response(challenge, {
        status: 200,
        headers: { ...CORS_HEADERS, "Content-Type": "text/plain" },
      });
    }
    return jsonResponse({ ok: true, service: "tiktok-webhook" });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Método não permitido." }, 405);
  }

  const secret = Deno.env.get("TIKTOK_SECRET") ?? "";
  if (!secret) {
    console.error("[tiktok-webhook] TIKTOK_SECRET não configurado.");
    return jsonResponse({ ok: false, error: "TIKTOK_SECRET ausente no servidor." }, 500);
  }

  let rawBody = "";
  try {
    rawBody = await req.text();
  } catch {
    return jsonResponse({ ok: false, error: "Falha ao ler corpo da requisição." }, 400);
  }

  // 1. Validate X-Tiktok-Signature / Tiktok-Signature HMAC-SHA256
  const signatureHeader =
    req.headers.get("x-tiktok-signature") ?? req.headers.get("tiktok-signature");
  const isValidSig = await verifyTikTokSignature(rawBody, signatureHeader, secret);
  if (!isValidSig) {
    return jsonResponse({ ok: false, error: "Assinatura HMAC inválida." }, 401);
  }

  let payload: TikTokWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as TikTokWebhookPayload;
  } catch {
    return jsonResponse({ ok: false, error: "JSON inválido." }, 400);
  }

  const eventType = resolveEventType(payload);
  const eventId =
    String(
      payload.event_id ??
        payload.log_id ??
        payload.id ??
        payload.entry?.[0]?.id ??
        ""
    ).trim() || `sha256_${await computeSha256Hex(rawBody)}`;

  const admin = getAdminClient();

  // 2. Idempotency check in public.tiktok_webhook_logs
  const { data: existingLog } = await admin
    .from("tiktok_webhook_logs")
    .select("id")
    .eq("event_id", eventId)
    .maybeSingle();

  if (existingLog?.id) {
    return jsonResponse({ ok: true, duplicate: true, event_id: eventId }, 200);
  }

  const { error: insertLogErr } = await admin.from("tiktok_webhook_logs").insert({
    event_id: eventId,
    event_type: eventType,
    payload: payload as Record<string, unknown>,
    processed: false,
  });

  if (insertLogErr) {
    if (insertLogErr.code === "23505") {
      return jsonResponse({ ok: true, duplicate: true, event_id: eventId }, 200);
    }
    console.error("[tiktok-webhook] erro ao gravar log:", insertLogErr);
    return jsonResponse({ ok: false, error: "Erro ao registrar webhook." }, 500);
  }

  // 3. Respond HTTP 200 OK quickly (< 3s) and process Lead Ads / DM AI work asynchronously
  const processPromise = (async () => {
    try {
      if (isLeadEvent(eventType, payload)) {
        await handleLeadAdsEvent(admin, eventId, payload);
      } else if (isDirectMessageEvent(eventType, payload)) {
        await handleDirectMessageEvent(admin, eventId, payload);
      } else {
        await admin
          .from("tiktok_webhook_logs")
          .update({ processed: true })
          .eq("event_id", eventId);
      }
    } catch (err) {
      console.error(`[tiktok-webhook] erro processando evento ${eventId} (${eventType}):`, err);
    }
  })();

  runInBackground(processPromise);

  return jsonResponse({ ok: true, queued: true, event_id: eventId, event_type: eventType }, 200);
});
