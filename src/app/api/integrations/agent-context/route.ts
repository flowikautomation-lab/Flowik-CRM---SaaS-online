import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import {
  appendGoogleSheetRowForOrg,
  appendGoogleSheetSaleRowForOrg,
  appendNotionLeadForOrg,
  createGoogleCalendarEventForOrg,
  readGoogleSheetPreviewForOrg,
  readNotionSummaryForOrg,
} from "@/lib/integrations/google-oauth";

const RequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("read_context"),
    organizationId: z.string().uuid(),
    enabledChannels: z.array(z.string()).default([]),
  }),
  z.object({
    action: z.literal("check_availability"),
    tenantId: z.string().uuid(),
    requestedStartIso: z.string().min(10),
    durationMinutes: z.number().min(15).max(240).optional().default(60),
    agentId: z.string().uuid().optional(),
  }),
  z.object({
    action: z.literal("create_reminder"),
    tenantId: z.string().uuid(),
    contactId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    titulo: z.string().min(1).max(200),
    conteudo: z.string().max(1000).optional(),
    cor: z.enum(["amarelo", "azul", "verde", "rosa", "roxo", "laranja"]).optional().default("amarelo"),
    tipo: z.enum(["reuniao", "remarcacao", "cancelamento", "followup", "geral"]).optional().default("geral"),
    lembrarEm: z.string().optional(),
  }),
  z.object({
    action: z.literal("sync_outbound"),
    organizationId: z.string().uuid(),
    tenantId: z.string().uuid(),
    contactId: z.string().uuid().optional(),
    appointmentId: z.string().uuid().optional(),
    leadName: z.string().optional(),
    phone: z.string().optional(),
    company: z.string().optional(),
    temperature: z.string().optional(),
    intentSummary: z.string().optional(),
    timeZone: z.string().optional(),
    enabledChannels: z.array(z.string()).default([]),
    sale: z
      .object({
        product: z.string().optional(),
        quantity: z.number().optional(),
        amount: z.union([z.number(), z.string()]).optional(),
        status: z.string().optional(),
        summary: z.string().optional(),
      })
      .optional(),
    appointment: z
      .object({
        shouldBook: z.boolean().optional(),
        title: z.string().optional(),
        startIso: z.string().optional(),
        durationMinutes: z.number().optional(),
        notes: z.string().optional(),
        appointmentType: z.enum(["reuniao", "horario"]).optional(),
      })
      .optional(),
  }),
]);

