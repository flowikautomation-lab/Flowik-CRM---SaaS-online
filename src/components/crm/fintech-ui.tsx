"use client";

import React from "react";
import { Check, ChevronRight, Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "contrast" | "secondary" | "ghost" | "danger" | "dangerOutline";

export function FintechButton({
  variant = "primary",
  loading = false,
  className = "",
  disabled,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  loading?: boolean;
}) {
  const styles: Record<ButtonVariant, string> = {
    primary: "bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent",
    contrast: "bg-[#F8F9FB] hover:bg-[#DFE1E6] text-[#0D0D12] border border-transparent",
    secondary: "bg-[#1A1B25] hover:bg-[#272835] text-[#F8F9FB] border border-[#272835] hover:border-[#353849]",
    ghost: "bg-transparent hover:bg-[#1A1B25] text-[#A4ABB8] hover:text-[#F8F9FB] border border-transparent",
    danger: "bg-[#DF1C41] hover:bg-[#B91635] text-white border border-transparent",
    dangerOutline: "bg-transparent hover:bg-[#DF1C41]/10 text-[#ED8296] border border-[#DF1C41]/40",
  };

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 ${styles[variant]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function UnderlineTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  className = "",
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-6 border-b border-[#272835] overflow-x-auto ${className}`}
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative pb-3 text-[13px] whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 ${
              active ? "text-[#F8F9FB] font-semibold" : "text-[#A4ABB8] hover:text-[#F8F9FB] font-medium"
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums ${
                  active ? "bg-[#272835] text-[#F8F9FB]" : "bg-[#1A1B25] text-[#808897]"
                }`}
              >
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#F8F9FB] rounded-full" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 ${
        checked ? "bg-[#40C4AA] border-[#40C4AA]" : "bg-[#272835] border-[#353849]"
      }`}
    >
      <span
        className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-[20px]" : "translate-x-[2px]"
        }`}
      />
    </button>
  );
}

export function SelectAccountCard({
  selected,
  icon: Icon,
  title,
  description,
  onClick,
}: {
  selected: boolean;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left flex items-center justify-between gap-3.5 rounded-xl border p-4 transition-colors cursor-pointer ${
        selected
          ? "border-[#F8F9FB] bg-[#1A1B25]"
          : "border-[#272835] bg-[#14161F] hover:border-[#353849] hover:bg-[#1A1B25]/70"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
            selected
              ? "border-[#353849] bg-[#272835] text-[#F8F9FB]"
              : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8]"
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[#F8F9FB] leading-snug">{title}</p>
          <p className="text-[12px] text-[#A4ABB8] leading-snug mt-0.5">{description}</p>
        </div>
      </div>

      <span
        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
          selected ? "bg-[#F8F9FB] border-[#F8F9FB] text-[#0D0D12]" : "border-[#353849] bg-transparent"
        }`}
      >
        {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
      </span>
    </button>
  );
}

export function PasswordStrengthBar({ password }: { password: string }) {
  let score = 0;
  if (password) {
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score++;
    score = Math.min(4, Math.max(1, score));
  }

  const activeColor =
    score <= 1 ? "bg-[#DF1C41]" : score === 2 ? "bg-[#FFBD4C]" : "bg-[#40C4AA]";

  return (
    <div className="grid grid-cols-4 gap-1.5 pt-1" aria-hidden="true">
      {[1, 2, 3, 4].map((seg) => (
        <div
          key={seg}
          className={`h-1 rounded-full transition-colors ${
            seg <= score ? activeColor : "bg-[#272835]"
          }`}
        />
      ))}
    </div>
  );
}

export function OnboardingPillStepper({
  steps,
  currentIndex,
}: {
  steps: Array<{ key: string; label: string }>;
  currentIndex: number;
}) {
  return (
    <nav
      aria-label="Onboarding progress"
      className="flex flex-wrap items-center justify-center gap-1.5"
    >
      {steps.map((step, idx) => {
        const done = idx < currentIndex;
        const active = idx === currentIndex;
        return (
          <React.Fragment key={step.key}>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] whitespace-nowrap transition-colors ${
                active
                  ? "border-[#F8F9FB] bg-[#1A1B25] text-[#F8F9FB] font-semibold"
                  : done
                  ? "border-[#272835] bg-[#14161F] text-[#F8F9FB] font-medium"
                  : "border-[#272835] bg-transparent text-[#808897]"
              }`}
            >
              {done && (
                <span className="w-3.5 h-3.5 rounded-full bg-[#40C4AA] text-[#0D0D12] inline-flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
              <span>
                {idx + 1}. {step.label}
              </span>
            </span>
            {idx < steps.length - 1 && (
              <ChevronRight className="w-3 h-3 text-[#353849] shrink-0 hidden sm:inline" />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
