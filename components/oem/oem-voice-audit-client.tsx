"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, CheckCircle2, Copy, Globe, AlertTriangle, Sparkles } from "lucide-react";

export function OemVoiceAuditClient() {
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [globalProposals, setGlobalProposals] = useState<any[]>([]);
  const [platformRules, setPlatformRules] = useState<any[]>([]);
  const [migrationRequired, setMigrationRequired] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/oem/voice-audit");
      if (res.ok) {
        const d = await res.json();
        setMigrationRequired(Boolean(d.migrationRequired));
        setLeaderboard(d.clinicLeaderboard || []);
        setGlobalProposals(d.globalProposals || []);
        setPlatformRules(d.platformRules || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void (async () => {
      await loadData();
    })();
  }, []);

  const postAction = async (payload: Record<string, any>) => {
    if (payload.action === "run_fleet_audit") setRunning(true);
    else if (payload.proposal_id) setBusyId(payload.proposal_id);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/oem/voice-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      if (payload.action === "run_fleet_audit") {
        setStatusMsg(
          `Fleet audit completed: ${data.clinicsScanned} clinics, ${data.totalCallsScanned} calls, ${data.globalProposalsCreated} Track 1 proposals.`
        );
      } else if (payload.action === "deploy_global_rule") {
        setStatusMsg("Global rule deployed to platform_voice_rules (live across all clinics).");
      }
      await loadData();
    } catch (e: any) {
      setStatusMsg(e.message);
    } finally {
      setRunning(false);
      setBusyId(null);
    }
  };

  const copyBrief = async (proposal: any) => {
    await navigator.clipboard.writeText(proposal.antigravity_brief || proposal.anonymized_summary);
    setStatusMsg(`Copied Antigravity Fix Brief for "${proposal.title}".`);
    await postAction({ action: "mark_exported", proposal_id: proposal.id });
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold tracking-widest text-[#1bc5a8] uppercase">
            SYNTHYCON VOICE ENGINE AUDIT
          </span>
          <h1 className="text-3xl font-black tracking-tight text-white mt-1">
            Fleet Voice Quality &amp; Global Upgrades
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track 1 (Global Operator Control) and Track 2 (100-Clinic Weekly Health Leaderboard).
          </p>
        </div>
        <button
          type="button"
          onClick={() => postAction({ action: "run_fleet_audit" })}
          disabled={running || loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1bc5a8] hover:bg-[#17ad93] disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-slate-950 transition-all"
        >
          <RefreshCw className={`size-4 ${running ? "animate-spin" : ""}`} />
          {running ? "Auditing Fleet..." : "Run Fleet Audit (Last 7 Days)"}
        </button>
      </header>

      {migrationRequired && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-300">
          Run Supabase migration <code>20261206010000_synthycon_voice_audit_loop.sql</code> to enable fleet voice audits.
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-3 text-xs text-teal-200">
          {statusMsg}
        </div>
      )}

      {/* Track 1: Global Platform Proposals */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Globe className="size-4 text-[#1bc5a8]" />
          Track 1 — Global Synthycon Platform Proposals ({globalProposals.length})
        </h2>

        {globalProposals.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-xs text-slate-400">
            No fleet-wide proposals yet. Proposals appear automatically when &ge; 3 clinics share a pattern.
          </div>
        ) : (
          <div className="grid gap-3">
            {globalProposals.map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{p.title}</span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-400">
                        {p.proposal_type} • {p.affected_clinics_count} clinics
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        {p.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{p.anonymized_summary}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {p.proposal_type === "global_config" && p.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => postAction({ action: "deploy_global_rule", proposal_id: p.id })}
                        disabled={busyId === p.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Approve &amp; Deploy Globally
                      </button>
                    )}
                    {p.proposal_type === "code_fix" && (
                      <button
                        type="button"
                        onClick={() => copyBrief(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Copy className="size-3.5" />
                        Copy Antigravity Fix Brief
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Track 2: 100-Clinic Health Leaderboard */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Sparkles className="size-4 text-amber-400" />
          Track 2 — Clinic Health Leaderboard (Red Alerts First)
        </h2>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Clinic</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Calls (7d)</th>
                <th className="px-4 py-3">Booking %</th>
                <th className="px-4 py-3">Early Hangup %</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {leaderboard.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    No clinic audit records yet. Click &ldquo;Run Fleet Audit (Last 7 Days)&rdquo;.
                  </td>
                </tr>
              ) : (
                leaderboard.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-white">{row.clinic_name}</td>
                    <td className="px-4 py-3 font-mono font-bold text-white">{row.quality_score}/100</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          row.risk_tier === "red"
                            ? "bg-rose-500/20 text-rose-400"
                            : row.risk_tier === "amber"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-emerald-500/20 text-emerald-400"
                        }`}
                      >
                        {row.risk_tier === "red" && <AlertTriangle className="size-3" />}
                        {row.risk_tier}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{row.total_calls}</td>
                    <td className="px-4 py-3 text-emerald-400">{row.booking_rate}%</td>
                    <td className="px-4 py-3 text-slate-300">{row.short_hangup_rate}%</td>
                    <td className="px-4 py-3 text-slate-400 max-w-md">{row.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {platformRules.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-bold text-slate-300 uppercase">Active Global Rules (`platform_voice_rules`)</div>
          <pre className="text-[11px] text-slate-400 overflow-x-auto">
            {JSON.stringify(platformRules, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
}
