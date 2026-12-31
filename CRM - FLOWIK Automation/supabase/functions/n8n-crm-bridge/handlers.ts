import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type AdminClient = ReturnType<typeof createClient>;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-flowik-bridge-secret, senha",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

export const eqConst = (a: string, b: string) => {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let d = 0;
  for (let i = 0; i < ea.length; i++) d |= ea[i] ^ eb[i];
  return d === 0;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const SYSTEM_VERIFICATION_PHONES = new Set([
  "447710173736",
  "16505434800",
  "16505361212",
]);

function normalizeSafetyText(val: string | null | undefined): string {
  return String(val || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isUninformedContactOrNumber(params: {
  contactName?: string | null;
  pushName?: string | null;
  phone?: string | null;
  chatId?: string | null;
}): boolean {
  const names = [params.contactName, params.pushName].map(normalizeSafetyText);
  if (names.some((n) => n === "nao informado")) return true;
  const rawTargets = [params.phone, params.chatId].map(normalizeSafetyText);
  if (rawTargets.some((t) => t === "nao informado")) return true;
  const phoneDigits = String(params.phone || "").split("@")[0].replace(/\D/g, "");
  const chatDigits = String(params.chatId || "").split("@")[0].replace(/\D/g, "");
  const primaryDigits = phoneDigits || chatDigits;
  if (primaryDigits.length < 8) return true;
  if (
    SYSTEM_VERIFICATION_PHONES.has(phoneDigits) ||
    SYSTEM_VERIFICATION_PHONES.has(chatDigits)
  ) {
    return true;
  }
  return false;
}

const OTP_SYSTEM_PHRASE_RE =
  /(?:c[oó]digo\s+(?:do|da|de)\s+(?:instagram|facebook|whatsapp|google|verifica[cç][aã]o|seguran[cç]a|acesso|login)|n[aã]o\s+o\s+partilhes|n[aã]o\s+compartilhe(?:\s+este\s+c[oó]digo)?|verification\s+code|security\s+code|one[- ]time\s+password|do\s+not\s+share\s+(?:this\s+)?code|no\s+lo\s+compartas|conta\s+do\s+whatsapp\s+foi\s+associada|portef[oó]lio\s+de\s+neg[oó]cios|portf[oó]lio\s+de\s+neg[oó]cios|tu\s+c[oó]digo\s+es|your\s+(?:login\s+|security\s+|verification\s+)?code\s+is)/i;
const OTP_CODE_DIGITS_RE = /\b\d{4,8}\b/;
const OTP_KEYWORD_RE =
  /\b(c[oó]digo|code|pin|otp|token|verifica[cç][aã]o|verification|seguran[cç]a|security|autentica[cç][aã]o|2fa|instagram|facebook|whatsapp)\b/i;

function isVerificationCodeOrSystemMessage(text: string | null | undefined): boolean {
  const s = String(text || "").trim();
  if (!s) return false;
  if (OTP_SYSTEM_PHRASE_RE.test(s)) return true;
  if (OTP_CODE_DIGITS_RE.test(s) && OTP_KEYWORD_RE.test(s)) return true;
  return false;
}

const IMPLICIT_REPLY_HANDOFF_RE =
  /(?:vou\s+transferir|transferindo\s+voc[eê]|encaminhar\s+para\s+um\s+atendente|atendente\s+humano|equipe\s+humana|n[aã]o\s+tenho\s+essa\s+informa[cç][aã]o|n[aã]o\s+consigo\s+(?:ajudar|responder)|houve\s+uma\s+confus[aã]o\s+de\s+sistemas)/i;
const OTHER_BOT_INBOUND_RE =
  /(?:mensagem\s+autom[aá]tica\s+referente\s+a\s+outra\s+plataforma|trabalhamos\s+exclusivamente\s+com\s+a\s+venda\s+de)/i;

function detectImplicitHandoffFromText(
  replyText: string | null | undefined,
  inboundText?: string | null
): { shouldPause: boolean; category: "nao_soube_responder" | "ajuda"; reason: string } {
  const reply = String(replyText || "").trim();
  const inbound = String(inboundText || "").trim();
  if (inbound && OTHER_BOT_INBOUND_RE.test(inbound)) {
    return {
      shouldPause: true,
      category: "nao_soube_responder",
      reason: "Mensagem automática de outro negócio/robô detectada; IA pausada para evitar loop.",
    };
  }
  if (reply && IMPLICIT_REPLY_HANDOFF_RE.test(reply)) {
    const isUnknown =
      /(?:n[aã]o\s+tenho\s+essa\s+informa[cç][aã]o|n[aã]o\s+consigo\s+(?:ajudar|responder)|houve\s+uma\s+confus[aã]o\s+de\s+sistemas)/i.test(
        reply
      );
    return {
      shouldPause: true,
      category: isUnknown ? "nao_soube_responder" : "ajuda",
      reason: isUnknown
        ? "A IA indicou que não sabe responder ou detectou confusão de contexto."
        : "A IA indicou transferência para atendimento humano.",
    };
  }
  return { shouldPause: false, category: "ajuda", reason: "" };
}

async function isTenantOnTrial(
  admin: AdminClient,
  tenantId: string,
  orgId: string | null
): Promise<boolean> {
  try {
    const { data: tRow } = await admin
      .from("tenants")
      .select("is_custom_plan, plano, organization_id")
      .eq("id", tenantId)
      .maybeSingle();
    if (tRow?.is_custom_plan) return false;

    const resolvedOrgId = orgId || (tRow?.organization_id ? String(tRow.organization_id) : null);
    if (resolvedOrgId) {
      const { data: orgRow } = await admin
        .from("organizations")
        .select("owner_id")
        .eq("id", resolvedOrgId)
        .maybeSingle();
      if (orgRow?.owner_id) {
        const { data: ownerProfile } = await admin
          .from("profiles")
          .select("is_super_admin")
          .eq("id", orgRow.owner_id)
          .maybeSingle();
        if (ownerProfile?.is_super_admin) return false;
      }
    }

    const subQuery = resolvedOrgId
      ? admin
          .from("subscriptions")
          .select("status")
          .or(`tenant_id.eq.${tenantId},organization_id.eq.${resolvedOrgId}`)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : admin
          .from("subscriptions")
          .select("status")
          .eq("tenant_id", tenantId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
    const { data: subRow } = await subQuery;
    const status = String(subRow?.status || "").toLowerCase().trim();
    if (status === "active") return false;
    if (status === "trialing" || status === "trial") return true;
    return String(tRow?.plano || "").toLowerCase().trim() === "trial";
  } catch {
    return false;
  }
}

const phoneOf = (alt: string, chatId: string) => {
  const pick =
    alt && !alt.endsWith("@lid") && !alt.endsWith("@g.us")
      ? alt
      : !chatId.endsWith("@lid") && !chatId.endsWith("@g.us")
        ? chatId
        : "";
  return pick ? pick.split("@")[0].split(":")[0].replace(/\D/g, "") : "";
};

function expandBrazilianPhoneVariants(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const digits = String(raw).split("@")[0].split(":")[0].replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return [];
  const out = new Set<string>([digits]);
  if (digits.length === 10 || digits.length === 11) {
    const withCc = `55${digits}`;
    out.add(withCc);
    if (withCc.length === 13 && withCc[4] === "9") {
      out.add(`${withCc.slice(0, 4)}${withCc.slice(5)}`);
    } else if (withCc.length === 12) {
      out.add(`${withCc.slice(0, 4)}9${withCc.slice(4)}`);
    }
  } else if (digits.startsWith("55")) {
    if (digits.length === 13 && digits[4] === "9") {
      out.add(`${digits.slice(0, 4)}${digits.slice(5)}`);
    } else if (digits.length === 12) {
      out.add(`${digits.slice(0, 4)}9${digits.slice(4)}`);
    }
  }
  return Array.from(out).filter((v) => v.length >= 10);
}

async function isSuperAdminWhatsAppSender(
  admin: AdminClient,
  candidates: Array<string | null | undefined>
): Promise<boolean> {
  const senderVariants = new Set<string>();
  for (const c of candidates) {
    for (const v of expandBrazilianPhoneVariants(c)) senderVariants.add(v);
  }
  if (senderVariants.size === 0) return false;

  const superNumbers = new Set<string>();
  const addRaw = (raw: unknown) => {
    if (typeof raw !== "string") return;
    for (const v of expandBrazilianPhoneVariants(raw)) superNumbers.add(v);
  };

  addRaw(Deno.env.get("FLOWIK_OWNER_WHATSAPP_CHAT_ID") || "5541987850821@c.us");
  const extraCsv = Deno.env.get("FLOWIK_SUPER_ADMIN_WHATSAPP_NUMBERS") || "";
  for (const part of extraCsv.split(",")) addRaw(part.trim());

  try {
    const { data: superProfiles } = await admin
      .from("profiles")
      .select("id")
      .eq("is_super_admin", true)
      .limit(10);
    const superIds = (superProfiles || [])
      .map((p: { id?: string }) => String(p.id || ""))
      .filter(Boolean);
    if (superIds.length > 0) {
      await Promise.all(
        superIds.map(async (uid: string) => {
          try {
            const { data: authData } = await admin.auth.admin.getUserById(uid);
            const u = authData?.user;
            if (!u) return;
            addRaw(u.phone);
            const meta = (u.user_metadata || {}) as Record<string, unknown>;
            addRaw(meta.whatsapp);
            addRaw(meta.phone);
            addRaw(meta.telefone);
          } catch {
            // Non-fatal
          }
        })
      );
      const { data: memberships } = await admin
        .from("organization_members")
        .select("organization_id")
        .in("user_id", superIds)
        .limit(20);
      const orgIds = (memberships || [])
        .map((m: { organization_id?: string }) => String(m.organization_id || ""))
        .filter(Boolean);
      if (orgIds.length > 0) {
        const { data: tenants } = await admin
          .from("tenants")
          .select("business_phone, onboarding_qualification")
          .in("organization_id", orgIds)
          .limit(20);
        for (const t of tenants || []) {
          const row = t as {
            business_phone?: string | null;
            onboarding_qualification?: Record<string, unknown> | null;
          };
          addRaw(row.business_phone);
          addRaw(row.onboarding_qualification?.whatsapp);
          addRaw(row.onboarding_qualification?.phone);
        }
      }
    }
  } catch {
    // Keep env defaults active
  }

  for (const v of senderVariants) {
    if (superNumbers.has(v)) return true;
  }
  return false;
}

const normType = (v: unknown): "texto" | "audio" | "imagem" | "pdf" | "outro" => {
  const t = String(v || "texto").toLowerCase().trim();
  if (t === "texto" || t === "text") return "texto";
  if (t === "audio") return "audio";
  if (t === "imagem" || t === "image") return "imagem";
  if (t === "pdf" || t === "document" || t === "documento") return "pdf";
  return "outro";
};

const VALID_TEMPS = new Set(["quente", "morno", "frio", "nao_classificado"]);
const TEMP_SCORE: Record<string, number> = {
  quente: 90,
  morno: 60,
  frio: 25,
  nao_classificado: 40,
};

const WEEKDAY_MAP: Record<string, string> = {
  Mon: "Seg",
  Tue: "Ter",
  Wed: "Qua",
  Thu: "Qui",
  Fri: "Sex",
  Sat: "Sáb",
  Sun: "Dom",
};

interface AgentHorario {
  dia: string;
  ativo: boolean;
  inicio: string;
  fim: string;
}

interface FlowDefinition {
  version?: number;
  condicao?: {
    palavra_chave?: string;
    delay_horas?: number;
  };
  acoes?: {
    mensagem?: string;
    adicionar_tag?: string;
    mover_stage_id?: string | null;
    pausar_ia?: boolean;
  };
}

interface EmpresaInfo {
  localizacao?: string;
  historia?: string;
  missao?: string;
  diferenciais?: string;
  formas_pagamento?: string;
}

interface FaqItem {
  pergunta?: string;
  resposta?: string;
}

interface ObjecaoItem {
  objecao?: string;
  resposta?: string;
}

interface PlanilhaConhecimento {
  nome?: string;
  colunas?: string[];
  linhas?: Record<string, string>[];
}

type IntegracoesConfig = Record<string, { ler?: boolean; enviar?: boolean }>;

function getAppBaseUrl(): string {
  return (
    Deno.env.get("FLOWIK_APP_URL") ||
    Deno.env.get("NEXT_PUBLIC_APP_URL") ||
    "https://flowik.online"
  )
    .trim()
    .replace(/\/+$/, "");
}

function getBridgeSecret(): string {
  return (
    Deno.env.get("N8N_BRIDGE_SECRET") ||
    Deno.env.get("FLOWIK_INTERNAL_DISPATCH_SECRET") ||
    Deno.env.get("N8N_WEBHOOK_SECRET") ||
    ""
  ).trim();
}

async function callAgentContextApi(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const secret = getBridgeSecret();
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  if (!secret && !serviceRoleKey) {
    console.warn("[agent-context] Missing bridge secret and service role key");
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (secret) headers["x-flowik-bridge-secret"] = secret;
    if (serviceRoleKey) headers["Authorization"] = `Bearer ${serviceRoleKey}`;

    const res = await fetch(`${getAppBaseUrl()}/api/integrations/agent-context`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn("[agent-context] HTTP", res.status);
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    console.warn("[agent-context] request failed:", err instanceof Error ? err.name : "error");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function evaluateAgentHours(rawHorarios: unknown, timezone: string): {
  isOutside: boolean;
  summary: string;
} {
  if (!Array.isArray(rawHorarios) || rawHorarios.length === 0) {
    return { isOutside: false, summary: "Atendimento sem restrição de horário configurada." };
  }

  const horarios = rawHorarios as AgentHorario[];
  const validItems = horarios.filter((h) => h && typeof h.dia === "string");
  if (validItems.length === 0) {
    return { isOutside: false, summary: "Atendimento sem restrição de horário configurada." };
  }

  const tz = timezone || "America/Sao_Paulo";
  let weekdayShort = "";
  let currentMinutes = 0;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    weekdayShort = parts.find((p) => p.type === "weekday")?.value || "";
    const hh = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const mm = Number(parts.find((p) => p.type === "minute")?.value || 0);
    currentMinutes = (hh === 24 ? 0 : hh) * 60 + mm;
  } catch {
    return { isOutside: false, summary: "Horário configurado (fuso padrão)." };
  }

  const diaPt = WEEKDAY_MAP[weekdayShort] || weekdayShort;
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 3);
  const todayRule = validItems.find((h) => norm(h.dia) === norm(diaPt));

  const toMin = (hhmm: string) => {
    const [h, m] = String(hhmm || "00:00").split(":").map((n) => Number(n) || 0);
    return h * 60 + m;
  };

  let isOutside = false;
  if (todayRule) {
    if (!todayRule.ativo) {
      isOutside = true;
    } else {
      const start = toMin(todayRule.inicio);
      const end = toMin(todayRule.fim);
      isOutside = currentMinutes < start || currentMinutes > end;
    }
  }

  const lines = validItems.map((h) =>
    h.ativo ? `${h.dia}: ${h.inicio}–${h.fim}` : `${h.dia}: fechado`
  );
  const statusLabel = isOutside ? "FORA DO EXPEDIENTE" : "DENTRO DO EXPEDIENTE";
  return {
    isOutside,
    summary: `Status agora (${tz}): ${statusLabel}\nGrade: ${lines.join(" | ")}`,
  };
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function isValidUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

function getEnabledChannels(cfg: unknown, mode: "ler" | "enviar"): string[] {
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg)) return [];
  const obj = cfg as IntegracoesConfig;
  return Object.entries(obj)
    .filter(([, flags]) => Boolean(flags && flags[mode]))
    .map(([key]) => key);
}

const GREETING_WINDOW_MS = 6 * 60 * 60 * 1000;
const GREET_HEAD_RE =
  /^(?:bom\s+dia|boa\s+tarde|boa\s+noite|ol[aá]|oi+|e\s+a[ií]|eai)/i;
const NAME_AFTER_GREET_RE =
  /^(?:,\s*|\s+)([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+)?)(?=[!,.?…])/;
const NON_NAME_WORDS = new Set([
  "claro", "sim", "não", "nao", "temos", "posso", "segue", "perfeito",
  "ótimo", "otimo", "combinado", "entendi", "tudo", "obrigado", "obrigada",
  "aqui", "vou", "estou", "somos", "nossa", "nosso",
]);
const FOLLOWUP_HOW_ARE_YOU_RE =
  /^(?:tudo\s+(?:bem|bom|certo|ótimo|otimo)|como\s+(?:vai|voc[eê]\s+est[aá]|est[aá]))(?:\s+com\s+voc[eê])?(?:\s*[!.,?…]+|\s+|$)/i;

function hasRecentOutboundReply(
  msgs: Array<{ direcao?: string | null; enviada_em?: string | null; conteudo?: string | null }>
): boolean {
  const nowMs = Date.now();
  for (const m of msgs) {
    if (m.direcao !== "out") continue;
    if (m.enviada_em) {
      const ts = new Date(m.enviada_em).getTime();
      if (!Number.isNaN(ts) && nowMs - ts > GREETING_WINDOW_MS) continue;
    }
    if (String(m.conteudo || "").trim().length > 0) return true;
  }
  return false;
}

function stripDuplicateGreeting(reply: string, alreadyGreetedRecently: boolean): string {
  const trimmed = String(reply || "").trim();
  if (!alreadyGreetedRecently || !trimmed) return trimmed;

  const stripBlock = (block: string): string => {
    let out = block.trim();
    let strippedAny = false;
    for (let step = 0; step < 3; step++) {
      const gm = out.match(GREET_HEAD_RE);
      if (!gm) break;
      strippedAny = true;
      out = out.slice(gm[0].length);
      const nm = out.match(NAME_AFTER_GREET_RE);
      if (nm && !NON_NAME_WORDS.has(nm[1].split(/\s+/)[0].toLowerCase())) {
        out = out.slice(nm[0].length);
      }
      out = out.replace(/^[,;:!?.…\s]+/, "");
    }
    if (!strippedAny) {
      const hm = out.match(FOLLOWUP_HOW_ARE_YOU_RE);
      if (!hm) return out.trim();
      out = out.slice(hm[0].length).replace(/^[,;:!?.…\s]+/, "");
    } else {
      for (let step = 0; step < 2; step++) {
        const hm = out.match(FOLLOWUP_HOW_ARE_YOU_RE);
        if (!hm) break;
        out = out.slice(hm[0].length).replace(/^[,;:!?.…\s]+/, "");
      }
    }
    return out.trim();
  };

  const paragraphs = trimmed.split(/\n\s*\n/);
  const firstCleaned = stripBlock(paragraphs[0] || "");
  if (firstCleaned.length > 0) {
    const cap = firstCleaned.charAt(0).toUpperCase() + firstCleaned.slice(1);
    return [cap, ...paragraphs.slice(1)].join("\n\n").trim();
  }
  const rest = paragraphs.slice(1).map((p) => p.trim()).filter(Boolean);
  if (rest.length > 0) {
    rest[0] = rest[0].charAt(0).toUpperCase() + rest[0].slice(1);
    return rest.join("\n\n").trim();
  }
  return trimmed;
}

export async function handleIngest(admin: AdminClient, b: Record<string, unknown>) {
  const session = str(b.session, 128);
  const chatId = str(b.chatId, 160);
  const externalId = str(b.externalId, 200);
  const senderAlt = str(b.senderAlt, 160);
  const pushName = str(b.pushName, 160);
  const rawBody = str(b.body, 8000);
  const mediaUrl = str(b.mediaUrl, 1000) || null;
  const tipo = normType(b.tipo);
  const idemKey = str(b.idempotencyKey, 200) || `waha:${session}:${externalId}`;

  if (!session || !chatId || !externalId) {
    return json({ ok: false, error: "session, chatId and externalId are required" }, 400);
  }

  const safeSession = session.replace(/[^a-zA-Z0-9_-]/g, "");
  const { data: sess } = await admin
    .from("whatsapp_sessions")
    .select("id, tenant_id")
    .or(`session_name.eq.${safeSession},waha_session_name.eq.${safeSession}`)
    .limit(1)
    .maybeSingle();

  if (!sess?.tenant_id) {
    return json({ ok: true, shouldReply: false, skipReason: "session_not_registered", handoverMessage: "" });
  }

  const [{ data: tenant }, { data: hc }, { data: rules }, { data: activeAgents }] =
    await Promise.all([
      admin
        .from("tenants")
        .select("id, organization_id, nome, plano, timezone, ia_ativa, ia_prompt, payment_settings, proposal_settings")
        .eq("id", sess.tenant_id)
        .single(),
      admin
        .from("human_takeover_config")
        .select("mensagem, ativo")
        .eq("tenant_id", sess.tenant_id)
        .maybeSingle(),
      admin
        .from("routing_rules")
        .select("condicao, valor, destino, agente_id")
        .eq("tenant_id", sess.tenant_id)
        .order("ordem", { ascending: true }),
      admin
        .from("ai_agents")
        .select(
          "id, tipo, pilar, nome, personalidade, prompt, horarios, transferir_apos_minutos, delay_resposta_segundos, mensagens_picadas, empresa_info, faq, objecoes, integracoes_config, planilhas_conhecimento, palavras_chave_roteamento, atualizado_em"
        )
        .eq("tenant_id", sess.tenant_id)
        .eq("ativo", true)
        .order("criado_em", { ascending: true }),
    ]);

  if (!tenant) {
    return json({ ok: true, shouldReply: false, skipReason: "tenant_not_found", handoverMessage: "" });
  }

  const { data: idemRaw, error: idemErr } = await admin.rpc("reserve_automation_idempotency", {
    p_tenant_id: tenant.id,
    p_workflow_code: "WF-02",
    p_idempotency_key: idemKey,
    p_lock_seconds: 300,
  });
  if (idemErr) throw idemErr;
  const idem = (idemRaw || {}) as { duplicate?: boolean; record_id?: string };
  if (idem.duplicate) {
    return json({
      ok: true,
      shouldReply: false,
      skipReason: "duplicate_event",
      idempotencyRecordId: idem.record_id ?? null,
      handoverMessage: "",
    });
  }
  const idempotencyRecordId = idem.record_id ?? null;

  try {
    // Auto-cool inactive leads without blocking response latency
    void Promise.resolve(
      admin.rpc("refresh_cold_leads", { p_tenant_id: tenant.id })
    ).then(() => undefined, () => undefined);

  const [{ data: existingC }, entResult] = await Promise.all([
    admin
      .from("contacts")
      .select("id, comprou, stage_id")
      .eq("tenant_id", tenant.id)
      .eq("chat_id", chatId)
      .maybeSingle(),
    tenant.organization_id
      ? admin.rpc("refresh_workspace_entitlements", { p_organization_id: tenant.organization_id })
      : Promise.resolve({ data: null }),
  ]);
  const isNewLead = !existingC?.id;
  const phone = phoneOf(senderAlt, chatId);

  const { data: ingRaw, error: ingErr } = await admin.rpc("ingest_message", {
    p_session_name: session,
    p_chat_id: chatId,
    p_telefone: phone,
    p_nome: pushName || null,
    p_direcao: "in",
    p_remetente: "lead",
    p_tipo: tipo,
    p_conteudo: rawBody || `[${tipo}]`,
    p_external_id: externalId,
    p_enviada_em: new Date().toISOString(),
    p_media_url: mediaUrl,
  });
  if (ingErr) throw ingErr;
  const ing = (ingRaw || {}) as {
    contact_id?: string;
    message_id?: string;
    duplicada?: boolean;
    ia_pausada?: boolean;
  };
  const contactId = String(ing.contact_id || existingC?.id || "");

  // Distribute new or unassigned WhatsApp leads across active teams/agents (round-robin)
  if (contactId && isNewLead) {
    try {
      await admin.rpc("assign_lead_round_robin", {
        p_tenant: tenant.id,
        p_contact_id: contactId,
      });
    } catch {
      // Non-blocking: conversation continues even if no team is configured
    }
  }

  const skip = async (skipReason: string, handoverMessage = "") => {
    if (idempotencyRecordId) {
      await admin.rpc("complete_automation_idempotency", {
        p_record_id: idempotencyRecordId,
        p_status: "dispatched",
        p_external_ref: ing.message_id ?? null,
        p_error_message: null,
      });
    }
    return json({
      ok: true,
      shouldReply: false,
      skipReason,
      tenantId: tenant.id,
      organizationId: tenant.organization_id ?? null,
      contactId,
      messageId: ing.message_id ?? null,
      idempotencyRecordId,
      handoverMessage,
    });
  };

  // Do NOT skip when ing.duplicada is true because direct webhook ingestion may have
  // already persisted the row while reserve_automation_idempotency (WF-02) guarantees
  // the AI never replies twice to the same inbound message.
  let resolvedMessageId = ing.message_id ?? null;
  if (ing.duplicada && !resolvedMessageId) {
    const { data: existingMsg } = await admin
      .from("messages")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("external_id", externalId)
      .maybeSingle();
    resolvedMessageId = existingMsg?.id ?? null;
  }
  // Only Super Admin: persist welcome/congrats message in Inbox, never auto-reply with customer's AI agent
  if (await isSuperAdminWhatsAppSender(admin, [phone, chatId, senderAlt])) {
    return await skip("super_admin_sender");
  }
  // Security guard: never auto-reply to "não informado", system OTP numbers, or verification codes
  if (
    isUninformedContactOrNumber({
      contactName: (existingC as { nome?: string | null } | null)?.nome ?? null,
      pushName,
      phone: phone || senderAlt,
      chatId,
    })
  ) {
    return await skip("uninformed_contact_blocked");
  }
  if (isVerificationCodeOrSystemMessage(rawBody)) {
    return await skip("verification_code_blocked");
  }
  if (!tenant.ia_ativa || ing.ia_pausada) return await skip("ai_paused");

  const handoverMsg =
    hc && (hc as { ativo?: boolean }).ativo === false
      ? ""
      : hc?.mensagem || "Estou transferindo você para um atendente humano. Aguarde um momento.";

  // Check whether this contact already purchased (or sits in a "ganho" stage) so
  // post-sale customers are ALWAYS routed to the Pós-vendas agent automatically.
  let hasPurchased = Boolean((existingC as { comprou?: boolean | null } | null)?.comprou);
  const existingStageId = (existingC as { stage_id?: string | null } | null)?.stage_id;
  if (!hasPurchased && existingStageId) {
    const { data: stRow } = await admin
      .from("pipeline_stages")
      .select("tipo")
      .eq("id", existingStageId)
      .maybeSingle();
    if (stRow?.tipo === "ganho") hasPurchased = true;
  }

  const posVendasAgent =
    (activeAgents || []).find((a) => {
      const p = String((a as Record<string, unknown>).pilar || "").toLowerCase();
      const n = String(a.nome || "").toLowerCase();
      return p === "pos_vendas" || p === "pos_venda" || n.includes("pós-venda") || n.includes("pos-venda");
    }) || null;

  const suporteAgent =
    (activeAgents || []).find((a) => {
      const p = String((a as Record<string, unknown>).pilar || "").toLowerCase();
      const n = String(a.nome || "").toLowerCase();
      return a.tipo === "suporte" || p === "suporte" || n.includes("suporte");
    }) || null;

  const defaultAgent = activeAgents?.[0] ?? null;
  const tz = tenant.timezone || "America/Sao_Paulo";
  const defaultHoursEval = evaluateAgentHours(defaultAgent?.horarios, tz);

  let selectedAgentId: string | null = null;
  let matchedExplicitKeywordOrHuman = false;
  let matchedExplicitRulePriority = false;
  const lower = rawBody.toLowerCase();

  for (const r of rules || []) {
    const val = String(r.valor || "").toLowerCase().trim();
    const isKeywordHit =
      r.condicao === "palavra_chave" &&
      Boolean(val) &&
      val
        .split(",")
        .map((kw) => kw.trim())
        .some((kw) => kw && lower.includes(kw));
    const hit =
      r.condicao === "sempre" ||
      (r.condicao === "primeiro_contato" && isNewLead) ||
      (r.condicao === "horario" && defaultHoursEval.isOutside) ||
      isKeywordHit;
    if (hit) {
      if (r.destino === "humano") {
        await admin
          .from("contacts")
          .update({ ia_pausada: true })
          .eq("id", contactId)
          .eq("tenant_id", tenant.id);
        return await skip("routed_to_human", handoverMsg);
      }
      if (isKeywordHit) {
        matchedExplicitKeywordOrHuman = true;
        matchedExplicitRulePriority = true;
      } else if (r.condicao === "horario") {
        matchedExplicitRulePriority = true;
      }
      if (r.agente_id) selectedAgentId = String(r.agente_id);
      if (matchedExplicitRulePriority) break;
    }
  }

  // Check agent-level routing keywords (palavras_chave_roteamento) when no explicit routing_rule matched
  if (!matchedExplicitKeywordOrHuman) {
    const specializedAgents = [suporteAgent, posVendasAgent].filter(Boolean) as Array<
      Record<string, unknown> & { id: string }
    >;
    for (const ag of specializedAgents) {
      const kws = Array.isArray(ag.palavras_chave_roteamento)
        ? (ag.palavras_chave_roteamento as string[])
        : [];
      if (kws.some((kw) => {
        const clean = String(kw || "").trim().toLowerCase();
        return clean.length >= 2 && lower.includes(clean);
      })) {
        selectedAgentId = String(ag.id);
        matchedExplicitKeywordOrHuman = true;
        break;
      }
    }
  }

  // Built-in technical support intent detection (routes to Suporte Técnico automatically)
  const SUPPORT_INTENT_KEYWORDS = [
    "suporte",
    "erro",
    "problema",
    "não funciona",
    "nao funciona",
    "parou de funcionar",
    "bug",
    "defeito",
    "quebrou",
    "travando",
    "falha",
    "ajuda técnica",
    "ajuda tecnica",
    "reclamação",
    "reclamacao",
    "garantia",
    "troca",
    "reembolso",
    "consertar",
    "técnico",
    "tecnico",
    "não abre",
    "nao abre",
  ];
  const matchedSupportIntent =
    !matchedExplicitKeywordOrHuman &&
    Boolean(suporteAgent) &&
    SUPPORT_INTENT_KEYWORDS.some((kw) => lower.includes(kw));

  if (matchedSupportIntent && suporteAgent) {
    selectedAgentId = String(suporteAgent.id);
  } else if (hasPurchased && posVendasAgent && !matchedExplicitKeywordOrHuman) {
    // Always route buyers / "Ganho" stage leads to Pós-vendas unless routed to human or Suporte Técnico
    selectedAgentId = String(posVendasAgent.id);
  }

  const agent =
    (selectedAgentId ? (activeAgents || []).find((a) => a.id === selectedAgentId) : null) ||
    defaultAgent;
  const agentPilar = String((agent as Record<string, unknown> | null)?.pilar || "").toLowerCase();
  const agentNameLow = String(agent?.nome || "").toLowerCase();
  const isSuporteAgent = agent?.tipo === "suporte" || agentPilar === "suporte";
  const isPosVendasAgent =
    !isSuporteAgent &&
    (agentPilar === "pos_vendas" ||
      agentPilar === "pos_venda" ||
      agentNameLow.includes("pós-venda") ||
      agentNameLow.includes("pos-venda"));
  const comercialAgent =
    (activeAgents || []).find((a) => {
      const p = String((a as Record<string, unknown>).pilar || "").toLowerCase();
      const n = String(a.nome || "").toLowerCase();
      return a.id !== agent?.id && a.tipo === "atendimento" && p !== "pos_vendas" && p !== "pos_venda" && !n.includes("pós-venda");
    }) || null;
  const effectiveHorarios =
    (isSuporteAgent || isPosVendasAgent) && comercialAgent?.horarios
      ? comercialAgent.horarios
      : agent?.horarios;
  const mensagensPicadas = agent?.mensagens_picadas !== false;
  const configuredAgentDelay = Number(agent?.delay_resposta_segundos ?? 1);
  const debounceSeconds = mensagensPicadas
    ? (configuredAgentDelay <= 0 ? 1 : 2)
    : 0;

  let planSlug = String(tenant.plano || "start");
  if (tenant.organization_id) {
    const ent = entResult?.data as { plan_slug?: string; read_only?: boolean; ai_paused?: boolean } | null;
    if (ent?.plan_slug) planSlug = String(ent.plan_slug);
    if (ent?.read_only || ent?.ai_paused) return await skip("workspace_read_only_or_ai_paused");

    const creditAction =
      tipo === "audio" ? "audio" : tipo === "imagem" ? "image" : tipo === "pdf" ? "pdf" : "text";

    // When split messages (debounce) is enabled, check automation quota now and defer AI credit
    // debit to consolidate_inbound so superseded consecutive messages never consume credits.
    if (mensagensPicadas) {
      const { data: qRaw } = await admin.rpc("consume_tenant_automation_quota", {
        p_tenant_id: tenant.id,
        p_count_lead: isNewLead,
      });
      if ((qRaw as { allowed?: boolean })?.allowed === false) {
        return await skip(String((qRaw as { reason?: string })?.reason || "quota_exceeded"));
      }
    } else {
      const [{ data: qRaw }, { data: cRaw }] = await Promise.all([
        admin.rpc("consume_tenant_automation_quota", {
          p_tenant_id: tenant.id,
          p_count_lead: isNewLead,
        }),
        admin.rpc("reserve_and_debit_ai_credits", {
          p_organization_id: tenant.organization_id,
          p_action_type: creditAction,
          p_idempotency_key: `ai:${idemKey}`,
          p_actor_user_id: null,
          p_metadata: { session, tipo, contactId },
        }),
      ]);
      if ((qRaw as { allowed?: boolean })?.allowed === false) {
        return await skip(String((qRaw as { reason?: string })?.reason || "quota_exceeded"));
      }
      if ((cRaw as { allowed?: boolean })?.allowed === false) {
        await admin
          .from("contacts")
          .update({ ia_pausada: true })
          .eq("id", contactId)
          .eq("tenant_id", tenant.id);
        return await skip("ai_credits_exhausted", handoverMsg);
      }
    }
  }

  const hoursEval = evaluateAgentHours(effectiveHorarios, tz);
  const replyDelaySeconds = Math.max(
    0,
    Math.min(120, Number(agent?.delay_resposta_segundos ?? 2))
  );

  let kq = admin
    .from("agent_knowledge")
    .select("titulo, conteudo")
    .eq("tenant_id", tenant.id);
  let sq = admin
    .from("agent_skills")
    .select("nome, descricao, webhook_url")
    .eq("tenant_id", tenant.id);
  if (agent?.id) {
    if ((isSuporteAgent || isPosVendasAgent) && comercialAgent?.id) {
      kq = kq.in("agent_id", [agent.id, comercialAgent.id]);
    } else {
      kq = kq.eq("agent_id", agent.id);
    }
    sq = sq.eq("agent_id", agent.id);
  }

  const [
    { data: kn },
    { data: sk },
    { data: prods },
    { data: fc },
    { data: activeFlows },
    { data: stages },
    { data: recentMsgs },
    { data: gcalIntegration },
    { data: upcomingApts },
  ] = await Promise.all([
    kq.limit(25),
    sq.limit(25),
    admin
      .from("products")
      .select("nome, categoria, preco, estoque, descricao")
      .eq("tenant_id", tenant.id)
      .eq("ativo", true)
      .limit(30),
    admin
      .from("contacts")
      .select("nome, empresa, telefone, notas, tags, stage_id, lead_temperature, comprou, ultima_msg_em")
      .eq("id", contactId)
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    admin
      .from("automation_flows")
      .select("id, nome, gatilho, descricao, definicao, execucoes_total")
      .eq("tenant_id", tenant.id)
      .eq("ativo", true),
    admin
      .from("pipeline_stages")
      .select("id, nome, ordem, tipo, objetivo, regras_ia, criterio_avanco, dias_esfriar, temperatura_padrao")
      .eq("tenant_id", tenant.id)
      .order("ordem", { ascending: true }),
    admin
      .from("messages")
      .select("direcao, remetente, conteudo, enviada_em")
      .eq("tenant_id", tenant.id)
      .eq("contact_id", contactId)
      .order("enviada_em", { ascending: false })
      .limit(12),
    tenant.organization_id
      ? admin
          .from("channel_integrations")
          .select("status, sync_enabled, public_config")
          .eq("organization_id", tenant.organization_id)
          .eq("channel", "google_calendar")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from("appointments")
      .select("titulo, inicio, fim, status")
      .eq("tenant_id", tenant.id)
      .in("status", ["agendado", "confirmado"])
      .gte("fim", new Date().toISOString())
      .lte("inicio", new Date(Date.now() + 7 * 86400_000).toISOString())
      .order("inicio", { ascending: true })
      .limit(15),
  ]);

  // Execute matching active automation flows
  const flowDirectives: string[] = [];
  const currentTags = Array.isArray(fc?.tags) ? [...fc.tags.map(String)] : [];
  let tagsChanged = false;
  let nextStageId: string | null = null;
  let flowPausedAi = false;
  let flowPauseMessage = "";
  const nowIso = new Date().toISOString();

  for (const flow of activeFlows || []) {
    const def = (flow.definicao && typeof flow.definicao === "object"
      ? flow.definicao
      : {}) as FlowDefinition;
    const triggerMatch =
      flow.gatilho === "mensagem_recebida" ||
      (flow.gatilho === "lead_criado" && isNewLead) ||
      (flow.gatilho === "fora_do_horario" && hoursEval.isOutside);
    if (!triggerMatch) continue;

    const kwRaw = String(def.condicao?.palavra_chave || "").toLowerCase().trim();
    if (kwRaw) {
      const kws = kwRaw.split(",").map((k) => k.trim()).filter(Boolean);
      if (kws.length > 0 && !kws.some((kw) => lower.includes(kw))) continue;
    }

    const acoes = def.acoes || {};
    if (acoes.adicionar_tag && typeof acoes.adicionar_tag === "string") {
      const cleanTag = acoes.adicionar_tag.trim().toLowerCase();
      if (cleanTag && !currentTags.includes(cleanTag)) {
        currentTags.push(cleanTag);
        tagsChanged = true;
      }
    }

    if (
      acoes.mover_stage_id &&
      typeof acoes.mover_stage_id === "string" &&
      isValidUuid(acoes.mover_stage_id)
    ) {
      const matched = (stages || []).find((st) => st.id === acoes.mover_stage_id);
      if (matched) nextStageId = String(matched.id);
    }

    if (acoes.pausar_ia) {
      flowPausedAi = true;
      flowPauseMessage = str(acoes.mensagem, 1500);
    } else if (acoes.mensagem && typeof acoes.mensagem === "string" && acoes.mensagem.trim()) {
      flowDirectives.push(`- Fluxo "${flow.nome}": ${str(acoes.mensagem, 800)}`);
    } else if (flow.descricao) {
      flowDirectives.push(`- Fluxo "${flow.nome}": ${str(flow.descricao, 400)}`);
    }

    await admin
      .from("automation_flows")
      .update({
        execucoes_total: Number(flow.execucoes_total || 0) + 1,
        ultima_execucao_em: nowIso,
      })
      .eq("id", flow.id)
      .eq("tenant_id", tenant.id);
  }

  if (tagsChanged || nextStageId || flowPausedAi) {
    const patch: Record<string, unknown> = {};
    if (tagsChanged) patch.tags = currentTags;
    if (nextStageId) patch.stage_id = nextStageId;
    if (flowPausedAi) patch.ia_pausada = true;
    await admin.from("contacts").update(patch).eq("id", contactId).eq("tenant_id", tenant.id);
  }

  if (flowPausedAi) {
    return await skip("automation_flow_paused_ai", flowPauseMessage);
  }

  // Optional live read from connected integrations (Google Sheets / Notion)
  let integrationContextText = "";
  const readChannels = getEnabledChannels(agent?.integracoes_config, "ler").filter(
    (ch) => ch === "google_sheets" || ch === "notion"
  );
  if (tenant.organization_id && readChannels.length > 0) {
    const ctxRes = await callAgentContextApi({
      action: "read_context",
      organizationId: tenant.organization_id,
      enabledChannels: readChannels,
    });
    if (typeof ctxRes?.contextText === "string" && ctxRes.contextText.trim()) {
      integrationContextText = ctxRes.contextText.trim();
    }
  }

  // Build strict white-label multi-tenant context
  const parts: string[] = [
    "[IDENTIDADE OBRIGATÓRIA DO AGENTE — OBEDEÇA COM PRIORIDADE MÁXIMA]",
    `Empresa/Workspace: ${tenant.nome}`,
    `Nome do Agente: ${agent?.nome || "Assistente Comercial"}`,
  ];

  if (agent?.personalidade) {
    parts.push(`Personalidade e Tom de Voz: ${str(agent.personalidade, 800)}`);
  }

  const effectivePrompt = str(agent?.prompt || tenant.ia_prompt || "", 4000);
  if (effectivePrompt) {
    parts.push(
      `Prompt de Introdução e Instruções da Empresa (DEFINE QUEM VOCÊ É E COMO ATENDE):\n${effectivePrompt}`
    );
  }

  // [SOBRE A EMPRESA] — Suporte & Pós-vendas inherit commercial business info automatically
  const rawAgentEmp = (agent?.empresa_info && typeof agent.empresa_info === "object"
    ? (agent.empresa_info as Record<string, unknown>)
    : {});
  const rawComercialEmp = (comercialAgent?.empresa_info && typeof comercialAgent.empresa_info === "object"
    ? (comercialAgent.empresa_info as Record<string, unknown>)
    : {});
  const emp = ((isSuporteAgent || isPosVendasAgent)
    ? { ...rawComercialEmp, ...rawAgentEmp }
    : rawAgentEmp) as EmpresaInfo;
  const empLines: string[] = [];
  if (emp.localizacao?.trim()) empLines.push(`- Localização / Endereço: ${str(emp.localizacao, 400)}`);
  if (emp.historia?.trim()) empLines.push(`- História resumida: ${str(emp.historia, 1000)}`);
  if (emp.missao?.trim()) empLines.push(`- Missão: ${str(emp.missao, 500)}`);
  if (emp.diferenciais?.trim()) empLines.push(`- Diferenciais competitivos: ${str(emp.diferenciais, 800)}`);
  if (emp.formas_pagamento?.trim()) empLines.push(`- Formas de pagamento: ${str(emp.formas_pagamento, 500)}`);
  if (empLines.length > 0) {
    parts.push(`[SOBRE A EMPRESA]\n${empLines.join("\n")}`);
  }

  parts.push(`[HORÁRIOS DE ATENDIMENTO DO AGENTE]\n${hoursEval.summary}`);

  // [AGENDA E GOOGLE CALENDAR]
  const gcalConnected = gcalIntegration?.status === "connected" && gcalIntegration?.sync_enabled !== false;
  const gcalEmail =
    gcalConnected && typeof (gcalIntegration?.public_config as Record<string, unknown> | null)?.connectedEmail === "string"
      ? String((gcalIntegration?.public_config as Record<string, unknown>).connectedEmail)
      : "";
  const fmtSlot = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("pt-BR", {
        timeZone: tz,
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };
  const busyLines = (upcomingApts || []).map((a) => {
    const startFmt = fmtSlot(String(a.inicio));
    const endFmt = fmtSlot(String(a.fim));
    return `- Ocupado: ${startFmt} até ${endFmt} (${str(String(a.titulo || "Compromisso"), 80)})`;
  });
  parts.push(
    [
      "[AGENDA E GOOGLE CALENDAR]",
      gcalConnected
        ? `Google Calendar: CONECTADO${gcalEmail ? ` (${gcalEmail})` : ""}. Ao confirmar reunião/horário com o lead, o evento será criado automaticamente no Google Calendar do usuário e na Agenda do CRM.`
        : "Google Calendar: não conectado. Ao confirmar reunião/horário com o lead, o evento será salvo na Agenda interna do CRM.",
      `Fuso horário do workspace: ${tz}.`,
      busyLines.length > 0
        ? `Horários já ocupados nos próximos 7 dias (evite conflitos):\n${busyLines.join("\n")}`
        : "Nenhum horário ocupado nos próximos 7 dias.",
      "Regras para agendar: antes de marcar, confirme data, horário e assunto com o lead. Identifique se é uma **reunião online** (`type: \"reuniao\"`, ex.: reunião por vídeo, call, apresentação online, Google Meet, demonstração) ou uma **marcação de horário presencial/serviço** (`type: \"horario\"`, ex.: visita na loja, instalação, atendimento presencial, retirada). Para `reuniao`, o Google Meet será gerado automaticamente; para `horario`, NÃO é criado link de reunião. Quando confirmado, preencha `appointment` com `shouldBook: true`, `type` (`\"reuniao\"` ou `\"horario\"`), `title` (nome claro do agendamento com nome do lead e assunto), `notes` (descrição completa da reunião e necessidade do lead), `startIso` em ISO 8601 com offset do fuso do workspace e `durationMinutes` (padrão 60).",
    ].join("\n")
  );

  // [PLAYBOOK ESPECIALIZADO: SUPORTE TÉCNICO OU PÓS-VENDAS]
  if (isSuporteAgent) {
    const sup = (rawAgentEmp.suporte && typeof rawAgentEmp.suporte === "object"
      ? (rawAgentEmp.suporte as Record<string, unknown>)
      : {});
    const triagem = [
      sup.pedir_print !== false ? "solicitar print ou vídeo do problema" : "",
      sup.pedir_dispositivo !== false ? "perguntar navegador/dispositivo" : "",
      sup.pedir_mensagem_erro !== false ? "pedir código ou texto exato do erro" : "",
      sup.checklist_extra ? String(sup.checklist_extra) : "",
    ].filter(Boolean);
    parts.push(
      [
        "[PLAYBOOK TÉCNICO — AGENTE ESPECIALISTA EM SUPORTE TÉCNICO]",
        `Meta de 1ª resposta: ${Number(sup.sla_primeira_resposta_min || 5)} min | SLA de resolução: ${Number(sup.sla_resolucao_horas || 24)} horas.`,
        triagem.length > 0 ? `Triagem obrigatória antes de escalar: ${triagem.join("; ")}.` : "",
        "Consulte primeiro os Erros e Diagnósticos e as Soluções técnicas. Só transfira para humano (shouldHandoffHuman=true) se o problema for bug crítico ou não estiver nas soluções.",
        sup.mensagem_abertura_chamado ? `Mensagem ao abrir chamado: "${str(sup.mensagem_abertura_chamado, 300)}"` : "",
      ].filter(Boolean).join("\n")
    );
  } else if (isPosVendasAgent) {
    const pv = (rawAgentEmp.pos_vendas && typeof rawAgentEmp.pos_vendas === "object"
      ? (rawAgentEmp.pos_vendas as Record<string, unknown>)
      : {});
    parts.push(
      [
        "[PLAYBOOK ESPECIALISTA — PÓS-VENDAS, ONBOARDING E RETENÇÃO]",
        pv.mensagem_boas_vindas ? `Acolhimento pós-compra: "${str(pv.mensagem_boas_vindas, 300)}"` : "",
        pv.link_guia_inicio ? `Guia/tutorial inicial para enviar quando o cliente precisar: ${str(pv.link_guia_inicio, 300)}` : "",
        pv.checklist_onboarding ? `Checklist de onboarding:\n${str(pv.checklist_onboarding, 500)}` : "",
        pv.nps_ativo !== false
          ? `NPS ativo: peça nota de 0 a 10 quando oportuno. Se a nota for <= ${Number(pv.nps_nota_alerta ?? 6)}, acione transbordo humano imediato (shouldHandoffHuman=true) para reverter a experiência. Se nota 9 ou 10${pv.link_avaliacao_promotores ? `, convide a avaliar em ${str(pv.link_avaliacao_promotores, 300)}` : ", agradeça e reforce o relacionamento"}.`
          : "",
        pv.upsell_ativo && pv.upsell_oferta
          ? `Retenção/Upsell: apenas se o cliente estiver satisfeito, mencione sutilmente: ${str(pv.upsell_oferta, 300)}`
          : "",
        pv.incentivo_indicacao ? `Incentivo de indicação: ${str(pv.incentivo_indicacao, 250)}` : "",
      ].filter(Boolean).join("\n")
    );
  }

  // [FAQ OFICIAL]
  const ownFaq = Array.isArray(agent?.faq) ? (agent.faq as FaqItem[]) : [];
  const inhFaq = (isSuporteAgent || isPosVendasAgent) && Array.isArray(comercialAgent?.faq)
    ? (comercialAgent.faq as FaqItem[])
    : [];
  const faqList = [...ownFaq, ...inhFaq];
  const validFaq = faqList.filter((f) => f?.pergunta?.trim() && f?.resposta?.trim());
  if (validFaq.length > 0) {
    parts.push(
      `[${isSuporteAgent ? "ERROS, DIAGNÓSTICOS E FAQ" : "FAQ OFICIAL"}]\n` +
        validFaq
          .slice(0, 30)
          .map((f) => `P: ${str(f.pergunta, 300)}\nR: ${str(f.resposta, 700)}`)
          .join("\n\n")
    );
  }

  // [OBJEÇÕES COMUNS E CONTORNOS] — inherit from commercial agent automatically
  const ownObj = Array.isArray(agent?.objecoes) ? (agent.objecoes as ObjecaoItem[]) : [];
  const inhObj = (isSuporteAgent || isPosVendasAgent) && Array.isArray(comercialAgent?.objecoes)
    ? (comercialAgent.objecoes as ObjecaoItem[])
    : [];
  const objList = ownObj.length > 0 ? ownObj : inhObj;
  const validObj = objList.filter((o) => o?.objecao?.trim() && o?.resposta?.trim());
  if (validObj.length > 0) {
    parts.push(
      "[OBJEÇÕES COMUNS E CONTORNOS]\n" +
        validObj
          .slice(0, 25)
          .map((o) => `- Objeção: "${str(o.objecao, 300)}"\n  Como responder: ${str(o.resposta, 700)}`)
          .join("\n")
    );
  }

  if (kn?.length) {
    parts.push(
      "[BASE DE CONHECIMENTO DO AGENTE]\n" +
        kn.map((k) => `- ${k.titulo}: ${str(k.conteudo, 1000)}`).join("\n")
    );
  }

  if (sk?.length) {
    parts.push(
      "[SKILLS E PROCEDIMENTOS DO AGENTE]\n" +
        sk
          .map((s) => {
            const wh = s.webhook_url ? " (possui integração externa vinculada)" : "";
            return `- ${s.nome}${s.descricao ? `: ${str(s.descricao, 600)}` : ""}${wh}`;
          })
          .join("\n")
    );
  }

  if (prods?.length) {
    parts.push(
      "[CATÁLOGO DE PRODUTOS/SERVIÇOS]\n" +
        prods
          .map(
            (p) =>
              `- ${p.nome}${p.categoria ? ` (${p.categoria})` : ""}${p.preco != null ? ` - R$ ${p.preco}` : ""}${p.estoque != null ? ` | estoque: ${p.estoque}` : ""}${p.descricao ? `: ${str(p.descricao, 240)}` : ""}`
          )
          .join("\n")
    );
  }

  // [PLANILHAS / TABELAS DO AGENTE]
  const sheetList = Array.isArray(agent?.planilhas_conhecimento)
    ? (agent.planilhas_conhecimento as PlanilhaConhecimento[])
    : [];
  const validSheets = sheetList.filter((sh) => sh && Array.isArray(sh.linhas) && sh.linhas.length > 0);
  if (validSheets.length > 0) {
    const sheetTexts = validSheets.slice(0, 5).map((sh) => {
      const cols = Array.isArray(sh.colunas) && sh.colunas.length > 0
        ? sh.colunas
        : Object.keys(sh.linhas![0] || {});
      const header = cols.join(" | ");
      const rows = (sh.linhas || [])
        .slice(0, 40)
        .map((r) => cols.map((c) => String(r[c] ?? "")).join(" | "));
      return `Planilha "${sh.nome || "Tabela"}":\n${header}\n${rows.join("\n")}`;
    });
    parts.push(`[PLANILHAS / TABELAS DO AGENTE]\n${sheetTexts.join("\n\n").slice(0, 3500)}`);
  }

  if (integrationContextText) {
    parts.push(`[DADOS DE INTEGRAÇÕES CONECTADAS]\n${integrationContextText}`);
  }

  // [FUNIL DE VENDAS E REGRAS DA ETAPA ATUAL]
  if (stages && stages.length > 0) {
    const activeStageId = nextStageId || fc?.stage_id || stages[0].id;
    const currentStage = stages.find((s) => s.id === activeStageId) || stages[0];
    const funnelLines = stages.map((st) => {
      const marker = st.id === currentStage.id ? ">> [ETAPA ATUAL] " : "   ";
      const details = [
        st.objetivo ? `Objetivo: ${str(st.objetivo, 220)}` : "",
        st.regras_ia ? `Regras IA: ${str(st.regras_ia, 300)}` : "",
        st.criterio_avanco ? `Critério de avanço: ${str(st.criterio_avanco, 220)}` : "",
        `Temperatura padrão: ${st.temperatura_padrao || "morno"} | Esfria em ${st.dias_esfriar ?? 7} dias sem resposta`,
      ]
        .filter(Boolean)
        .join(" | ");
      return `${marker}${st.ordem + 1}. "${st.nome}" (${st.tipo}) — ${details}`;
    });
    parts.push(`[FUNIL DE VENDAS E REGRAS DA ETAPA ATUAL]\n${funnelLines.join("\n")}`);
  }

  if (fc) {
    const daysSinceLast = fc.ultima_msg_em
      ? Math.max(0, Math.floor((Date.now() - new Date(fc.ultima_msg_em).getTime()) / 86400_000))
      : 0;
    parts.push(
      `[DADOS DO CONTATO ATUAL]\nnome="${fc.nome || pushName || "não informado"}", empresa="${fc.empresa || "não informado"}", telefone="${fc.telefone || phone || "não informado"}", temperatura_anterior="${fc.lead_temperature || "nao_classificado"}", comprou=${Boolean(fc.comprou)}, dias_desde_ultima_msg=${daysSinceLast}${fc.notas ? `\nNotas internas: ${str(fc.notas, 600)}` : ""}`
    );
  }

  const alreadyGreetedRecently = hasRecentOutboundReply(recentMsgs || []);

  if (recentMsgs && recentMsgs.length > 0) {
    const chronological = [...recentMsgs].reverse();
    const last = chronological[chronological.length - 1];
    const currentText = rawBody.trim();
    const filtered =
      last &&
      last.direcao === "in" &&
      currentText &&
      String(last.conteudo || "").trim() === currentText
        ? chronological.slice(0, -1)
        : chronological;
    if (filtered.length > 0) {
      const historyLines = filtered.map((m) => {
        const speaker =
          m.direcao === "in"
            ? "Lead"
            : m.remetente === "ia"
              ? "Atendente (IA)"
              : "Atendente (Humano)";
        return `${speaker}: ${str(String(m.conteudo || ""), 350).replace(/\s+/g, " ")}`;
      });
      parts.push(`[HISTÓRICO RECENTE DA CONVERSA]\n${historyLines.join("\n")}`);
    }
  }

  if (alreadyGreetedRecently) {
    parts.push(
      '[REGRA DE CONTINUIDADE — PROIBIDO REPETIR SAUDAÇÃO] Você JÁ cumprimentou/respondeu este lead recentemente nesta conversa. NÃO comece a resposta com "Bom dia", "Boa tarde", "Boa noite", "Olá", "Oi" nem "Tudo bem?". Vá direto ao ponto da resposta.'
    );
  }

  if (flowDirectives.length > 0) {
    parts.push(`[FLUXOS ATIVOS ACIONADOS]\n${flowDirectives.join("\n")}`);
  }

  if (mensagensPicadas) {
    parts.push(
      "[ESTILO DE ENVIO — MENSAGENS PICADAS: SIM] Quando natural (por exemplo, saudação + dúvida ou resposta com mais de um ponto), divida sua resposta em 2 a 4 balões curtos e diretos separados por uma linha em branco (\\n\\n), como um atendente humano no WhatsApp."
    );
  } else {
    parts.push(
      "[ESTILO DE ENVIO — MENSAGENS PICADAS: NÃO] Responda em uma única mensagem coesa e completa, sem dividir em múltiplos balões."
    );
  }

  // Pix & Proposta Comercial Customizada directive
  const paySettings = (tenant.payment_settings && typeof tenant.payment_settings === "object"
    ? tenant.payment_settings
    : {}) as Record<string, unknown>;
  const propSettings = (tenant.proposal_settings && typeof tenant.proposal_settings === "object"
    ? tenant.proposal_settings
    : {}) as Record<string, unknown>;
  const pixKey = str(paySettings.pix_key, 200);
  const pixLink = str(paySettings.pix_link, 500);
  const pixHolder = str(paySettings.pix_holder_name, 160);
  const pixType = str(paySettings.pix_key_type, 40);
  if (propSettings.ai_enabled === true) {
    const pixInfo = [
      pixKey ? `Chave Pix (${pixType || "chave"}): ${pixKey}` : "",
      pixHolder ? `Titular: ${pixHolder}` : "",
      pixLink ? `Link de pagamento: ${pixLink}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    parts.push(
      [
        "[PROPOSTA COMERCIAL CUSTOMIZADA E PIX — HABILITADO]",
        pixInfo ? `Dados de pagamento configurados (incluídos automaticamente na proposta): ${pixInfo}.` : "O Pix ainda não foi configurado, mas a proposta pode ser gerada normalmente.",
        propSettings.allow_discount === false
          ? "Desconto: NÃO permitido (sempre use desconto 0)."
          : "Desconto: permitido quando solicitado/negociado.",
        "Quando o cliente pedir orçamento, proposta formal ou fechar um produto/serviço, inclua no final da resposta exatamente a tag [[PROPOSTA:{\"titulo\":\"Proposta comercial\",\"items\":[{\"nome\":\"Nome do item\",\"descricao\":\"Detalhes\",\"quantidade\":1,\"preco_unitario\":100}],\"desconto\":0,\"observacoes\":\"Condições\"}]] (ela é removida automaticamente e o link customizado da proposta com Pix é enviado no WhatsApp).",
        "Quando o cliente ACEITAR a proposta ou confirmar o produto/pagamento escolhido, inclua no final da resposta a tag [[PROPOSTA_ACEITA]] (ou defina proposalAccepted=true). Isso pausa a IA e cria automaticamente um card em Activities para um humano confirmar o pagamento.",
      ].join("\n")
    );
  } else if (pixKey || pixLink) {
    parts.push(
      `[DADOS DE PIX CONFIGURADOS]\n${[
        pixKey ? `Chave Pix (${pixType || "chave"}): ${pixKey}` : "",
        pixHolder ? `Titular: ${pixHolder}` : "",
        pixLink ? `Link de pagamento: ${pixLink}` : "",
      ]
        .filter(Boolean)
        .join(" | ")}`
    );
  }

  // Load quick funnels enabled for automatic AI triggering during qualification
  try {
    const { data: aiFunnels } = await admin
      .from("quick_funnels")
      .select("id, nome, descricao, ai_trigger_hint")
      .eq("tenant_id", tenant.id)
      .eq("ai_enabled", true)
      .order("ordem", { ascending: true })
      .limit(8);
    if (Array.isArray(aiFunnels) && aiFunnels.length > 0) {
      const funnelLines = aiFunnels.map((f) => {
        const hint = String(f.ai_trigger_hint || f.descricao || "quando fizer sentido na conversa").replace(/\s+/g, " ").trim();
        return `- id="${f.id}" nome="${f.nome}" quando_enviar="${hint}"`;
      });
      parts.push(
        `[FUNIS DE DISPARO RÁPIDO DISPONÍVEIS]\nQuando a conversa corresponder claramente a um dos momentos abaixo, você pode disparar 1 funil (texto/imagem/PDF/áudio) incluindo exatamente a tag [[FUNIL:<id>]] no final da resposta (a tag é removida automaticamente antes de chegar ao lead).\n${funnelLines.join("\n")}`
      );
    }
  } catch {
    // non-fatal if table not ready
  }

  // Trial barrier: avoid instructing the AI to create human handoff cards while Activities is locked
  const tenantIsTrial = await isTenantOnTrial(
    admin,
    String(tenant.id),
    tenant.organization_id ? String(tenant.organization_id) : null
  );
  if (tenantIsTrial) {
    parts.push(
      "[RESTRIÇÃO DE PERÍODO TRIAL]\nEste workspace está no período de teste gratuito (trial) e a Central de Transbordo (Activities) ainda não está liberada. Não solicite abertura de card em Activities. Ainda assim, se você não souber responder com segurança, se o cliente pedir humano, ou se identificar outro robô/assunto completamente fora do nicho da empresa, defina shouldHandoffHuman=true com handoffReason para pausar o atendimento da IA e evitar respostas incorretas."
    );
  } else {
    parts.push(
      '[REGRA OBRIGATÓRIA DE TRANSBORDO E PARADA DA IA]\nSe você não souber responder com segurança com base nas informações da empresa/FAQ/produtos, se o cliente pedir atendimento humano, ou se identificar outro robô/assunto completamente fora do nicho da empresa: defina obrigatoriamente shouldHandoffHuman=true, handoffCategory="nao_soube_responder" (ou "ajuda") e preencha handoffReason. Avise brevemente que um especialista humano assumirá e encerre a resposta sem continuar o loop.'
    );
  }

  const identityFingerprint = fnv1aHex(
    `${agent?.id || "none"}|${agent?.nome || ""}|${agent?.personalidade || ""}|${effectivePrompt}|${empLines.length}|${validFaq.length}|${validObj.length}|${(kn || []).length}|${(sk || []).length}|${(stages || []).length}`
  );
  const sessionKey = `flwk-${String(tenant.id).replace(/-/g, "").slice(0, 8)}-${contactId.replace(/-/g, "").slice(0, 16)}-${identityFingerprint}`;

  return json({
    ok: true,
    shouldReply: true,
    skipReason: "",
    tenantId: tenant.id,
    organizationId: tenant.organization_id ?? null,
    contactId,
    messageId: resolvedMessageId,
    idempotencyRecordId,
    idempotencyKey: idemKey,
    tipo,
    session,
    timezone: tz,
    planSlug,
    replyDelaySeconds,
    mensagensPicadas,
    debounceSeconds,
    alreadyGreetedRecently,
    selectedAgentId: agent?.id ?? null,
    selectedAgentName: agent?.nome ?? null,
    selectedAgentPilar: isSuporteAgent ? "suporte" : isPosVendasAgent ? "pos_vendas" : "atendimento",
    hasPurchased,
    sessionKey,
    systemContext: parts.join("\n\n"),
    handoverMessage: "",
  });
  } catch (err) {
    if (idempotencyRecordId) {
      await Promise.resolve(
        admin.rpc("complete_automation_idempotency", {
          p_record_id: idempotencyRecordId,
          p_status: "failed",
          p_external_ref: null,
          p_error_message: err instanceof Error ? err.message.slice(0, 500) : "ingest_error",
        })
      ).then(() => undefined, () => undefined);
    }
    throw err;
  }
}

export async function handleConsolidateInbound(admin: AdminClient, b: Record<string, unknown>) {
  const tenantId = str(b.tenantId, 64);
  const organizationId = str(b.organizationId, 64) || null;
  const contactId = str(b.contactId, 64);
  const messageId = str(b.messageId, 64) || null;
  const currentText = str(b.currentText, 8000);
  const idempotencyRecordId = str(b.idempotencyRecordId, 64) || null;
  const idempotencyKey = str(b.idempotencyKey, 200);
  const tipo = normType(b.tipo);
  const session = str(b.session, 128);

  if (!tenantId || !contactId) {
    return json({ ok: false, error: "tenantId and contactId are required" }, 400);
  }

  const { data: recentRows, error: recentErr } = await admin
    .from("messages")
    .select("id, direcao, conteudo, criado_em")
    .eq("tenant_id", tenantId)
    .eq("contact_id", contactId)
    .order("criado_em", { ascending: false })
    .order("id", { ascending: false })
    .limit(12);

  if (recentErr) throw recentErr;

  const rows = (recentRows || []) as Array<{
    id: string;
    direcao: string;
    conteudo: string | null;
    criado_em: string | null;
  }>;

  const leadingInbound: typeof rows = [];
  let newestMs: number | null = null;
  for (const row of rows) {
    if (row.direcao !== "in") break;
    const rowMs = row.criado_em ? new Date(row.criado_em).getTime() : NaN;
    if (newestMs === null && !Number.isNaN(rowMs)) {
      newestMs = rowMs;
    } else if (newestMs !== null && !Number.isNaN(rowMs) && newestMs - rowMs > 120_000) {
      break;
    }
    leadingInbound.push(row);
  }

  const markDispatched = async () => {
    if (!idempotencyRecordId) return;
    await admin.rpc("complete_automation_idempotency", {
      p_record_id: idempotencyRecordId,
      p_status: "dispatched",
      p_external_ref: messageId,
      p_error_message: null,
    });
  };

  // If a newer inbound message arrived during the debounce window, let that newer execution reply
  if (messageId && leadingInbound.length > 0 && leadingInbound[0].id !== messageId) {
    await markDispatched();
    return json({
      ok: true,
      shouldProceed: false,
      skipReason: "merged_into_newer_message",
      latestMessageId: leadingInbound[0].id,
      handoverMessage: "",
    });
  }

  // Charge AI credit only for the winning consolidated turn
  if (organizationId) {
    const creditAction =
      tipo === "audio" ? "audio" : tipo === "imagem" ? "image" : tipo === "pdf" ? "pdf" : "text";
    const { data: cRaw } = await admin.rpc("reserve_and_debit_ai_credits", {
      p_organization_id: organizationId,
      p_action_type: creditAction,
      p_idempotency_key: `ai:${idempotencyKey || messageId || crypto.randomUUID()}`,
      p_actor_user_id: null,
      p_metadata: { session, tipo, contactId, consolidatedCount: leadingInbound.length || 1 },
    });
    if ((cRaw as { allowed?: boolean })?.allowed === false) {
      const { data: hc } = await admin
        .from("human_takeover_config")
        .select("mensagem")
        .eq("tenant_id", tenantId)
        .maybeSingle();
      const handoverMsg =
        hc?.mensagem || "Estou transferindo você para um atendente humano. Aguarde um momento.";
      await admin
        .from("contacts")
        .update({ ia_pausada: true })
        .eq("id", contactId)
        .eq("tenant_id", tenantId);
      await markDispatched();
      return json({
        ok: true,
        shouldProceed: false,
        skipReason: "ai_credits_exhausted",
        handoverMessage: handoverMsg,
      });
    }
  }

  const chronological = [...leadingInbound].reverse();
  const msgParts: string[] = [];
  let matchedCurrent = false;
  for (const row of chronological) {
    if (messageId && row.id === messageId && currentText) {
      msgParts.push(currentText);
      matchedCurrent = true;
    } else {
      const text = String(row.conteudo || "").trim();
      if (text) msgParts.push(text);
    }
  }
  if (!matchedCurrent && currentText && msgParts.length === 0) {
    msgParts.push(currentText);
  }

  const combinedMessage = msgParts.join("\n").trim() || currentText;

  return json({
    ok: true,
    shouldProceed: true,
    combinedMessage,
    messageCount: msgParts.length || (combinedMessage ? 1 : 0),
    handoverMessage: "",
  });
}

export async function handleOutbound(admin: AdminClient, b: Record<string, unknown>) {
  const tenantId = str(b.tenantId, 64);
  const orgId = str(b.organizationId, 64) || null;
  const contactId = str(b.contactId, 64);
  const idemId = str(b.idempotencyRecordId, 64) || null;
  const replyText = str(b.replyText, 10000);
  const leadName = str(b.leadName, 160);
  const company = str(b.company, 160);
  const intentSummary = str(b.intentSummary, 1000);
  const handoffReason = str(b.handoffReason, 500);
  const handoffCategoryRaw = str(b.handoffCategory, 64).toLowerCase();
  const originalQuestion = str(b.originalQuestion, 2000);
  const nextStageName = str(b.nextStageName, 120);
  const purchased = Boolean(b.purchased);
  const appointmentRaw =
    b.appointment && typeof b.appointment === "object"
      ? (b.appointment as {
          shouldBook?: boolean;
          title?: string;
          startIso?: string;
          durationMinutes?: number;
          notes?: string;
        })
      : null;

  const rawT = str(b.temperature, 32).toLowerCase();
  const temp = purchased ? "quente" : VALID_TEMPS.has(rawT) ? rawT : "nao_classificado";
  const handoff = Boolean(b.shouldHandoffHuman);

  if (!tenantId || !contactId) {
    return json({ ok: false, error: "tenantId and contactId are required" }, 400);
  }

  const nowIso = new Date().toISOString();

  let finalReplyText = replyText;
  let triggeredFunnelId: string | null = str(b.triggeredFunnelId, 64) || null;
  let extractedProposal: Record<string, unknown> | null =
    b.proposalPayload && typeof b.proposalPayload === "object" && !Array.isArray(b.proposalPayload)
      ? (b.proposalPayload as Record<string, unknown>)
      : null;
  if (!extractedProposal && typeof b.proposalPayload === "string" && b.proposalPayload.trim()) {
    try {
      const p = JSON.parse(b.proposalPayload);
      if (p && typeof p === "object" && !Array.isArray(p)) extractedProposal = p as Record<string, unknown>;
    } catch {
      extractedProposal = null;
    }
  }
  let proposalAccepted = Boolean(b.proposalAccepted);

  if (replyText) {
    const funnelMatch = finalReplyText.match(/\[\[FUNIL:([0-9a-f-]{36})\]\]/i);
    if (funnelMatch) {
      triggeredFunnelId = triggeredFunnelId || funnelMatch[1];
      finalReplyText = finalReplyText.replace(/\[\[FUNIL:[0-9a-f-]{36}\]\]/gi, "").trim();
    }

    if (/\[\[PROPOSTA_ACEITA\]\]/i.test(finalReplyText)) {
      proposalAccepted = true;
      finalReplyText = finalReplyText.replace(/\[\[PROPOSTA_ACEITA\]\]/gi, "").trim();
    }

    const propStart = finalReplyText.indexOf("[[PROPOSTA:");
    if (propStart >= 0) {
      const jsonStart = propStart + "[[PROPOSTA:".length;
      let depth = 0;
      let inStr = false;
      let esc = false;
      let endBrace = -1;
      for (let i = jsonStart; i < finalReplyText.length; i++) {
        const ch = finalReplyText[i];
        if (esc) {
          esc = false;
          continue;
        }
        if (ch === "\\" && inStr) {
          esc = true;
          continue;
        }
        if (ch === '"') {
          inStr = !inStr;
          continue;
        }
        if (inStr) continue;
        if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            endBrace = i;
            break;
          }
        }
      }
      if (endBrace > jsonStart) {
        const jsonStr = finalReplyText.slice(jsonStart, endBrace + 1);
        const closeIdx = finalReplyText.indexOf("]]", endBrace + 1);
        const cutEnd = closeIdx >= 0 ? closeIdx + 2 : endBrace + 1;
        if (!extractedProposal) {
          try {
            const p = JSON.parse(jsonStr);
            if (p && typeof p === "object" && !Array.isArray(p)) {
              extractedProposal = p as Record<string, unknown>;
            }
          } catch {
            extractedProposal = null;
          }
        }
        finalReplyText = (finalReplyText.slice(0, propStart) + finalReplyText.slice(cutEnd)).trim();
      }
    }

    const { data: recentOut } = await admin
      .from("messages")
      .select("direcao, enviada_em, conteudo")
      .eq("tenant_id", tenantId)
      .eq("contact_id", contactId)
      .eq("direcao", "out")
      .order("enviada_em", { ascending: false })
      .limit(3);
    if (hasRecentOutboundReply(recentOut || [])) {
      finalReplyText = stripDuplicateGreeting(finalReplyText, true);
    }

    if (finalReplyText) {
      await admin.from("messages").insert({
        tenant_id: tenantId,
        contact_id: contactId,
        direcao: "out",
        remetente: "ia",
        tipo: "texto",
        conteudo: finalReplyText,
        enviada_em: nowIso,
      });
    }

    if (triggeredFunnelId) {
      const secret = getBridgeSecret();
      if (secret) {
        try {
          await fetch(`${getAppBaseUrl()}/api/funnels/dispatch`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-flowik-bridge-secret": secret,
            },
            body: JSON.stringify({
              tenant_id: tenantId,
              contact_id: contactId,
              funnel_id: triggeredFunnelId,
            }),
            signal: AbortSignal.timeout(15_000),
          });
        } catch (err) {
          console.warn("[quick-funnel] dispatch error:", err instanceof Error ? err.name : "error");
        }
      }
    }
  }

  const [{ data: cc }, { data: tenant }, { data: stages }, { data: activeAgent }] =
    await Promise.all([
      admin
        .from("contacts")
        .select("nome, empresa, telefone, tags, notas, stage_id, comprou, ia_pausada")
        .eq("id", contactId)
        .eq("tenant_id", tenantId)
        .maybeSingle(),
      admin
        .from("tenants")
        .select("timezone, proposal_settings")
        .eq("id", tenantId)
        .maybeSingle(),
      admin
        .from("pipeline_stages")
        .select("id, nome, tipo")
        .eq("tenant_id", tenantId)
        .order("ordem", { ascending: true }),
      admin
        .from("ai_agents")
        .select("integracoes_config")
        .eq("tenant_id", tenantId)
        .eq("ativo", true)
        .order("criado_em", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

  // Resolve next stage from nextStageName or purchased -> 'ganho'
  let resolvedStageId = cc?.stage_id || null;
  if (stages && stages.length > 0) {
    if (purchased) {
      const wonStage = stages.find((st) => st.tipo === "ganho");
      if (wonStage) resolvedStageId = wonStage.id;
    } else if (nextStageName) {
      const norm = (s: string) =>
        s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const target = norm(nextStageName);
      const matched = stages.find((st) => norm(st.nome) === target);
      if (matched) resolvedStageId = matched.id;
    }
  }

  const implicitHandoff = detectImplicitHandoffFromText(replyText, originalQuestion);
  const resolvedHandoff = handoff || implicitHandoff.shouldPause;
  const resolvedHandoffReason = handoffReason || implicitHandoff.reason;
  const resolvedHandoffCategory =
    handoffCategoryRaw === "nao_soube_responder" || implicitHandoff.category === "nao_soube_responder"
      ? "nao_soube_responder"
      : "ajuda";

  const tags = (Array.isArray(cc?.tags) ? cc.tags : []).filter((t) => !String(t).startsWith("temp:"));
  if (temp !== "nao_classificado") tags.push(`temp:${temp}`);
  const notas = resolvedHandoffReason
    ? [cc?.notas || "", `[IA Transbordo ${nowIso}] ${resolvedHandoffReason}`]
        .filter(Boolean)
        .join("\n")
    : cc?.notas ?? null;

  const tenantIsTrial = await isTenantOnTrial(admin, tenantId, orgId);
  const effectiveHandoff = resolvedHandoff;
  const shouldPauseForProposal = proposalAccepted;

  await admin
    .from("contacts")
    .update({
      nome: cc?.nome || leadName || null,
      empresa: company || cc?.empresa || null,
      lead_temperature: temp,
      intent_summary: intentSummary || null,
      stage_id: resolvedStageId,
      comprou: purchased ? true : Boolean(cc?.comprou),
      tags,
      notas,
      ia_pausada: effectiveHandoff || shouldPauseForProposal ? true : Boolean(cc?.ia_pausada),
    })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  // Create custom commercial proposal via API if AI requested & tenant authorized
  let createdProposalUrl: string | null = null;
  const tenantPropSettings = (tenant?.proposal_settings && typeof tenant.proposal_settings === "object"
    ? tenant.proposal_settings
    : {}) as Record<string, unknown>;
  if (extractedProposal && tenantPropSettings.ai_enabled === true) {
    const secret = getBridgeSecret();
    const rawItems = Array.isArray(extractedProposal.items) ? extractedProposal.items : [];
    const validItems = rawItems
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
      .map((it) => ({
        nome: str(it.nome, 160),
        descricao: str(it.descricao, 400) || undefined,
        quantidade: Math.max(1, Number(it.quantidade) || 1),
        preco_unitario: Math.max(0, Number(it.preco_unitario) || 0),
      }))
      .filter((it) => it.nome.length > 0);
    if (secret && validItems.length > 0) {
      const allowDisc = tenantPropSettings.allow_discount !== false;
      try {
        const pRes = await fetch(`${getAppBaseUrl()}/api/proposals`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-flowik-bridge-secret": secret,
          },
          body: JSON.stringify({
            tenantId,
            contactId,
            titulo: str(extractedProposal.titulo, 160) || `Proposta comercial - ${cc?.nome || leadName || "Cliente"}`,
            observacoes: str(extractedProposal.observacoes, 1500) || undefined,
            allowDiscount: allowDisc && Number(extractedProposal.desconto || 0) > 0,
            desconto: allowDisc ? Math.max(0, Number(extractedProposal.desconto || 0)) : 0,
            items: validItems,
            sendViaWhatsapp: true,
          }),
          signal: AbortSignal.timeout(15_000),
        });
        if (pRes.ok) {
          const pJson = (await pRes.json().catch(() => ({}))) as { publicUrl?: string };
          if (typeof pJson.publicUrl === "string") createdProposalUrl = pJson.publicUrl;
        }
      } catch (err) {
        console.warn("[ai-proposal] create error:", err instanceof Error ? err.name : "error");
      }
    }
  }

  // Create payment confirmation card in Activities when proposal is accepted (skipped on trial)
  if (!tenantIsTrial && proposalAccepted && orgId) {
    const contactDisplay = cc?.nome || leadName || cc?.telefone || "Lead WhatsApp";
    await admin.from("activities").insert({
      organization_id: orgId,
      tenant_id: tenantId,
      contact_id: contactId,
      activity_type: "transbordo_ajuda",
      transbordo_tipo: "ajuda",
      title: `Confirmar pagamento da proposta - ${contactDisplay}`,
      description:
        "O lead aceitou a proposta comercial e escolheu o produto/serviço. Confirme o recebimento do pagamento (Pix/forma combinada) e depois devolva o atendimento para a IA se desejar.",
      pergunta_lead: originalQuestion || null,
      motivo_ia: "Proposta aceita pelo lead. Confirme o pagamento para retomar a IA.",
      completed: false,
    });
  }

  // Create handoff card inside public.activities (Central de Transbordo — skipped on trial)
  if (!tenantIsTrial && effectiveHandoff && orgId && !proposalAccepted) {
    const isUnknown = resolvedHandoffCategory === "nao_soube_responder";
    const transbordoTipo = isUnknown ? "nao_soube_responder" : "ajuda";
    const activityType = isUnknown ? "transbordo_duvida" : "transbordo_ajuda";
    const contactDisplay = cc?.nome || leadName || cc?.telefone || "Lead WhatsApp";

    await admin.from("activities").insert({
      organization_id: orgId,
      tenant_id: tenantId,
      contact_id: contactId,
      activity_type: activityType,
      transbordo_tipo: transbordoTipo,
      title: isUnknown
        ? `IA não soube responder — ${contactDisplay}`
        : `IA precisa de ajuda — ${contactDisplay}`,
      description:
        resolvedHandoffReason ||
        intentSummary ||
        "O agente solicitou intervenção humana para dar continuidade.",
      pergunta_lead: originalQuestion || null,
      motivo_ia: resolvedHandoffReason || null,
      completed: false,
    });
  }

  // Send configured human takeover message via WhatsApp when handing off to Activities (skipped on trial)
  if (!tenantIsTrial && (effectiveHandoff || proposalAccepted) && orgId) {
    const bridgeSecret = getBridgeSecret();
    if (bridgeSecret) {
      try {
        await fetch(`${getAppBaseUrl()}/api/inbox/send-takeover`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-flowik-bridge-secret": bridgeSecret,
          },
          body: JSON.stringify({ tenantId, contactId }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (err) {
        console.warn("[human-takeover] dispatch error:", err instanceof Error ? err.name : "error");
      }
    }
  }

  // Create appointment inside public.appointments if confirmed by the lead
  let createdAppointmentId: string | undefined;
  const appointmentTitle =
    str(appointmentRaw?.title, 200) || `Reunião — ${cc?.nome || leadName || "Lead"}`;
  const appointmentDescParts: string[] = [];
  if (appointmentRaw?.notes?.trim()) appointmentDescParts.push(str(appointmentRaw.notes, 1000));
  if (intentSummary && intentSummary !== appointmentRaw?.notes?.trim()) {
    appointmentDescParts.push(`Resumo: ${str(intentSummary, 600)}`);
  }
  const aptContactMeta = [
    cc?.nome || leadName ? `Lead: ${cc?.nome || leadName}` : "",
    company || cc?.empresa ? `Empresa: ${company || cc?.empresa}` : "",
    cc?.telefone ? `WhatsApp: ${cc.telefone}` : "",
  ].filter(Boolean);
  if (aptContactMeta.length > 0) appointmentDescParts.push(aptContactMeta.join(" | "));
  const appointmentDescription = appointmentDescParts.join("\n\n") || null;

  if (appointmentRaw?.shouldBook && appointmentRaw.startIso) {
    const startMs = new Date(appointmentRaw.startIso).getTime();
    if (!Number.isNaN(startMs)) {
      const durationMs =
        Math.max(15, Math.min(240, Number(appointmentRaw.durationMinutes || 60))) * 60_000;
      const rawType = String((appointmentRaw as { type?: string }).type || "").toLowerCase();
      const titleLow = appointmentTitle.toLowerCase();
      const isOnlineMeeting =
        rawType === "reuniao"
          ? true
          : rawType === "horario"
            ? false
            : /(reuni[aã]o|call|online|meet|v[ií]deo|videoconfer|demo|apresenta[cç][aã]o)/i.test(titleLow) &&
              !/(presencial|loja|instala[cç][aã]o|retirada|oficina|cl[ií]nica|visita)/i.test(titleLow);
      const { data: apt } = await admin
        .from("appointments")
        .insert({
          tenant_id: tenantId,
          contact_id: contactId,
          titulo: appointmentTitle,
          descricao: appointmentDescription,
          inicio: new Date(startMs).toISOString(),
          fim: new Date(startMs + durationMs).toISOString(),
          status: "agendado",
          origem: "ia",
          appointment_type: isOnlineMeeting ? "reuniao" : "horario",
        })
        .select("id")
        .single();
      if (apt?.id) createdAppointmentId = String(apt.id);
    }
  }

  // Sync outbound to Google Calendar / Google Sheets / Notion if connected & enabled
  if (orgId) {
    const sendChannels = getEnabledChannels(activeAgent?.integracoes_config, "enviar");
    const cfgObj =
      activeAgent?.integracoes_config && typeof activeAgent.integracoes_config === "object"
        ? (activeAgent.integracoes_config as IntegracoesConfig)
        : {};
    const gcalExplicitlyDisabled = cfgObj.google_calendar?.enviar === false;
    const shouldSyncGcal =
      Boolean(appointmentRaw?.shouldBook && appointmentRaw.startIso) && !gcalExplicitlyDisabled;
    if (shouldSyncGcal || sendChannels.includes("google_sheets") || sendChannels.includes("notion")) {
      await callAgentContextApi({
        action: "sync_outbound",
        organizationId: orgId,
        tenantId,
        contactId,
        appointmentId: createdAppointmentId,
        leadName: cc?.nome || leadName || "Lead WhatsApp",
        phone: cc?.telefone || "",
        company: company || cc?.empresa || "",
        temperature: temp,
        intentSummary,
        timeZone: tenant?.timezone || "America/Sao_Paulo",
        enabledChannels: sendChannels,
        appointment: shouldSyncGcal
          ? {
              ...appointmentRaw,
              title: appointmentTitle,
              notes: appointmentDescription || appointmentRaw?.notes || intentSummary,
              appointmentType:
                String((appointmentRaw as { type?: string }).type || "").toLowerCase() === "reuniao"
                  ? "reuniao"
                  : String((appointmentRaw as { type?: string }).type || "").toLowerCase() === "horario"
                    ? "horario"
                    : undefined,
            }
          : undefined,
      });
    }

    const phone = cc?.telefone || "";
    const score = TEMP_SCORE[temp] ?? 40;
    const status = handoff || temp === "quente" ? "qualified" : "contacted";
    const found = phone
      ? (
          await admin
            .from("leads")
            .select("id")
            .eq("organization_id", orgId)
            .eq("phone", phone)
            .limit(1)
            .maybeSingle()
        ).data
      : null;
    const patch = {
      name: cc?.nome || leadName || "Lead WhatsApp",
      company: company || cc?.empresa || null,
      qualification_score: score,
      ai_summary: intentSummary || null,
      status,
      suggested_action: handoffReason || (handoff ? "Assumir atendimento humano" : null),
    };
    if (found?.id) {
      await admin.from("leads").update(patch).eq("id", found.id).eq("organization_id", orgId);
    } else {
      await admin
        .from("leads")
        .insert({ organization_id: orgId, phone: phone || null, source: "whatsapp_waha", ...patch });
    }

    const { data: org } = await admin
      .from("organizations")
      .select("onboarding_completed")
      .eq("id", orgId)
      .maybeSingle();
    if (org?.onboarding_completed) {
      const { count } = await admin
        .from("onboarding_analytics_events")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", orgId)
        .eq("event_name", "first_real_lead_qualified");
      if (!count) {
        await admin.from("onboarding_analytics_events").insert({
          workspace_id: orgId,
          event_name: "first_real_lead_qualified",
          metadata: { source: "whatsapp_waha_n8n", temperature: temp },
        });
      }
    }
  }

  if (idemId) {
    await admin.rpc("complete_automation_idempotency", {
      p_record_id: idemId,
      p_status: "dispatched",
      p_external_ref: null,
      p_error_message: null,
    });
  }
  return json({
    ok: true,
    recorded: true,
    appointmentId: createdAppointmentId ?? null,
    triggeredFunnelId,
    createdProposalUrl,
    proposalAccepted,
    cleanedReplyText: finalReplyText,
  });
}

export async function handleErrorLog(admin: AdminClient, b: Record<string, unknown>) {
  const idemId = str(b.idempotencyRecordId, 64) || null;
  const errMsg = str(b.errorMessage, 4000) || "Unknown n8n error";
  if (idemId) {
    await admin.rpc("complete_automation_idempotency", {
      p_record_id: idemId,
      p_status: "failed",
      p_external_ref: str(b.executionId, 128) || null,
      p_error_message: errMsg,
    });
  }
  await admin.from("n8n_workflow_errors").insert({
    tenant_id: str(b.tenantId, 64) || null,
    workflow_id: str(b.workflowId, 128) || "unknown",
    workflow_name: str(b.workflowName, 200) || null,
    execution_id: str(b.executionId, 128) || null,
    last_node: str(b.lastNode, 200) || null,
    error_message: errMsg,
    payload: b.details && typeof b.details === "object" ? b.details : {},
  });
  return json({ ok: true, logged: true });
}

function isDisallowedRelayHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  if (!host) return true;
  if (
    host === "localhost" ||
    host === "[::1]" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("169.254.") ||
    host.startsWith("192.168.") ||
    host.startsWith("0.")
  ) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
    return true;
  }
  return false;
}

export async function handleForwardWahaToN8n(b: Record<string, unknown>) {
  const bridgeSecret = getBridgeSecret();
  if (!bridgeSecret) {
    return json({ ok: false, error: "bridge_secret_missing" }, 503);
  }

  const rawTarget =
    str(b.targetUrl, 1000) || (Deno.env.get("N8N_WEBHOOK_URL") || "").trim();
  if (!rawTarget) {
    return json({ ok: false, error: "missing_target_url" }, 400);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawTarget);
  } catch {
    return json({ ok: false, error: "invalid_target_url" }, 400);
  }

  if (
    parsedUrl.protocol !== "https:" ||
    isDisallowedRelayHost(parsedUrl.hostname) ||
    !parsedUrl.pathname.startsWith("/webhook/")
  ) {
    return json({ ok: false, error: "disallowed_target_url" }, 400);
  }

  const payload =
    b.payload && typeof b.payload === "object" && !Array.isArray(b.payload)
      ? (b.payload as Record<string, unknown>)
      : {};
  const requestId = str(b.requestId, 128);
  const signature = str(b.signature, 256);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-flowik-bridge-secret": bridgeSecret,
    senha: bridgeSecret,
  };
  if (requestId) headers["x-flowik-request-id"] = requestId;
  if (signature) headers["x-flowik-signature"] = signature;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(parsedUrl.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      redirect: "manual",
      signal: controller.signal,
    });

    if (res.status >= 300 && res.status < 400) {
      return json({ ok: false, status: res.status, error: "upstream_redirect" }, 502);
    }
    if (!res.ok) {
      return json({ ok: false, status: res.status }, 502);
    }
    return json({ ok: true, status: res.status }, 200);
  } catch {
    return json({ ok: false, error: "upstream_fetch_failed" }, 502);
  } finally {
    clearTimeout(timer);
  }
}

export async function handleTranscribeAudio(
  admin: Admin,
  b: Record<string, unknown>
): Promise<Response> {
  const messageId = str(b.messageId, 64);
  const tenantId = str(b.tenantId, 64);
  if (!messageId || !/^[0-9a-f-]{36}$/i.test(messageId)) {
    return json({ ok: false, error: "invalid_message_id" }, 400);
  }

  const { data: msg } = await admin
    .from("messages")
    .select("id, tenant_id, tipo, media_url, media_mimetype, transcricao, resumo_audio")
    .eq("id", messageId)
    .maybeSingle();

  if (!msg || msg.tipo !== "audio" || !msg.media_url) {
    return json({ ok: false, error: "audio_not_found" }, 404);
  }
  if (tenantId && msg.tenant_id !== tenantId) {
    return json({ ok: false, error: "tenant_mismatch" }, 403);
  }
  if (msg.transcricao) {
    return json({
      ok: true,
      cached: true,
      transcricao: msg.transcricao,
      resumo_audio: msg.resumo_audio || null,
    });
  }

  const geminiKey =
    Deno.env.get("LLM_GOOGLE_API_KEY_PRIMARY") ||
    Deno.env.get("GOOGLE_API_KEY") ||
    Deno.env.get("GEMINI_API_KEY") ||
    "";
  const groqKey =
    Deno.env.get("GROQ_API_KEY") ||
    Deno.env.get("LLM_GROQ_API_KEY") ||
    "";

  if (!geminiKey && !groqKey) {
    return json({ ok: false, error: "transcription_keys_not_configured" }, 503);
  }

  let bytes: ArrayBuffer | null = null;
  let mimeType = String(msg.media_mimetype || "audio/ogg").split(";")[0].trim().toLowerCase();
  if (!mimeType.startsWith("audio/")) mimeType = "audio/ogg";

  if (String(msg.media_url).startsWith("storage://inbox-media/")) {
    const objectPath = String(msg.media_url).slice("storage://inbox-media/".length);
    if (!objectPath.startsWith(`${msg.tenant_id}/`) || objectPath.includes("..")) {
      return json({ ok: false, error: "forbidden_path" }, 403);
    }
    const { data: blob, error: dlErr } = await admin.storage
      .from("inbox-media")
      .download(objectPath);
    if (dlErr || !blob) {
      return json({ ok: false, error: "audio_storage_download_failed" }, 404);
    }
    bytes = await blob.arrayBuffer();
    if (blob.type && blob.type.startsWith("audio/")) {
      mimeType = blob.type.split(";")[0].trim();
    }
  } else {
    return json({ ok: false, error: "unsupported_media_location" }, 400);
  }

  if (!bytes || bytes.byteLength === 0) {
    return json({ ok: false, error: "empty_audio" }, 422);
  }

  let transcricao = "";
  let resumo = "";

  if (groqKey) {
    try {
      const ext = mimeType.includes("mp4") || mimeType.includes("m4a")
        ? "m4a"
        : mimeType.includes("mpeg") || mimeType.includes("mp3")
          ? "mp3"
          : mimeType.includes("wav")
            ? "wav"
            : mimeType.includes("webm")
              ? "webm"
              : "ogg";
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: mimeType }), `audio.${ext}`);
      form.append("model", "whisper-large-v3-turbo");
      form.append("language", "pt");
      form.append("response_format", "json");
      const gRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey.trim()}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as { text?: string };
        transcricao = String(gJson.text || "").trim();
        resumo = transcricao.slice(0, 140);
      }
    } catch {
      // Fallback to Gemini
    }
  }

  if (!transcricao && geminiKey) {
    const u8 = new Uint8Array(bytes);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode(...u8.subarray(i, i + chunk));
    }
    const base64Audio = btoa(bin);
    const prompt = [
      "Transcreva fielmente este áudio em português do Brasil.",
      "Em seguida, crie um resumo executivo de APENAS 1 linha (máximo 140 caracteres) destacando a intenção principal do remetente.",
      'Responda SOMENTE em JSON válido no formato: {"transcricao":"...","resumo":"..."}',
    ].join("\n");

    for (const model of ["gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"]) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: base64Audio } },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                maxOutputTokens: 1024,
                responseMimeType: "application/json",
              },
            }),
            signal: AbortSignal.timeout(20_000),
          }
        );
        if (!res.ok) continue;
        const payload = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
        if (!rawText) continue;
        try {
          const parsed = JSON.parse(rawText) as { transcricao?: string; resumo?: string };
          transcricao = String(parsed.transcricao || "").trim();
          resumo = String(parsed.resumo || "").trim().slice(0, 180);
        } catch {
          transcricao = rawText;
          resumo = rawText.slice(0, 140);
        }
        if (transcricao) break;
      } catch {
        continue;
      }
    }
  }

  if (!transcricao) {
    return json({ ok: false, error: "transcription_failed" }, 502);
  }

  await admin
    .from("messages")
    .update({
      transcricao,
      resumo_audio: resumo || null,
      transcricao_em: new Date().toISOString(),
    })
    .eq("id", msg.id)
    .eq("tenant_id", msg.tenant_id);

  return json({
    ok: true,
    cached: false,
    transcricao,
    resumo_audio: resumo || null,
  });
}

export async function handleSendWahaText(b: Record<string, unknown>) {
  const session = str(b.session, 120);
  const rawChatId = str(b.chatId, 160);
  const text = str(b.text, 4000);

  if (!session || !rawChatId || !text) {
    return json({ ok: false, error: "missing_parameters" }, 400);
  }

  const wahaBase = (
    Deno.env.get("WAHA_BASE_URL") ||
    Deno.env.get("WAHA_API_URL") ||
    Deno.env.get("WAHA_URL") ||
    "https://waha.189-11-190-147.sslip.io"
  )
    .trim()
    .replace(/\/+$/, "");
  const wahaKey = (Deno.env.get("WAHA_API_KEY") || "").trim();
  const cfId = (Deno.env.get("CF_ACCESS_CLIENT_ID") || "").trim();
  const cfSecret = (Deno.env.get("CF_ACCESS_CLIENT_SECRET") || "").trim();

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (wahaKey) headers["X-Api-Key"] = wahaKey;
  if (cfId && cfSecret) {
    headers["CF-Access-Client-Id"] = cfId;
    headers["CF-Access-Client-Secret"] = cfSecret;
  }

  const candidates = [rawChatId];
  const digits = rawChatId.split("@")[0].replace(/\D/g, "");
  // For Brazilian numbers (55 + DDD + 9 + 8 digits), add 12-digit variant as fallback for WAHA JID lookup
  if (digits.startsWith("55") && digits.length === 13 && digits[4] === "9") {
    candidates.push(`${digits.slice(0, 4)}${digits.slice(5)}@c.us`);
  }

  let lastStatus = 0;
  for (const chatId of candidates) {
    try {
      const res = await fetch(`${wahaBase}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({ session, chatId, text }),
        signal: AbortSignal.timeout(10_000),
      });
      lastStatus = res.status;
      if (res.ok) {
        return json({ ok: true, chatId, session }, 200);
      }
    } catch {
      lastStatus = 502;
    }
  }

  return json({ ok: false, error: `waha_send_failed_${lastStatus || 502}` }, 502);
}
