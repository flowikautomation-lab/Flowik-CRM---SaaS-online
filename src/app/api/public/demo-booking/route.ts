import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createGoogleCalendarEventDetailed,
  listGoogleCalendarBusySlotsForOrg,
} from "@/lib/integrations/google-oauth";
import {
  normalizeWhatsAppChatId,
  notifyOwnerViaN8nOrWaha,
  sendDemoBookingEmailToSupport,
  sendLeadWhatsAppWelcomeViaN8nOrWaha,
} from "@/lib/alerts/notify-owner";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/auth/email-otp";
import { readServerEnv } from "@/lib/env";

function toGoogleCalendarUtcStamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function buildGoogleCalendarTemplateLink(params: {
  title: string;
  description: string;
  startIso: string;
  endIso: string;
}): string {
  const url = new URL("https://calendar.google.com/calendar/render");
  url.searchParams.set("action", "TEMPLATE");
  url.searchParams.set("text", params.title);
  url.searchParams.set(
    "dates",
    `${toGoogleCalendarUtcStamp(params.startIso)}/${toGoogleCalendarUtcStamp(params.endIso)}`
  );
  url.searchParams.set("details", params.description);
  return url.toString();
}

const OWNER_CALENDAR_ORG_FALLBACK = "7d7cac98-713a-45a3-a75f-b95f44f273dd";
const OWNER_TENANT_FALLBACK = "6e5a06f2-c197-40f2-88e4-ce581033ac71";
const SLOT_MINUTES = 45;
const BUSINESS_START_HOUR = 9;
const BUSINESS_END_HOUR = 18;
const BRT_OFFSET_MS = -3 * 60 * 60 * 1000; // America/Sao_Paulo (UTC-3)
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const bookingSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(120),
  phone: z
    .string()
    .trim()
    .min(8, "Informe seu WhatsApp com DDD.")
    .max(30)
    .refine((v) => v.replace(/\D/g, "").length >= 10, "WhatsApp inválido."),
  email: z.string().trim().email("E-mail inválido.").max(254).optional().or(z.literal("")),
  companyName: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  role: z.string().trim().min(2, "Informe sua função na empresa.").max(80),
  niche: z.string().trim().min(2, "Selecione ou informe o nicho.").max(100),
  painPoint: z.string().trim().min(3, "Conte qual dor quer resolver.").max(600),
  scheduledStart: z.string().datetime({ offset: true }),
  source: z.enum(["landing_page", "crm_advisory_promo"]).optional().default("landing_page"),
});

interface SuperAdminContext {
  organizationId: string;
  tenantId: string | null;
  wahaSessionId: string | null;
  wahaSessionName: string | null;
}

