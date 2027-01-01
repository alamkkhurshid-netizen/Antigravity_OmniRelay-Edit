"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, RefreshCw, AlertCircle, ArrowUpRight, MessageSquare, BellRing, ChevronDown, ChevronUp } from "lucide-react";

type Template = {
  id: string;
  event_type: string;
  provider_template_name: string;
  language_code: string;
  status: string;
  variable_map: Record<string, string> | null;
};
type Reminder = { event_type: string; status: string };
type DoctorDispatch = { status: string };

type LifecycleGroupSpec = {
  key: string;
  title: string;
  description: string;
  events: string[];
  defaultTemplateName: string;
  category: "UTILITY" | "MARKETING";
  bodyText: string;
  variables: Record<string, string>;
  sampleValues: Record<string, string>;
};

const lifecycleSpecs: LifecycleGroupSpec[] = [
  {
    key: "confirmation",
    title: "Booking confirmation",
    description: "Sent immediately after a patient books an appointment via web, staff, or WhatsApp.",
    events: ["confirmation"],
    defaultTemplateName: "omnirelay_booking_confirmation",
    category: "UTILITY",
    bodyText: "Hello {{1}}, your appointment with Dr {{2}} is confirmed.\nClinic: {{3}}\nService: {{4}}\nDate: {{5}}\nTime: {{6}}\nChamber: {{7}}\nConsultation Fee: {{8}} (Payable at clinic)\nBooking reference: {{9}}\nThanks for Your booking with us",
    variables: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "service_name",
      "5": "appointment_date",
      "6": "appointment_time",
      "7": "chamber_name",
      "8": "consultation_fee",
      "9": "booking_reference"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Ananya Sen",
      "3": "Neoclinic",
      "4": "General Consultation",
      "5": "18 August 2026",
      "6": "5:30 PM",
      "7": "Chamber 1",
      "8": "900",
      "9": "OR-28491"
    }
  },
  {
    key: "appointment-reminder",
    title: "Appointment reminders",
    description: "Sent automatically 24 hours and 2 hours before the patient's scheduled consultation time.",
    events: ["reminder_24h", "reminder_2h"],
    defaultTemplateName: "omnirelay_appointment_reminder",
    category: "UTILITY",
    bodyText: "Hello {{1}}, this is a reminder for your appointment with Dr {{2}}.\nDate: {{3}}\nTime: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease arrive 15 minutes early.",
    variables: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Ananya Sen",
      "3": "18 August 2026",
      "4": "5:30 PM",
      "5": "Chamber 1",
      "6": "OR-28491"
    }
  },
  {
    key: "cancellation",
    title: "Booking cancellation",
    description: "Keeps affected patients informed in real time when an appointment is cancelled.",
    events: ["cancellation"],
    defaultTemplateName: "omnirelay_booking_cancelled",
    category: "UTILITY",
    bodyText: "Hello {{1}}, your appointment with Dr {{2}} scheduled for {{3}} at {{4}} has been cancelled.\nBooking reference: {{5}}\nYou can start a new booking whenever required.",
    variables: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "booking_reference"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Ananya Sen",
      "3": "18 August 2026",
      "4": "5:30 PM",
      "5": "OR-28491"
    }
  },
  {
    key: "reschedule",
    title: "Booking reschedule",
    description: "Keeps affected patients informed when doctor or chamber timing is rescheduled.",
    events: ["reschedule"],
    defaultTemplateName: "omnirelay_booking_rescheduled",
    category: "UTILITY",
    bodyText: "Hello {{1}}, your appointment with Dr {{2}} has been rescheduled.\nNew date: {{3}}\nNew time: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease reach before 15min before.",
    variables: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Ananya Sen",
      "3": "19 August 2026",
      "4": "6:00 PM",
      "5": "Chamber 1",
      "6": "OR-28491"
    }
  },
  {
    key: "follow-up",
    title: "Follow-up and revisit",
    description: "Dispatched on the doctor-recommended follow-up date with quick reply actions.",
    events: ["follow_up"],
    defaultTemplateName: "omnirelay_follow_up",
    category: "UTILITY",
    bodyText: "Hello {{1}}, Dr {{2}} has scheduled a follow-up for your recent visit on {{3}}.\nFollow-up due: {{4}}\nPlease reply to contact the clinic or arrange an appointment.",
    variables: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "visit_date",
      "4": "follow_up_due"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Ananya Sen",
      "3": "18 August 2026",
      "4": "25 August 2026"
    }
  },
  {
    key: "doctor-queue",
    title: "Doctor queue update",
    description: "Sent to visiting consultants before their shift with patient count and chamber details.",
    events: ["doctor_queue"],
    defaultTemplateName: "omnirelay_doctor_queue",
    category: "UTILITY",
    bodyText: "Hello Dr. {{1}}, Sir\n\nYour upcoming schedule at {{2}}:\n\nShift: {{3}}\nTotal appointments: {{4}}\n\nPlease contact the clinic if any schedule adjustment is required.",
    variables: {
      "1": "doctor_name",
      "2": "clinic_name",
      "3": "shift_and_chamber",
      "4": "booking_count"
    },
    sampleValues: {
      "1": "Khurshid Alam",
      "2": "Neoclinic",
      "3": "5th Aug 2 PM",
      "4": "6"
    }
  },
  {
    key: "care-reminder",
    title: "Medication reminder",
    description: "Sent according to prescription schedule to improve patient medication adherence.",
    events: ["care_reminder"],
    defaultTemplateName: "omnirelay_medication_reminder",
    category: "UTILITY",
    bodyText: "Hello {{1}}, this is your scheduled medication reminder from {{2}}.\nSchedule: {{3}}\nFollow the instructions provided in your doctor-issued prescription. Do not change or stop medication without consulting your doctor.",
    variables: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "schedule"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Neoclinic",
      "3": "Evening dose after food"
    }
  },
  {
    key: "emergency-notice",
    title: "Emergency service notice",
    description: "Broadcast to scheduled patients if doctor is unavailable or clinic is closed.",
    events: ["emergency_notice"],
    defaultTemplateName: "omnirelay_emergency_notice",
    category: "UTILITY",
    bodyText: "Hello {{1}}, this is an important service update from {{2}} regarding your scheduled care: {{3}} will remain closed on {{4}}. Our team will contact you to reschedule. Please reply if you need assistance.",
    variables: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "closure_details",
      "4": "closure_date"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Neoclinic",
      "3": "Chamber 1",
      "4": "31 July"
    }
  },
  {
    key: "booking-resume",
    title: "Abandoned booking recovery",
    description: "Sent to patients who initiated booking but dropped off before completing.",
    events: ["booking_resume"],
    defaultTemplateName: "omnirelay_booking_resume",
    category: "UTILITY",
    bodyText: "Hello {{1}}, your appointment booking with {{2}} was not completed. Your previous selection has not been confirmed. Reply below if you would like to continue or contact the clinic.",
    variables: {
      "1": "patient_name",
      "2": "clinic_name"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Neoclinic"
    }
  },
  {
    key: "marketing-campaign",
    title: "Health packages & screening campaigns",
    description: "Broadcast promotional health camps, eye checkups, and clinic announcements with opt-out protection.",
    events: ["marketing_campaign"],
    defaultTemplateName: "omnirelay_patient_news",
    category: "MARKETING",
    bodyText: "Hello {{1}}, {{2}}:\n{{3}}\n\nReply STOP anytime to unsubscribe.",
    variables: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "campaign_message"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Neoclinic",
      "3": "Free Eye & Vision Screening Camp this Sunday from 10 AM to 2 PM. Consult our expert ophthalmologists."
    }
  },
  {
    key: "care-campaign",
    title: "Clinical care updates & chronic recall",
    description: "Send clinical advisories, seasonal tips, and periodic review reminders to consented patients.",
    events: ["care_campaign"],
    defaultTemplateName: "omnirelay_care_update",
    category: "UTILITY",
    bodyText: "Hello {{1}}, this is a health update from {{2}}:\n{{3}}\n\nPlease reply if you need assistance.",
    variables: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "care_update_details"
    },
    sampleValues: {
      "1": "Rahul Sharma",
      "2": "Neoclinic",
      "3": "Regular blood sugar monitoring is recommended for diabetic care. Contact us to schedule your routine review."
    }
  }
];

