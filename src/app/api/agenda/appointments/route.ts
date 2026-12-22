import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { createGoogleCalendarEventForOrg } from "@/lib/integrations/google-oauth";

const CreateAppointmentSchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  titulo: z.string().min(1).max(200),
  descricao: z.string().max(2000).nullable().optional(),
  inicio: z.string().min(10),
  fim: z.string().min(10),
  status: z
    .enum(["agendado", "confirmado", "cancelado", "concluido", "faltou"])
    .optional(),
  origem: z.enum(["humano", "ia"]).optional(),
});

function eqConst(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * POST /api/agenda/appointments
 * Creates an appointment in `public.appointments` and automatically mirrors it to
 * Google Calendar when the workspace has Google Calendar connected.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = CreateAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados de agendamento inválidos." }, { status: 400 });
  }

  const data = parsed.data;
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Serviço de banco indisponível." }, { status: 503 });
  }

  // Auth: allow either internal bridge secret OR authenticated workspace member
  const bridgeHeader = req.headers.get("x-flowik-bridge-secret") || "";
  const expectedBridge =
    readServerEnv("N8N_BRIDGE_SECRET") ||
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET") ||
    "";
  const isInternal = Boolean(
    bridgeHeader && expectedBridge && eqConst(bridgeHeader, expectedBridge)
  );

  if (!isInternal) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase não configurado." }, { status: 503 });
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const [{ data: member }, { data: profile }] = await Promise.all([
      admin
        .from("tenant_members")
        .select("role")
        .eq("tenant_id", data.tenant_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
    ]);

    if (!member && !profile?.is_super_admin) {
      return NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 });
    }
  }

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, organization_id, timezone")
    .eq("id", data.tenant_id)
    .maybeSingle();

  if (!tenant) {
    return NextResponse.json({ error: "Workspace não encontrado." }, { status: 404 });
  }

  let googleEventId: string | null = null;
  let googleHtmlLink: string | null = null;

  if (tenant.organization_id) {
    try {
      const gEvent = await createGoogleCalendarEventForOrg(admin, tenant.organization_id, {
        summary: data.titulo,
        description: data.descricao ?? null,
        startIso: new Date(data.inicio).toISOString(),
        endIso: new Date(data.fim).toISOString(),
        timeZone: tenant.timezone || "America/Sao_Paulo",
      });
      if (gEvent) {
        googleEventId = gEvent.googleEventId;
        googleHtmlLink = gEvent.htmlLink;
      }
    } catch {
      // Fail-open: still save inside the CRM agenda
    }
  }

  const { data: created, error: insErr } = await admin
    .from("appointments")
    .insert({
      tenant_id: data.tenant_id,
      contact_id: data.contact_id ?? null,
      titulo: data.titulo.trim(),
      descricao: data.descricao?.trim() || null,
      inicio: new Date(data.inicio).toISOString(),
      fim: new Date(data.fim).toISOString(),
      status: data.status || "agendado",
      origem: data.origem || (isInternal ? "ia" : "humano"),
      google_event_id: googleEventId,
    })
    .select()
    .single();

  if (insErr) {
    return NextResponse.json({ error: "Erro ao salvar agendamento." }, { status: 500 });
  }

  return NextResponse.json(
    {
      appointment: created,
      googleSynced: Boolean(googleEventId),
      googleHtmlLink,
    },
    { status: 201 }
  );
}
