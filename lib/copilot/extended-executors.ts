import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createExpressBookingPaymentLink } from "@/lib/billing/booking-payment-link";
import { processBookingRefundForAppointment } from "@/lib/billing/cashfree-refunds";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import type { CopilotExecutableAction } from "@/lib/copilot/proposal-token";
import { formatDoctorName } from "@/lib/format-doctor-name";
import { normalizeCanonicalPhone } from "@/lib/patient/security";
import { parseServiceControls } from "@/lib/service-controls";
import { formatStatusLabel } from "@/lib/ui/format";
import { getVoiceEngineApiKey, getVoiceEngineUrl } from "@/lib/voice/config";
import { resolveAuthorizedCallerId } from "@/lib/voice/security";

export const ADMIN_ONLY_EXTENDED_ACTIONS = new Set<CopilotExecutableAction>([
  "manage_voice_reminder",
  "trigger_voice_call",
  "decide_booking_request",
  "ops_recovery_action",
  "send_recall_or_review_campaign",
  "update_schedule_rule",
  "reply_gbp_review",
  "geo_or_report_action",
  "upsert_knowledge_or_fee",
]);

export const OWNER_ONLY_EXTENDED_ACTIONS = new Set<CopilotExecutableAction>([
  "payment_or_refund_action",
  "toggle_service_control",
]);

export const FAIL_CLOSED_REPLAY_ACTIONS = new Set<CopilotExecutableAction>([
  "bulk_reschedule_doctor_date",
  "create_appointment",
  "update_appointment_status",
  "manage_voice_reminder",
  "send_patient_message",
  "trigger_voice_call",
  "decide_booking_request",
  "manage_care_task",
  "ops_recovery_action",
  "send_recall_or_review_campaign",
  "update_schedule_rule",
  "reply_gbp_review",
  "geo_or_report_action",
  "schedule_vaccine_followup",
  "upsert_knowledge_or_fee",
  "payment_or_refund_action",
  "toggle_service_control",
]);

export const EXTENDED_EXECUTABLE_ACTIONS = FAIL_CLOSED_REPLAY_ACTIONS;

export const ALLOWED_VOICE_REMINDER_CONTROL_KEYS = [
  "outbound_voice_enabled",
  "whatsapp_enabled",
] as const;

export function isWithinIstWindow(startHour: number, startMinute: number, endHour: number, endMinute: number, now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const mins = hh * 60 + mm;
  return mins >= startHour * 60 + startMinute && mins <= endHour * 60 + endMinute;
}

export function looksLikePhi(text: string, knownPatientNames: string[] = []): boolean {
  if (!text) return false;
  // Raw or formatted phone / Aadhaar / ABHA / MRN numeric runs (>= 9 digits)
  const digitRuns = text.match(/(?:\d[\s\-().]*){9,}/g);
  if (digitRuns && digitRuns.length > 0) return true;
  // Email addresses
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) return true;
  // Healthcare ID prefixes
  if (/\b(abha|aadhaar|aadhar|uhid|mrn|ssn|pan)\s*[:#-]?\s*[a-z0-9-]{4,}/i.test(text)) return true;
  // Clinical terms (English + common Hindi/Hinglish)
  if (
    /\b(diagnosed|diagnosis|prescription|prescribed|dosage|mg|ml|mcg|tablet|capsule|injection|insulin|bp\s*\d+|blood\s*pressure|sugar\s*\d+|glucose|hba1c|diabetes|hypertension|thyroid|cancer|chemo|chemotherapy|hiv|aids|std|abortion|depression|ultrasound|pcos|allergy|fever|pregnancy|pregnant|tuberculosis|asthma|kidney|dialysis|biopsy|ivf|dengue|malaria|typhoid|surgery|operated|dawai|goli|bimari|beemari|bukhar|x-?ray|mri|ct\s*scan|ecg)\b/i.test(
      text
    )
  ) {
    return true;
  }
  const lower = text.toLowerCase();
  for (const name of knownPatientNames) {
    const trimmed = name.trim().toLowerCase();
    if (trimmed.length >= 4 && lower.includes(trimmed)) {
      return true;
    }
  }
  return false;
}

function formatIstHHMM(date: Date): { hh: string; mm: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  return {
    hh: parts.find((p) => p.type === "hour")?.value ?? "09",
    mm: parts.find((p) => p.type === "minute")?.value ?? "00",
  };
}

/**
 * Persists a sanitized audit record into public.operational_events using schema-valid
 * `severity` ('warning' | 'error' | 'critical') and `error_code` (2..100 chars).
 * Never embeds patient names, phones, or raw provider payloads in safe_message.
 */
async function logAuditEvent(
  admin: SupabaseClient,
  organizationId: string,
  eventSource: string,
  safeMessage: string,
  metadata?: Record<string, unknown>
): Promise<boolean> {
  const errorCode = eventSource
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 96);
  const { error } = await admin.from("operational_events").insert({
    organization_id: organizationId,
    event_source: eventSource.slice(0, 96),
    severity: "warning",
    error_code: errorCode.length >= 2 ? errorCode : "copilot_audit",
    safe_message: safeMessage.slice(0, 480),
    metadata: metadata ?? {},
  });
  if (error) {
    console.error("[CopilotAudit] operational_events insert failed:", error.message);
    return false;
  }
  return true;
}

async function verifyResourceInOrg(
  admin: SupabaseClient,
  organizationId: string,
  resourceId: string
): Promise<boolean> {
  const { data, error } = await admin
    .from("booking_resources")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", resourceId)
    .maybeSingle();
  return !error && Boolean(data?.id);
}

async function verifyLocationInOrg(
  admin: SupabaseClient,
  organizationId: string,
  locationId: string
): Promise<boolean> {
  const { data, error } = await admin
    .from("business_locations")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("id", locationId)
    .maybeSingle();
  return !error && Boolean(data?.id);
}

async function verifyPatientInOrg(
  admin: SupabaseClient,
  organizationId: string,
  patientId: string
): Promise<{ ok: boolean; fullName?: string; phone?: string | null }> {
  const { data, error } = await admin
    .from("patient_profiles")
    .select("id, full_name, phone")
    .eq("organization_id", organizationId)
    .eq("id", patientId)
    .maybeSingle();
  if (error || !data?.id) return { ok: false };
  return {
    ok: true,
    fullName: data.full_name ? String(data.full_name) : undefined,
    phone: data.phone ? String(data.phone) : null,
  };
}

