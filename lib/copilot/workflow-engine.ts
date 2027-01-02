import { getIstDateKey } from "@/lib/copilot/morning-snapshot";
import { getIstHourMinute, isWithinCallingWindowIst, type LeaveChannelChoice } from "@/lib/copilot/goal-card-previews";

export type WorkflowStepStatus =
  | "pending"
  | "claimed"
  | "queued"
  | "submitted"
  | "accepted"
  | "delivered"
  | "read"
  | "completed"
  | "skipped"
  | "held_low_balance"
  | "held_quiet_hours"
  | "held_budget_cap"
  | "paused_by_kill_switch"
  | "unknown_pending_reconcile"
  | "failed"
  | "cancelled";

export type CopilotIntentPack =
  | "front_desk"
  | "outreach_broadcast"
  | "care_clinical_ops"
  | "analytics_billing"
  | "admin_governance";

export interface PlannedWorkflowStep {
  idempotencyKey: string;
  stepType: "whatsapp_notice" | "voice_call" | "desk_task";
  channel: "whatsapp" | "voice" | "desk";
  appointmentId: string;
  patientId: string | null;
  scheduledForIso: string;
  deferredForQuietHours: boolean;
  isPrepaid: boolean;
  policyNote: string;
}

export interface LeaveWorkflowPlanInput {
  runId: string;
  now?: Date;
  channelChoice: LeaveChannelChoice;
  refundsAllowed?: boolean; // Policy D6: strictly false unless separate Owner Tier-2 action
  visits: Array<{
    appointmentId: string;
    patientId: string | null;
    isPrepaid: boolean;
    waEligible: boolean;
    voiceEligible: boolean;
  }>;
}

export interface LeaveWorkflowPlanOutput {
  refundsAllowedInLeaveFlow: false;
  policyVersion: "slice3_v1";
  callingWindowOpenNow: boolean;
  nextCareVoiceWindowIso: string;
  steps: PlannedWorkflowStep[];
  counts: {
    totalVisits: number;
    waNow: number;
    voiceNow: number;
    voiceDeferred0800Ist: number;
    deskTasks: number;
    prepaidRescheduleFirst: number;
  };
}

const DELIVERY_RANK: Record<string, number> = {
  pending: 0,
  claimed: 1,
  queued: 2,
  submitted: 3,
  accepted: 4,
  delivered: 5,
  read: 6,
  completed: 7,
};

/**
 * Recognizes pre-migration missing table/function errors across Postgres & PostgREST v12+.
 */
export function isMissingRelationOrRpcError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: unknown }).code ?? "");
  if (code === "42P01" || code === "PGRST205" || code === "PGRST202") return true;
  const msg = String((err as { message?: unknown }).message ?? "");
  return /does not exist|could not find the (?:table|function)|schema cache/i.test(msg);
}

/**
 * Policy D5: Computes the next open care calling window timestamp (08:00 IST / 02:30 UTC).
 */
export function computeNextCareWindowOpenIso(now: Date = new Date()): string {
  if (isWithinCallingWindowIst(now, "care").allowed) {
    return now.toISOString();
  }
  const dateKey = getIstDateKey(now);
  const { hour, minute } = getIstHourMinute(now);
  const mins = hour * 60 + minute;

  if (mins < 8 * 60) {
    return new Date(`${dateKey}T08:00:00+05:30`).toISOString();
  }
  const tomorrowMid = new Date(`${dateKey}T12:00:00+05:30`);
  tomorrowMid.setUTCDate(tomorrowMid.getUTCDate() + 1);
  const tomorrowKey = getIstDateKey(tomorrowMid);
  return new Date(`${tomorrowKey}T08:00:00+05:30`).toISOString();
}

/**
 * Pure deterministic planner for P1 Doctor Leave durable workflow steps.
 * Policy D5: Eligible WA now; Voice deferred to 08:00 IST if outside 08:00-20:30 IST.
 * Policy D6: Prepaid visits offer free reschedule first; zero auto-refunds.
 */
