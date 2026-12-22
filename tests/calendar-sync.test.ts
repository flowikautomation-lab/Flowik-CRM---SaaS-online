import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/integrations/google-oauth", () => ({
  createGoogleCalendarEventDetailed: vi.fn(),
}));

import { createGoogleCalendarEventDetailed } from "@/lib/integrations/google-oauth";
import { syncUnsyncedAppointmentsForTenant } from "@/lib/integrations/calendar-sync";

function makeMockAdmin(opts: {
  pendingRows: Array<{
    id: string;
    contact_id: string | null;
    titulo: string;
    descricao: string | null;
    inicio: string;
    fim: string;
  }>;
  contacts?: Array<{ id: string; nome: string | null; telefone: string | null }>;
}) {
  const updates: Array<{ id: string; patch: Record<string, unknown> }> = [];
  const admin = {
    from: vi.fn((table: string) => {
      if (table === "tenants") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { timezone: "America/Sao_Paulo" } }),
            }),
          }),
        };
      }
      if (table === "contacts") {
        return {
          select: () => ({
            eq: () => ({
              in: async () => ({ data: opts.contacts || [] }),
            }),
          }),
        };
      }
      if (table === "appointments") {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                in: () => ({
                  gte: () => ({
                    order: () => ({
                      limit: async () => ({ data: opts.pendingRows, error: null }),
                    }),
                  }),
                }),
              }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (_col: string, id: string) => ({
              eq: async () => {
                updates.push({ id, patch });
                return { error: null };
              },
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }),
  };
  return { admin: admin as never, updates };
}

describe("syncUnsyncedAppointmentsForTenant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("syncs pending appointments and updates google_event_id", async () => {
    vi.mocked(createGoogleCalendarEventDetailed).mockResolvedValueOnce({
      ok: true,
      googleEventId: "gcal-evt-1",
      htmlLink: "https://calendar.google.com/event?eid=1",
    });

    const { admin, updates } = makeMockAdmin({
      pendingRows: [
        {
          id: "apt-1",
          contact_id: "c-1",
          titulo: "Reunião comercial",
          descricao: "Negociação de pneus",
          inicio: "2026-12-23T13:00:00.000Z",
          fim: "2026-12-23T14:00:00.000Z",
        },
      ],
      contacts: [{ id: "c-1", nome: "Mateus Henrique", telefone: "554198925475" }],
    });

    const res = await syncUnsyncedAppointmentsForTenant(admin, "org-1", "tenant-1");
    expect(res).toEqual({
      connected: true,
      synced: 1,
      failed: 0,
      totalPending: 1,
      lastError: null,
    });
    expect(updates).toEqual([{ id: "apt-1", patch: { google_event_id: "gcal-evt-1" } }]);
    expect(createGoogleCalendarEventDetailed).toHaveBeenCalledWith(
      admin,
      "org-1",
      expect.objectContaining({
        summary: "Reunião comercial",
        description: expect.stringContaining("Mateus Henrique — 554198925475"),
      })
    );
  });

  it("stops immediately when Google Calendar is not connected", async () => {
    vi.mocked(createGoogleCalendarEventDetailed).mockResolvedValueOnce({
      ok: false,
      notConnected: true,
      error: "Google Calendar não está conectado.",
    });

    const { admin, updates } = makeMockAdmin({
      pendingRows: [
        {
          id: "apt-1",
          contact_id: null,
          titulo: "Call 1",
          descricao: null,
          inicio: "2026-12-23T13:00:00.000Z",
          fim: "2026-12-23T14:00:00.000Z",
        },
        {
          id: "apt-2",
          contact_id: null,
          titulo: "Call 2",
          descricao: null,
          inicio: "2026-12-24T13:00:00.000Z",
          fim: "2026-12-24T14:00:00.000Z",
        },
      ],
    });

    const res = await syncUnsyncedAppointmentsForTenant(admin, "org-1", "tenant-1");
    expect(res.connected).toBe(false);
    expect(res.synced).toBe(0);
    expect(updates).toHaveLength(0);
    expect(createGoogleCalendarEventDetailed).toHaveBeenCalledTimes(1);
  });

  it("counts failures and reports the real Google error message", async () => {
    vi.mocked(createGoogleCalendarEventDetailed).mockResolvedValueOnce({
      ok: false,
      error: "Sem permissão para criar eventos no Google Calendar. (Calendar API disabled)",
    });

    const { admin, updates } = makeMockAdmin({
      pendingRows: [
        {
          id: "apt-1",
          contact_id: null,
          titulo: "Call 1",
          descricao: null,
          inicio: "2026-12-23T13:00:00.000Z",
          fim: "2026-12-23T14:00:00.000Z",
        },
      ],
    });

    const res = await syncUnsyncedAppointmentsForTenant(admin, "org-1", "tenant-1");
    expect(res.connected).toBe(true);
    expect(res.synced).toBe(0);
    expect(res.failed).toBe(1);
    expect(res.lastError).toContain("Calendar API disabled");
    expect(updates).toHaveLength(0);
  });
});
