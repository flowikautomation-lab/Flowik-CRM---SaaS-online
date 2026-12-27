import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createGoogleCalendarEventForOrg,
  listGoogleCalendarBusySlotsForOrg,
} from "@/lib/integrations/google-oauth";
import {
  notifyOwnerViaN8nOrWaha,
  sendDemoBookingEmailToSupport,
  sendLeadWhatsAppWelcomeViaN8nOrWaha,
} from "@/lib/alerts/notify-owner";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/auth/email-otp";

const OWNER_CALENDAR_ORG_FALLBACK = "7d7cac98-713a-45a3-a75f-b95f44f273dd";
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

async function resolveOwnerCalendarOrgId(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
): Promise<string> {
  const { data: superProfiles } = await admin
    .from("profiles")
    .select("id")
    .eq("is_super_admin", true)
    .limit(10);

  const superUserIds = (superProfiles || [])
    .map((p) => String(p.id || ""))
    .filter(Boolean);

  if (superUserIds.length > 0) {
    const { data: superMemberships } = await admin
      .from("organization_members")
      .select("organization_id")
      .in("user_id", superUserIds)
      .limit(20);

    const superOrgIds = Array.from(
      new Set(
        (superMemberships || [])
          .map((m) => String(m.organization_id || ""))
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
      if (calRow?.organization_id) return String(calRow.organization_id);
    }
  }
  return OWNER_CALENDAR_ORG_FALLBACK;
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

  const minLeadMs = nowMs + 2 * 60 * 60 * 1000; // at least 2 hours from now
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
    if (dow === 0 || dow === 6) continue; // skip weekends

    daysAdded++;
    for (let hour = BUSINESS_START_HOUR; hour < BUSINESS_END_HOUR; hour++) {
      // Every 60 minutes offers a clean 45-min slot (09:00, 10:00, ..., 17:00)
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
  const ownerOrgId = await resolveOwnerCalendarOrgId(admin);

  const [gcal, dbBookings] = await Promise.all([
    listGoogleCalendarBusySlotsForOrg(admin, ownerOrgId, {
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

  const ownerOrgId = await resolveOwnerCalendarOrgId(admin);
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

  // Create Google Calendar event in owner's connected Google Calendar
  const calEvent = await createGoogleCalendarEventForOrg(admin, ownerOrgId, {
    summary: sourceTitle,
    description,
    startIso,
    endIso,
    timeZone: "America/Sao_Paulo",
  }).catch(() => null);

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
      google_event_id: calEvent?.googleEventId ?? null,
      google_event_link: calEvent?.htmlLink ?? null,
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

  // If this came from the CRM free advisory promo, mark it seen immediately
  if (parsed.data.source === "crm_advisory_promo" && userId) {
    await admin
      .from("profiles")
      .update({ advisory_promo_seen_at: new Date().toISOString() })
      .eq("id", userId);
  }

  // Notify owner (WhatsApp + Email support@flowik.online) AND welcome/confirm lead on WhatsApp
  const [ownerWaRes, leadWaRes, emailRes] = await Promise.all([
    notifyOwnerViaN8nOrWaha({
      event: "demo_booking",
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
        google_event_link: calEvent?.htmlLink ?? null,
      },
    }).catch(() => ({ delivered: false, channel: "none" as const })),
    sendLeadWhatsAppWelcomeViaN8nOrWaha({
      leadPhone: parsed.data.phone,
      name: parsed.data.name,
      companyName: parsed.data.companyName,
      scheduledLabel: label.fullLabel,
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
      googleEventLink: calEvent?.htmlLink ?? null,
    }).catch(() => false),
  ]);

  if (inserted?.id) {
    await admin
      .from("demo_bookings")
      .update({
        ...(ownerWaRes.delivered ? { whatsapp_notified_at: new Date().toISOString() } : {}),
        metadata: {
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
      calendarSynced: Boolean(calEvent?.googleEventId),
      message:
        "Agendamento confirmado! Um dos nossos assessores de atendimento entrará em contato pelo WhatsApp em até 12h.",
    },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