function eqConst(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function isAuthorizedInternalRequest(req: NextRequest): boolean {
  const provided = req.headers.get("x-flowik-bridge-secret") || "";
  const validSecrets = [
    readServerEnv("N8N_BRIDGE_SECRET"),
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

/**
 * POST /api/integrations/agent-context
 * Server-to-server endpoint used by `n8n-crm-bridge` and `crm-ai-assistant` to read
 * connected integrations (Google Sheets, Notion) and mirror outbound actions (Google Calendar, Sheets, Notion).
 */
export async function POST(req: NextRequest) {
  if (!isAuthorizedInternalRequest(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "db_unavailable" }, { status: 503 });
  }

  if (parsed.data.action === "read_context") {
    const { organizationId, enabledChannels } = parsed.data;
    const chunks: string[] = [];

    const tasks: Promise<void>[] = [];
    if (enabledChannels.includes("google_sheets")) {
      tasks.push(
        readGoogleSheetPreviewForOrg(admin, organizationId)
          .then((text) => {
            if (text) chunks.push(`[Google Sheets conectado]\n${text}`);
          })
          .catch(() => undefined)
      );
    }
    if (enabledChannels.includes("notion")) {
      tasks.push(
        readNotionSummaryForOrg(admin, organizationId)
          .then((text) => {
            if (text) chunks.push(`[Notion conectado]\n${text}`);
          })
          .catch(() => undefined)
      );
    }

    await Promise.all(tasks);
    return NextResponse.json({
      ok: true,
      contextText: chunks.join("\n\n"),
    });
  }

  if (parsed.data.action === "check_availability") {
    const { tenantId, requestedStartIso, durationMinutes, agentId } = parsed.data;
    const reqStart = new Date(requestedStartIso);
    if (Number.isNaN(reqStart.getTime())) {
      return NextResponse.json({ error: "invalid_date" }, { status: 400 });
    }
    const durMs = durationMinutes * 60_000;
    const reqEnd = new Date(reqStart.getTime() + durMs);

    const windowStart = new Date(reqStart.getTime() - 2 * 60 * 60_000).toISOString();
    const windowEnd = new Date(reqStart.getTime() + 48 * 60 * 60_000).toISOString();

    const [{ data: busyRows }, { data: agentRow }] = await Promise.all([
      admin
        .from("appointments")
        .select("inicio, fim, titulo, status")
        .eq("tenant_id", tenantId)
        .neq("status", "cancelado")
        .gte("fim", windowStart)
        .lte("inicio", windowEnd),
      agentId
        ? admin
            .from("ai_agents")
            .select("horario_empresa")
            .eq("id", agentId)
            .eq("tenant_id", tenantId)
            .maybeSingle()
        : admin
            .from("ai_agents")
            .select("horario_empresa")
            .eq("tenant_id", tenantId)
            .limit(1)
            .maybeSingle(),
    ]);

    const overlaps = (startMs: number, endMs: number) =>
      (busyRows || []).some((row) => {
        const bStart = new Date(row.inicio).getTime();
        const bEnd = new Date(row.fim).getTime();
        return startMs < bEnd && endMs > bStart;
      });

    const isAvailable = !overlaps(reqStart.getTime(), reqEnd.getTime());
    const alternatives: Array<{ startIso: string; endIso: string }> = [];

    if (!isAvailable) {
      const empresaHours = Array.isArray(agentRow?.horario_empresa)
        ? (agentRow.horario_empresa as Array<{ dia?: string; ativo?: boolean; inicio?: string; fim?: string }>)
        : [];
      const dayKeys = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];

      for (let step = 1; step <= 48 && alternatives.length < 3; step += 1) {
        const candStart = new Date(reqStart.getTime() + step * 60 * 60_000);
        const candEnd = new Date(candStart.getTime() + durMs);
        const dayKey = dayKeys[candStart.getDay()];
        const rule = empresaHours.find((h) => h.dia === dayKey);
        if (rule) {
          if (rule.ativo === false) continue;
          const [sh, sm] = (rule.inicio || "08:00").split(":").map(Number);
          const [eh, em] = (rule.fim || "18:00").split(":").map(Number);
          const cMins = candStart.getHours() * 60 + candStart.getMinutes();
          const eMins = cMins + durationMinutes;
          if (cMins < (sh || 8) * 60 + (sm || 0) || eMins > (eh || 18) * 60 + (em || 0)) {
            continue;
          }
        }
        if (!overlaps(candStart.getTime(), candEnd.getTime())) {
          alternatives.push({ startIso: candStart.toISOString(), endIso: candEnd.toISOString() });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      available: isAvailable,
      requestedStartIso: reqStart.toISOString(),
      requestedEndIso: reqEnd.toISOString(),
      suggestedSlots: alternatives,
    });
  }

  if (parsed.data.action === "create_reminder") {
    const { tenantId, contactId, appointmentId, titulo, conteudo, cor, tipo, lembrarEm } =
      parsed.data;
    const { data: created, error: rErr } = await admin
      .from("reminders")
      .insert({
        tenant_id: tenantId,
        contact_id: contactId ?? null,
        appointment_id: appointmentId ?? null,
        titulo,
        conteudo: conteudo ?? null,
        cor,
        tipo,
        origem: "ia",
        lembrar_em: lembrarEm || new Date().toISOString(),
      })
      .select("id")
      .single();

    if (rErr) {
      return NextResponse.json({ error: rErr.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, id: created.id });
  }

  // sync_outbound
  const {
    organizationId,
    appointmentId,
    leadName,
    phone,
    company,
    temperature,
    intentSummary,
    timeZone,
    enabledChannels,
    sale,
    appointment,
  } = parsed.data;

  const result: {
    googleEventId: string | null;
    sheetsSynced: boolean;
    sheetsSaleSynced: boolean;
    sheetsStockUpdated: boolean;
    notionSynced: boolean;
  } = {
    googleEventId: null,
    sheetsSynced: false,
    sheetsSaleSynced: false,
    sheetsStockUpdated: false,
    notionSynced: false,
  };

  if (appointment?.shouldBook && appointment.startIso) {
    const startMs = new Date(appointment.startIso).getTime();
    if (!Number.isNaN(startMs)) {
      const durationMs = Math.max(15, Math.min(240, Number(appointment.durationMinutes || 60))) * 60_000;
      const descParts: string[] = [];
      if (appointment.notes?.trim()) descParts.push(appointment.notes.trim());
      if (intentSummary?.trim() && intentSummary.trim() !== appointment.notes?.trim()) {
        descParts.push(`Resumo: ${intentSummary.trim()}`);
      }
      const contactInfo = [
        leadName ? `Lead: ${leadName}` : "",
        company ? `Empresa: ${company}` : "",
        phone ? `WhatsApp: ${phone}` : "",
      ].filter(Boolean);
      if (contactInfo.length > 0) descParts.push(contactInfo.join(" | "));
      descParts.push("Agendado automaticamente pelo Agente de IA.");

      const aptTitle = appointment.title?.trim() || `Reunião — ${leadName || "Lead"}`;
      const isOnlineMeeting =
        appointment.appointmentType === "reuniao"
          ? true
          : appointment.appointmentType === "horario"
            ? false
            : /(reuni[aã]o|call|online|meet|v[ií]deo|videoconfer|demo|apresenta[cç][aã]o)/i.test(aptTitle) &&
              !/(presencial|loja|instala[cç][aã]o|retirada|oficina|cl[ií]nica|visita)/i.test(aptTitle);

      const gEvent = await createGoogleCalendarEventForOrg(admin, organizationId, {
        summary: aptTitle,
        description: descParts.join("\n\n"),
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(startMs + durationMs).toISOString(),
        timeZone: timeZone || "America/Sao_Paulo",
        createMeetLink: isOnlineMeeting,
      }).catch(() => null);

      if (gEvent) {
        result.googleEventId = gEvent.googleEventId;
        if (appointmentId) {
          await admin
            .from("appointments")
            .update({
              google_event_id: gEvent.googleEventId,
              meeting_url: gEvent.meetLink || null,
              appointment_type: isOnlineMeeting ? "reuniao" : "horario",
            })
            .eq("id", appointmentId)
            .eq("tenant_id", parsed.data.tenantId);
        }
      }
    }
  }

  if (enabledChannels.includes("google_sheets")) {
    result.sheetsSynced = await appendGoogleSheetRowForOrg(admin, organizationId, [
      new Date().toISOString(),
      leadName || "Lead WhatsApp",
      phone || "",
      company || "",
      temperature || "morno",
      intentSummary || "",
    ]).catch(() => false);

    if (sale && (sale.product || sale.amount != null)) {
      const saleRes = await appendGoogleSheetSaleRowForOrg(admin, organizationId, {
        cliente: leadName || "Cliente",
        telefone: phone || "",
        produto: sale.product,
        quantidade: sale.quantity,
        valor: sale.amount,
        status: sale.status || "Venda confirmada",
        resumo: sale.summary || intentSummary || "",
      }).catch(() => ({ ok: false, stockUpdated: false }));
      result.sheetsSaleSynced = saleRes.ok;
      result.sheetsStockUpdated = saleRes.stockUpdated;
    }
  }

  if (enabledChannels.includes("notion")) {
    result.notionSynced = await appendNotionLeadForOrg(admin, organizationId, {
      name: leadName || "Lead WhatsApp",
      phone,
      summary: intentSummary,
      temperature,
    }).catch(() => false);
  }

  return NextResponse.json({ ok: true, ...result });
}
