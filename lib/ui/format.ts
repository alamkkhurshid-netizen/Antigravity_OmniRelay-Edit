import { normalizeCanonicalPhone } from "@/lib/patient/security";

const STATUS_LABELS: Record<string, string> = {
  // Appointment / booking statuses
  pending: "Pending",
  confirmed: "Confirmed",
  arrived: "Arrived",
  in_consultation: "In Consultation",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
  canceled: "Cancelled",
  no_show: "No-Show",
  rescheduling_required: "Reschedule Required",
  reschedule_required: "Reschedule Required",
  checked_in: "Arrived",
  // Payment statuses & modes
  not_required: "No Payment Required",
  unpaid: "Unpaid",
  payment_pending: "Payment Pending",
  awaiting_payment: "Awaiting Payment",
  pending_payment: "Payment Pending",
  paid: "Paid",
  partially_paid: "Partially Paid",
  refunded: "Refunded",
  refund_pending: "Refund Pending",
  partially_refunded: "Partially Refunded",
  failed: "Failed",
  expired: "Expired",
  pay_at_clinic: "Pay at Clinic",
  pay_at_location: "Pay at Clinic",
  direct_upi: "Direct Clinic UPI",
  direct_byo: "Direct Clinic Gateway",
  platform_split: "Synthycon Split",
  // Document / care / workflow enums
  lab_report: "Lab Report",
  discharge_summary: "Discharge Summary",
  prescription: "Prescription",
  imaging: "Imaging Scan",
  other: "Other",
  whatsapp: "WhatsApp",
  whatsapp_concierge: "WhatsApp Concierge",
  voice_agent: "Voice AI",
  voice_ai: "Voice AI",
  walk_in: "Walk-In",
  web: "Web Booking",
  staff: "Clinic Desk",
  manual: "Clinic Desk",
  public_web: "Web Booking",
  online: "Online",
  // Follow-ups / plans / alerts / orders
  doctor_leave: "Doctor Leave",
  holiday: "Holiday",
  emergency: "Emergency",
  draft: "Draft",
  scheduled: "Scheduled",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  queued: "Queued",
  processing: "Processing",
  active: "Active",
  paused: "Paused",
  archived: "Archived",
  resolved: "Resolved",
  closed: "Closed",
  contained: "Contained",
  open: "Open",
  skipped: "Skipped",
  retrying: "Retrying",
  passed: "Passed",
  armed: "Armed",
  running: "Running",
  not_applicable: "Not Applicable",
};

/**
 * Converts a raw database enum / snake_case value into a clean human-readable label.
 * Never returns raw "snake_case", "null", or "undefined".
 */
export function formatStatusLabel(raw: string | null | undefined, fallback = "—"): string {
  const cleaned = String(raw ?? "").trim();
  if (!cleaned || cleaned === "null" || cleaned === "undefined") {
    return fallback;
  }
  const key = cleaned.toLowerCase();
  if (STATUS_LABELS[key]) {
    return STATUS_LABELS[key];
  }
  return cleaned
    .replaceAll("_", " ")
    .replaceAll("-", " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Formats an Indian or international phone number consistently for UI display
 * (e.g. "+91 96815 82626"), reusing the canonical phone normalizer.
 */
export function formatIndianPhoneDisplay(raw: string | null | undefined, fallback = "—"): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return fallback;
  }
  const canonical = normalizeCanonicalPhone(trimmed);
  if (canonical && /^\+91\d{10}$/.test(canonical.e164)) {
    return `+91 ${canonical.last10.slice(0, 5)} ${canonical.last10.slice(5)}`;
  }
  const justDigits = trimmed.replace(/\D/g, "");
  if (justDigits.length === 10 && /^[6-9]/.test(justDigits)) {
    return `+91 ${justDigits.slice(0, 5)} ${justDigits.slice(5)}`;
  }
  if (canonical?.e164) {
    return canonical.e164;
  }
  return trimmed;
}

/**
 * Formats a timestamp consistently in IST clinic format (e.g. "01 Jan 2027, 04:19 PM").
 */
export function formatClinicDateTimeIST(raw: string | Date | null | undefined, fallback = "—"): string {
  if (!raw) return fallback;
  const date = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
