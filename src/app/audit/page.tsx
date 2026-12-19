"use client";

import React, { useEffect, useState } from "react";
import { FileSearch, Download } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

interface AuditEvent {
  id: string;
  created_at: string;
  severity: string;
  actor_type: string;
  event_type: string;
  resource: string | null;
  request_id: string;
}

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/audit?limit=50", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { events: [] }))
      .then((data) => setEvents(data.events ?? []))
      .catch(() => setEvents([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      {(ctx) => (
        <PlanGateCard
          ctx={ctx}
          resource="route:/audit"
          title="Trilha de Auditoria Imutável"
          description="Exclusivo do plano Business: histórico append-only (12 meses) de logins, MFA, alterações de plano, exportações e violações de política."
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-white">Trilha de Auditoria (/audit)</h1>
                <p className="text-sm text-white/55 mt-1">
                  Eventos imutáveis com request_id e retenção de 12 meses filtrados por workspace.
                </p>
              </div>
              <a
                href="/api/audit?format=csv"
                className="inline-flex items-center gap-2 rounded-xl border border-[#272835] bg-white/5 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </a>
            </div>

            <div className="rounded-2xl border border-[#272835] bg-[#14161F] overflow-hidden">
              {loading ? (
                <p className="p-6 text-sm text-white/50">Carregando eventos...</p>
              ) : events.length === 0 ? (
                <div className="p-8 text-center">
                  <FileSearch className="w-7 h-7 text-blue-400 mx-auto mb-2" />
                  <p className="text-sm text-white/60">Nenhum evento registrado neste workspace ainda.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#272835] text-white/45 font-mono uppercase">
                      <tr>
                        <th className="px-4 py-3">Data</th>
                        <th className="px-4 py-3">Evento</th>
                        <th className="px-4 py-3">Recurso</th>
                        <th className="px-4 py-3">Ator</th>
                        <th className="px-4 py-3">Severidade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {events.map((ev) => (
                        <tr key={ev.id} className="text-white/80">
                          <td className="px-4 py-3 font-mono">{new Date(ev.created_at).toLocaleString()}</td>
                          <td className="px-4 py-3 font-medium">{ev.event_type}</td>
                          <td className="px-4 py-3 font-mono text-white/60">{ev.resource ?? "-"}</td>
                          <td className="px-4 py-3 font-mono">{ev.actor_type}</td>
                          <td className="px-4 py-3 font-mono uppercase">{ev.severity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </PlanGateCard>
      )}
    </AppShell>
  );
}
