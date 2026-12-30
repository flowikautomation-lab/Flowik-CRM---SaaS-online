import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  assertPinnedWahaUrl,
  buildCfAccessHeaders,
  getWahaRuntimeConfig,
} from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { readServerEnv } from "@/lib/env";
import { verifySharedSecret } from "@/lib/automation/gatekeeper";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const bodySchema = z.object({
  tenantId: z.string().uuid().optional(),
});

async function sendWahaText(
  cfg: ReturnType<typeof getWahaRuntimeConfig>,
  sessionName: string,
  chatId: string,
  text: string
): Promise<boolean> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...buildCfAccessHeaders(cfg),
  };
  if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;
  const res = await fetch(
    assertPinnedWahaUrl(`${cfg.baseUrl}/api/sendText`, cfg.baseUrl).toString(),
    {
      method: "POST",
      headers,
      body: JSON.stringify({ session: sessionName, chatId, text }),
      signal: AbortSignal.timeout(10_000),
    }
  ).catch(() => null);
  return Boolean(res?.ok);
}

async function claimDispatch(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  tenantId: string,
  kind: string,
  entityKey: string,
  payload: Record<string, unknown> = {}
): Promise<boolean> {
  const { error } = await admin.from("automation_dispatch_logs").insert({
    tenant_id: tenantId,
    kind,
    entity_key: entityKey,
    payload,
  });
  return !error;
}

/**
 * POST /api/automations/run
 * Executes idempotent growth automations:
 * 1) Hot Lead Alert (score >= threshold, unanswered > SLA minutes)
 * 2) Agenda anti-no-show reminders (24h, 2h, 15m)
 * 3) Weekly owner report on WhatsApp
 * 4) Post-sale NPS -> Google Reviews
 * 5) Win-back reactivation for cold/lost leads (30/60d)
 */
