"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, MessageSquare, CheckCircle2, ExternalLink, Send, Loader2 } from "lucide-react";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";

type UploadedReport = {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  document_type: string;
  title: string;
  file_url: string | null;
  mime_type: string;
  file_size_bytes: number;
  doctor_name?: string | null;
  doctor_remark: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  ocr_status?: string | null;
  parsed_summary?: ParsedDocumentSummary | null;
  abnormal_count?: number;
  critical_flag?: boolean;
  created_at: string;
};

type PatientOption = {
  id: string;
  full_name: string;
  phone?: string | null;
  phone_e164?: string | null;
};

export function FollowUpReportsPanel() {
  const [reports, setReports] = useState<UploadedReport[]>([]);
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<"unreviewed" | "all">("unreviewed");
  const [remarkDrafts, setRemarkDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msgPatientId, setMsgPatientId] = useState("");
  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ text: string; isError: boolean } | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/clinic-operations/patient-reports", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setReports(Array.isArray(json.reports) ? json.reports : []);
      const pts = Array.isArray(json.patients) ? json.patients : [];
      setPatients(pts);
      if (pts.length > 0 && !msgPatientId) setMsgPatientId(String(pts[0].id));
    } finally {
      setLoading(false);
    }
  }, [msgPatientId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadReports();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadReports]);

  async function handleSaveRemark(reportId: string) {
    const remark = (remarkDrafts[reportId] ?? "").trim();
    if (!remark) return;
    const targetReport = reports.find((r) => r.id === reportId);
    setSavingId(reportId);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/clinic-operations/patient-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review_report",
          document_id: reportId,
          doctor_remark: remark,
          doctor_name: targetReport?.doctor_name || undefined,
          push_message: true,
        }),
      });
      if (res.ok) {
        setStatusBanner({ text: "Doctor remark saved and pushed to patient portal.", isError: false });
        await loadReports();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusBanner({ text: String(err.error || "Unable to save remark."), isError: true });
      }
    } catch {
      setStatusBanner({ text: "Network error while saving doctor remark.", isError: true });
    } finally {
      setSavingId(null);
    }
  }

  async function handlePushMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!msgPatientId || !msgText.trim() || sendingMsg) return;
    setSendingMsg(true);
    setStatusBanner(null);
    try {
      const res = await fetch("/api/clinic-operations/patient-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "push_message",
          patient_id: msgPatientId,
          message: msgText.trim(),
        }),
      });
      if (res.ok) {
        setMsgText("");
        setStatusBanner({ text: "Message pushed directly to patient Care Pass.", isError: false });
        await loadReports();
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusBanner({ text: String(err.error || "Unable to push message."), isError: true });
      }
    } catch {
      setStatusBanner({ text: "Network error while pushing message.", isError: true });
    } finally {
      setSendingMsg(false);
    }
  }

  const unreviewedCount = reports.filter((r) => !r.reviewed_at).length;
  const visibleReports = filterMode === "unreviewed" ? reports.filter((r) => !r.reviewed_at) : reports;

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900">
              Upcoming Follow-Up &amp; Patient Uploaded Reports
            </h2>
            {unreviewedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                {unreviewedCount} Pending Review
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Blood tests, scans, and prescriptions uploaded by patients appear here automatically. Post remarks or push direct messages to their Care Pass.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode("unreviewed")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              filterMode === "unreviewed" ? "bg-[#071426] text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            Needs Review ({unreviewedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
              filterMode === "all" ? "bg-[#071426] text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            All Reports ({reports.length})
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            statusBanner.isError
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {statusBanner.isError ? statusBanner.text : `✓ ${statusBanner.text}`}
        </div>
      )}

      {/* Push Direct Doctor Message to Any Patient */}
      {patients.length > 0 && (
        <form onSubmit={handlePushMessage} className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 shrink-0">
            <MessageSquare className="w-3.5 h-3.5 text-[#2E37A4]" /> Push Note to Patient:
          </span>
          <select
            value={msgPatientId}
            onChange={(e) => setMsgPatientId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            {patients.map((p) => {
              const displayPhone = p.phone || p.phone_e164;
              return (
                <option key={p.id} value={p.id}>
                  {p.full_name} {displayPhone ? `(${displayPhone})` : ""}
                </option>
              );
            })}
          </select>
          <input
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            placeholder="Write doctor message or follow-up instruction..."
            className="flex-1 min-w-[220px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            disabled={sendingMsg || !msgText.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E37A4] hover:bg-[#076fa1] text-white text-xs font-bold disabled:opacity-50"
          >
            <Send className="w-3 h-3" /> {sendingMsg ? "Pushing..." : "Push to Portal"}
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading patient reports...
        </div>
      ) : visibleReports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
          No {filterMode === "unreviewed" ? "pending" : "uploaded"} patient reports yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleReports.map((rep) => (
            <div key={rep.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/50">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <FileText className="w-3.5 h-3.5 text-[#2E37A4]" />
                    <span className="text-xs font-extrabold text-slate-900 truncate">{rep.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-xs font-bold uppercase">
                      {rep.document_type.replace("_", " ")}
                    </span>
                    {rep.doctor_name && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-100 text-[#2E37A4] text-xs font-bold">
                        For {rep.doctor_name}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Patient: <strong>{rep.patient_name}</strong> {rep.patient_phone ? `· ${rep.patient_phone}` : ""}
                  </div>
                  <div className="text-xs text-slate-400">
                    Uploaded {new Date(rep.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                  </div>
                </div>
                {rep.file_url && (
                  <a
                    href={rep.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#2E37A4] hover:bg-slate-50 shrink-0"
                  >
                    View <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {rep.doctor_remark ? (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-xs text-emerald-900">
                  <div className="font-bold flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> Reviewed by {rep.reviewed_by || "Doctor"}
                  </div>
                  <p className="mt-0.5">{rep.doctor_remark}</p>
                </div>
              ) : null}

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
                  value={remarkDrafts[rep.id] ?? rep.doctor_remark ?? ""}
                  onChange={(e) => setRemarkDrafts((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                  placeholder="Write doctor remark for patient..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={savingId === rep.id || !(remarkDrafts[rep.id] ?? "").trim()}
                  onClick={() => void handleSaveRemark(rep.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#071426] hover:bg-[#0B2A4A] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                >
                  {savingId === rep.id ? "Saving..." : "Post & Push"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
