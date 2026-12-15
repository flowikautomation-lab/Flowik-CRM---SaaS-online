"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Zap,
  ShieldCheck,
  Sparkles,
  MessageSquare,
  PhoneCall,
  Mail,
  GitBranch,
  Play,
  CheckCircle2,
  ChevronDown,
  ArrowUpDown,
  MoreHorizontal,
  Inbox,
  Search,
  Users,
  Bot,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface PipelineRow {
  id: string;
  status: "Success" | "Processing" | "Failed";
  email: string;
  amount: number;
}

const SAMPLE_PIPELINE_ROWS: PipelineRow[] = [
  { id: "r1", status: "Success", email: "elena@northstar.io", amount: 316 },
  { id: "r2", status: "Success", email: "mateo@andesdigital.co", amount: 242 },
  { id: "r3", status: "Processing", email: "camila@velocepay.com", amount: 837 },
  { id: "r4", status: "Failed", email: "lucas@studiosol.br", amount: 721 },
];

export function FeaturesPageView() {
  const { locale, dict } = useI18n();
  const [filterEmail, setFilterEmail] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(["r3"]);
  const [showAmountCol, setShowAmountCol] = useState(true);

  const copy =
    locale === "pt-BR"
      ? {
          heroTitle: "Recursos de IA para multiplicar sua conversão",
          heroSub:
            "Automatize, personalize e otimize cada interação comercial com soluções inteligentes FLOWIK.",
          heroCta: "Ver demonstração",
          pillars: [
            { icon: Zap, title: "Velocidade", desc: "Qualificação e resposta de leads em menos de 5 segundos." },
            { icon: MessageSquare, title: "Poderoso", desc: "WhatsApp, Instagram, Messenger, SMS e E-mail unificados." },
            { icon: ShieldCheck, title: "Segurança", desc: "Isolamento rigoroso multi-tenant no PostgreSQL RLS." },
            { icon: Sparkles, title: "Com IA", desc: "Assistente OS Intelligence integrada ao seu funil." },
          ],
          block1Title: "Mais recursos inteligentes para máximo impacto",
          block1Sub: "Eleve o engajamento comercial com automação orientada por IA e visibilidade.",
          block1Items: [
            { icon: Mail, label: "Caixa unificada WhatsApp, E-mail e Redes" },
            { icon: PhoneCall, label: "Agentes de voz IA 24/7 com transcrição" },
            { icon: MessageSquare, label: "Transferência fluida de IA para humanos" },
            { icon: GitBranch, label: "Gestão visual de funil e permissões por papel" },
          ],
          tableTitle: "Pagamentos & Receita",
          tableSub: "Gerencie assinaturas e oportunidades.",
          block2Title: "Fluxos inteligentes para maior resultado",
          block2Sub: "Acelere a receita conectando n8n, webhooks, Twilio, Resend e Vapi.",
          block2Items: [
            { icon: Sparkles, label: "OS Intelligence com ações diretas no CRM" },
            { icon: Zap, label: "Cadências e gatilhos automáticos de follow-up" },
            { icon: ShieldCheck, label: "Telemetria de consumo com alertas 70/85/100%" },
            { icon: CheckCircle2, label: "Provisionamento imediato após Stripe Checkout" },
          ],
        }
      : locale === "es"
      ? {
          heroTitle: "Funciones de IA para potenciar cada interacción",
          heroSub:
            "Automatiza, personaliza y optimiza cada interacción comercial con nuestras soluciones de IA.",
          heroCta: "Ver demo",
          pillars: [
            { icon: Zap, title: "Rápido", desc: "Calificación y respuesta de leads en menos de 5 segundos." },
            { icon: MessageSquare, title: "Potente", desc: "WhatsApp, Instagram, Messenger, SMS y E-mail unificados." },
            { icon: ShieldCheck, title: "Seguridad", desc: "Aislamiento multi-tenant nativo en PostgreSQL RLS." },
            { icon: Sparkles, title: "Con IA", desc: "Asistente OS Intelligence integrado en tu embudo." },
          ],
          block1Title: "Más funciones inteligentes para máximo impacto",
          block1Sub: "Potencia tu conversión con automatización impulsada por IA y analítica.",
          block1Items: [
            { icon: Mail, label: "Bandeja unificada WhatsApp, E-mail y Redes" },
            { icon: PhoneCall, label: "Agentes de voz IA 24/7 con transcripción" },
            { icon: MessageSquare, label: "Transferencia fluida de IA a humanos" },
            { icon: GitBranch, label: "Pipeline visual y control por roles" },
          ],
          tableTitle: "Pagos y Receita",
          tableSub: "Administra tus cobros y leads.",
          block2Title: "Funciones más inteligentes para mayor impacto",
          block2Sub: "Conecta n8n, webhooks, Twilio, Resend y Vapi en minutos.",
          block2Items: [
            { icon: Sparkles, label: "OS Intelligence con acciones reales en CRM" },
            { icon: Zap, label: "Seguimientos automáticos sin fricción" },
            { icon: ShieldCheck, label: "Control de consumo con alertas 70/85/100%" },
            { icon: CheckCircle2, label: "Activación inmediata tras Stripe Checkout" },
          ],
        }
      : {
          heroTitle: "AI Features to Enhance Customer Engagement",
          heroSub:
            "Automate, personalize, and optimize every interaction with our intelligent AI solutions.",
          heroCta: "Watch demo",
          pillars: [
            { icon: Zap, title: "Fastest", desc: "AI intent scoring and lead responses under 5 seconds." },
            { icon: MessageSquare, title: "Powerful", desc: "WhatsApp, Instagram, Messenger, SMS & Email unified." },
            { icon: ShieldCheck, title: "Security", desc: "Strict multi-tenant PostgreSQL RLS tenant isolation." },
            { icon: Sparkles, title: "AI Powered", desc: "OS Intelligence commercial assistant built into CRM." },
          ],
          block1Title: "More Intelligent Features for Maximum Impact",
          block1Sub:
            "Enhance your customer engagement with AI-driven automation and insights.",
          block1Items: [
            { icon: Mail, label: "Unified WhatsApp, Email & Social Inbox" },
            { icon: PhoneCall, label: "24/7 AI Voice Agents with transcription" },
            { icon: MessageSquare, label: "Seamless AI-to-human handoff support" },
            { icon: GitBranch, label: "Dedicated multi-tenant pipeline governance" },
          ],
          tableTitle: "Payments",
          tableSub: "Manage your payments.",
          block2Title: "Smarter Features for Greater Impact",
          block2Sub: "Boost customer engagement with AI automation across every channel.",
          block2Items: [
            { icon: Sparkles, label: "OS Intelligence commercial co-pilot" },
            { icon: Zap, label: "Automated follow-up cadences & triggers" },
            { icon: ShieldCheck, label: "Live usage alerts at 70/85/100%" },
            { icon: CheckCircle2, label: "Instant provisioning via Stripe Billing" },
          ],
        };

  const visibleRows = useMemo(() => {
    const q = filterEmail.trim().toLowerCase();
    const list = SAMPLE_PIPELINE_ROWS.filter((r) => !q || r.email.toLowerCase().includes(q));
    return [...list].sort((a, b) =>
      sortAsc ? a.email.localeCompare(b.email) : b.email.localeCompare(a.email)
    );
  }, [filterEmail, sortAsc]);

  const toggleRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden">
      {/* Hero with 3D Tilted Perspective Inbox Preview (matching 4. Features.png) */}
      <section className="relative pt-32 sm:pt-36 pb-20 overflow-hidden">
        <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
        <div className="absolute inset-x-0 top-10 h-[340px] chemicly-dot-halo pointer-events-none" />

        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white max-w-2xl mx-auto leading-[1.1]">
            {copy.heroTitle}
          </h1>
          <p className="mt-4 text-sm sm:text-base text-zinc-400 max-w-xl mx-auto">
            {copy.heroSub}
          </p>
          <div className="mt-7">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.heroCta}</span>
              <Play className="w-3 h-3" />
            </Link>
          </div>

          {/* 3D Tilted Perspective 3-Column Inbox Mockup */}
          <div className="mt-16 relative mx-auto max-w-4xl">
            <div className="rounded-xl border border-white/[0.12] bg-[#0B0B0F] shadow-[0_32px_96px_rgba(0,0,0,0.9)] overflow-hidden lg:[transform:perspective(1400px)_rotateX(10deg)_rotateZ(-3.5deg)] transition-transform">
              <div className="grid grid-cols-12 min-h-[340px] text-left text-xs">
                {/* Col 1 */}
                <div className="hidden sm:block sm:col-span-3 border-r border-white/[0.08] bg-[#09090D] p-3 space-y-1.5">
                  <div className="rounded-md border border-white/[0.08] bg-[#121218] px-2.5 py-1.5 font-medium text-white mb-3">
                    FLOWIK Ops
                  </div>
                  {[
                    { icon: Inbox, label: "Inbox", count: "128", active: true },
                    { icon: MessageSquare, label: "WhatsApp", count: "64", active: false },
                    { icon: Users, label: "Instagram", count: "31", active: false },
                    { icon: PhoneCall, label: "AI Voice", count: "19", active: false },
                    { icon: Bot, label: "OS AI", count: "AI", active: false },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className={`flex items-center justify-between rounded-md px-2 py-1.5 ${
                          item.active ? "bg-white/[0.08] text-white" : "text-zinc-500"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="w-3 h-3" />
                          <span>{item.label}</span>
                        </span>
                        <span className="font-mono text-[10px]">{item.count}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Col 2 */}
                <div className="col-span-12 sm:col-span-4 border-r border-white/[0.08] p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
                    <span className="font-semibold text-white">Inbox</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-[#09090B] font-semibold">
                      All mail
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-white/[0.08] bg-[#121218] px-2.5 py-1.5 text-[11px] text-zinc-500">
                    <Search className="w-3 h-3" />
                    <span>{dict.hero.previewLabel}</span>
                  </div>
                  {SAMPLE_PIPELINE_ROWS.slice(0, 3).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-white/[0.07] bg-[#121218] p-2.5 space-y-1"
                    >
                      <p className="font-medium text-white truncate">{r.email}</p>
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-white text-[#09090B] text-[9px] font-semibold">
                          {r.status}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">${r.amount}.00</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Col 3 */}
                <div className="hidden sm:flex sm:col-span-5 flex-col justify-between p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
                      <div>
                        <p className="font-semibold text-white">Elena Vance</p>
                        <p className="text-[10px] text-zinc-500">Inbound Enterprise Demo</p>
                      </div>
                      <span className="text-[10px] font-mono text-[#C4B5FD]">Score 92</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Hi team, we have 45 sales reps across US &amp; LATAM and need automated AI
                      qualification integrated with WhatsApp and Stripe provisioning this quarter.
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/[0.08] bg-[#121218] px-3 py-2 text-[11px] text-zinc-500">
                    Reply Elena Vance...
                  </div>
                </div>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-0 -bottom-4 h-28 bg-gradient-to-t from-[#060609] via-[#060609]/85 to-transparent" />
          </div>
        </div>
      </section>

      {/* 4-Column Pillars */}
      <section className="py-16 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {copy.pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div key={p.title} className="space-y-2 text-left">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <Icon className="w-4 h-4 text-zinc-300" />
                  <span>{p.title}</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{p.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Alternating Block 1: List + Interactive Dark SaaS Data Table */}
      <section className="py-24 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-white">
                {copy.block1Title}
              </h2>
              <p className="mt-2.5 text-sm text-zinc-400">{copy.block1Sub}</p>
            </div>
            <div className="border-t border-white/[0.08]">
              {copy.block1Items.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 py-3.5 border-b border-white/[0.08] text-xs sm:text-sm text-zinc-300"
                  >
                    <Icon className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-white/[0.10] bg-[#0B0B0F] p-5 space-y-4 shadow-2xl">
              <div>
                <h3 className="text-sm font-semibold text-white">{copy.tableTitle}</h3>
                <p className="text-xs text-zinc-500">{copy.tableSub}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <input
                  type="text"
                  value={filterEmail}
                  onChange={(e) => setFilterEmail(e.target.value)}
                  placeholder="Filter emails..."
                  className="flex-1 min-w-[180px] sm:max-w-[240px] rounded-lg border border-white/[0.10] bg-[#141419] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAmountCol((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#141419] px-3 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer shrink-0"
                >
                  <span>Columns</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="rounded-lg border border-white/[0.08] overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead className="bg-[#0F0F14] border-b border-white/[0.08] text-zinc-400">
                    <tr>
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all rows"
                          checked={selectedIds.length === visibleRows.length && visibleRows.length > 0}
                          onChange={() =>
                            setSelectedIds(
                              selectedIds.length === visibleRows.length
                                ? []
                                : visibleRows.map((r) => r.id)
                            )
                          }
                          className="accent-white rounded"
                        />
                      </th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => setSortAsc((v) => !v)}
                          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                        >
                          <span>Email</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      {showAmountCol && <th className="py-2.5 px-3 font-medium text-right">Amount</th>}
                      <th className="py-2.5 px-3 w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {visibleRows.map((row) => {
                      const isSelected = selectedIds.includes(row.id);
                      return (
                        <tr
                          key={row.id}
                          onClick={() => toggleRow(row.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRow(row.id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Select ${row.email}`}
                              className="accent-white rounded"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-zinc-300">{row.status}</td>
                          <td className="py-2.5 px-3 text-zinc-400 font-mono">{row.email}</td>
                          {showAmountCol && (
                            <td className="py-2.5 px-3 text-right font-mono text-white">
                              ${row.amount.toFixed(2)}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-zinc-500">
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span>
                  {selectedIds.length} of {visibleRows.length} row(s) selected.
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded border border-white/[0.08] px-2.5 py-1 text-zinc-400">
                    Previous
                  </span>
                  <span className="rounded border border-white/[0.08] px-2.5 py-1 text-zinc-300">
                    Next
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Alternating Block 2: Dark Studio MacBook Pro Mockup + List */}
      <section className="py-24 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="rounded-2xl overflow-hidden border border-white/[0.08] bg-[#060609]">
              <img
                src="/images/laptop-mockup.png"
                alt="FLOWIK CRM Dark Studio Interface"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-white">
                {copy.block2Title}
              </h2>
              <p className="mt-2.5 text-sm text-zinc-400">{copy.block2Sub}</p>
            </div>
            <div className="border-t border-white/[0.08]">
              {copy.block2Items.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 py-3.5 border-b border-white/[0.08] text-xs sm:text-sm text-zinc-300"
                  >
                    <Icon className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
