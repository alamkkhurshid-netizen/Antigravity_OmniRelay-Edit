"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface AuditSummary {
  id: string;
  share_code: string;
  overall_mention_rate: number;
  gemini_score: number | null;
  openai_score: number | null;
  perplexity_score: number | null;
  readiness_score: number;
  summary_text: string | null;
  fact_drift_alerts?: Array<{ engine: string; message: string }>;
  created_at: string;
}

interface GbpReviewRow {
  id: string;
  reviewer_name: string;
  rating: number;
  review_text: string | null;
  ai_reply_draft: string | null;
  reply_text: string | null;
  reply_state: string;
  policy_violation_reason: string | null;
  review_created_at: string;
}

export function AiGrowthRadarPanel({
  locationId,
  section = "all",
}: {
  locationId: string;
  section?: "all" | "radar" | "gbp";
}) {
  const [loading, setLoading] = useState(true);
  const [entitySlug, setEntitySlug] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<{ score: number; checks: Array<{ label: string; passed: boolean; detail: string }> } | null>(null);
  const [audits, setAudits] = useState<AuditSummary[]>([]);
  const [attribution, setAttribution] = useState<Record<string, { bookings: number; revenuePaise: number }>>({});
  const [gbpReviews, setGbpReviews] = useState<GbpReviewRow[]>([]);
  const [gbpConnected, setGbpConnected] = useState(false);

  // Controls
  const [specialtyInput, setSpecialtyInput] = useState("Multi-Specialty Medical & Diagnostic Clinic");
  const [rivalsInput, setRivalsInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // GBP reply edits & local post form
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [postText, setPostText] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = locationId ? `?locationId=${encodeURIComponent(locationId)}` : "";
      const [radarRes, gbpRes] = await Promise.all([
        fetch("/api/reviews/ai-radar", { cache: "no-store" }),
        fetch(`/api/reviews/gbp${qs}`, { cache: "no-store" }),
      ]);
      if (radarRes.ok) {
        const j = await radarRes.json();
        setEntitySlug(j.entitySlug || null);
        setReadiness(j.technicalReadiness || null);
        setAudits(Array.isArray(j.audits) ? j.audits : []);
        setAttribution(j.attribution30d || {});
      }
      if (gbpRes.ok) {
        const g = await gbpRes.json();
        const conns = Array.isArray(g.connections) ? g.connections : [];
        setGbpConnected(conns.some((c: any) => c.api_status === "connected" && Number(c.qpm_limit ?? 0) > 0));
        const revs = Array.isArray(g.reviews) ? (g.reviews as GbpReviewRow[]) : [];
        setGbpReviews(revs);
        const initial: Record<string, string> = {};
        for (const r of revs) {
          initial[r.id] = r.reply_text || r.ai_reply_draft || "";
        }
        setReplyDrafts(initial);
      }
    } finally {
      setLoading(false);
    }
  }, [locationId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAll]);

  async function runRadarAudit() {
    if (busy) return;
    setBusy("audit");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/reviews/ai-radar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "run_audit",
          specialty: specialtyInput.trim(),
          competitors: rivalsInput.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(String(j.error || "Unable to run AI Visibility audit."));
      else {
        setMsg(`Audit completed (${j.audit?.share_code}) · Mention Rate: ${j.report?.overallMentionRate ?? 0}%`);
        await loadAll();
      }
    } finally {
      setBusy(null);
    }
  }

  async function pingIndexNow() {
    if (busy) return;
    setBusy("indexnow");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/reviews/ai-radar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ping_indexnow" }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(String(j.error || "IndexNow ping failed."));
      else {
        setMsg(j.indexnow?.ok ? "✓ Bing / IndexNow pinged for instant AI re-crawl." : `IndexNow note: ${j.indexnow?.skipped || "Ready cleanly when INDEXNOW_KEY is set."}`);
      }
    } finally {
      setBusy(null);
    }
  }

  async function draftReply(reviewId: string, language: "en" | "hi" | "bn") {
    if (busy) return;
    setBusy(`draft-${reviewId}`);
    setErr("");
    try {
      const res = await fetch("/api/reviews/gbp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "draft_reply", reviewId, language }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(String(j.error || "Failed drafting Zero-PHI reply."));
      else if (j.draft) {
        setReplyDrafts((prev) => ({ ...prev, [reviewId]: j.draft }));
      }
    } finally {
      setBusy(null);
    }
  }

  async function submitReply(reviewId: string) {
    if (busy) return;
    setBusy(`submit-${reviewId}`);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/reviews/gbp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_reply",
          reviewId,
          replyText: replyDrafts[reviewId] || "",
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(String(j.error || "Reply blocked."));
      else {
        setMsg(j.apiReady ? "Reply queued to Google GBP (PENDING approval)." : "Zero-PHI reply validated & saved (ready once GBP QPM activates).");
        await loadAll();
      }
    } finally {
      setBusy(null);
    }
  }

  async function createLocalPost(e: React.FormEvent) {
    e.preventDefault();
    if (!postText.trim() || !locationId || busy) return;
    setBusy("post");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/reviews/gbp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_post", locationId, summary: postText.trim(), ctaType: "BOOK" }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(String(j.error || "Could not schedule GBP post."));
      else {
        setPostText("");
        setMsg("✓ Policy-safe Google Update scheduled with tracked BOOK CTA.");
      }
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 animate-pulse">
        <div className="h-4 w-48 rounded bg-slate-200" />
        <div className="h-6 w-80 rounded bg-slate-100" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
        </div>
      </div>
    );
  }

  const latest = audits[0] ?? null;
  const totalAttrBookings = Object.values(attribution).reduce((s, v) => s + v.bookings, 0);
  const showRadar = section === "all" || section === "radar";
  const showGbp = section === "all" || section === "gbp";

  return (
    <div className="space-y-6">
      {/* Module 1 + Module 3: AI Visibility Radar & Entity Layer */}
      {showRadar && <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-teal-700">
              <Globe className="size-3.5" /> GEO / AEO &amp; AI VISIBILITY RADAR
            </span>
            <h3 className="text-base font-bold text-slate-900">
              AI Answer Share, Schema Readiness &amp; Discovery Attribution
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {entitySlug && (
              <>
                <a
                  href={`/clinics/${entitySlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  SSR Clinic Entity Page <ExternalLink className="size-3" />
                </a>
                <a
                  href={`/clinics/${entitySlug}/llms.txt`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  AI Fact Sheet (llms.txt) <ExternalLink className="size-3" />
                </a>
              </>
            )}
            <button
              type="button"
              disabled={busy === "indexnow"}
              onClick={() => void pingIndexNow()}
              className="inline-flex items-center gap-1 rounded-xl border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-teal-100 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`size-3 ${busy === "indexnow" ? "animate-spin" : ""}`} /> Sync IndexNow &amp; Schema
            </button>
          </div>
        </div>

        {msg && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">{msg}</p>}
        {err && <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{err}</p>}

        {/* Readiness + Scorecards + Attribution */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-xs font-bold uppercase text-slate-500">Entity Readiness</span>
            <p className="mt-1 text-2xl font-extrabold text-teal-700">{readiness?.score ?? 0}/100</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-xs font-bold uppercase text-slate-500">AI Mention Share</span>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {latest ? `${latest.overall_mention_rate}%` : "Not Run"}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-xs font-bold uppercase text-slate-500">Tracked AI/Map Bookings</span>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">{totalAttrBookings}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-xs font-bold uppercase text-slate-500">Latest Report</span>
            {latest ? (
              <a
                href={`/audit/ai/${latest.share_code}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"
              >
                {latest.share_code} <ExternalLink className="size-3" />
              </a>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Run your first weekly scan below</p>
            )}
          </div>
        </div>

        {/* Technical GEO & Schema Readiness Scorecard */}
        {Array.isArray(readiness?.checks) && readiness.checks.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Technical GEO &amp; Schema Readiness Scorecard
              </span>
              <span className="text-[11px] font-semibold text-teal-700">
                {readiness.checks.filter((c: any) => c.passed).length} / {readiness.checks.length} Passed
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {readiness.checks.map((chk: any) => (
                <div
                  key={chk.key || chk.label}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                    chk.passed
                      ? "border-emerald-200 bg-white text-slate-700"
                      : "border-amber-200 bg-amber-50/60 text-amber-900"
                  }`}
                >
                  <CheckCircle2
                    className={`size-3.5 mt-0.5 shrink-0 ${chk.passed ? "text-emerald-600" : "text-amber-500"}`}
                  />
                  <div>
                    <div className="font-semibold">{chk.label}</div>
                    {!chk.passed && (chk.detail || chk.fix) && (
                      <div className="text-[11px] text-amber-800">{chk.detail || chk.fix}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Weekly Radar Trigger Form */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <input
            value={specialtyInput}
            onChange={(e) => setSpecialtyInput(e.target.value)}
            placeholder="Primary Specialty (e.g. IVF & Fertility)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            value={rivalsInput}
            onChange={(e) => setRivalsInput(e.target.value)}
            placeholder="Top 3 Competitors (comma-separated)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={busy === "audit"}
            onClick={() => void runRadarAudit()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {busy === "audit" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            Run AI Visibility Radar
          </button>
        </div>

        {/* Module 4: Discovery Attribution Breakdown */}
        {totalAttrBookings > 0 && (
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <TrendingUp className="size-3.5 text-teal-700" /> 30-Day Discovery Channel Attribution
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(attribution).map(([channel, stats]) => (
                <span key={channel} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                  <strong>{channel.replaceAll("_", " ")}:</strong> {stats.bookings} booking(s)
                  {stats.revenuePaise > 0 ? ` · ₹${Math.round(stats.revenuePaise / 100).toLocaleString("en-IN")}` : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>}

      {/* Module 2: GBP Zero-PHI AI Reply Inbox & Local Posts */}
      {showGbp && <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-teal-700">
              <MessageSquare className="size-3.5" /> GOOGLE BUSINESS PROFILE REPLY INBOX &amp; POSTS
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Zero-PHI Multilingual Reply Guardrail (EN / HI / BN)
            </h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
              gbpConnected ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
            }`}
          >
            {gbpConnected ? "GBP API Approved (Live Sync)" : "GBP API Pending Approval (0 QPM) · Guardrail Ready"}
          </span>
        </div>

        {gbpReviews.length === 0 ? (
          <p className="text-xs text-slate-500">
            No synced Google Business Profile reviews yet. Incoming reviews from GBP Pub/Sub or OAuth sync appear here with Zero-PHI English/Hindi/Bengali reply drafts and <code>PENDING / APPROVED / REJECTED</code> status tracking.
          </p>
        ) : (
          <div className="space-y-3">
            {gbpReviews.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-slate-900">{rev.reviewer_name}</strong> · {"★".repeat(rev.rating)}
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${
                    rev.reply_state === "APPROVED"
                      ? "bg-emerald-100 text-emerald-800"
                      : rev.reply_state === "REJECTED"
                        ? "bg-rose-100 text-rose-800"
                        : rev.reply_state === "PENDING"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-slate-200 text-slate-700"
                  }`}>
                    {rev.reply_state === "PENDING" ? "Awaiting Google Approval" : rev.reply_state}
                  </span>
                </div>
                {rev.review_text && <p className="text-slate-700">{rev.review_text}</p>}
                {rev.policy_violation_reason && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-amber-800">
                    <ShieldAlert className="size-3.5" /> {rev.policy_violation_reason}
                  </p>
                )}
                <textarea
                  rows={2}
                  value={replyDrafts[rev.id] ?? ""}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                  placeholder="Draft Zero-PHI owner reply..."
                  className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    {(["en", "hi", "bn"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        disabled={busy === `draft-${rev.id}`}
                        onClick={() => void draftReply(rev.id, lang)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        AI Draft ({lang.toUpperCase()})
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy === `submit-${rev.id}`}
                    onClick={() => void submitReply(rev.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <CheckCircle2 className="size-3" /> Validate Zero-PHI &amp; Save
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* GBP Local Post Scheduler */}
        <form onSubmit={createLocalPost} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 space-y-2">
          <div className="text-xs font-bold text-slate-800">Schedule Google Business Update (with Tracked BOOK CTA)</div>
          <div className="flex flex-wrap gap-2">
            <input
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              placeholder="e.g. Sunday morning MRI & specialist OPD consultations open 9 AM–1 PM."
              className="flex-1 min-w-[240px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy === "post" || !locationId || !postText.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="size-3.5" /> Schedule Post
            </button>
          </div>
        </form>
      </section>}
    </div>
  );
}
