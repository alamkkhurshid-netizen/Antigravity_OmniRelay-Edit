"use client";

import { useEffect, useState } from "react";
import { Calendar, IndianRupee, Users, ChevronRight, Syringe, AlertTriangle, Clock } from "lucide-react";

type FollowUpForecastItem = {
  id: string;
  patient_name: string;
  patient_phone: string;
  doctor_name: string | null;
  followup_type: string;
  vaccine_name: string | null;
  dose_number: string | null;
  reason: string | null;
  due_at: string;
  date_key: string;
  priority: string;
  status: string;
  estimated_fee_inr: number;
};

type ForecastData = {
  horizonDays: number;
  totalExpectedVisits: number;
  bookedCount: number;
  pendingCount: number;
  totalProjectedRevenueInr: number;
  byDate: Array<{ date: string; count: number; projectedRevenueInr: number }>;
  byDoctor: Array<{ doctorName: string; count: number; projectedRevenueInr: number }>;
  byType: Array<{ type: string; count: number; projectedRevenueInr: number }>;
  items: FollowUpForecastItem[];
};

const TYPE_LABELS: Record<string, string> = {
  routine_followup: "Routine Follow-Up",
  critical_followup: "Critical Follow-Up",
  vaccination: "Vaccination / Dose",
  lab_review: "Lab Report Review",
  chronic_care: "Chronic Care Check",
  post_procedure: "Post-Procedure Check",
};

export function FollowUpForecastCard() {
  const [days, setDays] = useState<30 | 60 | 90>(30);
  const [selectedDoctor, setSelectedDoctor] = useState<string>("all");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [data, setData] = useState<ForecastData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/analytics/followups?days=${days}&doctor=${encodeURIComponent(selectedDoctor)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && !d.error) {
          setData(d);
          setSelectedDate(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days, selectedDoctor]);

  const drilldownItems = (data?.items ?? []).filter((item) =>
    selectedDate ? item.date_key === selectedDate : true
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-teal-600">
            FORWARD PATIENT FLOW &amp; REVENUE FORECAST
          </span>
          <h3 className="mt-1 text-lg font-bold text-slate-900">
            Expected Follow-Ups &amp; Vaccination Visits
          </h3>
          <p className="text-xs text-slate-500">
            Projected revisits scheduled by doctors and care plans — click any date to drill down to patients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {([30, 60, 90] as const).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setDays(h)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                days === h
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Next {h} Days
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Users className="h-4 w-4 text-teal-600" />
            Expected Follow-Up Visits
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? "…" : data?.totalExpectedVisits ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {data?.bookedCount ?? 0} booked · {data?.pendingCount ?? 0} pending outreach
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            Projected Follow-Up Revenue
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            ₹{loading ? "…" : (data?.totalProjectedRevenueInr ?? 0).toLocaleString("en-IN")}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Calculated from per-doctor consultation fees
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Calendar className="h-4 w-4 text-blue-600" />
            Filter by Doctor
          </div>
          <select
            className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            value={selectedDoctor}
            onChange={(e) => setSelectedDoctor(e.target.value)}
          >
            <option value="all">All Doctors</option>
            {(data?.byDoctor ?? []).map((doc) => (
              <option key={doc.doctorName} value={doc.doctorName}>
                {doc.doctorName} ({doc.count} visits · ₹{doc.projectedRevenueInr.toLocaleString("en-IN")})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Case-Type & Date Drill-Down */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left: Date-by-date clickable list */}
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Expected Dates ({data?.byDate.length ?? 0})
            </h4>
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-[11px] font-semibold text-teal-600 hover:underline"
              >
                Show all dates
              </button>
            )}
          </div>
          <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto">
            {(data?.byDate ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">No upcoming follow-ups scheduled in this window.</p>
            ) : (
              (data?.byDate ?? []).map((d) => {
                const active = selectedDate === d.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDate(active ? null : d.date)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      active
                        ? "bg-teal-600 text-white"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{d.date}</div>
                      <div className={`text-[11px] ${active ? "text-teal-100" : "text-slate-500"}`}>
                        {d.count} visit{d.count === 1 ? "" : "s"} · ₹{d.projectedRevenueInr.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Patient Drill-Down Table */}
        <div className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Patient Drill-Down {selectedDate ? `· ${selectedDate}` : `(All ${drilldownItems.length} Upcoming)`}
          </h4>
          <div className="mt-3 max-h-64 overflow-y-auto">
            {drilldownItems.length === 0 ? (
              <p className="text-xs text-slate-400">
                Schedule follow-ups or vaccinations inside any patient profile (/app/contacts) to see them here.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Case / Vaccine</th>
                    <th className="py-2 pr-3">Doctor</th>
                    <th className="py-2 pr-3">Due</th>
                    <th className="py-2 pr-3">Est. Fee</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drilldownItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-medium text-slate-900">
                        <div>{item.patient_name}</div>
                        <div className="text-[11px] text-slate-400">{item.patient_phone}</div>
                      </td>
                      <td className="py-2 pr-3">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                          {item.followup_type === "vaccination" ? (
                            <Syringe className="h-3 w-3 text-teal-600" />
                          ) : item.priority === "critical" ? (
                            <AlertTriangle className="h-3 w-3 text-rose-600" />
                          ) : (
                            <Clock className="h-3 w-3 text-blue-600" />
                          )}
                          {TYPE_LABELS[item.followup_type] || item.followup_type}
                        </span>
                        {item.vaccine_name && (
                          <div className="text-[11px] text-teal-700">
                            {item.vaccine_name}
                            {item.dose_number ? ` (${item.dose_number})` : ""}
                          </div>
                        )}
                        {item.reason && <div className="text-[11px] text-slate-500">{item.reason}</div>}
                      </td>
                      <td className="py-2 pr-3 text-slate-700">{item.doctor_name || "Clinic OPD"}</td>
                      <td className="py-2 pr-3 text-slate-600">{item.date_key}</td>
                      <td className="py-2 pr-3 font-semibold text-emerald-700">₹{item.estimated_fee_inr}</td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            item.status === "booked"
                              ? "bg-emerald-100 text-emerald-800"
                              : item.status === "notified"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
