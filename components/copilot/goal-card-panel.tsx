"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarX,
  CheckCircle2,
  Clock,
  Megaphone,
  ShieldCheck,
  X,
} from "lucide-react";
import { screenBroadcastNoteForPhi } from "@/lib/copilot/phi-screen";
import type {
  BroadcastCampaignType,
  BroadcastChannelChoice,
  BroadcastPreviewResult,
  BroadcastSegment,
  DoctorLeavePreviewResult,
  LeaveChannelChoice,
  LeaveShift,
} from "@/lib/copilot/goal-card-previews";

export type GoalCardTab = "leave" | "broadcast";

interface GoalCardPanelProps {
  initialTab: GoalCardTab;
  todayIstDateKey: string;
  onClose: () => void;
}

function addDaysIstKey(baseKey: string, days: number): string {
  const dt = new Date(`${baseKey}T12:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt);
}

function shortDateLabel(dateKey: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${dateKey}T12:00:00+05:30`));
}

export function GoalCardPanel({ initialTab, todayIstDateKey, onClose }: GoalCardPanelProps) {
  const [tab, setTab] = useState<GoalCardTab>(initialTab);

  // P1 Leave Preview state (starts with NO hidden default date)
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveShift, setLeaveShift] = useState<LeaveShift>("full_day");
  const [leaveDoctorQuery, setLeaveDoctorQuery] = useState("");
  const [leaveLocationId, setLeaveLocationId] = useState("");
  const [leaveChannel, setLeaveChannel] = useState<LeaveChannelChoice>("whatsapp_voice");
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leavePreview, setLeavePreview] = useState<DoctorLeavePreviewResult | null>(null);

  // 5-Step Broadcast Preview state
  const [bStep, setBStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [campaignType, setCampaignType] = useState<BroadcastCampaignType>("care");
  const [segment, setSegment] = useState<BroadcastSegment>("all");
  const [keyword, setKeyword] = useState("");
  const [bChannel, setBChannel] = useState<BroadcastChannelChoice>("whatsapp");
  const [messageNote, setMessageNote] = useState("");
  const [bLoading, setBLoading] = useState(false);
  const [bError, setBError] = useState<string | null>(null);
  const [bPreview, setBPreview] = useState<BroadcastPreviewResult | null>(null);

  const leaveReqRef = useRef(0);
  const leaveAbortRef = useRef<AbortController | null>(null);
  const broadcastReqRef = useRef(0);
  const broadcastAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return () => {
      leaveAbortRef.current?.abort();
      broadcastAbortRef.current?.abort();
    };
  }, []);

  const localPhiFindings = useMemo(() => screenBroadcastNoteForPhi(messageNote), [messageNote]);
  const tomorrowKey = addDaysIstKey(todayIstDateKey, 1);

  async function runLeavePreview(overrides?: {
    dateIst?: string;
    shift?: LeaveShift;
    doctorQuery?: string;
    locationId?: string;
    channelChoice?: LeaveChannelChoice;
  }) {
    const nextDate = overrides?.dateIst ?? leaveDate;
    const nextShift = overrides?.shift ?? leaveShift;
    const nextDoctor = overrides?.doctorQuery ?? leaveDoctorQuery;
    const nextLoc = overrides?.locationId ?? leaveLocationId;
    const nextChannel = overrides?.channelChoice ?? leaveChannel;

    const reqId = ++leaveReqRef.current;
    leaveAbortRef.current?.abort();
    const controller = new AbortController();
    leaveAbortRef.current = controller;

    setLeaveLoading(true);
    setLeaveError(null);
    setLeavePreview(null);
    try {
      const res = await fetch("/api/copilot/goal-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          kind: "doctor_leave",
          dateIst: nextDate,
          shift: nextShift,
          doctorQuery: nextDoctor,
          locationId: nextLoc || null,
          channelChoice: nextChannel,
        }),
      });
      const data = await res.json();
      if (reqId !== leaveReqRef.current) return;
      if (!res.ok) {
        setLeaveError(data?.error || "Could not load leave preview.");
        return;
      }
      setLeavePreview(data as DoctorLeavePreviewResult);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (reqId !== leaveReqRef.current) return;
      setLeaveError("Network error while loading leave preview.");
    } finally {
      if (reqId === leaveReqRef.current) {
        setLeaveLoading(false);
      }
    }
  }

  async function runBroadcastPreview() {
    const reqId = ++broadcastReqRef.current;
    broadcastAbortRef.current?.abort();
    const controller = new AbortController();
    broadcastAbortRef.current = controller;

    setBLoading(true);
    setBError(null);
    setBPreview(null);
    try {
      // Do not transmit raw user-typed draft note over HTTP; PHI check runs locally
      const res = await fetch("/api/copilot/goal-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          kind: "broadcast",
          campaignType,
          segment,
          keyword,
          channelChoice: bChannel,
        }),
      });
      const data = await res.json();
      if (reqId !== broadcastReqRef.current) return;
      if (!res.ok) {
        setBError(data?.error || "Could not load broadcast preview.");
        return;
      }
      setBPreview(data as BroadcastPreviewResult);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (reqId !== broadcastReqRef.current) return;
      setBError("Network error while loading broadcast preview.");
    } finally {
      if (reqId === broadcastReqRef.current) {
        setBLoading(false);
      }
    }
  }

  function invalidateLeavePreview() {
    leaveAbortRef.current?.abort();
    leaveReqRef.current += 1;
    setLeaveLoading(false);
    setLeavePreview(null);
    setLeaveError(null);
  }

  function invalidateBroadcastPreview() {
    broadcastAbortRef.current?.abort();
    broadcastReqRef.current += 1;
    setBLoading(false);
    setBPreview(null);
    setBError(null);
  }

  return (
    <section
      aria-label="Read-only Copilot Goal Card previews"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div role="tablist" aria-label="Goal Card preview types" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "leave"}
            onClick={() => setTab("leave")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === "leave"
                ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <CalendarX className="size-3.5" aria-hidden="true" />
            Doctor Leave Preview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "broadcast"}
            onClick={() => setTab("broadcast")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === "broadcast"
                ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Megaphone className="size-3.5" aria-hidden="true" />
            5-Step Broadcast Preview
          </button>
          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-slate-100 px-2.5 text-xs font-semibold text-slate-700">
            <ShieldCheck className="size-3.5 text-[#0F766E]" aria-hidden="true" />
            Read-only preview
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          aria-label="Close Goal Card preview"
        >
          Close
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {tab === "leave" ? (
        <div role="tabpanel" aria-label="Doctor Leave Preview" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="leave-date-input" className="block text-xs font-semibold text-slate-700">
                Explicit leave date (IST)
              </label>
              <input
                id="leave-date-input"
                type="date"
                value={leaveDate}
                onChange={(e) => {
                  setLeaveDate(e.target.value);
                  invalidateLeavePreview();
                }}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLeaveDate(todayIstDateKey);
                    void runLeavePreview({ dateIst: todayIstDateKey });
                  }}
                  className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Today ({shortDateLabel(todayIstDateKey)})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLeaveDate(tomorrowKey);
                    void runLeavePreview({ dateIst: tomorrowKey });
                  }}
                  className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Tomorrow ({shortDateLabel(tomorrowKey)})
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="leave-doctor-input" className="block text-xs font-semibold text-slate-700">
                Doctor name or ID
              </label>
              <input
                id="leave-doctor-input"
                type="text"
                maxLength={80}
                value={leaveDoctorQuery}
                onChange={(e) => {
                  setLeaveDoctorQuery(e.target.value);
                  invalidateLeavePreview();
                }}
                placeholder="e.g. Dr. Alam (leave blank to pick from list)"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Leave shift">
                {(["full_day", "morning", "evening"] as LeaveShift[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={leaveShift === s}
                    onClick={() => {
                      setLeaveShift(s);
                      invalidateLeavePreview();
                    }}
                    className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                      leaveShift === s
                        ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {s === "full_day" ? "Full Day" : s === "morning" ? "Morning" : "Evening"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Outreach channel preference">
              {([
                { id: "whatsapp", label: "WhatsApp only" },
                { id: "whatsapp_voice", label: "WA + Maya Voice" },
                { id: "substitute", label: "Substitute Doctor" },
              ] as Array<{ id: LeaveChannelChoice; label: string }>).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  aria-pressed={leaveChannel === ch.id}
                  onClick={() => {
                    setLeaveChannel(ch.id);
                    invalidateLeavePreview();
                  }}
                  className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    leaveChannel === ch.id
                      ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void runLeavePreview()}
              disabled={leaveLoading}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#2E37A4] bg-[#EEF0FA] px-4 text-xs font-semibold text-[#2E37A4] transition hover:bg-[#dfe4f6] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {leaveLoading ? "Checking..." : "Preview Impact"}
            </button>
          </div>

          {leaveLoading && (
            <p role="status" aria-live="polite" className="text-xs text-slate-600">
              Loading live read-only doctor leave preview...
            </p>
          )}

          {leaveError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              {leaveError}
            </div>
          )}

          {leavePreview && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              {leavePreview.partialErrors.length > 0 && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>{leavePreview.partialErrors.join(" ")}</span>
                </div>
              )}

              {leavePreview.availableLocations.length > 1 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Branch filter">
                  <span className="text-xs font-semibold text-slate-700">Branch:</span>
                  <button
                    type="button"
                    aria-pressed={!leaveLocationId}
                    onClick={() => {
                      setLeaveLocationId("");
                      void runLeavePreview({ locationId: "" });
                    }}
                    className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                      !leaveLocationId
                        ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    All branches
                  </button>
                  {leavePreview.availableLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      aria-pressed={leaveLocationId === loc.id}
                      onClick={() => {
                        setLeaveLocationId(loc.id);
                        void runLeavePreview({ locationId: loc.id });
                      }}
                      className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                        leaveLocationId === loc.id
                          ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      {loc.name}
                    </button>
                  ))}
                </div>
              )}

              {leavePreview.status === "ambiguous_doctor" && leavePreview.candidates && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800">{leavePreview.message}</p>
                  <div className="flex flex-wrap gap-2">
                    {leavePreview.candidates.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => {
                          setLeaveDoctorQuery(doc.name);
                          void runLeavePreview({ doctorQuery: doc.id });
                        }}
                        className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        {doc.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(leavePreview.status === "needs_date" || leavePreview.status === "not_found" || leavePreview.status === "error") && (
                <p role={leavePreview.status === "error" ? "alert" : undefined} className="text-xs font-medium text-slate-700">
                  {leavePreview.message}
                </p>
              )}

              {leavePreview.status === "ready" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <b className="text-sm font-bold text-slate-900">
                        {leavePreview.selectedDoctor?.name} · {leavePreview.dateDisplay} ({leavePreview.shift.replace("_", " ")})
                      </b>
                      <p className="text-xs text-slate-600">
                        Scope: {leavePreview.selectedLocationLabel}
                        {leavePreview.counts.untouchedSameDayCount > 0
                          ? ` · ${leavePreview.counts.untouchedSameDayCount} other same-day booking(s) unchanged`
                          : ""}
                      </p>
                    </div>
                    {leavePreview.snapshotHash && (
                      <span className="rounded-md bg-slate-200/70 px-2 py-1 font-mono text-xs text-slate-700">
                        snap:{leavePreview.snapshotHash}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Affected visits</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {leavePreview.counts.affectedAppointments}
                      </b>
                      {leavePreview.counts.sharedPhoneVisitsCount > 0 && (
                        <span className="text-xs text-slate-600">
                          {leavePreview.counts.sharedPhoneVisitsCount} share a phone
                        </span>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Selected reach</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {leavePreview.counts.selectedChannelReachable}
                      </b>
                      <span className="text-xs text-slate-600">
                        WA {leavePreview.counts.waEligible} · Voice {leavePreview.counts.voiceEligible} · Union {leavePreview.counts.unionReachable}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Needs desk review</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {leavePreview.counts.needsStaffReview}
                      </b>
                      <span className="text-xs text-slate-600">Opt-out never bypassed</span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Payment split</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {leavePreview.counts.prepaidCount} prepaid
                      </b>
                      <span className="text-xs text-slate-600">
                        {leavePreview.counts.payAtClinicCount} pay at clinic
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <Clock className="size-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      <span>
                        {leavePreview.voiceDispatchNote}
                        {leavePreview.voiceMinutesEstimate > 0
                          ? ` Est. voice load: ${leavePreview.voiceMinutesEstimate} min (2 min avg/call).`
                          : ""}
                      </span>
                    </div>
                    <div>{leavePreview.refundPolicyNote}</div>
                    {leavePreview.walletLowWarning && leavePreview.walletBalanceInr !== null && (
                      <div className="font-semibold text-amber-800">
                        Wallet balance is low (₹{leavePreview.walletBalanceInr.toLocaleString("en-IN")}).{" "}
                        <Link href="/app/billing?action=topup&amount=1000&source=copilot" className="underline">
                          Recharge ₹1,000
                        </Link>
                      </div>
                    )}
                    {leavePreview.hasEmergencyTemplate === false && (
                      <div className="text-amber-800">
                        Emergency WhatsApp template is not approved yet; only 24h open-chat patients can receive WA automatically.
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-slate-600">
                      Preview only: no slots blocked and no patients contacted.
                    </span>
                    <Link
                      href="/app/quick-actions"
                      className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open Quick Actions
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label="5-Step Broadcast Preview" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2" aria-label="Broadcast preview steps">
            {[
              { n: 1, label: "1. Content" },
              { n: 2, label: "2. Audience" },
              { n: 3, label: "3. Channels" },
              { n: 4, label: "4. Timing" },
              { n: 5, label: "5. Summary" },
            ].map((item) => (
              <button
                key={item.n}
                type="button"
                aria-current={bStep === item.n ? "step" : undefined}
                onClick={() => {
                  const next = item.n as 1 | 2 | 3 | 4 | 5;
                  setBStep(next);
                  if (next >= 4) void runBroadcastPreview();
                }}
                className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                  bStep === item.n
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {bStep === 1 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Campaign type">
                <button
                  type="button"
                  aria-pressed={campaignType === "care"}
                  onClick={() => {
                    setCampaignType("care");
                    invalidateBroadcastPreview();
                  }}
                  className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                    campaignType === "care"
                      ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  Care Recall (Utility)
                </button>
                <button
                  type="button"
                  aria-pressed={campaignType === "marketing"}
                  onClick={() => {
                    setCampaignType("marketing");
                    invalidateBroadcastPreview();
                  }}
                  className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                    campaignType === "marketing"
                      ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  Marketing Announcement
                </button>
              </div>
              <div>
                <label htmlFor="broadcast-note" className="block text-xs font-semibold text-slate-700">
                  Draft note (screened locally for Zero-PHI, never sent)
                </label>
                <textarea
                  id="broadcast-note"
                  rows={3}
                  maxLength={1000}
                  value={messageNote}
                  onChange={(e) => setMessageNote(e.target.value)}
                  placeholder="Enter a general announcement or recall note (no phone numbers, emails, or patient IDs)."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
                />
                {localPhiFindings.length > 0 && (
                  <p role="alert" className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    Zero-PHI check flagged your note: {localPhiFindings.join(", ")}. Remove personal identifiers before drafting.
                  </p>
                )}
              </div>
              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Brochure limit: <b>10 MB max</b> (JPEG, PNG, WebP, or PDF). Uploads go to a public CDN bucket in Campaigns, so do not attach patient reports or PHI.
              </p>
            </div>
          )}

          {bStep === 2 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Audience segment">
                {([
                  { id: "all", label: "All eligible patients" },
                  { id: "dormant", label: "Dormant (90+ days)" },
                  { id: "health", label: "Health concern keyword" },
                ] as Array<{ id: BroadcastSegment; label: string }>).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    aria-pressed={segment === seg.id}
                    onClick={() => {
                      setSegment(seg.id);
                      invalidateBroadcastPreview();
                    }}
                    className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                      segment === seg.id
                        ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
              {segment === "health" && (
                <div>
                  <label htmlFor="broadcast-keyword" className="block text-xs font-semibold text-slate-700">
                    Concern keyword
                  </label>
                  <input
                    id="broadcast-keyword"
                    type="text"
                    maxLength={60}
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value);
                      invalidateBroadcastPreview();
                    }}
                    placeholder="e.g. dental, vaccine, cardiac"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
                  />
                </div>
              )}
              <p className="text-xs text-slate-600">
                {campaignType === "marketing"
                  ? "Marketing broadcasts strictly require explicit marketing opt-in consent."
                  : "Care recalls respect WhatsApp/Voice opt-out suppression, Care Pass preferences, and care consent."}
              </p>
            </div>
          )}

          {bStep === 3 && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Broadcast channels">
                {([
                  { id: "whatsapp", label: "WhatsApp (0% markup)" },
                  { id: "voice", label: "Maya Voice" },
                  { id: "whatsapp_voice", label: "WhatsApp + Voice (union)" },
                ] as Array<{ id: BroadcastChannelChoice; label: string }>).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={bChannel === ch.id}
                    onClick={() => {
                      setBChannel(ch.id);
                      invalidateBroadcastPreview();
                    }}
                    className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                      bChannel === ch.id
                        ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-600">
                Email broadcast is not wired to patient profiles yet. Preview computes unique union reach across WhatsApp and Maya Voice.
              </p>
            </div>
          )}

          {(bStep === 4 || bStep === 5) && (
            <div className="space-y-3">
              {bLoading && (
                <p role="status" aria-live="polite" className="text-xs text-slate-600">
                  Calculating live read-only audience preview...
                </p>
              )}
              {bError && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  {bError}
                </div>
              )}
              {localPhiFindings.length > 0 && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  Zero-PHI check flagged your note: {localPhiFindings.join(", ")}. Remove personal identifiers before saving a broadcast draft.
                </div>
              )}
              {bPreview && bPreview.status === "error" && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  {bPreview.message || "Broadcast preview is unavailable right now."}
                </div>
              )}
              {bPreview && bPreview.status === "ready" && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  {bPreview.partialErrors.length > 0 && (
                    <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      {bPreview.partialErrors.join(" ")}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Matched segment</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {bPreview.counts.matchedSegment}
                      </b>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Reachable (union)</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {bPreview.counts.unionReachable}
                      </b>
                      <span className="text-xs text-slate-600">
                        WA {bPreview.counts.waEligible} · Voice {bPreview.counts.voiceEligible}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Opt-out excluded</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {bPreview.counts.optedOutExcluded}
                      </b>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <span className="block text-xs text-slate-600">Missing consent/phone</span>
                      <b className="mt-1 block text-lg font-bold tabular-nums text-slate-900">
                        {bPreview.counts.missingContactOrConsent}
                      </b>
                    </div>
                  </div>
                  <div className="space-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700">
                    <div className="flex items-center gap-1.5">
                      {bPreview.callingWindow.allowed ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                      ) : (
                        <Clock className="size-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                      )}
                      <span>
                        Window ({bPreview.callingWindow.windowLabel}):{" "}
                        {bPreview.callingWindow.allowed
                          ? "Open now."
                          : `Closed now (${bPreview.callingWindow.currentIstTime}); voice would hold until ${bPreview.callingWindow.nextOpenLabel}.`}
                      </span>
                    </div>
                    <div>
                      Est. Meta WA cost (illustrative, 0% markup):{" "}
                      <b>₹{bPreview.estimatedCostNote.whatsappIllustrativeInr.toLocaleString("en-IN")}</b>{" "}
                      (₹{bPreview.estimatedCostNote.whatsappRatePerMsgInr}/msg) · Est. voice: {bPreview.estimatedCostNote.voiceMinutesEstimate} min.
                    </div>
                    {bPreview.hasApprovedTemplate === false && (
                      <div className="text-amber-800">
                        No approved matching Meta template found yet. Sync a template before launching from Campaigns.
                      </div>
                    )}
                    <div className="text-slate-600">{bPreview.emailNote}</div>
                    {bPreview.snapshotHash && (
                      <div className="font-mono text-slate-600">snap:{bPreview.snapshotHash}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={bStep === 1}
              onClick={() => setBStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4 | 5)}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {bStep < 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(5, bStep + 1) as 1 | 2 | 3 | 4 | 5;
                    setBStep(next);
                    if (next >= 4) void runBroadcastPreview();
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#2E37A4] bg-[#EEF0FA] px-4 text-xs font-semibold text-[#2E37A4] hover:bg-[#dfe4f6] cursor-pointer"
                >
                  Next
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              ) : bPreview?.status === "ready" ? (
                <Link
                  href="/app/campaigns"
                  className="inline-flex h-9 items-center rounded-lg border border-[#2E37A4] bg-[#EEF0FA] px-4 text-xs font-semibold text-[#2E37A4] hover:bg-[#dfe4f6] whitespace-nowrap"
                >
                  Open Campaigns to Save Draft
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
