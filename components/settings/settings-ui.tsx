"use client";

import { useState, type ReactNode } from "react";
import { Trash2 } from "lucide-react";

export const settingsInputCls =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15 disabled:bg-slate-50 disabled:text-slate-400";

export const settingsLabelCls = "block text-xs font-semibold text-slate-700";

export const settingsHelpCls = "mt-1 block text-[11px] leading-relaxed text-slate-500 font-normal";

export const settingsPrimaryBtnCls =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E37A4] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#242c8a] disabled:opacity-50 cursor-pointer";

export const settingsSecondaryBtnCls =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 cursor-pointer";

export function SettingsCard({
  id,
  eyebrow,
  title,
  subtitle,
  icon,
  status,
  action,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  status?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5"
    >
      <header className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          {icon && (
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2E37A4]/15 bg-[#EEF0FA] text-[#2E37A4]">
              {icon}
            </div>
          )}
          <div>
            <span className="inline-block text-[10px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              {eyebrow}
            </span>
            <h2 className="mt-0.5 text-base sm:text-lg font-bold tracking-tight text-slate-900">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs sm:text-[13px] text-slate-500 leading-relaxed max-w-2xl">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {(status || action) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {status}
            {action}
          </div>
        )}
      </header>
      {children}
    </section>
  );
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "success" | "indigo" | "amber" | "neutral";
  children: ReactNode;
}) {
  const map = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    indigo: "border-[#2E37A4]/20 bg-[#EEF0FA] text-[#2E37A4]",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
    neutral: "border-slate-200 bg-slate-100 text-slate-600",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${map[tone]}`}
    >
      {children}
    </span>
  );
}

export function InlineConfirmDelete({
  label = "Delete",
  busy = false,
  onConfirm,
}: {
  label?: string;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
        <span className="text-[11px] font-semibold text-rose-700">Confirm?</span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            await onConfirm();
            setConfirming(false);
          }}
          className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
        >
          {busy ? "Removing…" : "Yes"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirming(false)}
          className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => setConfirming(true)}
      className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 bg-rose-50/70 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
    >
      <Trash2 className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
