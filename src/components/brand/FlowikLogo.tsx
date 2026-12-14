import React from "react";
import Link from "next/link";

export function FlowikLogo({
  href = "/",
  size = "md",
  showBadge = false,
}: {
  href?: string;
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
}) {
  const boxSize = size === "sm" ? "w-7 h-7" : size === "lg" ? "w-9 h-9" : "w-8 h-8";
  const imgHeight = size === "sm" ? "h-4" : size === "lg" ? "h-6" : "h-5";
  const textSize = size === "sm" ? "text-sm" : size === "lg" ? "text-lg" : "text-base";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus:outline-none"
      aria-label="FLOWIK CRM Home"
    >
      <div
        className={`relative flex items-center justify-center ${boxSize} rounded-lg bg-[#16161E] border border-white/[0.14] shadow-[0_2px_14px_rgba(0,0,0,0.6)] group-hover:border-white/30 transition-colors overflow-hidden shrink-0`}
      >
        <img
          src="/flowik-logo.png"
          alt="FLOWIK"
          className={`${imgHeight} w-auto object-contain invert mix-blend-screen select-none`}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <span className={`${textSize} font-semibold tracking-tight text-[#F5F5F7]`}>
          FLOWIK
        </span>
        {showBadge && (
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#C4B5FD] bg-[#8B5CF6]/12 border border-[#8B5CF6]/25 px-1.5 py-0.5 rounded">
            CRM
          </span>
        )}
      </div>
    </Link>
  );
}
