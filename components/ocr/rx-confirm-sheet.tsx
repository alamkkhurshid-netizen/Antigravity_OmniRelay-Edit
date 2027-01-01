"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import type { MedicineCandidateOption, ParsedMedicineItem } from "@/lib/ocr/types";

function timesForFrequencyAndMeal(freq: string, meal: string): string[] {
  const f = freq.toLowerCase();
  const isBefore = meal === "before_meal";
  if (f.includes("1-1-1-1") || f.includes("qid")) return ["07:30", "12:30", "17:30", "22:00"];
  if (f.includes("1-1-1") || f.includes("tds") || f.includes("thrice")) {
    return isBefore ? ["07:30", "13:00", "19:30"] : ["08:30", "14:00", "20:30"];
  }
  if (f.includes("1-0-1") || f.includes("bd") || f.includes("twice")) {
    return isBefore ? ["07:30", "19:30"] : ["08:30", "20:30"];
  }
  if (f.includes("0-1-0") || f.includes("noon")) return isBefore ? ["12:30"] : ["13:30"];
  if (f.includes("hs") || f.includes("night") || f.includes("0-0-1")) {
    return isBefore ? ["21:00"] : ["22:00"];
  }
  return isBefore ? ["07:30"] : ["08:30"];
}

export function RxConfirmSheet({
  mode,
  items: initialItems,
  diagnosisContext,
  advice,
  previewUrl,
  providerUsed,
  escalatedToPro,
  saving = false,
  error = "",
  onCancel,
  onConfirm,
}: {
  mode: "patient" | "crm";
  items: ParsedMedicineItem[];
  diagnosisContext?: string | null;
  advice?: string | null;
  previewUrl?: string | null;
  providerUsed?: string | null;
  escalatedToPro?: boolean;
  saving?: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: (confirmedItems: ParsedMedicineItem[]) => void;
}) {
  const [rows, setRows] = useState<ParsedMedicineItem[]>(() =>
    initialItems.map((item) => ({
      ...item,
      confirmed: false,
    }))
  );

  const confirmedRows = rows.filter((r) => r.confirmed && r.medicine_name.trim().length > 0);
  const allConfirmed = rows.length > 0 && confirmedRows.length === rows.length;

  function updateRow(id: string, patch: Partial<ParsedMedicineItem>) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.frequency !== undefined || patch.meal_timing !== undefined) {
          next.schedule_times = timesForFrequencyAndMeal(next.frequency, next.meal_timing);
        }
        return next;
      })
    );
  }

  function pickCandidate(rowId: string, cand: MedicineCandidateOption) {
    updateRow(rowId, {
      medicine_name: cand.display_name,
      catalog_match: cand.display_name,
      catalog_entry_id: cand.catalog_entry_id,
      salt_composition: cand.generic_name ?? null,
      confidence: Math.max(0.85, cand.match_score),
    });
  }

  function confirmAll() {
    setRows((prev) => prev.map((r) => ({ ...r, confirmed: true })));
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rx-confirm-sheet-title"
      onClick={onCancel}
    >
      <div
        className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 bg-[#071426] px-5 py-4 text-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-teal-200">
                <ShieldCheck className="size-3" aria-hidden="true" /> Mandatory Rx Verification
              </span>
              {escalatedToPro && (
                <span className="rounded-full bg-indigo-500/25 px-2 py-0.5 text-xs font-semibold text-indigo-100">
                  Deep Handwriting Pass{providerUsed ? ` · ${providerUsed}` : ""}
                </span>
              )}
            </div>
            <h3 id="rx-confirm-sheet-title" className="mt-1 text-base font-extrabold">
              {mode === "patient"
                ? "Confirm Every Medicine Before Starting Alarms"
                : "Verify Digitized Prescription Before Saving to Chart"}
            </h3>
            {diagnosisContext && (
              <p className="text-[11px] text-slate-300 mt-0.5">
                Detected Context: <span className="font-semibold text-white">{diagnosisContext}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="grid size-8 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50">
          {previewUrl && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Scanned prescription crop"
                className="h-16 w-24 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="text-[11px] text-slate-600 leading-relaxed">
                Check each medicine spelling, strength, and meal timing against your prescription crop below. Tick{" "}
                <span className="font-bold text-slate-900">Confirmed</span> for each item to enable saving.
              </div>
            </div>
          )}

          {advice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/80 px-3.5 py-2 text-[11px] text-teal-900">
              <span className="font-bold">Doctor Advice Noted:</span> {advice}
            </div>
          )}

          {rows.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              No clear medicines were extracted from this image. Try cropping tighter around the medicine block with Magic Clean enabled.
            </div>
          ) : (
            rows.map((row, idx) => {
              const highConf = row.confidence >= 0.8 && Boolean(row.catalog_match);
              return (
                <div
                  key={row.id}
                  className={`rounded-2xl border p-3.5 transition space-y-2.5 ${
                    row.confirmed
                      ? "border-teal-400 bg-white shadow-sm ring-1 ring-teal-500/20"
                      : "border-amber-300 bg-amber-50/35"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="grid size-5 place-items-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          highConf
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {highConf ? (
                          <>
                            <CheckCircle2 className="size-3" /> Verified Match ({Math.round(row.confidence * 100)}%)
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="size-3" /> Please Verify ({Math.round(row.confidence * 100)}%)
                          </>
                        )}
                      </span>
                    </div>

                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-900 cursor-pointer select-none hover:bg-teal-50">
                      <input
                        type="checkbox"
                        checked={row.confirmed}
                        onChange={(e) => updateRow(row.id, { confirmed: e.target.checked })}
                        className="size-4 accent-[#199A8E] rounded cursor-pointer"
                      />
                      Confirmed
                    </label>
                  </div>

                  {(row.allergy_warning || row.duplicate_salt_warning) && (
                    <div className="space-y-1">
                      {row.allergy_warning && (
                        <div className="flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
                          <ShieldAlert className="size-3.5 shrink-0" /> {row.allergy_warning}
                        </div>
                      )}
                      {row.duplicate_salt_warning && (
                        <div className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                          <AlertTriangle className="size-3.5 shrink-0" /> {row.duplicate_salt_warning}
                        </div>
                      )}
                    </div>
                  )}

                  {row.candidates.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-500">Suggestions:</span>
                      {row.candidates.map((cand, cIdx) => {
                        const selected =
                          row.medicine_name.toLowerCase() === cand.display_name.toLowerCase();
                        return (
                          <button
                            key={`${row.id}-cand-${cIdx}`}
                            type="button"
                            onClick={() => pickCandidate(row.id, cand)}
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold border transition cursor-pointer ${
                              selected
                                ? "bg-[#199A8E] text-white border-[#199A8E]"
                                : "bg-white text-slate-700 border-slate-300 hover:border-teal-500"
                            }`}
                          >
                            {cand.display_name}
                            {cand.generic_name ? ` (${cand.generic_name.split("+")[0].trim()})` : ""}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">
                        Medicine Name
                      </label>
                      <input
                        type="text"
                        value={row.medicine_name}
                        onChange={(e) => updateRow(row.id, { medicine_name: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#199A8E] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Dose</label>
                        <input
                          type="text"
                          value={row.dosage}
                          onChange={(e) => updateRow(row.id, { dosage: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#199A8E] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Freq</label>
                        <input
                          type="text"
                          value={row.frequency}
                          onChange={(e) => updateRow(row.id, { frequency: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#199A8E] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Food</label>
                        <select
                          value={row.meal_timing}
                          onChange={(e) =>
                            updateRow(row.id, {
                              meal_timing: e.target.value as "before_meal" | "after_meal" | "any",
                            })
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-1.5 py-1.5 text-[11px] text-slate-900 focus:border-[#199A8E] focus:outline-none"
                        >
                          <option value="after_meal">After</option>
                          <option value="before_meal">Before</option>
                          <option value="any">Any</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3 text-[#199A8E]" />
                      Schedule: <strong className="text-slate-800">{row.schedule_times.join(" · ")}</strong>
                    </span>
                    {row.salt_composition && (
                      <span className="truncate max-w-[55%]">Salt: {row.salt_composition}</span>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            {rows.length > 0 && !allConfirmed && (
              <button
                type="button"
                onClick={confirmAll}
                className="text-xs font-bold text-[#199A8E] hover:underline cursor-pointer"
              >
                Mark All Verified
              </button>
            )}
            <span className="text-[11px] text-slate-500">
              {confirmedRows.length}/{rows.length} confirmed
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || confirmedRows.length === 0}
              onClick={() => onConfirm(confirmedRows)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#199A8E] px-4 py-2 text-xs font-bold text-white hover:bg-[#137c72] disabled:opacity-45 cursor-pointer"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              {mode === "patient"
                ? `Activate ${confirmedRows.length} Confirmed Reminder${confirmedRows.length === 1 ? "" : "s"}`
                : `Save ${confirmedRows.length} Confirmed to Chart`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
