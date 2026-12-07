"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  FileText,
  IndianRupee,
  LayoutGrid,
  List,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  RotateCw,
  Stethoscope,
  UsersRound,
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
  whatsappMonth: {
    totalSent: number;
    directChatsSent: number;
    remindersSent: number;
    successRatePct: number | null;
    reminderBreakdown: Array<{ label: string; count: number }>;
  };
  voiceMonth: {
    totalMinutes: number;
    totalCalls: number;
    inboundMinutes: number;
    inboundCalls: number;
    outboundMinutes: number;
    outboundCalls: number;
    successRatePct: number | null;
  };
}

type SquareKey = "bookings" | "revenue" | "alarms" | "analytics" | "whatsapp" | "voice";

export function ExecutiveDashboardSwitcher({
  data,
  children,
}: {
  data: ExecutiveDashboardData;
  children: React.ReactNode;
}) {
  const [viewMode, setViewMode] = useState<"executive" | "crm">("executive");
  const [flippedSquare, setFlippedSquare] = useState<SquareKey | null>(null);
  const [flipping, setFlipping] = useState(false);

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
    setFlippedSquare(null);
    try {
      window.localStorage.setItem("synthycon_dashboard_view_mode", mode);
    } catch {
      // ignore
    }
  }

  function openSquare(key: SquareKey) {
    setFlipping(true);
    setFlippedSquare(key);
    setTimeout(() => setFlipping(false), 380);
  }

  const formatInr = (amt: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amt);

  const onlinePct =
    data.totalRevenueTodayInr > 0
      ? Math.round((data.onlineRevenueTodayInr / data.totalRevenueTodayInr) * 100)
      : 0;
  const cashPct = data.totalRevenueTodayInr > 0 ? 100 - onlinePct : 0;

  return (
    <div className="space-y-4">
      <style jsx global>{`
        @keyframes synthyconFlipExpand {
          0% {
            opacity: 0.35;
            transform: perspective(1100px) rotateY(-85deg) scale(0.95);
          }
          100% {
            opacity: 1;
            transform: perspective(1100px) rotateY(0deg) scale(1);
          }
        }
        .synthycon-flip-page {
          animation: synthyconFlipExpand 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* Top View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-900">{data.organizationName}</span>
          <span className="text-[11px] text-slate-400">·</span>
          <span className="text-[11px] font-medium text-slate-500">
            {viewMode === "executive" ? "Executive Dashboard" : "Normal CRM View"}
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
            <LayoutGrid className="size-3.5" /> Executive Dashboard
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
      ) : flippedSquare === null ? (
        /* 2x2 SQUARE-IN-SQUARE GRID */
        <div className="mx-auto w-full max-w-3xl">
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            {/* Square 1: Total Bookings Today */}
            <button
              type="button"
              onClick={() => openSquare("bookings")}
              className="group aspect-square rounded-3xl border border-slate-200 bg-gradient-to-br from-[#071426] via-[#0B2A4A] to-[#0E3A5D] p-4 sm:p-6 text-left text-white shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-xl flex flex-col justify-between"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#18bfc5]">
                  Bookings Today
                </span>
                <span className="size-8 sm:size-9 rounded-xl bg-white/10 text-[#18bfc5] grid place-items-center">
                  <CalendarDays className="size-4 sm:size-5" />
                </span>
              </div>

              <div>
                <div className="text-3xl sm:text-5xl font-black tracking-tight text-white">
                  {data.todayBookingsCount}
                </div>
                <div className="mt-1.5 space-y-1 text-[11px] sm:text-xs text-slate-300">
                  <div className="font-semibold text-white/90">
                    {data.doctorsToday.length} {data.doctorsToday.length === 1 ? "Doctor" : "Doctors"} in OPD
                  </div>
                  {data.doctorsToday.slice(0, 2).map((doc) => (
                    <div key={doc.doctorName} className="truncate text-[10px] sm:text-[11px] text-slate-300">
                      • {doc.doctorName}: <strong className="text-white">{doc.count}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-white/10 text-[10px] sm:text-xs font-bold text-[#18bfc5]">
                <span>Flip for OPD Summary</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>

            {/* Square 2: Total Revenue Today */}
            <button
              type="button"
              onClick={() => openSquare("revenue")}
              className="group aspect-square rounded-3xl border border-emerald-200 bg-white p-4 sm:p-6 text-left shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-emerald-400 hover:shadow-xl flex flex-col justify-between"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  Revenue Today
                </span>
                <span className="size-8 sm:size-9 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center">
                  <IndianRupee className="size-4 sm:size-5" />
                </span>
              </div>

              <div>
                <div className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
                  {formatInr(data.totalRevenueTodayInr)}
                </div>
                <div className="mt-2 space-y-1 text-[10px] sm:text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Online (UPI/Card)</span>
                    <strong className="text-emerald-700">{formatInr(data.onlineRevenueTodayInr)}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Cash (At Clinic)</span>
                    <strong className="text-amber-700">{formatInr(data.cashRevenueTodayInr)}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-slate-100 text-[10px] sm:text-xs font-bold text-emerald-700">
                <span>Flip for Breakup</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>

            {/* Square 3: Key Important Alarms */}
            <button
              type="button"
              onClick={() => openSquare("alarms")}
              className="group aspect-square rounded-3xl border border-rose-200 bg-white p-4 sm:p-6 text-left shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-rose-400 hover:shadow-xl flex flex-col justify-between"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-rose-600">
                  Key Alarms
                </span>
                <span
                  className={`size-8 sm:size-9 rounded-xl grid place-items-center ${
                    data.alarmsCount > 0 ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Bell className="size-4 sm:size-5" />
                </span>
              </div>

              <div>
                <div className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900">
                  {data.alarmsCount}
                </div>
                <div className="mt-2 space-y-1 text-[10px] sm:text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Uploaded Reports</span>
                    <strong className="text-teal-700">{data.unreviewedReportsCount}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Patient Messages</span>
                    <strong className="text-rose-600">{data.unreadNotifsCount}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-slate-100 text-[10px] sm:text-xs font-bold text-rose-600">
                <span>Flip for Alerts</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>

            {/* Square 4: Quick Analytical Numbers */}
            <button
              type="button"
              onClick={() => openSquare("analytics")}
              className="group aspect-square rounded-3xl border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-amber-50 p-4 sm:p-6 text-left shadow-lg transition-all duration-300 hover:-translate-y-1 hover:border-[#F97316] hover:shadow-xl flex flex-col justify-between"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#C2410C]">
                  Quick Analytics
                </span>
                <span className="size-8 sm:size-9 rounded-xl bg-[#F97316]/15 text-[#F97316] grid place-items-center">
                  <Activity className="size-4 sm:size-5" />
                </span>
              </div>

              <div>
                <div className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900">
                  {data.completionRatePct}%
                </div>
                <div className="mt-2 space-y-1 text-[10px] sm:text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>No-Show Rate</span>
                    <strong className="text-rose-600">{data.noShowRatePct}%</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Follow-Ups Due</span>
                    <strong className="text-[#087fb9]">{data.pendingFollowupsCount}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-orange-200/60 text-[10px] sm:text-xs font-bold text-[#C2410C]">
                <span>Flip for KPIs</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>
          </div>

          {/* Bottom Monthly Channel Usage Row (WhatsApp + Voice AI) */}
          <div className="mt-3 sm:mt-5 grid grid-cols-2 gap-3 sm:gap-5">
            {/* Card 5: WhatsApp Messages Sent (Current Month) */}
            <button
              type="button"
              onClick={() => openSquare("whatsapp")}
              className="group rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 p-4 sm:p-5 text-left shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-lg flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  WhatsApp · This Month
                </span>
                <span className="size-8 rounded-xl bg-emerald-100 text-emerald-700 grid place-items-center">
                  <MessageCircle className="size-4" />
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
                    {data.whatsappMonth.totalSent}
                  </span>
                  {data.whatsappMonth.successRatePct !== null && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                      {data.whatsappMonth.successRatePct}% OK
                    </span>
                  )}
                </div>
                <div className="mt-1.5 space-y-0.5 text-[10px] sm:text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Reminders</span>
                    <strong className="text-slate-900">{data.whatsappMonth.remindersSent}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Inbox Replies</span>
                    <strong className="text-slate-900">{data.whatsappMonth.directChatsSent}</strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-emerald-200/60 text-[10px] sm:text-xs font-bold text-emerald-700">
                <span>Flip for Breakup</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>

            {/* Card 6: Voice Agent Minutes Used (Current Month) */}
            <button
              type="button"
              onClick={() => openSquare("voice")}
              className="group rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50/70 via-white to-indigo-50/60 p-4 sm:p-5 text-left shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:border-[#087fb9] hover:shadow-lg flex flex-col justify-between space-y-3"
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#087fb9]">
                  Voice Mins · This Month
                </span>
                <span className="size-8 rounded-xl bg-sky-100 text-[#087fb9] grid place-items-center">
                  <PhoneCall className="size-4" />
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
                    {data.voiceMonth.totalMinutes}m
                  </span>
                  {data.voiceMonth.successRatePct !== null && (
                    <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-[#087fb9] text-[10px] font-extrabold">
                      {data.voiceMonth.successRatePct}% OK
                    </span>
                  )}
                </div>
                <div className="mt-1.5 space-y-0.5 text-[10px] sm:text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span>Inbound</span>
                    <strong className="text-slate-900">
                      {data.voiceMonth.inboundMinutes}m ({data.voiceMonth.inboundCalls})
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Outbound</span>
                    <strong className="text-slate-900">
                      {data.voiceMonth.outboundMinutes}m ({data.voiceMonth.outboundCalls})
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between w-full pt-2 border-t border-sky-200/60 text-[10px] sm:text-xs font-bold text-[#087fb9]">
                <span>Flip for Breakup</span>
                <RotateCw className="size-3.5 group-hover:rotate-90 transition-transform" />
              </div>
            </button>
          </div>
        </div>
      ) : (
        /* FLIPPED FULL-PAGE SUMMARY VIEW */
        <div
          key={flippedSquare}
          className={`synthycon-flip-page rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xl min-h-[70vh] flex flex-col justify-between space-y-6 ${
            flipping ? "pointer-events-none" : ""
          }`}
        >
          {/* Top Navigation inside Flipped Full Page */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setFlippedSquare(null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-white transition"
              >
                <ArrowLeft className="size-3.5" /> Back to 4 Squares
              </button>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "bookings", label: "Bookings" },
                    { key: "revenue", label: "Revenue" },
                    { key: "alarms", label: `Alarms (${data.alarmsCount})` },
                    { key: "analytics", label: "Analytics" },
                    { key: "whatsapp", label: "WhatsApp" },
                    { key: "voice", label: "Voice AI" },
                  ] as Array<{ key: SquareKey; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => openSquare(tab.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      flippedSquare === tab.key
                        ? "bg-[#087fb9] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* FULL SUMMARY CONTENT BY SQUARE */}
            {flippedSquare === "bookings" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#087fb9]">
                      Multi-Specialty OPD Summary Today
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                      {data.todayBookingsCount} Total Bookings Today
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Doctor-wise patient load across {data.doctorsToday.length} active OPD{" "}
                      {data.doctorsToday.length === 1 ? "doctor" : "doctors"}.
                    </p>
                  </div>
                </div>

                {data.doctorsToday.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                    No OPD bookings scheduled for today yet.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {data.doctorsToday.map((doc) => (
                      <Link
                        key={doc.doctorName}
                        href="/app/appointments"
                        className="rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-4 flex items-center justify-between transition"
                      >
                        <div className="flex items-center gap-3">
                          <span className="size-10 rounded-xl bg-[#087fb9]/10 text-[#087fb9] grid place-items-center">
                            <Stethoscope className="size-5" />
                          </span>
                          <div>
                            <div className="text-sm font-extrabold text-slate-900">{doc.doctorName}</div>
                            <div className="text-xs text-slate-500">{doc.completed} completed today</div>
                          </div>
                        </div>
                        <span className="px-3 py-1 rounded-xl bg-[#071426] text-white text-xs font-black">
                          {doc.count}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087fb9] hover:bg-[#076da0] px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Appointments Queue <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/clinic-operations"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Doctor OPD Roster <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/contacts"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Patient Directory <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {flippedSquare === "revenue" && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    Daily Financial Collection Summary
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    {formatInr(data.totalRevenueTodayInr)} Total Revenue Today
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time split between Online (UPI/Razorpay/Cashfree) and Cash (Pay at Clinic).
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                    <div className="text-xs font-bold text-emerald-700 uppercase">Online Payments ({onlinePct}%)</div>
                    <div className="text-2xl font-black text-emerald-950 mt-1">
                      {formatInr(data.onlineRevenueTodayInr)}
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-1">UPI, Cards &amp; NetBanking</div>
                  </div>
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4">
                    <div className="text-xs font-bold text-amber-800 uppercase">Cash at Clinic ({cashPct}%)</div>
                    <div className="text-2xl font-black text-amber-950 mt-1">
                      {formatInr(data.cashRevenueTodayInr)}
                    </div>
                    <div className="text-[11px] text-amber-800 mt-1">Front-desk collected</div>
                  </div>
                  <div className="rounded-2xl bg-[#071426] text-white p-4">
                    <div className="text-xs font-bold text-[#18bfc5] uppercase">Gross Today</div>
                    <div className="text-2xl font-black text-white mt-1">
                      {formatInr(data.totalRevenueTodayInr)}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">Across {data.todayBookingsCount} OPD visits</div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/billing"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Billing &amp; Invoices <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    View Appointment Payments <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {flippedSquare === "alarms" && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-rose-600">
                    Urgent Clinic Attention Required
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    {data.alarmsCount} Key Alarms &amp; Patient Alerts
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Click any uploaded patient report or message below to jump straight to the action screen.
                  </p>
                </div>

                {data.alarms.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                    All caught up! No unreviewed patient reports or unread messages right now.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data.alarms.map((alarm) => (
                      <Link
                        key={alarm.id}
                        href={alarm.href}
                        className="rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 p-3.5 flex items-center justify-between gap-3 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`size-9 rounded-xl grid place-items-center shrink-0 ${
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
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {alarm.title}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{alarm.subtitle}</div>
                          </div>
                        </div>
                        <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#087fb9] shrink-0 inline-flex items-center gap-1">
                          Open <ArrowRight className="size-3" />
                        </span>
                      </Link>
                    ))}
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#071426] px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Follow-Up Reports Queue <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/conversations"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Patient Inbox <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {flippedSquare === "analytics" && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#C2410C]">
                    Clinical &amp; Automation Performance
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    {data.completionRatePct}% Consultation Completion Rate
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live operational ratios across OPD visits, follow-ups, Voice AI, and WhatsApp.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-emerald-700">Completion Rate</div>
                    <div className="text-2xl font-black text-emerald-950 mt-1">{data.completionRatePct}%</div>
                  </div>
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-rose-700">No-Show Rate</div>
                    <div className="text-2xl font-black text-rose-950 mt-1">{data.noShowRatePct}%</div>
                  </div>
                  <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-[#087fb9]">Follow-Ups Due</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">{data.pendingFollowupsCount}</div>
                  </div>
                  <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-[#C2410C]">Voice / WhatsApp</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">{data.voiceWhatsappBookingsCount}</div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/analytics"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F97316] hover:bg-[#ea580c] px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Deep Analytics <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/care-plans"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Follow-Up Care Plans <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Broadcast Campaigns <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {flippedSquare === "whatsapp" && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    Current Month WhatsApp Cloud Usage
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    {data.whatsappMonth.totalSent} WhatsApp Messages Sent This Month
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Category breakup across automated clinic reminders and direct inbox replies.
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-emerald-700">Automated Reminders</div>
                    <div className="text-2xl font-black text-emerald-950 mt-1">
                      {data.whatsappMonth.remindersSent}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-teal-700">Direct Inbox Replies</div>
                    <div className="text-2xl font-black text-teal-950 mt-1">
                      {data.whatsappMonth.directChatsSent}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#071426] text-white p-4">
                    <div className="text-[11px] font-bold uppercase text-[#18bfc5]">Delivery Success Rate</div>
                    <div className="text-2xl font-black text-white mt-1">
                      {data.whatsappMonth.successRatePct !== null
                        ? `${data.whatsappMonth.successRatePct}%`
                        : "—"}
                    </div>
                  </div>
                </div>

                {data.whatsappMonth.reminderBreakdown.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="text-xs font-extrabold text-slate-800">Reminder Category Breakup</div>
                    <div className="grid sm:grid-cols-3 gap-2">
                      {data.whatsappMonth.reminderBreakdown.map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <span className="capitalize text-slate-600 font-medium">{item.label}</span>
                          <strong className="text-slate-900">{item.count}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/conversations"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open WhatsApp Inbox <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Broadcast Campaigns <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/appointments"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Reminder Queue <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {flippedSquare === "voice" && (
              <div className="space-y-5">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#087fb9]">
                    Current Month Voice Agent (Maya) Usage
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                    {data.voiceMonth.totalMinutes} Voice Minutes Used ({data.voiceMonth.totalCalls} Calls)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Inbound vs Outbound minute breakup and call outcome success rate for this month.
                  </p>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-[#087fb9]">Inbound Minutes</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">
                      {data.voiceMonth.inboundMinutes}m
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Across {data.voiceMonth.inboundCalls} inbound calls
                    </div>
                  </div>
                  <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4">
                    <div className="text-[11px] font-bold uppercase text-indigo-700">Outbound Minutes</div>
                    <div className="text-2xl font-black text-slate-900 mt-1">
                      {data.voiceMonth.outboundMinutes}m
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Across {data.voiceMonth.outboundCalls} outbound calls
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#071426] text-white p-4">
                    <div className="text-[11px] font-bold uppercase text-[#18bfc5]">Call Success Rate</div>
                    <div className="text-2xl font-black text-white mt-1">
                      {data.voiceMonth.successRatePct !== null
                        ? `${data.voiceMonth.successRatePct}%`
                        : "—"}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1">Booked / completed / resolved</div>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <Link
                    href="/app/agents"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087fb9] hover:bg-[#076da0] px-4 py-2.5 text-xs font-extrabold text-white"
                  >
                    Open Voice AI Logs &amp; Config <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/analytics"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Voice Analytics <ArrowRight className="size-3.5" />
                  </Link>
                  <Link
                    href="/app/campaigns"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800"
                  >
                    Outbound Voice Campaigns <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Connected Footer Links Bar */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <UsersRound className="size-3.5 text-[#087fb9]" /> Connected to live {data.organizationName} CRM
            </span>
            <button
              type="button"
              onClick={() => switchMode("crm")}
              className="font-bold text-[#087fb9] hover:underline"
            >
              Switch to Normal CRM View →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
