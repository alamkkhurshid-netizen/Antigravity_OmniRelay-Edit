"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  ChevronDown,
  FileText,
  IndianRupee,
  LayoutGrid,
  List,
  MessageSquare,
  Stethoscope,
  X,
} from "lucide-react";

export interface ExecutiveDashboardData {
  organizationName: string;
  todayBookingsCount: number;
  doctorsToday: Array<{ doctorName: string; count: number; completed: number }>;
  totalRevenueTodayInr: number;
  cashRevenueTodayInr: number;
  onlineRevenueTodayInr: number;
  alarmsCount: number;
  unreviewedReportsCount: number;
  unreadNotifsCount: number;
  alarms: Array<{
    id: string;
    kind: "report" | "message" | "alert";
    title: string;
    subtitle: string;
    href: string;
    createdAt: string;
  }>;
  completionRatePct: number;
  noShowRatePct: number;
  pendingFollowupsCount: number;
  voiceWhatsappBookingsCount: number;
}

type CubeKey = "bookings" | "revenue" | "alarms" | "analytics";

export function ExecutiveDashboardSwitcher({
  data,
  children,
}: {
  data: ExecutiveDashboardData;
  children: React.ReactNode;
}) {
  const [viewMode, setViewMode] = useState<"executive" | "crm">("executive");
  const [activeCube, setActiveCube] = useState<CubeKey | null>("bookings");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("synthycon_dashboard_view_mode");
      if (saved === "crm" || saved === "executive") {
        setViewMode(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  function switchMode(mode: "executive" | "crm") {
    setViewMode(mode);
    try {
      window.localStorage.setItem("synthycon_dashboard_view_mode", mode);
    } catch {
      // ignore
    }
  }

  const formatInr = (amt: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amt);

  return (
    <div className="space-y-4">
      {/* View Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-900">{data.organizationName}</span>
          <span className="text-[11px] text-slate-400">·</span>
          <span className="text-[11px] font-medium text-slate-500">
            {viewMode === "executive" ? "4-Cube Executive View" : "Normal CRM View"}
          </span>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => switchMode("executive")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
              viewMode === "executive"
                ? "bg-[#071426] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <LayoutGrid className="size-3.5" /> 4-Cube View
          </button>
          <button
            type="button"
            onClick={() => switchMode("crm")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
              viewMode === "crm"
                ? "bg-[#071426] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <List className="size-3.5" /> Normal CRM View
          </button>
        </div>
      </div>

      {viewMode === "crm" ? (
        <>{children}</>
      ) : (
        <div className="space-y-4">
          {/* 4 Executive Cubes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Cube 1: Total Bookings Today */}
            <div
              onClick={() => setActiveCube(activeCube === "bookings" ? null : "bookings")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveCube(activeCube === "bookings" ? null : "bookings");
              }}
              className={`cursor-pointer rounded-2xl border p-4 transition shadow-xs flex flex-col justify-between bg-white ${
                activeCube === "bookings"
                  ? "border-[#087fb9] ring-2 ring-[#087fb9]/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Total Bookings Today
                </span>
                <span className="size-8 rounded-xl bg-[#087fb9]/10 text-[#087fb9] grid place-items-center">
                  <CalendarDays className="size-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-3xl font-black text-slate-900">{data.todayBookingsCount}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {data.doctorsToday.length} {data.doctorsToday.length === 1 ? "doctor" : "doctors"} in OPD today
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#087fb9] inline-flex items-center gap-1">
                  OPD Breakdown <ChevronDown className={`size-3 transition-transform ${activeCube === "bookings" ? "rotate-180" : ""}`} />
                </span>
                <Link
                  href="/app/appointments"
                  onClick={(e) => e.stopPropagation()}
                  className="text-slate-700 hover:text-[#087fb9] inline-flex items-center gap-0.5"
                >
                  Open OPD <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>

            {/* Cube 2: Total Revenue Today (Cash vs Online) */}
            <div
              onClick={() => setActiveCube(activeCube === "revenue" ? null : "revenue")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveCube(activeCube === "revenue" ? null : "revenue");
              }}
              className={`cursor-pointer rounded-2xl border p-4 transition shadow-xs flex flex-col justify-between bg-white ${
                activeCube === "revenue"
                  ? "border-emerald-600 ring-2 ring-emerald-600/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Total Revenue Today
                </span>
                <span className="size-8 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center">
                  <IndianRupee className="size-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-3xl font-black text-slate-900">
                  {formatInr(data.totalRevenueTodayInr)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Online {formatInr(data.onlineRevenueTodayInr)} · Cash {formatInr(data.cashRevenueTodayInr)}
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                <span className="text-emerald-700 inline-flex items-center gap-1">
                  Cash / Online <ChevronDown className={`size-3 transition-transform ${activeCube === "revenue" ? "rotate-180" : ""}`} />
                </span>
                <Link
                  href="/app/billing"
                  onClick={(e) => e.stopPropagation()}
                  className="text-slate-700 hover:text-emerald-700 inline-flex items-center gap-0.5"
                >
                  Billing <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>

            {/* Cube 3: Key Important Alarms */}
            <div
              onClick={() => setActiveCube(activeCube === "alarms" ? null : "alarms")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveCube(activeCube === "alarms" ? null : "alarms");
              }}
              className={`cursor-pointer rounded-2xl border p-4 transition shadow-xs flex flex-col justify-between bg-white ${
                activeCube === "alarms"
                  ? "border-rose-500 ring-2 ring-rose-500/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Key Important Alarms
                </span>
                <span
                  className={`size-8 rounded-xl grid place-items-center ${
                    data.alarmsCount > 0 ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Bell className="size-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-3xl font-black text-slate-900">{data.alarmsCount}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {data.unreviewedReportsCount} reports · {data.unreadNotifsCount} messages/alerts
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                <span className="text-rose-600 inline-flex items-center gap-1">
                  View Alarms <ChevronDown className={`size-3 transition-transform ${activeCube === "alarms" ? "rotate-180" : ""}`} />
                </span>
                <Link
                  href="/app/conversations"
                  onClick={(e) => e.stopPropagation()}
                  className="text-slate-700 hover:text-rose-600 inline-flex items-center gap-0.5"
                >
                  Inbox <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>

            {/* Cube 4: Quick Analytical Numbers */}
            <div
              onClick={() => setActiveCube(activeCube === "analytics" ? null : "analytics")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveCube(activeCube === "analytics" ? null : "analytics");
              }}
              className={`cursor-pointer rounded-2xl border p-4 transition shadow-xs flex flex-col justify-between bg-white ${
                activeCube === "analytics"
                  ? "border-[#F97316] ring-2 ring-[#F97316]/20"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Quick Analytics
                </span>
                <span className="size-8 rounded-xl bg-orange-50 text-[#F97316] grid place-items-center">
                  <Activity className="size-4" />
                </span>
              </div>
              <div className="mt-3">
                <div className="text-3xl font-black text-slate-900">{data.completionRatePct}%</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Completed · {data.pendingFollowupsCount} follow-ups due
                </div>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#F97316] inline-flex items-center gap-1">
                  Key Metrics <ChevronDown className={`size-3 transition-transform ${activeCube === "analytics" ? "rotate-180" : ""}`} />
                </span>
                <Link
                  href="/app/analytics"
                  onClick={(e) => e.stopPropagation()}
                  className="text-slate-700 hover:text-[#F97316] inline-flex items-center gap-0.5"
                >
                  Analytics <ArrowRight className="size-3" />
                </Link>
              </div>
            </div>
          </div>

          {/* Inline Drill-Down Panel */}
          {activeCube === "bookings" && (
            <div className="rounded-2xl border border-[#087fb9]/30 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Stethoscope className="size-4 text-[#087fb9]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Multi-Specialty OPD Today — Doctor-Wise Breakdown
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#087fb9] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#076da0]"
                  >
                    Open Appointments Queue <ArrowRight className="size-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveCube(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              {data.doctorsToday.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No OPD appointments scheduled for today yet.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {data.doctorsToday.map((doc) => (
                    <Link
                      key={doc.doctorName}
                      href="/app/appointments"
                      className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3 flex items-center justify-between transition"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">{doc.doctorName}</div>
                        <div className="text-[11px] text-slate-500">{doc.completed} completed today</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#087fb9]/10 text-[#087fb9] text-xs font-black">
                        {doc.count} {doc.count === 1 ? "visit" : "visits"}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeCube === "revenue" && (
            <div className="rounded-2xl border border-emerald-500/30 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Today&apos;s Revenue Breakup (Cash vs Online)
                </h3>
                <div className="flex items-center gap-2">
                  <Link
                    href="/app/billing"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Open Billing &amp; Invoices <ArrowRight className="size-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveCube(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase">Online (UPI / Card)</div>
                  <div className="text-xl font-black text-emerald-950 mt-1">
                    {formatInr(data.onlineRevenueTodayInr)}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[11px] font-bold text-amber-800 uppercase">Cash (Pay at Clinic)</div>
                  <div className="text-xl font-black text-amber-950 mt-1">
                    {formatInr(data.cashRevenueTodayInr)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900 text-white p-3">
                  <div className="text-[11px] font-bold text-slate-300 uppercase">Total Today</div>
                  <div className="text-xl font-black text-white mt-1">
                    {formatInr(data.totalRevenueTodayInr)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeCube === "alarms" && (
            <div className="rounded-2xl border border-rose-300 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Key Alarms — Patient Reports &amp; Messages
                </h3>
                <div className="flex items-center gap-2">
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#071426] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Reports Queue <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/conversations"
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Patient Inbox <ArrowRight className="size-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveCube(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              {data.alarms.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  All clear! No unreviewed patient reports or unread alerts right now.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.alarms.map((alarm) => (
                    <Link
                      key={alarm.id}
                      href={alarm.href}
                      className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`size-8 rounded-lg grid place-items-center shrink-0 ${
                            alarm.kind === "report"
                              ? "bg-teal-100 text-teal-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {alarm.kind === "report" ? (
                            <FileText className="size-4" />
                          ) : (
                            <MessageSquare className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate">{alarm.title}</div>
                          <div className="text-[11px] text-slate-500 truncate">{alarm.subtitle}</div>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#087fb9] shrink-0 inline-flex items-center gap-1">
                        Open <ArrowRight className="size-3" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeCube === "analytics" && (
            <div className="rounded-2xl border border-[#F97316]/30 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Quick Clinical &amp; Funnel Analytics</h3>
                <div className="flex items-center gap-2">
                  <Link
                    href="/app/analytics"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#ea580c]"
                  >
                    Open Deep Analytics <ArrowRight className="size-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveCube(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Completion Rate</div>
                  <div className="text-xl font-black text-emerald-700 mt-1">{data.completionRatePct}%</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">No-Show Rate</div>
                  <div className="text-xl font-black text-rose-600 mt-1">{data.noShowRatePct}%</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Follow-Ups Due</div>
                  <div className="text-xl font-black text-[#087fb9] mt-1">{data.pendingFollowupsCount}</div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Voice / WhatsApp</div>
                  <div className="text-xl font-black text-slate-900 mt-1">{data.voiceWhatsappBookingsCount}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
