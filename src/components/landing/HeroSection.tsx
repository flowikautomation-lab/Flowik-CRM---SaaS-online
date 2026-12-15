"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  MessageSquare,
  PhoneCall,
  Zap,
  ShieldCheck,
  Search,
  Sparkles,
  Inbox,
  Send,
  Users,
  GitBranch,
  Bot,
  ChevronDown,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

const INBOX_THREADS = [
  {
    id: "elena",
    name: "Elena Vance",
    company: "Northstar Logistics",
    channel: "WhatsApp",
    subject: "Inbound Demo • 45 Reps",
    snippet: "We have 45 sales reps across US and LATAM and need automated AI scoring this quarter.",
    aiReply:
      "Thank you for reaching out, Elena! I scored your request at 92/100 (SQL Tier 1) and routed it to our Senior AE with multi-tenant setup details.",
    tags: ["SQL", "whatsapp", "tier-1"],
    score: 92,
    stage: "SQL • Tier 1",
    action: "Assign to Senior AE",
    time: "2m ago",
  },
  {
    id: "mateo",
    name: "Mateo Silva",
    company: "Andes Digital",
    channel: "Instagram",
    subject: "Omnichannel & AI Voice",
    snippet: "Saw your AI voice agent workflow. Does FLOWIK support Portuguese, Spanish, and English?",
    aiReply:
      "Yes, Mateo! FLOWIK natively supports English, Spanish, and Portuguese across WhatsApp, Instagram, Email, and AI Voice.",
    tags: ["MQL", "instagram"],
    score: 78,
    stage: "MQL → SQL",
    action: "Send bilingual deck",
    time: "14m ago",
  },
  {
    id: "camila",
    name: "Camila Duarte",
    company: "Veloce Pay",
    channel: "AI Voice",
    subject: "Webhook & Pipeline Sync",
    snippet: "Looking to connect n8n webhooks and Twilio SMS directly into our sales pipeline.",
    aiReply:
      "Connected! Our PostgreSQL RLS workspace isolates every tenant and syncs webhooks in real time.",
    tags: ["SQL", "voice-ai"],
    score: 86,
    stage: "SQL • Priority",
    action: "Schedule technical review",
    time: "38m ago",
  },
];

