"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Send,
  Wallet,
  X,
} from "lucide-react";
import { AskCopilotButton } from "@/components/copilot/ask-copilot-button";
import { GoalCardPanel, type GoalCardTab } from "@/components/copilot/goal-card-panel";
import { MissionCardPanel } from "@/components/copilot/mission-card-panel";
import { MemoryDrawer } from "@/components/copilot/memory-drawer";
import { ActionsCatalogModal } from "@/components/copilot/actions-catalog-modal";
import {
  filterCatalogActionsForRole,
  type CopilotCatalogAction,
} from "@/lib/copilot/actions-catalog";
import { dispatchAskCopilot } from "@/lib/copilot/ask-copilot-event";
import type { MorningCommandSnapshot } from "@/lib/copilot/morning-snapshot";

interface AiCommandHomeProps {
  snapshot: MorningCommandSnapshot;
  organizationName: string;
  userName: string;
  userId: string;
  organizationId: string;
  memberRole: string;
  isVisitingDoctorOnly?: boolean;
  copilotAllowed: boolean;
  children: ReactNode;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function AiCommandHome({
  snapshot,
  organizationName,
  userName,
  userId,
  organizationId,
  memberRole,
  isVisitingDoctorOnly = false,
  copilotAllowed,
  children,
}: AiCommandHomeProps) {
  const roleKey = String(memberRole || "member").toLowerCase();
  const isOwnerOrAdmin = !isVisitingDoctorOnly && (roleKey === "owner" || roleKey === "admin");
  const storageKey = `synthycon:landing-view:${userId}:${organizationId}:${roleKey}`;
  const densityKey = `synthycon:density:${userId}:${organizationId}:${roleKey}`;
  const defaultView: "ai" | "classic" = isOwnerOrAdmin ? "ai" : "classic";

  const [view, setView] = useState<"ai" | "classic">(defaultView);
  const [density, setDensity] = useState<"calm" | "compact">("calm");
  const [hydrated, setHydrated] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [goalCardTab, setGoalCardTab] = useState<GoalCardTab | null>(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<string>("__all__");
  const [kpiFilter, setKpiFilter] = useState<"all" | "online" | "clinic" | "review">("all");
  const attentionRef = useRef<HTMLElement | null>(null);
  const scheduleRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "ai" || saved === "classic") {
        setView(saved);
      }
      const savedDensity = window.localStorage.getItem(densityKey);
      if (savedDensity === "calm" || savedDensity === "compact") {
        setDensity(savedDensity);
      }
    } catch {
      // ignore storage restrictions
    } finally {
      setHydrated(true);
    }
  }, [storageKey, densityKey]);

  // Mirror AI Home active state on <html> so lazy-loaded SynthyconGuide reads it immediately even if mounted late
  useEffect(() => {
    const active = hydrated && view === "ai";
    document.documentElement.dataset.aiHomeActive = active ? "true" : "false";
    window.dispatchEvent(new CustomEvent("synthycon:ai-home-state", { detail: { active } }));
    return () => {
      document.documentElement.dataset.aiHomeActive = "false";
      window.dispatchEvent(new CustomEvent("synthycon:ai-home-state", { detail: { active: false } }));
    };
  }, [hydrated, view]);

  function switchView(next: "ai" | "classic") {
    setView(next);
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      // ignore storage restrictions
    }
  }

  function toggleDensity() {
    const next = density === "calm" ? "compact" : "calm";
    setDensity(next);
    try {
      window.localStorage.setItem(densityKey, next);
    } catch {
      // ignore storage restrictions
    }
  }

  function sendPrompt(text: string) {
    const clean = text.trim();
    if (clean.length < 2) return;
    setPrompt("");
    dispatchAskCopilot({
      title: "Morning command prompt",
      message: clean,
      sourcePage: "/app",
    });
  }

  function handleAskSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    sendPrompt(prompt);
  }

  const firstName = (userName || "").trim().split(/\s+/)[0] || "Doctor";
  const hasAppointmentsReadError = snapshot.partialErrors.some((e) => e.toLowerCase().includes("appointment"));
  const hasNonApptReadError = snapshot.partialErrors.some((e) => !e.toLowerCase().includes("appointment"));
  const formattedDate = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${snapshot.dateIst}T09:00:00+05:30`));

  const isCompact = density === "compact";
  const cellPad = isCompact ? "px-3 py-2" : "px-4 py-3";
  const cardPad = isCompact ? "p-3" : "p-4";
  const visibleAttentionItems = snapshot.attentionItems.slice(0, 3);
  const hasLowWallet = visibleAttentionItems.some((i) => i.kind === "wallet_low");

  const availableActionsCount = useMemo(
    () => filterCatalogActionsForRole({ role: roleKey, isVisitingDoctorOnly }).length,
    [roleKey, isVisitingDoctorOnly]
  );

  const doctorOptions = useMemo(
    () => snapshot.doctors.map((d) => d.doctorName),
    [snapshot.doctors]
  );
  const activeDoctorName =
    selectedDoctor !== "__all__" && doctorOptions.includes(selectedDoctor)
      ? selectedDoctor
      : "__all__";

  const scopedDoctors = useMemo(() => {
    const byDoc =
      activeDoctorName === "__all__"
        ? snapshot.doctors
        : snapshot.doctors.filter((d) => d.doctorName === activeDoctorName);
    if (kpiFilter === "online") return byDoc.filter((d) => d.onlinePaidCount > 0);
    if (kpiFilter === "clinic") return byDoc.filter((d) => d.payAtClinicCount > 0);
    return byDoc;
  }, [snapshot.doctors, activeDoctorName, kpiFilter]);

  const scopedTotals = useMemo(() => {
    if (activeDoctorName === "__all__") return snapshot.totals;
    const match = snapshot.doctors.find((d) => d.doctorName === activeDoctorName);
    if (!match) return snapshot.totals;
    return {
      booked: match.booked,
      completed: match.completed,
      onlinePaidCount: match.onlinePaidCount,
      onlinePaidInr: match.onlinePaidInr,
      payAtClinicCount: match.payAtClinicCount,
      payAtClinicExpectedInr: match.payAtClinicExpectedInr,
      collectedInClinicInr: match.collectedInClinicInr,
      pendingInr: match.pendingInr,
      refundedInr: match.refundedInr,
      estimatedTotalInr: match.estimatedTotalInr,
    };
  }, [snapshot.doctors, snapshot.totals, activeDoctorName]);

  function handleKpiClick(next: "all" | "online" | "clinic" | "review") {
    setKpiFilter((prev) => (prev === next && next !== "all" ? "all" : next));
    if (next === "review") {
      attentionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else {
      scheduleRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function handleSelectCatalogAction(action: CopilotCatalogAction) {
    if (action.behavior === "unavailable") return;
    setCatalogOpen(false);
    if (action.inlineGoalTab && isOwnerOrAdmin) {
      setGoalCardTab(action.inlineGoalTab);
      return;
    }
    if (!copilotAllowed) return;
    sendPrompt(action.promptTemplate);
  }

  if (!hydrated && !isOwnerOrAdmin) {
    return <>{children}</>;
  }

  if (view === "classic") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <MessageSquare className="size-4 text-[#0F766E]" aria-hidden="true" />
            <span>
              {snapshot.greetingPrefix}, {firstName}.{" "}
              {snapshot.attentionItems.length > 0
                ? `${snapshot.attentionItems.length} attention item(s) ready in AI Home.`
                : "Your morning summary is ready."}
            </span>
          </div>
          <button
            type="button"
            onClick={() => switchView("ai")}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#2E37A4] px-3 text-xs font-semibold text-white transition hover:bg-[#232a82] cursor-pointer"
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Open AI Home
          </button>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className={`mx-auto flex w-full max-w-5xl flex-col ${isCompact ? "gap-3" : "gap-4"} pb-24`}>
      {/* 1. Calm Greeting Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-slate-600">
            {organizationName} · {formattedDate}
          </span>
          <h1 className={`${isCompact ? "text-xl" : "text-2xl"} font-bold tracking-tight text-slate-900`}>
            {snapshot.greetingPrefix}, {firstName}.
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doctorOptions.length > 0 && (
            <select
              value={activeDoctorName}
              onChange={(e) => setSelectedDoctor(e.target.value)}
              aria-label="Filter dashboard by doctor"
              className="h-9 max-w-[190px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/25 cursor-pointer"
            >
              <option value="__all__">All Doctors</option>
              {doctorOptions.map((doc) => (
                <option key={doc} value={doc}>
                  {doc}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setCatalogOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <ListChecks className="size-3.5 text-slate-500" aria-hidden="true" />
            Actions ({availableActionsCount})
          </button>
          <button
            type="button"
            onClick={toggleDensity}
            aria-pressed={isCompact}
            className="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Compact Desk
          </button>
          <button
            type="button"
            onClick={() => setMemoryOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Clock className="size-3.5 text-slate-500" aria-hidden="true" />
            {isOwnerOrAdmin ? "History & Reports" : "History"}
          </button>
          <button
            type="button"
            onClick={() => switchView("classic")}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            aria-label="Close AI Home and switch to Classic CRM"
          >
            <LayoutDashboard className="size-3.5 text-slate-500" aria-hidden="true" />
            Classic CRM
            <X className="size-3.5 text-slate-500" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Partial Read Warning (Never silently show 0 on failed read) */}
      {snapshot.partialErrors.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <b className="font-semibold">Some live metrics could not be loaded:</b>{" "}
            {snapshot.partialErrors.join(" ")}
          </div>
        </div>
      )}

      {/* 2. Conditional Attention Strip (shows clear empty message when user clicks Needs Review) */}
      {(snapshot.attentionItems.length > 0 || (kpiFilter === "review" && !hasNonApptReadError)) && (
        <section
          ref={attentionRef}
          aria-label="Items needing attention"
          className={`rounded-xl border bg-white ${cardPad} shadow-2xs ${
            kpiFilter === "review" ? "border-[#2E37A4]" : "border-slate-200/90"
          }`}
        >
          {snapshot.attentionItems.length === 0 ? (
            <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
              <span>All clear: 0 items need review right now.</span>
              <button
                type="button"
                onClick={() => setKpiFilter("all")}
                className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          ) : (
          <div className="flex flex-col gap-2">
            {visibleAttentionItems.map((item) => (
              <article
                key={item.id}
                className={`flex flex-col gap-2 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                  item.severity === "critical"
                    ? "border-rose-200 bg-rose-50/70"
                    : "border-amber-200 bg-amber-50/60"
                }`}
              >
                <div className="min-w-0">
                  <b className="block text-xs font-bold text-slate-900">{item.title}</b>
                  <span className="block text-xs text-slate-700">{item.detail}</span>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {item.errorCode && (
                    <AskCopilotButton
                      payload={{
                        title: item.title,
                        message: item.detail,
                        sourcePage: "/app",
                        alertCode: item.errorCode,
                        errorCode: item.errorCode,
                        eventSource: item.eventSource,
                        destinationHref: item.href,
                      }}
                    />
                  )}
                  <Link
                    href={item.href}
                    className={`inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                      item.kind === "wallet_low"
                        ? "bg-[#2E37A4] text-white hover:bg-[#232a82]"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {item.kind === "wallet_low" && <Wallet className="size-3.5" aria-hidden="true" />}
                    {item.ctaLabel}
                  </Link>
                </div>
              </article>
            ))}
          </div>
          )}
        </section>
      )}

      {/* 3. 4 Clickable KPI Stat Cards (SQL-first, 0 LLM cost, no rainbow fills) */}
      <section aria-label="Today's key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => handleKpiClick("all")}
          aria-pressed={kpiFilter === "all"}
          className={`rounded-xl border bg-white text-left transition ${cardPad} shadow-2xs hover:border-slate-300 cursor-pointer ${
            kpiFilter === "all" ? "border-[#2E37A4] ring-1 ring-[#2E37A4]/20" : "border-slate-200/90"
          }`}
        >
          <span className="block text-xs font-semibold text-slate-600">Booked Today</span>
          <b className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">
            {hasAppointmentsReadError ? "N/A" : scopedTotals.booked}
          </b>
        </button>
        <button
          type="button"
          onClick={() => handleKpiClick("online")}
          aria-pressed={kpiFilter === "online"}
          className={`rounded-xl border bg-white text-left transition ${cardPad} shadow-2xs hover:border-slate-300 cursor-pointer ${
            kpiFilter === "online" ? "border-[#2E37A4] ring-1 ring-[#2E37A4]/20" : "border-slate-200/90"
          }`}
        >
          <span className="block text-xs font-semibold text-slate-600">
            {isOwnerOrAdmin ? "Online Paid" : "Online Visits"}
          </span>
          <b className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">
            {hasAppointmentsReadError
              ? "N/A"
              : isOwnerOrAdmin
                ? formatInr(scopedTotals.onlinePaidInr)
                : scopedTotals.onlinePaidCount}
          </b>
        </button>
        <button
          type="button"
          onClick={() => handleKpiClick("clinic")}
          aria-pressed={kpiFilter === "clinic"}
          className={`rounded-xl border bg-white text-left transition ${cardPad} shadow-2xs hover:border-slate-300 cursor-pointer ${
            kpiFilter === "clinic" ? "border-[#2E37A4] ring-1 ring-[#2E37A4]/20" : "border-slate-200/90"
          }`}
        >
          <span className="block text-xs font-semibold text-slate-600">
            {isOwnerOrAdmin ? "Pay at Clinic" : "Clinic Visits"}
          </span>
          <b className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">
            {hasAppointmentsReadError
              ? "N/A"
              : isOwnerOrAdmin
                ? formatInr(scopedTotals.payAtClinicExpectedInr)
                : scopedTotals.payAtClinicCount}
          </b>
        </button>
        <button
          type="button"
          onClick={() => handleKpiClick("review")}
          aria-pressed={kpiFilter === "review"}
          className={`rounded-xl border bg-white text-left transition ${cardPad} shadow-2xs hover:border-slate-300 cursor-pointer ${
            kpiFilter === "review" ? "border-[#2E37A4] ring-1 ring-[#2E37A4]/20" : "border-slate-200/90"
          }`}
        >
          <span className="block text-xs font-semibold text-slate-600">Needs Review</span>
          <b className="mt-1 block text-2xl font-bold tabular-nums text-slate-900">
            {hasNonApptReadError && snapshot.attentionItems.length === 0
              ? "N/A"
              : `${snapshot.attentionItems.length}${hasNonApptReadError ? "+" : ""}`}
          </b>
        </button>
      </section>

      {/* 4. Active Mission Strip (renders only when durable runs exist) */}
      {isOwnerOrAdmin && <MissionCardPanel />}

      {/* 5. Calm Doctor Schedule Table */}
      <section
        ref={scheduleRef}
        aria-label={isOwnerOrAdmin ? "Today's doctor schedule and revenue" : "Today's doctor schedule"}
        className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs"
      >
        <header className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 ${cellPad}`}>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {activeDoctorName === "__all__" ? "Today's Schedule" : `${activeDoctorName} · Schedule`}
            </h2>
            {(kpiFilter === "online" || kpiFilter === "clinic") && (
              <button
                type="button"
                onClick={() => setKpiFilter("all")}
                className="inline-flex h-6 items-center gap-1 rounded-full border border-[#2E37A4]/30 bg-[#EEF0FA] px-2 text-[11px] font-semibold text-[#2E37A4] cursor-pointer"
              >
                {kpiFilter === "online" ? "Online Paid filter" : "Pay at Clinic filter"}
                <X className="size-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <Link
            href="/app/appointments"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Appointments <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </header>

        {hasAppointmentsReadError ? (
          <div className="p-6 text-center text-xs font-medium text-amber-800">
            Schedule could not be loaded right now. Please refresh or open Classic CRM.
          </div>
        ) : scopedDoctors.length === 0 ? (
          <div className="p-6 text-center">
            <b className="block text-sm font-bold text-slate-900">
              {kpiFilter === "online"
                ? "No online-paid visits matching this filter yet"
                : kpiFilter === "clinic"
                  ? "No pay-at-clinic visits matching this filter yet"
                  : "No active appointments booked for today yet"}
            </b>
            <span className="mt-1 block text-xs text-slate-600">
              {kpiFilter !== "all"
                ? "Clear the filter chip above to view all scheduled doctors."
                : "New WhatsApp, web, and walk-in bookings will appear here automatically."}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-white text-slate-600">
                <tr>
                  <th className={cellPad + " font-semibold"}>Doctor</th>
                  <th className={cellPad + " text-right font-semibold"}>Booked</th>
                  <th className={cellPad + " text-right font-semibold"}>Online Paid</th>
                  <th className={cellPad + " text-right font-semibold"}>Pay at Clinic</th>
                  {isOwnerOrAdmin && <th className={cellPad + " text-right font-semibold"}>Est. Total</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {scopedDoctors.map((row) => (
                  <tr key={row.doctorName} className="hover:bg-slate-50/70">
                    <td className={cellPad + " font-semibold text-slate-900"}>{row.doctorName}</td>
                    <td className={cellPad + " text-right tabular-nums"}>
                      {row.booked} {row.completed > 0 && <span className="text-slate-500">({row.completed} done)</span>}
                    </td>
                    <td className={cellPad + " text-right tabular-nums"}>
                      {isOwnerOrAdmin ? `${row.onlinePaidCount} (${formatInr(row.onlinePaidInr)})` : row.onlinePaidCount}
                    </td>
                    <td className={cellPad + " text-right tabular-nums"}>
                      {isOwnerOrAdmin
                        ? `${row.payAtClinicCount} (${formatInr(row.payAtClinicExpectedInr)})`
                        : row.payAtClinicCount}
                    </td>
                    {isOwnerOrAdmin && (
                      <td className={cellPad + " text-right font-bold tabular-nums text-slate-900"}>
                        {formatInr(row.estimatedTotalInr)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {isOwnerOrAdmin && !hasAppointmentsReadError && (scopedTotals.payAtClinicExpectedInr > 0 || scopedTotals.refundedInr > 0) && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-xs text-slate-600">
            {scopedTotals.refundedInr > 0 && `Refunded today: ${formatInr(scopedTotals.refundedInr)} · `}
            Collected in-clinic: {formatInr(scopedTotals.collectedInClinicInr)} · Pending:{" "}
            {formatInr(scopedTotals.pendingInr)}
          </div>
        )}
      </section>

      {/* Optional inline Goal Card Preview (opens ONLY when clicked) */}
      {isOwnerOrAdmin && goalCardTab && (
        <GoalCardPanel
          initialTab={goalCardTab}
          todayIstDateKey={snapshot.dateIst}
          onClose={() => setGoalCardTab(null)}
        />
      )}

      {/* 6. Clean Prompt Composer + Exactly 3 Quiet Chips (zero duplicate buttons) */}
      <section className={`rounded-xl border border-slate-200/90 bg-white ${cardPad} shadow-2xs`}>
        <div className="mb-2.5 flex flex-wrap gap-2">
          {copilotAllowed && (
            <button
              type="button"
              onClick={() =>
                sendPrompt(
                  isOwnerOrAdmin
                    ? "Show today's revenue split and bookings summary"
                    : "Show today's clinic schedule"
                )
              }
              className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isOwnerOrAdmin ? "Today's revenue" : "Today's schedule"}
            </button>
          )}
          {isOwnerOrAdmin && (
            <>
              <button
                type="button"
                aria-pressed={goalCardTab === "leave"}
                aria-expanded={goalCardTab === "leave"}
                onClick={() => setGoalCardTab((prev) => (prev === "leave" ? null : "leave"))}
                className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  goalCardTab === "leave"
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Doctor leave
              </button>
              <button
                type="button"
                aria-pressed={goalCardTab === "broadcast"}
                aria-expanded={goalCardTab === "broadcast"}
                onClick={() => setGoalCardTab((prev) => (prev === "broadcast" ? null : "broadcast"))}
                className={`inline-flex h-8 items-center rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                  goalCardTab === "broadcast"
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Draft broadcast
              </button>
            </>
          )}
        </div>

        {copilotAllowed ? (
          <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Copilot anything about today's schedule, alerts, or doctors..."
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
              aria-label="Ask Clinic Copilot"
            />
            <button
              type="submit"
              disabled={prompt.trim().length < 2}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                hasLowWallet
                  ? "border border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4] hover:bg-[#dfe4f6]"
                  : "bg-[#2E37A4] text-white hover:bg-[#232a82]"
              }`}
            >
              <Send className="size-3.5" aria-hidden="true" />
              Ask
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-600">
            Live AI Copilot commands unlock on Voice Starter and Pro Growth Suite. Your SQL schedule, previews, and reports remain available anytime.
          </p>
        )}
      </section>

      <ActionsCatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        role={roleKey}
        isVisitingDoctorOnly={isVisitingDoctorOnly}
        canOpenInlineGoals={isOwnerOrAdmin}
        copilotAllowed={copilotAllowed}
        onSelectAction={handleSelectCatalogAction}
      />

      <MemoryDrawer
        open={memoryOpen}
        isOwnerOrAdmin={isOwnerOrAdmin}
        onClose={() => setMemoryOpen(false)}
      />
    </div>
  );
}
