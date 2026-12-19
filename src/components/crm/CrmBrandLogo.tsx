"use client";

import React from "react";
import Link from "next/link";

export function CrmBrandLogo({
  href = "/crm/dashboard",
  collapsed = false,
  className = "",
}: {
  href?: string;
  collapsed?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)] rounded-md ${className}`}
      aria-label="Flowik CRM"
    >
      <img
        src="/flowik-mark.svg"
        alt="Flowik"
        width={28}
        height={17}
        className="h-[22px] w-auto shrink-0 object-contain select-none"
      />
      {!collapsed && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] leading-[18px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
            Flowik
          </span>
          <span className="text-[12px] leading-[16px] font-normal text-[var(--crm-text-subtle)]">
            CRM
          </span>
        </span>
      )}
    </Link>
  );
}
