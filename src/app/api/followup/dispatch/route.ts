import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";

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

function isInsideWindow(timeZone: string, startHHMM: string, endHHMM: string, diasSemana: number[]): boolean {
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

/**
 * POST /api/followup/dispatch
 * Internal endpoint invoked by n8n Schedule Trigger (or cron) to enqueue eligible
 * follow-ups and send due WhatsApp messages strictly isolated per tenant.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "db_unavailable" }, { status: 503 });
  }

  const wahaBase = (readServerEnv("WAHA_BASE_URL") || "").replace(/\/+$/, "");
  const wahaKey = readServerEnv("WAHA_API_KEY") || "";

  const nowIso = new Date().toISOString();

  // 1) Process due queue rows (limit 20 per tick to protect workers)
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

  const summary = { checked: dueRows?.length || 0, sent: 0, deferred: 0, failed: 0 };

  for (const row of dueRows || []) {
    try {
      const [{ data: tenant }, { data: rule }, { data: contact }, { data: session }] =
        await Promise.all([
          admin.from("tenants").select("id, timezone").eq("id", row.tenant_id).maybeSingle(),
          row.rule_id
            ? admin
                .from("follow_up_rules")
                .select("ativo, mensagem_template, horario_inicio, horario_fim, dias_semana")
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
            .or("connection_status.eq.connected,status.eq.WORKING,status.eq.connected")
            .limit(1)
            .maybeSingle(),
        ]);

      if (!contact?.telefone || !session?.session_name || !wahaBase) {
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
        // Defer 1 hour when outside allowed business window
        await admin
          .from("follow_up_queue")
          .update({ agendado_para: new Date(Date.now() + 60 * 60_000).toISOString() })
          .eq("id", row.id)
          .eq("tenant_id", row.tenant_id);
        summary.deferred += 1;
        continue;
      }

      const rawText = row.mensagem_final || rule?.mensagem_template || "";
      const firstName = (contact.nome || "tudo bem").split(" ")[0];
      const text = rawText.replace(/\{nome\}/gi, firstName).trim();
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

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (wahaKey) headers["X-Api-Key"] = wahaKey;

      const sendRes = await fetch(`${wahaBase}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: session.session_name,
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

  return NextResponse.json({ ok: true, ...summary }, { headers: { "Cache-Control": "no-store" } });
}
