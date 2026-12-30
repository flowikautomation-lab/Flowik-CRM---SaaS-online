"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden px-4 py-2 rounded-lg bg-white text-zinc-950 text-sm font-semibold hover:bg-zinc-100 cursor-pointer transition-colors"
    >
      Baixar / Imprimir PDF
    </button>
  );
}
