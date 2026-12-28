import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";

const runSchema = z.object({
  queue_id: z.string().uuid().optional(),
  force_now: z.boolean().optional().default(false),
});

async function generatePersonalizedFollowUp(params: {
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
  tenantId: string;
  contactId: string;
  contactName: string;
  template: string;
  instruction: string | null;
}): Promise<string> {
  const firstName = (params.contactName || "tudo bem").split(" ")[0];
  const fallback = params.template.replace(/\{nome\}/gi, firstName).trim();

  const geminiKey =
    readServerEnv("LLM_GOOGLE_API_KEY_PRIMARY") ||
    readServerEnv("GEMINI_API_KEY") ||
    readServerEnv("GOOGLE_AI_API_KEY");
  const openAiKey = readServerEnv("LLM_OPENAI_API_KEY_PRIMARY") || readServerEnv("OPENAI_API_KEY");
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
      (m) =>
        `${m.remetente === "lead" ? "Cliente" : "Atendente"}: ${String(m.conteudo || "").slice(0, 220)}`
    )
    .join("\n");

  const prompt = [
    "Você é um assistente comercial educado e direto.",
    params.instruction
      ? `Instrução: ${params.instruction}`
      : "Envie um follow-up curto e consultivo.",
    `Nome do cliente: ${firstName}.`,
    `Mensagem base de referência: ${fallback}`,
    history ? `Histórico recente:\n${history}` : "",
    "Escreva apenas a mensagem final de follow-up (1 a 3 frases curtas, sem aspas).",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.5, maxOutputTokens: 160 },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const generated = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (generated && generated.length >= 10) return generated.slice(0, 500);
      }
    }

    if (openAiKey) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openAiKey.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 160,
          temperature: 0.5,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const generated = json.choices?.[0]?.message?.content?.trim();
        if (generated && generated.length >= 10) return generated.slice(0, 500);
      }
    }
  } catch {
    // Silent fallback to template
  }

  return fallback;
}

/**
 * POST /api/followup/run
 * Workspace-authenticated instant execution for manual retries ("Reenviar")
 * or processing due queue rows immediately ("Processar fila agora").
 */
