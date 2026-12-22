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

const phoneOf = (alt: string, chatId: string) => {
  const pick =
    alt && !alt.endsWith("@lid") && !alt.endsWith("@g.us")
      ? alt
      : !chatId.endsWith("@lid") && !chatId.endsWith("@g.us")
        ? chatId
        : "";
  return pick ? pick.split("@")[0].split(":")[0].replace(/\D/g, "") : "";
};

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

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, organization_id, nome, plano, timezone, ia_ativa, ia_prompt")
    .eq("id", sess.tenant_id)
    .single();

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

  const { data: existingC } = await admin
    .from("contacts")
    .select("id")
    .eq("tenant_id", tenant.id)
    .eq("chat_id", chatId)
    .maybeSingle();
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

  if (ing.duplicada) return await skip("duplicate_message");
  if (!tenant.ia_ativa || ing.ia_pausada) return await skip("ai_paused");

  const { data: hc } = await admin
    .from("human_takeover_config")
    .select("mensagem")
    .eq("tenant_id", tenant.id)
    .maybeSingle();
  const handoverMsg =
    hc?.mensagem || "Estou transferindo você para um atendente humano. Aguarde um momento.";

  let planSlug = String(tenant.plano || "start");
  if (tenant.organization_id) {
    const { data: ent } = await admin.rpc("refresh_workspace_entitlements", {
      p_organization_id: tenant.organization_id,
    });
    if (ent?.plan_slug) planSlug = String(ent.plan_slug);
    if (ent?.read_only || ent?.ai_paused) return await skip("workspace_read_only_or_ai_paused");

    const { data: qRaw } = await admin.rpc("consume_tenant_automation_quota", {
      p_tenant_id: tenant.id,
      p_count_lead: isNewLead,
    });
    if ((qRaw as { allowed?: boolean })?.allowed === false) {
      return await skip(String((qRaw as { reason?: string })?.reason || "quota_exceeded"));
    }

    const creditAction =
      tipo === "audio" ? "audio" : tipo === "imagem" ? "image" : tipo === "pdf" ? "pdf" : "text";
    const { data: cRaw } = await admin.rpc("reserve_and_debit_ai_credits", {
      p_organization_id: tenant.organization_id,
      p_action_type: creditAction,
      p_idempotency_key: `ai:${idemKey}`,
      p_actor_user_id: null,
      p_metadata: { session, tipo, contactId },
    });
    if ((cRaw as { allowed?: boolean })?.allowed === false) {
      await admin
        .from("contacts")
        .update({ ia_pausada: true })
        .eq("id", contactId)
        .eq("tenant_id", tenant.id);
      return await skip("ai_credits_exhausted", handoverMsg);
    }
  }

  // Load tenant agents & routing rules
  const [{ data: rules }, { data: activeAgents }] = await Promise.all([
    admin
      .from("routing_rules")
      .select("condicao, valor, destino, agente_id")
      .eq("tenant_id", tenant.id)
      .order("ordem", { ascending: true }),
    admin
      .from("ai_agents")
      .select("id, nome, personalidade, prompt, horarios, transferir_apos_minutos, atualizado_em")
      .eq("tenant_id", tenant.id)
      .eq("ativo", true)
      .order("criado_em", { ascending: true }),
  ]);

  const defaultAgent = activeAgents?.[0] ?? null;
  const tz = tenant.timezone || "America/Sao_Paulo";
  const defaultHoursEval = evaluateAgentHours(defaultAgent?.horarios, tz);

  let selectedAgentId: string | null = null;
  const lower = rawBody.toLowerCase();
  for (const r of rules || []) {
    const val = String(r.valor || "").toLowerCase().trim();
    const hit =
      r.condicao === "sempre" ||
      (r.condicao === "primeiro_contato" && isNewLead) ||
      (r.condicao === "horario" && defaultHoursEval.isOutside) ||
      (r.condicao === "palavra_chave" &&
        val &&
        val
          .split(",")
          .map((kw) => kw.trim())
          .some((kw) => kw && lower.includes(kw)));
    if (hit) {
      if (r.destino === "humano") {
        await admin
          .from("contacts")
          .update({ ia_pausada: true })
          .eq("id", contactId)
          .eq("tenant_id", tenant.id);
        return await skip("routed_to_human", handoverMsg);
      }
      if (r.agente_id) selectedAgentId = String(r.agente_id);
      break;
    }
  }

  const agent =
    (selectedAgentId ? (activeAgents || []).find((a) => a.id === selectedAgentId) : null) ||
    defaultAgent;
  const hoursEval = evaluateAgentHours(agent?.horarios, tz);

  let kq = admin
    .from("agent_knowledge")
    .select("titulo, conteudo")
    .eq("tenant_id", tenant.id);
  let sq = admin
    .from("agent_skills")
    .select("nome, descricao, webhook_url")
    .eq("tenant_id", tenant.id);
  if (agent?.id) {
    kq = kq.eq("agent_id", agent.id);
    sq = sq.eq("agent_id", agent.id);
  }

  const [{ data: kn }, { data: sk }, { data: prods }, { data: fc }, { data: activeFlows }] =
    await Promise.all([
      kq.limit(25),
      sq.limit(25),
      admin
        .from("products")
        .select("nome, categoria, preco, descricao")
        .eq("tenant_id", tenant.id)
        .eq("ativo", true)
        .limit(20),
      admin
        .from("contacts")
        .select("nome, empresa, telefone, notas, tags, stage_id, lead_temperature")
        .eq("id", contactId)
        .eq("tenant_id", tenant.id)
        .maybeSingle(),
      admin
        .from("automation_flows")
        .select("id, nome, gatilho, descricao, definicao, execucoes_total")
        .eq("tenant_id", tenant.id)
        .eq("ativo", true),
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

    if (acoes.mover_stage_id && typeof acoes.mover_stage_id === "string" && isValidUuid(acoes.mover_stage_id)) {
      const { data: stageRow } = await admin
        .from("pipeline_stages")
        .select("id")
        .eq("id", acoes.mover_stage_id)
        .eq("tenant_id", tenant.id)
        .maybeSingle();
      if (stageRow?.id) {
        nextStageId = String(stageRow.id);
      }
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

  parts.push(`[HORÁRIOS DE ATENDIMENTO DO AGENTE]\n${hoursEval.summary}`);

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
              `- ${p.nome}${p.categoria ? ` (${p.categoria})` : ""}${p.preco != null ? ` - R$ ${p.preco}` : ""}${p.descricao ? `: ${str(p.descricao, 240)}` : ""}`
          )
          .join("\n")
    );
  }

  if (fc) {
    parts.push(
      `[DADOS DO CONTATO ATUAL]\nnome="${fc.nome || pushName || "não informado"}", empresa="${fc.empresa || "não informado"}", telefone="${fc.telefone || phone || "não informado"}", temperatura_anterior="${fc.lead_temperature || "nao_classificado"}"${fc.notas ? `\nNotas internas: ${str(fc.notas, 600)}` : ""}`
    );
  }

  if (flowDirectives.length > 0) {
    parts.push(`[FLUXOS ATIVOS ACIONADOS]\n${flowDirectives.join("\n")}`);
  }

  const identityFingerprint = fnv1aHex(
    `${agent?.id || "none"}|${agent?.nome || ""}|${agent?.personalidade || ""}|${effectivePrompt}|${(kn || []).length}|${(sk || []).length}`
  );
  const sessionKey = `flwk-${String(tenant.id).replace(/-/g, "").slice(0, 8)}-${contactId.replace(/-/g, "").slice(0, 16)}-${identityFingerprint}`;

  return json({
    ok: true,
    shouldReply: true,
    skipReason: "",
    tenantId: tenant.id,
    organizationId: tenant.organization_id ?? null,
    contactId,
    messageId: ing.message_id ?? null,
    idempotencyRecordId,
    timezone: tz,
    planSlug,
    sessionKey,
    systemContext: parts.join("\n\n"),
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
  const rawT = str(b.temperature, 32).toLowerCase();
  const temp = VALID_TEMPS.has(rawT) ? rawT : "nao_classificado";
  const handoff = Boolean(b.shouldHandoffHuman);

  if (!tenantId || !contactId) {
    return json({ ok: false, error: "tenantId and contactId are required" }, 400);
  }

  if (replyText) {
    await admin.from("messages").insert({
      tenant_id: tenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "ia",
      tipo: "texto",
      conteudo: replyText,
      enviada_em: new Date().toISOString(),
    });
  }

  const { data: cc } = await admin
    .from("contacts")
    .select("nome, empresa, telefone, tags, notas, ia_pausada")
    .eq("id", contactId)
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const tags = (Array.isArray(cc?.tags) ? cc.tags : []).filter((t) => !String(t).startsWith("temp:"));
  if (temp !== "nao_classificado") tags.push(`temp:${temp}`);
  const notas = handoffReason
    ? [cc?.notas || "", `[IA Handoff ${new Date().toISOString()}] ${handoffReason}`]
        .filter(Boolean)
        .join("\n")
    : cc?.notas ?? null;

  await admin
    .from("contacts")
    .update({
      nome: cc?.nome || leadName || null,
      empresa: company || cc?.empresa || null,
      lead_temperature: temp,
      intent_summary: intentSummary || null,
      tags,
      notas,
      ia_pausada: handoff ? true : Boolean(cc?.ia_pausada),
    })
    .eq("id", contactId)
    .eq("tenant_id", tenantId);

  if (orgId) {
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
  return json({ ok: true, recorded: true });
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
