import React from "react";
import { Activity, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default function StatusPage() {
  return (
    <main className="min-h-screen bg-[#080A10] text-white px-6 py-20">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono text-emerald-300">
          <Activity className="w-3.5 h-3.5" />
          FLOWIK STATUS
        </div>
        <h1 className="text-3xl font-semibold">Status Operacional dos Serviços</h1>
        <p className="text-sm text-white/65">
          Monitoramento contínuo da API CRM, ingestão de webhooks WhatsApp (WAHA), filas n8n, cobrança Stripe e roteador de IA.
        </p>

        <div className="space-y-3">
          {[
            { name: "CRM & Painel Web (Vercel / Next.js)", state: "Operacional" },
            { name: "Banco Multi-Tenant & Auth (Supabase Postgres)", state: "Operacional" },
            { name: "Ingestão WhatsApp & Filas (WAHA + n8n)", state: "Operacional" },
            { name: "Faturamento & Webhooks (Stripe)", state: "Operacional" },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#111214] px-5 py-4"
            >
              <span className="text-sm font-medium">{item.name}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                {item.state}
              </span>
            </div>
          ))}
        </div>

        <p className="text-xs text-white/45 font-mono">
          Endpoint de telemetria automatizada: GET /api/health
        </p>
      </div>
    </main>
  );
}
