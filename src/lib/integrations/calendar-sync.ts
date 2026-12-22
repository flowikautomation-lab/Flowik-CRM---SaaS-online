import type { SupabaseClient } from "@supabase/supabase-js";
import { createGoogleCalendarEventDetailed } from "@/lib/integrations/google-oauth";

export interface CalendarBackfillResult {
  connected: boolean;
  synced: number;
  failed: number;
  totalPending: number;
  lastError: string | null;
}

interface PendingAppointmentRow {
  id: string;
  contact_id: string | null;
  titulo: string;
  descricao: string | null;
  inicio: string;
  fim: string;
}

export async function syncUnsyncedAppointmentsForTenant(
  admin: SupabaseClient,
  organizationId: string,
  tenantId: string
): Promise<CalendarBackfillResult> {
  const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [{ data: tenant }, { data: pendingRows, error: queryErr }] = await Promise.all([
    admin.from("tenants").select("timezone").eq("id", tenantId).maybeSingle(),
    admin
      .from("appointments")
      .select("id, contact_id, titulo, descricao, inicio, fim")
      .eq("tenant_id", tenantId)
      .is("google_event_id", null)
      .in("status", ["agendado", "confirmado"])
      .gte("fim", cutoffIso)
      .order("inicio", { ascending: true })
      .limit(20),
  ]);

  if (queryErr) {
    return {
      connected: true,
      synced: 0,
      failed: 0,
      totalPending: 0,
      lastError: "Não foi possível consultar agendamentos pendentes.",
    };
  }

  const rows = (pendingRows || []) as PendingAppointmentRow[];
  if (rows.length === 0) {
    return {
      connected: true,
      synced: 0,
      failed: 0,
      totalPending: 0,
      lastError: null,
    };
  }

  const contactIds = Array.from(
    new Set(rows.map((r) => r.contact_id).filter((id): id is string => Boolean(id)))
  );
  const contactMap = new Map<string, { nome: string | null; telefone: string | null }>();

  if (contactIds.length > 0) {
    const { data: contacts } = await admin
      .from("contacts")
      .select("id, nome, telefone")
      .eq("tenant_id", tenantId)
      .in("id", contactIds);

    for (const c of (contacts || []) as Array<{
      id: string;
      nome: string | null;
      telefone: string | null;
    }>) {
      contactMap.set(c.id, { nome: c.nome, telefone: c.telefone });
    }
  }

  const timeZone =
    typeof tenant?.timezone === "string" && tenant.timezone.trim()
      ? tenant.timezone.trim()
      : "America/Sao_Paulo";

  let synced = 0;
  let failed = 0;
  let lastError: string | null = null;

  for (const apt of rows) {
    const descParts: string[] = [];
    if (apt.descricao?.trim()) descParts.push(apt.descricao.trim());
    if (apt.contact_id) {
      const contact = contactMap.get(apt.contact_id);
      if (contact) {
        const label = [contact.nome, contact.telefone].filter(Boolean).join(" — ");
        if (label) descParts.push(`Contato: ${label}`);
      }
    }

    const result = await createGoogleCalendarEventDetailed(admin, organizationId, {
      summary: apt.titulo.trim() || "Compromisso Flowik CRM",
      description: descParts.length > 0 ? descParts.join("\n\n") : null,
      startIso: new Date(apt.inicio).toISOString(),
      endIso: new Date(apt.fim).toISOString(),
      timeZone,
    });

    if (result.ok) {
      const { error: upErr } = await admin
        .from("appointments")
        .update({ google_event_id: result.googleEventId })
        .eq("id", apt.id)
        .eq("tenant_id", tenantId);
      if (!upErr) {
        synced += 1;
      } else {
        failed += 1;
        lastError = "Evento criado no Google, mas falhou ao vincular no CRM.";
      }
    } else if (result.notConnected) {
      return {
        connected: false,
        synced,
        failed,
        totalPending: rows.length,
        lastError: result.error,
      };
    } else {
      failed += 1;
      lastError = result.error;
    }
  }

  return {
    connected: true,
    synced,
    failed,
    totalPending: rows.length,
    lastError,
  };
}
