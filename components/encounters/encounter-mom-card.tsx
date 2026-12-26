"use client";

import { useState } from "react";
import { Activity, AlertTriangle, ChevronDown, ChevronUp, Clock, Eye, EyeOff, FileText, FlaskConical, ShieldAlert, Sparkles } from "lucide-react";
import { formatDurationLabel, type ConsultationMomSummary } from "@/lib/encounters/mom-types";

type EncounterMomCardProps = {
  mom: ConsultationMomSummary | null | undefined;
  transcriptText?: string | null;
  durationSec?: number | null;
  shareWithPatient?: boolean;
  audience: "clinician" | "patient";
  doctorName?: string | null;
  clinicName?: string | null;
  occurredAt?: string | null;
  onToggleShare?: (nextShare: boolean) => Promise<void> | void;
  togglingShare?: boolean;
};

export function EncounterMomCard({
  mom,
  transcriptText,
  durationSec,
  shareWithPatient,
  audience,
  doctorName,
  clinicName,
  occurredAt,
  onToggleShare,
  togglingShare,
}: EncounterMomCardProps) {
  const [showTranscript, setShowTranscript] = useState(false);

  if (!mom && !transcriptText) return null;

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 text-xs ${
        audience === "patient"
          ? "border-[#E8F3F1] bg-[#FBFDFC]"
          : "border-sky-200 bg-sky-50/40"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
              audience === "patient"
                ? "bg-[#E8F3F1] text-[#0F766E]"
                : "bg-sky-100 text-[#2E37A4]"
            }`}
          >
            <Sparkles className="size-3" />
            {audience === "patient" ? "What Doctor Advised" : "Consultation MOM"}
          </span>
          {durationSec != null && durationSec > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500 bg-white border border-slate-200 rounded-full px-2 py-0.5">
              <Clock className="size-2.5" /> {formatDurationLabel(durationSec)}
            </span>
          )}
          {audience === "patient" && (doctorName || clinicName) && (
            <span className="text-xs font-semibold text-slate-600">
              {doctorName || "Attending Doctor"}
              {clinicName ? ` · ${clinicName}` : ""}
              {occurredAt
                ? ` · ${new Date(occurredAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                : ""}
            </span>
          )}
        </div>

        {audience === "clinician" && onToggleShare && mom && (
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(shareWithPatient)}
            disabled={togglingShare}
            onClick={() => void onToggleShare(!shareWithPatient)}
            title="Toggle whether the crisp MOM advice summary is visible in the Patient Portal"
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              shareWithPatient
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {shareWithPatient ? <Eye className="size-3 text-emerald-600" /> : <EyeOff className="size-3 text-slate-400" />}
            <span>Patient Portal MOM</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                shareWithPatient ? "bg-emerald-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block size-3 transform rounded-full bg-white shadow-xs transition-transform ${
                  shareWithPatient ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
            <span className={shareWithPatient ? "text-emerald-700" : "text-slate-500"}>
              {togglingShare ? "…" : shareWithPatient ? "ON" : "OFF"}
            </span>
          </button>
        )}
      </div>

      {mom && (
        <div className="space-y-1.5">
          <p className="font-bold text-slate-900">{mom.chief_complaint}</p>
          <p className="text-xs leading-relaxed text-slate-700">{mom.clinical_reasoning}</p>

          {mom.verbal_advice_lifestyle.length > 0 && (
            <div className="pt-0.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-0.5">
                Advice &amp; Lifestyle
              </span>
              <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-700">
                {mom.verbal_advice_lifestyle.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {mom.warning_signs_explained.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-900">
              <span className="inline-flex items-center gap-1 font-bold text-amber-800 mr-1.5">
                <AlertTriangle className="size-3" /> Warning signs:
              </span>
              {mom.warning_signs_explained.join(" · ")}
            </div>
          )}

          {mom.recommended_tests && mom.recommended_tests.length > 0 && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1.5 text-xs text-teal-950 space-y-1">
              <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-teal-900">
                <FlaskConical className="size-3" /> Pre-Visit Tests Advised
              </span>
              <ul className="list-disc pl-4 space-y-0.5">
                {mom.recommended_tests.map((test, idx) => (
                  <li key={idx}>
                    <b>{test.test_name}</b>
                    {test.prep_note ? ` — ${test.prep_note}` : ""}
                    {test.prep_days_before_visit > 0
                      ? ` (complete ~${test.prep_days_before_visit}d before review)`
                      : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {mom.vitals_to_monitor && mom.vitals_to_monitor.length > 0 && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs text-indigo-950">
              <span className="inline-flex items-center gap-1 font-bold text-indigo-900 mr-1.5">
                <Activity className="size-3" /> Track in Care Pass:
              </span>
              {mom.vitals_to_monitor.join(" · ")}
            </div>
          )}

          {mom.sos_condition && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-xs text-rose-900">
              <span className="inline-flex items-center gap-1 font-bold text-rose-800 mr-1.5">
                <ShieldAlert className="size-3" /> Urgent SOS Rule:
              </span>
              {mom.sos_condition}
            </div>
          )}

          {mom.follow_up_plan && (
            <p className="text-xs text-slate-700">
              <b className="text-slate-900">Next Review:</b> {mom.follow_up_plan}
            </p>
          )}
        </div>
      )}

      {audience === "clinician" && transcriptText && (
        <div className="border-t border-sky-200/70 pt-2">
          <button
            type="button"
            onClick={() => setShowTranscript((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E37A4] hover:underline cursor-pointer"
          >
            <FileText className="size-3.5" />
            {showTranscript ? "Hide Full Conversation Transcript" : "View Full Conversation Transcript"}
            {showTranscript ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>

          {showTranscript && (
            <div className="mt-2 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-700 font-mono">
              {transcriptText}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
