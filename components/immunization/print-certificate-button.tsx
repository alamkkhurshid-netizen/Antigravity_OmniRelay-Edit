"use client";

import { Printer } from "lucide-react";

export function PrintCertificateButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-xl bg-[#071426] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 print:hidden cursor-pointer"
    >
      <Printer className="size-3.5" /> Print / Save Certificate PDF
    </button>
  );
}
