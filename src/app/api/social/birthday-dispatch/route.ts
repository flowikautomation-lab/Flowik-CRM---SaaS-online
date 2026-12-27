import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readServerEnv } from "@/lib/env";
import { timingSafeEqualHex } from "@/lib/security/crypto";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { verifyCsrfOrigin } from "@/lib/security/session";

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  return timingSafeEqualHex(
    Buffer.from(a, "utf8").toString("hex"),
    Buffer.from(b, "utf8").toString("hex")
  );
}

function buildBirthdayMessage(params: {
  nome: string;
  template: string | null;
  coupon: string | null;
  tenantName: string;
}): string {
  const firstName = (params.nome || "").trim().split(/\s+/)[0] || "cliente";
  const base =
    params.template && params.template.trim().length > 0
      ? params.template
          .replace(/\{nome\}/gi, firstName)
          .replace(/\{cupom\}/gi, params.coupon || "")
      : `Feliz aniversário, ${firstName}! Toda a equipe da ${params.tenantName} deseja um dia incrível e muitas conquistas.`;
  if (params.coupon && !base.includes(params.coupon)) {
    return `${base} Preparamos um presente especial para você: use o cupom ${params.coupon}!`;
  }
  return base;
}

/**
 * POST /api/social/birthday-dispatch
 * Dispatches birthday greetings for contacts whose birth month/day matches today.
 * Authenticated via user session (scoped to tenant_id) OR x-cron-secret for scheduled jobs.
 */
