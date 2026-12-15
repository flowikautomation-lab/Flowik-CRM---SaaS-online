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
  const imgHeight = size === "sm" ? "h-5" : size === "lg" ? "h-7" : "h-6";
  const textSize = size === "sm" ? "text-sm" : size === "lg" ? "text-lg" : "text-base";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus:outline-none"
      aria-label="FLOWIK CRM Home"
    >
      <img
        src="/flowik-logo.png"
        alt="FLOWIK"
        className={`${imgHeight} w-auto object-contain shrink-0 brightness-110 select-none transition-transform duration-200 group-hover:scale-[1.03]`}
      />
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
