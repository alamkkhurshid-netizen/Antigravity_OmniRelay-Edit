"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, FileText, HeartPulse, Loader2 } from "lucide-react";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import { DoctorCareSummaryModal } from "./doctor-care-summary-modal";

type DoctorChamberReport = {
  id: string;
  clinic_name: string;
  patient_name: string;
  patient_phone: string;
  title: string;
  document_type: string;
  file_url: string | null;
  doctor_remark: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  ocr_status?: string | null;
  parsed_summary?: ParsedDocumentSummary | null;
  abnormal_count?: number;
  critical_flag?: boolean;
  latest_vitals?: { bp?: string; sugar?: number | null; weight?: number | null } | null;
  created_at: string;
};

export function DoctorChambersReports() {
  const [reports, setReports] = useState<DoctorChamberReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [banner, setBanner] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [summaryTarget, setSummaryTarget] = useState<{ phone: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/network/doctor-reports", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setReports(Array.isArray(json.reports) ? json.reports : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveRemark(id: string) {
    const remark = (drafts[id] ?? "").trim();
    if (!remark) return;
    setSavingId(id);
    setBanner("");
    setErrorBanner("");
    try {
      const res = await fetch("/api/network/doctor-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document_id: id, doctor_remark: remark }),
      });
      if (res.ok) {
        setBanner("Remark saved & pushed to patient's Care Pass.");
        await load();
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorBanner(String(err.error || "Unable to save remark."));
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <FileText className="size-4 text-[#087fb9]" /> Patient Reports &amp; Care Pass Vitals Across Chambers
        </h2>
        <span className="text-xs font-semibold text-slate-500">{reports.length} reports</span>
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
          ✓ {banner}
        </div>
      )}
      {errorBanner && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner("")} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
          <Loader2 className="size-4 animate-spin" /> Loading assigned patient reports...
        </div>
      ) : reports.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Patient lab reports attributed to you across linked clinics will appear here automatically.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 truncate">{rep.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-100 text-[#087fb9] text-[10px] font-bold">
                      {rep.clinic_name}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {rep.patient_name} {rep.patient_phone ? `· ${rep.patient_phone}` : ""}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {rep.latest_vitals && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-semibold text-teal-800">
                        <HeartPulse className="size-3" />
                        {rep.latest_vitals.bp ? `BP ${rep.latest_vitals.bp}` : ""}
                        {rep.latest_vitals.sugar != null ? ` · Sugar ${rep.latest_vitals.sugar}` : ""}
                        {rep.latest_vitals.weight != null ? ` · ${rep.latest_vitals.weight}kg` : ""}
                      </div>
                    )}
                    {rep.patient_phone && (
                      <button
                        type="button"
                        onClick={() => setSummaryTarget({ phone: rep.patient_phone, name: rep.patient_name })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-teal-50 border border-slate-200 text-[10px] font-bold text-[#087fb9] cursor-pointer"
                      >
                        Full Care Summary →
                      </button>
                    )}
                  </div>
                </div>
                {rep.file_url && (
                  <a
                    href={rep.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#087fb9] shrink-0"
                  >
                    Open <ExternalLink className="size-3" />
                  </a>
                )}
              </div>

              {rep.doctor_remark && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-[11px] text-emerald-900">
                  <span className="font-bold inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="size-3" /> Reviewed:
                  </span>{" "}
                  {rep.doctor_remark}
                </div>
              )}

              <LabSummaryCard
                documentId={rep.id}
                ocrStatus={rep.ocr_status}
                summary={rep.parsed_summary}
                audience="clinician"
                onAnalyzed={(sum) => {
                  setReports((prev) =>
                    prev.map((row) =>
                      row.id === rep.id
                        ? {
                            ...row,
                            ocr_status: "completed",
                            parsed_summary: sum,
                            abnormal_count: sum.lab?.abnormal_count ?? 0,
                            critical_flag: sum.lab?.critical_flag ?? false,
                          }
                        : row
                    )
                  );
                }}
              />

              <div className="flex gap-2">
                <input
                  value={drafts[rep.id] ?? rep.doctor_remark ?? ""}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                  placeholder="Write doctor remark for patient..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={savingId === rep.id || !(drafts[rep.id] ?? "").trim()}
                  onClick={() => void saveRemark(rep.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#071426] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {savingId === rep.id ? "Saving..." : "Post & Push"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <DoctorCareSummaryModal
        patientPhone={summaryTarget?.phone ?? null}
        patientName={summaryTarget?.name}
        onClose={() => setSummaryTarget(null)}
      />
    </section>
  );
}
