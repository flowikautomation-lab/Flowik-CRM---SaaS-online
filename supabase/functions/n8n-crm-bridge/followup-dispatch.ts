import { json } from "./handlers.ts";

// deno-lint-ignore no-explicit-any
type AdminClient = any;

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

async function disconnectExpiredTrialSessions(
  admin: AdminClient,
  wahaBase: string,
  wahaKey: string
): Promise<{ disconnected: number; errors: number }> {
  if (!wahaBase) return { disconnected: 0, errors: 0 };
  let disconnected = 0;
  let errors = 0;

  try {
    const nowIso = new Date().toISOString();
    const { data: expiredSubs } = await admin
      .from("subscriptions")
      .select("tenant_id, organization_id")
      .in("status", ["trialing", "trial"])
      .not("trial_ends_at", "is", null)
      .lte("trial_ends_at", nowIso)
      .limit(40);

    for (const sub of expiredSubs || []) {
      try {
        let tenantId: string | null = sub.tenant_id || null;
        if (!tenantId && sub.organization_id) {
          const { data: tRow } = await admin
            .from("tenants")
            .select("id")
            .eq("organization_id", sub.organization_id)
            .limit(1)
            .maybeSingle();
          tenantId = tRow?.id || null;
        }
        if (!tenantId) continue;

        const { data: sessions } = await admin
          .from("whatsapp_sessions")
          .select("id, waha_session_name, session_name")
          .eq("tenant_id", tenantId)
          .or("connection_status.eq.connected,status.eq.WORKING")
          .limit(10);

        for (const sess of sessions || []) {
          const sName = String(sess.waha_session_name || sess.session_name || "").trim();
          if (!sName) continue;
          try {
            const headers: Record<string, string> = {};
            if (wahaKey) headers["X-Api-Key"] = wahaKey;
            await fetch(`${wahaBase}/api/sessions/${encodeURIComponent(sName)}/logout`, {
              method: "POST",
              headers,
            }).catch(() => undefined);
            await admin
              .from("whatsapp_sessions")
              .update({
                connection_status: "disconnected",
                status: "STOPPED",
                qr_code: null,
              })
              .eq("id", sess.id);
            disconnected += 1;
          } catch {
            errors += 1;
          }
        }
      } catch {
        errors += 1;
      }
    }
  } catch {
    errors += 1;
  }

  return { disconnected, errors };
}

