"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarX,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Send,
  Wallet,
  X,
} from "lucide-react";
import { AskCopilotButton } from "@/components/copilot/ask-copilot-button";
import { GoalCardPanel, type GoalCardTab } from "@/components/copilot/goal-card-panel";
import { MissionCardPanel } from "@/components/copilot/mission-card-panel";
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
  const defaultView: "ai" | "classic" = isOwnerOrAdmin ? "ai" : "classic";

  const [view, setView] = useState<"ai" | "classic">(defaultView);
  const [hydrated, setHydrated] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [goalCardTab, setGoalCardTab] = useState<GoalCardTab | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved === "ai" || saved === "classic") {
        setView(saved);
      }
    } catch {
      // ignore storage restrictions
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  function switchView(next: "ai" | "classic") {
    setView(next);
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      // ignore storage restrictions
    }
  }

  function handleAskSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    const text = prompt.trim();
    if (text.length < 2) return;
    setPrompt("");
    dispatchAskCopilot({
      title: "Morning command prompt",
      message: text,
      sourcePage: "/app",
    });
  }

  const firstName = (userName || "").trim().split(/\s+/)[0] || "Doctor";
  const hasAppointmentsReadError = snapshot.partialErrors.some((e) => e.toLowerCase().includes("appointment"));
  const formattedDate = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${snapshot.dateIst}T09:00:00+05:30`));

  // Avoid flashing the wrong layout before reading per-user preference on member accounts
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
              {snapshot.greetingPrefix}, {firstName}. {snapshot.attentionItems.length > 0 ? `${snapshot.attentionItems.length} attention item(s) ready in AI Home.` : "Your morning summary is ready."}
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-24">
      {/* Top Bar with Classic CRM Escape */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold text-[#2E37A4]">
            <span className="size-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
            {organizationName} · {formattedDate}
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {snapshot.greetingPrefix}, {firstName}.
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Here is today&apos;s live schedule and revenue snapshot. Ask anything or pick a quick action below.
          </p>
        </div>

        <button
          type="button"
          onClick={() => switchView("classic")}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
          aria-label="Close AI Home and switch to Classic CRM"
        >
          <LayoutDashboard className="size-3.5 text-slate-500" aria-hidden="true" />
          Classic CRM
          <X className="size-3.5 text-slate-500" aria-hidden="true" />
        </button>
      </div>

      {/* Partial Read Warning (Never silently show 0 on failed read) */}
      {snapshot.partialErrors.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <b className="font-semibold">Some live metrics could not be loaded:</b>{" "}
            {snapshot.partialErrors.join(" ")}
          </div>
        </div>
      )}

      {/* Proactive Attention Strip */}
      {snapshot.attentionItems.length > 0 && (
        <section
          aria-label="Items needing attention"
          className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Needs Your Attention ({snapshot.attentionItems.length})
            </h2>
            <Link href="/app/action-centre" className="text-xs font-semibold text-[#2E37A4] hover:underline">
              Open Action Centre
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {snapshot.attentionItems.map((item) => (
              <article
                key={item.id}
                className={`flex flex-col gap-2.5 rounded-lg border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                  item.severity === "critical"
                    ? "border-rose-200 bg-rose-50/70"
                    : "border-amber-200 bg-amber-50/60"
                }`}
              >
                <div className="min-w-0">
                  <b className="block text-xs font-bold text-slate-900">{item.title}</b>
                  <span className="mt-0.5 block text-xs text-slate-700">{item.detail}</span>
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
                      item.kind === "wallet_low" && !copilotAllowed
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
        </section>
      )}

      {isOwnerOrAdmin && <MissionCardPanel />}

      {/* Structured Morning Schedule & Revenue Table (SQL-first, ₹0 LLM Cost) */}
      <section
        aria-label="Today's doctor schedule and revenue"
        className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Today&apos;s Schedule &amp; Revenue</h2>
            <p className="text-xs text-slate-600">
              Live database snapshot · Online paid separated from expected pay-at-clinic
            </p>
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
        ) : snapshot.doctors.length === 0 ? (
          <div className="p-8 text-center">
            <b className="block text-sm font-bold text-slate-900">No active appointments booked for today yet</b>
            <span className="mt-1 block text-xs text-slate-600">
              New WhatsApp, web, and walk-in bookings will appear here automatically.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-slate-100 bg-white text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Doctor</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Booked</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Online Paid</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Pay at Clinic</th>
                  {isOwnerOrAdmin && <th className="px-4 py-2.5 text-right font-semibold">Est. Total</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {snapshot.doctors.map((row) => (
                  <tr key={row.doctorName} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{row.doctorName}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {row.booked} {row.completed > 0 && <span className="text-slate-500">({row.completed} done)</span>}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {isOwnerOrAdmin ? `${row.onlinePaidCount} (${formatInr(row.onlinePaidInr)})` : row.onlinePaidCount}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {isOwnerOrAdmin
                        ? `${row.payAtClinicCount} (${formatInr(row.payAtClinicExpectedInr)})`
                        : row.payAtClinicCount}
                    </td>
                    {isOwnerOrAdmin && (
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {formatInr(row.estimatedTotalInr)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/80 font-bold text-slate-900">
                <tr>
                  <td className="px-4 py-3">Today Total</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {snapshot.totals.booked}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {isOwnerOrAdmin
                      ? `${snapshot.totals.onlinePaidCount} (${formatInr(snapshot.totals.onlinePaidInr)})`
                      : snapshot.totals.onlinePaidCount}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {isOwnerOrAdmin
                      ? `${snapshot.totals.payAtClinicCount} (${formatInr(snapshot.totals.payAtClinicExpectedInr)})`
                      : snapshot.totals.payAtClinicCount}
                  </td>
                  {isOwnerOrAdmin && (
                    <td className="px-4 py-3 text-right tabular-nums text-[#2E37A4]">
                      {formatInr(snapshot.totals.estimatedTotalInr)}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {isOwnerOrAdmin && !hasAppointmentsReadError && (snapshot.totals.payAtClinicExpectedInr > 0 || snapshot.totals.refundedInr > 0) && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2 text-xs text-slate-600">
            {snapshot.totals.refundedInr > 0 && `Refunded today: ${formatInr(snapshot.totals.refundedInr)} · `}
            Collected in-clinic so far: {formatInr(snapshot.totals.collectedInClinicInr)} · Pending collection:{" "}
            {formatInr(snapshot.totals.pendingInr)}
          </div>
        )}
      </section>

      {/* Ask Bar (Only active when Copilot is included in plan; otherwise directs cleanly to CRM / Guide) */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
        {copilotAllowed ? (
          <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Copilot anything about today's schedule, revenue, alerts, or doctor leave..."
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:bg-white focus:outline-none"
              aria-label="Ask Clinic Copilot"
            />
            <button
              type="submit"
              disabled={prompt.trim().length < 2}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#2E37A4] px-4 text-xs font-semibold text-white transition hover:bg-[#232a82] disabled:opacity-50 cursor-pointer"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Ask
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-600">
            Live AI Copilot commands unlock on Voice Starter and Pro Growth Suite. Your SQL schedule, revenue table, and Product Guide remain available anytime.
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/app/campaigns"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Megaphone className="size-3.5 text-[#0F766E]" aria-hidden="true" />
            Broadcast
          </Link>
          <Link
            href="/app/reports"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BarChart3 className="size-3.5 text-[#2E37A4]" aria-hidden="true" />
            Reports
          </Link>
          <Link
            href="/app/quick-actions"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CalendarX className="size-3.5 text-rose-600" aria-hidden="true" />
            Doctor Leave
          </Link>
          {isOwnerOrAdmin && (
            <>
              <button
                type="button"
                aria-pressed={goalCardTab === "leave"}
                aria-expanded={goalCardTab === "leave"}
                onClick={() => setGoalCardTab((prev) => (prev === "leave" ? null : "leave"))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                  goalCardTab === "leave"
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <CalendarX className="size-3.5 text-[#2E37A4]" aria-hidden="true" />
                Preview Leave
              </button>
              <button
                type="button"
                aria-pressed={goalCardTab === "broadcast"}
                aria-expanded={goalCardTab === "broadcast"}
                onClick={() => setGoalCardTab((prev) => (prev === "broadcast" ? null : "broadcast"))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                  goalCardTab === "broadcast"
                    ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Megaphone className="size-3.5 text-[#0F766E]" aria-hidden="true" />
                Preview Broadcast
              </button>
              <Link
                href="/app/billing?action=topup&amount=1000&source=copilot"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Wallet className="size-3.5 text-[#0F766E]" aria-hidden="true" />
                Recharge Wallet
              </Link>
            </>
          )}
        </div>
      </section>

      {isOwnerOrAdmin && goalCardTab && (
        <GoalCardPanel
          initialTab={goalCardTab}
          todayIstDateKey={snapshot.dateIst}
          onClose={() => setGoalCardTab(null)}
        />
      )}
    </div>
  );
}
