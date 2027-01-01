"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock, MessageSquare, ShieldCheck, Smartphone, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { WorkspaceHero } from "@/components/workspace-hero";
import { formatStatusLabel } from "@/lib/ui/format";

type Settings = {
  enabled: boolean;
  confirmation_mode: "instant" | "manual";
  allow_secure_history: boolean;
  welcome_message: string;
  session_timeout_minutes: number;
  waitlist_offer_minutes: number;
  patient_portal_base_url: string;
};

const defaults: Settings = {
  enabled: false,
  confirmation_mode: "instant",
  allow_secure_history: true,
  welcome_message: "Welcome. I can help you book an appointment, view an existing booking, or request human assistance.",
  session_timeout_minutes: 30,
  waitlist_offer_minutes: 30,
  patient_portal_base_url: "https://care.synthycon.com",
};

type BookingRequest = {
  id: string;
  patient_name: string | null;
  starts_at: string;
  status: string;
  service?: { name: string } | null;
  location?: { name: string } | null;
};

type BookingSession = {
  context?: { returning_patient?: boolean } | null;
};

type WaitlistOffer = {
  created_at: string;
  starts_at: string;
  status: string;
};

type WaitlistEntry = {
  id: string;
  patient_name: string;
  service?: { name: string } | null;
  location?: { name: string } | null;
  priority: number;
  status: string;
  offers?: WaitlistOffer[] | null;
  offer_expires_at?: string | null;
};

function latestOffer(item: WaitlistEntry) {
  return [...(item.offers ?? [])].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
}

