import crypto from "node:crypto";
import { formatDoctorName } from "@/lib/format-doctor-name";
import { normalizeCanonicalPhone } from "@/lib/patient/security";
import { signCopilotProposal, type CopilotExecutableAction } from "@/lib/copilot/proposal-token";
import { todayIstDateKey, type QuickActionPreviewResult } from "@/lib/quick-actions/engine";
import { formatStatusLabel } from "@/lib/ui/format";
import { looksLikePhi, resolveClinicOwnedVoiceReminder } from "@/lib/copilot/extended-executors";
import type { CopilotActorContext, CopilotPendingProposal } from "@/lib/copilot/clinic-tools";

export interface ScopedEntities {
  allDoctors: Array<{ id: string; name: string }>;
  doctors: Array<{ id: string; name: string }>;
  locations: Array<{ id: string; name: string }>;
  scopedResourceId: string | null;
  clinicMode: "single_owner" | "multi_specialty";
}

function isOwnerOrAdmin(ctx: CopilotActorContext): boolean {
  return !ctx.isVisitingDoctorOnly && ["owner", "admin"].includes(String(ctx.memberRole ?? "").toLowerCase());
}

function isOwner(ctx: CopilotActorContext): boolean {
  return !ctx.isVisitingDoctorOnly && String(ctx.memberRole ?? "").toLowerCase() === "owner";
}

function isValidDateKey(raw: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw);
}

function isValidTimeHHMM(raw: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(raw);
}

function matchDoctor(
  doctors: Array<{ id: string; name: string }>,
  rawQuery: unknown
): { matched?: { id: string; name: string }; ambiguous?: Array<{ id: string; name: string }> } {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q) return doctors.length === 1 ? { matched: doctors[0] } : { ambiguous: doctors };
  const exact = doctors.find((d) => d.id === q || d.name.toLowerCase() === q);
  if (exact) return { matched: exact };
  const partial = doctors.filter((d) => d.name.toLowerCase().includes(q));
  if (partial.length === 1) return { matched: partial[0] };
  if (partial.length > 1) return { ambiguous: partial };
  return {};
}

function makeProposal(
  ctx: CopilotActorContext,
  actionType: CopilotExecutableAction,
  title: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  preview: QuickActionPreviewResult
): CopilotPendingProposal {
  const proposalToken = signCopilotProposal({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    actionType,
    payload,
    idempotencyKey,
  });
  return {
    id: idempotencyKey,
    actionType,
    title,
    payload,
    idempotencyKey,
    proposalToken,
    preview,
  };
}

function buildPreview(
  actionType: CopilotExecutableAction,
  clinicMode: "single_owner" | "multi_specialty",
  scopeSummary: string,
  totalAffected: number,
  estimatedCostLabel: string,
  warnings: string[] = [],
  waReady = 0,
  callbacks: QuickActionPreviewResult["callbacks"] = []
): QuickActionPreviewResult {
  return {
    actionType: actionType as unknown as QuickActionPreviewResult["actionType"],
    clinicMode,
    scopeSummary,
    totalAffected,
    whatsappReady: waReady,
    sessionFreeCount: waReady,
    templateRequiredCount: 0,
    templateApproved: true,
    templateName: null,
    callbackNeededCount: callbacks.length,
    callbacks,
    warnings,
    estimatedCostLabel,
  };
}

/**
 * Gemini function declarations for Waves 1–3 (17 new executable actions).
 * Every declaration has >= 1 property (never empty OBJECT schemas — preserves f2acf96 fix).
 */
