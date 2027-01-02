export type ActionCatalogRole = "member" | "admin" | "owner";

export type ActionExecutionBehavior =
  | "confirm_execute"
  | "draft_only"
  | "handoff_only"
  | "link_only"
  | "unavailable";

export interface CopilotCatalogAction {
  toolName: string;
  label: string;
  group: string;
  minRole: ActionCatalogRole;
  doctorAllowed?: boolean;
  behavior: ActionExecutionBehavior;
  summary: string;
  promptTemplate: string;
  inlineGoalTab?: "leave" | "broadcast";
}

const ROLE_ORDER: Record<ActionCatalogRole, number> = {
  member: 1,
  admin: 2,
  owner: 3,
};

/**
 * Single typed catalog of all 28 live preview-first Copilot proposal tools
 * (11 in lib/copilot/clinic-tools.ts + 17 in lib/copilot/extended-tools.ts).
 * Every item strictly previews before executing; draft/handoff/link items never auto-send.
 */
export const COPILOT_ACTIONS_CATALOG: readonly CopilotCatalogAction[] = Object.freeze([
  // Doctor Chamber & Queue (6)
  {
    toolName: "propose_opd_delay",
    label: "Running Late",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview an OPD delay notice for active queued patients.",
    promptTemplate: "Preview running 30 minutes late for today's active OPD queue.",
  },
  {
    toolName: "propose_open_extra_slots",
    label: "Extra Slots",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview opening extra slots and checking the waitlist.",
    promptTemplate: "Preview opening extra consultation slots today.",
  },
  {
    toolName: "propose_walk_in_token",
    label: "Walk-In Token",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview issuing a walk-in token for today's queue.",
    promptTemplate: "Preview adding a walk-in patient token to today's queue.",
  },
  {
    toolName: "propose_queue_nudge",
    label: "Queue Nudge",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview a gentle next-turn nudge to the waiting patient.",
    promptTemplate: "Preview nudging the next waiting patient in today's queue.",
  },
  {
    toolName: "propose_single_appointment_action",
    label: "Single Booking",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview cancelling or rescheduling one appointment.",
    promptTemplate: "Help me preview cancelling or rescheduling a single appointment.",
  },
  {
    toolName: "propose_update_appointment_status",
    label: "Visit Status",
    group: "Doctor Chamber & Queue",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview updating an appointment status.",
    promptTemplate: "Help me preview updating an appointment's status.",
  },

  // Appointments & Leave (4)
  {
    toolName: "propose_create_appointment",
    label: "New Booking",
    group: "Appointments & Leave",
    minRole: "member",
    behavior: "confirm_execute",
    summary: "Preview creating a new patient appointment.",
    promptTemplate: "Help me preview booking a new appointment.",
  },
  {
    toolName: "propose_cancel_all_appointments",
    label: "Doctor Leave",
    group: "Appointments & Leave",
    minRole: "admin",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview affected visits and outreach before blocking leave slots.",
    promptTemplate: "Preview doctor leave for tomorrow and show affected bookings.",
    inlineGoalTab: "leave",
  },
  {
    toolName: "propose_bulk_reschedule_doctor_date",
    label: "Bulk Reschedule",
    group: "Appointments & Leave",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview moving a doctor's day schedule to another date.",
    promptTemplate: "Help me preview bulk rescheduling a doctor's appointments to a new date.",
  },
  {
    toolName: "propose_substitute_handover",
    label: "Doctor Handover",
    group: "Appointments & Leave",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview reassigning visits to an eligible substitute doctor.",
    promptTemplate: "Help me preview handing over appointments to a substitute doctor.",
  },

  // Patient Care & Outreach (7)
  {
    toolName: "propose_schedule_followup_from_mom",
    label: "MoM Follow-Up",
    group: "Patient Care & Outreach",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview scheduling a follow-up task from a reviewed MoM.",
    promptTemplate: "Help me preview scheduling a follow-up from a completed visit MoM.",
  },
  {
    toolName: "propose_vaccine_followup",
    label: "Vaccine Follow-Up",
    group: "Patient Care & Outreach",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview a vaccination follow-up reminder for due patients.",
    promptTemplate: "Help me preview a vaccination follow-up reminder.",
  },
  {
    toolName: "propose_manage_care_task",
    label: "Care Task",
    group: "Patient Care & Outreach",
    minRole: "member",
    doctorAllowed: true,
    behavior: "confirm_execute",
    summary: "Preview creating or completing a clinic care task.",
    promptTemplate: "Help me preview creating or updating a patient care task.",
  },
  {
    toolName: "propose_trigger_voice_call",
    label: "Voice Call",
    group: "Patient Care & Outreach",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview an outbound consented patient voice call.",
    promptTemplate: "Help me preview placing a consented outbound reminder voice call.",
  },
  {
    toolName: "propose_manage_voice_reminder",
    label: "Voice Reminder",
    group: "Patient Care & Outreach",
    minRole: "admin",
    behavior: "unavailable",
    summary: "Unavailable for clinic staff. Personal Care Pass reminders are patient-owned; use Operations Recovery.",
    promptTemplate: "",
  },
  {
    toolName: "propose_health_camp_or_care_pass",
    label: "Camp / Care Pass",
    group: "Patient Care & Outreach",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview a health camp notice or Care Pass invite batch.",
    promptTemplate: "Help me preview a health camp notice or Care Pass invite.",
  },
  {
    toolName: "propose_roster_dispatch",
    label: "Roster Dispatch",
    group: "Patient Care & Outreach",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview sending today's doctor roster to the team.",
    promptTemplate: "Help me preview dispatching today's clinic roster.",
  },

  // Approvals & Ops Recovery (3)
  {
    toolName: "propose_approve_or_reject_draft",
    label: "Review Draft",
    group: "Approvals & Ops Recovery",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview approving or rejecting an Action Centre draft.",
    promptTemplate: "Show pending Action Centre drafts so I can review before approving.",
  },
  {
    toolName: "propose_decide_booking_request",
    label: "Booking Request",
    group: "Approvals & Ops Recovery",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview accepting or declining a pending booking request.",
    promptTemplate: "Help me preview deciding a pending booking request.",
  },
  {
    toolName: "propose_ops_recovery_action",
    label: "Ops Recovery",
    group: "Approvals & Ops Recovery",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview retrying or resolving a stuck operational item.",
    promptTemplate: "Show operational errors needing recovery so I can preview next steps.",
  },

  // Rules, Reviews & KB (3)
  {
    toolName: "propose_schedule_rule_update",
    label: "Schedule Rule",
    group: "Rules, Reviews & KB",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview updating doctor hours or clinic slot rules.",
    promptTemplate: "Help me preview updating a doctor schedule rule.",
  },
  {
    toolName: "propose_gbp_review_reply",
    label: "Review Reply",
    group: "Draft & Manual Handoff Only",
    minRole: "admin",
    behavior: "draft_only",
    summary: "Saves a zero-PHI Google review reply draft only. Publish manually in /app/reviews.",
    promptTemplate: "Show recent Google reviews so I can draft a zero-PHI reply.",
  },
  {
    toolName: "propose_knowledge_or_fee_update",
    label: "KB / Fee Update",
    group: "Rules, Reviews & KB",
    minRole: "admin",
    behavior: "confirm_execute",
    summary: "Preview a clinic knowledge or fee update (Owner or Admin required).",
    promptTemplate: "Help me preview a clinic knowledge base or fee update.",
  },

  // Money & Kill-Switches (Owner Only) (2)
  {
    toolName: "propose_payment_or_refund",
    label: "Payment / Refund",
    group: "Money & Controls (Owner)",
    minRole: "owner",
    behavior: "confirm_execute",
    summary: "Preview a payment link or refund (separate Owner confirmation).",
    promptTemplate: "Help me preview a payment link or refund request.",
  },
  {
    toolName: "propose_toggle_service_control",
    label: "Service Kill-Switch",
    group: "Money & Controls (Owner)",
    minRole: "owner",
    behavior: "confirm_execute",
    summary: "Preview pausing or resuming automated channels (Owner only).",
    promptTemplate: "Show current channel controls so I can preview pausing or resuming a service.",
  },

  // Draft / Manual-Handoff Only (3)
  {
    toolName: "propose_recall_or_review_campaign",
    label: "Recall Broadcast",
    group: "Draft & Manual Handoff Only",
    minRole: "admin",
    behavior: "draft_only",
    summary: "Creates a campaign draft only. Never sends automatically.",
    promptTemplate: "Preview a recall broadcast draft for eligible consented patients.",
    inlineGoalTab: "broadcast",
  },
  {
    toolName: "propose_send_patient_message",
    label: "Patient Message",
    group: "Draft & Manual Handoff Only",
    minRole: "member",
    doctorAllowed: true,
    behavior: "handoff_only",
    summary: "Prepares a handoff note only. Staff sends from Conversations or Appointments.",
    promptTemplate: "Help me draft a patient follow-up message handoff note.",
  },
  {
    toolName: "propose_geo_or_report_action",
    label: "GEO / Report Link",
    group: "Draft & Manual Handoff Only",
    minRole: "admin",
    behavior: "link_only",
    summary: "Returns the matching report or GEO page link only.",
    promptTemplate: "Show the best report or GEO page link to review today.",
  },
]);

export function filterCatalogActionsForRole(params: {
  role: string;
  isVisitingDoctorOnly?: boolean;
}): CopilotCatalogAction[] {
  if (params.isVisitingDoctorOnly) {
    return COPILOT_ACTIONS_CATALOG.filter((a) => Boolean(a.doctorAllowed));
  }
  const normalized = String(params.role || "member").trim().toLowerCase();
  const effective: ActionCatalogRole =
    normalized === "owner" || normalized === "admin" ? normalized : "member";
  const rank = ROLE_ORDER[effective];
  return COPILOT_ACTIONS_CATALOG.filter((a) => ROLE_ORDER[a.minRole] <= rank);
}

export function behaviorBadgeLabel(behavior: ActionExecutionBehavior): string {
  switch (behavior) {
    case "draft_only":
      return "Draft only";
    case "handoff_only":
      return "Handoff note";
    case "link_only":
      return "Link only";
    case "unavailable":
      return "Unavailable";
    default:
      return "Preview first";
  }
}
