"use client";

import React, { useState } from "react";
import {
  BadgeCheck,
  Calendar,
  CalendarPlus,
  Clock,
  Receipt,
  ShieldCheck,
  Stethoscope,
  Syringe,
  XCircle,
} from "lucide-react";
import { formatInIst, type PortalAppointment } from "./types";

export function AsklepiosVisits({
  upcoming,
  past,
  onBookNew,
  onOpenDoctors,
  onReschedule,
  onCancel,
  onOpenVaccines,
}: {
  upcoming: PortalAppointment[];
  past: PortalAppointment[];
  onBookNew: () => void;
  onOpenDoctors: () => void;
  onReschedule: (appt: PortalAppointment) => void;
  onCancel: (appt: PortalAppointment) => void;
  onOpenVaccines: () => void;
}) {
  const [segment, setSegment] = useState<"upcoming" | "past">("upcoming");
  const list = segment === "upcoming" ? upcoming : past;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-[#0F172A]">Visits &amp; Bookings</h1>
          <p className="text-[12px] text-slate-500">Clear fees, 24h free rescheduling &amp; receipts</p>
        </div>
        <button
          type="button"
          onClick={onBookNew}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1B63F6] px-3.5 py-2 text-[12px] font-extrabold text-white shadow-sm hover:bg-[#1552D1] cursor-pointer"
        >
          <CalendarPlus className="size-3.5" />
          New Visit
        </button>
      </div>

      {/* Quick directory & vaccine actions */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onOpenDoctors}
          className="rounded-2xl bg-white border border-slate-200/80 p-3 text-left flex items-center gap-2.5 hover:border-[#1B63F6]/40 cursor-pointer"
        >
          <span className="size-9 rounded-xl bg-[#EFF5FF] text-[#1B63F6] flex items-center justify-center shrink-0">
            <Stethoscope className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-extrabold text-[#0F172A] truncate">Find Doctor</p>
            <p className="text-[11px] text-slate-500 truncate">Profiles &amp; slots</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenVaccines}
          className="rounded-2xl bg-white border border-slate-200/80 p-3 text-left flex items-center gap-2.5 hover:border-[#1B63F6]/40 cursor-pointer"
        >
          <span className="size-9 rounded-xl bg-violet-50 text-[#7C3AED] flex items-center justify-center shrink-0">
            <Syringe className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[12.5px] font-extrabold text-[#0F172A] truncate">Vaccines</p>
            <p className="text-[11px] text-slate-500 truncate">Due doses &amp; QR</p>
          </div>
        </button>
      </div>

      {/* Segmented Switch */}
      <div className="grid grid-cols-2 rounded-2xl bg-white border border-slate-200/80 p-1">
        <button
          type="button"
          onClick={() => setSegment("upcoming")}
          className={`py-2 rounded-xl text-[12.5px] font-extrabold transition cursor-pointer ${
            segment === "upcoming"
              ? "bg-[#1B63F6] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Upcoming ({upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setSegment("past")}
          className={`py-2 rounded-xl text-[12.5px] font-extrabold transition cursor-pointer ${
            segment === "past"
              ? "bg-[#1B63F6] text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Past &amp; Receipts ({past.length})
        </button>
      </div>

      {/* Policy Transparency Callout */}
      <div className="rounded-2xl bg-[#EFF5FF] border border-blue-200/70 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] text-slate-700">
        <ShieldCheck className="size-4 text-[#1B63F6] shrink-0 mt-0.5" />
        <span>
          <b className="text-[#0F172A]">Booking promise:</b> Pay-at-clinic slots charge ₹0 online. Free
          reschedule or cancellation up to 24 hours before your visit.
        </span>
      </div>

      {list.length === 0 ? (
        <div className="rounded-[24px] bg-white border border-slate-200/80 p-6 text-center space-y-2">
          <Calendar className="size-8 text-slate-300 mx-auto" />
          <p className="text-[14px] font-bold text-[#0F172A]">
            No {segment === "upcoming" ? "upcoming" : "past"} visits yet
          </p>
          <p className="text-[12px] text-slate-500">
            Book an instant OPD slot or pediatric immunization in under 30 seconds.
          </p>
          <button
            type="button"
            onClick={onBookNew}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-[#1B63F6] px-4 py-2 text-[12.5px] font-bold text-white cursor-pointer"
          >
            Book Appointment
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((appt) => {
            const paidInr = appt.payment?.amount_paise
              ? Math.round(appt.payment.amount_paise / 100)
              : null;
            const isCancelled = appt.status === "cancelled";

            return (
              <article
                key={appt.id}
                className="rounded-[24px] bg-white border border-slate-200/80 p-4 shadow-[0_4px_14px_-10px_rgba(15,23,42,0.1)] space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/patient-v2/doctor-avatar.jpg"
                      alt={appt.provider}
                      className="size-11 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <h3 className="text-[14.5px] font-extrabold text-[#0F172A] truncate">
                          {appt.provider}
                        </h3>
                        <BadgeCheck className="size-4 text-[#1B63F6] shrink-0" />
                      </div>
                      <p className="text-[12px] text-slate-500 truncate">
                        {appt.service} · {appt.location}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase shrink-0 ${
                      isCancelled
                        ? "bg-rose-50 text-rose-700"
                        : segment === "upcoming"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {appt.status.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="rounded-xl bg-[#F8FAFC] border border-slate-100 px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A]">
                    <Clock className="size-3.5 text-[#1B63F6]" />
                    {formatInIst(appt.starts_at, true)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600 shrink-0">
                    <Receipt className="size-3.5 text-slate-400" />
                    {paidInr ? `₹${paidInr} (${appt.payment?.status || "paid"})` : "Pay at clinic"}
                  </span>
                </div>

                {segment === "upcoming" && !isCancelled && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onReschedule(appt)}
                      className="rounded-xl border border-slate-200 bg-white py-2 text-[12px] font-bold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancel(appt)}
                      className="rounded-xl border border-rose-200 bg-rose-50/70 py-2 text-[12px] font-bold text-rose-700 hover:bg-rose-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <XCircle className="size-3.5" />
                      Cancel Visit
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