export const EXTENDED_COPILOT_TOOL_DECLARATIONS = [
  // ---- WAVE 1 (TIER 1) ----
  {
    name: "propose_bulk_reschedule_doctor_date",
    description:
      "Stage a signed PREVIEW card to shift active appointments for a doctor from sourceDate to targetDate (YYYY-MM-DD IST), keeping original time-of-day when free and flagging conflicts for manual callback.",
    parameters: {
      type: "OBJECT",
      properties: {
        doctorNameOrId: { type: "STRING", description: "Doctor name or ID." },
        sourceDate: { type: "STRING", description: "YYYY-MM-DD IST date to move visits from." },
        targetDate: { type: "STRING", description: "YYYY-MM-DD IST date to move visits to." },
        shift: { type: "STRING", description: "full_day, morning, or evening (default full_day)." },
        reason: { type: "STRING", description: "Patient-safe notice reason." },
      },
      required: ["sourceDate", "targetDate"],
    },
  },
  {
    name: "propose_create_appointment",
    description: "Stage a signed PREVIEW card to book a new clinic appointment for a patient.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientName: { type: "STRING", description: "Patient full name." },
        patientPhone: { type: "STRING", description: "Patient mobile number." },
        doctorNameOrId: { type: "STRING", description: "Doctor name or ID." },
        serviceNameOrId: { type: "STRING", description: "Optional service name or ID." },
        locationNameOrId: { type: "STRING", description: "Optional branch name or ID." },
        startsAtIso: { type: "STRING", description: "ISO start timestamp in IST (+05:30)." },
        notes: { type: "STRING", description: "Optional visit note." },
      },
      required: ["patientName", "startsAtIso"],
    },
  },
  {
    name: "propose_update_appointment_status",
    description: "Stage a signed PREVIEW card to mark an appointment confirmed, arrived, or no_show.",
    parameters: {
      type: "OBJECT",
      properties: {
        appointmentId: { type: "STRING", description: "UUID of the appointment." },
        newStatus: { type: "STRING", description: "confirmed, arrived, or no_show." },
      },
      required: ["appointmentId", "newStatus"],
    },
  },
  {
    name: "propose_manage_voice_reminder",
    description: "Stage a signed PREVIEW card to pause, resume, or skip Call 2 for a Care Pass AI voice reminder belonging to a verified clinic patient (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        reminderId: { type: "STRING", description: "UUID of the patient_ai_voice_reminders record." },
        operation: { type: "STRING", description: "pause, resume, or skip_call2." },
        reason: { type: "STRING", description: "Optional reason." },
      },
      required: ["reminderId", "operation"],
    },
  },
  {
    name: "propose_send_patient_message",
    description: "Log an explicit manual handoff note for a patient message or Health Vault magic link (does NOT send automatically).",
    parameters: {
      type: "OBJECT",
      properties: {
        appointmentId: { type: "STRING", description: "UUID of the patient's appointment." },
        mode: { type: "STRING", description: "message or vault_link." },
        text: { type: "STRING", description: "Patient-safe message draft when mode='message'." },
      },
      required: ["appointmentId", "mode"],
    },
  },
  {
    name: "propose_trigger_voice_call",
    description: "Stage a signed PREVIEW card to launch an outbound Maya AI call for a patient (OWNER/ADMIN ONLY, TRAI window + opt-out enforced).",
    parameters: {
      type: "OBJECT",
      properties: {
        appointmentId: { type: "STRING", description: "UUID of the appointment." },
        campaignType: { type: "STRING", description: "reminder or marketing (default reminder)." },
      },
      required: ["appointmentId"],
    },
  },
  // ---- WAVE 2 (TIER 2) ----
  {
    name: "propose_decide_booking_request",
    description: "Stage a signed PREVIEW card to approve, reject, or waitlist a pending WhatsApp booking request (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        requestId: { type: "STRING", description: "UUID of the booking request." },
        decision: { type: "STRING", description: "approve, reject, or waitlist." },
        note: { type: "STRING", description: "Optional staff note." },
      },
      required: ["requestId", "decision"],
    },
  },
  {
    name: "propose_manage_care_task",
    description: "Stage a signed PREVIEW card to create, complete, or cancel a staff Care Task.",
    parameters: {
      type: "OBJECT",
      properties: {
        operation: { type: "STRING", description: "create, complete, or cancel." },
        taskId: { type: "STRING", description: "Existing task UUID (for complete/cancel)." },
        patientId: { type: "STRING", description: "Patient profile UUID (for create)." },
        title: { type: "STRING", description: "Short task title (for create)." },
        priority: { type: "STRING", description: "low, normal, high, or urgent." },
        details: { type: "STRING", description: "Optional instructions." },
      },
      required: ["operation"],
    },
  },
  {
    name: "propose_ops_recovery_action",
    description: "Stage a signed PREVIEW card to retry a failed reminder or resolve an operational recovery alert (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        operation: { type: "STRING", description: "retry_reminder or resolve_event." },
        targetId: { type: "STRING", description: "UUID of the reminder_event or operational_event." },
        reason: { type: "STRING", description: "Audit reason." },
      },
      required: ["operation", "targetId"],
    },
  },
  {
    name: "propose_recall_or_review_campaign",
    description: "Stage a signed PREVIEW card to draft a template-gated WhatsApp recall or marketing campaign in /app/campaigns (OWNER/ADMIN ONLY, does not send immediately).",
    parameters: {
      type: "OBJECT",
      properties: {
        campaignType: { type: "STRING", description: "care or marketing." },
        name: { type: "STRING", description: "Campaign name." },
        segment: { type: "STRING", description: "all, dormant, or health." },
        keyword: { type: "STRING", description: "Optional health keyword filter." },
        messageNote: { type: "STRING", description: "Patient-safe body note." },
      },
      required: ["campaignType", "name", "messageNote"],
    },
  },
  {
    name: "propose_schedule_rule_update",
    description: "Stage a signed PREVIEW card to block a future holiday or update doctor weekly availability hours (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        mode: { type: "STRING", description: "holiday_block or weekly_hours." },
        doctorNameOrId: { type: "STRING", description: "Doctor name/ID (optional for clinic-wide holiday)." },
        locationNameOrId: { type: "STRING", description: "Optional branch name/ID for clinic-wide holiday." },
        date: { type: "STRING", description: "YYYY-MM-DD IST date (for holiday_block)." },
        weekday: { type: "INTEGER", description: "0=Sun..6=Sat (for weekly_hours)." },
        startTime: { type: "STRING", description: "HH:mm 24h IST start time." },
        endTime: { type: "STRING", description: "HH:mm 24h IST end time." },
        active: { type: "BOOLEAN", description: "Whether weekly rule is active." },
        reason: { type: "STRING", description: "Reason for holiday block." },
      },
      required: ["mode", "startTime", "endTime"],
    },
  },
  // ---- WAVE 3 (TIER 3) ----
  {
    name: "propose_gbp_review_reply",
    description: "Stage a signed PREVIEW card to save a Zero-PHI draft reply to a public Google Business review (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        reviewId: { type: "STRING", description: "UUID of the gbp_reviews row." },
        replyText: { type: "STRING", description: "Polite reply with ZERO patient PHI, phone numbers, emails, or clinical terms." },
      },
      required: ["reviewId", "replyText"],
    },
  },
  {
    name: "propose_geo_or_report_action",
    description: "Log a direct link request to /app/reviews?tab=geo or /app/reports (OWNER/ADMIN ONLY, does not start background jobs).",
    parameters: {
      type: "OBJECT",
      properties: {
        mode: { type: "STRING", description: "geo_audit or report_summary." },
        granularity: { type: "STRING", description: "weekly, monthly, or quarterly." },
      },
      required: ["mode"],
    },
  },
  {
    name: "propose_vaccine_followup",
    description: "Stage a signed PREVIEW card to schedule an immunization reminder follow-up task for a clinic patient.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientId: { type: "STRING", description: "Patient profile UUID." },
        vaccineName: { type: "STRING", description: "Vaccine label (e.g. Flu Shot, Tdap)." },
        dueDate: { type: "STRING", description: "YYYY-MM-DD IST due date." },
      },
      required: ["patientId", "vaccineName", "dueDate"],
    },
  },
  {
    name: "propose_knowledge_or_fee_update",
    description: "Stage a signed PREVIEW card to add an approved clinic Knowledge Base FAQ/policy (Zero-PHI) or update a consultation fee (OWNER/ADMIN ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        mode: { type: "STRING", description: "knowledge_item or service_fee." },
        title: { type: "STRING", description: "KB article title." },
        content: { type: "STRING", description: "KB article content (zero patient data)." },
        sourceType: { type: "STRING", description: "faq, policy, service, or business_info." },
        serviceId: { type: "STRING", description: "Service UUID for fee update." },
        priceInr: { type: "NUMBER", description: "New consultation fee in INR." },
      },
      required: ["mode"],
    },
  },
  {
    name: "propose_payment_or_refund",
    description: "Stage a signed PREVIEW card to generate a booking payment link or process an online booking refund (OWNER ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        mode: { type: "STRING", description: "payment_link or booking_refund." },
        appointmentId: { type: "STRING", description: "UUID of the appointment in this clinic." },
        reason: { type: "STRING", description: "Audit reason." },
      },
      required: ["mode", "appointmentId"],
    },
  },
  {
    name: "propose_toggle_service_control",
    description: "Stage a signed PREVIEW card to pause or resume clinic outbound Voice AI or WhatsApp automation (OWNER ONLY).",
    parameters: {
      type: "OBJECT",
      properties: {
        controlKey: { type: "STRING", description: "outbound_voice_enabled or whatsapp_enabled." },
        enabled: { type: "BOOLEAN", description: "True to enable, false to pause." },
        reason: { type: "STRING", description: "Audit reason." },
      },
      required: ["controlKey", "enabled"],
    },
  },
] as const;