export function HeroSection() {
  const { locale, dict } = useI18n();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const activeThread = INBOX_THREADS[selectedIdx];

  const pillLabel =
    locale === "pt-BR"
      ? "Apresentando Suporte a Modelos de IA"
      : locale === "es"
      ? "Presentando Soporte para Modelos de IA"
      : "Introducing Support for AI Models";

  const firstSpaceIdx = dict.hero.headlineLine1.indexOf(" ");
  const headlineAccentWord =
    firstSpaceIdx > 0 ? dict.hero.headlineLine1.slice(0, firstSpaceIdx) : dict.hero.headlineLine1;
  const headlineRestLine1 =
    firstSpaceIdx > 0 ? dict.hero.headlineLine1.slice(firstSpaceIdx) : "";

  return (
    <section
      id="product"
      className="relative pt-28 pb-16 sm:pt-36 sm:pb-20 overflow-hidden bg-[#060609] chemicly-spotlight"
    >
      {/* Dual-Layer Starfield & Pixelated Dot-Matrix Halo */}
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[360px] chemicly-dot-halo pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* 4 Floating Glassmorphic Icons flanking Headline (matching Chemicly Hero) */}
        <div className="hidden lg:block pointer-events-none">
          <div
            className="absolute top-8 left-10 hero-float"
            style={{ "--float-duration": "5.8s", "--float-delay": "0s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center -rotate-12 text-zinc-400">
              <MessageSquare className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-44 left-24 hero-float"
            style={{ "--float-duration": "6.6s", "--float-delay": "-1.7s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center rotate-12 text-zinc-400">
              <PhoneCall className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-8 right-10 hero-float"
            style={{ "--float-duration": "6.2s", "--float-delay": "-3.1s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center rotate-12 text-zinc-400">
              <Zap className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-44 right-24 hero-float"
            style={{ "--float-duration": "7.0s", "--float-delay": "-4.4s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center -rotate-12 text-zinc-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Centered Hero Copy */}
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <Link
              href="/features"
              className="inline-flex items-center gap-2 max-w-full rounded-full border border-white/[0.14] bg-white/[0.04] hover:border-white/30 px-3 sm:px-3.5 py-1 text-[11px] sm:text-xs font-medium text-zinc-300 transition-colors mb-6 sm:mb-7"
            >
              <span className="truncate">{pillLabel}</span>
              <ArrowRight className="w-3 h-3 text-zinc-400 shrink-0" />
            </Link>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06 }}
            className="text-[32px] sm:text-5xl lg:text-[58px] font-semibold tracking-[-0.03em] leading-[1.1] lg:leading-[1.08] text-white"
          >
            <span className="block">
              <span className="chemicly-headline-accent">{headlineAccentWord}</span>
              <span className="text-white">{headlineRestLine1}</span>
            </span>
            <span className="block mt-1 text-white">{dict.hero.headlineLine2}</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14 }}
            className="mt-5 mx-auto max-w-xl text-sm sm:text-base text-zinc-400 leading-relaxed"
          >
            {dict.hero.subheadline}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3"
          >
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{dict.hero.primaryCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/features"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.09] px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              {dict.hero.secondaryCta}
            </Link>
          </motion.div>
        </div>

        {/* Violet Radiant Orb + Chemicly 3-Column Interactive Inbox Mockup */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.28 }}
          className="mt-20 relative mx-auto max-w-5xl"
        >
          {/* Radiant Bright Lavender-Violet Dome Glow rising behind top edge */}
          <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-[480px] max-w-[90vw] h-[210px] pointer-events-none">
            <div className="w-full h-full rounded-full chemicly-hero-orb blur-2xl hero-glow-breathe" />
          </div>
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-[240px] h-[90px] pointer-events-none">
            <div className="w-full h-full rounded-full bg-white/75 blur-xl hero-glow-breathe-core" />
          </div>

          <div className="relative rounded-xl border border-white/[0.14] bg-[#0B0B0F] shadow-[0_32px_96px_rgba(0,0,0,0.95)] overflow-hidden">
            {/* 3-Column Inbox Interface (matching Chemicly reference) */}
            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[420px] lg:min-h-[450px]">
              {/* Col 1: Left Navigation Sidebar */}
              <div className="hidden lg:flex lg:col-span-3 flex-col border-r border-white/[0.08] bg-[#09090D] p-3">
                <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#111117] px-3 py-2 text-xs text-white mb-3">
                  <span className="font-medium truncate">FLOWIK Workspace</span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                </div>

                <div className="space-y-0.5 text-xs">
                  {[
                    { icon: Inbox, label: "Inbox", count: "128", active: true },
                    { icon: MessageSquare, label: "WhatsApp", count: "64", active: false },
                    { icon: Users, label: "Instagram", count: "31", active: false },
                    { icon: PhoneCall, label: "AI Voice", count: "19", active: false },
                    { icon: GitBranch, label: "Qualified", count: "42", active: false },
                    { icon: Bot, label: "OS Intelligence", count: "AI", active: false },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-2 ${
                          item.active
                            ? "bg-white/[0.08] text-white font-medium"
                            : "text-zinc-400"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5 text-zinc-400" />
                          <span>{item.label}</span>
                        </span>
                        <span className="text-[11px] font-mono text-zinc-500">{item.count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Col 2: Lead Queue */}
              <div className="md:col-span-5 lg:col-span-4 min-w-0 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#0B0B0F] flex flex-col">
                <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Inbox</span>
                  <div className="flex items-center gap-1 rounded-md bg-white/[0.05] p-0.5 text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-white text-[#09090B] font-semibold">
                      All mail
                    </span>
                    <span className="px-2 py-0.5 text-zinc-400">Unread</span>
                  </div>
                </div>

                <div className="p-3 border-b border-white/[0.06]">
                  <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#121217] px-3 py-1.5 text-xs text-zinc-500">
                    <Search className="w-3.5 h-3.5" />
                    <span>{dict.hero.previewLabel}...</span>
                  </div>
                </div>

                <div className="p-2.5 space-y-2 flex-1">
                  {INBOX_THREADS.map((lead, idx) => {
                    const isActive = idx === selectedIdx;
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => setSelectedIdx(idx)}
                        className={`w-full text-left rounded-lg p-3 border transition-all cursor-pointer ${
                          isActive
                            ? "bg-[#14141B] border-white/[0.16]"
                            : "bg-transparent border-white/[0.05] hover:bg-white/[0.03]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{lead.name}</span>
                          <span className="text-[10px] font-mono text-zinc-500">{lead.time}</span>
                        </div>
                        <p className="text-[11px] font-medium text-zinc-300 mt-0.5">
                          {lead.subject}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2 leading-relaxed">
                          {lead.snippet}
                        </p>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          {lead.tags.map((tag, tIdx) => (
                            <span
                              key={tag}
                              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                tIdx === 0
                                  ? "bg-white text-[#09090B]"
                                  : "bg-white/[0.07] text-zinc-300"
                              }`}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Col 3: Conversation & AI Qualification Detail */}
              <div className="md:col-span-7 lg:col-span-5 min-w-0 bg-[#0B0B0F] flex flex-col justify-between">
                <div>
                  <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{activeThread.name}</p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {activeThread.company} • {activeThread.channel}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-[#C4B5FD] bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 px-2 py-0.5 rounded-md shrink-0">
                      Score {activeThread.score}/100
                    </span>
                  </div>

                  <div className="p-5 space-y-4 text-xs">
                    <div className="rounded-lg border border-white/[0.08] bg-[#111117] p-3.5 text-zinc-300 leading-relaxed">
                      <p className="text-[10px] font-mono uppercase text-zinc-500 mb-1.5">
                        Lead • {activeThread.channel}
                      </p>
                      {activeThread.snippet}
                    </div>

                    <div className="rounded-lg border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.07] p-3.5 text-zinc-200 leading-relaxed">
                      <p className="text-[10px] font-mono uppercase text-[#C4B5FD] mb-1.5 inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        OS Intelligence • AI Reply
                      </p>
                      <p>{activeThread.aiReply}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-white/[0.08] bg-[#0F0F14] p-2.5">
                        <p className="text-[10px] text-zinc-500">Stage</p>
                        <p className="text-xs font-medium text-white mt-0.5">
                          {activeThread.stage}
                        </p>
                      </div>
                      <div className="rounded-lg border border-white/[0.08] bg-[#0F0F14] p-2.5">
                        <p className="text-[10px] text-zinc-500">Next Action</p>
                        <p className="text-xs font-medium text-white mt-0.5 truncate">
                          {activeThread.action}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-white/[0.08] bg-[#09090D]">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#121217] px-3 py-2 text-xs text-zinc-500">
                    <span className="truncate">Reply as team or resume AI agent...</span>
                    <span className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-[10px] font-semibold text-[#09090B] shrink-0">
                      <Send className="w-3 h-3" />
                      Send
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle Bottom Edge Fade matching reference */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#060609]/85 to-transparent" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
