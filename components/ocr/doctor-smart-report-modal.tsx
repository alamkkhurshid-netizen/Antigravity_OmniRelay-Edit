"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { LabParameterItem, LabSeverityTier, ParsedDocumentSummary } from "@/lib/ocr/types";
import { Organ3DBadge } from "./report-3d-icons";

type TrendPoint = { value: number; date: string };

function renderSparkline(points: TrendPoint[], p: LabParameterItem) {
  if (points.length < 2) {
    return (
      <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
        New · first report (trend starts on 2nd upload)
      </span>
    );
  }
  const vals = points.map((pt) => pt.value);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (typeof p.ref_low === "number") min = Math.min(min, p.ref_low);
  if (typeof p.ref_high === "number") max = Math.max(max, p.ref_high);
  const pad = (max - min) * 0.15 || 1;
  min -= pad;
  max += pad;
  const w = 108;
  const h = 30;
  const coords = vals.map((v, i) => {
    const x = 4 + (i * (w - 8)) / (vals.length - 1);
    const y = 4 + (1 - (v - min) / (max - min)) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const prev = vals[vals.length - 2];
  const curr = vals[vals.length - 1];
  const diff = curr - prev;
  const rel = prev !== 0 ? Math.abs(diff / prev) : 0;
  let label: "Stable" | "Improving" | "Worsening" = "Stable";
  if (rel >= 0.03 && prev !== 0) {
    if (p.status === "normal") {
      label = "Stable";
    } else {
      const low = p.ref_low;
      const high = p.ref_high;
      if (low != null && high != null) {
        const mid = (low + high) / 2;
        const distPrev = Math.abs(prev - mid);
        const distCurr = Math.abs(curr - mid);
        label = distCurr < distPrev ? "Improving" : distCurr > distPrev ? "Worsening" : "Stable";
      } else if (high != null) {
        label = curr < prev ? "Improving" : "Worsening";
      } else if (low != null) {
        label = curr > prev ? "Improving" : "Worsening";
      } else {
        label = "Worsening";
      }
    }
  }
  const stroke = label === "Worsening" ? "#c92a1a" : "#0b6b62";

  return (
    <div className="mt-1.5 flex items-center gap-2">
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`Trend ${vals.join(" to ")}`}>
        <polyline fill="none" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" points={coords.join(" ")} />
      </svg>
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
        label === "Worsening" ? "bg-rose-100 text-rose-800" : label === "Improving" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
      }`}>
        {label} ({points.length} reports)
      </span>
    </div>
  );
}

export function DoctorSmartReportModal(props: {
  open: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  patientName?: string;
  patientMeta?: string;
  originalFileUrl?: string | null;
  summary: ParsedDocumentSummary;
  onSynced?: (info: { reviewed_by?: string; pushed_message?: string | null }) => void;
}) {
  if (!props.open || !props.summary.lab) return null;
  return <DoctorSmartReportModalInner key={props.documentId} {...props} />;
}

function DoctorSmartReportModalInner({
  open,
  onClose,
  documentId,
  documentTitle,
  patientName,
  patientMeta,
  originalFileUrl,
  summary,
  onSynced,
}: {
  open: boolean;
  onClose: () => void;
  documentId: string;
  documentTitle: string;
  patientName?: string;
  patientMeta?: string;
  originalFileUrl?: string | null;
  summary: ParsedDocumentSummary;
  onSynced?: (info: { reviewed_by?: string; pushed_message?: string | null }) => void;
}) {
  const lab = summary.lab;
  const [density, setDensity] = useState<"opd" | "review">("review");
  const [filter, setFilter] = useState<"all" | "out" | "critical">("all");
  const [query, setQuery] = useState("");
  const [showTrends, setShowTrends] = useState(true);
  const [trendSeries, setTrendSeries] = useState<Record<string, TrendPoint[]>>({});
  const [activeSheet, setActiveSheet] = useState<null | "note" | "message" | "repeat" | "followup">(null);
  const [noteText, setNoteText] = useState("");
  const [msgText, setMsgText] = useState(
    lab?.pre_draft_patient_message ||
      "I reviewed your latest lab report. Please don't change any medicines on your own — book a short review visit this week so we can discuss together."
  );
  const [repeatTests, setRepeatTests] = useState<string[]>(
    lab?.pattern_clusters?.[0]?.missing_expected_tests?.slice(0, 3) ?? ["Urine routine & microscopy", "Creatinine + eGFR"]
  );
  const [followUpWin, setFollowUpWin] = useState("1 week");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const params = useMemo(() => lab?.parameters ?? [], [lab?.parameters]);

  const counts = useMemo(() => {
    const c = { critical: 0, attention: 0, borderline: 0, normal: 0 };
    for (const p of params) {
      const t: LabSeverityTier = p.severity_tier ?? (p.status === "critical" ? "critical" : p.status === "normal" ? "normal" : "attention");
      c[t] += 1;
    }
    return c;
  }, [params]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, LabParameterItem[]>();
    for (const p of params) {
      const tier = p.severity_tier ?? (p.status === "normal" ? "normal" : "attention");
      if (filter === "critical" && tier !== "critical") continue;
      if (filter === "out" && tier === "normal") continue;
      if (q && !p.name.toLowerCase().includes(q)) continue;
      const g = p.system_group ?? "other";
      const arr = map.get(g) ?? [];
      arr.push(p);
      map.set(g, arr);
    }
    return Array.from(map.entries());
  }, [params, filter, query]);

  useEffect(() => {
    if (!open || !documentId) return;
    let cancelled = false;
    fetch(`/api/patients/documents/trends?documentId=${encodeURIComponent(documentId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { series?: Record<string, TrendPoint[]> } | null) => {
        if (!cancelled && json?.series) setTrendSeries(json.series);
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [open, documentId]);

  if (!open || !lab) return null;

  const notify = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(""), 3200);
  };

  async function callReviewApi(payload: Record<string, unknown>, successMsg: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/patients/documents/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, ...payload }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        reviewed_by?: string;
        pushed_message?: string | null;
      };
      if (!res.ok) throw new Error(json.error || "Could not sync review action.");
      setActiveSheet(null);
      notify(successMsg);
      onSynced?.({ reviewed_by: json.reviewed_by, pushed_message: json.pushed_message });
    } catch (err) {
      notify(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  const tierPill = (tier: LabSeverityTier) => {
    if (tier === "critical") return "bg-[#fdecea] text-[#a81c10] border-[#f3c1ba]";
    if (tier === "attention") return "bg-[#fdf0dd] text-[#9a4a06] border-[#f0d3a8]";
    if (tier === "borderline") return "bg-[#faf3d3] text-[#75610a] border-[#e7d98f]";
    return "bg-[#e6f3f0] text-[#0b6b62] border-[#b7ddd5]";
  };

  const rangeBar = (p: LabParameterItem) => {
    const low = p.ref_low;
    const high = p.ref_high;
    const num = p.value_numeric;
    if (num === null || (low === null && high === null)) return null;
    const minS = typeof low === "number" ? Math.min(low * 0.4, num * 0.7) : 0;
    const maxS = typeof high === "number" ? Math.max(high * 1.5, num * 1.15) : num * 1.4;
    const pct = (v: number) => Math.max(0, Math.min(100, ((v - minS) / Math.max(0.01, maxS - minS)) * 100));
    const bL = typeof low === "number" ? pct(low) : 0;
    const bR = typeof high === "number" ? pct(high) : 100;
    const tier = p.severity_tier ?? "normal";
    const dotCol = tier === "critical" ? "#c92a1a" : tier === "attention" ? "#e08a1e" : tier === "borderline" ? "#d9bc2e" : "#15957f";
    return (
      <div className="mt-2">
        <div className="relative h-2 rounded-full bg-slate-100 border border-slate-200">
          <div className="absolute top-0 bottom-0 rounded-full bg-teal-500/40" style={{ left: `${bL}%`, width: `${Math.max(4, bR - bL)}%` }} />
          <div className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${pct(num)}%`, background: dotCol }} />
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-mono text-slate-400">
          <span>{p.reference_range}</span>
          {p.delta_from_previous && <span className="text-teal-700 font-semibold">{p.delta_from_previous}</span>}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#e9f0ef] text-[#12262e] overflow-y-auto pb-24">
      <div className="mx-auto w-full max-w-5xl p-3 sm:p-5 space-y-4">
        {/* Patient Context Header */}
        <header className="rounded-2xl bg-gradient-to-r from-[#08222c] via-[#07332f] to-[#074f49] p-4 sm:p-5 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-200/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              Synthycon · Doctor Report View
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="size-4" /> Close
            </button>
          </div>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-bold">
            {patientName || "Patient"} <span className="text-teal-300 font-semibold text-base">{patientMeta || ""}</span>
          </h2>
          <p className="mt-1 text-xs text-teal-100">
            {documentTitle} {lab.lab_name ? `· ${lab.lab_name}` : ""} {lab.report_date ? `· ${lab.report_date}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {originalFileUrl && (
              <a
                href={originalFileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#07332f] shadow-sm"
              >
                <Organ3DBadge group="pdf" size={20} /> View Original PDF
              </a>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              One-Page Print
            </button>
          </div>
        </header>

        {/* OPD vs Review Density Toggle */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setDensity("opd")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${density === "opd" ? "bg-[#074f49] text-white" : "text-slate-600"}`}
            >
              OPD Mode (3-min screen)
            </button>
            <button
              type="button"
              onClick={() => setDensity("review")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer ${density === "review" ? "bg-[#074f49] text-white" : "text-slate-600"}`}
            >
              Review Mode (Full detail)
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowTrends((t) => !t)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${showTrends ? "border-[#074f49] bg-[#e2f1ee] text-[#074f49]" : "border-slate-200 bg-white text-slate-600"}`}
          >
            {showTrends ? "✓ Auto-Trends On" : "Auto-Trends Off"}
          </button>
          <span className="text-xs text-slate-600">Visible only to booked doctor &amp; clinic CRM · Patient Care Pass synced</span>
        </div>

        {/* AI Summary + Counts */}
        {density === "review" && (
          <section className="grid gap-3 md:grid-cols-[1.8fr_1fr]">
            <div className="rounded-2xl border border-slate-200 border-l-4 border-l-[#0b6b62] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#074f49]">AI Clinical Summary</span>
                <span className="rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-[11px] text-slate-500">Verify against original</span>
              </div>
              <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800">{lab.clinician_digest}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callReviewApi(
                      { action: "verify_and_send", message: msgText },
                      "Calm summary verified & sent directly to Patient Care Pass!"
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#074f49] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#053b36] cursor-pointer disabled:opacity-50"
                >
                  <Organ3DBadge group="doctor" size={18} />
                  Send Calm Summary to Patient Care Pass
                </button>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Out of Range at a Glance</h3>
              <div className="mt-2.5 space-y-1.5 text-xs font-semibold">
                <button type="button" onClick={() => setFilter("critical")} className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 hover:bg-slate-100 cursor-pointer">
                  <span>Critical — review first</span><span className="font-mono">{counts.critical}</span>
                </button>
                <button type="button" onClick={() => setFilter("out")} className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 hover:bg-slate-100 cursor-pointer">
                  <span>Attention / Borderline</span><span className="font-mono">{counts.attention + counts.borderline}</span>
                </button>
                <button type="button" onClick={() => setFilter("all")} className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 hover:bg-slate-100 cursor-pointer">
                  <span>Normal — quiet</span><span className="font-mono">{counts.normal}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* First Look Top-4 Cards */}
        {(lab.first_look_top4?.length ?? 0) > 0 && (
          <section>
            <h3 className="text-base font-bold text-slate-900">First Look (Ranked Priorities)</h3>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {lab.first_look_top4!.map((item, idx) => {
                const matched = params.find((p) => p.key === item.key);
                return (
                  <div key={item.key} className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-3.5 shadow-xs ${item.severity_tier === "critical" ? "border-t-red-600" : "border-t-amber-500"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Organ3DBadge group={item.system_group} size={24} />
                        <span className="text-xs font-bold truncate">#{idx + 1} {item.name}</span>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${tierPill(item.severity_tier)}`}>
                        {item.severity_tier}
                      </span>
                    </div>
                    <div className="mt-2 font-mono text-xl font-bold text-slate-900">{item.value_display}</div>
                    {matched && rangeBar(matched)}
                    {showTrends && matched && renderSparkline(trendSeries[matched.key] ?? [], matched)}
                    <div className="mt-2 rounded-lg bg-[#e2f1ee] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#074f49]">
                      {item.why}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Pattern Clusters */}
        {(lab.pattern_clusters?.length ?? 0) > 0 && (
          <section className="grid gap-3 md:grid-cols-2">
            {lab.pattern_clusters!.map((cl) => (
              <div key={cl.title} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-[#e2f1ee]/60 p-4 shadow-xs">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#074f49]">AI-Suggested Pattern · Needs Clinical Correlation</span>
                <h4 className="mt-1 text-sm font-bold text-slate-900">{cl.title}</h4>
                {density === "review" && <p className="mt-1 text-xs text-slate-600">{cl.summary}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {cl.supporting.map((s) => (
                    <span key={s} className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold">{s}</span>
                  ))}
                </div>
                {cl.missing_expected_tests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRepeatTests(cl.missing_expected_tests);
                      setActiveSheet("repeat");
                    }}
                    className="mt-2.5 text-xs font-bold text-[#074f49] hover:underline cursor-pointer"
                  >
                    + Add missing tests ({cl.missing_expected_tests.join(", ")}) →
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Full System Parameters */}
        {density === "review" && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search parameters (e.g. creatinine, HbA1c)..."
                className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs"
              />
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
                {(["all", "out", "critical"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${filter === f ? "bg-[#0d2b35] text-white" : "text-slate-600"}`}
                  >
                    {f === "all" ? "All" : f === "out" ? "Out of range" : "Critical"}
                  </button>
                ))}
              </div>
            </div>

            {grouped.map(([groupKey, items]) => (
              <div key={groupKey} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center gap-2 border-b border-slate-200 bg-[#f4f8f7] px-4 py-2.5">
                  <Organ3DBadge group={groupKey as LabParameterItem["system_group"] & string} size={22} />
                  <h4 className="text-sm font-bold capitalize text-slate-900">{groupKey}</h4>
                  <span className="ml-auto text-xs font-semibold text-slate-500">{items.length} markers</span>
                </div>
                {items.map((p) => (
                  <div key={p.key} className="grid gap-2 border-b border-slate-100 px-4 py-3 last:border-b-0 sm:grid-cols-[1.2fr_.7fr_1.1fr] sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        <span>{p.name}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${tierPill(p.severity_tier ?? "normal")}`}>
                          {p.severity_tier ?? "normal"}
                        </span>
                        {p.intra_normal_delta_flag && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">≥20% shift</span>
                        )}
                      </div>
                      {p.patient_note && <p className="mt-0.5 text-[11px] text-slate-500">{p.patient_note}</p>}
                    </div>
                    <div className="font-mono text-base font-bold text-slate-900">{p.value_display}</div>
                    <div>
                      {rangeBar(p)}
                      {showTrends && p.severity_tier !== "normal" && renderSparkline(trendSeries[p.key] ?? [], p)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </section>
        )}
      </div>

      {/* Sticky 5-Button Doctor Bottom Action Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-[92] border-t border-slate-200 bg-white/95 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        <div className="mx-auto grid max-w-5xl grid-cols-5 gap-2">
          <button type="button" onClick={() => setActiveSheet("note")} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-[#f4f8f7] py-2 text-[11px] font-bold text-slate-800 cursor-pointer">
            <Organ3DBadge group="rx" size={20} /> Add Note
          </button>
          <button type="button" onClick={() => setActiveSheet("message")} className="flex flex-col items-center gap-1 rounded-xl bg-[#074f49] py-2 text-[11px] font-bold text-white cursor-pointer">
            <Organ3DBadge group="doctor" size={20} /> Verify &amp; Message
          </button>
          <button type="button" onClick={() => setActiveSheet("repeat")} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-[#f4f8f7] py-2 text-[11px] font-bold text-slate-800 cursor-pointer">
            <Organ3DBadge group="kidney" size={20} /> Repeat Test
          </button>
          <button type="button" onClick={() => setActiveSheet("followup")} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-[#f4f8f7] py-2 text-[11px] font-bold text-slate-800 cursor-pointer">
            <Organ3DBadge group="lifestyle" size={20} /> Set Follow-Up
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(lab.clinician_digest);
              notify("Clinical summary copied for WhatsApp / referral!");
            }}
            className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-[#f4f8f7] py-2 text-[11px] font-bold text-slate-800 cursor-pointer"
          >
            <Organ3DBadge group="other" size={20} /> Share Summary
          </button>
        </div>
      </nav>

      {/* Action Sheets */}
      {activeSheet && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold text-slate-900">
                {activeSheet === "note" && "Add Clinical Note"}
                {activeSheet === "message" && "Verify & Message Patient (Care Pass)"}
                {activeSheet === "repeat" && "Order Repeat Lab Tests"}
                {activeSheet === "followup" && "Set Follow-Up Window"}
              </h4>
              <button type="button" onClick={() => setActiveSheet(null)} className="rounded-full p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="size-4" />
              </button>
            </div>

            {activeSheet === "note" && (
              <>
                <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)} rows={4} placeholder="Clinical note for this report..." className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
                <button type="button" disabled={busy || !noteText.trim()} onClick={() => void callReviewApi({ action: "add_note", note: noteText }, "Clinical note saved & synced!")} className="w-full rounded-xl bg-[#074f49] py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
                  Save Note
                </button>
              </>
            )}

            {activeSheet === "message" && (
              <>
                <textarea value={msgText} onChange={(e) => setMsgText(e.target.value)} rows={4} className="w-full rounded-xl border border-slate-200 p-3 text-sm" />
                <button type="button" disabled={busy || !msgText.trim()} onClick={() => void callReviewApi({ action: "verify_and_send", message: msgText }, "Verified & sent directly to Patient Care Pass!")} className="w-full rounded-xl bg-[#074f49] py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
                  ✓ Verify &amp; Send to Care Pass
                </button>
              </>
            )}

            {activeSheet === "repeat" && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {["Urine routine & microscopy", "Creatinine + eGFR", "CBC", "HbA1c", "Lipid profile", "Iron studies", "TSH"].map((t) => {
                    const on = repeatTests.includes(t);
                    return (
                      <button key={t} type="button" onClick={() => setRepeatTests((prev) => on ? prev.filter((x) => x !== t) : [...prev, t])} className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${on ? "bg-[#074f49] text-white border-[#074f49]" : "bg-slate-50 text-slate-700 border-slate-200"}`}>
                        {t}
                      </button>
                    );
                  })}
                </div>
                <button type="button" disabled={busy || repeatTests.length === 0} onClick={() => void callReviewApi({ action: "order_repeat", tests: repeatTests }, "Repeat test checklist sent to Patient Care Pass & CRM!")} className="w-full rounded-xl bg-[#074f49] py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
                  Send Repeat Test Slip to Care Pass
                </button>
              </>
            )}

            {activeSheet === "followup" && (
              <>
                <div className="flex flex-wrap gap-2">
                  {["3 days", "1 week", "2 weeks", "1 month", "3 months"].map((w) => (
                    <button key={w} type="button" onClick={() => setFollowUpWin(w)} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${followUpWin === w ? "bg-[#074f49] text-white border-[#074f49]" : "bg-slate-50 text-slate-700 border-slate-200"}`}>
                      {w}
                    </button>
                  ))}
                </div>
                <button type="button" disabled={busy} onClick={() => void callReviewApi({ action: "set_followup", followUpLabel: followUpWin }, `Follow-up (${followUpWin}) synced to Care Pass!`)} className="w-full rounded-xl bg-[#074f49] py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
                  Confirm Follow-Up
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-[99] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
