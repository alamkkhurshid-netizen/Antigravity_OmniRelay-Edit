"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Stethoscope,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDoctorName } from "@/lib/format-doctor-name";

type QuickAppointment = {
  id: string;
  resource_id: string;
  location_id: string;
  service_id: string;
  customer_name: string;
  customer_phone: string | null;
  starts_at: string;
  ends_at: string;
  status: string;
  notes: string | null;
  resource?: { name?: string } | Array<{ name?: string }> | null;
  location?: { name?: string } | Array<{ name?: string }> | null;
  service?: { name?: string; duration_minutes?: number } | Array<{ name?: string; duration_minutes?: number }> | null;
};

type SimpleOption = { id: string; name: string };
type QueueEntry = { appointment_id: string; token_number: number; queue_status: string };

function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function addDaysIst(dateStr: string, delta: number): string {
  const dt = new Date(`${dateStr}T00:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(dt);
}

function formatTimeIst(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "arrived":
      return "bg-sky-50 text-sky-800 border-sky-200";
    case "in_consultation":
      return "bg-indigo-50 text-[#2E37A4] border-indigo-200";
    case "completed":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "cancelled":
    case "no_show":
      return "bg-rose-50 text-rose-700 border-rose-200";
    default:
      return "bg-teal-50 text-[#0F766E] border-teal-200";
  }
}

export function QuickBookingCalendar() {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string>(() => todayIst());
  const [orgId, setOrgId] = useState<string>("");
  const [appointments, setAppointments] = useState<QuickAppointment[]>([]);
  const [resources, setResources] = useState<SimpleOption[]>([]);
  const [locations, setLocations] = useState<SimpleOption[]>([]);
  const [services, setServices] = useState<SimpleOption[]>([]);
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>([]);
  const [filterDoctor, setFilterDoctor] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  // Quick-book inline panel state
  const [bookOpen, setBookOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [bookDoctor, setBookDoctor] = useState("");
  const [bookLocation, setBookLocation] = useState("");
  const [bookService, setBookService] = useState("");
  const [bookTime, setBookTime] = useState("10:30");
  const [bookingBusy, setBookingBusy] = useState(false);

  const loadDay = useCallback(async (targetDate: string) => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/appointments/quick-calendar?date=${encodeURIComponent(targetDate)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ text: String(json.error || "Could not load schedule."), isError: true });
        return;
      }
      setOrgId(String(json.organizationId || ""));
      setAppointments(Array.isArray(json.appointments) ? json.appointments : []);
      const resList = Array.isArray(json.resources) ? json.resources : [];
      const locList = Array.isArray(json.locations) ? json.locations : [];
      const svcList = Array.isArray(json.services) ? json.services : [];
      setResources(resList);
      setLocations(locList);
      setServices(svcList);
      setQueueEntries(Array.isArray(json.queueEntries) ? json.queueEntries : []);

      setBookDoctor((prev) => prev || resList[0]?.id || "");
      setBookLocation((prev) => prev || locList[0]?.id || "");
      setBookService((prev) => prev || svcList[0]?.id || "");
    } catch {
      setNotice({ text: "Network error loading quick calendar.", isError: true });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => void loadDay(date), 0);
    return () => window.clearTimeout(id);
  }, [open, date, loadDay]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const queueMap = useMemo(
    () => new Map(queueEntries.map((item) => [item.appointment_id, item])),
    [queueEntries]
  );

  const visibleAppointments = useMemo(() => {
    if (!filterDoctor) return appointments;
    return appointments.filter((a) => a.resource_id === filterDoctor);
  }, [appointments, filterDoctor]);

  const weekStrip = useMemo(() => {
    return Array.from({ length: 5 }, (_, idx) => addDaysIst(date, idx - 1));
  }, [date]);

  const today = todayIst();
  const tomorrow = addDaysIst(today, 1);

  async function markArrived(appointmentId: string) {
    if (!orgId) return;
    setBusyId(appointmentId);
    setNotice(null);
    try {
      const { error } = await createClient().rpc("update_appointment_status", {
        p_organization_id: orgId,
        p_appointment_id: appointmentId,
        p_status: "arrived",
      });
      if (error) {
        setNotice({ text: error.message, isError: true });
      } else {
        setNotice({ text: "Patient marked as arrived.", isError: false });
        await loadDay(date);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function assignToken(appointmentId: string) {
    if (!orgId) return;
    setBusyId(appointmentId);
    setNotice(null);
    try {
      const { data, error } = await createClient().rpc("assign_appointment_queue_token", {
        p_organization_id: orgId,
        p_appointment_id: appointmentId,
      });
      if (error) {
        setNotice({ text: error.message, isError: true });
      } else {
        const tokenMsg = data?.token_number != null ? `Token #${data.token_number} assigned.` : "Queue token assigned.";
        setNotice({ text: tokenMsg, isError: false });
        await loadDay(date);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickBook(e: FormEvent) {
    e.preventDefault();
    if (!orgId || !custName.trim() || !bookDoctor || !bookLocation || !bookService) return;
    setBookingBusy(true);
    setNotice(null);
    try {
      const startsAtIso = new Date(`${date}T${bookTime}:00+05:30`).toISOString();
      const { error } = await createClient().rpc("create_appointment", {
        p_organization_id: orgId,
        p_resource_id: bookDoctor,
        p_location_id: bookLocation,
        p_service_id: bookService,
        p_customer_name: custName.trim(),
        p_customer_phone: custPhone.trim() || null,
        p_customer_email: null,
        p_starts_at: startsAtIso,
        p_notes: "Booked via Quick Access Calendar",
      });
      if (error) {
        setNotice({ text: error.message, isError: true });
        return;
      }
      setCustName("");
      setCustPhone("");
      setBookOpen(false);
      setNotice({ text: "Appointment booked cleanly.", isError: false });
      await loadDay(date);
    } catch {
      setNotice({ text: "Could not create appointment.", isError: true });
    } finally {
      setBookingBusy(false);
    }
  }

  const drawerContent =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex justify-end bg-slate-900/45 backdrop-blur-[2px]"
            role="presentation"
            onMouseDown={() => setOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="quick-booking-calendar-title"
              className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl"
              onMouseDown={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#2E37A4]">
                    <CalendarDays className="size-3.5" /> QUICK ACCESS CALENDAR
                  </span>
                  <h2 id="quick-booking-calendar-title" className="mt-1.5 text-lg font-bold text-slate-900">
                    {new Intl.DateTimeFormat("en-IN", {
                      weekday: "long",
                      day: "numeric",
                      month: "short",
                      timeZone: "Asia/Kolkata",
                    }).format(new Date(`${date}T00:00:00+05:30`))}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBookOpen((v) => !v)}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#2E37A4] px-3 text-xs font-semibold text-white hover:bg-[#232a82] cursor-pointer"
                  >
                    <Plus className={`size-3.5 transition-transform ${bookOpen ? "rotate-45" : ""}`} />
                    {bookOpen ? "Close" : "Quick Book"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close Quick Booking Calendar"
                    className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </header>

              {/* Date Navigator & Filters */}
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDate((d) => addDaysIst(d, -1))}
                      aria-label="Previous day"
                      className="grid size-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDate(today)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                        date === today
                          ? "border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDate(tomorrow)}
                      className={`h-8 rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                        date === tomorrow
                          ? "border-[#2E37A4]/30 bg-[#EEF0FA] text-[#2E37A4]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button"
                      onClick={() => setDate((d) => addDaysIst(d, 1))}
                      aria-label="Next day"
                      className="grid size-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    aria-label="Jump to date"
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800"
                  />
                </div>

                {/* Compact 5-day strip + doctor filter */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {weekStrip.map((dayKey) => {
                      const dt = new Date(`${dayKey}T00:00:00+05:30`);
                      const active = dayKey === date;
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={() => setDate(dayKey)}
                          className={`flex flex-col items-center rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition ${
                            active
                              ? "border-[#2E37A4] bg-[#2E37A4] text-white font-bold"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <span>
                            {new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(dt)}
                          </span>
                          <span className="font-bold">{Number(dayKey.slice(8, 10))}</span>
                        </button>
                      );
                    })}
                  </div>
                  <select
                    value={filterDoctor}
                    onChange={(e) => setFilterDoctor(e.target.value)}
                    aria-label="Filter by doctor"
                    className="h-8 max-w-[165px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700"
                  >
                    <option value="">All Doctors ({resources.length})</option>
                    {resources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {formatDoctorName(r.name)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Drawer Body */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {notice && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                      notice.isError
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                    }`}
                  >
                    {notice.text}
                  </div>
                )}

                {bookOpen && (
                  <form
                    onSubmit={handleQuickBook}
                    className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">
                        New Booking for {date}
                      </h3>
                      <span className="text-xs text-slate-500">IST Timezone</span>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        required
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        placeholder="Patient full name *"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                      />
                      <input
                        type="tel"
                        value={custPhone}
                        onChange={(e) => setCustPhone(e.target.value)}
                        placeholder="Phone (e.g. +9198...)"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                      />
                      <select
                        required
                        value={bookDoctor}
                        onChange={(e) => setBookDoctor(e.target.value)}
                        aria-label="Select doctor"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                      >
                        {resources.map((r) => (
                          <option key={r.id} value={r.id}>
                            {formatDoctorName(r.name)}
                          </option>
                        ))}
                      </select>
                      <select
                        required
                        value={bookLocation}
                        onChange={(e) => setBookLocation(e.target.value)}
                        aria-label="Select chamber"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                      >
                        {locations.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                      <select
                        required
                        value={bookService}
                        onChange={(e) => setBookService(e.target.value)}
                        aria-label="Select service"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-900"
                      >
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="time"
                        value={bookTime}
                        onChange={(e) => setBookTime(e.target.value)}
                        aria-label="Appointment time"
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={bookingBusy || !custName.trim()}
                      className="w-full inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] text-xs font-bold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
                    >
                      {bookingBusy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                      {bookingBusy ? "Booking..." : "Confirm Appointment"}
                    </button>
                  </form>
                )}

                {loading ? (
                  <div className="flex items-center justify-center py-12 text-xs text-slate-500 gap-2">
                    <Loader2 className="size-4 animate-spin text-[#2E37A4]" />
                    Loading appointments for {date}...
                  </div>
                ) : visibleAppointments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-2">
                    <CalendarDays className="mx-auto size-7 text-slate-400" />
                    <b className="block text-sm font-semibold text-slate-900">No appointments for this date</b>
                    <p className="text-xs text-slate-500">
                      Click <strong>Quick Book</strong> above to add a slot, or pick another day.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleAppointments.map((appt) => {
                      const docName = Array.isArray(appt.resource)
                        ? appt.resource[0]?.name
                        : appt.resource?.name;
                      const locName = Array.isArray(appt.location)
                        ? appt.location[0]?.name
                        : appt.location?.name;
                      const svcName = Array.isArray(appt.service)
                        ? appt.service[0]?.name
                        : appt.service?.name;
                      const q = queueMap.get(appt.id);
                      return (
                        <article
                          key={appt.id}
                          className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                                  <Clock className="size-3 text-[#2E37A4]" />
                                  {formatTimeIst(appt.starts_at)}
                                </span>
                                <b className="truncate text-sm font-bold text-slate-900">{appt.customer_name}</b>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Stethoscope className="size-3" /> {formatDoctorName(docName)}
                                </span>
                                {locName && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="size-3" /> {locName}
                                  </span>
                                )}
                                {svcName && <span>· {svcName}</span>}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(
                                  appt.status
                                )}`}
                              >
                                {appt.status.replaceAll("_", " ")}
                              </span>
                              {q && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-700">
                                  Token #{q.token_number}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              {appt.customer_phone && (
                                <Link
                                  href={`/app/conversations?phone=${encodeURIComponent(appt.customer_phone)}&name=${encodeURIComponent(appt.customer_name)}`}
                                  onClick={() => setOpen(false)}
                                  className="inline-flex items-center gap-1 font-medium text-[#2E37A4] hover:underline"
                                >
                                  <Phone className="size-3" /> {appt.customer_phone}
                                  <MessageSquare className="size-3 ml-0.5" />
                                </Link>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              {appt.status === "confirmed" && (
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => void markArrived(appt.id)}
                                  className="rounded-lg bg-[#2E37A4] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#232a82] disabled:opacity-50 cursor-pointer"
                                >
                                  {busyId === appt.id ? "..." : "Arrived"}
                                </button>
                              )}
                              {["confirmed", "arrived", "in_consultation"].includes(appt.status) && !q && (
                                <button
                                  type="button"
                                  disabled={busyId === appt.id}
                                  onClick={() => void assignToken(appt.id)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                                >
                                  Token
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
                <span className="text-slate-500 font-medium">
                  {visibleAppointments.length} booking{visibleAppointments.length === 1 ? "" : "s"} shown
                </span>
                <Link
                  href="/app/appointments"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 font-bold text-[#2E37A4] hover:underline"
                >
                  Open Full Schedule <ArrowRight className="size-3.5" />
                </Link>
              </footer>
            </section>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Quick Booking Calendar"
        title="Quick Access Booking Calendar"
        className="or-compact-control hidden h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#2E37A4]/30 hover:bg-slate-50 hover:text-[#2E37A4] sm:inline-flex cursor-pointer"
      >
        <CalendarDays className="size-3.5 text-[#2E37A4]" />
        <span>Calendar</span>
      </button>
      {drawerContent}
    </>
  );
}
