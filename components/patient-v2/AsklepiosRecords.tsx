"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  Download,
  FileText,
  Pill,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Syringe,
  UploadCloud,
} from "lucide-react";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import { Organ3DBadge } from "@/components/ocr/report-3d-icons";
import {
  PatientVaccineCard,
  type PatientVaccineRecord,
} from "@/components/immunization/patient-vaccine-card";
import { EncounterMomCard } from "@/components/encounters/encounter-mom-card";
import {
  formatInIst,
  type PortalConsultationMom,
  type PortalPrescription,
  type PortalVaultDocument,
  type RecordFilterV2,
} from "./types";

export function AsklepiosRecords({
  filter,
  onChangeFilter,
  documents,
  prescriptions,
  consultationMoms,
  isDemo,
  vaccineRefreshKey,
  onOpenUpload,
  onOpenScanRx,
  onBookVaccine,
  onAskDoctorAboutLab,
  onDeleteDocument,
  onDeleteAllDocuments,
}: {
  filter: RecordFilterV2;
  onChangeFilter: (f: RecordFilterV2) => void;
  documents: PortalVaultDocument[];
  prescriptions: PortalPrescription[];
  consultationMoms: PortalConsultationMom[];
  isDemo: boolean;
  vaccineRefreshKey: number;
  onOpenUpload: () => void;
  onOpenScanRx: () => void;
  onBookVaccine: (rec: PatientVaccineRecord & { beneficiary_name?: string | null }) => void;
  onAskDoctorAboutLab: (headline: string) => void;
  onDeleteDocument?: (docId: string) => Promise<void>;
  onDeleteAllDocuments?: () => Promise<void>;
}) {
  const [doctorFilter, setDoctorFilter] = useState<string>("all");
  const [organFilter, setOrganFilter] = useState<string>("all");
  const [tierFilter, setTierFilter] = useState<"all" | "discuss" | "slight" | "steady">("all");
  const [checkedHabits, setCheckedHabits] = useState<Record<number, boolean>>({});
  const [viewerDoc, setViewerDoc] = useState<PortalVaultDocument | null>(null);
  const [viewerZoom, setViewerZoom] = useState(1);
  const [viewerBright, setViewerBright] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const latestLab = useMemo(
    () => documents.find((d) => d.parsed_summary?.lab)?.parsed_summary?.lab ?? null,
    [documents]
  );

  const drillParams = useMemo(() => {
    const raw = latestLab?.parameters ?? [];
    return raw.filter((p) => {
      const sys = p.system_group ?? "other";
      if (organFilter !== "all" && sys !== organFilter) return false;
      const tier =
        p.severity_tier === "critical" || p.status === "critical"
          ? "discuss"
          : p.status === "normal"
            ? "steady"
            : "slight";
      return tierFilter === "all" || tier === tierFilter;
    });
  }, [latestLab, organFilter, tierFilter]);

  const doctorOptions = useMemo(() => {
    const set = new Set<string>();
    documents.forEach((d) => {
      if (d.doctor_name) set.add(d.doctor_name);
    });
    consultationMoms.forEach((m) => {
      if (m.doctor_name) set.add(m.doctor_name);
    });
    return Array.from(set);
  }, [documents, consultationMoms]);

  const filteredDocs = useMemo(() => {
    if (filter !== "all" && filter !== "reports") return [];
    return documents.filter((d) => doctorFilter === "all" || d.doctor_name === doctorFilter);
  }, [documents, filter, doctorFilter]);

  const showRx = filter === "all" || filter === "prescriptions";
  const showVisits = filter === "all" || filter === "visits";
  const showVaccines = filter === "all" || filter === "vaccines";

  const chips: Array<{ id: RecordFilterV2; label: string }> = [
    { id: "all", label: "All" },
    { id: "reports", label: "Reports" },
    { id: "prescriptions", label: "Prescriptions" },
    { id: "visits", label: "Visit MOMs" },
    { id: "vaccines", label: "Vaccines" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-[#0F172A]">Medical Records</h1>
          <p className="text-[12px] text-slate-500">
            Reports, prescriptions, visit summaries &amp; vaccines in one place
          </p>
        </div>
      </div>

      {/* Primary Action Strip: Upload Report + CamScanner Rx */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onOpenUpload}
          className="rounded-2xl bg-[#1B63F6] text-white p-3 flex items-center gap-2.5 shadow-sm hover:bg-[#1552D1] cursor-pointer"
        >
          <UploadCloud className="size-4.5 shrink-0" />
          <div className="text-left min-w-0">
            <p className="text-[12.5px] font-extrabold truncate">Upload Report</p>
            <p className="text-[10.5px] text-blue-100 truncate">PDF or photo</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenScanRx}
          className="rounded-2xl bg-white border border-slate-200/90 text-[#0F172A] p-3 flex items-center gap-2.5 hover:border-[#1B63F6]/50 cursor-pointer"
        >
          <Camera className="size-4.5 text-[#1B63F6] shrink-0" />
          <div className="text-left min-w-0">
            <p className="text-[12.5px] font-extrabold truncate">Scan Rx</p>
            <p className="text-[10.5px] text-slate-500 truncate">Auto-set med reminders</p>
          </div>
        </button>
      </div>

      {/* Plain-English Category Filter Chips + Doctor Selector */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeFilter(c.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition cursor-pointer ${
                filter === c.id
                  ? "bg-[#1B63F6] text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-600 hover:text-slate-900"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {doctorOptions.length > 0 && (
          <select
            aria-label="Filter by doctor"
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-[12.5px] font-semibold text-slate-700"
          >
            <option value="all">All doctors &amp; labs</option>
            {doctorOptions.map((doc) => (
              <option key={doc} value={doc}>
                {doc}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Privacy Sharing Note */}
      <div className="rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2 text-[11.5px] text-slate-600">
        <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
        <span>Only doctors you book with can view your uploaded reports.</span>
      </div>

      {/* Organ Health at a Glance + Lifestyle Habits (Calm Patient View) */}
      {latestLab && (latestLab.organ_scorecards?.length || latestLab.lifestyle_recommendations?.length) ? (
        <div className="space-y-3">
          {latestLab.organ_scorecards && latestLab.organ_scorecards.length > 0 && (
            <section className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-extrabold text-[#0F172A]">Organ Health at a Glance (Tap to drill down)</h2>
                {organFilter !== "all" && (
                  <button type="button" onClick={() => setOrganFilter("all")} className="text-[11px] font-bold text-[#1B63F6] cursor-pointer">
                    Show all
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {latestLab.organ_scorecards.map((o) => (
                  <button
                    key={o.system_group}
                    type="button"
                    onClick={() => {
                      setOrganFilter(o.system_group);
                      setTierFilter("all");
                    }}
                    className={`rounded-2xl border p-2.5 text-left flex items-center gap-2.5 transition cursor-pointer ${
                      organFilter === o.system_group ? "border-[#1B63F6] bg-[#EFF5FF]" : "border-slate-200 bg-white"
                    }`}
                  >
                    <Organ3DBadge group={o.system_group} size={26} />
                    <div className="min-w-0">
                      <p className="text-[12px] font-extrabold text-[#0F172A] truncate">{o.label}</p>
                      <span className={`text-[10.5px] font-bold ${
                        o.status === "discuss" ? "text-rose-700" : o.status === "slight" ? "text-amber-700" : "text-emerald-700"
                      }`}>
                        {o.status === "discuss" ? "Worth discussing" : o.status === "slight" ? "Slightly off" : "Looking steady"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {latestLab.lifestyle_recommendations && latestLab.lifestyle_recommendations.length > 0 && (
            <section className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 space-y-2">
              <div className="flex items-center gap-2">
                <Organ3DBadge group="lifestyle" size={22} />
                <h2 className="text-[13px] font-extrabold text-[#0F172A]">What to Do This Week (Lifestyle Only)</h2>
              </div>
              {latestLab.lifestyle_recommendations.map((tip, idx) => {
                const checked = Boolean(checkedHabits[idx]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCheckedHabits((prev) => ({ ...prev, [idx]: !checked }))}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold flex items-center gap-2.5 min-h-[44px] cursor-pointer ${
                      checked ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-slate-50/70 text-slate-700"
                    }`}
                  >
                    <span className={`size-5 rounded-md border flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      checked ? "bg-emerald-600 border-emerald-600 text-white" : "border-slate-400 bg-white"
                    }`}>✓</span>
                    <span>{tip}</span>
                  </button>
                );
              })}
            </section>
          )}

          {latestLab.parameters.length > 0 && (
            <section className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 space-y-2.5">
              <h2 className="text-[13px] font-extrabold text-[#0F172A]">Parameter Drill-Down (No Diagnosis)</h2>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {(["all", "discuss", "slight", "steady"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      tierFilter === t ? "bg-[#1B63F6] text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {t === "all" ? "All" : t === "discuss" ? "Discuss" : t === "slight" ? "Slightly off" : "Steady"}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {drillParams.slice(0, 15).map((p) => (
                  <div key={p.key} className="rounded-xl border border-slate-200/90 p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[#0F172A]">{p.name}</span>
                      <span className="font-mono text-[12.5px] font-extrabold text-[#0F172A]">{p.value_display}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">Typical: {p.reference_range}</p>
                    {p.everyday_factors && (
                      <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2 py-1">{p.everyday_factors}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}

      {/* Lab & Uploaded Reports Section */}
      {filteredDocs.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FileText className="size-3.5 text-[#1B63F6]" />
              Lab &amp; Diagnostic Reports ({filteredDocs.length})
            </h2>
            {!isDemo && onDeleteAllDocuments && (
              <button
                type="button"
                disabled={deletingId === "all"}
                onClick={async () => {
                  if (!window.confirm(`Delete all ${filteredDocs.length} reports?`)) return;
                  setDeletingId("all");
                  try { await onDeleteAllDocuments(); } finally { setDeletingId(null); }
                }}
                className="text-[11px] font-bold text-rose-600 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {deletingId === "all" ? "Deleting..." : "Delete All Reports"}
              </button>
            )}
          </div>
          {filteredDocs.map((doc) => (
            <article
              key={doc.id}
              className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 shadow-[0_4px_12px_-10px_rgba(15,23,42,0.1)] space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[13.5px] font-extrabold text-[#0F172A] truncate">{doc.title}</h3>
                  <p className="text-[11.5px] text-slate-500">
                    {formatInIst(doc.created_at, false)}
                    {doc.doctor_name ? ` · Shared with ${doc.doctor_name}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {doc.file_url && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewerZoom(1);
                        setViewerBright(false);
                        setViewerDoc(doc);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F6FB] px-2.5 py-1 text-[11px] font-bold text-[#1B63F6] shrink-0 cursor-pointer"
                    >
                      <Organ3DBadge group="pdf" size={16} />
                      Easy View
                    </button>
                  )}
                  {!isDemo && doc.id && onDeleteDocument && (
                    <button
                      type="button"
                      disabled={deletingId === doc.id}
                      onClick={async () => {
                        if (!window.confirm(`Delete "${doc.title}"?`)) return;
                        setDeletingId(doc.id);
                        try { await onDeleteDocument(doc.id); } finally { setDeletingId(null); }
                      }}
                      className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                    >
                      {deletingId === doc.id ? "..." : "Delete"}
                    </button>
                  )}
                </div>
              </div>

              {doc.doctor_remark && (
                <div className="rounded-xl bg-[#EFF5FF] px-3 py-2 text-[11.5px] text-slate-700">
                  <b className="text-[#1B63F6]">Doctor note:</b> {doc.doctor_remark}
                </div>
              )}

              {doc.id && (
                <LabSummaryCard
                  documentId={doc.id}
                  ocrStatus={doc.ocr_status}
                  summary={doc.parsed_summary}
                  audience="patient"
                  onAskClinic={(headline) => onAskDoctorAboutLab(headline)}
                />
              )}
              <p className="text-[10px] text-slate-400">
                AI highlights are for easy reading only — confirm any abnormal reading with your doctor.
              </p>
            </article>
          ))}
        </section>
      )}

      {/* Prescriptions Section */}
      {showRx && prescriptions.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Pill className="size-3.5 text-[#1B63F6]" />
            Prescriptions ({prescriptions.length})
          </h2>
          {prescriptions.map((rx) => (
            <article
              key={rx.id}
              className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13.5px] font-extrabold text-[#0F172A]">
                    Rx #{rx.prescription_number}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Issued {formatInIst(rx.issued_at, false)}
                    {rx.diagnosis ? ` · ${rx.diagnosis}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-[#EFF5FF] px-2.5 py-0.5 text-[10.5px] font-bold text-[#1B63F6]">
                  {rx.items.length} medicines
                </span>
              </div>
              <div className="space-y-1.5">
                {rx.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#F8FAFC] px-3 py-2 text-[12px] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A] truncate">
                        {item.medicine_name} {item.dosage ? `· ${item.dosage}` : ""}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.frequency} {item.duration ? `· ${item.duration}` : ""}
                        {item.instructions ? ` · ${item.instructions}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              {rx.advice && (
                <p className="text-[11.5px] text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                  <Sparkles className="size-3 inline text-[#1B63F6] mr-1" />
                  {rx.advice}
                </p>
              )}
            </article>
          ))}
        </section>
      )}

      {/* Visit Consultation MOM Summaries */}
      {showVisits && consultationMoms.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Stethoscope className="size-3.5 text-[#1B63F6]" />
            Consultation Summaries (MOM)
          </h2>
          {consultationMoms.map((mom) => (
            <EncounterMomCard
              key={mom.id}
              mom={mom.mom_summary}
              durationSec={mom.duration_sec}
              audience="patient"
              doctorName={mom.doctor_name}
              clinicName={mom.clinic_name}
              occurredAt={mom.occurred_at}
            />
          ))}
        </section>
      )}

      {/* Immunization & Pediatric / Adult Vaccines */}
      {showVaccines && (
        <section className="space-y-2">
          <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Syringe className="size-3.5 text-[#7C3AED]" />
            Vaccines &amp; Immunization
          </h2>
          <PatientVaccineCard
            demoMode={isDemo}
            refreshKey={vaccineRefreshKey}
            onBookVaccine={onBookVaccine}
          />
        </section>
      )}
      {/* Mobile WebView-Safe In-App Report Viewer Modal */}
      {viewerDoc && (
        <div className="fixed inset-0 z-[90] flex flex-col bg-slate-900/80 p-3 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl max-h-[90dvh]">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#0F172A] truncate">{viewerDoc.title}</p>
                <p className="text-[11px] text-slate-500">In-App Easy View · {formatInIst(viewerDoc.created_at, false)}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewerDoc(null)}
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2">
              <button type="button" onClick={() => setViewerZoom((z) => Math.min(2, z + 0.2))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold cursor-pointer">+ Zoom</button>
              <button type="button" onClick={() => setViewerZoom((z) => Math.max(0.8, z - 0.2))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold cursor-pointer">− Out</button>
              <button type="button" onClick={() => setViewerBright((b) => !b)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold cursor-pointer">☀ Brighten</button>
              {viewerDoc.file_url && (
                <a href={viewerDoc.file_url} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#1B63F6] px-3 py-1 text-xs font-bold text-white">
                  <Download className="size-3" /> Open / Download PDF
                </a>
              )}
            </div>
            <div className="overflow-auto p-4 flex-1 bg-slate-100">
              {viewerDoc.mime_type?.startsWith("image/") && viewerDoc.file_url ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={viewerDoc.file_url}
                    alt={viewerDoc.title}
                    className="mx-auto rounded-xl shadow transition-transform"
                    style={{
                      transform: `scale(${viewerZoom})`,
                      transformOrigin: "top center",
                      filter: viewerBright ? "contrast(1.2) brightness(1.06)" : "none",
                    }}
                  />
                </>
              ) : (
                <div className="rounded-xl bg-white p-4 text-center space-y-3 border border-slate-200">
                  <p className="text-xs text-slate-600">Tap below to open the original PDF cleanly in your phone viewer.</p>
                  {viewerDoc.file_url && (
                    <a href={viewerDoc.file_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#1B63F6] px-4 py-2.5 text-xs font-bold text-white">
                      <Download className="size-4" /> Open Original PDF
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
