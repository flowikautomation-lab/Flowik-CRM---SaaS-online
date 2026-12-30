import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { listGoogleCalendarBusySlotsForOrg } from "@/lib/integrations/google-oauth";

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

function fmtMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = String(slug || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(cleanSlug)) {
    return NextResponse.json({ error: "Agenda não encontrada." }, { status: 404 });
  }
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const rl = await checkRateLimit("api", `slots:${cleanSlug}:${ip}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas consultas em sequência. Aguarde alguns instantes.");
  }
  const dateStr = (req.nextUrl.searchParams.get("date") || "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return NextResponse.json({ error: "Informe date=YYYY-MM-DD." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Banco indisponível." }, { status: 503 });

  const { data: link } = await admin
    .from("booking_links")
    .select(
      "id, tenant_id, organization_id, titulo, duracao_minutos, buffer_minutos, dias_semana, hora_inicio, hora_fim, timezone, is_active"
    )
    .eq("slug", cleanSlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!link) {
    return NextResponse.json({ error: "Agenda não encontrada." }, { status: 404 });
  }

  // Interpret date in America/Sao_Paulo (-03:00)
  const dayStartIso = `${dateStr}T00:00:00-03:00`;
  const dayEndIso = `${dateStr}T23:59:59-03:00`;
  const dayDate = new Date(`${dateStr}T12:00:00-03:00`);
  const weekday = dayDate.getDay();
  const allowedDays = Array.isArray(link.dias_semana) ? link.dias_semana : [1, 2, 3, 4, 5];
  if (!allowedDays.includes(weekday)) {
    return NextResponse.json({ date: dateStr, slots: [] });
  }

  const [apptsRes, gcalRes] = await Promise.all([
    admin
      .from("appointments")
      .select("inicio, fim, status")
      .eq("tenant_id", link.tenant_id)
      .neq("status", "cancelado")
      .gte("inicio", dayStartIso)
      .lte("inicio", dayEndIso),
    link.organization_id
      ? listGoogleCalendarBusySlotsForOrg(admin, String(link.organization_id), {
          timeMinIso: dayStartIso,
          timeMaxIso: dayEndIso,
        }).catch(() => ({ connected: false, busy: [] }))
      : Promise.resolve({ connected: false, busy: [] }),
  ]);

  const busyRanges = [
    ...(apptsRes.data || []).map((a) => ({
      start: new Date(String(a.inicio)).getTime(),
      end: new Date(String(a.fim)).getTime(),
    })),
    ...(gcalRes.busy || []).map((b) => ({
      start: new Date(String(b.start)).getTime(),
      end: new Date(String(b.end)).getTime(),
    })),
  ];

  const startMin = parseMinutes(String(link.hora_inicio || "09:00"));
  const endMin = parseMinutes(String(link.hora_fim || "18:00"));
  const duration = Number(link.duracao_minutos || 30);
  const buffer = Number(link.buffer_minutos || 0);
  const step = Math.max(15, duration + buffer);
  const nowMs = Date.now() + 30 * 60 * 1000; // minimum 30min lead time

  const slots: string[] = [];
  for (let m = startMin; m + duration <= endMin; m += step) {
    const label = fmtMinutes(m);
    const slotStart = new Date(`${dateStr}T${label}:00-03:00`).getTime();
    const slotEnd = slotStart + duration * 60 * 1000;
    if (slotStart < nowMs) continue;
    const overlaps = busyRanges.some((b) => slotStart < b.end && slotEnd > b.start);
    if (!overlaps) slots.push(label);
  }

  return NextResponse.json({ date: dateStr, slots }, { headers: { "Cache-Control": "no-store" } });
}
