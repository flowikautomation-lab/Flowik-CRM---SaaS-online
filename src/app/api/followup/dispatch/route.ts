import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { disconnectAllExpiredTrialSessions } from "@/lib/whatsapp/trial-cleanup";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";

function eqConst(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function isAuthorized(req: NextRequest): boolean {
  const provided =
    req.headers.get("x-flowik-bridge-secret") || req.headers.get("senha") || "";
  const validSecrets = [
    readServerEnv("N8N_BRIDGE_SECRET"),
    readServerEnv("N8N_WEBHOOK_SECRET"),
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET"),
    readServerEnv("N8N_WEBHOOK_HMAC_SECRET"),
  ].filter((s): s is string => Boolean(s));

  if (provided && validSecrets.some((s) => eqConst(provided, s))) {
    return true;
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (bearer && serviceRoleKey && eqConst(bearer, serviceRoleKey)) {
    return true;
  }

  return false;
}

function isInsideWindow(
  timeZone: string,
  startHHMM: string,
  endHHMM: string,
  diasSemana: number[]
): boolean {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || "America/Sao_Paulo",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const dayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const wk = parts.find((p) => p.type === "weekday")?.value || "Mon";
    const hh = parts.find((p) => p.type === "hour")?.value || "09";
    const mm = parts.find((p) => p.type === "minute")?.value || "00";
    const currentDay = dayMap[wk] ?? 1;
    if (diasSemana.length > 0 && !diasSemana.includes(currentDay)) return false;

    const currentMins = Number(hh) * 60 + Number(mm);
    const [sh, sm] = (startHHMM || "09:00").split(":").map(Number);
    const [eh, em] = (endHHMM || "18:00").split(":").map(Number);
    const startMins = (sh || 9) * 60 + (sm || 0);
    const endMins = (eh || 18) * 60 + (em || 0);
    return currentMins >= startMins && currentMins <= endMins;
  } catch {
    return true;
  }
}

async function generateAiFollowUpText(params: {
  admin: SupabaseClient;
  tenantId: string;
  contactId: string;
  contactName: string;
  template: string;
  instruction: string | null;
}): Promise<string> {
  const firstName = (params.contactName || "tudo bem").split(" ")[0];
  const fallback = params.template.replace(/\{nome\}/gi, firstName).trim();

  const geminiKey = readServerEnv("GEMINI_API_KEY") || readServerEnv("GOOGLE_AI_API_KEY");
  const openAiKey = readServerEnv("OPENAI_API_KEY");
  if (!geminiKey && !openAiKey) return fallback;

  const { data: recentMsgs } = await params.admin
    .from("messages")
    .select("remetente, conteudo")
    .eq("tenant_id", params.tenantId)
    .eq("contact_id", params.contactId)
    .order("enviada_em", { ascending: false })
    .limit(6);

  const history = (recentMsgs || [])
    .reverse()
    .map((m) => `${m.remetente === "lead" ? "Cliente" : "Atendente"}: ${String(m.conteudo || "").slice(0, 220)}`)
    .join("\n");

  const prompt = [
    "Você é um assistente comercial educado e direto.",
    params.instruction ? `Instrução: ${params.instruction}` : "Envie um follow-up curto e consultivo.",
    `Nome do cliente: ${firstName}.`,
    `Mensagem base de referência: ${fallback}`,
    history ? `Histórico recente:\n${history}` : "",
    "Escreva apenas a mensagem final de follow-up (1 a 3 frases curtas, sem aspas).",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    if (geminiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.5, maxOutputTokens: 160 },
          }),
          signal: controller.signal,
        }
      ).finally(() => clearTimeout(timer));
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const generated = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (generated && generated.length >= 10) return generated.slice(0, 500);
      }
    }

    if (openAiKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 160,
          temperature: 0.5,
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const generated = json.choices?.[0]?.message?.content?.trim();
        if (generated && generated.length >= 10) return generated.slice(0, 500);
      }
    }
  } catch (err) {
    // Log internally for Super ADM only; never expose LLM outages to clients
    try {
      await params.admin.from("n8n_workflow_errors").insert({
        tenant_id: params.tenantId,
        workflow_name: "followup-ai-fallback",
        error_message:
          err instanceof Error
            ? `Follow-up IA fallback acionado: ${err.message.slice(0, 200)}`
            : "Follow-up IA fallback acionado",
      });
    } catch {
      // Non-blocking
    }
  }

  return fallback;
}