async function verifyVisitingDoctorPatientScope(
  admin: SupabaseClient,
  organizationId: string,
  doctorScopedId: string | null,
  patientId: string
): Promise<boolean> {
  if (!doctorScopedId) return false;
  const pat = await verifyPatientInOrg(admin, organizationId, patientId);
  if (!pat.ok || !pat.phone) return false;
  const norm = normalizeCanonicalPhone(pat.phone);
  if (!norm.last10) return false;
  const { data, error } = await admin
    .from("appointments")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("resource_id", doctorScopedId)
    .ilike("customer_phone", `%${norm.last10}`)
    .limit(1);
  return !error && Boolean(data && data.length > 0);
}

/**
 * Clinic staff cannot mutate personal consumer Care Pass AI voice reminders
 * (owned by patient_accounts and billed to the patient's personal wallet).
 */
export async function resolveClinicOwnedVoiceReminder(
  _admin: SupabaseClient,
  _organizationId: string,
  _reminderId: string
): Promise<{ ok: false; error: string }> {
  return {
    ok: false,
    error:
      "Personal Care Pass AI voice reminders are owned and paid for by the patient. Only the patient can pause, resume, or skip them in Care Pass. To retry or pause clinic-scheduled appointment reminders, use Operations Recovery.",
  };
}

export interface ExtendedExecContext {
  admin: SupabaseClient;
  userSupabase: SupabaseClient;
  organizationId: string;
  organizationName: string;
  userId: string;
  isOwnerOrAdmin: boolean;
  isOwner: boolean;
  isVisitingDoctorOnly: boolean;
  doctorScopedId: string | null;
}

export interface ExtendedExecResult {
  status: number;
  body: Record<string, unknown>;
}

function safeRevalidatePath(path: string): void {
  try {
    revalidatePath(path);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes("static generation store missing")) {
      console.warn("[Copilot] revalidatePath warning:", msg);
    }
  }
}