function remaining(expiresAt: string | null | undefined, now: number) {
  if (!expiresAt) return "";
  const seconds = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s`;
}

export function BookingConciergeWorkspace({
  organizationId,
  initialSettings,
  requests,
  sessions,
  waitlist,
  locationCount,
  serviceCount,
}: {
  organizationId: string;
  initialSettings: Partial<Settings> | null;
  requests: BookingRequest[];
  sessions: BookingSession[];
  waitlist: WaitlistEntry[];
  locationCount: number;
  serviceCount: number;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Settings>({ ...defaults, ...(initialSettings ?? {}) });
  const [saving, setSaving] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [decisionNotice, setDecisionNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [testInput, setTestInput] = useState("hi");
  const [submittedInput, setSubmittedInput] = useState("hi");
  const [deciding, setDeciding] = useState("");
  const [confirmRejectId, setConfirmRejectId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const recognized = sessions.filter((session) => Boolean(session.context?.returning_patient)).length;

  const testReply = useMemo(() => {
    const key = submittedInput.trim().toLowerCase();
    if (key === "1") return "Choose an active consultation or diagnostic service from your live clinic catalogue.";
    if (key === "2") return "Your upcoming confirmed bookings will be shown after quick mobile OTP verification.";
    if (key === "3") {
      return form.allow_secure_history
        ? "We will send a short-lived verified Care Pass link for your latest prescription and visit notes. Clinical files never appear inside plain WhatsApp chat."
        : "Secure visit history links are disabled in concierge settings. Reply 7 to contact the clinic desk.";
    }
    if (key === "4") {
      return "Repeat your last appointment?\nConsultation · Chamber 1 · Primary provider\n\n1. Continue and choose a new date\n2. Start a different booking";
    }
    if (key === "5") return "Doctor directory & clinic brochure (PDF)\n\nThe current clinic directory opens as a verified PDF link.";
    if (key === "6") return "Clinic timings & location\n\nCurrent clinic locations, address links, and recorded doctor timings are shared here.";
    if (key === "7") return "Connecting you with the recorded clinic front-desk helpline number.";
    if (key === "8") return "Unrecognised menu choice (8). Reply 1 to book, 2 for My bookings, or 9 for human assistance.";
    if (key === "9") return "AI concierge paused. Handing conversation immediately to a human clinic coordinator.";
    return `${form.welcome_message}\n\n1. Choose appointment (Recommended)\n2. My bookings\n3. Last visit / prescription\n4. Repeat my last appointment\n5. Doctor directory & brochure\n6. Clinic timings & location\n7. Speak to front desk\n9. Human assistance`;
  }, [submittedInput, form.welcome_message, form.allow_secure_history]);

  function handleSimulatorSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmittedInput(testInput.trim() || "hi");
  }

  async function save() {
    setSaving(true);
    setSettingsNotice(null);
    try {
      const { error } = await createClient()
        .from("whatsapp_booking_settings")
        .upsert({ organization_id: organizationId, ...form, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
      setSettingsNotice(
        error
          ? { text: error.message, isError: true }
          : { text: "Concierge settings saved.", isError: false }
      );
    } catch {
      setSettingsNotice({ text: "Unable to save concierge settings.", isError: true });
    } finally {
      setSaving(false);
    }
  }

  async function decide(requestId: string, decision: "approve" | "reject" | "waitlist") {
    setDeciding(requestId);
    setDecisionNotice(null);
    setConfirmRejectId(null);
    const note =
      decision === "approve"
        ? "Approved by clinic team"
        : decision === "waitlist"
          ? "Requested time unavailable; patient retained for the next suitable opening"
          : "Requested slot unavailable";
    try {
      const { error } = await createClient().rpc("decide_whatsapp_booking_request", {
        p_organization_id: organizationId,
        p_request_id: requestId,
        p_decision: decision,
        p_note: note,
      });
      if (error) {
        setDecisionNotice({ text: error.message, isError: true });
      } else {
        setDecisionNotice({ text: `Booking request updated (${decision}).`, isError: false });
        router.refresh();
      }
    } catch {
      setDecisionNotice({ text: "Network error while recording decision.", isError: true });
    } finally {
      setDeciding("");
    }
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-5 pb-12">
      <WorkspaceHero
        tag="WHATSAPP BOOKING CONCIERGE"
        title="Turn every &quot;Hi&quot; into a safe booking journey."
        subtitle="Patients choose a service, chamber, doctor and only currently available time slots. Medical history stays behind mobile verification."
        action={
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold shadow-2xs ${
              form.enabled
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-slate-50 text-slate-700"
            }`}
          >
            <span className={`size-2 rounded-full ${form.enabled ? "bg-emerald-500" : "bg-amber-500"}`} />
            <span>{form.enabled ? "Concierge Active" : "Paused (Setup Mode)"}</span>
          </div>
        }
      />

      {/* Top KPI Summary */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active Chunks Ready</span>
          <b className="mt-1 block text-2xl font-bold text-slate-900">{locationCount} · {serviceCount}</b>
          <span className="text-xs text-slate-500">Locations · Bookable services</span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending Requests</span>
          <b className="mt-1 block text-2xl font-bold text-[#2E37A4]">
            {requests.filter((r) => r.status === "pending_approval").length}
          </b>
          <span className="text-xs text-slate-500">Awaiting front-desk review</span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Returning Sessions</span>
          <b className="mt-1 block text-2xl font-bold text-[#0F766E]">{recognized}</b>
          <span className="text-xs text-slate-500">Auto-recognized repeat callers</span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Waitlist Queue</span>
          <b className="mt-1 block text-2xl font-bold text-slate-900">
            {waitlist.filter((w) => w.status === "waiting").length}
          </b>
          <span className="text-xs text-slate-500">{waitlist.filter((w) => w.status === "offered").length} open offers</span>
        </div>
      </section>

      {/* Main 2-column configuration + live simulator */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
        {/* Left: Configuration */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">CONCIERGE POLICY</span>
              <h2 className="mt-1 text-lg font-bold text-slate-900">WhatsApp Menu &amp; Safety Configuration</h2>
            </div>
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              Enable WhatsApp Concierge
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-700">
              Booking Confirmation
              <select
                value={form.confirmation_mode}
                onChange={(e) => setForm({ ...form, confirmation_mode: e.target.value as Settings["confirmation_mode"] })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="instant">Instant booking</option>
                <option value="manual">Doctor / desk approval</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Session Timeout
              <select
                value={form.session_timeout_minutes}
                onChange={(e) => setForm({ ...form, session_timeout_minutes: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Waitlist Offer Expiry
              <select
                value={form.waitlist_offer_minutes}
                onChange={(e) => setForm({ ...form, waitlist_offer_minutes: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="10">10 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Welcome Greeting
            <textarea
              rows={3}
              value={form.welcome_message}
              onChange={(e) => setForm({ ...form, welcome_message: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"
            />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Secure Patient Portal URL
            <input
              type="url"
              value={form.patient_portal_base_url}
              onChange={(e) => setForm({ ...form, patient_portal_base_url: e.target.value.replace(/\/$/, "") })}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Used for verified Care Pass &amp; digital prescription links sent via WhatsApp.
            </span>
          </label>

          <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.allow_secure_history}
              onChange={(e) => setForm({ ...form, allow_secure_history: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
            />
            <span>
              <strong className="block text-sm font-semibold text-slate-900">Offer bookings and approved records via OTP</strong>
              <span className="text-slate-600">
                WhatsApp verifies possession of the registered number, then sends a short-lived secure link. Records never appear directly in chat.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {settingsNotice ? (
              <p className={`text-xs font-semibold ${settingsNotice.isError ? "text-rose-700" : "text-emerald-700"}`}>
                {settingsNotice.text}
              </p>
            ) : (
              <span className="text-xs text-slate-500">Applies immediately to new incoming WhatsApp sessions.</span>
            )}
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2E37A4] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#232a82] disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : "Save concierge settings"}
            </button>
          </div>
        </section>

        {/* Right: Interactive WhatsApp Journey Simulator */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
          <header className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-full bg-[#0F766E] text-white">
                <MessageSquare className="size-4" />
              </span>
              <div>
                <b className="block text-sm font-semibold text-slate-900">Synthycon Concierge Preview</b>
                <small className="text-xs text-slate-500">Interactive menu tester · zero messages billed</small>
              </div>
            </div>
            <Smartphone className="size-4 text-[#2E37A4]" />
          </header>

          <div className="flex-1 bg-[#F5F7FA] p-4 space-y-3 min-h-[260px]">
            <div className="flex justify-end">
              <span className="rounded-xl rounded-br-sm bg-[#2E37A4] px-3 py-1.5 text-xs font-medium text-white shadow-2xs">
                {submittedInput}
              </span>
            </div>
            <div className="max-w-[92%] rounded-xl rounded-bl-sm border border-slate-200 bg-white p-3.5 text-xs text-slate-800 shadow-2xs space-y-1 leading-relaxed">
              {testReply.split("\n").map((line, i) => (
                <div key={i}>{line || <br />}</div>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {["hi", "1", "2", "3", "4", "6", "9"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTestInput(preset);
                    setSubmittedInput(preset);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    submittedInput === preset
                      ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {preset === "hi" ? "Hi" : `Option ${preset}`}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSimulatorSubmit} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
            <input
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              aria-label="Test patient reply"
              placeholder="Type hi or 1–9 and press Enter..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            />
            <button
              type="submit"
              className="inline-flex size-9 items-center justify-center rounded-xl bg-[#2E37A4] text-white hover:bg-[#232a82] cursor-pointer"
              aria-label="Simulate patient message"
            >
              <ArrowRight className="size-4" />
            </button>
          </form>
        </section>
      </div>

      {/* Booking Requests & Waitlist Offers */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4" id="booking-requests">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">OPERATIONS</span>
              <h3 className="text-base font-bold text-slate-900">Manual Approval Queue</h3>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {requests.filter((r) => r.status === "pending_approval").length} awaiting
            </span>
          </div>

          {decisionNotice && (
            <p className={`rounded-xl border px-3 py-2 text-xs font-semibold ${decisionNotice.isError ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
              {decisionNotice.text}
            </p>
          )}

          {requests.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
              Requests appear here when patients submit bookings in Manual Approval mode.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((r) => (
                <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs" key={r.id}>
                  <div>
                    <b className="text-sm font-semibold text-slate-900">{r.patient_name || "Patient"}</b>
                    <span className="block text-slate-500">
                      {r.service?.name || "Service"} · {r.location?.name || "Location"} ·{" "}
                      {new Date(r.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                      {r.status.replaceAll("_", " ")}
                    </span>
                    {r.status === "pending_approval" && (
                      <>
                        <button
                          type="button"
                          onClick={() => void decide(r.id, "approve")}
                          disabled={deciding === r.id}
                          className="rounded-lg bg-[#0F766E] px-2.5 py-1 font-semibold text-white hover:opacity-90 cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void decide(r.id, "waitlist")}
                          disabled={deciding === r.id}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Waitlist
                        </button>
                        {confirmRejectId === r.id ? (
                          <button
                            type="button"
                            onClick={() => void decide(r.id, "reject")}
                            disabled={deciding === r.id}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white cursor-pointer"
                          >
                            Confirm Reject
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRejectId(r.id)}
                            disabled={deciding === r.id}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                          >
                            Reject
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">CAPACITY RECOVERY</span>
              <h3 className="text-base font-bold text-slate-900">Waitlist Offers</h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <Users className="size-3.5" />
              {waitlist.filter((x) => x.status === "waiting").length} waiting · {waitlist.filter((x) => x.status === "offered").length} offered
            </span>
          </div>

          {waitlist.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
              Patients retained for an unavailable slot appear here. Cancellations automatically notify the next highest-priority patient.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {waitlist.map((item) => {
                const offer = latestOffer(item);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs" key={item.id}>
                    <div>
                      <b className="text-sm font-semibold text-slate-900">{item.patient_name}</b>
                      <span className="block text-slate-500">
                        {item.service?.name || "Service"} · {item.location?.name || "Any chamber"} · priority {item.priority}
                      </span>
                      {offer && (
                        <span className="block text-slate-600">
                          Slot: {new Date(offer.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
                        </span>
                      )}
                    </div>
                    <div className="text-right space-y-0.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-[#2E37A4]">
                        <CheckCircle2 className="size-3" aria-hidden="true" /> {formatStatusLabel(item.status)}
                      </span>
                      {item.status === "offered" && (
                        <strong className="flex items-center justify-end gap-1 text-amber-700">
                          <Clock className="size-3" /> {remaining(item.offer_expires_at, now)}
                        </strong>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Patient Safety Guardrail */}
      <section className="flex items-start gap-3 rounded-2xl border border-indigo-200/70 bg-indigo-50/50 p-4 text-xs text-slate-700">
        <ShieldCheck className="size-5 shrink-0 text-[#2E37A4]" />
        <div>
          <strong className="font-bold text-slate-900">Patient safety boundary: </strong>
          The WhatsApp concierge schedules verified slots only. It never diagnoses symptoms, recommends medications, or exposes clinical records inside unverified chat; urgent messages escalate immediately to a human coordinator.
        </div>
      </section>
    </div>
  );
}
