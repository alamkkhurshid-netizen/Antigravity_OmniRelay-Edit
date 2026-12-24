"use client";

import { Printer } from "lucide-react";

export function PrintAuditButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
    >
      <Printer className="size-3.5" /> Print / Save PDF
    </button>
  );
}