export async function executeConfirmedExtendedAction(
  ctx: ExtendedExecContext,
  actionType: CopilotExecutableAction,
  payload: Record<string, unknown>
): Promise<ExtendedExecResult> {
  const { admin, userSupabase, organizationId, userId } = ctx;
  const nowIso = new Date().toISOString();

  if (OWNER_ONLY_EXTENDED_ACTIONS.has(actionType) && !ctx.isOwner) {
    return { status: 403, body: { error: "Strictly Clinic Owner role is required for this action." } };
  }
  if (ADMIN_ONLY_EXTENDED_ACTIONS.has(actionType) && !ctx.isOwnerOrAdmin) {
    return { status: 403, body: { error: "Clinic Owner or Admin role is required for this action." } };
  }

  // ---- WAVE 1 (TIER 1) ----
  if (actionType === "bulk_reschedule_doctor_date") {
    if (!ctx.isOwnerOrAdmin && !ctx.isVisitingDoctorOnly) {
      return { status: 403, body: { error: "Owner, Admin, or Visiting Doctor role is required for bulk rescheduling." } };
    }
    const resourceId = String(payload.resourceId ?? "");
    const targetDate = String(payload.targetDate ?? "");
    const appointmentIds = Array.isArray(payload.appointmentIds)
      ? payload.appointmentIds.map(String).filter(Boolean)
      : [];
    if (ctx.isVisitingDoctorOnly && (!ctx.doctorScopedId || resourceId !== ctx.doctorScopedId)) {
      return { status: 403, body: { error: "Visiting doctors can only shift their own chamber schedule." } };
    }
    if (!resourceId || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || !appointmentIds.length) {
      return { status: 400, body: { error: "Invalid bulk reschedule proposal payload." } };
    }
    if (!(await verifyResourceInOrg(admin, organizationId, resourceId))) {
      return { status: 404, body: { error: "Doctor resource not found in this clinic." } };
    }

    const { data: appts, error: fetchErr } = await admin
      .from("appointments")
      .select("id, customer_name, starts_at, ends_at, location_id, status")
      .eq("organization_id", organizationId)
      .eq("resource_id", resourceId)
      .in("id", appointmentIds)
      .in("status", ["pending", "payment_pending", "confirmed", "rescheduling_required"]);

    if (fetchErr) {
      console.error("[CopilotBulkReschedule] Fetch error:", fetchErr.message);
      return { status: 500, body: { error: "Could not load appointments for rescheduling." } };
    }
    if (!appts?.length) {
      return { status: 409, body: { error: "No eligible active appointments remain to reschedule." } };
    }

    let movedCount = 0;
    let conflictCount = 0;
    let systemErrorCount = 0;
    for (const appt of appts) {
      const origStart = new Date(String(appt.starts_at));
      const origEnd = new Date(String(appt.ends_at));
      const durationMs = origEnd.getTime() - origStart.getTime();
      if (!Number.isFinite(durationMs) || durationMs <= 0) {
        conflictCount++;
        continue;
      }
      const { hh, mm } = formatIstHHMM(origStart);
      const newStartIso = new Date(`${targetDate}T${hh}:${mm}:00+05:30`).toISOString();
      const newEndIso = new Date(new Date(newStartIso).getTime() + durationMs).toISOString();

      // Check existing overlapping active booking on the same doctor & target window
      const { data: overlap, error: ovErr } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("resource_id", resourceId)
        .neq("id", appt.id)
        .in("status", ["pending", "payment_pending", "confirmed", "arrived", "in_consultation"])
        .lt("starts_at", newEndIso)
        .gt("ends_at", newStartIso)
        .limit(1);
      if (ovErr) {
        console.error("[CopilotBulkReschedule] Overlap check error:", ovErr.message);
        systemErrorCount++;
        continue;
      }
      if (overlap && overlap.length > 0) {
        conflictCount++;
        continue;
      }

      const { data: updatedRow, error: updErr } = await admin
        .from("appointments")
        .update({
          starts_at: newStartIso,
          ends_at: newEndIso,
          updated_at: nowIso,
        })
        .eq("organization_id", organizationId)
        .eq("id", appt.id)
        .eq("status", appt.status)
        .select("id")
        .maybeSingle();

      if (updErr) {
        if (updErr.code === "23P01" || updErr.code === "23505") {
          conflictCount++;
        } else {
          console.error("[CopilotBulkReschedule] Update error:", updErr.message);
          systemErrorCount++;
        }
      } else if (!updatedRow) {
        conflictCount++;
      } else {
        movedCount++;
      }
    }

    await logAuditEvent(
      admin,
      organizationId,
      "copilot_bulk_reschedule",
      `Bulk rescheduled ${movedCount} visit(s) to ${targetDate}; ${conflictCount} conflict(s), ${systemErrorCount} error(s).`,
      { resourceId, targetDate, movedCount, conflictCount, systemErrorCount, userId }
    );
    safeRevalidatePath("/app/appointments");
    if (movedCount === 0 && systemErrorCount > 0) {
      return { status: 500, body: { error: "Reschedule failed due to a database error. No visits were moved." } };
    }
    return {
      status: 200,
      body: {
        ok: systemErrorCount === 0,
        result: {
          ok: systemErrorCount === 0,
          waSent: 0,
          callbackNeededCount: conflictCount,
          calendarUpdated: movedCount > 0,
          summaryText: `Moved ${movedCount} appointment(s) to ${targetDate} (original statuses preserved; reminders require manual review).${conflictCount ? ` ${conflictCount} conflict(s) kept at their original time for manual callback.` : ""}${systemErrorCount ? ` ${systemErrorCount} failed unexpectedly.` : ""}`,
        },
      },
    };
  }

  if (actionType === "create_appointment") {
    const resourceId = String(payload.resourceId ?? "");
    const locationId = String(payload.locationId ?? "");
    const patientName = String(payload.patientName ?? "").trim();
    const startsAtIso = String(payload.startsAtIso ?? "");
    const serviceQuery = payload.serviceQuery ? String(payload.serviceQuery).trim() : "";
    const parsedStart = Date.parse(startsAtIso);
    if (!resourceId || !locationId || patientName.length < 2 || Number.isNaN(parsedStart)) {
      return { status: 400, body: { error: "Invalid appointment booking proposal." } };
    }
    if (parsedStart < Date.now() - 60_000) {
      return { status: 400, body: { error: "Cannot book an appointment in the past." } };
    }
    if (ctx.isVisitingDoctorOnly && (!ctx.doctorScopedId || resourceId !== ctx.doctorScopedId)) {
      return { status: 403, body: { error: "Visiting doctors can only book in their own chamber." } };
    }
    const [resOk, locOk] = await Promise.all([
      verifyResourceInOrg(admin, organizationId, resourceId),
      verifyLocationInOrg(admin, organizationId, locationId),
    ]);
    if (!resOk || !locOk) {
      return { status: 404, body: { error: "Doctor or clinic branch not found in this workspace." } };
    }

    let svcQuery = admin
      .from("organization_services")
      .select("id, name, duration_minutes")
      .eq("organization_id", organizationId)
      .eq("active", true);
    if (serviceQuery) {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(serviceQuery)) {
        svcQuery = svcQuery.eq("id", serviceQuery);
      } else {
        const cleaned = serviceQuery.replace(/[%_,().*'"\\]/g, "").trim();
        if (!cleaned) {
          return { status: 400, body: { error: "Invalid service query." } };
        }
        svcQuery = svcQuery.ilike("name", `%${cleaned}%`);
      }
    }
    const { data: svcs, error: svcErr } = await svcQuery.order("created_at", { ascending: true }).limit(1);
    if (svcErr) {
      console.error("[CopilotCreateAppointment] Service query error:", svcErr.message);
      return { status: 500, body: { error: "Could not look up clinic services." } };
    }
    const svc = svcs?.[0];
    if (!svc) {
      return {
        status: 400,
        body: { error: serviceQuery ? `No active clinic service matched "${serviceQuery}".` : "No active clinic service configured for booking." },
      };
    }

    const durationMin = Math.max(10, Number(svc.duration_minutes || 20));
    const endsAtIso = new Date(parsedStart + durationMin * 60_000).toISOString();
    const { data: overlap } = await admin
      .from("appointments")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("resource_id", resourceId)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived", "in_consultation"])
      .lt("starts_at", endsAtIso)
      .gt("ends_at", new Date(parsedStart).toISOString())
      .limit(1);
    if (overlap && overlap.length > 0) {
      return { status: 409, body: { error: "That time slot overlaps an existing appointment." } };
    }

    const phoneObj = payload.patientPhone ? normalizeCanonicalPhone(String(payload.patientPhone)) : null;
    const { data: created, error } = await admin
      .from("appointments")
      .insert({
        organization_id: organizationId,
        resource_id: resourceId,
        location_id: locationId,
        service_id: svc.id,
        customer_name: patientName,
        customer_phone: phoneObj?.e164 ? phoneObj.e164 : null,
        starts_at: new Date(parsedStart).toISOString(),
        ends_at: endsAtIso,
        status: "confirmed",
        source: "dashboard",
        notes: payload.notes ? String(payload.notes).slice(0, 400) : "Booked via Clinic Copilot",
      })
      .select("id")
      .single();

    if (error || !created) {
      console.error("[CopilotCreateAppointment] Insert error:", error?.message);
      const isConflict = error?.code === "23P01" || error?.code === "23505";
      return {
        status: isConflict ? 409 : 400,
        body: { error: isConflict ? "That time slot conflicts with an existing booking." : "Could not create appointment." },
      };
    }
    safeRevalidatePath("/app/appointments");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: true,
          summaryText: `Booked ${patientName} (${svc.name}) for ${new Date(parsedStart).toISOString().slice(0, 16)} UTC.`,
        },
      },
    };
  }

  if (actionType === "update_appointment_status") {
    const apptId = String(payload.appointmentId ?? "");
    const newStatus = String(payload.newStatus ?? "");
    const { data: appt, error: fetchErr } = await admin
      .from("appointments")
      .select("id, customer_name, status, resource_id")
      .eq("organization_id", organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (fetchErr) return { status: 500, body: { error: "Could not load appointment." } };
    if (!appt) return { status: 404, body: { error: "Appointment not found." } };
    if (ctx.isVisitingDoctorOnly && (!ctx.doctorScopedId || appt.resource_id !== ctx.doctorScopedId)) {
      return { status: 403, body: { error: "Chamber scope violation." } };
    }
    const allowedMap: Record<string, string[]> = {
      pending: ["confirmed", "cancelled"],
      rescheduling_required: ["confirmed", "cancelled"],
      confirmed: ["arrived", "no_show", "completed", "cancelled"],
      arrived: ["in_consultation", "completed", "cancelled"],
    };
    if (!allowedMap[appt.status]?.includes(newStatus)) {
      return {
        status: 409,
        body: { error: `Transition from ${formatStatusLabel(appt.status)} to ${formatStatusLabel(newStatus)} is not allowed.` },
      };
    }
    const { data: updated, error } = await admin
      .from("appointments")
      .update({ status: newStatus, updated_at: nowIso })
      .eq("organization_id", organizationId)
      .eq("id", apptId)
      .eq("status", appt.status)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[CopilotStatus] Update error:", error.message);
      return { status: 400, body: { error: "Could not update appointment status." } };
    }
    if (!updated) {
      return { status: 409, body: { error: "Appointment status changed concurrently. Refresh and try again." } };
    }
    safeRevalidatePath("/app/appointments");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: true,
          summaryText: `Marked ${appt.customer_name} as ${formatStatusLabel(newStatus)}.`,
        },
      },
    };
  }

  if (actionType === "manage_voice_reminder") {
    const reminderId = String(payload.reminderId ?? "");
    const ownership = await resolveClinicOwnedVoiceReminder(admin, organizationId, reminderId);
    return {
      status: 403,
      body: { error: ownership.error },
    };
  }

  if (actionType === "send_patient_message") {
    const apptId = String(payload.appointmentId ?? "");
    const mode = String(payload.mode ?? "message");
    let apptQ = admin
      .from("appointments")
      .select("id, resource_id, customer_phone")
      .eq("organization_id", organizationId)
      .eq("id", apptId);
    if (ctx.isVisitingDoctorOnly) {
      if (!ctx.doctorScopedId) {
        return { status: 403, body: { error: "Visiting doctor chamber link missing." } };
      }
      apptQ = apptQ.eq("resource_id", ctx.doctorScopedId);
    }
    const { data: appt, error: apptErr } = await apptQ.maybeSingle();
    if (apptErr) return { status: 500, body: { error: "Could not load appointment." } };
    if (!appt?.customer_phone) {
      return { status: 404, body: { error: "Appointment or patient phone missing in allowed scope." } };
    }
    await logAuditEvent(
      admin,
      organizationId,
      "copilot_patient_message_handoff",
      `Staff logged manual ${mode} handoff note for appointment ${apptId.slice(0, 8)}.`,
      { userId, mode }
    );
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 1,
          calendarUpdated: false,
          summaryText:
            mode === "vault_link"
              ? "No message sent automatically. Open the Patient Drawer inside /app/appointments to send the signed Health Vault magic link."
              : "No message sent automatically. Open Doctor Chat inside /app/appointments to send this draft within the active session window.",
        },
      },
    };
  }

  if (actionType === "trigger_voice_call") {
    const campaignType = String(payload.campaignType ?? "") === "marketing" ? "marketing" : "reminder";
    if (campaignType === "marketing") {
      if (!isWithinIstWindow(10, 0, 21, 0)) {
        return {
          status: 400,
          body: { error: "Blocked by TRAI promotional calling window (10:00–21:00 IST)." },
        };
      }
    } else if (!isWithinIstWindow(8, 0, 20, 30)) {
      return {
        status: 400,
        body: { error: "Blocked by clinic TRAI calling window (08:00–20:30 IST). Please schedule during daytime hours." },
      };
    }

    const { data: orgRow, error: orgErr } = await admin
      .from("organizations")
      .select("extra")
      .eq("id", organizationId)
      .maybeSingle();
    if (orgErr) return { status: 500, body: { error: "Could not verify clinic voice controls." } };
    const controls = parseServiceControls(orgRow?.extra);
    if (!controls.outbound_voice_enabled) {
      return { status: 403, body: { error: "Outbound Voice AI is currently paused in clinic controls." } };
    }
    const ent = await checkFeatureEntitlement(organizationId, "voice_ai_agent");
    if (!ent.allowed) {
      return { status: 402, body: { error: ent.reason || "Voice AI requires Voice Starter or higher." } };
    }
    const quota = await getVoiceQuotaStatus(organizationId);
    if (!quota.allowed) {
      return { status: 402, body: { error: "Voice AI minutes quota and wallet buffer exhausted." } };
    }

    const apptId = String(payload.appointmentId ?? "");
    const { data: appt, error: apptErr } = await admin
      .from("appointments")
      .select("id, customer_name, customer_phone, status, starts_at, resource:booking_resources(name)")
      .eq("organization_id", organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (apptErr) return { status: 500, body: { error: "Could not load appointment." } };
    if (!appt?.customer_phone) return { status: 404, body: { error: "Appointment phone not found." } };
    if (["cancelled", "completed", "no_show"].includes(String(appt.status))) {
      return { status: 409, body: { error: `Cannot call a ${formatStatusLabel(appt.status)} appointment.` } };
    }

    // Verify patient consent / opt-out status using normalized last10 matching (prevents E.164 format bypass)
    const phoneNorm = normalizeCanonicalPhone(String(appt.customer_phone));
    if (!phoneNorm.last10) {
      return { status: 400, body: { error: "Patient phone number could not be normalized for opt-out verification." } };
    }
    const { data: optOuts, error: optErr } = await admin
      .from("communication_opt_outs")
      .select("scope")
      .eq("organization_id", organizationId)
      .ilike("address", `%${phoneNorm.last10}`);
    if (optErr) {
      return { status: 500, body: { error: "Could not verify patient opt-out list." } };
    }
    const blockedScopes = campaignType === "marketing" ? ["all", "marketing"] : ["all", "care"];
    if ((optOuts ?? []).some((o) => blockedScopes.includes(String(o.scope)))) {
      return { status: 403, body: { error: "Blocked: patient has opted out of this call category." } };
    }
    const { data: profiles, error: profErr } = await admin
      .from("patient_profiles")
      .select("care_communications_consent, marketing_consent")
      .eq("organization_id", organizationId)
      .ilike("phone", `%${phoneNorm.last10}`)
      .limit(5);
    if (profErr) {
      return { status: 500, body: { error: "Could not verify patient consent status." } };
    }
    if (campaignType === "marketing") {
      const hasMarketingConsent = (profiles ?? []).some((p) => p.marketing_consent === true);
      const anyRevoked = (profiles ?? []).some((p) => p.marketing_consent === false);
      if (!hasMarketingConsent || anyRevoked) {
        return { status: 403, body: { error: "Blocked: explicit patient marketing consent is required for promotional AI calls." } };
      }
    } else if ((profiles ?? []).some((p) => p.care_communications_consent === false)) {
      return { status: 403, body: { error: "Blocked: patient has withdrawn care communications consent." } };
    }

    const callerCheck = await resolveAuthorizedCallerId(admin, organizationId, null);
    const engineUrl = getVoiceEngineUrl();
    const apiKey = getVoiceEngineApiKey();
    if (!engineUrl || !apiKey) {
      return { status: 503, body: { error: "Voice Engine is not configured on the server." } };
    }
    const docObj = Array.isArray(appt.resource) ? appt.resource[0] : (appt.resource as { name?: string } | null);
    let res: Response;
    try {
      res = await fetch(`${engineUrl}/dial`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body: JSON.stringify({
          to_phone: phoneNorm.e164 || appt.customer_phone,
          patient_name: appt.customer_name,
          doctor_name: docObj?.name ? formatDoctorName(docObj.name) : "the doctor",
          appointment_id: appt.id,
          campaign_type: campaignType,
          caller_id: callerCheck.callerId,
          tenant_id: organizationId,
          custom_context: { organization_id: organizationId, user_id: userId, max_duration_seconds: quota.maxAllowedCallSeconds },
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      console.error("[CopilotDial] Voice engine error:", err instanceof Error ? err.message : String(err));
      return { status: 504, body: { error: "Voice engine timed out or was unreachable." } };
    }
    if (!res.ok) {
      return { status: 502, body: { error: `Voice engine rejected dial request (${res.status}).` } };
    }
    await logAuditEvent(admin, organizationId, "copilot_voice_dial", `Outbound AI call triggered (${campaignType}) for appointment ${apptId.slice(0, 8)}.`, { userId, campaignType });
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Initiated Maya AI outbound call (${formatStatusLabel(campaignType)}) for appointment ${apptId.slice(0, 8)}.`,
        },
      },
    };
  }

  // ---- WAVE 2 (TIER 2) ----
  if (actionType === "decide_booking_request") {
    const requestId = String(payload.requestId ?? "");
    const decision = String(payload.decision ?? "");
    // Call via userSupabase so private.is_organization_member(org, 'admin') sees auth.uid().
    const { error } = await userSupabase.rpc("decide_whatsapp_booking_request", {
      p_organization_id: organizationId,
      p_request_id: requestId,
      p_decision: decision,
      p_note: payload.note ? String(payload.note) : null,
    });
    if (error) {
      console.error("[CopilotBookingDecision] RPC error:", error.message);
      return { status: 400, body: { error: "Could not apply booking request decision." } };
    }
    safeRevalidatePath("/app/action-centre");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: decision === "approve",
          summaryText: `Booking request updated (${formatStatusLabel(decision)}).`,
        },
      },
    };
  }

  if (actionType === "manage_care_task") {
    const op = String(payload.operation ?? "");
    if (op === "create") {
      const patientId = String(payload.patientId ?? "");
      const pat = await verifyPatientInOrg(admin, organizationId, patientId);
      if (!pat.ok) {
        return { status: 404, body: { error: "Patient not found in this clinic." } };
      }
      if (ctx.isVisitingDoctorOnly && !(await verifyVisitingDoctorPatientScope(admin, organizationId, ctx.doctorScopedId, patientId))) {
        return { status: 403, body: { error: "Visiting doctors can only create tasks for their own chamber patients." } };
      }
      // Execute via userSupabase so private.normalize_patient_care_task() preserves auth.uid().
      const { error } = await userSupabase.from("patient_care_tasks").insert({
        organization_id: organizationId,
        patient_id: patientId,
        task_type: "follow_up",
        title: String(payload.title ?? "").slice(0, 160),
        details: payload.details ? String(payload.details).slice(0, 500) : null,
        priority: String(payload.priority ?? "normal"),
        status: "open",
        created_by: userId,
      });
      if (error) {
        console.error("[CopilotCareTask] Insert error:", error.message);
        return { status: 400, body: { error: "Could not create care task." } };
      }
    } else if (op === "complete" || op === "cancel") {
      const taskId = String(payload.taskId ?? "");
      if (ctx.isVisitingDoctorOnly) {
        const { data: existingTask } = await admin
          .from("patient_care_tasks")
          .select("patient_id")
          .eq("organization_id", organizationId)
          .eq("id", taskId)
          .maybeSingle();
        if (!existingTask?.patient_id || !(await verifyVisitingDoctorPatientScope(admin, organizationId, ctx.doctorScopedId, String(existingTask.patient_id)))) {
          return { status: 403, body: { error: "Visiting doctors can only update tasks for their own chamber patients." } };
        }
      }
      const updatePayload =
        op === "complete"
          ? { status: "completed", completed_at: nowIso, completed_by: userId, updated_at: nowIso }
          : { status: "cancelled", completed_at: null, completed_by: null, updated_at: nowIso };
      // Execute via userSupabase so private.normalize_patient_care_task() sees auth.uid() != NULL.
      const { data: updated, error } = await userSupabase
        .from("patient_care_tasks")
        .update(updatePayload)
        .eq("organization_id", organizationId)
        .eq("id", taskId)
        .select("id")
        .maybeSingle();
      if (error) {
        console.error("[CopilotCareTask] Update error:", error.message);
        return { status: 400, body: { error: "Could not update care task." } };
      }
      if (!updated) {
        return { status: 404, body: { error: "Care task not found in this clinic." } };
      }
    } else {
      return { status: 400, body: { error: "Invalid care task operation." } };
    }
    safeRevalidatePath("/app/action-centre");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Care task ${op === "create" ? "created" : `${op}d`} cleanly.`,
        },
      },
    };
  }

  if (actionType === "ops_recovery_action") {
    const op = String(payload.operation ?? "");
    const targetId = String(payload.targetId ?? "");
    const reason = String(payload.reason ?? "Resolved via Clinic Copilot");
    if (op === "retry_reminder") {
      const { data: updated, error } = await admin
        .from("reminder_events")
        .update({ status: "scheduled", attempts: 0, scheduled_for: nowIso, updated_at: nowIso })
        .eq("organization_id", organizationId)
        .eq("id", targetId)
        .eq("status", "failed")
        .select("id")
        .maybeSingle();
      if (error) {
        console.error("[CopilotOps] retry_reminder error:", error.message);
        return { status: 400, body: { error: "Could not re-queue reminder." } };
      }
      if (!updated) {
        return { status: 404, body: { error: "No failed reminder matched that ID in this clinic." } };
      }
    } else if (op === "resolve_event") {
      const { data: updated, error } = await admin
        .from("operational_events")
        .update({ resolved_at: nowIso })
        .eq("organization_id", organizationId)
        .eq("id", targetId)
        .is("resolved_at", null)
        .select("id")
        .maybeSingle();
      if (error) {
        console.error("[CopilotOps] resolve_event error:", error.message);
        return { status: 400, body: { error: "Could not resolve alert." } };
      }
      if (!updated) {
        return { status: 404, body: { error: "No open alert matched that ID in this clinic." } };
      }
    } else {
      return { status: 400, body: { error: "Invalid ops recovery operation." } };
    }
    await logAuditEvent(admin, organizationId, "copilot_ops_recovery", `${op} on ${targetId.slice(0, 8)}: ${reason.slice(0, 120)}`, { userId });
    safeRevalidatePath("/app/operations");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Operations recovery completed (${formatStatusLabel(op)}).`,
        },
      },
    };
  }

  if (actionType === "send_recall_or_review_campaign") {
    const ent = await checkFeatureEntitlement(organizationId, "campaigns_broadcast");
    if (!ent.allowed) {
      return { status: 402, body: { error: ent.reason || "Broadcast campaigns require Pro Growth Suite or higher." } };
    }
    const { data: tpl, error: tplErr } = await admin
      .from("channel_message_templates")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("status", "approved")
      .eq("event_type", String(payload.campaignType) === "marketing" ? "marketing_campaign" : "care_campaign")
      .limit(1)
      .maybeSingle();
    if (tplErr || !tpl) {
      return {
        status: 400,
        body: { error: "No approved Meta campaign template found. Approve templates under /app/integrations first." },
      };
    }
    const audienceFilter: Record<string, string> = {
      segment: String(payload.segment ?? "all"),
    };
    if (payload.keyword) audienceFilter.keyword = String(payload.keyword).slice(0, 80);
    const { error } = await admin.from("campaigns").insert({
      organization_id: organizationId,
      name: String(payload.name ?? "").slice(0, 120),
      campaign_type: String(payload.campaignType) === "marketing" ? "marketing" : "care",
      status: "draft",
      template_id: tpl.id,
      audience_filter: audienceFilter,
      message_note: String(payload.messageNote ?? "").slice(0, 1000),
      created_by: userId,
    });
    if (error) {
      console.error("[CopilotCampaign] Insert error:", error.message);
      return { status: 400, body: { error: "Could not create draft campaign." } };
    }
    safeRevalidatePath("/app/campaigns");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Created draft campaign "${String(payload.name)}" in /app/campaigns (no messages sent yet — review recipients before launching).`,
        },
      },
    };
  }

  if (actionType === "update_schedule_rule") {
    const mode = String(payload.mode ?? "");
    const startTime = String(payload.startTime ?? "09:00");
    const endTime = String(payload.endTime ?? "18:00");
    if (mode === "holiday_block") {
      const dateStr = String(payload.date ?? "");
      const resourceId = payload.resourceId ? String(payload.resourceId) : null;
      let locationId = payload.locationId ? String(payload.locationId) : null;
      if (resourceId && !(await verifyResourceInOrg(admin, organizationId, resourceId))) {
        return { status: 404, body: { error: "Doctor not found in this clinic." } };
      }
      if (!resourceId && !locationId) {
        const { data: loc } = await admin
          .from("business_locations")
          .select("id")
          .eq("organization_id", organizationId)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        locationId = loc?.id ? String(loc.id) : null;
      }
      if (!resourceId && !locationId) {
        return { status: 400, body: { error: "Select a doctor or clinic location to block." } };
      }
      // Call via userSupabase so private.is_organization_member(org, 'admin') sees auth.uid().
      const { error } = await userSupabase.rpc("create_schedule_exception", {
        p_organization_id: organizationId,
        p_resource_id: resourceId,
        p_location_id: locationId,
        p_starts_at: new Date(`${dateStr}T${startTime}:00+05:30`).toISOString(),
        p_ends_at: new Date(`${dateStr}T${endTime}:00+05:30`).toISOString(),
        p_exception_type: "holiday",
        p_reason: String(payload.reason ?? "Holiday").slice(0, 300),
      });
      if (error) {
        console.error("[CopilotSchedule] Holiday RPC error:", error.message);
        return { status: 400, body: { error: "Could not block holiday. Ensure the period is in the future." } };
      }
    } else if (mode === "weekly_hours") {
      const resourceId = String(payload.resourceId ?? "");
      const weekday = Number(payload.weekday);
      if (!(await verifyResourceInOrg(admin, organizationId, resourceId))) {
        return { status: 404, body: { error: "Doctor not found in this clinic." } };
      }
      const { data: existingRows, error: exErr } = await admin
        .from("availability_rules")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("resource_id", resourceId)
        .eq("weekday", weekday)
        .is("location_id", null)
        .limit(2);
      if (exErr) return { status: 500, body: { error: "Could not read existing schedule rules." } };
      if ((existingRows?.length ?? 0) > 1) {
        return { status: 409, body: { error: "Multiple shift rules exist for that day. Edit them directly in /app/appointments." } };
      }
      const row = {
        active: payload.active !== false,
        start_time: startTime,
        end_time: endTime,
        updated_at: nowIso,
      };
      const res = existingRows?.[0]
        ? await admin.from("availability_rules").update(row).eq("id", existingRows[0].id).eq("organization_id", organizationId).select("id").maybeSingle()
        : await admin
            .from("availability_rules")
            .insert({
              ...row,
              organization_id: organizationId,
              resource_id: resourceId,
              location_id: null,
              weekday,
              slot_interval_minutes: 15,
            })
            .select("id")
            .single();
      if (res.error || !res.data) {
        console.error("[CopilotSchedule] weekly_hours error:", res.error?.message);
        return { status: 400, body: { error: "Could not update weekly schedule hours." } };
      }
    } else {
      return { status: 400, body: { error: "Invalid schedule update mode." } };
    }
    safeRevalidatePath("/app/appointments");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: true,
          summaryText: mode === "holiday_block" ? `Blocked holiday on ${String(payload.date)}.` : "Updated doctor weekly hours.",
        },
      },
    };
  }

  // ---- WAVE 3 (TIER 3) ----
  if (actionType === "reply_gbp_review") {
    const replyText = String(payload.replyText ?? "").trim();
    const { data: orgPatients } = await admin
      .from("patient_profiles")
      .select("full_name")
      .eq("organization_id", organizationId)
      .limit(1000);
    const patientNames = (orgPatients ?? []).map((p) => String(p.full_name ?? "")).filter(Boolean);
    if (looksLikePhi(replyText, patientNames)) {
      return { status: 400, body: { error: "Blocked by Zero-PHI guard: remove phone numbers, emails, patient names, or clinical terms." } };
    }
    const { data: updated, error } = await admin
      .from("gbp_reviews")
      .update({
        ai_reply_draft: replyText,
        reply_state: "DRAFT",
        phi_guard_passed: true,
        updated_at: nowIso,
      })
      .eq("organization_id", organizationId)
      .eq("id", String(payload.reviewId ?? ""))
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("[CopilotGbpReply] Update error:", error.message);
      return { status: 400, body: { error: "Could not save review reply draft." } };
    }
    if (!updated) {
      return { status: 404, body: { error: "Google review not found in this clinic." } };
    }
    safeRevalidatePath("/app/reviews");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: "Zero-PHI reply draft saved on Google review (publish in /app/reviews).",
        },
      },
    };
  }

  if (actionType === "geo_or_report_action") {
    const mode = String(payload.mode ?? "report_summary");
    const granularity = String(payload.granularity ?? "monthly");
    await logAuditEvent(admin, organizationId, "copilot_geo_report_link", `Logged navigation request for ${mode} (${granularity})`, { userId });
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText:
            mode === "geo_audit"
              ? "No background audit started automatically. Open /app/reviews?tab=geo to run or review GEO/AEO checks."
              : `No file exported automatically. Open /app/reports (${granularity}) to generate and download CSV/PDF.`,
        },
      },
    };
  }

  if (actionType === "schedule_vaccine_followup") {
    const patientId = String(payload.patientId ?? "");
    const vaccineName = String(payload.vaccineName ?? "").slice(0, 120);
    const dueDate = String(payload.dueDate ?? "");
    const pat = await verifyPatientInOrg(admin, organizationId, patientId);
    if (!pat.ok) {
      return { status: 404, body: { error: "Patient not found in this clinic." } };
    }
    if (ctx.isVisitingDoctorOnly && !(await verifyVisitingDoctorPatientScope(admin, organizationId, ctx.doctorScopedId, patientId))) {
      return { status: 403, body: { error: "Visiting doctors can only schedule vaccine tasks for their own chamber patients." } };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return { status: 400, body: { error: "Invalid vaccine due date." } };
    }
    const { error } = await userSupabase.from("patient_care_tasks").insert({
      organization_id: organizationId,
      patient_id: patientId,
      task_type: "follow_up",
      title: `Vaccine due: ${vaccineName}`.slice(0, 160),
      details: `Administrative immunization reminder for ${vaccineName}`,
      due_at: new Date(`${dueDate}T09:00:00+05:30`).toISOString(),
      priority: "normal",
      status: "open",
      created_by: userId,
    });
    if (error) {
      console.error("[CopilotVaccine] Insert error:", error.message);
      return { status: 400, body: { error: "Could not schedule vaccine reminder task." } };
    }
    safeRevalidatePath("/app/vaccines");
    safeRevalidatePath("/app/action-centre");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: true,
          summaryText: `Scheduled ${vaccineName} follow-up task for ${dueDate}.`,
        },
      },
    };
  }

  if (actionType === "upsert_knowledge_or_fee") {
    if (String(payload.mode) === "service_fee") {
      const priceInr = Number(payload.priceInr);
      const serviceId = String(payload.serviceId ?? "");
      if (!serviceId || !Number.isFinite(priceInr) || priceInr < 0 || priceInr > 500000) {
        return { status: 400, body: { error: "Invalid service ID or fee amount." } };
      }
      const pricePaise = Math.round(priceInr * 100);
      const { data: updated, error } = await admin
        .from("organization_services")
        .update({ price_paise: pricePaise, updated_at: nowIso })
        .eq("organization_id", organizationId)
        .eq("id", serviceId)
        .select("id")
        .maybeSingle();
      if (error) {
        console.error("[CopilotFee] Update error:", error.message);
        return { status: 400, body: { error: "Could not update service fee." } };
      }
      if (!updated) {
        return { status: 404, body: { error: "Service not found in this clinic." } };
      }
      await logAuditEvent(admin, organizationId, "copilot_fee_update", `Updated service ${serviceId.slice(0, 8)} fee to ₹${Math.round(priceInr)}`, { userId });
      safeRevalidatePath("/app/settings");
      return {
        status: 200,
        body: {
          ok: true,
          result: {
            ok: true,
            waSent: 0,
            callbackNeededCount: 0,
            calendarUpdated: false,
            summaryText: `Updated consultation fee to ₹${Math.round(priceInr).toLocaleString("en-IN")}.`,
          },
        },
      };
    }

    const title = String(payload.title ?? "").trim();
    const content = String(payload.content ?? "").trim();
    const { data: kbPatients } = await admin
      .from("patient_profiles")
      .select("full_name")
      .eq("organization_id", organizationId)
      .limit(1000);
    const kbPatientNames = (kbPatients ?? []).map((p) => String(p.full_name ?? "")).filter(Boolean);
    if (looksLikePhi(title, kbPatientNames) || looksLikePhi(content, kbPatientNames)) {
      return { status: 400, body: { error: "Blocked by Zero-PHI guard: clinic Knowledge Base articles must not contain patient data." } };
    }
    const { error } = await admin.from("rag_knowledge_items").insert({
      organization_id: organizationId,
      created_by: userId,
      title: title.slice(0, 160),
      content: content.slice(0, 20000),
      source_type: String(payload.sourceType ?? "faq"),
      status: "approved",
      embedding_status: "pending",
      updated_at: nowIso,
    });
    if (error) {
      console.error("[CopilotKB] Insert error:", error.message);
      return { status: 400, body: { error: "Could not add Knowledge Base item." } };
    }
    safeRevalidatePath("/app/knowledge");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Added "${title.slice(0, 80)}" to approved clinic Knowledge Base (embedding queued).`,
        },
      },
    };
  }

  if (actionType === "payment_or_refund_action") {
    const apptId = String(payload.appointmentId ?? "");
    const mode = String(payload.mode ?? "");
    // Strictly verify tenant ownership before any payment/refund operation.
    const { data: appt, error: apptErr } = await admin
      .from("appointments")
      .select("id, status, payment_status, customer_name, customer_phone, customer_email, service:organization_services(price_paise)")
      .eq("organization_id", organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (apptErr) {
      return { status: 500, body: { error: "Could not verify appointment ownership." } };
    }
    if (!appt) {
      return { status: 404, body: { error: "Appointment not found in your clinic." } };
    }

    if (mode === "booking_refund") {
      const refundRes = await processBookingRefundForAppointment(admin, apptId, organizationId);
      await logAuditEvent(admin, organizationId, "copilot_refund", `Owner refund action for ${apptId.slice(0, 8)}: ${refundRes.status}`, {
        userId,
        status: refundRes.status,
        amountPaise: refundRes.amountPaise ?? null,
      });
      return {
        status: refundRes.status === "failed" ? 502 : 200,
        body: {
          ok: refundRes.status !== "failed",
          result: {
            ok: refundRes.status !== "failed",
            waSent: 0,
            callbackNeededCount: refundRes.status === "manual_desk_required" ? 1 : 0,
            calendarUpdated: false,
            summaryText: refundRes.message || `Refund status: ${formatStatusLabel(refundRes.status)}.`,
          },
        },
      };
    }

    if (["cancelled", "completed", "no_show"].includes(String(appt.status))) {
      return { status: 409, body: { error: `Cannot generate a payment link for a ${formatStatusLabel(appt.status)} appointment.` } };
    }
    if (["paid", "refunded"].includes(String(appt.payment_status ?? ""))) {
      return { status: 409, body: { error: `Appointment payment is already ${formatStatusLabel(String(appt.payment_status))}.` } };
    }
    if (!appt.customer_phone) {
      return { status: 400, body: { error: "Patient phone number missing for payment link." } };
    }
    const svcObj = Array.isArray(appt.service) ? appt.service[0] : (appt.service as { price_paise?: number } | null);
    const amountPaise = Number(svcObj?.price_paise ?? 0);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return { status: 400, body: { error: "Service fee is not configured on this appointment." } };
    }
    const { data: accessRow, error: accErr } = await admin
      .schema("private")
      .from("customer_booking_access")
      .select("booking_reference")
      .eq("appointment_id", apptId)
      .maybeSingle();
    if (accErr || !accessRow?.booking_reference) {
      return { status: 404, body: { error: "No online booking reference exists for this appointment. Open /app/appointments to collect payment." } };
    }
    const manageToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(manageToken, "utf8").digest();
    const { data: rotatedRow, error: tokErr } = await admin
      .schema("private")
      .from("customer_booking_access")
      .update({ token_hash: `\\x${tokenHash.toString("hex")}` })
      .eq("appointment_id", apptId)
      .select("appointment_id")
      .maybeSingle();
    if (tokErr || !rotatedRow) {
      console.error("[CopilotPayLink] Token rotation error:", tokErr?.message ?? "0 rows updated");
      return { status: 500, body: { error: "Could not issue secure checkout token." } };
    }

    const link = await createExpressBookingPaymentLink(admin, {
      organizationId,
      bookingReference: String(accessRow.booking_reference),
      manageToken,
      amountPaise,
      customerName: String(appt.customer_name),
      customerPhone: String(appt.customer_phone),
      customerEmail: appt.customer_email ? String(appt.customer_email) : null,
      paymentMode: "full_online",
    });
    await logAuditEvent(admin, organizationId, "copilot_payment_link", `Owner issued payment link for ${apptId.slice(0, 8)} (${Math.round(amountPaise / 100)} INR).`, { userId });
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `Payment link generated for ${appt.customer_name} (₹${Math.round(amountPaise / 100)}): ${link.paymentUrl}`,
        },
      },
    };
  }

  if (actionType === "toggle_service_control") {
    const key = String(payload.controlKey ?? "");
    if (!ALLOWED_VOICE_REMINDER_CONTROL_KEYS.includes(key as (typeof ALLOWED_VOICE_REMINDER_CONTROL_KEYS)[number])) {
      return { status: 400, body: { error: "Invalid controlKey. Allowed: outbound_voice_enabled, whatsapp_enabled." } };
    }
    const enabled = Boolean(payload.enabled);
    const { data: orgRow, error: readErr } = await admin
      .from("organizations")
      .select("extra")
      .eq("id", organizationId)
      .maybeSingle();
    if (readErr || !orgRow) {
      return { status: 500, body: { error: "Could not read current clinic controls." } };
    }
    const extra = ((orgRow.extra as Record<string, unknown> | null) ?? {});
    const controls = { ...((extra.service_controls as Record<string, unknown> | null) ?? {}), [key]: enabled };
    const { data: updated, error } = await admin
      .from("organizations")
      .update({ extra: { ...extra, service_controls: controls }, updated_at: nowIso })
      .eq("id", organizationId)
      .select("id")
      .maybeSingle();
    if (error || !updated) {
      console.error("[CopilotControl] Update error:", error?.message);
      return { status: 500, body: { error: "Could not update clinic service control." } };
    }
    await logAuditEvent(admin, organizationId, "copilot_service_control", `Owner set ${key}=${String(enabled)}: ${String(payload.reason ?? "").slice(0, 120)}`, { userId, controlKey: key, enabled });
    safeRevalidatePath("/app/settings");
    return {
      status: 200,
      body: {
        ok: true,
        result: {
          ok: true,
          waSent: 0,
          callbackNeededCount: 0,
          calendarUpdated: false,
          summaryText: `${formatStatusLabel(key)} is now ${enabled ? "enabled" : "paused"}.`,
        },
      },
    };
  }

  return { status: 400, body: { error: "Unsupported extended Copilot action." } };
}
