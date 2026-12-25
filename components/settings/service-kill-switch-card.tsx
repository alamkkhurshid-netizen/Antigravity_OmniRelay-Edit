"use client";

import { useState } from "react";
import { MessageCircle, PhoneCall, PhoneIncoming, ShieldAlert } from "lucide-react";
import type { ServiceControls } from "@/lib/service-controls";

export function ServiceKillSwitchCard({ initialControls }: { initialControls: ServiceControls }) {
  const [controls, setControls] = useState<ServiceControls>(initialControls);
  const [savingKey, setSavingKey] = useState<keyof ServiceControls | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);

  async function toggleControl(key: keyof ServiceControls) {
    const nextValue = !controls[key];
    const next = { ...controls, [key]: nextValue };
    setControls(next);
    setSavingKey(key);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/settings/service-controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: nextValue }),
      });
      if (!res.ok) {
        setControls(controls);
        setStatusMsg({ text: "Could not update service control.", isError: true });
      } else {
        setStatusMsg({ text: "Service kill switch updated.", isError: false });
      }
    } catch {
      setControls(controls);
      setStatusMsg({ text: "Network error updating service control.", isError: true });
    } finally {
      setSavingKey(null);
    }
  }

  const items: Array<{
    key: keyof ServiceControls;
    label: string;
    desc: string;
    icon: typeof PhoneIncoming;
  }> = [
    {
      key: "inbound_voice_enabled",
      label: "Inbound Voice AI (Maya)",
      desc: "When OFF, incoming clinic calls bypass AI and transfer directly to clinic reception.",
      icon: PhoneIncoming,
    },
    {
      key: "outbound_voice_enabled",
      label: "Outbound Voice Scheduler",
      desc: "When OFF, automated 24h/2h reminders, follow-up calls, and voice campaigns pause immediately.",
      icon: PhoneCall,
    },
    {
      key: "whatsapp_enabled",
      label: "WhatsApp Automation & Quick-Send",
      desc: "When OFF, WhatsApp campaigns & quick-send pause while appointments & CRM stay synced.",
      icon: MessageCircle,
    },
  ];

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-xl bg-rose-50 text-rose-600 grid place-items-center">
            <ShieldAlert className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Service Kill Switch (Inbound · Outbound · WhatsApp)
            </h2>
            <p className="text-xs text-slate-500">
              Instantly turn automated communication channels ON or OFF for this clinic without affecting CRM bookings.
            </p>
          </div>
        </div>
        {statusMsg && (
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
              statusMsg.isError
                ? "text-rose-700 bg-rose-50 border-rose-200"
                : "text-emerald-700 bg-emerald-50 border-emerald-200"
            }`}
          >
            {statusMsg.text}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          const active = controls[item.key];
          const busy = savingKey === item.key;
          return (
            <div
              key={item.key}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                active ? "border-emerald-200 bg-emerald-50/30" : "border-rose-200 bg-rose-50/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Icon className={`size-4 ${active ? "text-emerald-700" : "text-rose-600"}`} />
                  <span className="text-xs font-extrabold text-slate-900">{item.label}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-extrabold uppercase ${
                    active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {active ? "ON" : "OFF"}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleControl(item.key)}
                className={`w-full h-9 rounded-lg text-xs font-extrabold transition ${
                  active
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                } disabled:opacity-50`}
              >
                {busy ? "Updating..." : active ? "Turn OFF (Pause)" : "Turn ON (Resume)"}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
