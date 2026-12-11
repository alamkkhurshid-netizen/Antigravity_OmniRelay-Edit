"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#087fb9] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#066999] cursor-pointer"
    >
      Print / Save 2-Page PDF
    </button>
  );
}
