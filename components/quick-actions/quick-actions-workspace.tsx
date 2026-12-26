"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarOff,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  HeartHandshake,
  Megaphone,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Ticket,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";

export type QuickActionType =
  | "opd_delay"
  | "emergency_leave"
  | "extra_slots_waitlist"
  | "substitute_doctor"
  | "clinic_closure"
  | "health_camp"
  | "queue_nudge"
  | "walk_in_token"
  | "care_pass_blast";

export interface QuickActionsInitialData {
  todayIst: string;
  clinicMode: "single_owner" | "multi_specialty";
  roleScope: "visiting_doctor" | "clinic_admin";
  scopedResourceId: string | null;
  allowedActions: QuickActionType[];
  doctors: Array<{ id: string; name: string }>;
  allDoctors: Array<{ id: string; name: string }>;
  locations: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string; durationMinutes: number }>;
  departments: Array<{ id: string; name: string }>;
  todayAppointments: Array<{
    id: string;
    resource_id: string | null;
    location_id: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    starts_at: string;
    status: string;
  }>;
  queueEntries: Array<{
    id: string;
    appointment_id: string | null;
    resource_id: string | null;
    token_number: number | null;
    queue_status: string;
    estimated_wait_minutes: number | null;
    checked_in_at: string | null;
  }>;
  waitingCount: number;
  liveQueueStates: Array<{
    id: string;
    resource_id: string;
    now_serving_token: number;
    delay_minutes: number;
    delay_reason: string | null;
    manual_walkin_ahead: number;
    updated_at: string;
  }>;
  recentRuns: Array<{
    id: string;
    action_type: string;
    scope: string;
    affected_count: number;
    wa_sent_count: number;
    callback_count: number;
    result_summary: { summaryText?: string; warnings?: string[] } | null;
    created_at: string;
  }>;
  templates: Record<string, { name: string; approved: boolean }>;
  bookingUrl: string;
  migrationReady: boolean;
}

interface CallbackRecipient {
  name: string;
  phone: string | null;
  timeLabel: string;
  reason: string;
}

interface PreviewResponse {
  actionType: QuickActionType;
  clinicMode: "single_owner" | "multi_specialty";
  scopeSummary: string;
  totalAffected: number;
  whatsappReady: number;
  sessionFreeCount: number;
  templateRequiredCount: number;
  templateApproved: boolean;
  templateName: string | null;
  callbackNeededCount: number;
  callbacks: CallbackRecipient[];
  warnings: string[];
  estimatedCostLabel: string;
}

interface ExecuteResponse extends PreviewResponse {
  ok: boolean;
  duplicateBlocked?: boolean;
  waSent: number;
  waFailed: number;
  calendarUpdated: boolean;
  liveQueueUpdated: boolean;
  walkInTokenNumber?: number | null;
  summaryText: string;
}

interface ActionCardDef {
  id: QuickActionType;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  multiSpecialtyOnly?: boolean;
  adminOnly?: boolean;
}

