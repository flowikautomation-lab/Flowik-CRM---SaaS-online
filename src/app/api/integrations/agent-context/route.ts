import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import {
  appendGoogleSheetRowForOrg,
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
    appointment: z
      .object({
        shouldBook: z.boolean().optional(),
        title: z.string().optional(),
        startIso: z.string().optional(),
        durationMinutes: z.number().optional(),
        notes: z.string().optional(),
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
    appointment,
  } = parsed.data;

  const result: { googleEventId: string | null; sheetsSynced: boolean; notionSynced: boolean } = {
    googleEventId: null,
    sheetsSynced: false,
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

      const gEvent = await createGoogleCalendarEventForOrg(admin, organizationId, {
        summary: appointment.title?.trim() || `Reunião — ${leadName || "Lead"}`,
        description: descParts.join("\n\n"),
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(startMs + durationMs).toISOString(),
        timeZone: timeZone || "America/Sao_Paulo",
      }).catch(() => null);

      if (gEvent) {
        result.googleEventId = gEvent.googleEventId;
        if (appointmentId) {
          await admin
            .from("appointments")
            .update({ google_event_id: gEvent.googleEventId })
            .eq("id", appointmentId);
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
