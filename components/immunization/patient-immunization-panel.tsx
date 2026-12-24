"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Baby,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PackagePlus,
  Plus,
  QrCode,
  Syringe,
} from "lucide-react";
import { ADULT_VACCINE_PRESETS } from "@/lib/immunization/schedules";

type ImmunizationRecord = {
  id: string;
  schedule_source: string;
  vaccine_name: string;
  dose_label: string;
  due_date: string | null;
  administered_at: string | null;
  status: string;
  brand_name: string | null;
  batch_lot_number: string | null;
  injection_site: string | null;
  route: string;
  administered_by_name: string | null;
  certificate_code: string | null;
};

type VaccineLot = {
  id: string;
  vaccine_name: string;
  brand_name: string;
  batch_lot_number: string;
  doses_remaining: number;
  expiry_date: string;
};

export function PatientImmunizationPanel({
  patientId,
  patientDob,
}: {
  patientId: string;
  patientDob?: string | null;
}) {
  const [records, setRecords] = useState<ImmunizationRecord[]>([]);
  const [lots, setLots] = useState<VaccineLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState("");
  const [error, setError] = useState("");

  // Mode toggles
  const [showQuickLog, setShowQuickLog] = useState(false);
  const [showChildSchedule, setShowChildSchedule] = useState(false);
  const [showAddLot, setShowAddLot] = useState(false);

  // Quick log form
  const [quickVaccine, setQuickVaccine] = useState(ADULT_VACCINE_PRESETS[0].name);
  const [quickDose, setQuickDose] = useState("Dose 1");
  const [quickSite, setQuickSite] = useState("Left Deltoid");
  const [quickLotId, setQuickLotId] = useState("");
  const [quickNextDays, setQuickNextDays] = useState<string>("");

  // Pediatric IAP/UIP & Maternal OB-GYN builder
  const [dobInput, setDobInput] = useState(patientDob?.slice(0, 10) || "");
  const [lmpInput, setLmpInput] = useState("");
  const [priorTdInput, setPriorTdInput] = useState("0");
  const [doctorAttrInput, setDoctorAttrInput] = useState("");
  const [program, setProgram] = useState<"iap" | "uip" | "maternal">("iap");

  // Add lot form
  const [lotVaccine, setLotVaccine] = useState("");
  const [lotBrand, setLotBrand] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [lotExpiry, setLotExpiry] = useState("");
  const [lotDoses, setLotDoses] = useState("10");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/immunization?patientId=${encodeURIComponent(patientId)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setRecords(Array.isArray(json.records) ? json.records : []);
        setLots(Array.isArray(json.lots) ? json.lots : []);
      }
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function handleApplySchedule(e: React.FormEvent) {
    e.preventDefault();
    if ((program === "maternal" ? !lmpInput : !dobInput) || busy) return;
    setBusy(true);
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: program === "maternal" ? "apply_maternal_schedule" : "apply_pediatric_schedule",
          patientId,
          dateOfBirth: program === "maternal" ? null : dobInput,
          pregnancyLmp: program === "maternal" ? lmpInput : null,
          priorTdDoses: program === "maternal" ? Number(priorTdInput || 0) : undefined,
          recommendedByDoctorName: doctorAttrInput.trim() || null,
          program,
          scheduleNextReminder: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not generate vaccine schedule."));
      } else {
        const eddText = json.edd_date ? ` · EDD ${json.edd_date}` : "";
        setBanner(`Added ${json.created_count} ${program.toUpperCase()} milestone(s)${eddText} & scheduled next dose reminder.`);
        setShowChildSchedule(false);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleShiftDates(shiftDays: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "shift_pending_dates",
          patientId,
          shiftDays,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not shift due dates."));
      } else {
        setBanner(`Shifted ${json.shifted_count} pending due milestone(s) & reminders by +${shiftDays} days.`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickLog(e: React.FormEvent) {
    e.preventDefault();
    if (!quickVaccine.trim() || busy) return;
    setBusy(true);
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "quick_log",
          patientId,
          vaccineName: quickVaccine.trim(),
          doseLabel: quickDose.trim() || "Dose 1",
          injectionSite: quickSite.trim() || null,
          lotId: quickLotId || null,
          nextBoosterDays: quickNextDays ? Number(quickNextDays) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not log vaccine dose."));
      } else {
        setBanner(`Logged dose & generated verified QR certificate (${json.record?.certificate_code || "Ready"}).`);
        setShowQuickLog(false);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkGiven(rec: ImmunizationRecord) {
    if (busy) return;
    setBusy(true);
    setError("");
    setBanner("");
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const matchingLot = lots.find(
        (l) =>
          l.doses_remaining > 0 &&
          l.expiry_date >= todayIso &&
          rec.vaccine_name.toLowerCase().includes(l.vaccine_name.toLowerCase().split(" ")[0])
      );
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_administered",
          patientId,
          recordId: rec.id,
          lotId: matchingLot?.id ?? null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Unable to complete milestone."));
      } else {
        const nextTxt = json.nextMilestone?.vaccine_name
          ? ` · Next reminder auto-set: ${json.nextMilestone.vaccine_name} (${json.nextMilestone.due_date})`
          : "";
        const waTxt = json.whatsappStatus ? ` · WhatsApp ${json.whatsappStatus}` : "";
        setBanner(`Marked ${rec.vaccine_name} given · QR ${json.record?.certificate_code || ""}${waTxt}${nextTxt}`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddLot(e: React.FormEvent) {
    e.preventDefault();
    if (!lotVaccine.trim() || !lotNumber.trim() || !lotExpiry || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_lot",
          vaccineName: lotVaccine.trim(),
          brandName: lotBrand.trim(),
          batchLotNumber: lotNumber.trim(),
          expiryDate: lotExpiry,
          dosesTotal: Number(lotDoses || 10),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not add batch lot."));
      } else {
        setBanner(`Added cold-chain batch ${lotNumber.trim()} (${lotDoses} doses).`);
        setShowAddLot(false);
        setLotVaccine("");
        setLotBrand("");
        setLotNumber("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  const completedCount = records.filter((r) => r.status === "completed").length;
  const overdueCount = records.filter((r) => r.status === "overdue").length;
  const dueCount = records.filter((r) => r.status === "due" || r.status === "scheduled").length;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#199A8E] flex items-center gap-1">
            <Syringe className="size-3" /> IMMUNIZATION LEDGER &amp; QR CERTIFICATES
          </span>
          <h4 className="text-sm font-bold text-slate-900">
            {completedCount} Given · {dueCount} Due · {overdueCount} Overdue
          </h4>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowChildSchedule((v) => !v);
              setShowQuickLog(false);
              setShowAddLot(false);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 text-[11px] font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
          >
            <Baby className="size-3.5" /> Child / Maternal
          </button>
          {(dueCount > 0 || overdueCount > 0) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleShiftDates(14)}
              title="Doctor deferral: shift remaining due dates by +14 days"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
            >
              Defer +14d
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowQuickLog((v) => !v);
              setShowChildSchedule(false);
              setShowAddLot(false);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#071426] px-2.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="size-3.5" /> Quick Log Dose
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddLot((v) => !v);
              setShowQuickLog(false);
              setShowChildSchedule(false);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <PackagePlus className="size-3.5" /> Batch ({lots.length})
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          ✓ {banner}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {showChildSchedule && (
        <form onSubmit={handleApplySchedule} className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-2.5">
          <div className="text-xs font-bold text-slate-900">1-Click Pediatric or Maternal Schedule Builder</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Guideline Track</label>
              <select
                value={program}
                onChange={(e) => setProgram(e.target.value as "iap" | "uip" | "maternal")}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="iap">Indian IAP Pediatric (Birth–12y)</option>
                <option value="uip">Govt UIP Pediatric Schedule</option>
                <option value="maternal">Maternal / OB-GYN (LMP → Td/Tdap)</option>
              </select>
            </div>
            {program === "maternal" ? (
              <>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Last Menstrual Period (LMP)</label>
                  <input
                    type="date"
                    required
                    value={lmpInput}
                    onChange={(e) => setLmpInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Prior Td Doses (Last 3 yrs)</label>
                  <select
                    value={priorTdInput}
                    onChange={(e) => setPriorTdInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="0">0 doses (Needs Td-1 &amp; Td-2)</option>
                    <option value="1">1 dose</option>
                    <option value="2">2+ doses (Single Booster)</option>
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Child Date of Birth</label>
                <input
                  type="date"
                  required
                  value={dobInput}
                  onChange={(e) => setDobInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500 block mb-0.5">Attending Doctor (Optional)</label>
              <input
                type="text"
                value={doctorAttrInput}
                onChange={(e) => setDoctorAttrInput(e.target.value)}
                placeholder="e.g. Dr. Mehta"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowChildSchedule(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-lg bg-[#199A8E] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
              {busy ? "Generating..." : "Generate Schedule & Set Reminder"}
            </button>
          </div>
        </form>
      )}

      {showQuickLog && (
        <form onSubmit={handleQuickLog} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
          <div className="text-xs font-bold text-slate-900">Quick Log Administered Vaccine (Auto-Issues QR Certificate)</div>
          <div className="flex flex-wrap gap-1">
            {ADULT_VACCINE_PRESETS.slice(0, 5).map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setQuickVaccine(p.name);
                  setQuickDose(p.doseLabel);
                  setQuickNextDays(p.nextDays ? String(p.nextDays) : "");
                }}
                className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:border-[#199A8E] cursor-pointer"
              >
                {p.name.split(" (")[0]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={quickVaccine}
              onChange={(e) => setQuickVaccine(e.target.value)}
              placeholder="Vaccine name"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={quickDose}
              onChange={(e) => setQuickDose(e.target.value)}
              placeholder="Dose (e.g. Dose 1 / Booster)"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={quickSite}
              onChange={(e) => setQuickSite(e.target.value)}
              placeholder="Injection site (e.g. Left Deltoid)"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <select
              value={quickLotId}
              onChange={(e) => setQuickLotId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Optional: Deduct Batch Lot</option>
              {lots
                .filter((l) => l.doses_remaining > 0 && l.expiry_date >= new Date().toISOString().slice(0, 10))
                .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.vaccine_name} · Lot {l.batch_lot_number} ({l.doses_remaining} left, exp {l.expiry_date})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="number"
              min={7}
              max={730}
              value={quickNextDays}
              onChange={(e) => setQuickNextDays(e.target.value)}
              placeholder="Next booster reminder in days (e.g. 30, 365)"
              className="w-64 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowQuickLog(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-lg bg-[#071426] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
                {busy ? "Saving..." : "Log & Issue QR"}
              </button>
            </div>
          </div>
        </form>
      )}

      {showAddLot && (
        <form onSubmit={handleAddLot} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="text-xs font-bold text-slate-900">Register Cold-Chain Vaccine Batch / Lot</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <input required value={lotVaccine} onChange={(e) => setLotVaccine(e.target.value)} placeholder="Vaccine (e.g. FluQuadri)" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" />
            <input value={lotBrand} onChange={(e) => setLotBrand(e.target.value)} placeholder="Brand (Sanofi)" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" />
            <input required value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Batch/Lot #" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" />
            <input required type="date" value={lotExpiry} onChange={(e) => setLotExpiry(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" />
            <input required type="number" min={1} value={lotDoses} onChange={(e) => setLotDoses(e.target.value)} placeholder="Doses" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" />
            <button type="submit" disabled={busy} className="rounded-lg bg-[#199A8E] text-white text-xs font-bold px-3 py-1.5 cursor-pointer disabled:opacity-50">
              Save Lot
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
          <Loader2 className="size-3.5 animate-spin" /> Loading immunization timeline...
        </div>
      ) : records.length === 0 ? (
        <p className="text-xs text-slate-500">
          No immunization record yet. Use <strong>Child IAP/UIP</strong> for full pediatric timeline or <strong>Quick Log Dose</strong> for single shots.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {records.map((rec) => (
            <div
              key={rec.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                rec.status === "completed"
                  ? "border-emerald-200 bg-emerald-50/50"
                  : rec.status === "overdue"
                    ? "border-rose-200 bg-rose-50/60"
                    : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <strong className="text-slate-900">{rec.vaccine_name}</strong>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      rec.status === "completed"
                        ? "bg-emerald-100 text-emerald-800"
                        : rec.status === "overdue"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {rec.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {rec.dose_label}
                  {rec.due_date ? ` · Due ${rec.due_date}` : ""}
                  {rec.batch_lot_number ? ` · Lot ${rec.batch_lot_number}` : ""}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {rec.status === "completed" && rec.certificate_code ? (
                  <a
                    href={`/verify/vaccine/${rec.certificate_code}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    <QrCode className="size-3" /> QR Cert <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleMarkGiven(rec)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#199A8E] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#148278] disabled:opacity-50 cursor-pointer"
                  >
                    {rec.status === "overdue" ? (
                      <AlertTriangle className="size-3" />
                    ) : (
                      <CheckCircle2 className="size-3" />
                    )}
                    Mark Given &amp; QR
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
