"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageCircle,
  Send,
  MessagesSquare,
  Smartphone,
  Mail,
  PhoneCall,
  Bot,
  UserCheck,
  History,
  Sparkles,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

const CHANNEL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  whatsapp: MessageCircle,
  instagram: Send,
  messenger: MessagesSquare,
  sms: Smartphone,
  email: Mail,
  voice: PhoneCall,
};

export function OmnichannelSection() {
  const { dict } = useI18n();
  const [activeId, setActiveId] = useState<string>(dict.omnichannel.channels[0].id);

  const activeChannel =
    dict.omnichannel.channels.find((c) => c.id === activeId) ?? dict.omnichannel.channels[0];
  const ActiveIcon = CHANNEL_ICONS[activeChannel.id] ?? MessageCircle;

  return (
    <section id="omnichannel" className="py-24 border-t border-white/8 bg-[#080A10] relative overflow-hidden">
      <div className="absolute top-0 right-1/4 w-[520px] h-[260px] rounded-full bg-[#246BFF]/8 blur-[120px] pointer-events-none" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"
        >
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
              {dict.omnichannel.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
              {dict.omnichannel.title}
            </h2>
            <p className="mt-4 text-base text-white/65 leading-relaxed">
              {dict.omnichannel.subtitle}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#246BFF]/30 bg-[#246BFF]/10 px-3.5 py-1.5 text-xs font-mono text-[#9ec0ff]">
            <UserCheck className="w-3.5 h-3.5 text-[#246BFF]" />
            <span>{dict.omnichannel.handoffBadge}</span>
          </div>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Channel Selector Pills */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {dict.omnichannel.channels.map((channel) => {
              const Icon = CHANNEL_ICONS[channel.id] ?? MessageCircle;
              const isSelected = channel.id === activeChannel.id;

              return (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => setActiveId(channel.id)}
                  className={`relative flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-[#246BFF]/60 bg-[#17191F]"
                      : "border-white/8 bg-[#111214]/70 hover:border-white/20"
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="omnichannel-active-indicator"
                      transition={{ type: "spring", stiffness: 360, damping: 32 }}
                      className="absolute inset-y-2 left-1 w-1 rounded-full bg-[#246BFF]"
                    />
                  )}
                  <div className="flex items-center gap-3 pl-2">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                        isSelected
                          ? "bg-[#246BFF]/15 border-[#246BFF]/40 text-[#246BFF]"
                          : "bg-white/5 border-white/10 text-white/60"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{channel.name}</p>
                      <p className="text-[11px] font-mono text-white/45">{channel.tag}</p>
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSelected ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-white/15"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Unified AI Conversation Window */}
          <div className="lg:col-span-7 rounded-2xl border border-white/12 bg-[#111214]/95 p-6 sm:p-8 flex flex-col justify-between shadow-[0_25px_70px_rgba(0,0,0,0.6)]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#246BFF]/15 border border-[#246BFF]/35 flex items-center justify-center text-[#246BFF]">
                  <ActiveIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{activeChannel.name}</p>
                  <p className="text-xs font-mono text-white/50">{dict.omnichannel.sharedContextLabel}</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-mono text-emerald-300">
                <Sparkles className="w-3 h-3" />
                AI Active
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeChannel.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="my-6 space-y-4"
              >
                {/* Incoming Lead Message */}
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-white/10 bg-[#17191F] px-4 py-3.5">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-white/40 mb-1">
                      Inbound • {activeChannel.name}
                    </p>
                    <p className="text-sm text-white/90 leading-relaxed">{activeChannel.incoming}</p>
                  </div>
                </div>

                {/* AI Response */}
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-[#246BFF]/35 bg-[#246BFF]/14 px-4 py-3.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#9ec0ff] mb-1">
                      <Bot className="w-3 h-3 text-[#246BFF]" />
                      <span>FLOWIK AI Agent</span>
                    </div>
                    <p className="text-sm text-white leading-relaxed">{activeChannel.aiReply}</p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Shared Context Footer */}
            <div className="rounded-xl border border-white/8 bg-[#080A10]/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-white/75">
                <History className="w-4 h-4 text-[#246BFF] shrink-0" />
                <span>{activeChannel.contextNote}</span>
              </div>
              <span className="text-[11px] font-mono text-white/40">Unified Timeline</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
