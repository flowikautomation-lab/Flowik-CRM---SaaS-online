import React from "react";
import Link from "next/link";

export function FlowikLogo({
  href = "/",
  size = "md",
}: {
  href?: string;
  size?: "sm" | "md" | "lg";
  showBadge?: boolean;
}) {
  const imgHeight = size === "sm" ? "h-5" : size === "lg" ? "h-7" : "h-6";
  const textSize = size === "sm" ? "text-[15px]" : size === "lg" ? "text-[20px]" : "text-[17px]";
  const crmSize = size === "sm" ? "text-[13px]" : size === "lg" ? "text-[17px]" : "text-[15px]";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group focus:outline-none whitespace-nowrap"
      aria-label="Flowik CRM Home"
    >
      <img
        src="/flowik-logo.png"
        alt="Flowik CRM"
        className={`${imgHeight} w-auto object-contain shrink-0 brightness-110 select-none transition-transform duration-200 group-hover:scale-[1.03]`}
      />
      <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap font-brand">
        <span
          className={`${textSize} font-bold tracking-[-0.02em] bg-gradient-to-r from-white via-[#F5F5F7] to-[#D4D4DD] bg-clip-text text-transparent`}
        >
          Flowik
        </span>
        <span className={`${crmSize} font-semibold tracking-[0.04em] text-[#A78BFA]`}>
          CRM
        </span>
      </span>
    </Link>
  );
}
