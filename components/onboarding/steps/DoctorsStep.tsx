"use client";

import { useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Plus, Trash2, UploadCloud, Users } from "lucide-react";
import {
  downloadSampleCsv,
  downloadSampleXlsx,
  parseRosterBuffer,
  type ParsedDoctorRow,
} from "@/components/doctor-roster/roster-parser";
import { type OnboardingDoctorRow } from "@/app/api/onboarding/roster-import/route";

interface ManualDoctorDraft {
  doctor_name: string;
  specialization: string;
  chamber: string;
  consultation_fee: string;
  contact_phone: string;
  contact_email: string;
  start_time: string;
  end_time: string;
  weekdays: number[];
}

export function DoctorsStep({
  clinicMode,
  primaryChamber,
  branchOptions,
  existingDoctorCount,
  selectedPlan,
  branchCount,
  onImported,
  onBack,
}: {
  clinicMode: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
  primaryChamber: string;
  branchOptions?: string[];
  existingDoctorCount: number;
  selectedPlan: string;
  branchCount: number;
  onImported: (newTotal: number) => void;
  onBack?: () => void;
}) {
  const [tab, setTab] = useState<"csv" | "manual">(
    clinicMode === "solo_practitioner" ? "manual" : "csv"
  );
  const [parsedCsv, setParsedCsv] = useState<ParsedDoctorRow[]>([]);
  const [csvFileName, setCsvFileName] = useState<string>("");
  const [manualRows, setManualRows] = useState<ManualDoctorDraft[]>([
    {
      doctor_name: "",
      specialization: "General Medicine",
      chamber: primaryChamber || "Clinic 1",
      consultation_fee: "500",
      contact_phone: "",
      contact_email: "",
      start_time: "09:30",
      end_time: "17:30",
      weekdays: [1, 2, 3, 4, 5, 6],
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setError("");
    setSuccessMsg("");
    try {
      const buffer = await file.arrayBuffer();
      const rows = await parseRosterBuffer(buffer);
      setParsedCsv(rows);
      setCsvFileName(file.name);
    } catch (err) {
      setParsedCsv([]);
      setError(err instanceof Error ? err.message : "Could not read CSV/Excel file.");
    }
  }

  function addManualRow() {
    setManualRows((prev) => [
      ...prev,
      {
        doctor_name: "",
        specialization: "General Medicine",
        chamber: primaryChamber || "Clinic 1",
        consultation_fee: "500",
        contact_phone: "",
        contact_email: "",
        start_time: "09:30",
        end_time: "17:30",
        weekdays: [1, 2, 3, 4, 5, 6],
      },
    ]);
  }

  function updateManualRow(index: number, patch: Partial<ManualDoctorDraft>) {
    setManualRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  async function handleCommit() {
    setError("");
    setSuccessMsg("");
    setBusy(true);
    try {
      let rowsToImport: OnboardingDoctorRow[] = [];

      if (tab === "csv") {
        if (parsedCsv.length === 0) {
          if (existingDoctorCount > 0) {
            onImported(existingDoctorCount);
            return;
          }
          setError("Upload a CSV/Excel roster first, or switch to 'Add 1-by-1' tab.");
          setBusy(false);
          return;
        }
        rowsToImport = parsedCsv.map((r) => ({
          doctor_name: r.doctor_name,
          specialization: r.specialization,
          department: r.department,
          qualifications: r.qualifications,
          registration_number: r.registration_number,
          experience_years: r.experience_years ?? undefined,
          languages: typeof r.languages === "string"
            ? r.languages.split(",").map((s) => s.trim()).filter(Boolean)
            : Array.isArray(r.languages)
              ? r.languages
              : undefined,
          consultation_fee: r.consultation_fee ?? undefined,
          contact_phone: r.contact_phone,
          contact_email: r.contact_email,
          branch_name: r.branch_name || undefined,
          chamber: r.chamber || primaryChamber || "Chamber 1",
          weekdays: r.weekdays,
          start_time: r.start_time,
          end_time: r.end_time,
          slot_duration_minutes: r.slot_duration_minutes,
          ...(typeof r.display_priority === "number" ? { display_priority: r.display_priority } : {}),
          biography: r.biography,
        }));
      } else {
        const filled = manualRows.filter((r) => r.doctor_name.trim().length >= 2);
        if (filled.length === 0) {
          if (existingDoctorCount > 0) {
            onImported(existingDoctorCount);
            return;
          }
          setError("Enter at least one doctor's name and specialty.");
          setBusy(false);
          return;
        }
        rowsToImport = filled.map((r) => {
          const pickedBranch = branchOptions && branchOptions.length > 0 ? r.chamber.trim() : "";
          return {
            doctor_name: r.doctor_name.trim(),
            specialization: r.specialization.trim() || "General Medicine",
            department: r.specialization.trim() || "General OPD",
            consultation_fee: Number(r.consultation_fee) || 500,
            contact_phone: r.contact_phone.trim() || undefined,
            contact_email: r.contact_email.trim().toLowerCase() || undefined,
            branch_name: pickedBranch || undefined,
            chamber: pickedBranch ? "Chamber 1" : (r.chamber.trim() || primaryChamber || "Clinic 1"),
            weekdays: r.weekdays,
            start_time: r.start_time,
            end_time: r.end_time,
            slot_duration_minutes: 15,
          };
        });
      }

      const chunkSize = 200;
      let latestTotal = existingDoctorCount;
      for (let i = 0; i < rowsToImport.length; i += chunkSize) {
        const batch = rowsToImport.slice(i, i + chunkSize);
        const res = await fetch("/api/onboarding/roster-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rows: batch,
            sourceFormat: tab === "csv" ? "csv" : "json",
            selectedPlan,
            branchCount,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          total_doctors?: number;
          imported_count?: number;
        };
        if (res.status === 401 || data.code === "SESSION_EXPIRED") {
          setError("Your sign-in session expired — redirecting to Sign In to resume your clinic setup…");
          window.setTimeout(() => {
            window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          }, 1200);
          setBusy(false);
          return;
        }
        if (!res.ok) {
          setError(data.error || "Could not import doctor schedules.");
          setBusy(false);
          return;
        }
        if (typeof data.total_doctors === "number") {
          latestTotal = data.total_doctors;
        }
      }

      const total = Math.max(latestTotal, existingDoctorCount);
      setSuccessMsg(`${total} doctor${total === 1 ? "" : "s"} synced cleanly!`);
      onImported(total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save doctor roster.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Doctors &amp; OPD Schedules
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Add your OPD doctors cleanly
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Have 10–30+ doctors? Upload one CSV/Excel sheet in 15 seconds—or add doctors one-by-one.
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 border border-slate-200/80">
        <button
          type="button"
          onClick={() => { setTab("csv"); setError(""); }}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            tab === "csv" ? "bg-white text-slate-950 shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileSpreadsheet className="size-3.5 text-[#0F766E]" />
          Bulk Upload CSV / Excel
        </button>
        <button
          type="button"
          onClick={() => { setTab("manual"); setError(""); }}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            tab === "manual" ? "bg-white text-slate-950 shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Users className="size-3.5 text-[#2E37A4]" />
          Add One-by-One
        </button>
      </div>

      {existingDoctorCount > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span>{existingDoctorCount} active doctor{existingDoctorCount === 1 ? "" : "s"} already in your workspace (you can add more or click Continue).</span>
        </div>
      )}

      {tab === "csv" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-slate-700">
              {branchOptions && branchOptions.length > 1
                ? `Pre-filled for your ${branchOptions.length} branches:`
                : "Need the exact column format?"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadSampleCsv({ branches: branchOptions, clinicMode, planId: selectedPlan })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="size-3" /> Sample CSV
              </button>
              <button
                type="button"
                onClick={() => void downloadSampleXlsx({ branches: branchOptions, clinicMode, planId: selectedPlan })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="size-3" /> Sample Excel
              </button>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center hover:border-[#2E37A4] hover:bg-[#EEF0FA]/20 transition cursor-pointer">
            <UploadCloud className="size-7 text-[#2E37A4]" />
            <span className="mt-2 text-sm font-semibold text-slate-900">
              {csvFileName ? csvFileName : "Click to upload Doctor Roster (.csv or .xlsx)"}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              Imports doctors, specialties, chambers, consultation fees &amp; weekday shift hours together.
            </span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>

          {parsedCsv.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span>Ready to import: {parsedCsv.length} doctor rows parsed</span>
                <span className="text-[11px] font-normal text-emerald-700">Auto-maps branches &amp; chambers</span>
              </div>
              {branchOptions && branchOptions.length > 1 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                  {branchOptions.map((bName) => {
                    const count = parsedCsv.filter(
                      (r) => String(r.branch_name || r.chamber || "").trim().toLowerCase() === bName.trim().toLowerCase()
                    ).length;
                    return (
                      <span
                        key={bName}
                        className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 font-semibold text-emerald-900"
                      >
                        {bName}: {count} {count === 1 ? "doctor" : "doctors"}
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="mt-2 max-h-28 overflow-y-auto space-y-1 text-[11px] text-slate-700">
                {parsedCsv.slice(0, 8).map((r, i) => (
                  <div key={i} className="flex items-center justify-between border-b border-emerald-100/80 py-1">
                    <span className="font-medium text-slate-900">{r.doctor_name} · {r.specialization}</span>
                    <span className="text-slate-500">
                      {r.branch_name ? `${r.branch_name} · ` : ""}{r.chamber} · {r.start_time}–{r.end_time}
                    </span>
                  </div>
                ))}
                {parsedCsv.length > 8 && (
                  <div className="text-slate-500 pt-1">+ {parsedCsv.length - 8} more doctors…</div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[270px] overflow-y-auto pr-1">
          {manualRows.map((row, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Doctor #{idx + 1}
                </span>
                {manualRows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setManualRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={row.doctor_name}
                  onChange={(e) => updateManualRow(idx, { doctor_name: e.target.value })}
                  placeholder="Dr. Full Name *"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={row.specialization}
                  onChange={(e) => updateManualRow(idx, { specialization: e.target.value })}
                  placeholder="Specialty (e.g. Cardiology)"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  type="number"
                  min={0}
                  value={row.consultation_fee}
                  onChange={(e) => updateManualRow(idx, { consultation_fee: e.target.value })}
                  placeholder="OPD Fee (₹)"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  type="tel"
                  value={row.contact_phone}
                  onChange={(e) => updateManualRow(idx, { contact_phone: e.target.value })}
                  placeholder="Doctor Mobile / WhatsApp (Optional)"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
                <input
                  type="email"
                  value={row.contact_email}
                  onChange={(e) => updateManualRow(idx, { contact_email: e.target.value })}
                  placeholder="Doctor Email (booking alerts · optional)"
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 sm:col-span-2"
                />
                {branchOptions && branchOptions.length > 1 ? (
                  <select
                    value={row.chamber}
                    onChange={(e) => updateManualRow(idx, { chamber: e.target.value })}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 sm:col-span-2"
                  >
                    {branchOptions.map((opt, bIdx) => (
                      <option key={`${opt}-${bIdx}`} value={opt}>
                        Branch {bIdx + 1}: {opt}
                      </option>
                    ))}
                  </select>
                ) : null}
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={row.start_time}
                    onChange={(e) => updateManualRow(idx, { start_time: e.target.value })}
                    className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                  />
                  <span className="text-xs text-slate-400">–</span>
                  <input
                    type="time"
                    value={row.end_time}
                    onChange={(e) => updateManualRow(idx, { end_time: e.target.value })}
                    className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                  />
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={addManualRow}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E37A4] hover:underline cursor-pointer"
          >
            <Plus className="size-3.5" /> Add another doctor
          </button>
        </div>
      )}

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}
      {successMsg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{successMsg}</p>}

      <div className="flex items-center justify-between pt-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void handleCommit()}
          disabled={busy}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
        >
          {busy ? "Importing Schedules…" : "Save Doctors & Continue →"}
        </button>
      </div>
    </div>
  );
}
