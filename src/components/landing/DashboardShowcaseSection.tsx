"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Users, Kanban, Sparkles, TrendingUp } from "lucide-react";
import { useI18n } from "@/i18n/provider";

const SHOWCASE_LEADS = [
  { name: "Elena Vance", company: "Northstar Logistics", score: 92, status: "Qualified", source: "Demo Form" },
  { name: "Mateo Silva", company: "Andes Digital", score: 78, status: "Contacted", source: "Partner" },
  { name: "Camila Duarte", company: "Veloce Pay", score: 86, status: "Proposal", source: "Inbound API" },
  { name: "Diego Morales", company: "Kinetix Cloud", score: 64, status: "New", source: "Organic" },
];

const SHOWCASE_PIPELINE = [
  { stage: "Qualification", deals: [{ title: "Northstar 45-seat", value: "Tier 1" }, { title: "Kinetix Cloud", value: "Tier 2" }] },
  { stage: "Proposal", deals: [{ title: "Veloce Pay Rollout", value: "Tier 1" }] },
  { stage: "Negotiation", deals: [{ title: "Andes Digital Team", value: "Tier 2" }] },
];

export function DashboardShowcaseSection() {
  const { dict } = useI18n();
  const [tab, setTab] = useState<"overview" | "pipeline" | "insights">("overview");

  return (
    <section id="showcase" className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
              {dict.showcase.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
              {dict.showcase.title}
            </h2>
            <p className="mt-4 text-base text-white/65 leading-relaxed">
              {dict.showcase.subtitle}
            </p>
          </div>

          <span className="text-xs font-mono text-white/50 border border-white/10 bg-[#111214] px-3 py-1.5 rounded-full self-start">
            {dict.showcase.previewTag}
          </span>
        </div>

        <div className="mt-10 rounded-2xl border border-white/12 bg-[#111214]/90 overflow-hidden shadow-2xl">
          {/* Tab header */}
          <div className="flex flex-wrap items-center gap-2 px-4 sm:px-6 py-4 border-b border-white/10 bg-[#080A10]/70">
            <button
              type="button"
              onClick={() => setTab("overview")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                tab === "overview"
                  ? "bg-[#246BFF] text-white"
                  : "text-white/65 hover:text-white hover:bg-white/5"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{dict.showcase.tabs.overview}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("pipeline")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                tab === "pipeline"
                  ? "bg-[#246BFF] text-white"
                  : "text-white/65 hover:text-white hover:bg-white/5"
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>{dict.showcase.tabs.pipeline}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("insights")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                tab === "insights"
                  ? "bg-[#246BFF] text-white"
                  : "text-white/65 hover:text-white hover:bg-white/5"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{dict.showcase.tabs.insights}</span>
            </button>
          </div>

          {/* Tab content */}
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="p-6"
          >
            {tab === "overview" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs font-mono uppercase text-white/45">
                      <th className="pb-3 pr-4">Lead</th>
                      <th className="pb-3 pr-4">Company</th>
                      <th className="pb-3 pr-4">Source</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 text-right">AI Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {SHOWCASE_LEADS.map((lead) => (
                      <tr key={lead.name} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 pr-4 font-medium text-white">{lead.name}</td>
                        <td className="py-3.5 pr-4 text-white/65">{lead.company}</td>
                        <td className="py-3.5 pr-4 text-white/55 font-mono text-xs">{lead.source}</td>
                        <td className="py-3.5 pr-4">
                          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-white/80">
                            {lead.status}
                          </span>
                        </td>
                        <td className="py-3.5 text-right font-mono font-semibold text-[#246BFF]">
                          {lead.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "pipeline" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {SHOWCASE_PIPELINE.map((col) => (
                  <div
                    key={col.stage}
                    className="rounded-xl border border-white/8 bg-[#080A10]/70 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs font-mono uppercase text-white/55">
                      <span>{col.stage}</span>
                      <span>{col.deals.length}</span>
                    </div>
                    {col.deals.map((deal) => (
                      <div
                        key={deal.title}
                        className="rounded-xl border border-white/10 bg-[#111214] p-3.5"
                      >
                        <p className="text-sm font-medium text-white">{deal.title}</p>
                        <p className="mt-1 text-xs font-mono text-[#9ec0ff]">{deal.value}</p>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {tab === "insights" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/10 bg-[#080A10]/70 p-5">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#246BFF] uppercase">
                    <TrendingUp className="w-4 h-4" />
                    <span>Priority Routing</span>
                  </div>
                  <p className="mt-2 text-sm text-white/80 leading-relaxed">
                    Leads mentioning multi-seat deployments or immediate quarterly timelines are
                    automatically elevated to Priority Tier 1 with instant rep assignment.
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080A10]/70 p-5">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#246BFF] uppercase">
                    <Sparkles className="w-4 h-4" />
                    <span>Follow-up Discipline</span>
                  </div>
                  <p className="mt-2 text-sm text-white/80 leading-relaxed">
                    Every qualified opportunity receives a structured next-step brief and activity
                    log inside your organization&apos;s isolated CRM workspace.
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
