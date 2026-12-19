"use client";

import { useState } from "react";
import { CheckCircle2, PhoneCall, MessageCircle, Globe2, Clock } from "lucide-react";

type MetricTab = "Booking Rate" | "Grounding" | "Latency";

const METRIC_BARS: Record<MetricTab, number[]> = {
  "Booking Rate": [74, 79, 82, 85, 81, 88, 91],
  Grounding: [96, 98, 97, 99, 98, 99, 100],
  Latency: [68, 65, 62, 60, 58, 56, 55],
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const SAMPLE_CALLS = [
  {
    id: "CALL-8492",
    vertical: "OPD Booking",
    duration: "1m 18s",
    summary: "Dr. Sengupta slot locked · Salt Lake",
    caller: "Ananya Roy",
    channel: "Inbound PSTN (Bengali)",
    status: "Booked & WhatsApp Sent",
    tags: ["Roster Grounded", "Slot Locked", "WhatsApp Confirmed"],
    note: "Switched naturally from English greeting to Bengali mid-call, verified 11:30 AM availability, and queued Care Pass booking card.",
  },
  {
    id: "CALL-8487",
    vertical: "24h Reminder",
    duration: "0m 44s",
    summary: "Visit confirmed · Reschedule skipped",
    caller: "Rajesh Verma",
    channel: "Outbound Reminder (Hindi)",
    status: "Confirmed",
    tags: ["TRAI Clean", "Pre-visit Check", "Calendar Updated"],
    note: "Patient confirmed attendance for 10:00 AM diagnostics and requested clinic map pin via WhatsApp.",
  },
  {
    id: "CALL-8471",
    vertical: "Post-Visit Care",
    duration: "0m 52s",
    summary: "5★ Feedback Guard → Google Review link",
    caller: "Meenakshi Das",
    channel: "Outbound Feedback (English)",
    status: "Review Link Dispatched",
    tags: ["Positive CSAT", "Review Routed", "Care Pass Synced"],
    note: "Logged 5/5 consultation satisfaction and sent one-tap Google Business Profile review link over WhatsApp.",
  },
];

export function InsightsSection() {
  const [metricTab, setMetricTab] = useState<MetricTab>("Booking Rate");
  const [selectedCallId, setSelectedCallId] = useState(SAMPLE_CALLS[0].id);

  const selectedCall = SAMPLE_CALLS.find((c) => c.id === selectedCallId) ?? SAMPLE_CALLS[0];
  const bars = METRIC_BARS[metricTab];

  return (
    <section className="bg-gray-50/60 py-20 sm:py-24 px-6 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
            Insights on every conversation
          </h2>
          <p className="text-base text-gray-500">
            Every call is transcribed, scored against your clinic rules, and tied directly to booked outcomes.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Trends + Recent Calls */}
          <div className="lg:col-span-5 rounded-2xl border border-gray-200 bg-white p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-gray-950">Trends · last 7 days</div>
                  <div className="text-xs text-gray-400">Live telemetry across voice &amp; WhatsApp</div>
                </div>
              </div>

              <div className="flex gap-1.5">
                {(["Booking Rate", "Grounding", "Latency"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setMetricTab(tab)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      metricTab === tab
                        ? "bg-gray-950 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Clean minimalist bar chart */}
              <div className="pt-2 grid grid-cols-7 gap-2 items-end h-28">
                {bars.map((val, i) => (
                  <div key={DAYS[i]} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <div
                      className="w-full rounded-t-md bg-gray-900/85 transition-all"
                      style={{ height: `${Math.max(20, val)}%` }}
                    />
                    <span className="text-[10px] font-medium text-gray-400">{DAYS[i]}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-gray-500">
                <span>Recent sample calls</span>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px]">3</span>
              </div>

              <div className="space-y-2">
                {SAMPLE_CALLS.map((call) => {
                  const active = call.id === selectedCallId;
                  return (
                    <button
                      key={call.id}
                      type="button"
                      onClick={() => setSelectedCallId(call.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        active ? "border-gray-950 bg-gray-50" : "border-gray-200 hover:border-gray-300 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-gray-950 truncate">
                          {call.vertical} · <span className="text-gray-500 font-normal">{call.caller}</span>
                        </div>
                        <div className="text-[11px] text-gray-500 truncate mt-0.5">{call.summary}</div>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 shrink-0">{call.duration}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Detailed Call Card */}
          <div className="lg:col-span-7 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-700 font-semibold text-sm">
                    {selectedCall.caller.split(" ").map((n) => n[0]).join("")}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-gray-950">{selectedCall.caller}</div>
                    <div className="text-xs text-gray-500">{selectedCall.vertical}</div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {selectedCall.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-gray-50 border border-gray-100 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Globe2 className="w-3.5 h-3.5" />
                    Channel &amp; Language
                  </div>
                  <div className="text-xs font-semibold text-gray-950 mt-1">{selectedCall.channel}</div>
                </div>

                <div className="rounded-xl bg-gray-50 border border-gray-100 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <Clock className="w-3.5 h-3.5" />
                    Call Duration
                  </div>
                  <div className="text-xs font-semibold text-gray-950 font-mono mt-1">{selectedCall.duration}</div>
                </div>

                <div className="rounded-xl bg-gray-50 border border-gray-100 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                    <PhoneCall className="w-3.5 h-3.5" />
                    Trace ID
                  </div>
                  <div className="text-xs font-semibold text-gray-950 font-mono mt-1">{selectedCall.id}</div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-gray-500">Automated workflow outcome</div>
                <p className="text-sm text-gray-700 leading-relaxed rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                  {selectedCall.note}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100">
              <div className="flex flex-wrap gap-2">
                {selectedCall.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-700"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                Synced to CRM &amp; WhatsApp
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
