"use client";

import { useState } from "react";

export function CopyPixButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="print:hidden px-3 py-1.5 rounded-lg border border-zinc-300 bg-zinc-900 text-white text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
    >
      {copied ? "Pix copiado!" : "Copiar chave Pix"}
    </button>
  );
}
