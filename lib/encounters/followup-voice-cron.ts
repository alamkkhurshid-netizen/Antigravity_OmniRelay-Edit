import type { RecommendedTestItem } from "./mom-types";

export function currentIstHourMinute(now = new Date()): { hour: number; minute: number; dateKey: string } {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  return {
    hour: ist.getUTCHours(),
    minute: ist.getUTCMinutes(),
    dateKey: ist.toISOString().slice(0, 10),
  };
}

export function isWithinTraiCallingHours(now = new Date()): boolean {
  const { hour, minute } = currentIstHourMinute(now);
  const mins = hour * 60 + minute;
  // 09:00 IST (540) to 20:30 IST (1230)
  return mins >= 540 && mins <= 1230;
}

export function isAlreadyBookedForFollowupWindow(
  existingAppointments: Array<{ starts_at?: string | null; status?: string | null }>,
  dueAtIso: string,
): boolean {
  const dueMs = Date.parse(dueAtIso);
  if (Number.isNaN(dueMs)) return false;
  const windowMs = 4 * 24 * 60 * 60 * 1000; // +-4 days around advised review
  for (const appt of existingAppointments) {
    const st = String(appt.status ?? "").toLowerCase();
    if (!["confirmed", "booked", "pending", "rescheduled"].includes(st)) continue;
    const sMs = appt.starts_at ? Date.parse(appt.starts_at) : Number.NaN;
    if (!Number.isNaN(sMs) && Math.abs(sMs - dueMs) <= windowMs) {
      return true;
    }
  }
  return false;
}

export function hasRecentUploadedReport(
  docs: Array<{ created_at?: string | null; document_type?: string | null }>,
  sinceDays = 14,
  now = new Date(),
): boolean {
  const cutoff = now.getTime() - sinceDays * 24 * 60 * 60 * 1000;
  for (const d of docs) {
    const ts = d.created_at ? Date.parse(d.created_at) : Number.NaN;
    if (!Number.isNaN(ts) && ts >= cutoff) return true;
  }
  return false;
}

export function buildFollowupDialPayload(params: {
  followupId: string;
  organizationId: string;
  patientName: string;
  patientPhoneE164: string;
  doctorName: string | null;
  dueAtIso: string;
  followupType: string;
  reason: string | null;
  preferredLanguage: string | null;
  recommendedTests: RecommendedTestItem[];
  hasUploadedReports: boolean;
  callerId: string;
}) {
  const targetDateLabel = new Date(params.dueAtIso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  return {
    to_phone: params.patientPhoneE164,
    patient_name: params.patientName,
    doctor_name: params.doctorName || "your doctor",
    appointment_time: targetDateLabel,
    appointment_id: null,
    caller_id: params.callerId,
    campaign_type: params.followupType || "followup_booking",
    tenant_id: params.organizationId,
    custom_context: {
      followup_id: params.followupId,
      preferred_language: params.preferredLanguage || "",
      followup_reason: params.reason || "",
      target_date: targetDateLabel,
      recommended_tests: params.recommendedTests,
      has_uploaded_reports: params.hasUploadedReports,
    },
  };
}
