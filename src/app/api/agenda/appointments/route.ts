import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import {
  createGoogleCalendarEventDetailed,
  deleteGoogleCalendarEventForOrg,
  updateGoogleCalendarEventForOrg,
} from "@/lib/integrations/google-oauth";

const AppointmentStatusSchema = z.enum([
  "agendado",
  "confirmado",
  "cancelado",
  "concluido",
  "faltou",
]);

const CreateAppointmentSchema = z.object({
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  titulo: z.string().min(1).max(200),
  descricao: z.string().max(2000).nullable().optional(),
  inicio: z.string().min(10),
  fim: z.string().min(10),
  status: AppointmentStatusSchema.optional(),
  origem: z.enum(["humano", "ia"]).optional(),
});

const UpdateAppointmentSchema = z.object({
  id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  contact_id: z.string().uuid().nullable().optional(),
  titulo: z.string().min(1).max(200),
  descricao: z.string().max(2000).nullable().optional(),
  inicio: z.string().min(10),
  fim: z.string().min(10),
  status: AppointmentStatusSchema.optional(),
});

function eqConst(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function authorizeAppointmentAccess(
  req: NextRequest,
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  tenantId: string
): Promise<{ ok: true; isInternal: boolean } | { ok: false; response: NextResponse }> {
  const bridgeHeader = req.headers.get("x-flowik-bridge-secret") || "";
  const secrets = [
    readServerEnv("N8N_BRIDGE_SECRET"),
    readServerEnv("FLOWIK_INTERNAL_DISPATCH_SECRET"),
    readServerEnv("N8N_WEBHOOK_HMAC_SECRET"),
  ].filter((s): s is string => Boolean(s));
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const serviceRoleKey = readServerEnv("SUPABASE_SERVICE_ROLE_KEY") || "";
  const isInternal = Boolean(
    (bridgeHeader && secrets.some((secret) => eqConst(bridgeHeader, secret))) ||
      (bearer && serviceRoleKey && eqConst(bearer, serviceRoleKey))
  );
  if (isInternal) return { ok: true, isInternal: true };

  if (!verifyCsrfOrigin(req)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "CSRF validation failed" }, { status: 403 }),
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Supabase não configurado." }, { status: 503 }),
    };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Não autenticado." }, { status: 401 }),
    };
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!member && !profile?.is_super_admin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 }),
    };
  }

  const rl = await checkRateLimit("api", `agenda-write:${tenantId}:${user.id}`, {
    limit: 40,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return { ok: false, response: buildRateLimitResponse(rl) };
  }

  return { ok: true, isInternal: false };
}

async function buildGoogleDescription(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  tenantId: string,
  contactId: string | null | undefined,
  baseDescription: string | null | undefined
): Promise<string | null> {
  const parts: string[] = [];
  if (baseDescription?.trim()) parts.push(baseDescription.trim());
  if (contactId) {
    const { data: contact } = await admin
      .from("contacts")
      .select("nome, telefone")
      .eq("id", contactId)
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (contact) {
      const label = [contact.nome, contact.telefone].filter(Boolean).join(" — ");
      if (label) parts.push(`Contato: ${label}`);
    }
  }
  return parts.length > 0 ? parts.join("\n\n") : null;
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

  const auth = await authorizeAppointmentAccess(req, admin, data.tenant_id);
  if (!auth.ok) return auth.response;

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, organization_id, timezone")
    .eq("id", data.tenant_id)
    .maybeSingle();

  if (!tenant) {
    return NextResponse.json({ error: "Workspace não encontrado." }, { status: 404 });
  }

  const startIso = new Date(data.inicio).toISOString();
  const endIso = new Date(data.fim).toISOString();
  const googleDescription = await buildGoogleDescription(
    admin,
    data.tenant_id,
    data.contact_id,
    data.descricao
  );

  let googleEventId: string | null = null;
  let googleHtmlLink: string | null = null;
  let googleError: string | null = null;

  if (tenant.organization_id) {
    const gResult = await createGoogleCalendarEventDetailed(admin, tenant.organization_id, {
      summary: data.titulo.trim(),
      description: googleDescription,
      startIso,
      endIso,
      timeZone: tenant.timezone || "America/Sao_Paulo",
    });
    if (gResult.ok) {
      googleEventId = gResult.googleEventId;
      googleHtmlLink = gResult.htmlLink;
    } else if (!gResult.notConnected) {
      googleError = gResult.error;
    }
  }

  const { data: created, error: insErr } = await admin
    .from("appointments")
    .insert({
      tenant_id: data.tenant_id,
      contact_id: data.contact_id ?? null,
      titulo: data.titulo.trim(),
      descricao: data.descricao?.trim() || null,
      inicio: startIso,
      fim: endIso,
      status: data.status || "agendado",
      origem: data.origem || (auth.isInternal ? "ia" : "humano"),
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
      googleError,
    },
    { status: 201 }
  );
}