export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:leads:write");
  if (!auth.ok) return auth.response;

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = runSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Parâmetros inválidos." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Banco indisponível." }, { status: 503 });
  }

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, organization_id, timezone")
    .eq("organization_id", auth.ctx.organizationId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!tenant?.id) {
    return NextResponse.json({ ok: false, error: "Workspace não encontrado." }, { status: 404 });
  }

  const nowIso = new Date().toISOString();

  if (parsed.data.queue_id) {
    await admin
      .from("follow_up_queue")
      .update({
        status: "pendente",
        agendado_para: nowIso,
        erro: null,
      })
      .eq("id", parsed.data.queue_id)
      .eq("tenant_id", tenant.id);
  }

  let query = admin
    .from("follow_up_queue")
    .select("id, tenant_id, rule_id, contact_id, mensagem_final, tentativas")
    .eq("tenant_id", tenant.id)
    .eq("status", "pendente")
    .order("agendado_para", { ascending: true })
    .limit(parsed.data.queue_id ? 1 : 15);

  if (parsed.data.queue_id) {
    query = query.eq("id", parsed.data.queue_id);
  } else if (!parsed.data.force_now) {
    query = query.lte("agendado_para", nowIso);
  }

  const { data: dueRows, error: dueErr } = await query;
  if (dueErr) {
    return NextResponse.json({ ok: false, error: dueErr.message }, { status: 500 });
  }

  if (!dueRows || dueRows.length === 0) {
    return NextResponse.json({
      ok: true,
      checked: 0,
      sent: 0,
      deferred: 0,
      failed: 0,
      lastError: null,
    });
  }

  // Locate active WAHA session using valid sessao_status enum values only
  let { data: session } = await admin
    .from("whatsapp_sessions")
    .select("session_name, waha_session_name, status, connection_status")
    .eq("tenant_id", tenant.id)
    .or("connection_status.eq.connected,status.eq.WORKING")
    .order("atualizado_em", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session && tenant.organization_id) {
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
  const wahaCfg = getWahaRuntimeConfig(req.nextUrl.origin);
  const wahaBase = wahaCfg.baseUrl;
  const wahaKey = wahaCfg.apiKey || "";
  const cfHeaders = buildCfAccessHeaders(wahaCfg);

  let sent = 0;
  let deferred = 0;
  let failed = 0;
  let lastError: string | null = null;

  for (const row of dueRows) {
    try {
      const [{ data: rule }, { data: contact }] = await Promise.all([
        row.rule_id
          ? admin
              .from("follow_up_rules")
              .select("ativo, mensagem_template, instrucao_ia, usar_ia")
              .eq("id", row.rule_id)
              .eq("tenant_id", tenant.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        row.contact_id
          ? admin
              .from("contacts")
              .select("id, nome, telefone")
              .eq("id", row.contact_id)
              .eq("tenant_id", tenant.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (!contact?.telefone || !activeWahaSession || !wahaBase) {
        const msg = !contact?.telefone
          ? "Contato sem telefone válido."
          : "Sessão WAHA desconectada ou não configurada.";
        lastError = msg;
        await admin
          .from("follow_up_queue")
          .update({
            status: "falha",
            tentativas: (row.tentativas || 0) + 1,
            erro: msg,
          })
          .eq("id", row.id)
          .eq("tenant_id", tenant.id);
        failed += 1;
        continue;
      }

      const { data: waQuota } = await admin.rpc("check_and_record_whatsapp_outbound", {
        p_tenant_id: tenant.id,
      });
      if ((waQuota as { allowed?: boolean } | null)?.allowed === false) {
        lastError = "Limite mensal de mensagens do WhatsApp atingido.";
        await admin
          .from("follow_up_queue")
          .update({ status: "cancelado", erro: lastError })
          .eq("id", row.id)
          .eq("tenant_id", tenant.id);
        failed += 1;
        continue;
      }

      if (tenant.organization_id) {
        const { data: creditRes } = await admin.rpc("reserve_and_debit_ai_credits", {
          p_organization_id: tenant.organization_id,
          p_action_type: "text",
          p_idempotency_key: `followup:${row.id}:${Date.now()}`,
          p_actor_user_id: auth.ctx.userId,
          p_metadata: { source: "followup_manual_run", queue_id: row.id },
        });
        if ((creditRes as { allowed?: boolean } | null)?.allowed === false) {
          lastError = "Créditos de IA esgotados para envio automático.";
          await admin
            .from("follow_up_queue")
            .update({ status: "cancelado", erro: lastError })
            .eq("id", row.id)
            .eq("tenant_id", tenant.id);
          failed += 1;
          continue;
        }
      }

      const rawTemplate = row.mensagem_final || rule?.mensagem_template || "";
      const text =
        !row.mensagem_final && rule?.usar_ia && contact.id
          ? await generatePersonalizedFollowUp({
              admin,
              tenantId: tenant.id,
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
        lastError = "Mensagem vazia ou telefone inválido.";
        await admin
          .from("follow_up_queue")
          .update({ status: "falha", erro: lastError })
          .eq("id", row.id)
          .eq("tenant_id", tenant.id);
        failed += 1;
        continue;
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...cfHeaders,
      };
      if (wahaKey) headers["X-Api-Key"] = wahaKey;

      const sendRes = await fetch(`${wahaBase}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: activeWahaSession,
          chatId: `${digits}@c.us`,
          text,
        }),
        signal: AbortSignal.timeout(12000),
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
        .eq("tenant_id", tenant.id);

      await admin.from("messages").insert({
        tenant_id: tenant.id,
        contact_id: contact.id,
        direcao: "out",
        remetente: "ia",
        tipo: "texto",
        conteudo: text,
      });

      sent += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao disparar follow-up.";
      lastError = msg;
      await admin
        .from("follow_up_queue")
        .update({
          status: "falha",
          tentativas: (row.tentativas || 0) + 1,
          erro: msg,
        })
        .eq("id", row.id)
        .eq("tenant_id", tenant.id);
      failed += 1;
    }
  }

  return NextResponse.json({
    ok: failed === 0 || sent > 0,
    checked: dueRows.length,
    sent,
    deferred,
    failed,
    lastError,
  });
}