async function resolveSuperAdminContext(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
): Promise<SuperAdminContext> {
  const { data: superProfiles } = await admin
    .from("profiles")
    .select("id")
    .eq("is_super_admin", true)
    .limit(10);

  const superUserIds = (superProfiles || [])
    .map((p) => String(p.id || ""))
    .filter(Boolean);

  let orgId = OWNER_CALENDAR_ORG_FALLBACK;
  let tenantId: string | null = OWNER_TENANT_FALLBACK;
  let wahaSessionId: string | null = null;
  let wahaSessionName: string | null = null;

  if (superUserIds.length > 0) {
    const [{ data: superMemberships }, { data: superTenantMembers }] = await Promise.all([
      admin
        .from("organization_members")
        .select("organization_id")
        .in("user_id", superUserIds)
        .limit(20),
      admin
        .from("tenant_members")
        .select("tenant_id")
        .in("user_id", superUserIds)
        .limit(20),
    ]);

    const superOrgIds = Array.from(
      new Set(
        (superMemberships || [])
          .map((m) => String(m.organization_id || ""))
          .filter(Boolean)
      )
    );
    const superTenantIds = Array.from(
      new Set(
        (superTenantMembers || [])
          .map((m) => String(m.tenant_id || ""))
          .filter(Boolean)
      )
    );

    if (superOrgIds.length > 0) {
      const { data: calRow } = await admin
        .from("channel_integrations")
        .select("organization_id")
        .in("organization_id", superOrgIds)
        .eq("channel", "google_calendar")
        .eq("status", "connected")
        .limit(1)
        .maybeSingle();
      if (calRow?.organization_id) {
        orgId = String(calRow.organization_id);
      }
    }

    if (superTenantIds.length > 0) {
      // Prefer the Super Admin tenant that actually has a connected/WORKING WAHA session
      const { data: activeSess } = await admin
        .from("whatsapp_sessions")
        .select("id, tenant_id, waha_session_name, session_name")
        .in("tenant_id", superTenantIds)
        .or("connection_status.eq.connected,status.eq.WORKING")
        .order("atualizado_em", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (activeSess?.tenant_id) {
        tenantId = String(activeSess.tenant_id);
        wahaSessionId = String(activeSess.id);
        wahaSessionName = String(activeSess.waha_session_name || activeSess.session_name || "");
      } else {
        const { data: fallbackTenant } = await admin
          .from("tenants")
          .select("id")
          .eq("organization_id", orgId)
          .limit(1)
          .maybeSingle();
        if (fallbackTenant?.id) tenantId = String(fallbackTenant.id);
      }
    }
  }

  if (tenantId && !wahaSessionName) {
    const { data: fallbackSess } = await admin
      .from("whatsapp_sessions")
      .select("id, waha_session_name, session_name")
      .eq("tenant_id", tenantId)
      .or("connection_status.eq.connected,status.eq.WORKING")
      .order("atualizado_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (fallbackSess) {
      wahaSessionId = String(fallbackSess.id);
      wahaSessionName = String(fallbackSess.waha_session_name || fallbackSess.session_name || "");
    }
  }

  return {
    organizationId: orgId,
    tenantId,
    wahaSessionId,
    wahaSessionName: wahaSessionName || null,
  };
}

function formatSlotLabel(startMs: number): {
  dateKey: string;
  dayLabel: string;
  timeLabel: string;
  fullLabel: string;
} {
  const brt = new Date(startMs + BRT_OFFSET_MS);
  const year = brt.getUTCFullYear();
  const month = String(brt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(brt.getUTCDate()).padStart(2, "0");
  const hour = String(brt.getUTCHours()).padStart(2, "0");
  const minute = String(brt.getUTCMinutes()).padStart(2, "0");
  const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const wd = weekdays[brt.getUTCDay()];
  return {
    dateKey: `${year}-${month}-${day}`,
    dayLabel: `${wd}, ${day}/${month}`,
    timeLabel: `${hour}:${minute}`,
    fullLabel: `${wd}, ${day}/${month}/${year} às ${hour}:${minute} (BRT)`,
  };
}

function generateCandidateSlots(nowMs: number, businessDaysCount = 7): Array<{
  startMs: number;
  endMs: number;
  startIso: string;
  endIso: string;
  dateKey: string;
  dayLabel: string;
  timeLabel: string;
  fullLabel: string;
}> {
  const results: Array<{
    startMs: number;
    endMs: number;
    startIso: string;
    endIso: string;
    dateKey: string;
    dayLabel: string;
    timeLabel: string;
    fullLabel: string;
  }> = [];

  const minLeadMs = nowMs + 2 * 60 * 60 * 1000;
  const nowBrt = new Date(nowMs + BRT_OFFSET_MS);
  const baseDayUtcMidnight = Date.UTC(
    nowBrt.getUTCFullYear(),
    nowBrt.getUTCMonth(),
    nowBrt.getUTCDate()
  );

  let daysAdded = 0;
  let offset = 0;
  while (daysAdded < businessDaysCount && offset < 21) {
    const dayBrtMidnight = baseDayUtcMidnight + offset * 86_400_000;
    const dow = new Date(dayBrtMidnight).getUTCDay();
    offset++;
    if (dow === 0 || dow === 6) continue;

    daysAdded++;
    for (let hour = BUSINESS_START_HOUR; hour < BUSINESS_END_HOUR; hour++) {
      const slotStartMs = dayBrtMidnight + hour * 3_600_000 - BRT_OFFSET_MS;
      const slotEndMs = slotStartMs + SLOT_MINUTES * 60_000;
      if (slotStartMs < minLeadMs) continue;
      const label = formatSlotLabel(slotStartMs);
      results.push({
        startMs: slotStartMs,
        endMs: slotEndMs,
        startIso: new Date(slotStartMs).toISOString(),
        endIso: new Date(slotEndMs).toISOString(),
        ...label,
      });
    }
  }
  return results;
}

async function syncDemoBookingToSuperAdminCrm(params: {
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
  superTenantId: string;
  wahaSessionId: string | null;
  name: string;
  phone: string;
  email: string | null;
  companyName: string;
  role: string;
  niche: string;
  painPoint: string;
  scheduledLabel: string;
  startIso: string;
  endIso: string;
  source: "landing_page" | "crm_advisory_promo";
  summaryTitle: string;
  description: string;
  googleEventId: string | null;
  meetingUrl: string | null;
  confirmationText: string;
  nowIso: string;
}): Promise<{ contactId: string | null; appointmentId: string | null }> {
  const { admin, superTenantId } = params;
  const chatId = normalizeWhatsAppChatId(params.phone);
  const intlPhone = chatId ? chatId.split("@")[0] : params.phone.replace(/\D/g, "");
  const suffix8 = intlPhone.slice(-8);

  // Resolve "Agendado" pipeline stage on Super Admin tenant (fallback to initial stage)
  const { data: stages } = await admin
    .from("pipeline_stages")
    .select("id, nome, is_inicial")
    .eq("tenant_id", superTenantId)
    .order("ordem", { ascending: true });

  const agendadoStage = (stages || []).find((s) => /agend/i.test(String(s.nome || "")));
  const initialStage = (stages || []).find((s) => s.is_inicial) || (stages || [])[0];
  const targetStageId = agendadoStage?.id || initialStage?.id || null;

  // Locate existing contact by normalized chat_id or phone suffix
  let existingContact: { id: string; tags: string[] | null; notas: string | null } | null = null;
  if (chatId) {
    const { data: byChat } = await admin
      .from("contacts")
      .select("id, tags, notas")
      .eq("tenant_id", superTenantId)
      .eq("chat_id", chatId)
      .maybeSingle();
    if (byChat) existingContact = byChat;
  }
  if (!existingContact && suffix8.length === 8) {
    const { data: byPhone } = await admin
      .from("contacts")
      .select("id, tags, notas")
      .eq("tenant_id", superTenantId)
      .ilike("telefone", `%${suffix8}`)
      .limit(1)
      .maybeSingle();
    if (byPhone) existingContact = byPhone;
  }

  const bookingNoteLine = [
    `[Agendamento ${params.scheduledLabel}]`,
    `Origem: ${params.source === "crm_advisory_promo" ? "Assessoria Gratuita (CRM)" : "Landing Page"}`,
    `Empresa: ${params.companyName}`,
    `Função: ${params.role}`,
    `Nicho: ${params.niche}`,
    `Dor: ${params.painPoint}`,
    params.email ? `E-mail: ${params.email}` : "",
    params.meetingUrl ? `Reunião: ${params.meetingUrl}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  const mergedTags = Array.from(
    new Set([
      ...(Array.isArray(existingContact?.tags) ? existingContact.tags : []),
      "demonstracao",
      params.niche.toLowerCase().replace(/\s*\/\s*/g, "-").slice(0, 32),
    ])
  );

  let contactId: string | null = existingContact?.id ? String(existingContact.id) : null;

  if (contactId) {
    const combinedNotes = [existingContact?.notas, bookingNoteLine].filter(Boolean).join("\n");
    await admin
      .from("contacts")
      .update({
        nome: params.name,
        empresa: params.companyName,
        ...(chatId ? { chat_id: chatId } : {}),
        ...(intlPhone ? { telefone: intlPhone } : {}),
        ...(params.wahaSessionId ? { session_id: params.wahaSessionId } : {}),
        ...(targetStageId ? { stage_id: targetStageId } : {}),
        ia_pausada: false, // Keep AI active so replies start an automated conversation
        lead_temperature: "quente",
        tags: mergedTags,
        notas: combinedNotes.slice(0, 2000),
        intent_summary: `Demonstração ${params.scheduledLabel} — ${params.painPoint}`.slice(0, 300),
        ultima_msg_em: params.nowIso,
        ultima_msg_preview: params.confirmationText.slice(0, 160),
        empresa_dados: {
          role: params.role,
          niche: params.niche,
          email: params.email,
          source: params.source,
        },
        atualizado_em: params.nowIso,
      })
      .eq("id", contactId)
      .eq("tenant_id", superTenantId);
  } else {
    const { data: createdContact } = await admin
      .from("contacts")
      .insert({
        tenant_id: superTenantId,
        session_id: params.wahaSessionId,
        chat_id: chatId || `${intlPhone}@c.us`,
        telefone: intlPhone,
        nome: params.name,
        empresa: params.companyName,
        stage_id: targetStageId,
        tags: mergedTags,
        notas: bookingNoteLine.slice(0, 2000),
        ia_pausada: false, // Keep AI active so replies start an automated conversation
        canal: "whatsapp",
        lead_temperature: "quente",
        intent_summary: `Demonstração ${params.scheduledLabel} — ${params.painPoint}`.slice(0, 300),
        ultima_msg_em: params.nowIso,
        ultima_msg_preview: params.confirmationText.slice(0, 160),
        empresa_dados: {
          role: params.role,
          niche: params.niche,
          email: params.email,
          source: params.source,
        },
      })
      .select("id")
      .maybeSingle();
    if (createdContact?.id) contactId = String(createdContact.id);
  }

  // Record outbound AI confirmation message in Super Admin's Inbox history
  if (contactId) {
    await admin.from("messages").insert({
      tenant_id: superTenantId,
      contact_id: contactId,
      direcao: "out",
      remetente: "ia",
      tipo: "texto",
      conteudo: params.confirmationText,
      enviada_em: params.nowIso,
    });
  }

  // Create meeting event in Super Admin's Agenda (/crm/agenda) with Meet/Calendar link
  const { data: createdAppt } = await admin
    .from("appointments")
    .insert({
      tenant_id: superTenantId,
      contact_id: contactId,
      titulo: params.summaryTitle,
      descricao: params.description,
      inicio: params.startIso,
      fim: params.endIso,
      status: "confirmado",
      origem: "ia",
      appointment_type: "reuniao",
      meeting_url: params.meetingUrl,
      google_event_id: params.googleEventId,
    })
    .select("id")
    .maybeSingle();

  return {
    contactId,
    appointmentId: createdAppt?.id ? String(createdAppt.id) : null,
  };
}

export async function GET(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rl = await checkRateLimit("api", `demo_slots:${clientIp}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas consultas de agenda. Aguarde um momento.");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço indisponível.", code: "supabase_not_configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const nowMs = Date.now();
  const candidates = generateCandidateSlots(nowMs, 7);
  if (candidates.length === 0) {
    return NextResponse.json({ slots: [], calendarConnected: false }, { headers: NO_STORE_HEADERS });
  }

  const rangeStart = candidates[0].startIso;
  const rangeEnd = candidates[candidates.length - 1].endIso;
  const superCtx = await resolveSuperAdminContext(admin);

  const [gcal, dbBookings] = await Promise.all([
    listGoogleCalendarBusySlotsForOrg(admin, superCtx.organizationId, {
      timeMinIso: rangeStart,
      timeMaxIso: rangeEnd,
    }),
    admin
      .from("demo_bookings")
      .select("scheduled_start, scheduled_end")
      .in("status", ["scheduled"])
      .gte("scheduled_end", rangeStart)
      .lte("scheduled_start", rangeEnd),
  ]);

  const busyRanges: Array<{ start: number; end: number }> = [];
  for (const b of gcal.busy) {
    const s = Date.parse(b.start);
    const e = Date.parse(b.end);
    if (!Number.isNaN(s) && !Number.isNaN(e)) busyRanges.push({ start: s, end: e });
  }
  for (const row of dbBookings.data || []) {
    const s = Date.parse(String(row.scheduled_start));
    const e = Date.parse(String(row.scheduled_end));
    if (!Number.isNaN(s) && !Number.isNaN(e)) busyRanges.push({ start: s, end: e });
  }

  const freeSlots = candidates
    .filter((slot) => !busyRanges.some((b) => slot.startMs < b.end && slot.endMs > b.start))
    .map((slot) => ({
      startIso: slot.startIso,
      endIso: slot.endIso,
      dateKey: slot.dateKey,
      dayLabel: slot.dayLabel,
      timeLabel: slot.timeLabel,
      fullLabel: slot.fullLabel,
    }));

  return NextResponse.json(
    {
      timezone: "America/Sao_Paulo",
      slotMinutes: SLOT_MINUTES,
      calendarConnected: gcal.connected,
      slots: freeSlots,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: NextRequest) {
  const clientIp = extractClientIp(request);
  const rl = await checkRateLimit("signup", `demo_book:${clientIp}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(
      rl,
      "Você já realizou vários agendamentos recentemente. Aguarde alguns minutos."
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido.", code: "invalid_json" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = bookingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Preencha todos os campos obrigatórios.",
        code: "validation_error",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Serviço indisponível.", code: "supabase_not_configured" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const startMs = Date.parse(parsed.data.scheduledStart);
  if (Number.isNaN(startMs) || startMs < Date.now() + 15 * 60_000) {
    return NextResponse.json(
      { error: "Escolha um horário futuro disponível.", code: "invalid_slot" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const endMs = startMs + SLOT_MINUTES * 60_000;
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();
  const label = formatSlotLabel(startMs);
  const nowIso = new Date().toISOString();

  // Double-booking protection against existing demo_bookings
  const { data: conflicts } = await admin
    .from("demo_bookings")
    .select("id")
    .eq("status", "scheduled")
    .lt("scheduled_start", endIso)
    .gt("scheduled_end", startIso)
    .limit(1);

  if (conflicts && conflicts.length > 0) {
    return NextResponse.json(
      {
        error: "Este horário acabou de ser reservado. Por favor, escolha outro.",
        code: "slot_unavailable",
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  // Optional logged-in user link (for CRM advisory promo modal)
  let userId: string | null = null;
  let userOrgId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
    if (user?.id) {
      userId = user.id;
      const { data: mem } = await admin
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      userOrgId = mem?.organization_id ? String(mem.organization_id) : null;
    }
  } catch {
    // Public landing page booking has no session
  }

  const superCtx = await resolveSuperAdminContext(admin);
  const cleanPhone = parsed.data.phone.replace(/\D/g, "");
  const sourceTitle =
    parsed.data.source === "crm_advisory_promo"
      ? `Assessoria Gratuita Flowik — ${parsed.data.companyName}`
      : `Demonstração Flowik CRM — ${parsed.data.companyName}`;

  const description = [
    `Origem: ${parsed.data.source === "crm_advisory_promo" ? "Assessoria gratuita (CRM)" : "Landing page"}`,
    `Nome: ${parsed.data.name}`,
    `WhatsApp: ${parsed.data.phone}`,
    parsed.data.email ? `E-mail: ${parsed.data.email}` : "",
    `Empresa: ${parsed.data.companyName}`,
    `Função: ${parsed.data.role}`,
    `Nicho: ${parsed.data.niche}`,
    `Principal dor: ${parsed.data.painPoint}`,
  ]
    .filter(Boolean)
    .join("\n");

  // 1) Create Google Calendar event + Google Meet link in Super Admin's connected calendar
  const calRes = await createGoogleCalendarEventDetailed(admin, superCtx.organizationId, {
    summary: sourceTitle,
    description,
    startIso,
    endIso,
    timeZone: "America/Sao_Paulo",
    createMeetLink: true,
  }).catch(() => ({ ok: false as const, error: "calendar_exception" }));

  const googleEventId = calRes.ok ? calRes.googleEventId : null;
  const googleEventLink = calRes.ok ? calRes.htmlLink : null;
  const googleMeetLink = calRes.ok ? (calRes.meetLink || calRes.htmlLink || null) : null;
  const calendarError = calRes.ok ? null : calRes.error;
  const configuredMeetingFallback = (readServerEnv("FLOWIK_DEMO_MEETING_URL") || "").trim();
  const effectiveMeetingLink =
    googleMeetLink ||
    googleEventLink ||
    configuredMeetingFallback ||
    buildGoogleCalendarTemplateLink({
      title: sourceTitle,
      description,
      startIso,
      endIso,
    });

  const { data: inserted, error: insertError } = await admin
    .from("demo_bookings")
    .insert({
      name: parsed.data.name,
      phone: cleanPhone,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      company_name: parsed.data.companyName,
      role: parsed.data.role,
      niche: parsed.data.niche,
      pain_point: parsed.data.painPoint,
      scheduled_start: startIso,
      scheduled_end: endIso,
      timezone: "America/Sao_Paulo",
      google_event_id: googleEventId,
      google_event_link: effectiveMeetingLink,
      source: parsed.data.source,
      user_id: userId,
      organization_id: userOrgId,
      status: "scheduled",
    })
    .select("id")
    .single();

  if (insertError) {
    return NextResponse.json(
      { error: "Não foi possível salvar seu agendamento agora.", code: "db_error" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  // Mark free advisory promo seen immediately when submitted from CRM
  if (parsed.data.source === "crm_advisory_promo" && userId) {
    await admin
      .from("profiles")
      .update({ advisory_promo_seen_at: nowIso })
      .eq("id", userId);
  }

  // 2) Send automatic WhatsApp confirmation to the lead from Super Admin's connected WAHA session
  //    AND notify owner + support@flowik.online
  const [leadWaRes, ownerWaRes, emailRes] = await Promise.all([
    sendLeadWhatsAppWelcomeViaN8nOrWaha({
      leadPhone: parsed.data.phone,
      name: parsed.data.name,
      companyName: parsed.data.companyName,
      scheduledLabel: label.fullLabel,
      meetingLink: effectiveMeetingLink,
      painPoint: parsed.data.painPoint,
      sessionName: superCtx.wahaSessionName,
    }).catch(() => ({
      delivered: false,
      channel: "none" as const,
      messageText: `Olá, ${parsed.data.name.split(" ")[0]}! Agendamento confirmado para ${label.fullLabel}. Link da reunião: ${effectiveMeetingLink}`,
    })),
    notifyOwnerViaN8nOrWaha({
      event: "demo_booking",
      sessionName: superCtx.wahaSessionName,
      data: {
        booking_id: inserted?.id ?? null,
        source: parsed.data.source,
        name: parsed.data.name,
        phone: parsed.data.phone,
        company_name: parsed.data.companyName,
        role: parsed.data.role,
        niche: parsed.data.niche,
        pain_point: parsed.data.painPoint,
        scheduled_start: startIso,
        scheduled_label: label.fullLabel,
        google_event_link: googleEventLink || effectiveMeetingLink,
        google_meet_link: effectiveMeetingLink,
      },
    }).catch(() => ({ delivered: false, channel: "none" as const })),
    sendDemoBookingEmailToSupport({
      source: parsed.data.source,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email || null,
      companyName: parsed.data.companyName,
      role: parsed.data.role,
      niche: parsed.data.niche,
      painPoint: parsed.data.painPoint,
      scheduledLabel: label.fullLabel,
      googleEventLink: effectiveMeetingLink,
    }).catch(() => false),
  ]);

  // 3) Upsert lead + AI confirmation message + Agenda appointment on Super Admin CRM
  let crmSync = { contactId: null as string | null, appointmentId: null as string | null };
  if (superCtx.tenantId) {
    crmSync = await syncDemoBookingToSuperAdminCrm({
      admin,
      superTenantId: superCtx.tenantId,
      wahaSessionId: superCtx.wahaSessionId,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      companyName: parsed.data.companyName,
      role: parsed.data.role,
      niche: parsed.data.niche,
      painPoint: parsed.data.painPoint,
      scheduledLabel: label.fullLabel,
      startIso,
      endIso,
      source: parsed.data.source,
      summaryTitle: sourceTitle,
      description,
      googleEventId,
      meetingUrl: effectiveMeetingLink,
      confirmationText: leadWaRes.messageText,
      nowIso,
    }).catch(() => ({ contactId: null, appointmentId: null }));
  }

  if (inserted?.id) {
    await admin
      .from("demo_bookings")
      .update({
        ...(ownerWaRes.delivered ? { whatsapp_notified_at: nowIso } : {}),
        metadata: {
          super_tenant_id: superCtx.tenantId,
          super_waha_session: superCtx.wahaSessionName,
          super_contact_id: crmSync.contactId,
          super_appointment_id: crmSync.appointmentId,
          google_meet_link: effectiveMeetingLink,
          calendar_error: calendarError,
          owner_whatsapp_channel: ownerWaRes.channel,
          lead_whatsapp_sent: leadWaRes.delivered,
          lead_whatsapp_channel: leadWaRes.channel,
          support_email_sent: Boolean(emailRes),
        },
      })
      .eq("id", inserted.id);
  }

  return NextResponse.json(
    {
      ok: true,
      bookingId: inserted?.id ?? null,
      scheduledLabel: label.fullLabel,
      calendarSynced: Boolean(googleEventId),
      meetingUrl: effectiveMeetingLink,
      leadWhatsappSent: leadWaRes.delivered,
      message:
        "Agendamento confirmado! Já enviamos a confirmação no seu WhatsApp e nossa agenda está reservada.",
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
