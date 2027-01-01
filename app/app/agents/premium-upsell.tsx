"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Loader2,
  Play,
  Rocket,
  Shield,
  Terminal,
  UsersRound,
  X,
} from "lucide-react";

type ScanSummary = {
  agent: "admin" | "growth";
  draftsQueued: number;
  silentRetriedReminders?: number;
  scenarios: string[];
  morningBriefSent?: boolean;
};

export function PremiumUpsell({
  supportActive,
  ctoActive,
  growthActive,
  adminActive,
}: {
  supportActive: boolean;
  ctoActive: boolean;
  growthActive: boolean;
  adminActive: boolean;
}) {
  const isAllActive = supportActive && ctoActive && growthActive && adminActive;
  const [busyAgent, setBusyAgent] = useState<"admin" | "growth" | "cto" | null>(null);
  const [scanResult, setScanResult] = useState<ScanSummary | null>(null);
  const [scanError, setScanError] = useState("");
  const [ctoOpen, setCtoOpen] = useState(false);
  const [ctoQuestion, setCtoQuestion] = useState("");
  const [ctoAnswer, setCtoAnswer] = useState("");

  async function triggerAdminScan(sendBrief = false) {
    setBusyAgent("admin");
    setScanError("");
    setScanResult(null);
    try {
      const res = await fetch("/api/agents/admin/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runSilentMaintenance: true, sendMorningBrief: sendBrief }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Admin scan failed");
      setScanResult({
        agent: "admin",
        draftsQueued: data.result?.draftsQueued ?? 0,
        silentRetriedReminders: data.result?.silentRetriedReminders ?? 0,
        scenarios: data.result?.scenarios ?? [],
        morningBriefSent: data.result?.morningBriefSent,
      });
    } catch (e) {
      setScanError(e instanceof Error ? e.message : "Failed to run Admin Agent");
    } finally {
      setBusyAgent(null);
    }
  }

  async function triggerGrowthScan() {
    setBusyAgent("growth");
    setScanError("");
    setScanResult(null);
    try {
      const res = await fetch("/api/agents/growth/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Growth scan failed");
      setScanResult({
        agent: "growth",
        draftsQueued: data.result?.draftsQueued ?? 0,
        scenarios: data.result?.scenarios ?? [],
      });
    } catch (e) {
      setScanError(e instanceof Error ? e.message : "Failed to run Growth Agent");
    } finally {
      setBusyAgent(null);
    }
  }

  async function askSuperCto(e: React.FormEvent) {
    e.preventDefault();
    if (!ctoQuestion.trim()) return;
    setBusyAgent("cto");
    setCtoAnswer("");
    setScanError("");
    try {
      const res = await fetch("/api/agents/cto-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: ctoQuestion.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Super CTO query failed");
      setCtoAnswer(data.answer || "No response.");
    } catch (e) {
      setScanError(e instanceof Error ? e.message : "Super CTO error");
    } finally {
      setBusyAgent(null);
    }
  }

  return (
    <div
      className={`mb-8 rounded-2xl border p-6 md:p-8 ${
        isAllActive
          ? "border-emerald-200 bg-emerald-50/40"
          : "border-indigo-200 bg-indigo-50/40"
      }`}
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`grid size-10 place-items-center rounded-xl text-white shadow-sm ${
              isAllActive ? "bg-[#0F766E]" : "bg-[#2E37A4]"
            }`}
          >
            <UsersRound className="size-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {isAllActive ? "Executive AI Automation Team" : "Unlock Executive AI Agents"}
            </h2>
            <p className="text-sm text-slate-600">
              5-minute daily executive desk: run operational &amp; retention scans and approve prepared batches in Action Centre.
            </p>
          </div>
        </div>

        <Link
          href="/app/action-centre"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <span>Open 5-Min Approval Queue</span>
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {scanError && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {scanError}
        </div>
      )}

      {scanResult && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-xs shadow-2xs">
          <div className="space-y-0.5">
            <b className="text-slate-900">
              {scanResult.agent === "admin" ? "Admin Agent Scan Complete" : "Growth Officer Scan Complete"}
            </b>
            <p className="text-slate-600">
              {scanResult.draftsQueued} draft(s) queued/refreshed in Action Centre
              {typeof scanResult.silentRetriedReminders === "number" && scanResult.silentRetriedReminders > 0
                ? ` · ${scanResult.silentRetriedReminders} reminder(s) retried automatically`
                : ""}
              {scanResult.morningBriefSent ? " · Owner Morning Brief dispatched" : ""}
              {scanResult.scenarios.length > 0 ? ` · Triggered: ${scanResult.scenarios.join(", ")}` : ""}
            </p>
          </div>
          <Link
            href="/app/action-centre"
            className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 font-semibold text-white hover:bg-teal-800"
          >
            Review &amp; Approve <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Admin Agent (Daily OPD Watchdog) */}
        <div
          className={`relative flex flex-col justify-between rounded-xl border p-5 transition-all ${
            adminActive ? "border-emerald-200 bg-white shadow-2xs" : "border-slate-200 bg-white"
          }`}
        >
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  adminActive ? "bg-emerald-100 text-emerald-800" : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {adminActive ? (
                  <>
                    <Check className="size-3" /> Active
                  </>
                ) : (
                  "PRO Tier"
                )}
              </span>
            </div>
            <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-900">
              Admin Agent
            </h3>
            <p className="text-sm text-slate-600">
              Runs daily Pre-OPD collision checks, same-day unconfirmed nudges, abandoned call recovery, waitlist matches, clinical backlog &amp; wallet guards.
            </p>
          </div>
          {adminActive ? (
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyAgent !== null}
                onClick={() => void triggerAdminScan(false)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {busyAgent === "admin" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                Run Pre-OPD Audit
              </button>
              <button
                type="button"
                disabled={busyAgent !== null}
                onClick={() => void triggerAdminScan(true)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Run Audit + Send Owner Brief
              </button>
            </div>
          ) : (
            <Link
              href="/app/billing"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2E37A4]"
            >
              Upgrade to Unlock <ArrowRight className="size-4" />
            </Link>
          )}
        </div>

        {/* Growth Officer */}
        <div
          className={`relative flex flex-col justify-between rounded-xl border p-5 transition-all ${
            growthActive ? "border-emerald-200 bg-white shadow-2xs" : "border-slate-200 bg-white"
          }`}
        >
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  growthActive ? "bg-emerald-100 text-emerald-800" : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {growthActive ? (
                  <>
                    <Check className="size-3" /> Active
                  </>
                ) : (
                  "PRO Tier"
                )}
              </span>
            </div>
            <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-900">
              Growth Officer <Rocket className="size-4 text-slate-400" />
            </h3>
            <p className="text-sm text-slate-600">
              Builds Day 14/30/90/180 check-in cohorts, repeat lab recalls, Care Pass vitals nudges, Zero-PHI Google review replies &amp; GEO posts.
            </p>
          </div>
          {growthActive ? (
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyAgent !== null}
                onClick={() => void triggerGrowthScan()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2E37A4] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#232a82] disabled:opacity-60 cursor-pointer"
              >
                {busyAgent === "growth" ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
                Run Growth &amp; GEO Scan
              </button>
              <Link
                href="/app/reviews"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Open Reviews &amp; GEO Hub
              </Link>
            </div>
          ) : (
            <Link
              href="/app/billing"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2E37A4]"
            >
              Upgrade to Unlock <ArrowRight className="size-4" />
            </Link>
          )}
        </div>

        {/* Support Lead AI */}
        <div
          className={`relative flex flex-col justify-between rounded-xl border p-5 transition-all ${
            supportActive ? "border-emerald-200 bg-white shadow-2xs" : "border-slate-200 bg-white"
          }`}
        >
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  supportActive ? "bg-emerald-100 text-emerald-800" : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {supportActive ? (
                  <>
                    <Check className="size-3" /> Active
                  </>
                ) : (
                  "PRO Tier"
                )}
              </span>
            </div>
            <h3 className="mb-2 text-base font-bold text-slate-900">Support Lead AI</h3>
            <p className="text-sm text-slate-600">
              Drafts clinic-approved answers for patient inquiries via Vector RAG knowledge and hands off cleanly in Action Centre.
            </p>
          </div>
          {supportActive ? (
            <Link
              href="/app/knowledge"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
            >
              Manage RAG Knowledge
            </Link>
          ) : (
            <Link
              href="/app/billing"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2E37A4]"
            >
              Upgrade to Unlock <ArrowRight className="size-4" />
            </Link>
          )}
        </div>

        {/* Super CTO */}
        <div
          className={`relative flex flex-col justify-between rounded-xl border p-5 transition-all ${
            ctoActive ? "border-emerald-200 bg-white shadow-2xs" : "border-slate-200 bg-white"
          }`}
        >
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  ctoActive ? "bg-emerald-100 text-emerald-800" : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {ctoActive ? (
                  <>
                    <Check className="size-3" /> Active
                  </>
                ) : (
                  "PRO Tier"
                )}
              </span>
            </div>
            <h3 className="mb-2 flex items-center gap-2 text-base font-bold text-slate-900">
              Super CTO <Shield className="size-4 text-slate-400" />
            </h3>
            <p className="text-sm text-slate-600">
              Technical architecture advisor backed by system documentation for diagnosing integrations, webhooks, and deployments.
            </p>
          </div>
          {ctoActive ? (
            <button
              type="button"
              onClick={() => setCtoOpen((o) => !o)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              <Terminal className="size-4" />
              {ctoOpen ? "Close Super CTO" : "Ask Super CTO"}
            </button>
          ) : (
            <Link
              href="/app/billing"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#2E37A4]"
            >
              Upgrade to Unlock <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      </div>

      {ctoOpen && ctoActive && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <b className="text-sm font-bold text-slate-900">Super CTO Architecture Advisor</b>
            <button
              type="button"
              onClick={() => setCtoOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close Super CTO panel"
            >
              <X className="size-4" />
            </button>
          </div>
          <form onSubmit={(e) => void askSuperCto(e)} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={ctoQuestion}
              onChange={(e) => setCtoQuestion(e.target.value)}
              placeholder="Ask about WhatsApp webhook routing, voice failover, or agent triggers..."
              className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyAgent === "cto" || !ctoQuestion.trim()}
              className="h-10 rounded-xl bg-[#2E37A4] px-4 text-xs font-semibold text-white hover:bg-[#232a82] disabled:opacity-60 cursor-pointer"
            >
              {busyAgent === "cto" ? "Thinking..." : "Ask CTO"}
            </button>
          </form>
          {ctoAnswer && (
            <div className="mt-3 whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-800">
              {ctoAnswer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