export function TemplateReadiness({
  templates,
  reminders,
  doctorDispatches,
  bookingEnabled = true,
  allowedEventTypes,
}: {
  templates: Template[];
  reminders: Reminder[];
  doctorDispatches: DoctorDispatch[];
  organizationId?: string;
  bookingEnabled?: boolean;
  allowedEventTypes?: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [expandedSpec, setExpandedSpec] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const visibleSpecs = useMemo(() => {
    if (!allowedEventTypes || allowedEventTypes.length === 0) return lifecycleSpecs;
    const allowedSet = new Set(allowedEventTypes);
    return lifecycleSpecs.filter((spec) => spec.events.some((ev) => allowedSet.has(ev)));
  }, [allowedEventTypes]);

  const groups = useMemo(() => {
    return visibleSpecs.map((spec) => {
      const rows = templates.filter((template) => spec.events.includes(template.event_type));
      const doctorGroup = spec.key === "doctor-queue";
      const deliveryRows = doctorGroup
        ? doctorDispatches
        : reminders.filter((row) => spec.events.includes(row.event_type));

      const isApproved =
        rows.length > 0 &&
        rows.length === spec.events.length &&
        rows.every((row) => row.status === "approved");
      const isSubmitted =
        !isApproved &&
        rows.length > 0 &&
        rows.some((row) => row.status === "submitted");
      const isRejected =
        !isApproved &&
        rows.some((row) => row.status === "rejected" || row.status === "paused");

      const isLiveVerified = deliveryRows.some(
        (row) => row.status==="sent"||row.status==="delivered"||row.status==="read"
      );

      const templateName = rows[0]?.provider_template_name || spec.defaultTemplateName;
      const variableEntries = Object.entries(
        rows[0]?.variable_map || spec.variables
      ).sort(([a], [b]) => Number(a) - Number(b));

      return {
        ...spec,
        rows,
        templateName,
        approved: isApproved,
        submitted: isSubmitted,
        rejected: isRejected,
        liveVerified: isLiveVerified,
        queued: deliveryRows.filter((row) => row.status === "scheduled" || row.status === "queued").length,
        failed: deliveryRows.filter((row) => row.status === "failed").length,
        variableEntries,
      };
    });
  }, [templates, reminders, doctorDispatches, visibleSpecs]);

  const allApproved = groups.length > 0 && groups.every((g) => g.approved);

  async function activateGroup(key: string) {
    setBusy(key);
    setNotice(null);
    try {
      const res = await fetch("/api/integrations/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate_group", group_key: key }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to sync template with Meta");
      setNotice({ type: "success", text: data.message || `Synced "${key}" with Meta.` });
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error syncing template";
      setNotice({ type: "error", text: msg });
    } finally {
      setBusy("");
    }
  }

  async function syncTemplatesWithMeta(action: "activate_all" | "sync_status" = "activate_all") {
    setBusy(action);
    setNotice(null);
    try {
      const res = await fetch("/api/integrations/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to sync templates with Meta");
      setNotice({
        type: "success",
        text: data.message || "Synced templates with Meta & verified WhatsApp Booking Concierge active.",
      });
      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error syncing templates";
      setNotice({ type: "error", text: msg });
    } finally {
      setBusy("");
    }
  }

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-2xs">
      {/* 1. ARCHITECTURE EDUCATION BANNER: Inbound Booking vs Outbound Templates */}
      <div className="border-b border-slate-200/80 bg-gradient-to-r from-sky-50 via-teal-50/40 to-slate-50 p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 p-3.5 shadow-2xs">
            <div className="flex items-center gap-2 text-teal-900 font-bold text-xs uppercase tracking-wider">
              <MessageSquare className="size-4 text-teal-700" />
              <span>1. Inbound Patient Booking (Live Immediately)</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed font-medium">
              When any patient sends <b className="text-slate-900 font-bold">&quot;Hi&quot;</b> or messages your clinic WhatsApp number, Meta opens a free <strong className="text-teal-800">24-hour service window</strong>. Synthycon&apos;s interactive booking bot responds immediately with doctors, chambers, and slots. <strong className="text-teal-900 underline">NO Meta templates are needed for incoming patient chats!</strong>
            </p>
            <div className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-teal-800">
              <span className={`size-2 rounded-full ${bookingEnabled ? "bg-teal-500 animate-pulse" : "bg-amber-400"}`} />
              <span>{bookingEnabled ? "WhatsApp Concierge Bot is Active" : "Concierge paused - turn on below"}</span>
            </div>
          </div>

          <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 p-3.5 shadow-2xs">
            <div className="flex items-center gap-2 text-sky-900 font-bold text-xs uppercase tracking-wider">
              <BellRing className="size-4 text-sky-700" />
              <span>2. Outbound Scheduled Alerts (Plan-Scoped Templates)</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-700 leading-relaxed font-medium">
              When Synthycon sends scheduled alerts <strong className="text-slate-900">outside the 24h window</strong> (e.g. 24h & 2h before the visit, doctor shift queue), Meta requires pre-approved templates. Synthycon auto-submits the templates included in your plan right after WhatsApp connection and syncs approval status automatically.
            </p>
            <div className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-sky-800">
              <span className="size-2 rounded-full bg-sky-500" />
              <span>{groups.length} Plan-Included Template Groups Active</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. SECTION HEADER WITH ACTIONS */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 bg-slate-50/70 px-5 py-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-800">PRODUCTION TEMPLATE HEALTH</span>
          <h3 className="mt-0.5 text-base font-bold text-slate-900 leading-snug">Meta Utility Templates & Dispatch Status</h3>
          <p className="mt-1 max-w-2xl text-xs font-medium text-slate-600 leading-relaxed">
            Templates included in your plan are auto-submitted to Meta during WhatsApp onboarding. Use <strong className="text-slate-800">&quot;Refresh Meta Status&quot;</strong> anytime to pull live approvals or <strong className="text-slate-800">&quot;Submit & Sync All&quot;</strong> to re-submit missing ones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!allApproved && (
            <>
              <button
                onClick={() => syncTemplatesWithMeta("sync_status")}
                disabled={busy === "sync_status" || busy === "activate_all"}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 text-xs font-bold text-teal-900 hover:bg-teal-100 shadow-2xs transition disabled:opacity-50"
              >
                {busy === "sync_status" ? "Checking Meta…" : "Refresh Meta Status"}
              </button>
              <button
                onClick={() => syncTemplatesWithMeta("activate_all")}
                disabled={busy === "activate_all" || busy === "sync_status"}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3.5 text-xs font-bold text-white hover:bg-teal-800 shadow-2xs transition disabled:opacity-50"
              >
                <RefreshCw size={13} />
                {busy === "activate_all" ? "Syncing with Meta…" : "Submit & Sync All to Meta"}
              </button>
            </>
          )}
          <a
            href="https://business.facebook.com/wa/manage/message-templates/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
          >
            <span>Open WhatsApp Manager</span>
            <ArrowUpRight size={13} />
          </a>
        </div>
      </header>

      {/* 3. NOTICE BANNER */}
      {notice && (
        <div
          className={`mx-4 mt-4 flex items-center gap-2 rounded-lg p-3 text-xs font-medium ${
            notice.type === "success"
              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
              : "bg-rose-50 text-rose-900 border border-rose-200"
          }`}
        >
          {notice.type === "success" ? <Check size={14} className="text-emerald-700 shrink-0" /> : <AlertCircle size={14} className="text-rose-700 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 4. TEMPLATE CARDS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
        {groups.map((group) => {
          const isExpanded = expandedSpec === group.key;
          return (
            <article
              key={group.key}
              className={`flex flex-col justify-between rounded-xl border p-3.5 shadow-2xs transition hover:border-slate-300 ${
                group.liveVerified
                  ? "border-emerald-200/90 bg-emerald-50/20"
                  : group.approved
                  ? "border-sky-200/90 bg-sky-50/20"
                  : "border-slate-200/80 bg-white"
              }`}
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`grid size-6 shrink-0 place-items-center rounded-md text-xs font-bold ${
                        group.liveVerified
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300/50"
                          : group.approved
                          ? "bg-sky-100 text-sky-800 border border-sky-300/50"
                          : group.rejected
                          ? "bg-rose-100 text-rose-800 border border-rose-300/50"
                          : group.submitted
                          ? "bg-sky-100 text-sky-800 border border-sky-300/50"
                          : "bg-amber-100 text-amber-800 border border-amber-300/50"
                      }`}
                    >
                      {group.liveVerified ? "✓" : group.approved ? "✓" : group.rejected ? "!" : group.submitted ? "•" : "!"}
                    </span>
                    <b className="text-xs font-bold text-slate-900 leading-snug">{group.title}</b>
                  </div>

                  <strong
                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-bold shrink-0 ${
                      group.liveVerified
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : group.approved
                        ? "bg-sky-50 text-sky-800 border border-sky-200"
                        : group.rejected
                        ? "bg-rose-50 text-rose-800 border border-rose-200"
                        : group.submitted
                        ? "bg-sky-50 text-sky-800 border border-sky-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {group.liveVerified
                      ? "Live delivery verified"
                      : group.approved
                      ? "Approved on Meta"
                      : group.rejected
                      ? "Rejected by Meta"
                      : group.submitted
                      ? "Submitted · Meta reviewing"
                      : "Not submitted yet"}
                  </strong>
                </div>

                <p className="mt-2 text-xs font-medium text-slate-600 leading-snug">
                  {group.description}
                </p>

                {/* Template Name */}
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md bg-slate-100/80 px-2 py-1 text-xs font-mono text-slate-800 border border-slate-200/60">
                  <span className="text-xs text-slate-500 font-sans uppercase font-bold tracking-wider">Template</span>
                  <span className="truncate font-semibold text-teal-800">{group.templateName}</span>
                </div>

                {/* Variables */}
                {group.variableEntries.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {group.variableEntries.map(([position, name]) => (
                      <span
                        key={position}
                        className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-xs font-medium text-slate-700 border border-slate-200/80 shadow-2xs capitalize"
                      >
                        <code className="text-xs font-bold text-teal-700">{`{{${position}}}`}</code>
                        {name.replaceAll("_", " ")}
                      </span>
                    ))}
                  </div>
                )}

                {/* Spec drawer toggle */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setExpandedSpec(isExpanded ? null : group.key)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
                  >
                    <span>{isExpanded ? "Hide Meta Spec & Body" : "View Meta Spec & Body"}</span>
                    {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>

                  {isExpanded && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 text-slate-500 font-mono text-xs">
                        <span>CATEGORY: <b className="text-slate-800 font-bold">{group.category}</b></span>
                        <span>LANG: <b className="text-slate-800 font-bold">English (en)</b></span>
                      </div>
                      <p className="mt-1.5 text-slate-700 font-mono text-xs leading-relaxed bg-white p-2 rounded border border-slate-200">
                        {group.bodyText}
                      </p>
                      <button
                        type="button"
                        onClick={() => copyText(group.key, group.bodyText)}
                        className="mt-2 inline-flex items-center gap-1 rounded bg-white px-2 py-1 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-100 transition"
                      >
                        {copiedKey === group.key ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                        <span>{copiedKey === group.key ? "Copied to clipboard!" : "Copy body for Meta"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Footer & Action */}
              <div className="mt-3 pt-2.5 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <div className="flex items-center gap-2">
                    <span><b className="text-slate-900 font-bold">{group.queued}</b> queued</span>
                    <span className="text-slate-300">·</span>
                    <span><b className="text-slate-900 font-bold">{group.failed}</b> failed</span>
                  </div>
                </div>

                {!group.approved && (
                  <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
                    <p className="text-xs font-medium text-slate-600">
                      {group.rejected
                        ? "Meta rejected this template. Re-submit our updated compliant template or check WhatsApp Manager."
                        : group.submitted
                        ? "Already submitted to Meta (approval usually takes 1–2 mins). Click below to check live status."
                        : "Ready to submit automatically to your connected Meta WABA."}
                    </p>
                    <button
                      onClick={() => activateGroup(group.key)}
                      disabled={busy === group.key}
                      className="mt-2 w-full inline-flex h-7.5 items-center justify-center rounded-md bg-slate-900 px-2.5 text-xs font-bold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-40"
                    >
                      {busy === group.key
                        ? "Checking Meta…"
                        : group.rejected
                        ? "Resubmit to Meta"
                        : group.submitted
                        ? "Refresh Meta Approval Status"
                        : "Submit to Meta"}
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Safety rule footer */}
      <footer className="flex items-start gap-2 border-t border-slate-100 bg-amber-50/40 px-4 py-2.5 text-xs text-amber-950">
        <b className="font-bold shrink-0 text-amber-800">Safety note:</b>
        <span className="text-xs font-medium text-amber-900 leading-relaxed">
          &quot;Active in Synthycon&quot; allows automated queues to attempt delivery. A green verification badge appears as soon as Meta confirms real patient delivery from your connected WhatsApp number.
        </span>
      </footer>
    </section>
  );
}
