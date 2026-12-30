import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { buildCfAccessHeaders, getWahaRuntimeConfig } from "@/lib/whatsapp/waha-config";
import { resolveWahaOutboundChatId } from "@/lib/whatsapp/types";
import { createGoogleCalendarEventForOrg } from "@/lib/integrations/google-oauth";

const bookSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  nome: z.string().trim().min(2).max(120),
  telefone: z.string().trim().min(8).max(32),
  email: z.string().trim().email().max(200).optional().or(z.literal("")),
  notas: z.string().trim().max(800).optional().or(z.literal("")),
  _hp: z.string().max(200).optional(),
});

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(cleanSlug)) {
    return NextResponse.json({ error: "Link de agendamento não encontrado." }, { status: 404 });
  }

  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const rl = await checkRateLimit("otp_verify", `book:${cleanSlug}:${ip}`);
  if (!rl.allowed) return buildRateLimitResponse(rl, "Muitas tentativas. Aguarde alguns instantes.");

  const parsed = bookSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Preencha nome, WhatsApp, data e horário válidos." }, { status: 400 });
  }
  if (parsed.data._hp && parsed.data._hp.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const { data: link } = await admin
    .from("booking_links")
    .select("*")
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!link) {
    return NextResponse.json({ error: "Link de agendamento não encontrado." }, { status: 404 });
  }

  const tenantId = String(link.tenant_id);
  const startDt = new Date(`${parsed.data.date}T${parsed.data.time}:00-03:00`);
  const durationMin = Math.max(10, Math.min(240, Number(link.duracao_minutos || 30)));
  const endDt = new Date(startDt.getTime() + durationMin * 60 * 1000);

  if (Number.isNaN(startDt.getTime()) || startDt.getTime() < Date.now() + 25 * 60 * 1000) {
    return NextResponse.json({ error: "Escolha uma data e horário futuros (mín. 30 min)." }, { status: 400 });
  }

  // Enforce configured weekday & business-hours window server-side
  const dayDate = new Date(`${parsed.data.date}T12:00:00-03:00`);
  const allowedDays = Array.isArray(link.dias_semana) ? link.dias_semana : [1, 2, 3, 4, 5];
  if (!allowedDays.includes(dayDate.getDay())) {
    return NextResponse.json({ error: "Dia indisponível para agendamento." }, { status: 400 });
  }
  const reqMin = parseMinutes(parsed.data.time);
  const startMin = parseMinutes(String(link.hora_inicio || "09:00"));
  const endMin = parseMinutes(String(link.hora_fim || "18:00"));
  if (reqMin < startMin || reqMin + durationMin > endMin) {
    return NextResponse.json({ error: "Horário fora da janela disponível." }, { status: 400 });
  }

  // Ensure slot is still free
  const { data: conflicts } = await admin
    .from("appointments")
    .select("id")
    .eq("tenant_id", tenantId)
    .neq("status", "cancelado")
    .lt("inicio", endDt.toISOString())
    .gt("fim", startDt.toISOString())
    .limit(1);

  if (conflicts && conflicts.length > 0) {
    return NextResponse.json(
      { error: "Este horário acabou de ser reservado. Escolha outro." },
      { status: 409 }
    );
  }

  const digits = parsed.data.telefone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    return NextResponse.json({ error: "Telefone inválido." }, { status: 400 });
  }
  const normalizedPhone = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;

  // Find or create contact
  let contactId: string | null = null;
  const { data: existingContacts } = await admin
    .from("contacts")
    .select("id, telefone")
    .eq("tenant_id", tenantId)
    .ilike("telefone", `%${escapeIlike(digits.slice(-8))}%`)
    .limit(5);
  const match = (existingContacts || []).find((c) =>
    String(c.telefone || "").replace(/\D/g, "").endsWith(digits.slice(-9))
  );
  if (match?.id) {
    contactId = String(match.id);
  } else {
    const { data: createdContact } = await admin
      .from("contacts")
      .insert({
        tenant_id: tenantId,
        nome: parsed.data.nome,
        telefone: normalizedPhone,
        chat_id: `${normalizedPhone}@c.us`,
        canal: "whatsapp",
        lead_temperature: "quente",
        tags: ["agendamento_publico"],
        notas: parsed.data.email ? `E-mail: ${parsed.data.email}` : null,
      })
      .select("id")
      .maybeSingle();
    contactId = createdContact?.id ? String(createdContact.id) : null;
  }

  // Create appointment
  const { data: appt, error: apptErr } = await admin
    .from("appointments")
    .insert({
      tenant_id: tenantId,
      contact_id: contactId,
      titulo: `${link.titulo} · ${parsed.data.nome}`,
      descricao: [
        parsed.data.notas || "",
        parsed.data.email ? `E-mail: ${parsed.data.email}` : "",
        `WhatsApp: ${parsed.data.telefone}`,
        `Origem: /a/${cleanSlug}`,
      ]
        .filter(Boolean)
        .join("\n"),
      inicio: startDt.toISOString(),
      fim: endDt.toISOString(),
      status: "confirmado",
      origem: "link_publico",
    })
    .select("id, titulo, descricao, inicio, fim, status")
    .single();

  if (apptErr || !appt) {
    return NextResponse.json({ error: "Erro ao criar agendamento." }, { status: 500 });
  }

  // Create reminder card automatically
  await admin.from("reminders").insert({
    tenant_id: tenantId,
    contact_id: contactId,
    appointment_id: appt.id,
    titulo: `Reunião: ${parsed.data.nome}`,
    conteudo: `Agendado via link público (/a/${cleanSlug}) para ${parsed.data.date.split("-").reverse().join("/")} às ${parsed.data.time}.`,
    cor: "azul",
    lembrar_em: new Date(startDt.getTime() - 30 * 60 * 1000).toISOString(),
    origem: "agendamento",
    tipo: "reuniao",
    concluido: false,
  });

  // Increment bookings_count
  await admin
    .from("booking_links")
    .update({ bookings_count: Number(link.bookings_count || 0) + 1 })
    .eq("id", link.id);

  // Best-effort Google Calendar sync
  if (link.organization_id) {
    void createGoogleCalendarEventForOrg(admin, String(link.organization_id), {
      summary: String(appt.titulo),
      description: appt.descricao ? String(appt.descricao) : null,
      startIso: String(appt.inicio),
      endIso: String(appt.fim),
      timeZone: String(link.timezone || "America/Sao_Paulo"),
    })
      .then(async (ev) => {
        if (ev?.googleEventId) {
          await admin
            .from("appointments")
            .update({ google_event_id: ev.googleEventId })
            .eq("id", appt.id)
            .eq("tenant_id", tenantId);
        }
      })
      .catch(() => undefined);
  }

  // Best-effort WhatsApp confirmation
  if (link.send_whatsapp_confirmation && normalizedPhone.length >= 10) {
    void (async () => {
      const { data: waSession } = await admin
        .from("whatsapp_sessions")
        .select("session_name, waha_session_name")
        .eq("tenant_id", tenantId)
        .in("status", ["WORKING", "connected", "CONNECTED", "ONLINE"])
        .order("atualizado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      const sName = String(
        (waSession as { waha_session_name?: string | null; session_name?: string | null } | null)
          ?.waha_session_name ||
          waSession?.session_name ||
          ""
      ).trim();
      if (!sName) return;
      const cfg = getWahaRuntimeConfig();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...buildCfAccessHeaders(cfg),
      };
      if (cfg.apiKey) headers["X-Api-Key"] = cfg.apiKey;
      const brDate = parsed.data.date.split("-").reverse().join("/");
      const text = `Olá, ${parsed.data.nome.split(" ")[0]}! Seu agendamento "${link.titulo}" está confirmado para ${brDate} às ${parsed.data.time}. Qualquer dúvida é só responder por aqui!`;
      await fetch(`${cfg.baseUrl}/api/sendText`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          session: sName,
          chatId: resolveWahaOutboundChatId(null, normalizedPhone),
          text,
        }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => undefined);
    })();
  }

  return NextResponse.json({
    ok: true,
    appointment: {
      id: appt.id,
      titulo: link.titulo,
      date: parsed.data.date,
      time: parsed.data.time,
      duracao_minutos: link.duracao_minutos,
    },
  });
}