export const EXTENDED_COPILOT_TOOL_NAMES = new Set<string>(
  EXTENDED_COPILOT_TOOL_DECLARATIONS.map((d) => d.name)
);

export async function executeExtendedCopilotProposalTool(
  ctx: CopilotActorContext,
  entities: ScopedEntities,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ output: unknown; pendingProposal?: CopilotPendingProposal }> {
  const uid = crypto.randomUUID().slice(0, 12);

  // =========================================================================
  // WAVE 1 (TIER 1)
  // =========================================================================
  if (toolName === "propose_bulk_reschedule_doctor_date") {
    if (!isOwnerOrAdmin(ctx) && !ctx.isVisitingDoctorOnly) {
      return { output: { denied: true, reason: "Owner, Admin, or Visiting Doctor role required for bulk rescheduling." } };
    }
    const sourceDate = String(args.sourceDate ?? todayIstDateKey()).trim();
    const targetDate = String(args.targetDate ?? "").trim();
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift)) ? String(args.shift) : "full_day";
    if (!isValidDateKey(sourceDate) || !isValidDateKey(targetDate) || sourceDate === targetDate) {
      return { output: { error: "Provide two distinct valid YYYY-MM-DD dates (sourceDate and targetDate)." } };
    }
    const docMatch = matchDoctor(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    if (!docMatch.matched) return { output: { error: "Doctor not found in allowed scope." } };
    const doc = docMatch.matched;
    const shiftStart = shift === "evening" ? "15:00:00" : "00:00:00";
    const shiftEnd = shift === "morning" ? "14:59:59" : "23:59:59";
    const { data: appts, error } = await ctx.admin
      .from("appointments")
      .select("id, customer_phone, starts_at, ends_at, status")
      .eq("organization_id", ctx.organizationId)
      .eq("resource_id", doc.id)
      .gte("starts_at", `${sourceDate}T${shiftStart}+05:30`)
      .lte("starts_at", `${sourceDate}T${shiftEnd}+05:30`)
      .in("status", ["pending", "payment_pending", "confirmed", "rescheduling_required"])
      .order("starts_at", { ascending: true });

    if (error) return { output: { error: "Could not query appointments." } };
    const list = appts ?? [];
    if (!list.length) {
      return { output: { error: `No eligible appointments found for ${formatDoctorName(doc.name)} on ${sourceDate}.` } };
    }

    const idempotencyKey = `copilot_bulk_resch_${uid}`;
    const preview = buildPreview(
      "bulk_reschedule_doctor_date",
      entities.clinicMode,
      `Bulk reschedule ${list.length} visit(s) for ${formatDoctorName(doc.name)} from ${sourceDate} (${shift}) to ${targetDate}`,
      list.length,
      "Slot-preserving date shift",
      [
        "Original time-of-day and status are preserved; overlapping slots remain unchanged for manual callback.",
        "Automatic WhatsApp notices are not sent by this action — notify moved patients after review.",
      ],
      0
    );

    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "bulk_reschedule_doctor_date",
        `Move ${list.length} Visits — ${formatDoctorName(doc.name)} (${sourceDate} → ${targetDate})`,
        {
          resourceId: doc.id,
          doctorName: doc.name,
          sourceDate,
          targetDate,
          shift,
          reason: String(args.reason ?? `Doctor schedule shifted to ${targetDate}`).trim().slice(0, 300),
          appointmentIds: list.map((a) => String(a.id)),
        },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_create_appointment") {
    const patientName = String(args.patientName ?? "").trim();
    const startsAtIso = String(args.startsAtIso ?? "").trim();
    const parsedStart = Date.parse(startsAtIso);
    if (patientName.length < 2 || Number.isNaN(parsedStart)) {
      return { output: { error: "Provide valid patientName and ISO startsAtIso timestamp." } };
    }
    if (parsedStart < Date.now() - 60_000) {
      return { output: { error: "Cannot book an appointment in the past." } };
    }
    const docMatch = matchDoctor(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    if (!docMatch.matched) return { output: { error: "Doctor not found in allowed scope." } };
    const doc = docMatch.matched;

    const rawPhone = args.patientPhone ? normalizeCanonicalPhone(String(args.patientPhone)) : null;
    const validPhone = rawPhone?.e164 ? rawPhone.e164 : null;
    const locId =
      entities.locations.find(
        (l) =>
          args.locationNameOrId &&
          (l.id === String(args.locationNameOrId) ||
            l.name.toLowerCase().includes(String(args.locationNameOrId).toLowerCase()))
      )?.id ?? entities.locations[0]?.id;
    if (!locId) return { output: { error: "No active clinic location found." } };

    // Preliminary overlap check so preview surfaces conflicts early
    const { data: overlap } = await ctx.admin
      .from("appointments")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("resource_id", doc.id)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived", "in_consultation"])
      .lt("starts_at", new Date(parsedStart + 20 * 60_000).toISOString())
      .gt("ends_at", new Date(parsedStart).toISOString())
      .limit(1);
    if (overlap && overlap.length > 0) {
      return { output: { error: "That time slot overlaps an existing booking for this doctor." } };
    }

    const idempotencyKey = `copilot_book_${uid}`;
    const warnings: string[] = [];
    if (!validPhone) warnings.push("No valid mobile number provided — saved without phone.");
    if (args.serviceNameOrId) warnings.push(`Service matched by "${String(args.serviceNameOrId).slice(0, 40)}" on execute.`);
    const preview = buildPreview(
      "create_appointment",
      entities.clinicMode,
      `Book ${patientName} with ${formatDoctorName(doc.name)} at ${startsAtIso}`,
      1,
      "New Clinic Booking",
      warnings,
      0
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "create_appointment",
        `Book Appointment — ${patientName}`,
        {
          patientName,
          patientPhone: validPhone,
          resourceId: doc.id,
          locationId: locId,
          serviceQuery: args.serviceNameOrId ? String(args.serviceNameOrId).slice(0, 80) : null,
          startsAtIso,
          notes: args.notes ? String(args.notes).slice(0, 400) : "Booked via Clinic Copilot",
        },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_update_appointment_status") {
    const apptId = String(args.appointmentId ?? "").trim();
    const newStatus = String(args.newStatus ?? "").trim();
    if (!apptId || !["confirmed", "arrived", "no_show"].includes(newStatus)) {
      return { output: { error: "Provide appointmentId and newStatus (confirmed, arrived, or no_show)." } };
    }
    const { data: appt } = await ctx.admin
      .from("appointments")
      .select("id, customer_name, status, resource_id")
      .eq("organization_id", ctx.organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (!appt) return { output: { error: "Appointment not found in your clinic." } };
    if (ctx.isVisitingDoctorOnly && (!entities.scopedResourceId || appt.resource_id !== entities.scopedResourceId)) {
      return { output: { denied: true, reason: "Visiting doctors can only update their own chamber visits." } };
    }
    const idempotencyKey = `copilot_status_${uid}`;
    const preview = buildPreview(
      "update_appointment_status",
      entities.clinicMode,
      `Update ${appt.customer_name}: ${formatStatusLabel(appt.status)} → ${formatStatusLabel(newStatus)}`,
      1,
      "Status Update"
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "update_appointment_status",
        `Mark ${formatStatusLabel(newStatus)} — ${appt.customer_name}`,
        { appointmentId: apptId, newStatus },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_manage_voice_reminder") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to modify voice reminders." } };
    }
    const ownership = await resolveClinicOwnedVoiceReminder(ctx.admin, ctx.organizationId, String(args.reminderId ?? ""));
    return { output: { denied: true, reason: ownership.error } };
  }

  if (toolName === "propose_send_patient_message") {
    const apptId = String(args.appointmentId ?? "").trim();
    const mode = String(args.mode ?? "") === "vault_link" ? "vault_link" : "message";
    const text = String(args.text ?? "").trim();
    if (!apptId) return { output: { error: "appointmentId is required." } };
    if (mode === "message" && text.length < 2) {
      return { output: { error: "Provide message text when mode='message'." } };
    }
    let apptQ = ctx.admin
      .from("appointments")
      .select("id, customer_name, customer_phone, resource_id")
      .eq("organization_id", ctx.organizationId)
      .eq("id", apptId);
    if (ctx.isVisitingDoctorOnly) {
      if (!entities.scopedResourceId) {
        return { output: { denied: true, reason: "Visiting doctor chamber link missing." } };
      }
      apptQ = apptQ.eq("resource_id", entities.scopedResourceId);
    }
    const { data: appt } = await apptQ.maybeSingle();
    if (!appt) return { output: { error: "Appointment not found in your clinic scope." } };
    if (!appt.customer_phone) return { output: { error: "Patient has no phone number on file." } };
    const idempotencyKey = `copilot_msg_${uid}`;
    const fullText = text.slice(0, 1000);
    const preview = buildPreview(
      "send_patient_message",
      entities.clinicMode,
      mode === "vault_link"
        ? `Log manual handoff to send Health Vault magic link for ${appt.customer_name}`
        : `Log manual message handoff for ${appt.customer_name}: "${fullText}"`,
      1,
      "Manual Handoff Note (No Auto-Send)",
      ["Does not dispatch WhatsApp automatically — send manually inside /app/appointments."],
      0
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "send_patient_message",
        mode === "vault_link" ? `Log Vault Link Handoff — ${appt.customer_name}` : `Log Message Handoff — ${appt.customer_name}`,
        { appointmentId: apptId, mode, text: fullText },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_trigger_voice_call") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to launch outbound AI calls." } };
    }
    const apptId = String(args.appointmentId ?? "").trim();
    const campaignType = String(args.campaignType ?? "") === "marketing" ? "marketing" : "reminder";
    const { data: appt } = await ctx.admin
      .from("appointments")
      .select("id, customer_name, customer_phone, status")
      .eq("organization_id", ctx.organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (!appt || !appt.customer_phone) {
      return { output: { error: "Appointment or patient phone not found in your clinic." } };
    }
    if (["cancelled", "completed", "no_show"].includes(String(appt.status))) {
      return { output: { error: `Cannot dial a ${formatStatusLabel(appt.status)} appointment.` } };
    }
    const idempotencyKey = `copilot_dial_${uid}`;
    const windowHint = campaignType === "marketing" ? "10:00–21:00 IST + explicit marketing consent" : "08:00–20:30 IST + opt-out check";
    const preview = buildPreview(
      "trigger_voice_call",
      entities.clinicMode,
      `Dial ${appt.customer_name} via Maya AI (${formatStatusLabel(campaignType)})`,
      1,
      "1 Voice AI Call",
      [`Enforces TRAI window (${windowHint}), clinic kill-switch, and voice quota on execute.`]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "trigger_voice_call",
        `AI Voice Call — ${appt.customer_name}`,
        { appointmentId: apptId, campaignType },
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // WAVE 2 (TIER 2)
  // =========================================================================
  if (toolName === "propose_decide_booking_request") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to decide booking requests." } };
    }
    const requestId = String(args.requestId ?? "").trim();
    const decision = String(args.decision ?? "").trim();
    if (!requestId || !["approve", "reject", "waitlist"].includes(decision)) {
      return { output: { error: "Provide requestId and decision (approve, reject, or waitlist)." } };
    }
    const { data: reqRow } = await ctx.admin
      .from("whatsapp_booking_requests")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("id", requestId)
      .maybeSingle();
    if (!reqRow) {
      return { output: { error: "Booking request not found in your clinic." } };
    }
    const idempotencyKey = `copilot_req_${uid}`;
    const preview = buildPreview(
      "decide_booking_request",
      entities.clinicMode,
      `${formatStatusLabel(decision)} WhatsApp booking request (${requestId.slice(0, 8)})`,
      1,
      "Booking Queue Decision"
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "decide_booking_request",
        `${formatStatusLabel(decision)} Booking Request`,
        { requestId, decision, note: String(args.note ?? "").slice(0, 300) },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_manage_care_task") {
    const operation = String(args.operation ?? "").trim();
    if (!["create", "complete", "cancel"].includes(operation)) {
      return { output: { error: "operation must be create, complete, or cancel." } };
    }
    if (operation === "create") {
      if (!args.patientId || !args.title) {
        return { output: { error: "patientId and title are required to create a Care Task." } };
      }
      const { data: pat } = await ctx.admin
        .from("patient_profiles")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("id", String(args.patientId))
        .maybeSingle();
      if (!pat) return { output: { error: "Patient not found in your clinic." } };
    } else {
      if (!args.taskId) {
        return { output: { error: "taskId is required to complete or cancel a Care Task." } };
      }
      const { data: task } = await ctx.admin
        .from("patient_care_tasks")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("id", String(args.taskId))
        .maybeSingle();
      if (!task) return { output: { error: "Care task not found in your clinic." } };
    }
    const idempotencyKey = `copilot_task_${uid}`;
    const preview = buildPreview(
      "manage_care_task",
      entities.clinicMode,
      operation === "create"
        ? `Create Care Task: "${String(args.title).slice(0, 120)}"`
        : `${formatStatusLabel(operation)} Care Task (${String(args.taskId).slice(0, 8)})`,
      1,
      "Staff Care Task"
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "manage_care_task",
        `${formatStatusLabel(operation)} Care Task`,
        {
          operation,
          taskId: args.taskId ? String(args.taskId) : undefined,
          patientId: args.patientId ? String(args.patientId) : undefined,
          title: args.title ? String(args.title).slice(0, 160) : undefined,
          priority: ["low", "normal", "high", "urgent"].includes(String(args.priority)) ? String(args.priority) : "normal",
          details: args.details ? String(args.details).slice(0, 500) : undefined,
        },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_ops_recovery_action") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required for operations recovery." } };
    }
    const operation = String(args.operation ?? "").trim();
    const targetId = String(args.targetId ?? "").trim();
    if (!targetId || !["retry_reminder", "resolve_event"].includes(operation)) {
      return { output: { error: "Provide operation (retry_reminder or resolve_event) and targetId." } };
    }
    const idempotencyKey = `copilot_ops_${uid}`;
    const preview = buildPreview(
      "ops_recovery_action",
      entities.clinicMode,
      operation === "retry_reminder"
        ? `Re-queue failed reminder (${targetId.slice(0, 8)})`
        : `Resolve operational recovery alert (${targetId.slice(0, 8)})`,
      1,
      "Ops Recovery (Audited)"
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "ops_recovery_action",
        formatStatusLabel(operation),
        { operation, targetId, reason: String(args.reason ?? "Resolved via Clinic Copilot").slice(0, 300) },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_recall_or_review_campaign") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required for broadcast campaigns." } };
    }
    const campaignType = String(args.campaignType ?? "") === "marketing" ? "marketing" : "care";
    const name = String(args.name ?? "").trim();
    const messageNote = String(args.messageNote ?? "").trim();
    if (name.length < 2 || messageNote.length < 3) {
      return { output: { error: "Provide campaign name and patient-safe messageNote." } };
    }
    const idempotencyKey = `copilot_camp_${uid}`;
    const preview = buildPreview(
      "send_recall_or_review_campaign",
      entities.clinicMode,
      `Save draft ${formatStatusLabel(campaignType)} campaign "${name}" (${String(args.segment ?? "all")})`,
      1,
      "Draft Campaign (No Auto-Send)",
      ["Creates a draft only in /app/campaigns — requires an approved Meta template and final review before sending."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "send_recall_or_review_campaign",
        `Draft Campaign — ${name}`,
        {
          campaignType,
          name: name.slice(0, 120),
          segment: ["all", "dormant", "health"].includes(String(args.segment)) ? String(args.segment) : "all",
          keyword: args.keyword ? String(args.keyword).slice(0, 80) : undefined,
          messageNote: messageNote.slice(0, 1000),
        },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_schedule_rule_update") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to modify schedule rules." } };
    }
    const mode = String(args.mode ?? "") === "weekly_hours" ? "weekly_hours" : "holiday_block";
    const startTime = String(args.startTime ?? "").trim();
    const endTime = String(args.endTime ?? "").trim();
    if (!isValidTimeHHMM(startTime) || !isValidTimeHHMM(endTime) || endTime <= startTime) {
      return { output: { error: "Provide valid HH:mm startTime and endTime (endTime after startTime)." } };
    }
    const docMatch = args.doctorNameOrId ? matchDoctor(entities.doctors, args.doctorNameOrId) : {};
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    const locId =
      entities.locations.find(
        (l) =>
          args.locationNameOrId &&
          (l.id === String(args.locationNameOrId) ||
            l.name.toLowerCase().includes(String(args.locationNameOrId).toLowerCase()))
      )?.id ?? entities.locations[0]?.id ?? null;

    if (mode === "holiday_block") {
      if (!isValidDateKey(String(args.date ?? ""))) {
        return { output: { error: "Provide valid YYYY-MM-DD date for holiday_block." } };
      }
      if (!docMatch.matched && !locId) {
        return { output: { error: "Provide a doctor or clinic location for holiday_block." } };
      }
    }
    if (mode === "weekly_hours" && (!docMatch.matched || args.weekday === undefined)) {
      return { output: { error: "doctorNameOrId and weekday (0–6) are required for weekly_hours." } };
    }
    const idempotencyKey = `copilot_sched_${uid}`;
    const preview = buildPreview(
      "update_schedule_rule",
      entities.clinicMode,
      mode === "holiday_block"
        ? `Block ${String(args.date)} (${startTime}–${endTime})${docMatch.matched ? ` for ${formatDoctorName(docMatch.matched.name)}` : " (primary clinic location)"}`
        : `Set ${formatDoctorName(docMatch.matched!.name)} weekday ${String(args.weekday)} hours to ${startTime}–${endTime}`,
      1,
      "Schedule Update"
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "update_schedule_rule",
        mode === "holiday_block" ? `Block Holiday (${String(args.date)})` : "Update Weekly Hours",
        {
          mode,
          resourceId: docMatch.matched?.id ?? null,
          locationId: docMatch.matched ? null : locId,
          date: args.date ? String(args.date) : null,
          weekday: args.weekday !== undefined ? Number(args.weekday) : null,
          startTime,
          endTime,
          active: args.active !== false,
          reason: String(args.reason ?? "Clinic holiday / schedule update").slice(0, 300),
        },
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // WAVE 3 (TIER 3 — STRICT RBAC + ZERO-PHI + FAIL-CLOSED REPLAY)
  // =========================================================================
  if (toolName === "propose_gbp_review_reply") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to reply to public Google reviews." } };
    }
    const reviewId = String(args.reviewId ?? "").trim();
    const replyText = String(args.replyText ?? "").trim().slice(0, 1000);
    if (!reviewId || replyText.length < 5) {
      return { output: { error: "Provide reviewId and a polite replyText (at least 5 characters)." } };
    }
    const { data: orgPatients } = await ctx.admin
      .from("patient_profiles")
      .select("full_name")
      .eq("organization_id", ctx.organizationId)
      .limit(1000);
    const patientNames = (orgPatients ?? []).map((p) => String(p.full_name ?? "")).filter(Boolean);
    if (looksLikePhi(replyText, patientNames)) {
      return {
        output: {
          error: "Blocked for patient privacy (Zero-PHI): remove phone numbers, emails, patient names, or clinical terms.",
        },
      };
    }
    const idempotencyKey = `copilot_gbp_${uid}`;
    const preview = buildPreview(
      "reply_gbp_review",
      entities.clinicMode,
      `Save Zero-PHI draft reply for Google review (${reviewId.slice(0, 8)}): "${replyText}"`,
      1,
      "Public Review Reply Draft",
      ["Passed Zero-PHI screening. Saved as draft only until published in /app/reviews."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "reply_gbp_review",
        "Save Google Review Reply Draft",
        { reviewId, replyText },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_geo_or_report_action") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required for GEO audits and report exports." } };
    }
    const mode = String(args.mode ?? "") === "geo_audit" ? "geo_audit" : "report_summary";
    const granularity = ["weekly", "monthly", "quarterly"].includes(String(args.granularity))
      ? String(args.granularity)
      : "monthly";
    const idempotencyKey = `copilot_geo_${uid}`;
    const preview = buildPreview(
      "geo_or_report_action",
      entities.clinicMode,
      mode === "geo_audit"
        ? "Log navigation to GEO/AEO AI visibility checks (/app/reviews?tab=geo)"
        : `Log navigation to ${granularity} performance reports (/app/reports)`,
      1,
      "Direct Link (No Background Job)",
      ["Does not trigger background audits or file downloads automatically."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "geo_or_report_action",
        mode === "geo_audit" ? "Open GEO/AEO Checks" : `Open ${formatStatusLabel(granularity)} Reports`,
        { mode, granularity },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_vaccine_followup") {
    const patientId = String(args.patientId ?? "").trim();
    const vaccineName = String(args.vaccineName ?? "").trim();
    const dueDate = String(args.dueDate ?? "").trim();
    if (!patientId || vaccineName.length < 2 || !isValidDateKey(dueDate)) {
      return { output: { error: "Provide patientId, vaccineName, and valid YYYY-MM-DD dueDate." } };
    }
    const { data: pat } = await ctx.admin
      .from("patient_profiles")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("id", patientId)
      .maybeSingle();
    if (!pat) return { output: { error: "Patient not found in your clinic." } };
    const idempotencyKey = `copilot_vax_${uid}`;
    const preview = buildPreview(
      "schedule_vaccine_followup",
      entities.clinicMode,
      `Schedule ${vaccineName} follow-up reminder task on ${dueDate}`,
      1,
      "Immunization Reminder",
      ["Administrative date reminder only; never alters clinical dosage schedules."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "schedule_vaccine_followup",
        `Vaccine Reminder — ${vaccineName}`,
        { patientId, vaccineName: vaccineName.slice(0, 120), dueDate },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_knowledge_or_fee_update") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Owner or Admin access required to edit Knowledge Base or service fees." } };
    }
    const mode = String(args.mode ?? "") === "service_fee" ? "service_fee" : "knowledge_item";
    if (mode === "service_fee") {
      const priceInr = Number(args.priceInr);
      if (!args.serviceId || !Number.isFinite(priceInr) || priceInr < 0 || priceInr > 500000) {
        return { output: { error: "Provide valid serviceId and priceInr (0–500000)." } };
      }
      const idempotencyKey = `copilot_fee_${uid}`;
      const preview = buildPreview(
        "upsert_knowledge_or_fee",
        entities.clinicMode,
        `Update service fee to ₹${Math.round(priceInr).toLocaleString("en-IN")}`,
        1,
        "Fee Update (Audited)"
      );
      return {
        output: { previewReady: true, preview },
        pendingProposal: makeProposal(
          ctx,
          "upsert_knowledge_or_fee",
          `Update Fee — ₹${Math.round(priceInr).toLocaleString("en-IN")}`,
          { mode, serviceId: String(args.serviceId), priceInr: Math.round(priceInr) },
          idempotencyKey,
          preview
        ),
      };
    }

    const title = String(args.title ?? "").trim().slice(0, 160);
    const content = String(args.content ?? "").trim().slice(0, 20000);
    const sourceType = ["faq", "policy", "service", "business_info"].includes(String(args.sourceType))
      ? String(args.sourceType)
      : "faq";
    if (title.length < 2 || content.length < 10) {
      return { output: { error: "Provide title (>=2 chars) and content (>=10 chars) for knowledge_item." } };
    }
    const { data: orgPatients } = await ctx.admin
      .from("patient_profiles")
      .select("full_name")
      .eq("organization_id", ctx.organizationId)
      .limit(1000);
    const patientNames = (orgPatients ?? []).map((p) => String(p.full_name ?? "")).filter(Boolean);
    if (looksLikePhi(title, patientNames) || looksLikePhi(content, patientNames)) {
      return {
        output: { error: "Blocked by Zero-PHI guard: Knowledge Base articles cannot contain patient names, phone numbers, emails, or clinical data." },
      };
    }
    const idempotencyKey = `copilot_kb_${uid}`;
    const excerpt = content.length > 2000 ? `${content.slice(0, 2000)}… (${content.length} chars total)` : content;
    const preview = buildPreview(
      "upsert_knowledge_or_fee",
      entities.clinicMode,
      `Add ${formatStatusLabel(sourceType)} "${title}": ${excerpt}`,
      1,
      "Knowledge Base Update",
      ["Verify full text before approving. Passed Zero-PHI screening; embedded on next index run."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "upsert_knowledge_or_fee",
        `Add Knowledge — ${title.slice(0, 40)}`,
        { mode, title, content, sourceType },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_payment_or_refund") {
    if (!isOwner(ctx)) {
      return { output: { denied: true, reason: "Strictly Clinic Owner role required for payment links and refunds." } };
    }
    const mode = String(args.mode ?? "") === "booking_refund" ? "booking_refund" : "payment_link";
    const apptId = String(args.appointmentId ?? "").trim();
    if (!apptId) return { output: { error: "appointmentId is required." } };
    const { data: appt } = await ctx.admin
      .from("appointments")
      .select("id, customer_name")
      .eq("organization_id", ctx.organizationId)
      .eq("id", apptId)
      .maybeSingle();
    if (!appt) {
      return { output: { error: "Appointment not found in your clinic." } };
    }
    const idempotencyKey = `copilot_pay_${uid}`;
    const preview = buildPreview(
      "payment_or_refund_action",
      entities.clinicMode,
      mode === "booking_refund"
        ? `Process online booking refund for ${appt.customer_name} (${apptId.slice(0, 8)})`
        : `Issue fresh booking payment link for ${appt.customer_name} (${apptId.slice(0, 8)})`,
      1,
      mode === "booking_refund" ? "Financial Refund (Owner Only)" : "Payment Link (Owner Only)",
      mode === "booking_refund"
        ? [
            "Direct BYO clinics use their own Cashfree keys only (no platform fallback); platform split bookings use the configured split gateway.",
            "Protected by durable fail-closed replay guard.",
          ]
        : [
            "Rotates the booking management access token and generates a fresh checkout URL.",
            "Protected by durable fail-closed replay guard.",
          ]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "payment_or_refund_action",
        mode === "booking_refund" ? "Initiate Booking Refund" : "Generate Payment Link",
        { mode, appointmentId: apptId, reason: String(args.reason ?? "Owner-approved via Copilot").slice(0, 300) },
        idempotencyKey,
        preview
      ),
    };
  }

  if (toolName === "propose_toggle_service_control") {
    if (!isOwner(ctx)) {
      return { output: { denied: true, reason: "Strictly Clinic Owner role required to toggle automation switches." } };
    }
    const controlKey = String(args.controlKey ?? "").trim();
    if (!["outbound_voice_enabled", "whatsapp_enabled"].includes(controlKey)) {
      return { output: { error: "controlKey must be outbound_voice_enabled or whatsapp_enabled." } };
    }
    const enabled = Boolean(args.enabled);
    const idempotencyKey = `copilot_ctrl_${uid}`;
    const preview = buildPreview(
      "toggle_service_control",
      entities.clinicMode,
      `${enabled ? "Resume" : "Pause"} ${formatStatusLabel(controlKey)} for ${ctx.organizationName}`,
      1,
      "Clinic Kill-Switch (Owner Only)",
      ["Logged to operational_events. Protected by durable fail-closed replay guard."]
    );
    return {
      output: { previewReady: true, preview },
      pendingProposal: makeProposal(
        ctx,
        "toggle_service_control",
        `${enabled ? "Enable" : "Pause"} ${formatStatusLabel(controlKey)}`,
        { controlKey, enabled, reason: String(args.reason ?? "Toggled by Owner via Copilot").slice(0, 300) },
        idempotencyKey,
        preview
      ),
    };
  }

  return { output: { error: `Unknown extended Copilot tool: ${toolName}` } };
}