const ACTION_CARDS: ActionCardDef[] = [
  {
    id: "opd_delay",
    title: "OPD Running Late",
    subtitle: "Shift upcoming expectations (+15 to +60m), warn Voice AI callers, and alert booked patients.",
    badge: "Voice + WhatsApp",
    icon: Clock,
    accentBg: "bg-amber-50 border-amber-200",
    accentText: "text-amber-700",
  },
  {
    id: "emergency_leave",
    title: "Emergency Leave / Shift Block",
    subtitle: "Block calendar & Voice AI slots immediately and notify impacted patients cleanly.",
    badge: "Calendar + Voice + WA",
    icon: CalendarOff,
    accentBg: "bg-rose-50 border-rose-200",
    accentText: "text-rose-700",
  },
  {
    id: "extra_slots_waitlist",
    title: "Open Extra Slots & Waitlist",
    subtitle: "Clear any block for a time window and ping top waiting-list patients first.",
    badge: "Revenue Recovery",
    icon: CalendarPlus,
    accentBg: "bg-emerald-50 border-emerald-200",
    accentText: "text-emerald-700",
  },
  {
    id: "substitute_doctor",
    title: "Substitute Doctor Handover",
    subtitle: "Reassign today's chamber appointments to an available covering doctor & inform patients.",
    badge: "Multi-Specialty OPD",
    icon: UserCheck,
    accentBg: "bg-indigo-50 border-indigo-200",
    accentText: "text-indigo-700",
    multiSpecialtyOnly: true,
    adminOnly: true,
  },
  {
    id: "clinic_closure",
    title: "Clinic Holiday / Closure",
    subtitle: "Close whole clinic or branch for the shift/day across calendar, Voice AI, and bookings.",
    badge: "Whole Clinic",
    icon: Building2,
    accentBg: "bg-slate-100 border-slate-300",
    accentText: "text-slate-800",
    adminOnly: true,
  },
  {
    id: "health_camp",
    title: "Health Camp / Recall Broadcast",
    subtitle: "Send an approved camp or preventive checkup invite to consented clinic contacts.",
    badge: "Opt-In Safe",
    icon: Megaphone,
    accentBg: "bg-teal-50 border-teal-200",
    accentText: "text-teal-700",
    adminOnly: true,
  },
  {
    id: "care_pass_blast",
    title: "Care Pass Catch-Up",
    subtitle: "Send Synthycon Care Pass & Digital Vault links to today's walk-in and OPD visitors.",
    badge: "Patient Retention",
    icon: HeartHandshake,
    accentBg: "bg-violet-50 border-violet-200",
    accentText: "text-violet-700",
  },
];

const ACTION_LABELS: Record<string, string> = {
  opd_delay: "OPD Delay Notice",
  emergency_leave: "Emergency Leave",
  extra_slots_waitlist: "Extra Slots + Waitlist",
  substitute_doctor: "Substitute Handover",
  clinic_closure: "Clinic Closure",
  health_camp: "Health Camp Recall",
  queue_nudge: "Live Queue Nudge",
  walk_in_token: "Walk-In Token",
  care_pass_blast: "Care Pass Catch-Up",
};

function formatIstShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function QuickActionsWorkspace({
  initialData,
  organizationName,
}: {
  initialData: QuickActionsInitialData;
  organizationName: string;
}) {
  const [data, setData] = useState<QuickActionsInitialData>(initialData);
  const [refreshing, setRefreshing] = useState(false);

  // Instant Walk-In Token bar state
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [walkInDocId, setWalkInDocId] = useState(initialData.doctors[0]?.id ?? "");
  const [walkInLocId, setWalkInLocId] = useState(initialData.locations[0]?.id ?? "");
  const [walkInBusy, setWalkInBusy] = useState(false);

  // Live Queue quick nudge state
  const defaultQueueState = initialData.liveQueueStates[0];
  const [queueDocId, setQueueDocId] = useState(initialData.doctors[0]?.id ?? "");
  const [nowServingInput, setNowServingInput] = useState<number>(() => {
    const highestToken = initialData.queueEntries.reduce(
      (max, q) => (q.token_number && q.token_number > max ? q.token_number : max),
      0
    );
    return defaultQueueState?.now_serving_token ?? (highestToken > 0 ? 1 : 0);
  });
  const [manualAheadInput, setManualAheadInput] = useState<number>(
    defaultQueueState?.manual_walkin_ahead ?? 0
  );
  const [notifyCountInput, setNotifyCountInput] = useState<number>(3);
  const [queueBusy, setQueueBusy] = useState(false);

  // Modal / Drawer state for 2-step preview -> execute
  const [activeAction, setActiveAction] = useState<QuickActionType | null>(null);
  const [formState, setFormState] = useState<Record<string, unknown>>({});
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [execResult, setExecResult] = useState<ExecuteResponse | null>(null);
  const [bannerResult, setBannerResult] = useState<ExecuteResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<"preview" | "execute" | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [copiedCallbacks, setCopiedCallbacks] = useState(false);

  const allowedSet = useMemo(() => new Set(data.allowedActions), [data.allowedActions]);
  const visibleCards = useMemo(
    () =>
      ACTION_CARDS.filter((card) => {
        if (card.multiSpecialtyOnly && data.clinicMode !== "multi_specialty") return false;
        return allowedSet.has(card.id);
      }),
    [data.clinicMode, allowedSet]
  );

  const appointmentMap = useMemo(() => {
    const map = new Map<string, QuickActionsInitialData["todayAppointments"][number]>();
    for (const appt of data.todayAppointments) {
      map.set(appt.id, appt);
    }
    return map;
  }, [data.todayAppointments]);

  const activeQueueList = useMemo(() => {
    return data.queueEntries
      .filter((q) => !queueDocId || !q.resource_id || q.resource_id === queueDocId)
      .slice(0, 12);
  }, [data.queueEntries, queueDocId]);

  async function refreshContext() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/quick-actions", { cache: "no-store" });
      if (res.ok) {
        const next = (await res.json()) as QuickActionsInitialData;
        setData(next);
      }
    } finally {
      setRefreshing(false);
    }
  }

  function openActionModal(actionType: QuickActionType) {
    const defaultDoc = data.doctors[0]?.id ?? "";
    const altDoc = data.allDoctors.find((d) => d.id !== defaultDoc)?.id ?? "";
    const defaultLoc = data.locations[0]?.id ?? "";
    setErrorMsg(null);
    setPreview(null);
    setExecResult(null);
    setCopiedCallbacks(false);
    setIdempotencyKey(`qa_${actionType}_${Date.now()}`);
    setFormState({
      resourceId: defaultDoc,
      substituteResourceId: altDoc,
      locationId: defaultLoc,
      date: data.todayIst,
      shift: "full_day",
      delayMinutes: 30,
      manualWalkinAhead: manualAheadInput,
      reason: "",
      startTime: "16:00",
      endTime: "19:00",
      slotIntervalMinutes: 15,
      notifyWaitlist: true,
      title: "Preventive Health Checkup Camp",
      segment: "all_consented",
      message: "",
      nowServingToken: Math.max(1, nowServingInput || 1),
      notifyCount: notifyCountInput,
      paceNote: "",
    });
    setActiveAction(actionType);
  }

  async function runPreview() {
    if (!activeAction) return;
    setBusyMode("preview");
    setErrorMsg(null);
    setExecResult(null);
    try {
      const res = await fetch("/api/quick-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "preview",
          actionType: activeAction,
          payload: formState,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to compute affected patients.");
        return;
      }
      setPreview(json as PreviewResponse);
    } catch {
      setErrorMsg("Network error while calculating recipients.");
    } finally {
      setBusyMode(null);
    }
  }

  async function runExecute() {
    if (!activeAction) return;
    setBusyMode("execute");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quick-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "execute",
          actionType: activeAction,
          payload: { ...formState, idempotencyKey },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Failed to execute Quick Action.");
        return;
      }
      const executed = json as ExecuteResponse;
      setExecResult(executed);
      setBannerResult(executed);
      await refreshContext();
    } catch {
      setErrorMsg("Network error while executing Quick Action.");
    } finally {
      setBusyMode(null);
    }
  }

  async function handleWalkInToken(e: React.FormEvent) {
    e.preventDefault();
    if (!walkInName.trim()) {
      setErrorMsg("Enter walk-in patient name before assigning a token.");
      return;
    }
    setWalkInBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quick-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "execute",
          actionType: "walk_in_token",
          payload: {
            patientName: walkInName.trim(),
            patientPhone: walkInPhone.trim(),
            resourceId: walkInDocId || data.doctors[0]?.id,
            locationId: walkInLocId || data.locations[0]?.id,
            idempotencyKey: `walkin_${walkInName.trim()}_${Date.now()}`,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Could not create walk-in token.");
        return;
      }
      setBannerResult(json as ExecuteResponse);
      setWalkInName("");
      setWalkInPhone("");
      await refreshContext();
    } catch {
      setErrorMsg("Network error creating walk-in token.");
    } finally {
      setWalkInBusy(false);
    }
  }

  async function handleQuickQueueNudge() {
    setQueueBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quick-actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "execute",
          actionType: "queue_nudge",
          payload: {
            resourceId: queueDocId || data.doctors[0]?.id,
            nowServingToken: nowServingInput,
            manualWalkinAhead: manualAheadInput,
            notifyCount: notifyCountInput,
            idempotencyKey: `nudge_${queueDocId}_${nowServingInput}_${manualAheadInput}_${Date.now()}`,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to update live queue.");
        return;
      }
      setBannerResult(json as ExecuteResponse);
      await refreshContext();
    } catch {
      setErrorMsg("Network error nudging queue.");
    } finally {
      setQueueBusy(false);
    }
  }

  function copyCallbackList(callbacks: CallbackRecipient[]) {
    const lines = callbacks.map(
      (c) => `${c.name} (${c.timeLabel}) - ${c.phone || "No number"} [${c.reason}]`
    );
    void navigator.clipboard.writeText(lines.join("\n"));
    setCopiedCallbacks(true);
  }

  const delayTemplate = data.templates.opd_delay_notice;
  const queueTemplate = data.templates.queue_turn_alert;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-12">
      {/* Top Operational Context Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2E37A4]/10 px-3 py-1 text-xs font-semibold text-[#2E37A4]">
              <Zap className="h-3.5 w-3.5" />
              {data.clinicMode === "single_owner"
                ? "Single-Owner Clinic Mode"
                : `Multi-Specialty OPD Mode (${data.allDoctors.length} Doctors)`}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
              {data.roleScope === "visiting_doctor" ? "Visiting Doctor Scope" : "Clinic Admin Scope"}
            </span>
            <span className="text-xs font-medium text-slate-500">IST Date: {data.todayIst}</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Doctor & Front-Desk Quick Actions — {organizationName}
          </h1>
          <p className="max-w-3xl text-sm text-slate-600">
            One-click operational controls that update your calendar, Voice AI availability, live token
            queue, and WhatsApp patient alerts simultaneously — always showing exact counts before sending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              delayTemplate?.approved
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            Delay Utility: {delayTemplate?.approved ? "Approved" : "24h Free Chat + Pending"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              queueTemplate?.approved
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            Queue Alert Utility: {queueTemplate?.approved ? "Approved" : "24h Free Chat + Pending"}
          </span>
          <button
            type="button"
            onClick={() => void refreshContext()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Migration Warning Banner if SQL not run yet */}
      {!data.migrationReady && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Quick Actions SQL Migration Pending in Supabase</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Calendar blocks, emergency leaves, and WhatsApp alerts still work, but persistent Live Queue
              state and audit history need{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                supabase/migrations/20261226180000_quick_actions_and_live_queue.sql
              </code>{" "}
              executed in your Supabase SQL Editor.
            </p>
          </div>
        </div>
      )}

      {/* Result / Error Banner */}
      {bannerResult && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">{bannerResult.summaryText}</p>
              <p className="mt-0.5 text-xs text-emerald-800">
                WhatsApp Sent: {bannerResult.waSent} · Callbacks Flagged: {bannerResult.callbackNeededCount}
                {bannerResult.walkInTokenNumber ? ` · Issued Token #${bannerResult.walkInTokenNumber}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerResult(null)}
            className="self-end text-xs font-medium text-emerald-700 hover:underline sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && !activeAction && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{errorMsg}</span>
          <div className="flex items-center gap-3">
            {/upgrade|plan|pro growth|clinic core/i.test(errorMsg) && (
              <a
                href="/app/billing"
                className="rounded-lg bg-[#2E37A4] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#232a82]"
              >
                Upgrade Plan
              </a>
            )}
            <button type="button" onClick={() => setErrorMsg(null)} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Unified Live Queue + Walk-In Quick Token Strip */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Walk-In Quick Token Bar */}
        <form
          onSubmit={handleWalkInToken}
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2E37A4]/10 text-[#2E37A4]">
                  <Ticket className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Instant Walk-In Token</h2>
                  <p className="text-xs text-slate-500">
                    Registers counter arrivals directly in Live Queue (conflict-free)
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                No Overlap Lock
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Patient Name *</label>
                <input
                  type="text"
                  required
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="e.g. Ramesh Sharma"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mobile (Optional for WA/Pass)
                </label>
                <input
                  type="tel"
                  value={walkInPhone}
                  onChange={(e) => setWalkInPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
                />
              </div>
            </div>

            {(data.doctors.length > 1 || data.locations.length > 1) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.doctors.length > 1 && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Doctor</label>
                    <select
                      value={walkInDocId}
                      onChange={(e) => setWalkInDocId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {data.doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {data.locations.length > 1 && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Branch</label>
                    <select
                      value={walkInLocId}
                      onChange={(e) => setWalkInLocId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {data.locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-xs text-slate-500">
              {data.doctors[0]?.name ? `Queue: ${data.doctors.find((d) => d.id === walkInDocId)?.name ?? data.doctors[0].name}` : "Clinic Queue"}
            </span>
            <button
              type="submit"
              disabled={walkInBusy || data.doctors.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E37A4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242c87] disabled:opacity-50"
            >
              <Ticket className="h-3.5 w-3.5" />
              {walkInBusy ? "Issuing Token..." : "Issue Walk-In Token"}
            </button>
          </div>
        </form>

        {/* Live Queue Control + Quick Nudge */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
                  <Users className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Live Queue Control & Turn Nudge</h2>
                  <p className="text-xs text-slate-500">
                    Combine WhatsApp, Voice & Walk-In bookings with manual patients ahead
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                {activeQueueList.length} In Queue Today
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Now Serving #</label>
                <input
                  type="number"
                  min={0}
                  value={nowServingInput}
                  onChange={(e) => setNowServingInput(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Unlogged Walk-Ins Ahead
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={manualAheadInput}
                  onChange={(e) => setManualAheadInput(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notify Next Patients</label>
                <select
                  value={notifyCountInput}
                  onChange={(e) => setNotifyCountInput(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value={2}>Next 2 patients</option>
                  <option value={3}>Next 3 patients</option>
                  <option value={5}>Next 5 patients</option>
                </select>
              </div>
            </div>

            {data.doctors.length > 1 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Doctor Chamber</label>
                <select
                  value={queueDocId}
                  onChange={(e) => setQueueDocId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {data.doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeQueueList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeQueueList.slice(0, 6).map((q) => {
                  const appt = q.appointment_id ? appointmentMap.get(q.appointment_id) : undefined;
                  return (
                    <span
                      key={q.id}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                    >
                      <strong className="text-[#2E37A4]">#{q.token_number ?? "-"}</strong>
                      <span className="max-w-[110px] truncate">{appt?.customer_name || "Patient"}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => openActionModal("queue_nudge")}
              className="text-xs font-semibold text-[#2E37A4] hover:underline"
            >
              Preview Queue Recipients First
            </button>
            <button
              type="button"
              disabled={queueBusy || data.doctors.length === 0}
              onClick={() => void handleQuickQueueNudge()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0d625b] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {queueBusy ? "Updating & Notifying..." : `Update Now Serving #${nowServingInput} & Nudge`}
            </button>
          </div>
        </div>
      </div>

      {/* Main Quick Action Cards Grid */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            One-Click Operational Scenarios
          </h2>
          <span className="text-xs text-slate-500">
            Waitlist waiting right now: <strong className="text-slate-800">{data.waitingCount}</strong> · Today&apos;s
            appointments: <strong className="text-slate-800">{data.todayAppointments.length}</strong>
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => openActionModal(card.id)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-[#2E37A4]/50 hover:shadow-sm"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${card.accentBg} ${card.accentText}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {card.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#2E37A4]">
                      {card.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{card.subtitle}</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-[#2E37A4]">
                  <span>Configure & Preview Impact</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Audit Runs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Recent Quick Action Executions</h2>
            <p className="text-xs text-slate-500">
              Every action is logged with 60-second duplicate safety protection
            </p>
          </div>
          <span className="text-xs text-slate-500">{data.recentRuns.length} logged</span>
        </div>

        {data.recentRuns.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No Quick Actions executed yet today. Click any card above to preview recipients safely before sending.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Time (IST)</th>
                  <th className="py-2 pr-4 font-semibold">Action</th>
                  <th className="py-2 pr-4 font-semibold">Affected</th>
                  <th className="py-2 pr-4 font-semibold">WA Sent</th>
                  <th className="py-2 pr-4 font-semibold">Callbacks</th>
                  <th className="py-2 font-semibold">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {data.recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-500">
                      {formatIstShort(run.created_at)}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">
                      {ACTION_LABELS[run.action_type] ?? run.action_type}
                    </td>
                    <td className="py-2.5 pr-4">{run.affected_count}</td>
                    <td className="py-2.5 pr-4 text-emerald-700 font-medium">{run.wa_sent_count}</td>
                    <td className="py-2.5 pr-4 text-amber-700 font-medium">{run.callback_count}</td>
                    <td className="py-2.5 text-slate-600">{run.result_summary?.summaryText || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interactive Micro-Form + Preview -> Execute Modal */}
      {activeAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2E37A4]/10 text-[#2E37A4]">
                  <Stethoscope className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {ACTION_LABELS[activeAction] ?? activeAction}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Step 1: Preview exact counts · Step 2: Apply & notify patients
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveAction(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4 overflow-y-auto px-5 py-4">
              {/* Doctor Selector (when applicable & multi-specialty / >1 doctor) */}
              {!["clinic_closure", "health_camp", "care_pass_blast"].includes(activeAction) && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Doctor / Chamber
                  </label>
                  <select
                    disabled={data.doctors.length <= 1}
                    value={String(formState.resourceId ?? "")}
                    onChange={(e) => {
                      setFormState((s) => ({ ...s, resourceId: e.target.value }));
                      setPreview(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50"
                  >
                    {data.doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Scenario-Specific Inputs */}
              {activeAction === "opd_delay" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Delay Duration</label>
                    <select
                      value={Number(formState.delayMinutes ?? 30)}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, delayMinutes: Number(e.target.value) }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value={15}>+15 minutes</option>
                      <option value={30}>+30 minutes</option>
                      <option value={45}>+45 minutes</option>
                      <option value={60}>+60 minutes</option>
                      <option value={90}>+90 minutes</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Unlogged Manual Walk-Ins Ahead
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={Number(formState.manualWalkinAhead ?? 0)}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, manualWalkinAhead: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Short Reason</label>
                    <input
                      type="text"
                      value={String(formState.reason ?? "")}
                      onChange={(e) => setFormState((s) => ({ ...s, reason: e.target.value }))}
                      placeholder="e.g. Emergency surgery / urgent clinical case"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
              )}

              {(activeAction === "emergency_leave" || activeAction === "clinic_closure") && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Date</label>
                    <input
                      type="date"
                      value={String(formState.date ?? data.todayIst)}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, date: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Shift</label>
                    <select
                      value={String(formState.shift ?? "full_day")}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, shift: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="full_day">Full Day</option>
                      <option value="morning">Morning (6 AM - 2 PM)</option>
                      <option value="evening">Evening (2 PM - Close)</option>
                    </select>
                  </div>
                  {activeAction === "clinic_closure" && data.locations.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Branch / Location</label>
                      <select
                        value={String(formState.locationId ?? "")}
                        onChange={(e) => {
                          setFormState((s) => ({ ...s, locationId: e.target.value }));
                          setPreview(null);
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        {data.locations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Reason / Notice</label>
                    <input
                      type="text"
                      value={String(formState.reason ?? "")}
                      onChange={(e) => setFormState((s) => ({ ...s, reason: e.target.value }))}
                      placeholder={
                        activeAction === "clinic_closure"
                          ? "e.g. Clinic closed for public holiday"
                          : "e.g. Doctor away on emergency hospital round"
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
              )}

              {activeAction === "extra_slots_waitlist" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Date</label>
                    <input
                      type="date"
                      value={String(formState.date ?? data.todayIst)}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, date: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Slot Interval</label>
                    <select
                      value={Number(formState.slotIntervalMinutes ?? 15)}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, slotIntervalMinutes: Number(e.target.value) }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value={10}>10 mins</option>
                      <option value={15}>15 mins</option>
                      <option value={20}>20 mins</option>
                      <option value={30}>30 mins</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">From Time (IST)</label>
                    <input
                      type="time"
                      value={String(formState.startTime ?? "16:00")}
                      onChange={(e) => setFormState((s) => ({ ...s, startTime: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">To Time (IST)</label>
                    <input
                      type="time"
                      value={String(formState.endTime ?? "19:00")}
                      onChange={(e) => setFormState((s) => ({ ...s, endTime: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={formState.notifyWaitlist !== false}
                      onChange={(e) => setFormState((s) => ({ ...s, notifyWaitlist: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    Notify waiting-list patients automatically on WhatsApp
                  </label>
                </div>
              )}

              {activeAction === "substitute_doctor" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Covering Doctor</label>
                    <select
                      value={String(formState.substituteResourceId ?? "")}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, substituteResourceId: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {data.allDoctors
                        .filter((d) => d.id !== String(formState.resourceId ?? ""))
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Date & Shift</label>
                    <div className="flex gap-2">
                      <input
                        type="date"
                        value={String(formState.date ?? data.todayIst)}
                        onChange={(e) => setFormState((s) => ({ ...s, date: e.target.value }))}
                        className="w-1/2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900"
                      />
                      <select
                        value={String(formState.shift ?? "full_day")}
                        onChange={(e) => setFormState((s) => ({ ...s, shift: e.target.value }))}
                        className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                      >
                        <option value="full_day">Full Day</option>
                        <option value="morning">Morning</option>
                        <option value="evening">Evening</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {activeAction === "health_camp" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Camp / Drive Title</label>
                    <input
                      type="text"
                      value={String(formState.title ?? "")}
                      onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Audience Segment</label>
                    <select
                      value={String(formState.segment ?? "all_consented")}
                      onChange={(e) => {
                        setFormState((s) => ({ ...s, segment: e.target.value }));
                        setPreview(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="all_consented">All Consented Patients (Max 50/run)</option>
                      <option value="recent_90d">Visited Within 90 Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Camp Date</label>
                    <input
                      type="date"
                      value={String(formState.date ?? data.todayIst)}
                      onChange={(e) => setFormState((s) => ({ ...s, date: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Details</label>
                    <input
                      type="text"
                      value={String(formState.message ?? "")}
                      onChange={(e) => setFormState((s) => ({ ...s, message: e.target.value }))}
                      placeholder="Timing & key screening info"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
              )}

              {activeAction === "queue_nudge" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Now Serving #</label>
                    <input
                      type="number"
                      min={1}
                      value={Number(formState.nowServingToken ?? 1)}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, nowServingToken: Math.max(1, Number(e.target.value) || 1) }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Manual Ahead</label>
                    <input
                      type="number"
                      min={0}
                      value={Number(formState.manualWalkinAhead ?? 0)}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, manualWalkinAhead: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Notify Next K</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={Number(formState.notifyCount ?? 3)}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          notifyCount: Math.max(1, Math.min(8, Number(e.target.value) || 3)),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
              )}

              {activeAction === "care_pass_blast" && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  Sends each unique mobile-bearing patient from today&apos;s OPD / walk-in queue their
                  Synthycon Care Pass & Vault link (respecting WhatsApp consent and opt-outs).
                </div>
              )}

              {/* Preview Box */}
              {preview && (
                <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#2E37A4]">{preview.scopeSummary}</span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 border border-indigo-100">
                      {preview.estimatedCostLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-white p-2.5 border border-slate-200">
                      <div className="text-lg font-bold text-slate-900">{preview.totalAffected}</div>
                      <div className="text-xs text-slate-500">Total Affected</div>
                    </div>
                    <div className="rounded-lg bg-white p-2.5 border border-emerald-200">
                      <div className="text-lg font-bold text-emerald-700">{preview.whatsappReady}</div>
                      <div className="text-xs text-slate-500">
                        WhatsApp ({preview.sessionFreeCount} free + {preview.templateRequiredCount} tpl)
                      </div>
                    </div>
                    <div className="rounded-lg bg-white p-2.5 border border-amber-200">
                      <div className="text-lg font-bold text-amber-700">{preview.callbackNeededCount}</div>
                      <div className="text-xs text-slate-500">Phone Call Needed</div>
                    </div>
                  </div>

                  {preview.warnings.length > 0 && (
                    <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      {preview.warnings.map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1.5">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {preview.callbacks.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <PhoneCall className="h-3.5 w-3.5 text-amber-600" />
                          Front-Desk Manual Callback List ({preview.callbacks.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => copyCallbackList(preview.callbacks)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E37A4] hover:underline"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedCallbacks ? "Copied!" : "Copy List"}
                        </button>
                      </div>
                      <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                        {preview.callbacks.map((cb, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">{cb.name}</span>{" "}
                              <span className="text-slate-500">({cb.timeLabel})</span>
                              <div className="text-slate-500">{cb.reason}</div>
                            </div>
                            {cb.phone ? (
                              <a
                                href={`tel:${cb.phone}`}
                                className="font-semibold text-[#2E37A4] hover:underline"
                              >
                                {cb.phone}
                              </a>
                            ) : (
                              <span className="text-slate-400">No Phone</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {execResult && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                  <p className="font-bold">{execResult.summaryText}</p>
                  <p className="mt-1">
                    WhatsApp Sent: {execResult.waSent} · Failed: {execResult.waFailed} · Calendar Synced:{" "}
                    {execResult.calendarUpdated ? "Yes" : "No"} · Live Queue Updated:{" "}
                    {execResult.liveQueueUpdated ? "Yes" : "No"}
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setActiveAction(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyMode !== null}
                  onClick={() => void runPreview()}
                  className="rounded-lg border border-[#2E37A4] bg-white px-4 py-2 text-xs font-semibold text-[#2E37A4] hover:bg-indigo-50 disabled:opacity-50"
                >
                  {busyMode === "preview" ? "Calculating..." : "1. Preview Recipients"}
                </button>
                <button
                  type="button"
                  disabled={busyMode !== null || !preview || Boolean(execResult)}
                  onClick={() => void runExecute()}
                  className="rounded-lg bg-[#2E37A4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242c87] disabled:opacity-50"
                >
                  {busyMode === "execute"
                    ? "Applying..."
                    : execResult
                      ? "Applied"
                      : "2. Apply & Notify Now"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
