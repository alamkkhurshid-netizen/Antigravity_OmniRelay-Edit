"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileBarChart2,
  Globe,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PeriodReportPayload } from "@/lib/reports/period-summary";

interface ReportsHubClientProps {
  organizationName: string;
  initialWeekly: PeriodReportPayload | null;
  initialMonthly: PeriodReportPayload | null;
  initialQuarterly: PeriodReportPayload | null;
}

function formatInrFromPaise(paise: number): string {
  return `₹${Math.round((paise || 0) / 100).toLocaleString("en-IN")}`;
}

export function ReportsHubClient({
  organizationName,
  initialWeekly,
  initialMonthly,
  initialQuarterly,
}: ReportsHubClientProps) {
  const [tab, setTab] = useState("weekly");
  const [weekly, setWeekly] = useState<PeriodReportPayload | null>(initialWeekly);
  const [monthly, setMonthly] = useState<PeriodReportPayload | null>(initialMonthly);
  const [quarterly, setQuarterly] = useState<PeriodReportPayload | null>(initialQuarterly);
  const [monthInput, setMonthInput] = useState(() => new Date().toISOString().slice(0, 7));
  const [quarterInput, setQuarterInput] = useState(() => {
    const d = new Date();
    return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
  });
  const [loadingPeriod, setLoadingPeriod] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function refreshReport(kind: "weekly" | "monthly" | "quarterly") {
    setLoadingPeriod(kind);
    setError("");
    try {
      const qs =
        kind === "monthly"
          ? `?month=${encodeURIComponent(monthInput)}`
          : kind === "quarterly"
            ? `?quarter=${encodeURIComponent(quarterInput)}`
            : "";
      const res = await fetch(`/api/reports/${kind}-summary${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Could not refresh ${kind} report.`);
      if (kind === "weekly") setWeekly(data as PeriodReportPayload);
      if (kind === "monthly") setMonthly(data as PeriodReportPayload);
      if (kind === "quarterly") setQuarterly(data as PeriodReportPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report.");
    } finally {
      setLoadingPeriod(null);
    }
  }

  function copyWhatsAppSummary(payload: PeriodReportPayload) {
    const m = payload.metrics;
    const text = [
      `*${organizationName} — ${m.month}*`,
      `Visits: ${m.funnel.completed} completed / ${m.funnel.booked} booked (${m.funnel.completionRate}% completion, ${m.funnel.noShowRate}% no-show)`,
      `Revenue: ${formatInrFromPaise(m.financials.grossRevenuePaise)} gross (${formatInrFromPaise(m.financials.onlineRevenuePaise)} online)`,
      `Automation: ${m.automation.dispatched} reminders sent (~${m.automation.staffHoursSaved} staff hrs saved)`,
      payload.geoAeo.latestAudit
        ? `GEO/AEO AI Mention Share: ${payload.geoAeo.latestAudit.overallMentionRate}% (Readiness ${payload.geoAeo.latestAudit.readinessScore}/100)`
        : "GEO/AEO Audit: Not yet run",
      `Reviews: ${payload.geoAeo.reviewInvitesSent} invites, ${payload.geoAeo.reviewGoogleTaps} Google taps, ${payload.geoAeo.qrScans} QR scans`,
    ].join("\n");
    void navigator.clipboard.writeText(text);
    setCopiedKey(payload.granularity);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  function renderReportView(
    payload: PeriodReportPayload | null,
    kind: "weekly" | "monthly" | "quarterly",
    htmlHref: string
  ) {
    if (!payload) {
      return (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Report data could not be loaded for this period.{" "}
          <button
            type="button"
            onClick={() => void refreshReport(kind)}
            className="font-semibold text-[#2E37A4] underline cursor-pointer"
          >
            Retry now
          </button>
        </div>
      );
    }

    const m = payload.metrics;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#2E37A4]">
              <FileBarChart2 className="size-3.5" /> {kind} executive brief
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900">{payload.periodLabel}</h2>
            <p className="text-xs text-slate-500">
              Live verified metrics across visits, collections, WhatsApp automation, and GEO/AEO visibility.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {kind === "monthly" && (
              <input
                type="month"
                value={monthInput}
                onChange={(e) => setMonthInput(e.target.value)}
                aria-label="Select month"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              />
            )}
            {kind === "quarterly" && (
              <select
                value={quarterInput}
                onChange={(e) => setQuarterInput(e.target.value)}
                aria-label="Select quarter"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                {["2026-Q4", "2026-Q3", "2026-Q2", "2026-Q1", "2027-Q1"].map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void refreshReport(kind)}
              disabled={loadingPeriod === kind}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {loadingPeriod === kind ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
              Refresh
            </button>
            <button
              type="button"
              onClick={() => copyWhatsAppSummary(payload)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copiedKey === kind ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              {copiedKey === kind ? "Copied!" : "Copy Director Summary"}
            </button>
            <a
              href={htmlHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E37A4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#232a82]"
            >
              <Printer className="size-3.5" />
              Print / Export Report
            </a>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed Visits</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {m.funnel.completed}{" "}
              <span className="text-xs font-medium text-slate-500">/ {m.funnel.booked} booked ({m.funnel.completionRate}%)</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">No-show rate: {m.funnel.noShowRate}%</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Verified Collections</span>
            <p className="mt-1 text-2xl font-bold text-[#0F766E]">
              {formatInrFromPaise(m.financials.grossRevenuePaise)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Online / Prepaid: {formatInrFromPaise(m.financials.onlineRevenuePaise)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">WhatsApp Automation</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">{m.automation.dispatched} sent</p>
            <p className="mt-1 text-xs text-slate-500">
              {m.automation.deliveryRate}% delivery · ~{m.automation.staffHoursSaved} staff hrs saved
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">AI Visibility &amp; Reviews</span>
            <p className="mt-1 text-2xl font-bold text-[#2E37A4]">
              {payload.geoAeo.latestAudit ? `${payload.geoAeo.latestAudit.overallMentionRate}%` : "No Scan"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {payload.geoAeo.reviewGoogleTaps} Google taps · {payload.geoAeo.qrScans} QR scans
            </p>
          </div>
        </div>

        {/* Highlights + Recommendations */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Key Outcomes</h3>
            <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
              {m.topAchievements.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Operational Recommendations</h3>
            {m.operationalRecommendations.length === 0 ? (
              <p className="text-xs text-slate-500">All operational health thresholds look strong for this period.</p>
            ) : (
              <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                {m.operationalRecommendations.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2E37A4]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Patient Experience & Doctor Observations */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Patient Experience &amp; Doctor Observations (Day+1 Reach)</h3>
              <p className="text-xs text-slate-500">
                Combined Maya Voice + Interactive WhatsApp check-ins · Sentiment-gated Google Reviews &amp; private operational issues
              </p>
            </div>
            {m.experienceAnalytics && m.experienceAnalytics.totalTouched > 0 && (
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
                {m.experienceAnalytics.positivePct}% Positive · {m.experienceAnalytics.negativePct}% Flagged ({m.experienceAnalytics.totalTouched} touched)
              </span>
            )}
          </div>

          {!m.experienceAnalytics || m.experienceAnalytics.totalTouched === 0 ? (
            <p className="text-xs text-slate-500">No Day+1 patient feedback recorded in this window yet.</p>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">Voice / WhatsApp Mix</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {m.experienceAnalytics.channelBreakdown.voice} Voice · {m.experienceAnalytics.channelBreakdown.whatsapp} WA
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">Google Reviews Asked</span>
                  <p className="mt-0.5 font-bold text-emerald-700">
                    {m.experienceAnalytics.googleReviewsSent} sent ({m.experienceAnalytics.googleReviewsClicked} taps)
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">Avg Inferred Rating</span>
                  <p className="mt-0.5 font-bold text-slate-900">
                    {m.experienceAnalytics.avgRating !== null ? `${m.experienceAnalytics.avgRating} / 5` : "N/A"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <span className="text-slate-500">Top Complaint Area</span>
                  <p className="mt-0.5 font-bold text-rose-700 capitalize">
                    {m.experienceAnalytics.topCategoryIssues[0]
                      ? `${m.experienceAnalytics.topCategoryIssues[0].tag.replace(/_/g, " ")} (${m.experienceAnalytics.topCategoryIssues[0].count})`
                      : "None flagged"}
                  </p>
                </div>
              </div>

              {m.experienceAnalytics.doctorScorecards.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 pr-4 font-semibold">Doctor / Team</th>
                        <th className="py-2 pr-4 font-semibold">Touched</th>
                        <th className="py-2 pr-4 font-semibold">Positive %</th>
                        <th className="py-2 pr-4 font-semibold">Flagged %</th>
                        <th className="py-2 font-semibold">Key Patient Observation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.experienceAnalytics.doctorScorecards.map((d) => (
                        <tr key={d.doctorName} className="border-b border-slate-100">
                          <td className="py-2 pr-4 font-semibold text-slate-900">{d.doctorName}</td>
                          <td className="py-2 pr-4">{d.totalResponses}</td>
                          <td className="py-2 pr-4 text-emerald-700 font-semibold">{d.positivePct}%</td>
                          <td className="py-2 pr-4 text-rose-700">{d.negativePct}%</td>
                          <td className="py-2 text-slate-600">{d.topPraiseOrIssue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-[#2E37A4]">
            REPORTS &amp; EXECUTIVE UPDATES
          </span>
          <h1 className="mt-2 text-xl font-bold text-slate-900">
            Weekly, Monthly &amp; Quarterly Clinic Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hospital director reviews combining OPD performance, revenue collections, GEO/AEO visibility, and scheduled automated updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/reviews?tab=geo"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Globe className="size-3.5 text-[#0F766E]" />
            Open GEO &amp; AEO Radar
          </Link>
          <Link
            href="/app/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2E37A4] hover:bg-indigo-50"
          >
            Live Analytics
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab} className="space-y-5">
        <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1">
          <TabsTrigger value="weekly" className="text-xs sm:text-sm font-semibold">Weekly Brief</TabsTrigger>
          <TabsTrigger value="monthly" className="text-xs sm:text-sm font-semibold">Monthly Executive</TabsTrigger>
          <TabsTrigger value="quarterly" className="text-xs sm:text-sm font-semibold">Quarterly Review</TabsTrigger>
          <TabsTrigger value="history" className="text-xs sm:text-sm font-semibold">Scheduled &amp; AI Audit History</TabsTrigger>
        </TabsList>

        <TabsContent value="weekly">
          {renderReportView(weekly, "weekly", "/api/reports/weekly-summary?format=html")}
        </TabsContent>

        <TabsContent value="monthly">
          {renderReportView(
            monthly,
            "monthly",
            `/api/reports/monthly-summary?format=html&month=${encodeURIComponent(monthInput)}`
          )}
        </TabsContent>

        <TabsContent value="quarterly">
          {renderReportView(
            quarterly,
            "quarterly",
            `/api/reports/quarterly-summary?format=html&quarter=${encodeURIComponent(quarterInput)}`
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-[#2E37A4]" />
              <h2 className="text-base font-bold text-slate-900">Automated Update Cadence</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <strong className="text-sm text-slate-900">Daily 8:00 AM IST</strong>
                <p className="text-slate-600">Doctor shift &amp; OPD roster briefings dispatched via WhatsApp &amp; Email.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <strong className="text-sm text-slate-900">Weekly AI Radar + Brief</strong>
                <p className="text-slate-600">Multi-engine ChatGPT/Gemini/Perplexity prompt checks, fact-drift diffs, and funnel recap.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <strong className="text-sm text-slate-900">Monthly &amp; Quarterly Director Deck</strong>
                <p className="text-slate-600">Full revenue attribution, review velocity, and print-ready executive summary.</p>
              </div>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Globe className="size-4 text-[#0F766E]" />
                  <h3 className="text-sm font-bold text-slate-900">AI Visibility Radar History</h3>
                </div>
                <Link href="/app/reviews?tab=geo" className="text-xs font-semibold text-[#2E37A4] hover:underline">
                  Run New Audit →
                </Link>
              </div>
              {!(weekly?.geoAeo.recentAudits.length) ? (
                <p className="text-xs text-slate-500">No AI visibility audits recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {weekly.geoAeo.recentAudits.map((audit) => (
                    <div key={audit.id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <strong className="text-slate-900">{audit.overall_mention_rate}% Mention Share</strong>
                        <p className="text-slate-500">
                          Readiness {audit.readiness_score}/100 · {new Date(audit.created_at).toLocaleDateString("en-IN")}
                        </p>
                      </div>
                      <a
                        href={`/audit/ai/${audit.share_code}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
                      >
                        {audit.share_code} <ExternalLink className="size-3" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="size-4 text-[#2E37A4]" />
                  <h3 className="text-sm font-bold text-slate-900">Google Maps Geo-Grid Scans</h3>
                </div>
                <Link href="/app/reviews?tab=grid" className="text-xs font-semibold text-[#2E37A4] hover:underline">
                  Open Geo-Grid →
                </Link>
              </div>
              {!(weekly?.geoAeo.recentGeoGridScans.length) ? (
                <p className="text-xs text-slate-500">No Maps geo-grid scans recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {weekly.geoAeo.recentGeoGridScans.map((scan) => (
                    <div key={scan.id} className="flex items-center justify-between py-2.5 text-xs">
                      <div>
                        <strong className="text-slate-900">{scan.keyword}</strong>
                        <p className="text-slate-500">
                          Top-3 Share: {scan.top3_share}% · SoLV: {scan.solv_score}%
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Calendar className="size-3" />
                        Avg #{scan.avg_rank ?? "—"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
