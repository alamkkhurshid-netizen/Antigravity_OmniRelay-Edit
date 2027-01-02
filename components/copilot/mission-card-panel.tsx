"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Clock, Wallet } from "lucide-react";

interface MissionRunSummary {
  totalSteps: number;
  distinctAppointments: number;
  waQueuedOrSent: number;
  waDeliveredOrRead: number;
  waFailed: number;
  voiceQueued: number;
  voiceCompleted: number;
  skipped: number;
  heldLowBalance: number;
  heldQuietHours: number;
  deskTasks: number;
  coveragePct: number | null;
}

interface MissionRun {
  id: string;
  playbook: string;
  status: string;
  policyVersion: string;
  snapshotHash: string;
  createdAt: string;
  summary: MissionRunSummary;
}

const PLAYBOOK_LABELS: Record<string, string> = {
  p1_doctor_leave: "Doctor Leave",
  p2_branch_closure: "Branch Closure",
  p3_opd_delay: "OPD Delay",
  p5_abandoned_recovery: "Missed Hold Recovery",
  p7_substitute_handover: "Substitute Handover",
  p9_broadcast_campaign: "Broadcast Campaign",
  p12_executive_report: "Executive Report",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  running: "Running",
  waiting_window: "Queued (08:00 IST)",
  held_low_balance: "Held (Low Wallet)",
  paused: "Paused",
  completed: "Completed",
  completed_with_exceptions: "Needs Review",
  cancelled: "Cancelled",
  failed: "Failed",
};

export function MissionCardPanel() {
  const [runs, setRuns] = useState<MissionRun[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/copilot/workflow-runs")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || data.migrationReady === false) return;
        setRuns(Array.isArray(data.runs) ? (data.runs as MissionRun[]) : []);
      })
      .catch(() => {
        // Silent no-op when optional mission cards are unavailable
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded || runs.length === 0) return null;

  return (
    <section
      aria-label="Active Copilot mission runs"
      className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="size-4 text-[#0F766E]" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Active Missions ({runs.length})
          </h2>
        </div>
        <span className="text-xs text-slate-600">Durable workflow tracker</span>
      </div>

      <div className="flex flex-col gap-2">
        {runs.slice(0, 3).map((run) => {
          const s = run.summary;
          if (!s) return null;
          return (
            <article
              key={run.id}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="font-bold text-slate-900">
                  {PLAYBOOK_LABELS[run.playbook] || "Workflow Run"}
                </b>
                <span className="inline-flex h-6 items-center rounded-full bg-slate-200/70 px-2.5 text-xs font-semibold text-slate-800">
                  {STATUS_LABELS[run.status] || run.status}
                  {s.coveragePct !== null
                    ? ` · ${s.coveragePct}% covered`
                    : ` · ${s.distinctAppointments} visits`}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                <span>WA: {s.waDeliveredOrRead} delivered, {s.waQueuedOrSent} queued, {s.waFailed} failed</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5 text-slate-500" aria-hidden="true" />
                  Voice: {s.voiceCompleted} done, {s.voiceQueued} queued
                  {s.heldQuietHours > 0 ? `, ${s.heldQuietHours} held (08:00 IST)` : ""}
                </span>
                <span>Desk tasks: {s.deskTasks}</span>
                {s.skipped > 0 && <span>Skipped: {s.skipped}</span>}
              </div>
              {s.heldLowBalance > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2 font-semibold text-amber-800">
                  <Wallet className="size-3.5" aria-hidden="true" />
                  <span>{s.heldLowBalance} step(s) paused due to low wallet balance.</span>
                  <Link href="/app/billing?action=topup&amount=1000&source=copilot" className="underline">
                    Recharge ₹1,000
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