export function computeLeaveWorkflowStepPlan(input: LeaveWorkflowPlanInput): LeaveWorkflowPlanOutput {
  const now = input.now ?? new Date();
  const callingWindow = isWithinCallingWindowIst(now, "care");
  const nextCareVoiceWindowIso = computeNextCareWindowOpenIso(now);
  const wantsVoice = input.channelChoice === "whatsapp_voice";
  const steps: PlannedWorkflowStep[] = [];

  let waNow = 0;
  let voiceNow = 0;
  let voiceDeferred0800Ist = 0;
  let deskTasks = 0;
  let prepaidRescheduleFirst = 0;

  for (const visit of input.visits) {
    const prepaidNote = visit.isPrepaid
      ? "Prepaid visit: offer free reschedule first. Refund requires separate Owner Tier-2 approval."
      : "Pay-at-clinic visit: offer free reschedule.";
    if (visit.isPrepaid) prepaidRescheduleFirst += 1;

    let scheduledAnyChannel = false;

    if (visit.waEligible) {
      waNow += 1;
      scheduledAnyChannel = true;
      steps.push({
        idempotencyKey: `wf:${input.runId}:wa:${visit.appointmentId}`,
        stepType: "whatsapp_notice",
        channel: "whatsapp",
        appointmentId: visit.appointmentId,
        patientId: visit.patientId,
        scheduledForIso: now.toISOString(),
        deferredForQuietHours: false,
        isPrepaid: visit.isPrepaid,
        policyNote: prepaidNote,
      });
    }

    if (wantsVoice && visit.voiceEligible) {
      scheduledAnyChannel = true;
      const deferred = !callingWindow.allowed;
      if (deferred) {
        voiceDeferred0800Ist += 1;
      } else {
        voiceNow += 1;
      }
      steps.push({
        idempotencyKey: `wf:${input.runId}:voice:${visit.appointmentId}`,
        stepType: "voice_call",
        channel: "voice",
        appointmentId: visit.appointmentId,
        patientId: visit.patientId,
        scheduledForIso: deferred ? nextCareVoiceWindowIso : now.toISOString(),
        deferredForQuietHours: deferred,
        isPrepaid: visit.isPrepaid,
        policyNote: prepaidNote,
      });
    }

    if (!scheduledAnyChannel) {
      deskTasks += 1;
      steps.push({
        idempotencyKey: `wf:${input.runId}:desk:${visit.appointmentId}`,
        stepType: "desk_task",
        channel: "desk",
        appointmentId: visit.appointmentId,
        patientId: visit.patientId,
        scheduledForIso: now.toISOString(),
        deferredForQuietHours: false,
        isPrepaid: visit.isPrepaid,
        policyNote: `Manual desk outreach required (opt-out never bypassed). ${prepaidNote}`,
      });
    }
  }

  return {
    refundsAllowedInLeaveFlow: false,
    policyVersion: "slice3_v1",
    callingWindowOpenNow: callingWindow.allowed,
    nextCareVoiceWindowIso,
    steps,
    counts: {
      totalVisits: input.visits.length,
      waNow,
      voiceNow,
      voiceDeferred0800Ist,
      deskTasks,
      prepaidRescheduleFirst,
    },
  };
}

/**
 * Monotonic status progression guard (prevents late `delivered` webhook overwriting `read`).
 */
export function shouldAdvanceStepStatus(current: string, incoming: string): boolean {
  const curRank = DELIVERY_RANK[current];
  const nextRank = DELIVERY_RANK[incoming];
  if (curRank === undefined || nextRank === undefined) {
    return current !== incoming;
  }
  return nextRank > curRank;
}

export interface VoiceDispatchRecheckInput {
  now?: Date;
  appointmentStatus: string | null;
  careConsent: boolean;
  voiceOptedOut: boolean;
  outboundVoiceEnabled: boolean;
  walletBalanceInr: number | null;
  minRequiredBalanceInr?: number;
  budgetAvailable: boolean;
}

export type VoiceDispatchRecheckDecision =
  | { action: "proceed" }
  | {
      action: "skip";
      status: "skipped";
      reason:
        | "appointment_not_found"
        | "already_rebooked"
        | "appointment_cancelled"
        | "appointment_completed"
        | "consent_withdrawn"
        | "opted_out";
    }
  | {
      action: "hold";
      status: "held_quiet_hours" | "paused_by_kill_switch" | "held_low_balance" | "held_budget_cap";
      reason: string;
      retryAtIso?: string;
    };

/**
 * Fail-closed pre-dispatch safety recheck run immediately before dialing a Voice step.
 */
