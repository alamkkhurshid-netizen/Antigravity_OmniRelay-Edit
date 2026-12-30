"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import { DoctorSmartReportModal } from "./doctor-smart-report-modal";
import { Organ3DBadge } from "./report-3d-icons";

export function LabSummaryCard({
  documentId,
  documentTitle,
  patientName,
  patientMeta,
  originalFileUrl,
  ocrStatus,
  summary: initialSummary,
  audience = "patient",
  onAnalyzed,
  onAskClinic,
}: {
  documentId: string;
  documentTitle?: string;
  patientName?: string;
  patientMeta?: string;
  originalFileUrl?: string | null;
  ocrStatus?: string | null;
  summary?: ParsedDocumentSummary | null;
  audience?: "patient" | "clinician";
  onAnalyzed?: (summary: ParsedDocumentSummary) => void;
  onAskClinic?: (headline: string) => void;
}) {
  const [summary, setSummary] = useState<ParsedDocumentSummary | null>(initialSummary ?? null);
  const [expanded, setExpanded] = useState(false);
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");

  async function runAnalysis(force = false) {
    if (analyzing) return;
    setAnalyzing(true);
    setError("");
    try {
      const res = await fetch("/api/ocr/analyze-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, force }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.summary) {
        setError(String(json.error || "Could not summarize report."));
      } else {
        setSummary(json.summary);
        setExpanded(true);
        onAnalyzed?.(json.summary);
      }
    } catch {
      setError("Network error analyzing report.");
    } finally {
      setAnalyzing(false);
    }
  }

  if (!summary) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={analyzing}
          onClick={() => void runAnalysis(false)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#0F6E65] hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
        >
          {analyzing ? <Loader2 className="size-3 animate-spin" /> : <Sparkles className="size-3" />}
          {ocrStatus === "processing"
            ? "Analyzing..."
            : analyzing
              ? "Summarizing..."
              : "AI Summarize & Flag Values"}
        </button>
        {error && (
          <span className="inline-flex items-center gap-2 text-[10px] font-medium text-rose-600">
            <span>{error}</span>
            {/upgrade|limit|voice starter|pro growth/i.test(error) && (
              <a href="/app/billing?plan=voice_starter" className="font-bold text-[#2E37A4] underline">
                Upgrade Plan →
              </a>
            )}
          </span>
        )}
      </div>
    );
  }

  const lab = summary.lab;
  const rxMedicines = summary.rx?.medicines ?? [];
  const abnormalCount = lab?.abnormal_count ?? 0;
  const critical = lab?.critical_flag ?? false;
  const params = lab?.parameters ?? [];
  const abnormalParams = params.filter((p) => p.status !== "normal");

  return (
    <div
      className={`mt-2 rounded-xl border p-2.5 space-y-2 ${
        critical
          ? "border-rose-300 bg-rose-50/70"
          : abnormalCount > 0
            ? "border-amber-200 bg-amber-50/50"
            : "border-emerald-200 bg-emerald-50/50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                critical
                  ? "bg-rose-600 text-white"
                  : abnormalCount > 0
                    ? "bg-amber-200 text-amber-950"
                    : "bg-emerald-200 text-emerald-950"
              }`}
            >
              {critical ? (
                <>
                  <AlertTriangle className="size-3" /> Critical Out-of-Range
                </>
              ) : abnormalCount > 0 ? (
                <>
                  <AlertTriangle className="size-3" /> {abnormalCount} Out-of-Range
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3" /> All Normal
                </>
              )}
            </span>
            {summary.follow_up_days && (
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                Follow-up in {summary.follow_up_days}d
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-bold text-slate-900">
            {audience === "clinician" ? summary.clinician_digest : summary.headline}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {audience === "clinician" && (
            <button
              type="button"
              onClick={() => {
                setDoctorModalOpen(true);
                void fetch("/api/patients/documents/review", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ documentId, action: "mark_reviewed" }),
                }).catch(() => {});
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#2E37A4] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#232a82] cursor-pointer"
            >
              Smart Report
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2 py-1 text-[10px] font-bold text-slate-700 border border-slate-200 hover:bg-white cursor-pointer"
          >
            {expanded ? "Hide" : `${params.length || rxMedicines.length || "View"} Details`}
            {expanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
          </button>
        </div>
      </div>

      {/* Compact preview of top 3 abnormal chips even before expanding */}
      {!expanded && abnormalParams.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {abnormalParams.slice(0, 3).map((p) => (
            <span
              key={p.key}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                p.status === "critical"
                  ? "bg-rose-100 text-rose-900 border border-rose-300"
                  : "bg-white text-amber-950 border border-amber-300"
              }`}
            >
              {p.name}: {p.value_display}
              {p.delta_direction === "up" && <ArrowUpRight className="size-3 text-rose-600" />}
              {p.delta_direction === "down" && <ArrowDownRight className="size-3 text-amber-700" />}
            </span>
          ))}
        </div>
      )}

      {expanded && (
        <div className="space-y-2 pt-1 border-t border-slate-200/70">
          {lab?.patient_takeaways && lab.patient_takeaways.length > 0 && (
            <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
              {lab.patient_takeaways.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          )}

          {summary.discharge &&
            (summary.discharge.follow_up_instructions.length > 0 ||
              summary.discharge.warning_signs.length > 0) && (
              <div className="rounded-lg bg-white p-2 border border-slate-200 text-[11px] space-y-1">
                {summary.discharge.follow_up_instructions.map((ins, i) => (
                  <p key={i} className="text-slate-700">
                    • {ins}
                  </p>
                ))}
                {summary.discharge.warning_signs.map((ws, i) => (
                  <p key={i} className="text-rose-700 font-semibold">
                    ⚠ {ws}
                  </p>
                ))}
              </div>
            )}

          {rxMedicines.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-teal-200 bg-white p-2.5">
              {summary.rx?.diagnosis_context && (
                <p className="text-[11px] font-semibold text-slate-700">
                  Context: {summary.rx.diagnosis_context}
                </p>
              )}
              <div className="divide-y divide-slate-100">
                {rxMedicines.map((med, idx) => (
                  <div key={med.id || `${med.medicine_name}-${idx}`} className="py-1.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-[11.5px] font-bold text-slate-900">
                        {med.catalog_match || med.medicine_name}
                      </span>
                      <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 border border-teal-200">
                        {med.frequency || "As directed"}
                      </span>
                    </div>
                    {(med.salt_composition || med.salt_hint) && (
                      <p className="text-[10px] text-slate-500">
                        {med.salt_composition || med.salt_hint}
                      </p>
                    )}
                    <p className="text-[10.5px] text-slate-600 mt-0.5">
                      {[
                        med.dosage,
                        med.meal_timing && med.meal_timing !== "any" ? med.meal_timing.replace(/_/g, " ") : null,
                        med.duration_days ? `${med.duration_days} days` : null,
                        med.schedule_times?.length ? med.schedule_times.join(", ") : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                ))}
              </div>
              {summary.rx?.advice && (
                <p className="text-[10.5px] text-slate-600 pt-1 border-t border-slate-100">
                  Advice: {summary.rx.advice}
                </p>
              )}
            </div>
          )}

          {params.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-1.5">Parameter</th>
                    <th className="px-2.5 py-1.5">Result</th>
                    <th className="px-2.5 py-1.5">Normal Range</th>
                    <th className="px-2.5 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {params.map((p) => (
                    <tr key={p.key} className={p.status !== "normal" ? "bg-amber-50/35" : ""}>
                      <td className="px-2.5 py-1.5 font-semibold text-slate-900">{p.name}</td>
                      <td className="px-2.5 py-1.5 font-bold text-slate-900">
                        {p.value_display}
                        {p.delta_from_previous && (
                          <div className="text-[10px] font-medium text-slate-500">
                            {p.delta_from_previous}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-500">{p.reference_range}</td>
                      <td className="px-2.5 py-1.5">
                        <span
                          className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            p.status === "critical"
                              ? "bg-rose-600 text-white"
                              : p.status === "high" || p.status === "low"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {audience === "clinician" && summary.lab && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDoctorModalOpen(true);
                  void fetch("/api/patients/documents/review", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ documentId, action: "mark_reviewed" }),
                  }).catch(() => null);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#074f49] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-[#053b36] cursor-pointer"
              >
                <Organ3DBadge group="doctor" size={16} />
                Open Smart Doctor Report View
              </button>
            </div>
          )}

          {audience === "patient" && abnormalCount > 0 && onAskClinic && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10px] text-slate-500">
                Discuss abnormal values with your doctor before changing medication.
              </span>
              <button
                type="button"
                onClick={() => onAskClinic(summary.clinician_digest)}
                className="rounded-lg bg-[#199A8E] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#137c72] cursor-pointer shrink-0"
              >
                Message Clinic
              </button>
            </div>
          )}
        </div>
      )}

      {audience === "clinician" && summary.lab && (
        <DoctorSmartReportModal
          open={doctorModalOpen}
          onClose={() => setDoctorModalOpen(false)}
          documentId={documentId}
          documentTitle={documentTitle || summary.lab.report_title || "Lab Report"}
          patientName={patientName}
          patientMeta={patientMeta}
          originalFileUrl={originalFileUrl}
          summary={summary}
        />
      )}
    </div>
  );
}