async function generateAiFollowUpText(params: {
  admin: AdminClient;
  tenantId: string;
  contactId: string;
  contactName: string;
  template: string;
  instruction: string | null;
}): Promise<string> {
  const firstName = (params.contactName || "tudo bem").split(" ")[0];
  const fallback = params.template.replace(/\{nome\}/gi, firstName).trim();

  const geminiKey =
    (Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_AI_API_KEY") || "").trim();
  const openAiKey = (Deno.env.get("OPENAI_API_KEY") || "").trim();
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
    .map(
      (m: { remetente?: string; conteudo?: string }) =>
        `${m.remetente === "lead" ? "Cliente" : "Atendente"}: ${String(m.conteudo || "").slice(0, 220)}`
    )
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
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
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
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const generated = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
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
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const generated = data.choices?.[0]?.message?.content?.trim();
        if (generated && generated.length >= 10) return generated.slice(0, 500);
      }
    }
  } catch (err) {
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

const DEFAULT_WAHA_BASE_URL = "https://waha.189-11-190-147.sslip.io";

function buildWahaHeaders(wahaKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (wahaKey) headers["X-Api-Key"] = wahaKey;
  const cfId = (Deno.env.get("CF_ACCESS_CLIENT_ID") || "").trim();
  const cfSecret = (Deno.env.get("CF_ACCESS_CLIENT_SECRET") || "").trim();
  if (cfId && cfSecret) {
    headers["CF-Access-Client-Id"] = cfId;
    headers["CF-Access-Client-Secret"] = cfSecret;
  }
  return headers;
}

export async function handleDispatchFollowups(admin: AdminClient) {
  const wahaBase = (
    Deno.env.get("WAHA_BASE_URL") ||
    Deno.env.get("WAHA_API_URL") ||
    Deno.env.get("WAHA_URL") ||
    DEFAULT_WAHA_BASE_URL
  )
    .trim()
    .replace(/\/+$/, "");
  const wahaKey = (Deno.env.get("WAHA_API_KEY") || "").trim();

  // If WAHA_API_KEY is only configured on the Cloudflare Workers app runtime,
  // delegate dispatch cleanly to https://flowik.online/api/followup/dispatch
  // which holds the live WAHA_API_KEY and CF Access credentials.
  if (!wahaKey) {
    const appBase = (
      Deno.env.get("FLOWIK_APP_URL") ||
      Deno.env.get("NEXT_PUBLIC_APP_URL") ||
      "https://flowik.online"
    )
      .trim()
      .replace(/\/+$/, "");
    const bridgeSecret = (
      Deno.env.get("N8N_BRIDGE_SECRET") ||
      Deno.env.get("N8N_WEBHOOK_SECRET") ||
      ""
    ).trim();
    const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
    if (bridgeSecret || serviceRoleKey) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        const relayHeaders: Record<string, string> = { "Content-Type": "application/json" };
        if (bridgeSecret) relayHeaders["x-flowik-bridge-secret"] = bridgeSecret;
        if (serviceRoleKey) relayHeaders["Authorization"] = `Bearer ${serviceRoleKey}`;
        const relayRes = await fetch(`${appBase}/api/followup/dispatch`, {
          method: "POST",
          headers: relayHeaders,
          body: JSON.stringify({ source: "n8n-crm-bridge" }),
          signal: controller.signal,
        }).finally(() => clearTimeout(timer));
        if (relayRes.ok) {
          const payload = await relayRes.json().catch(() => ({ ok: true }));
          return json({ ...payload, via: "app_relay" }, 200);
        }
      } catch {
        // Fall through to direct WAHA dispatch below
      }
    }
  }

  const expiredCleanup = await disconnectExpiredTrialSessions(admin, wahaBase, wahaKey);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let enqueued = 0;

  // Phase 1: Discover eligible leads per active rule (24h, 48h, etc.)
  const { data: activeRules } = await admin
    .from("follow_up_rules")
    .select("id, tenant_id, atraso_horas, temperatura_alvo, mensagem_template, gatilho")
    .eq("ativo", true)
    .limit(80);

  for (const rule of activeRules || []) {
    try {
      const { data: access } = await admin.rpc("tenant_access_internal", {
        p_tenant: rule.tenant_id,
      });
      if (access === "bloqueado") continue;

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
      for (const c of candidates || []) {
        if (!c.ultima_msg_em) continue;
        const { data: existingQueue } = await admin
          .from("follow_up_queue")
          .select("id")
          .eq("tenant_id", rule.tenant_id)
          .eq("rule_id", rule.id)
          .eq("contact_id", c.id)
          .gte("criado_em", c.ultima_msg_em)
          .limit(1)
          .maybeSingle();

        if (existingQueue?.id) continue;

        const { error: insErr } = await admin.from("follow_up_queue").insert({
          tenant_id: rule.tenant_id,
          rule_id: rule.id,
          contact_id: c.id,
          status: "pendente",
          mensagem_final: null,
          agendado_para: nowIso,
          tentativas: 0,
        });
        if (!insErr) enqueued += 1;
      }
    } catch {
      // Continue scanning other rules
    }
  }

  // Phase 2: Process due queue items
  const { data: dueRows, error: dueErr } = await admin
    .from("follow_up_queue")
    .select("id, tenant_id, rule_id, contact_id, mensagem_final, tentativas")
    .eq("status", "pendente")
    .lte("agendado_para", nowIso)
    .order("agendado_para", { ascending: true })
    .limit(20);

  if (dueErr) {
    return json({ ok: false, error: dueErr.message }, 500);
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
                .select("id, nome, telefone, lead_temperature")
                .eq("id", row.contact_id)
                .eq("tenant_id", row.tenant_id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          admin
            .from("whatsapp_sessions")
            .select("session_name, waha_session_name, status, connection_status")
            .eq("tenant_id", row.tenant_id)
            .or("connection_status.eq.connected,status.eq.WORKING")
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
          .or("connection_status.eq.connected,status.eq.WORKING")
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

      const digits = String(contact.telefone || "").replace(/\D/g, "");
      if (!text || digits.length < 8) {
        await admin
          .from("follow_up_queue")
          .update({ status: "falha", erro: "Mensagem vazia ou telefone inválido." })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        summary.failed += 1;
        continue;
      }

      const headers = buildWahaHeaders(wahaKey);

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

      const sendRes = await fetch(`${wahaBase}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: activeWahaSession,
          chatId: `${digits}@c.us`,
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

  return json({
    ok: true,
    expiredTrialsDisconnected: expiredCleanup.disconnected,
    ...summary,
  });
}