export function evaluateVoiceStepEligibility(input: VoiceDispatchRecheckInput): VoiceDispatchRecheckDecision {
  const now = input.now ?? new Date();
  if (!input.appointmentStatus || !input.appointmentStatus.trim()) {
    return { action: "skip", status: "skipped", reason: "appointment_not_found" };
  }
  const apptStatus = input.appointmentStatus.trim().toLowerCase();

  if (apptStatus === "confirmed" || apptStatus === "arrived" || apptStatus === "in_consultation") {
    return { action: "skip", status: "skipped", reason: "already_rebooked" };
  }
  if (apptStatus === "completed") {
    return { action: "skip", status: "skipped", reason: "appointment_completed" };
  }
  if (apptStatus === "cancelled" || apptStatus === "no_show") {
    return { action: "skip", status: "skipped", reason: "appointment_cancelled" };
  }
  if (!input.careConsent) {
    return { action: "skip", status: "skipped", reason: "consent_withdrawn" };
  }
  if (input.voiceOptedOut) {
    return { action: "skip", status: "skipped", reason: "opted_out" };
  }
  if (!input.outboundVoiceEnabled) {
    return { action: "hold", status: "paused_by_kill_switch", reason: "Outbound voice kill-switch is paused." };
  }
  if (!isWithinCallingWindowIst(now, "care").allowed) {
    return {
      action: "hold",
      status: "held_quiet_hours",
      reason: "Outside 08:00-20:30 IST care calling window.",
      retryAtIso: computeNextCareWindowOpenIso(now),
    };
  }
  const minBal = input.minRequiredBalanceInr ?? 10;
  if (input.walletBalanceInr === null || !Number.isFinite(input.walletBalanceInr) || input.walletBalanceInr < minBal) {
    return {
      action: "hold",
      status: "held_low_balance",
      reason: "Wallet balance is missing or below minimum required for voice outreach.",
    };
  }
  if (!input.budgetAvailable) {
    return {
      action: "hold",
      status: "held_budget_cap",
      reason: "Daily clinic AI/voice budget limit reached.",
    };
  }
  return { action: "proceed" };
}

export interface MissionStepSummary {
  totalSteps: number;
  distinctAppointments: number;
  waQueuedOrSent: number;
  waDeliveredOrRead: number;
  waFailed: number;
  voiceQueued: number;
  voiceCompleted: number;
  skipped: number;
  heldLowBalance: number;
  heldQuietHours: number;
  deskTasks: number;
  coveragePct: number | null;
}

/**
 * Pure Mission Card summary keeping every workflow status strictly distinct.
 * Computes `coveragePct` against an explicit baseline (`expectedAppointmentCount`),
 * returning `null` when unknown instead of a tautological `100%`.
 */
export function summarizeWorkflowRun(
  expectedAppointmentCount: number | null,
  steps: Array<{ step_type: string; appointment_id: string | null; status: string }>
): MissionStepSummary {
  const coveredAppts = new Set<string>();
  let waQueuedOrSent = 0;
  let waDeliveredOrRead = 0;
  let waFailed = 0;
  let voiceQueued = 0;
  let voiceCompleted = 0;
  let skipped = 0;
  let heldLowBalance = 0;
  let heldQuietHours = 0;
  let deskTasks = 0;

  for (const s of steps) {
    if (s.appointment_id) coveredAppts.add(s.appointment_id);
    if (s.status === "skipped") {
      skipped += 1;
      continue;
    }
    if (s.status === "held_low_balance") {
      heldLowBalance += 1;
      continue;
    }
    if (s.status === "held_quiet_hours") {
      heldQuietHours += 1;
      continue;
    }
    if (s.step_type === "desk_task") {
      deskTasks += 1;
      continue;
    }
    if (s.step_type === "whatsapp_notice") {
      if (s.status === "delivered" || s.status === "read" || s.status === "completed") waDeliveredOrRead += 1;
      else if (s.status === "failed") waFailed += 1;
      else waQueuedOrSent += 1;
      continue;
    }
    if (s.step_type === "voice_call") {
      if (s.status === "completed") voiceCompleted += 1;
      else if (s.status !== "failed" && s.status !== "cancelled") voiceQueued += 1;
    }
  }

  const coveragePct =
    typeof expectedAppointmentCount === "number" && expectedAppointmentCount > 0
      ? Math.min(100, Math.round((coveredAppts.size / expectedAppointmentCount) * 100))
      : expectedAppointmentCount === 0
        ? 100
        : null;

  return {
    totalSteps: steps.length,
    distinctAppointments: coveredAppts.size,
    waQueuedOrSent,
    waDeliveredOrRead,
    waFailed,
    voiceQueued,
    voiceCompleted,
    skipped,
    heldLowBalance,
    heldQuietHours,
    deskTasks,
    coveragePct,
  };
}

/**
 * Decision D10: Standardized Lean Intent Router mapping prompts to 1 focused tool pack.
 */
export function classifyCopilotIntentPack(prompt: string): CopilotIntentPack {
  const q = String(prompt ?? "").toLowerCase();
  if (/(broadcast|campaign|recall|brochure|announcement|voice call|maya call|whatsapp blast|outreach)/.test(q)) {
    return "outreach_broadcast";
  }
  if (/(wallet|recharge|top ?up|billing|invoice|refund|payment link|revenue|analytics|report|monthly pdf|weekly)/.test(q)) {
    return "analytics_billing";
  }
  if (/(kill[- ]?switch|pause voice|pause whatsapp|role|permission|template|knowledge|fee|audit|131026|190|alert)/.test(q)) {
    return "admin_governance";
  }
  if (/(vaccine|immuniz|care task|care plan|mom|follow[- ]?up|review|gbp|google review|geo)/.test(q)) {
    return "care_clinical_ops";
  }
  return "front_desk";
}