/**
 * POST /api/followup/dispatch
 * Internal endpoint invoked by n8n Schedule Trigger (or cron) to:
 * 1) Automatically discover leads eligible for active follow-up rules (including 24h & 48h).
 * 2) Personalize via AI (with silent template fallback) and send via WhatsApp.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "db_unavailable" }, { status: 503 });
  }

  const expiredCleanup = await disconnectAllExpiredTrialSessions(admin).catch(() => ({
    workspacesChecked: 0,
    disconnected: 0,
    errors: 1,
  }));

  const wahaCfg = getWahaRuntimeConfig(req.nextUrl.origin);
  const wahaBase = wahaCfg.baseUrl;
  const wahaKey = wahaCfg.apiKey || "";
  const cfHeaders = buildCfAccessHeaders(wahaCfg);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let enqueued = 0;

  // Phase 1: Automatic discovery of eligible leads per active rule (24h, 48h, etc.)
  // Batch tenant timezones, cache tenant_access_internal, skip rules outside window,
  // and batch follow_up_queue dedup checks to avoid N+1 DB load on every tick.
  const { data: activeRules } = await admin
    .from("follow_up_rules")
    .select(
      "id, tenant_id, atraso_horas, temperatura_alvo, mensagem_template, gatilho, horario_inicio, horario_fim, dias_semana"
    )
    .eq("ativo", true)
    .limit(80);

  const uniqueRuleTenantIds = Array.from(
    new Set((activeRules || []).map((r) => String(r.tenant_id || "")).filter(Boolean))
  );
  const tenantTzMap = new Map<string, string>();
  const tenantAllowedMap = new Map<string, boolean>();

  if (uniqueRuleTenantIds.length > 0) {
    const [{ data: ruleTenants }] = await Promise.all([
      admin.from("tenants").select("id, timezone").in("id", uniqueRuleTenantIds),
      Promise.all(
        uniqueRuleTenantIds.map(async (tid) => {
          const { data: access } = await admin.rpc("tenant_access_internal", {
            p_tenant: tid,
          });
          tenantAllowedMap.set(tid, access !== "bloqueado");
        })
      ),
    ]);
    for (const t of ruleTenants || []) {
      tenantTzMap.set(String(t.id), String(t.timezone || "America/Sao_Paulo"));
    }
  }

  for (const rule of activeRules || []) {
    try {
      const tid = String(rule.tenant_id || "");
      if (!tenantAllowedMap.get(tid)) continue;

      if (
        !isInsideWindow(
          tenantTzMap.get(tid) || "America/Sao_Paulo",
          rule.horario_inicio,
          rule.horario_fim,
          Array.isArray(rule.dias_semana) ? rule.dias_semana : [1, 2, 3, 4, 5]
        )
      ) {
        continue;
      }

      const delayHours = Math.max(1, Math.min(720, Number(rule.atraso_horas) || 24));
      const upperCutoff = new Date(nowMs - delayHours * 3600_000).toISOString();
      const lowerCutoff = new Date(nowMs - (delayHours + 72) * 3600_000).toISOString();

      let contactsQuery = admin
        .from("contacts")
        .select("id, nome, telefone, ultima_msg_em, lead_temperature")
        .eq("tenant_id", rule.tenant_id)
        .eq("ia_pausada", false)
        .not("telefone", "is", null)
        .not("ultima_msg_em", "is", null)
        .lte("ultima_msg_em", upperCutoff)
        .gte("ultima_msg_em", lowerCutoff)
        .limit(15);

      if (rule.temperatura_alvo && rule.temperatura_alvo !== "todos") {
        contactsQuery = contactsQuery.eq("lead_temperature", rule.temperatura_alvo);
      }

      const { data: candidates } = await contactsQuery;
      const validCandidates = (candidates || []).filter((c) => Boolean(c.ultima_msg_em));
      if (validCandidates.length === 0) continue;

      const candidateIds = validCandidates.map((c) => String(c.id));
      const { data: existingRows } = await admin
        .from("follow_up_queue")
        .select("contact_id, criado_em")
        .eq("tenant_id", rule.tenant_id)
        .eq("rule_id", rule.id)
        .in("contact_id", candidateIds)
        .gte("criado_em", lowerCutoff);

      const lastQueueByContact = new Map<string, number>();
      for (const eq of existingRows || []) {
        const cid = String(eq.contact_id || "");
        const ts = eq.criado_em ? new Date(eq.criado_em).getTime() : 0;
        if (ts > (lastQueueByContact.get(cid) || 0)) {
          lastQueueByContact.set(cid, ts);
        }
      }

      const toInsert = validCandidates
        .filter((c) => {
          const lastMsgMs = new Date(String(c.ultima_msg_em)).getTime();
          const lastQueuedMs = lastQueueByContact.get(String(c.id)) || 0;
          return lastQueuedMs < lastMsgMs;
        })
        .map((c) => ({
          tenant_id: rule.tenant_id,
          rule_id: rule.id,
          contact_id: c.id,
          status: "pendente",
          mensagem_final: null,
          agendado_para: nowIso,
          tentativas: 0,
        }));

      if (toInsert.length > 0) {
        const { error: insErr } = await admin.from("follow_up_queue").insert(toInsert);
        if (!insErr) enqueued += toInsert.length;
      }
    } catch {
      // Continue scanning other rules
    }
  }

  // Phase 2: Process due queue rows (limit 20 per tick to protect workers)
  const { data: dueRows, error: dueErr } = await admin
    .from("follow_up_queue")
    .select("id, tenant_id, rule_id, contact_id, mensagem_final, tentativas")
    .eq("status", "pendente")
    .lte("agendado_para", nowIso)
    .order("agendado_para", { ascending: true })
    .limit(20);

  if (dueErr) {
    return NextResponse.json({ error: dueErr.message }, { status: 500 });
  }

  const summary = {
    enqueued,
    checked: dueRows?.length || 0,
    sent: 0,
    deferred: 0,
    failed: 0,
  };

  for (const row of dueRows || []) {
    try {
      const [{ data: tenant }, { data: rule }, { data: contact }, { data: tenantSession }] =
        await Promise.all([
          admin.from("tenants").select("id, organization_id, timezone").eq("id", row.tenant_id).maybeSingle(),
          row.rule_id
            ? admin
                .from("follow_up_rules")
                .select(
                  "ativo, mensagem_template, instrucao_ia, usar_ia, horario_inicio, horario_fim, dias_semana"
                )
                .eq("id", row.rule_id)
                .eq("tenant_id", row.tenant_id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          row.contact_id
            ? admin
                .from("contacts")
                .select("id, nome, telefone, chat_id, lead_temperature")
                .eq("id", row.contact_id)
                .eq("tenant_id", row.tenant_id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          admin
            .from("whatsapp_sessions")
            .select("session_name, waha_session_name, status, connection_status")
            .eq("tenant_id", row.tenant_id)
            .or("connection_status.eq.connected,status.eq.WORKING,status.eq.CONNECTED")
            .order("atualizado_em", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

      let session = tenantSession;
      if (!session && tenant?.organization_id) {
        const { data: wsSession } = await admin
          .from("whatsapp_sessions")
          .select("session_name, waha_session_name, status, connection_status")
          .eq("workspace_id", tenant.organization_id)
          .or("connection_status.eq.connected,status.eq.WORKING,status.eq.CONNECTED")
          .order("atualizado_em", { ascending: false })
          .limit(1)
          .maybeSingle();
        session = wsSession;
      }

      const activeWahaSession = session?.waha_session_name || session?.session_name || "";
      if (!contact?.telefone || !activeWahaSession || !wahaBase) {
        await admin
          .from("follow_up_queue")
          .update({
            status: "falha",
            tentativas: (row.tentativas || 0) + 1,
            erro: !contact?.telefone
              ? "Contato sem telefone válido."
              : "Sessão WAHA desconectada ou não configurada.",
          })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        summary.failed += 1;
        continue;
      }

      if (rule && !rule.ativo) {
        await admin
          .from("follow_up_queue")
          .update({ status: "cancelado", erro: "Regra pausada antes do envio." })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        continue;
      }

      if (
        rule &&
        !isInsideWindow(
          tenant?.timezone || "America/Sao_Paulo",
          rule.horario_inicio,
          rule.horario_fim,
          Array.isArray(rule.dias_semana) ? rule.dias_semana : [1, 2, 3, 4, 5]
        )
      ) {
        await admin
          .from("follow_up_queue")
          .update({ agendado_para: new Date(Date.now() + 60 * 60_000).toISOString() })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        summary.deferred += 1;
        continue;
      }

      const rawTemplate = row.mensagem_final || rule?.mensagem_template || "";
      const text =
        !row.mensagem_final && rule?.usar_ia && contact.id
          ? await generateAiFollowUpText({
              admin,
              tenantId: row.tenant_id,
              contactId: contact.id,
              contactName: contact.nome || "cliente",
              template: rawTemplate,
              instruction: rule.instrucao_ia ?? null,
            })
          : rawTemplate
              .replace(/\{nome\}/gi, (contact.nome || "tudo bem").split(" ")[0])
              .trim();

      const digits = contact.telefone.replace(/\D/g, "");
      if (!text || digits.length < 8) {
        await admin
          .from("follow_up_queue")
          .update({ status: "falha", erro: "Mensagem vazia ou telefone inválido." })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        summary.failed += 1;
        continue;
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...cfHeaders,
      };
      if (wahaKey) headers["X-Api-Key"] = wahaKey;

      const { data: waQuota } = await admin.rpc("check_and_record_whatsapp_outbound", {
        p_tenant_id: row.tenant_id,
      });
      if ((waQuota as { allowed?: boolean } | null)?.allowed === false) {
        await admin
          .from("follow_up_queue")
          .update({
            status: "cancelado",
            erro: "Limite mensal de mensagens do WhatsApp atingido.",
          })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        continue;
      }

      if (tenant?.organization_id) {
        const { data: creditRes } = await admin.rpc("reserve_and_debit_ai_credits", {
          p_organization_id: tenant.organization_id,
          p_action_type: "text",
          p_idempotency_key: `followup:${row.id}`,
          p_actor_user_id: null,
          p_metadata: { source: "followup_dispatch", queue_id: row.id },
        });
        if ((creditRes as { allowed?: boolean } | null)?.allowed === false) {
          await admin
            .from("follow_up_queue")
            .update({
              status: "cancelado",
              erro: "Créditos de IA esgotados para envio automático.",
            })
            .eq("id", row.id)
            .eq("tenant_id", row.tenant_id);
          continue;
        }
      }

      const outboundChatId =
        contact.chat_id && String(contact.chat_id).includes("@")
          ? String(contact.chat_id)
          : `${digits}@c.us`;
      const sendRes = await fetch(`${wahaBase}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: activeWahaSession,
          chatId: outboundChatId,
          text,
        }),
      });

      if (!sendRes.ok) {
        throw new Error(`WAHA HTTP ${sendRes.status}`);
      }

      await admin
        .from("follow_up_queue")
        .update({
          status: "enviado",
          mensagem_final: text,
          enviado_em: new Date().toISOString(),
          tentativas: (row.tentativas || 0) + 1,
          erro: null,
        })
        .eq("id", row.id)
        .eq("tenant_id", row.tenant_id);

      await admin.from("messages").insert({
        tenant_id: row.tenant_id,
        contact_id: contact.id,
        direcao: "out",
        remetente: "ia",
        tipo: "texto",
        conteudo: text,
      });

      summary.sent += 1;
    } catch (err) {
      await admin
        .from("follow_up_queue")
        .update({
          status: (row.tentativas || 0) >= 2 ? "falha" : "pendente",
          tentativas: (row.tentativas || 0) + 1,
          erro: err instanceof Error ? err.message : "Erro ao disparar follow-up.",
          agendado_para: new Date(Date.now() + 15 * 60_000).toISOString(),
        })
        .eq("id", row.id)
        .eq("tenant_id", row.tenant_id);
      summary.failed += 1;
    }
  }

  return NextResponse.json(
    { ok: true, expiredTrialsDisconnected: expiredCleanup.disconnected, ...summary },
    { headers: { "Cache-Control": "no-store" } }
  );
}