export async function POST(req: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  const requestedTenantId = parsed.success ? parsed.data.tenantId : undefined;

  const authBearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const cronHeader = (
    req.headers.get("x-cron-secret") ||
    req.headers.get("x-flowik-bridge-secret") ||
    req.headers.get("x-n8n-secret") ||
    req.headers.get("senha") ||
    authBearer ||
    ""
  ).trim();
  const expectedSecrets = [
    readServerEnv("CRON_SECRET"),
    readServerEnv("N8N_BRIDGE_SECRET"),
    readServerEnv("N8N_WEBHOOK_SECRET"),
    readServerEnv("FLOWIK_BRIDGE_SECRET"),
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  let isCronAuth = Boolean(
    cronHeader &&
      expectedSecrets.some((sec) => verifySharedSecret(cronHeader, sec))
  );

  // Fallback verification against Supabase n8n-crm-bridge (single source of truth for N8N_BRIDGE_SECRET)
  if (!isCronAuth && cronHeader && cronHeader.length >= 8) {
    const supabaseUrl = (
      readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
      readServerEnv("SUPABASE_URL") ||
      ""
    ).replace(/\/+$/, "");
    if (supabaseUrl) {
      const verifyRes = await fetch(`${supabaseUrl}/functions/v1/n8n-crm-bridge`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-flowik-bridge-secret": cronHeader,
          senha: cronHeader,
        },
        body: JSON.stringify({ action: "ping" }),
        signal: AbortSignal.timeout(5_000),
      }).catch(() => null);
      if (verifyRes?.ok) {
        isCronAuth = true;
      }
    }
  }

  let targetTenantIds: string[] = [];

  if (isCronAuth) {
    if (requestedTenantId) {
      targetTenantIds = [requestedTenantId];
    } else {
      const { data: rows } = await admin
        .from("automation_settings")
        .select("tenant_id")
        .or(
          "hot_lead_alert_enabled.eq.true,agenda_reminders_enabled.eq.true,weekly_report_enabled.eq.true,nps_enabled.eq.true,winback_enabled.eq.true"
        )
        .limit(100);
      targetTenantIds = (rows || []).map((r) => String(r.tenant_id));
      if (targetTenantIds.length === 0) {
        return NextResponse.json(
          {
            ok: true,
            tenantsProcessed: 0,
            skipped: "no_active_automations",
          },
          { headers: NO_STORE_HEADERS }
        );
      }
    }
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE_HEADERS });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE_HEADERS });
    if (!requestedTenantId) {
      return NextResponse.json({ error: "tenantId obrigatório." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const [{ data: member }, { data: profile }] = await Promise.all([
      admin.from("tenant_members").select("ativo, role").eq("tenant_id", requestedTenantId).eq("user_id", user.id).maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    ]);
    const isTenantAdmin =
      Boolean(member) &&
      member?.ativo !== false &&
      (member?.role === "owner" || member?.role === "admin");
    if (!profile?.is_super_admin && !isTenantAdmin) {
      return NextResponse.json({ error: "Sem permissão." }, { status: 403, headers: NO_STORE_HEADERS });
    }
    const rl = await checkRateLimit("api", `automations_run:${requestedTenantId}:${user.id}`, {
      limit: 6,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return buildRateLimitResponse(rl, "Aguarde antes de executar as automações novamente.");
    }
    targetTenantIds = [requestedTenantId];
  }

  const cfg = getWahaRuntimeConfig(req.nextUrl.origin);
  const now = new Date();
  const summary = {
    hotLeadAlerts: 0,
    agendaReminders: 0,
    weeklyReports: 0,
    npsSent: 0,
    winbacksSent: 0,
  };

  for (const tenantId of targetTenantIds) {
    const { data: settings } = await admin
      .from("automation_settings")
      .select("*")
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (!settings) continue;

    const { data: sessions } = await admin
      .from("whatsapp_sessions")
      .select("waha_session_name, session_name, connection_status, status")
      .eq("tenant_id", tenantId)
      .order("atualizado_em", { ascending: false })
      .limit(3);

    const activeSess = (sessions || []).find(
      (s) => s.connection_status === "connected" || String(s.status || "").toUpperCase() === "WORKING"
    );
    const sessionName = activeSess?.waha_session_name || activeSess?.session_name || null;

    // 1. Hot Lead Alert (score >= threshold, unanswered > SLA minutes)
    if (settings.hot_lead_alert_enabled) {
      const slaMs = Math.max(1, Number(settings.hot_lead_sla_minutes || 5)) * 60_000;
      const cutoffIso = new Date(now.getTime() - slaMs).toISOString();
      const { data: hotLeads } = await admin
        .from("contacts")
        .select("id, nome, telefone, valor_estimado, lead_temperature, nao_lidas, ultima_msg_em")
        .eq("tenant_id", tenantId)
        .eq("lead_temperature", "quente")
        .gt("nao_lidas", 0)
        .lte("ultima_msg_em", cutoffIso)
        .limit(10);

      for (const lead of hotLeads || []) {
        const key = `${lead.id}:${String(lead.ultima_msg_em || "").slice(0, 16)}`;
        if (!(await claimDispatch(admin, tenantId, "hot_lead_alert", key))) continue;

        await admin.from("reminders").insert({
          tenant_id: tenantId,
          contact_id: lead.id,
          titulo: `Lead quente aguardando: ${lead.nome || lead.telefone}`,
          conteudo: `O lead está há mais de ${settings.hot_lead_sla_minutes || 5} min sem resposta humana. Valor estimado: R$ ${Number(lead.valor_estimado || 0).toFixed(2)}.`,
          cor: "vermelho",
          lembrar_em: now.toISOString(),
          origem: "ia",
          tipo: "geral",
          concluido: false,
        });

        if (sessionName && settings.hot_lead_notify_phone) {
          const digits = String(settings.hot_lead_notify_phone).replace(/\D/g, "");
          if (digits.length >= 10) {
            await sendWahaText(
              cfg,
              sessionName,
              `${digits}@c.us`,
              `🔥 *Lead quente sem resposta (+${settings.hot_lead_sla_minutes || 5} min)*\nContato: ${lead.nome || lead.telefone}\nWhatsApp: ${lead.telefone || "N/A"}\nValor estimado: R$ ${Number(lead.valor_estimado || 0).toFixed(2)}\nResponda agora no Flowik CRM!`
            );
          }
        }
        summary.hotLeadAlerts += 1;
      }
    }

    // 2. Agenda Anti-No-Show Reminders (24h, 2h, 15m)
    if (settings.agenda_reminders_enabled && sessionName) {
      const windowEnd = new Date(now.getTime() + 25 * 3_600_000).toISOString();
      const { data: appts } = await admin
        .from("appointments")
        .select("id, titulo, inicio, contact_id, status")
        .eq("tenant_id", tenantId)
        .gte("inicio", now.toISOString())
        .lte("inicio", windowEnd)
        .limit(30);

      for (const appt of appts || []) {
        if (!appt.contact_id || appt.status === "cancelado") continue;
        const minsUntil = (new Date(appt.inicio).getTime() - now.getTime()) / 60_000;
        let slot: "24h" | "2h" | "15m" | null = null;
        if (settings.agenda_remind_24h && minsUntil <= 25 * 60 && minsUntil > 22 * 60) slot = "24h";
        else if (settings.agenda_remind_2h && minsUntil <= 150 && minsUntil > 90) slot = "2h";
        else if (settings.agenda_remind_15m && minsUntil <= 35 && minsUntil > 0) slot = "15m";
        if (!slot) continue;

        if (!(await claimDispatch(admin, tenantId, `agenda_${slot}`, appt.id))) continue;

        const { data: contact } = await admin
          .from("contacts")
          .select("nome, chat_id, telefone")
          .eq("id", appt.contact_id)
          .eq("tenant_id", tenantId)
          .maybeSingle();
        if (!contact) continue;

        const firstName = String(contact.nome || "").trim().split(/\s+/)[0] || "Olá";
        const dt = new Date(appt.inicio);
        const hora = dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
        const msg =
          slot === "24h"
            ? `Oi ${firstName}! Lembrando da nossa reunião *${appt.titulo}* amanhã às *${hora}*. Confirma presença? Responda SIM ou REAGENDAR.`
            : slot === "2h"
              ? `Oi ${firstName}! Faltam cerca de 2 horas para *${appt.titulo}* às *${hora}*. Tudo certo por aí?`
              : `${firstName}, nossa reunião *${appt.titulo}* começa em *15 minutos* (${hora})! Já estamos preparando tudo.`;

        const ok = await sendWahaText(cfg, sessionName, resolveWahaOutboundChatId(contact.chat_id, contact.telefone), msg);
        if (ok) summary.agendaReminders += 1;
      }
    }

    // 3. Weekly Owner Report (Mon 08h Brazil, idempotent per ISO week)
    if (settings.weekly_report_enabled && sessionName && settings.weekly_report_phone) {
      const brDate = new Date(now.getTime() - 3 * 3_600_000);
      const weekKey = `${brDate.getUTCFullYear()}-W${Math.ceil((brDate.getUTCDate() + 6 - brDate.getUTCDay()) / 7)}`;
      const shouldSendNow = !isCronAuth || (brDate.getUTCDay() === 1 && brDate.getUTCHours() === 8);
      if (shouldSendNow && (await claimDispatch(admin, tenantId, "weekly_report", weekKey))) {
        const sinceIso = new Date(now.getTime() - 7 * 86_400_000).toISOString();
        const [{ count: leadsCount }, { count: apptsCount }, { count: salesCount }] = await Promise.all([
          admin.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).gte("criado_em", sinceIso),
          admin.from("appointments").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).gte("criado_em", sinceIso),
          admin.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("comprou", true).gte("atualizado_em", sinceIso),
        ]);
        const digits = String(settings.weekly_report_phone).replace(/\D/g, "");
        if (digits.length >= 10) {
          const text = [
            "📊 *Relatório Semanal Flowik CRM*",
            `• Novos leads (7 dias): *${leadsCount ?? 0}*`,
            `• Agendamentos: *${apptsCount ?? 0}*`,
            `• Vendas fechadas: *${salesCount ?? 0}*`,
            "Acesse o painel de Relatórios para ver o ROI completo da semana!",
          ].join("\n");
          const ok = await sendWahaText(cfg, sessionName, `${digits}@c.us`, text);
          if (ok) summary.weeklyReports += 1;
        }
      }
    }

    // 4. Post-sale NPS -> Google Reviews
    if (settings.nps_enabled && sessionName) {
      const delayMs = Math.max(1, Number(settings.nps_delay_days || 3)) * 86_400_000;
      const maxDate = new Date(now.getTime() - delayMs).toISOString();
      const { data: buyers } = await admin
        .from("contacts")
        .select("id, nome, chat_id, telefone")
        .eq("tenant_id", tenantId)
        .eq("comprou", true)
        .is("nps_sent_at", null)
        .lte("atualizado_em", maxDate)
        .limit(10);

      for (const buyer of buyers || []) {
        if (!(await claimDispatch(admin, tenantId, "nps_invite", buyer.id))) continue;
        const firstName = String(buyer.nome || "").trim().split(/\s+/)[0] || "Olá";
        const reviewLine = settings.nps_google_review_url
          ? `\nSe der nota 9 ou 10 e quiser nos apoiar, avalie em 10 segundos aqui: ${settings.nps_google_review_url}`
          : "";
        const ok = await sendWahaText(
          cfg,
          sessionName,
          resolveWahaOutboundChatId(buyer.chat_id, buyer.telefone),
          `Oi ${firstName}! De *0 a 10*, qual nota você dá para o nosso atendimento até agora? Sua resposta ajuda muito a gente a melhorar!${reviewLine}`
        );
        if (ok) {
          await admin
            .from("contacts")
            .update({ nps_sent_at: now.toISOString() })
            .eq("id", buyer.id)
            .eq("tenant_id", tenantId);
          summary.npsSent += 1;
        }
      }
    }

    // 5. Win-back cold leads (30 / 60 days)
    if (settings.winback_enabled && sessionName) {
      const days = Math.max(15, Number(settings.winback_days || 30));
      const cutoff = new Date(now.getTime() - days * 86_400_000).toISOString();
      const { data: coldLeads } = await admin
        .from("contacts")
        .select("id, nome, chat_id, telefone")
        .eq("tenant_id", tenantId)
        .eq("comprou", false)
        .eq("lead_temperature", "frio")
        .is("winback_sent_at", null)
        .lte("ultima_msg_em", cutoff)
        .limit(10);

      for (const cold of coldLeads || []) {
        if (!(await claimDispatch(admin, tenantId, `winback_${days}d`, cold.id))) continue;
        const firstName = String(cold.nome || "").trim().split(/\s+/)[0] || "Olá";
        const ok = await sendWahaText(
          cfg,
          sessionName,
          resolveWahaOutboundChatId(cold.chat_id, cold.telefone),
          `Oi ${firstName}, tudo bem? Faz um tempo que conversamos. Mudou algo por aí ou ainda faz sentido retomarmos quando for um bom momento para você?`
        );
        if (ok) {
          await admin
            .from("contacts")
            .update({ winback_sent_at: now.toISOString() })
            .eq("id", cold.id)
            .eq("tenant_id", tenantId);
          summary.winbacksSent += 1;
        }
      }
    }
  }

  return NextResponse.json(
    { ok: true, tenantsProcessed: targetTenantIds.length, summary },
    { headers: NO_STORE_HEADERS }
  );
}
