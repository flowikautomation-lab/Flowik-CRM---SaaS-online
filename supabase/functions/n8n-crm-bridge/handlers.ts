import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type AdminClient = ReturnType<typeof createClient>;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-flowik-bridge-secret, senha",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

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
  const pick = alt && !alt.endsWith("@lid") && !alt.endsWith("@g.us")
    ? alt
    : !chatId.endsWith("@lid") && !chatId.endsWith("@g.us") ? chatId : "";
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
const TEMP_SCORE: Record<string, number> = { quente: 90, morno: 60, frio: 25, nao_classificado: 40 };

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

  if (!session || !chatId || !externalId) return json({ ok: false, error: "session, chatId and externalId are required" }, 400);

  const { data: sess } = await admin.from("whatsapp_sessions").select("id, tenant_id").eq("session_name", session).maybeSingle();
  if (!sess?.tenant_id) return json({ ok: true, shouldReply: false, skipReason: "session_not_registered", handoverMessage: "" });

  const { data: tenant } = await admin.from("tenants").select("id, organization_id, nome, plano, timezone, ia_ativa, ia_prompt, business_address, google_maps_url, crm_preferences").eq("id", sess.tenant_id).single();
  if (!tenant) return json({ ok: true, shouldReply: false, skipReason: "tenant_not_found", handoverMessage: "" });

  const { data: idemRaw, error: idemErr } = await admin.rpc("reserve_automation_idempotency", {
    p_tenant_id: tenant.id, p_workflow_code: "WF-02", p_idempotency_key: idemKey, p_lock_seconds: 300,
  });
  if (idemErr) throw idemErr;
  const idem = (idemRaw || {}) as { duplicate?: boolean; record_id?: string };
  if (idem.duplicate) return json({ ok: true, shouldReply: false, skipReason: "duplicate_event", idempotencyRecordId: idem.record_id ?? null, handoverMessage: "" });
  const idempotencyRecordId = idem.record_id ?? null;

  const { data: existingC } = await admin.from("contacts").select("id").eq("tenant_id", tenant.id).eq("chat_id", chatId).maybeSingle();
  const isNewLead = !existingC?.id;
  const phone = phoneOf(senderAlt, chatId);

  const { data: ingRaw, error: ingErr } = await admin.rpc("ingest_message", {
    p_session_name: session, p_chat_id: chatId, p_telefone: phone, p_nome: pushName || null,
    p_direcao: "in", p_remetente: "lead", p_tipo: tipo, p_conteudo: rawBody || `[${tipo}]`,
    p_external_id: externalId, p_enviada_em: new Date().toISOString(), p_media_url: mediaUrl,
  });
  if (ingErr) throw ingErr;
  const ing = (ingRaw || {}) as { contact_id?: string; message_id?: string; duplicada?: boolean; ia_pausada?: boolean };
  const contactId = String(ing.contact_id || existingC?.id || "");

  const skip = async (skipReason: string, handoverMessage = "") => {
    if (idempotencyRecordId) {
      await admin.rpc("complete_automation_idempotency", {
        p_record_id: idempotencyRecordId, p_status: "dispatched", p_external_ref: ing.message_id ?? null, p_error_message: null,
      });
    }
    return json({ ok: true, shouldReply: false, skipReason, tenantId: tenant.id, organizationId: tenant.organization_id ?? null, contactId, messageId: ing.message_id ?? null, idempotencyRecordId, handoverMessage });
  };

  // Note: Do NOT skip when ing.duplicada is true because /api/webhooks/waha persists
  // the inbound message first for instant Inbox updates. True dedup is already enforced
  // by reserve_automation_idempotency (WF-02) above.
  if (!tenant.ia_ativa || ing.ia_pausada) return await skip("ai_paused");

  // Run independent lookups in parallel to cut reply latency significantly
  const [hcRes, rulesRes, agentsRes, prodsRes, fcRes] = await Promise.all([
    admin.from("human_takeover_config").select("mensagem").eq("tenant_id", tenant.id).maybeSingle(),
    admin.from("routing_rules").select("condicao, valor, destino, agente_id").eq("tenant_id", tenant.id).order("ordem", { ascending: true }),
    admin.from("ai_agents").select("id, nome, personalidade, prompt, empresa_info, ativo").eq("tenant_id", tenant.id).eq("ativo", true).order("criado_em", { ascending: true }),
    admin.from("products").select("nome, categoria, preco, descricao").eq("tenant_id", tenant.id).eq("ativo", true).limit(20),
    admin.from("contacts").select("nome, empresa, telefone, notas, lead_temperature").eq("id", contactId).eq("tenant_id", tenant.id).maybeSingle(),
  ]);
  const hc = hcRes.data;
  const handoverMsg = hc?.mensagem || "Estou transferindo você para um atendente humano. Aguarde um momento.";

  let planSlug = String(tenant.plano || "start");
  if (tenant.organization_id) {
    const { data: ent } = await admin.rpc("refresh_workspace_entitlements", { p_organization_id: tenant.organization_id });
    if (ent?.plan_slug) planSlug = String(ent.plan_slug);
    if (ent?.read_only || ent?.ai_paused) return await skip("workspace_read_only_or_ai_paused");

    const creditAction = tipo === "audio" ? "audio" : tipo === "imagem" ? "image" : tipo === "pdf" ? "pdf" : "text";
    const [qRes, cRes] = await Promise.all([
      admin.rpc("consume_tenant_automation_quota", { p_tenant_id: tenant.id, p_count_lead: isNewLead }),
      admin.rpc("reserve_and_debit_ai_credits", {
        p_organization_id: tenant.organization_id, p_action_type: creditAction,
        p_idempotency_key: `ai:${idemKey}`, p_actor_user_id: null, p_metadata: { session, tipo, contactId },
      }),
    ]);
    if ((qRes.data as { allowed?: boolean })?.allowed === false) return await skip(String((qRes.data as { reason?: string })?.reason || "quota_exceeded"));
    if ((cRes.data as { allowed?: boolean })?.allowed === false) {
      await admin.from("contacts").update({ ia_pausada: true }).eq("id", contactId).eq("tenant_id", tenant.id);
      return await skip("ai_credits_exhausted", handoverMsg);
    }
  }

  const rules = rulesRes.data;
  let selectedAgentId: string | null = null;
  const lower = rawBody.toLowerCase();
  for (const r of rules || []) {
    const val = String(r.valor || "").toLowerCase().trim();
    const hit = r.condicao === "sempre" || (r.condicao === "primeiro_contato" && isNewLead) || (r.condicao === "palavra_chave" && val && lower.includes(val));
    if (hit) {
      if (r.destino === "humano") {
        await admin.from("contacts").update({ ia_pausada: true }).eq("id", contactId).eq("tenant_id", tenant.id);
        return await skip("routed_to_human", handoverMsg);
      }
      if (r.agente_id) selectedAgentId = String(r.agente_id);
      break;
    }
  }

  const activeAgents = agentsRes.data || [];
  const agent = (selectedAgentId ? activeAgents.find((a) => a.id === selectedAgentId) : null) ?? activeAgents[0] ?? null;

  let kq = admin.from("agent_knowledge").select("titulo, conteudo").eq("tenant_id", tenant.id);
  if (agent?.id) kq = kq.eq("agent_id", agent.id);
  const { data: kn } = await kq.limit(15);
  const prods = prodsRes.data;
  const fc = fcRes.data;

  const parts = [`Empresa/Workspace: ${tenant.nome}`, `Fuso horário: ${tenant.timezone || "America/Sao_Paulo"}`, `Agente: ${agent?.nome || "Assistente Comercial"}`];
  const empInfo = (agent?.empresa_info && typeof agent.empresa_info === "object" && !Array.isArray(agent.empresa_info) ? agent.empresa_info : {}) as Record<string, unknown>;
  const prefLoc = ((tenant.crm_preferences as Record<string, unknown> | null)?.business_location || {}) as Record<string, unknown>;
  const bizAddress = str(tenant.business_address || prefLoc.address || empInfo.localizacao, 300);
  const bizMapsUrl = str(tenant.google_maps_url || prefLoc.google_maps_url || empInfo.google_maps_url, 500);
  if (bizAddress) parts.push(`Endereço do negócio: ${bizAddress}`);
  if (bizMapsUrl) parts.push(`Link do Google Maps: ${bizMapsUrl} (IMPORTANTE: sempre que o cliente pedir endereço, localização ou como chegar, envie exatamente este link do Google Maps.)`);
  if (agent?.personalidade) parts.push(`Personalidade/Tom: ${str(agent.personalidade, 600)}`);
  if (agent?.prompt) parts.push(`Instruções do workspace: ${str(agent.prompt, 2500)}`);
  else if (tenant.ia_prompt) parts.push(`Instruções do workspace: ${str(tenant.ia_prompt, 2500)}`);
  if (fc) {
    parts.push(`Contato atual: nome="${fc.nome || pushName || "não informado"}", empresa="${fc.empresa || "não informado"}", telefone="${fc.telefone || phone || "não informado"}", temperatura_anterior="${fc.lead_temperature || "nao_classificado"}"`);
    if (fc.notas) parts.push(`Notas internas: ${str(fc.notas, 600)}`);
  }
  if (kn?.length) parts.push("Base de conhecimento:\n" + kn.map((k) => `- ${k.titulo}: ${str(k.conteudo, 400)}`).join("\n"));
  if (prods?.length) parts.push("Catálogo ativo:\n" + prods.map((p) => `- ${p.nome}${p.categoria ? ` (${p.categoria})` : ""}${p.preco != null ? ` - R$ ${p.preco}` : ""}${p.descricao ? `: ${str(p.descricao, 180)}` : ""}`).join("\n"));

  const sessionKey = `flwk-${String(tenant.id).replace(/-/g, "").slice(0, 8)}-${contactId.replace(/-/g, "").slice(0, 24)}`;
  return json({
    ok: true, shouldReply: true, skipReason: "", tenantId: tenant.id, organizationId: tenant.organization_id ?? null,
    contactId, messageId: ing.message_id ?? null, idempotencyRecordId, timezone: tenant.timezone || "America/Sao_Paulo",
    planSlug, sessionKey, systemContext: parts.join("\n\n"), handoverMessage: "",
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

  if (!tenantId || !contactId) return json({ ok: false, error: "tenantId and contactId are required" }, 400);

  if (replyText) {
    await admin.from("messages").insert({
      tenant_id: tenantId, contact_id: contactId, direcao: "out", remetente: "ia",
      tipo: "texto", conteudo: replyText, enviada_em: new Date().toISOString(),
    });
  }

  const { data: cc } = await admin.from("contacts").select("nome, empresa, telefone, tags, notas, ia_pausada").eq("id", contactId).eq("tenant_id", tenantId).maybeSingle();
  const tags = (Array.isArray(cc?.tags) ? cc.tags : []).filter((t) => !String(t).startsWith("temp:"));
  if (temp !== "nao_classificado") tags.push(`temp:${temp}`);
  const notas = handoffReason ? [cc?.notas || "", `[IA Handoff ${new Date().toISOString()}] ${handoffReason}`].filter(Boolean).join("\n") : cc?.notas ?? null;

  await admin.from("contacts").update({
    nome: cc?.nome || leadName || null, empresa: company || cc?.empresa || null,
    lead_temperature: temp, intent_summary: intentSummary || null, tags, notas,
    ia_pausada: handoff ? true : Boolean(cc?.ia_pausada),
  }).eq("id", contactId).eq("tenant_id", tenantId);

  if (orgId) {
    const phone = cc?.telefone || "";
    const score = TEMP_SCORE[temp] ?? 40;
    const status = handoff || temp === "quente" ? "qualified" : "contacted";
    const found = phone ? (await admin.from("leads").select("id").eq("organization_id", orgId).eq("phone", phone).limit(1).maybeSingle()).data : null;
    const patch = {
      name: cc?.nome || leadName || "Lead WhatsApp", company: company || cc?.empresa || null,
      qualification_score: score, ai_summary: intentSummary || null, status,
      suggested_action: handoffReason || (handoff ? "Assumir atendimento humano" : null),
    };
    if (found?.id) await admin.from("leads").update(patch).eq("id", found.id).eq("organization_id", orgId);
    else await admin.from("leads").insert({ organization_id: orgId, phone: phone || null, source: "whatsapp_waha", ...patch });

    const { data: org } = await admin.from("organizations").select("onboarding_completed").eq("id", orgId).maybeSingle();
    if (org?.onboarding_completed) {
      const { count } = await admin.from("onboarding_analytics_events").select("id", { count: "exact", head: true }).eq("workspace_id", orgId).eq("event_name", "first_real_lead_qualified");
      if (!count) {
        await admin.from("onboarding_analytics_events").insert({ workspace_id: orgId, event_name: "first_real_lead_qualified", metadata: { source: "whatsapp_waha_n8n", temperature: temp } });
      }
    }
  }

  if (idemId) await admin.rpc("complete_automation_idempotency", { p_record_id: idemId, p_status: "dispatched", p_external_ref: null, p_error_message: null });
  return json({ ok: true, recorded: true });
}

export async function handleErrorLog(admin: AdminClient, b: Record<string, unknown>) {
  const idemId = str(b.idempotencyRecordId, 64) || null;
  const errMsg = str(b.errorMessage, 4000) || "Unknown n8n error";
  if (idemId) await admin.rpc("complete_automation_idempotency", { p_record_id: idemId, p_status: "failed", p_external_ref: str(b.executionId, 128) || null, p_error_message: errMsg });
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
