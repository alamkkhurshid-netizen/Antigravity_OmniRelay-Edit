"use client";

import { useEffect, useState } from "react";
import { Droplets, ExternalLink, HeartPulse, Loader2, Pill, X } from "lucide-react";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import { EncounterMomCard } from "@/components/encounters/encounter-mom-card";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import type { ConsultationMomSummary } from "@/lib/encounters/mom-types";

type DoctorCareSummary = {
  pat_code?: string | null;
  full_name: string;
  phone: string;
  age?: number | null;
  gender?: string | null;
  pin_code?: string | null;
  health_concern?: string | null;
  patient_summary?: string | null;
  latest_bp?: string | null;
  latest_sugar?: number | null;
  latest_weight?: number | null;
  vitals_recorded_at?: string | null;
  recent_vitals: Array<{
    bp_systolic: number | null;
    bp_diastolic: number | null;
    blood_sugar_mg_dl: number | null;
    weight_kg: number | null;
    recorded_at: string;
  }>;
  habit_score?: number | null;
  streak_count?: number | null;
  water_glasses?: number | null;
  alarm_time?: string | null;
  active_medicines: Array<{ medicine_name: string; dosage?: string | null; schedule_times: string[] }>;
  manual_visits: Array<{ id: string; clinic_name: string; doctor_name: string; starts_at: string }>;
  family_members: Array<{ id: string; full_name: string; relation: string }>;
  documents: Array<{ id: string; title: string; file_url: string | null; doctor_remark: string | null; ocr_status?: string | null; parsed_summary?: ParsedDocumentSummary | null; created_at: string }>;
  recent_encounters?: Array<{
    id: string;
    occurred_at: string;
    encounter_type: string;
    diagnosis: string | null;
    mom_summary?: ConsultationMomSummary | null;
    transcript_text?: string | null;
    transcript_duration_sec?: number | null;
  }>;
};

export function DoctorCareSummaryModal({
  patientPhone,
  patientName,
  onClose,
}: {
  patientPhone: string | null;
  patientName?: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<DoctorCareSummary | null>(null);

  useEffect(() => {
    if (!patientPhone) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      if (!cancelled) {
        setSummary(null);
        setLoading(true);
        setError("");
      }
    }, 0);
    fetch(`/api/network/doctor-patient-summary?phone=${encodeURIComponent(patientPhone)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setError(json.error || "Unable to load Care App summary.");
        else setSummary(json.summary ?? null);
      })
      .catch(() => {
        if (!cancelled) setError("Network error loading summary.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [patientPhone]);

  if (!patientPhone) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-slate-50 border border-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-[#071426] px-5 py-4 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-300">
                <HeartPulse className="size-3" /> Care App Summary
              </span>
              {summary?.pat_code && (
                <span className="font-mono text-[11px] font-bold text-[#18bfc5]">{summary.pat_code}</span>
              )}
            </div>
            <h3 className="mt-1 truncate text-base font-extrabold">{summary?.full_name || patientName || "Patient"}</h3>
            <p className="text-[11px] text-slate-300">
              {patientPhone}
              {summary?.age != null ? ` · ${summary.age} yrs` : ""}
              {summary?.gender ? ` · ${summary.gender}` : ""}
              {summary?.pin_code ? ` · PIN ${summary.pin_code}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="grid size-8 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer shrink-0"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="p-5 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
              <Loader2 className="size-4 animate-spin text-[#199A8E]" /> Loading patient inputs from Care App...
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">{error}</div>
          ) : summary ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
                  <span className="text-[10px] font-bold uppercase text-[#199A8E] block">Latest BP</span>
                  <b className="text-sm text-slate-900">{summary.latest_bp ? `${summary.latest_bp} mmHg` : "—"}</b>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Blood Sugar</span>
                  <b className="text-sm text-slate-900">{summary.latest_sugar != null ? `${summary.latest_sugar} mg/dL` : "—"}</b>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Weight</span>
                  <b className="text-sm text-slate-900">{summary.latest_weight != null ? `${summary.latest_weight} kg` : "—"}</b>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Habits · Water</span>
                  <b className="text-sm text-slate-900 inline-flex items-center gap-1">
                    <Droplets className="size-3.5 text-[#087fb9]" />
                    {summary.habit_score != null ? `${summary.habit_score}%` : "—"} · {summary.water_glasses != null ? `${summary.water_glasses}gl` : "—"}
                  </b>
                </div>
              </div>

              {(summary.health_concern || summary.patient_summary) && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Reported Health Concern</span>
                  {summary.health_concern && <p className="text-xs font-bold text-slate-900">{summary.health_concern}</p>}
                  {summary.patient_summary && <p className="text-xs text-slate-600">{summary.patient_summary}</p>}
                </div>
              )}

              {summary.recent_encounters && summary.recent_encounters.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase text-[#087fb9] block">Last Visit Consultation MOM</span>
                  {summary.recent_encounters.slice(0, 2).map((enc) => (
                    <EncounterMomCard
                      key={enc.id}
                      mom={enc.mom_summary}
                      transcriptText={enc.transcript_text}
                      durationSec={enc.transcript_duration_sec}
                      occurredAt={enc.occurred_at}
                      audience="clinician"
                    />
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <span className="text-[10px] font-bold uppercase text-[#199A8E] flex items-center gap-1">
                    <Pill className="size-3" /> Active Care App Medicines ({summary.active_medicines.length})
                  </span>
                  {summary.active_medicines.length === 0 ? (
                    <p className="text-[11px] text-slate-500">None logged by patient.</p>
                  ) : (
                    <div className="space-y-1">
                      {summary.active_medicines.map((m, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5">
                          <span className="font-semibold text-slate-800">{m.medicine_name}{m.dosage ? ` · ${m.dosage}` : ""}</span>
                          <span className="font-mono text-slate-500">{m.schedule_times.join(", ") || "Daily"}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {summary.recent_vitals.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Recent Self-Logged Vitals</span>
                      {summary.recent_vitals.slice(0, 4).map((v, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] text-slate-700">
                          <span>
                            {v.bp_systolic ? `BP ${v.bp_systolic}/${v.bp_diastolic ?? 80}` : ""}
                            {v.blood_sugar_mg_dl != null ? ` · Sugar ${v.blood_sugar_mg_dl}` : ""}
                            {v.weight_kg != null ? ` · ${v.weight_kg}kg` : ""}
                          </span>
                          <span className="text-slate-400">{new Date(v.recorded_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Attributed Lab Reports ({summary.documents.length})
                  </span>
                  {summary.documents.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No reports shared with you yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {summary.documents.slice(0, 5).map((d) => (
                        <div key={d.id} className="rounded-lg bg-slate-50 px-2.5 py-2 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-slate-800 truncate">{d.title}</span>
                            {d.file_url && (
                              <a href={d.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[#087fb9] font-bold shrink-0">
                                Open <ExternalLink className="size-3" />
                              </a>
                            )}
                          </div>
                          <LabSummaryCard
                            documentId={d.id}
                            ocrStatus={d.ocr_status}
                            summary={d.parsed_summary}
                            audience="clinician"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {summary.manual_visits.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1 text-[11px]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Outside Visits Added by Patient</span>
                      {summary.manual_visits.slice(0, 3).map((mv) => (
                        <div key={mv.id} className="text-slate-700 truncate">
                          <b>{mv.doctor_name}</b> · {mv.clinic_name}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
