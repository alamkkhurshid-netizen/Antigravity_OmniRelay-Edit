"use client";

import { useState } from "react";
import {
  TrendingUp,
  DollarSign,
  ShieldCheck,
  Clock,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ArrowUpRight,
  HelpCircle
} from "lucide-react";

export interface RoiMetrics {
  totalAppointments: number;
  completedAppointments: number;
  confirmedAppointments: number;
  avgConsultationFee: number;
  usedBenchmarkFee?: boolean;
  revenueBookedInr: number;
  noShowsPreventedInr: number;
  hoursSaved: number;
  monthlySubscriptionInr: number;
  netRoiMultiplier: number;
}

export function RoiHeroBanner({ metrics }: { metrics: RoiMetrics }) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const formatInr = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const totalValueGenerated = metrics.revenueBookedInr + metrics.noShowsPreventedInr;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-5 text-white shadow-lg">
      {/* Background Glow */}
      <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-16 size-64 rounded-full bg-teal-500/10 blur-3xl" />

      {/* Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-xs">
            <TrendingUp className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Revenue &amp; ROI Attribution Engine
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                {metrics.usedBenchmarkFee ? "Model Estimate" : "Verified Fees"}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Net financial return generated and protected by Synthycon Voice & WhatsApp automation
            </p>
          </div>
        </div>

        {/* Highlight ROI Multiplier Badge */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 px-3.5 py-1.5 rounded-xl border border-emerald-500/40 shadow-xs">
          <Sparkles className="size-4 text-emerald-400" />
          <div className="text-right">
            <span className="text-xs font-medium text-emerald-200">Total Net Return: </span>
            <b className="text-sm font-extrabold text-emerald-300">
              {metrics.netRoiMultiplier > 0 ? `${metrics.netRoiMultiplier.toFixed(1)}× ROI` : "Tracking ROI..."}
            </b>
          </div>
        </div>
      </div>

      {/* 4 Metric Columns */}
      <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
        {/* Metric 1: OPD Revenue Booked */}
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/5 hover:border-emerald-500/30 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold">OPD Revenue Booked</span>
            <DollarSign className="size-3.5 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {formatInr(metrics.revenueBookedInr)}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            From {metrics.confirmedAppointments + metrics.completedAppointments} confirmed visits
          </p>
        </div>

        {/* Metric 2: No-Show Losses Prevented */}
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/5 hover:border-teal-500/30 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold">No-Show Losses Saved</span>
            <ShieldCheck className="size-3.5 text-teal-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-teal-300 tracking-tight">
            {formatInr(metrics.noShowsPreventedInr)}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Via automated pre-visit verification
          </p>
        </div>

        {/* Metric 3: Front-Desk Hours Saved */}
        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/5 hover:border-sky-500/30 transition-all">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-xs font-semibold">Reception Hours Saved</span>
            <Clock className="size-3.5 text-sky-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {metrics.hoursSaved} hrs
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Reclaimed from repetitive phone calls
          </p>
        </div>

        {/* Metric 4: Value vs Subscription */}
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center justify-between text-emerald-300 mb-1">
            <span className="text-xs font-semibold">Gross Value Delivered</span>
            <span className="text-xs font-bold text-emerald-400">Attributed</span>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-300 tracking-tight">
            {formatInr(totalValueGenerated)}
          </div>
          <p className="text-xs text-emerald-400/80 mt-1">
            vs. {formatInr(metrics.monthlySubscriptionInr)}/mo SaaS fee
          </p>
        </div>
      </div>

      {/* Expandable Mathematical Transparency Footer */}
      <div className="relative z-10 mt-3 pt-3 border-t border-white/5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setDetailsOpen(!detailsOpen)}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <HelpCircle className="size-3" />
          <span>How Synthycon calculates your return</span>
          {detailsOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        </button>

        <span className="text-xs text-slate-500">
          Updated live across Voice, WhatsApp & Doctor OPD Calendar
        </span>
      </div>

      {detailsOpen && (
        <div className="mt-3 p-3 rounded-xl bg-black/40 border border-white/10 text-xs text-slate-300 space-y-1.5">
          <p>
            • <b>OPD Revenue Booked:</b> Calculated based on your clinic&apos;s verified average consultation fee of{" "}
            <b>{formatInr(metrics.avgConsultationFee)}</b> multiplied by confirmed and completed appointments.
          </p>
          <p>
            • <b>No-Show Loss Prevention:</b> Clinics experience an average 25% patient no-show rate without automated follow-up. Maya AI&apos;s automated 24-hour pre-visit verification calls and WhatsApp reminders recover vacated slots before doctor chamber time is lost.
          </p>
          <p>
            • <b>Labor Reclaimed:</b> Estimated at 12 minutes saved per automated patient inquiry, schedule booking, and confirmation call without receptionist intervention.
          </p>
        </div>
      )}
    </section>
  );
}
