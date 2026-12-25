import React from "react";
import Link from "next/link";

export function FlowikLogo({
  href = "/",
  size = "md",
  tone = "dark",
}: {
  href?: string;
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
  tone?: "dark" | "light";
}) {
  const imgHeight = size === "sm" ? "h-5" : size === "lg" ? "h-7" : "h-6";
  const textSize = size === "sm" ? "text-[15px]" : size === "lg" ? "text-[20px]" : "text-[17px]";
  const crmSize = size === "sm" ? "text-[13px]" : size === "lg" ? "text-[17px]" : "text-[15px]";
  const isLight = tone === "light";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus:outline-none whitespace-nowrap"
      aria-label="Flowik CRM Home"
    >
      <img
        src="/flowik-logo.png"
        alt="Flowik CRM"
        className={`flowik-logo-mark ${imgHeight} w-auto object-contain shrink-0 select-none transition-transform duration-200 group-hover:scale-[1.03] ${
          isLight ? "brightness-0" : "brightness-110"
        }`}
      />
      <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap font-brand">
        <span
          className={`flowik-logo-word ${textSize} font-bold tracking-[-0.02em] ${
            isLight
              ? "text-[#0F172A]"
              : "bg-gradient-to-r from-white via-[#F5F5F7] to-[#D4D4DD] bg-clip-text text-transparent"
          }`}
        >
          Flowik
        </span>
        <span
          className={`flowik-logo-crm ${crmSize} tracking-[0.04em] ${
            isLight ? "font-bold text-[#6D28D9]" : "font-semibold text-[#A78BFA]"
          }`}
        >
          CRM
        </span>
      </span>
    </Link>
  );
}
