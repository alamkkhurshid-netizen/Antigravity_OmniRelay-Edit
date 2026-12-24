"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, ExternalLink, QrCode, Syringe, Users } from "lucide-react";

export type PatientVaccineRecord = {
  id: string;
  organization_id?: string;
  family_member_id?: string | null;
  vaccine_name: string;
  dose_label: string;
  due_date: string | null;
  administered_at: string | null;
  status: string;
  batch_lot_number: string | null;
  clinic_name?: string;
  recommended_by_doctor_name?: string | null;
  booking_appointment_id?: string | null;
  booked_appointment?: {
    id: string;
    starts_at: string;
    status: string;
    provider?: string | null;
  } | null;
  certificate_code: string | null;
};

type FamilyMemberSummary = {
  id: string;
  full_name: string;
  relation: string;
  is_pregnant?: boolean;
};

const DEMO_VACCINES: PatientVaccineRecord[] = [
  {
    id: "demo-vac-1",
    organization_id: "demo-org-aurelia",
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
    organization_id: "demo-org-aurelia",
    vaccine_name: "Tdap Booster",
    dose_label: "10-Yr Adult Booster",
    due_date: "2027-01-15",
    administered_at: null,
    status: "due",
    batch_lot_number: null,
    clinic_name: "Aurelia Medicity · Kolkata",
    recommended_by_doctor_name: "Dr. Aarav Sengupta (MD)",
    certificate_code: null,
  },
];

function formatBookedSlot(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function PatientVaccineCard({
  demoMode = false,
  refreshKey = 0,
  onBookVaccine,
}: {
  demoMode?: boolean;
  refreshKey?: number;
  onBookVaccine?: (rec: PatientVaccineRecord & { beneficiary_name?: string | null }) => void;
}) {
  const [records, setRecords] = useState<PatientVaccineRecord[]>(demoMode ? DEMO_VACCINES : []);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberSummary[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>("all");
  const [loading, setLoading] = useState(!demoMode);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;
    fetch("/api/patient/immunization", { credentials: "same-origin", cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json().catch(() => ({}));
        if (!cancelled) {
          if (Array.isArray(json.records)) setRecords(json.records);
          if (Array.isArray(json.family_members)) setFamilyMembers(json.family_members);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode, refreshKey]);

  const familyNameById = useMemo(() => {
    const map = new Map<string, FamilyMemberSummary>();
    for (const fm of familyMembers) map.set(fm.id, fm);
    return map;
  }, [familyMembers]);

  const filteredRecords = useMemo(() => {
    if (selectedFamilyId === "all") return records;
    if (selectedFamilyId === "self") return records.filter((r) => !r.family_member_id);
    return records.filter((r) => r.family_member_id === selectedFamilyId);
  }, [records, selectedFamilyId]);

  if (loading || records.length === 0) return null;

  const completed = filteredRecords.filter((r) => r.status === "completed");
  const upcoming = filteredRecords.filter((r) => r.status !== "completed");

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

      {/* Family Profile Filter Pills (when family members exist) */}
      {familyMembers.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedFamilyId("all")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold shrink-0 cursor-pointer ${
              selectedFamilyId === "all"
                ? "bg-[#101623] text-white"
                : "bg-[#F4F7F6] text-[#5A6270]"
            }`}
          >
            <Users className="size-3" /> All ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedFamilyId("self")}
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold shrink-0 cursor-pointer ${
              selectedFamilyId === "self"
                ? "bg-[#199A8E] text-white"
                : "bg-[#E8F3F1] text-[#101623]"
            }`}
          >
            Primary
          </button>
          {familyMembers.map((fm) => (
            <button
              key={fm.id}
              type="button"
              onClick={() => setSelectedFamilyId(fm.id)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold shrink-0 cursor-pointer ${
                selectedFamilyId === fm.id
                  ? "bg-[#199A8E] text-white"
                  : "bg-[#E8F3F1] text-[#101623]"
              }`}
            >
              {fm.full_name} {fm.is_pregnant ? "· Maternal" : fm.relation ? `(${fm.relation})` : ""}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2">
        {filteredRecords.slice(0, 8).map((rec) => {
          const fam = rec.family_member_id ? familyNameById.get(rec.family_member_id) : null;
          const isBooked = Boolean(rec.booked_appointment && rec.booked_appointment.status !== "cancelled");
          return (
            <div
              key={rec.id}
              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs ${
                rec.status === "completed"
                  ? "border-emerald-200 bg-emerald-50/40"
                  : isBooked
                    ? "border-[#199A8E]/40 bg-[#E8F3F1]/40"
                    : rec.status === "overdue"
                      ? "border-rose-200 bg-rose-50/50"
                      : "border-[#E8F3F1] bg-[#FBFBFB]"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-[#101623] truncate">{rec.vaccine_name}</span>
                  {isBooked ? (
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase bg-[#199A8E] text-white">
                      BOOKED
                    </span>
                  ) : (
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
                  )}
                  {fam && (
                    <span className="rounded-full bg-white border border-[#E8F3F1] px-2 py-0.5 text-[10px] font-semibold text-[#101623]">
                      {fam.full_name}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#5A6270] mt-0.5">
                  {rec.dose_label}
                  {rec.clinic_name ? ` · ${rec.clinic_name}` : ""}
                  {isBooked && rec.booked_appointment
                    ? ` · ${formatBookedSlot(rec.booked_appointment.starts_at)}${rec.booked_appointment.provider ? ` (${rec.booked_appointment.provider})` : ""}`
                    : rec.due_date && rec.status !== "completed"
                      ? ` · Due ${rec.due_date}`
                      : ""}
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
              ) : !isBooked && onBookVaccine ? (
                <button
                  type="button"
                  onClick={() =>
                    onBookVaccine({
                      ...rec,
                      beneficiary_name: fam?.full_name ?? null,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#199A8E] hover:bg-[#148278] px-3 py-1.5 text-[10px] font-bold text-white shrink-0 cursor-pointer"
                >
                  <Calendar className="size-3" /> Book Shot
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