/**
 * PATCH /api/agenda/appointments
 * Updates an appointment in `public.appointments` and keeps Google Calendar in sync
 * (creating, updating, or deleting the mirrored event when connected).
 */
export async function PATCH(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = UpdateAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados de atualização inválidos." }, { status: 400 });
  }

  const data = parsed.data;
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Serviço de banco indisponível." }, { status: 503 });
  }

  const auth = await authorizeAppointmentAccess(req, admin, data.tenant_id);
  if (!auth.ok) return auth.response;

  const [{ data: existing }, { data: tenant }] = await Promise.all([
    admin
      .from("appointments")
      .select("id, google_event_id")
      .eq("id", data.id)
      .eq("tenant_id", data.tenant_id)
      .maybeSingle(),
    admin
      .from("tenants")
      .select("id, organization_id, timezone")
      .eq("id", data.tenant_id)
      .maybeSingle(),
  ]);

  if (!existing) {
    return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
  }
  if (!tenant) {
    return NextResponse.json({ error: "Workspace não encontrado." }, { status: 404 });
  }

  const startIso = new Date(data.inicio).toISOString();
  const endIso = new Date(data.fim).toISOString();
  const nextStatus = data.status || "agendado";
  const googleDescription = await buildGoogleDescription(
    admin,
    data.tenant_id,
    data.contact_id,
    data.descricao
  );

  let googleEventId: string | null = existing.google_event_id ?? null;
  let googleSynced = false;
  let googleError: string | null = null;

  if (tenant.organization_id) {
    if (nextStatus === "cancelado" && googleEventId) {
      const delRes = await deleteGoogleCalendarEventForOrg(
        admin,
        tenant.organization_id,
        googleEventId
      );
      if (delRes.ok) {
        googleEventId = null;
        googleSynced = true;
      } else if (!delRes.notConnected) {
        googleError = delRes.error || "Não foi possível remover o evento no Google Calendar.";
      }
    } else if (nextStatus !== "cancelado") {
      if (googleEventId) {
        const upRes = await updateGoogleCalendarEventForOrg(
          admin,
          tenant.organization_id,
          googleEventId,
          {
            summary: data.titulo.trim(),
            description: googleDescription,
            startIso,
            endIso,
            timeZone: tenant.timezone || "America/Sao_Paulo",
          }
        );
        if (upRes.ok) {
          googleEventId = upRes.googleEventId;
          googleSynced = true;
        } else if (!upRes.notConnected) {
          googleError = upRes.error;
        }
      } else {
        const crRes = await createGoogleCalendarEventDetailed(admin, tenant.organization_id, {
          summary: data.titulo.trim(),
          description: googleDescription,
          startIso,
          endIso,
          timeZone: tenant.timezone || "America/Sao_Paulo",
        });
        if (crRes.ok) {
          googleEventId = crRes.googleEventId;
          googleSynced = true;
        } else if (!crRes.notConnected) {
          googleError = crRes.error;
        }
      }
    }
  }

  const { data: updated, error: upErr } = await admin
    .from("appointments")
    .update({
      contact_id: data.contact_id ?? null,
      titulo: data.titulo.trim(),
      descricao: data.descricao?.trim() || null,
      inicio: startIso,
      fim: endIso,
      status: nextStatus,
      google_event_id: googleEventId,
    })
    .eq("id", data.id)
    .eq("tenant_id", data.tenant_id)
    .select()
    .single();

  if (upErr) {
    return NextResponse.json({ error: "Erro ao atualizar agendamento." }, { status: 500 });
  }

  return NextResponse.json({
    appointment: updated,
    googleSynced,
    googleError,
  });
}
