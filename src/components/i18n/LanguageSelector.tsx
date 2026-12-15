"use client";

import React, { useState, useRef, useEffect } from "react";
import { Globe, Check, ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { LOCALE_META, SUPPORTED_LOCALES } from "@/i18n/config";
import type { Locale } from "@/types/saas";

export function LanguageSelector({
  align = "right",
  compact = false,
}: {
  align?: "left" | "right";
  compact?: boolean;
}) {
  const { locale, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const currentMeta = LOCALE_META[locale];

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] backdrop-blur-md px-3 py-1.5 text-xs font-medium text-[#F5F5F5]/90 hover:text-white hover:bg-white/[0.09] hover:border-white/[0.22] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
      >
        <Globe className="w-3.5 h-3.5 text-[#A78BFA]" />
        <span>
          {compact
            ? `${currentMeta.code.toUpperCase()} · ${currentMeta.defaultCurrency}`
            : `${currentMeta.nativeLabel} · ${currentMeta.defaultCurrency}`}
        </span>
        <ChevronDown className={`w-3 h-3 text-white/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 w-52 rounded-xl border border-white/[0.14] bg-[#0B0B12]/80 backdrop-blur-2xl p-1 shadow-2xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {SUPPORTED_LOCALES.map((code: Locale) => {
            const meta = LOCALE_META[code];
            const active = code === locale;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLocale(code);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs transition-colors cursor-pointer ${
                  active
                    ? "bg-[#8B5CF6]/15 text-white font-medium"
                    : "text-white/75 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span>
                  {meta.nativeLabel}{" "}
                  <span className="text-[10px] font-mono text-zinc-400">
                    · {meta.defaultCurrency}
                  </span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[#A78BFA]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