export async function POST(req: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let body: { tenant_id?: string } = {};
  try {
    body = (await req.json()) as { tenant_id?: string };
  } catch {
    body = {};
  }

  const cronHeader = req.headers.get("x-cron-secret") || "";
  const cronSecret =
    readServerEnv("CRON_SECRET") || readServerEnv("AUTOMATION_WEBHOOK_SECRET") || "";
  const isCron = Boolean(cronHeader && cronSecret && safeSecretEqual(cronHeader, cronSecret));

  let scopedTenantId: string | null = null;
  if (!isCron) {
    if (!verifyCsrfOrigin(req)) {
      return NextResponse.json({ error: "CSRF validation failed" }, { status: 403 });
    }
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Auth unavailable" }, { status: 503 });
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!body.tenant_id) {
      return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
    }

    const [{ data: member }, { data: profile }] = await Promise.all([
      admin
        .from("tenant_members")
        .select("user_id, ativo")
        .eq("tenant_id", body.tenant_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    ]);

    if (!(member && member.ativo !== false) && !profile?.is_super_admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    scopedTenantId = body.tenant_id;
  }

  let rulesQuery = admin
    .from("social_automation_rules")
    .select("*")
    .eq("tipo", "birthday_reminder")
    .eq("ativo", true);
  if (scopedTenantId) {
    rulesQuery = rulesQuery.eq("tenant_id", scopedTenantId);
  }

  const { data: rules } = await rulesQuery;
  if (!rules || rules.length === 0) {
    return NextResponse.json({ ok: true, checked: 0, sent: 0, skipped: 0 });
  }

  const now = new Date();
  const todayMonth = now.getUTCMonth() + 1;
  const todayDay = now.getUTCDate();
  const year = now.getUTCFullYear();

  let checked = 0;
  let sent = 0;
  let skipped = 0;

  for (const rule of rules) {
    const [{ data: contacts }, { data: tenantRow }, { data: waSession }] = await Promise.all([
      admin
        .from("contacts")
        .select("id, nome, telefone, chat_id, data_nascimento")
        .eq("tenant_id", rule.tenant_id)
        .not("data_nascimento", "is", null),
      admin.from("tenants").select("nome").eq("id", rule.tenant_id).maybeSingle(),
      admin
        .from("whatsapp_sessions")
        .select("session_name")
        .eq("tenant_id", rule.tenant_id)
        .in("status", ["WORKING", "connected", "ONLINE"])
        .order("atualizado_em", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const birthdayContacts = (contacts || []).filter((c) => {
      if (!c.data_nascimento) return false;
      const parts = String(c.data_nascimento).split("-");
      if (parts.length !== 3) return false;
      return Number(parts[1]) === todayMonth && Number(parts[2]) === todayDay;
    });

    for (const contact of birthdayContacts) {
      checked += 1;
      const dedupKey = `birthday:${contact.id}:${year}`;
      const { data: existingLog } = await admin
        .from("social_automation_logs")
        .select("id")
        .eq("tenant_id", rule.tenant_id)
        .eq("rule_id", rule.id)
        .eq("external_id", dedupKey)
        .maybeSingle();

      if (existingLog?.id) {
        skipped += 1;
        continue;
      }

      const message = buildBirthdayMessage({
        nome: contact.nome || "",
        template: rule.mensagem_template,
        coupon: rule.cupom_oferta,
        tenantName: tenantRow?.nome || "nossa equipe",
      });

      // Ensure a reminder card exists in Lembretes for today's birthday (deduplicated per year)
      const yearStartIso = `${year}-01-01T00:00:00.000Z`;
      const { data: existingReminder } = await admin
        .from("reminders")
        .select("id")
        .eq("tenant_id", rule.tenant_id)
        .eq("contact_id", contact.id)
        .eq("tipo", "aniversario")
        .gte("criado_em", yearStartIso)
        .limit(1)
        .maybeSingle();

      if (!existingReminder?.id) {
        await admin.from("reminders").insert({
          tenant_id: rule.tenant_id,
          contact_id: contact.id,
          titulo: `🎂 Aniversário hoje: ${contact.nome || "Contato"}`,
          conteudo: `Aniversário em ${String(todayDay).padStart(2, "0")}/${String(todayMonth).padStart(2, "0")}.\nMensagem sugerida: ${message}`,
          cor: "rosa",
          tipo: "aniversario",
          origem: "sistema",
          lembrar_em: now.toISOString(),
        });
      }

      const channel = (rule.canal_aniversario || "whatsapp") as "whatsapp" | "instagram" | "facebook";
      let status: "sent" | "pending_approval" | "failed" | "skipped" = "skipped";
      let errorMessage: string | null = null;

      if (channel === "whatsapp") {
        const digits = String(contact.telefone || "").replace(/\D/g, "");
        if (!waSession?.session_name || digits.length < 10) {
          status = "failed";
          errorMessage = !waSession?.session_name
            ? "Nenhuma sessão WhatsApp ativa no workspace."
            : "Contato sem telefone válido.";
        } else if (process.env.NODE_ENV === "test") {
          status = "sent";
        } else {
          try {
            const config = getWahaRuntimeConfig();
            const headers: Record<string, string> = {
              "Content-Type": "application/json",
              ...buildCfAccessHeaders(config),
            };
            if (config.apiKey) headers["X-Api-Key"] = config.apiKey;
            const targetChatId = resolveWahaOutboundChatId(contact.chat_id, digits);
            const res = await fetch(`${config.baseUrl}/api/sendText`, {
              method: "POST",
              headers,
              body: JSON.stringify({
                session: waSession.session_name,
                chatId: targetChatId,
                text: message,
              }),
              signal: AbortSignal.timeout(10000),
            });
            status = res.ok ? "sent" : "failed";
            if (!res.ok) errorMessage = `WAHA HTTP ${res.status}`;
            if (res.ok) {
              await admin.from("messages").insert({
                tenant_id: rule.tenant_id,
                contact_id: contact.id,
                direcao: "out",
                remetente: "ia",
                tipo: "texto",
                conteudo: message,
                canal: "whatsapp",
                origem_evento: "aniversario",
              });
            }
          } catch (err) {
            status = "failed";
            errorMessage = err instanceof Error ? err.message : "Erro ao enviar mensagem.";
          }
        }
      } else {
        status = "pending_approval";
        errorMessage = `Canal ${channel} requer envio manual ou janela de 24h ativa.`;
      }

      if (status === "sent") sent += 1;

      await admin.from("social_automation_logs").insert({
        tenant_id: rule.tenant_id,
        rule_id: rule.id,
        plataforma: channel,
        tipo: "birthday_reminder",
        external_id: dedupKey,
        author_name: contact.nome || null,
        trigger_text: `Aniversário ${String(todayDay).padStart(2, "0")}/${String(todayMonth).padStart(2, "0")}`,
        ai_reply: message,
        status,
        error_message: errorMessage,
      });
    }
  }

  return NextResponse.json({ ok: true, checked, sent, skipped });
}
