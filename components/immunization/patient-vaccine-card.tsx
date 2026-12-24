"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, QrCode, Syringe } from "lucide-react";

type PatientVaccineRecord = {
  id: string;
  vaccine_name: string;
  dose_label: string;
  due_date: string | null;
  administered_at: string | null;
  status: string;
  batch_lot_number: string | null;
  clinic_name?: string;
  certificate_code: string | null;
};

const DEMO_VACCINES: PatientVaccineRecord[] = [
  {
    id: "demo-vac-1",
    vaccine_name: "Influenza (Quadrivalent Flu)",
    dose_label: "Annual Preventive Dose",
    due_date: "2026-11-12",
    administered_at: "2026-11-12T10:15:00Z",
    status: "completed",
    batch_lot_number: "SQ-4029A",
    clinic_name: "Aurelia Medicity · Kolkata",
    certificate_code: null,
  },
  {
    id: "demo-vac-2",
    vaccine_name: "Tdap Booster",
    dose_label: "10-Yr Adult Booster",
    due_date: "2027-01-15",
    administered_at: null,
    status: "due",
    batch_lot_number: null,
    clinic_name: "Aurelia Medicity · Kolkata",
    certificate_code: null,
  },
];

export function PatientVaccineCard({ demoMode = false }: { demoMode?: boolean }) {
  const [records, setRecords] = useState<PatientVaccineRecord[]>(demoMode ? DEMO_VACCINES : []);
  const [loading, setLoading] = useState(!demoMode);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;
    fetch("/api/patient/immunization", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        if (!cancelled && Array.isArray(json.records)) {
          setRecords(json.records);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  if (loading || records.length === 0) return null;

  const completed = records.filter((r) => r.status === "completed");
  const upcoming = records.filter((r) => r.status !== "completed");

  return (
    <section className="rounded-[18px] border border-[#E8F3F1] bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-xl bg-[#E8F3F1] text-[#199A8E]">
            <Syringe className="size-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#101623]">Digital Immunization &amp; Vaccine Card</h3>
            <p className="text-[11px] text-[#5A6270]">
              {completed.length} Completed · {upcoming.length} Scheduled / Due
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {records.slice(0, 6).map((rec) => (
          <div
            key={rec.id}
            className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
              rec.status === "completed"
                ? "border-emerald-200 bg-emerald-50/40"
                : rec.status === "overdue"
                  ? "border-rose-200 bg-rose-50/50"
                  : "border-[#E8F3F1] bg-[#FBFBFB]"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-[#101623] truncate">{rec.vaccine_name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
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
              <div className="text-[10px] text-[#5A6270] mt-0.5">
                {rec.dose_label}
                {rec.clinic_name ? ` · ${rec.clinic_name}` : ""}
                {rec.due_date && rec.status !== "completed" ? ` · Due ${rec.due_date}` : ""}
              </div>
            </div>

            {rec.status === "completed" && rec.certificate_code ? (
              <a
                href={`/verify/vaccine/${rec.certificate_code}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-300 px-2.5 py-1 text-[10px] font-bold text-emerald-800 shrink-0"
              >
                <QrCode className="size-3" /> QR Cert <ExternalLink className="size-2.5" />
              </a>
            ) : rec.status === "completed" ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 shrink-0">
                <CheckCircle2 className="size-3" /> Verified
              </span>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
