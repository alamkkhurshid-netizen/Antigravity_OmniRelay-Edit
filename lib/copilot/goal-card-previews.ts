import crypto from "node:crypto";
import { normalizeLast10 } from "@/lib/agents/contact-guard";
import { getIstDateKey } from "@/lib/copilot/morning-snapshot";
import { screenBroadcastNoteForPhi } from "@/lib/copilot/phi-screen";

export { screenBroadcastNoteForPhi };

export type LeaveShift = "full_day" | "morning" | "evening";
export type LeaveChannelChoice = "whatsapp" | "whatsapp_voice" | "substitute";
export type BroadcastCampaignType = "care" | "marketing";
export type BroadcastSegment = "all" | "dormant" | "health";
export type BroadcastChannelChoice = "whatsapp" | "voice" | "whatsapp_voice";

export interface DoctorLite {
  id: string;
  name: string;
}

export interface LocationLite {
  id: string;
  name: string;
}

export interface RawLeaveAppointment {
  id: string;
  patient_id?: string | null;
  resource_id: string | null;
  location_id: string | null;
  customer_phone: string | null;
  starts_at: string | null;
  status: string | null;
  payment_status: string | null;
  care_communications_consent?: boolean | null;
  payment?: { payment_mode?: string | null; status?: string | null } | Array<{ payment_mode?: string | null; status?: string | null }> | null;
}

export interface RawOptOutRow {
  address: string | null;
  channel: string | null;
  scope: string | null;
}

export interface RawBroadcastPatient {
  id: string;
  phone: string | null;
  health_concern: string | null;
  care_communications_consent: boolean | null;
  marketing_consent: boolean | null;
  last_seen_at: string | null;
}

export interface CallingWindowStatus {
  allowed: boolean;
  mode: "care" | "promotional";
  currentIstTime: string;
  windowLabel: string;
  nextOpenLabel: string;
}

export interface DoctorLeavePreviewResult {
  mode: "read_only_preview";
  status: "ready" | "needs_date" | "ambiguous_doctor" | "not_found" | "error";
  message?: string;
  dateIst: string | null;
  dateDisplay: string | null;
  shift: LeaveShift;
  selectedDoctor: DoctorLite | null;
  candidates?: DoctorLite[];
  availableDoctors: DoctorLite[];
  availableLocations: LocationLite[];
  selectedLocationId: string | null;
  selectedLocationLabel: string;
  channelChoice: LeaveChannelChoice;
  counts: {
    affectedAppointments: number;
    distinctPatientsCount: number;
    uniquePhonesCount: number;
    sharedPhoneVisitsCount: number;
    prepaidCount: number;
    payAtClinicCount: number;
    waEligible: number;
    voiceEligible: number;
    bothEligible: number;
    unionReachable: number;
    selectedChannelReachable: number;
    needsStaffReview: number;
    untouchedSameDayCount: number;
  };
  voiceMinutesEstimate: number;
  callingWindow: CallingWindowStatus;
  voiceDispatchNote: string;
  refundPolicyNote: string;
  walletBalanceInr: number | null;
  walletLowWarning: boolean;
  hasEmergencyTemplate: boolean | null;
  snapshotHash: string | null;
  partialErrors: string[];
  generatedAtIso: string;
}

export interface BroadcastPreviewResult {
  mode: "read_only_preview";
  status: "ready" | "error";
  message?: string;
  campaignType: BroadcastCampaignType;
  segment: BroadcastSegment;
  keyword: string;
  channelChoice: BroadcastChannelChoice;
  counts: {
    totalPatientsInClinic: number;
    matchedSegment: number;
    waEligible: number;
    voiceEligible: number;
    bothEligible: number;
    unionReachable: number;
    optedOutExcluded: number;
    missingContactOrConsent: number;
  };
  mediaPolicy: {
    maxUploadMb: 10;
    allowedTypes: string[];
    publicBucketWarning: string;
  };
  emailNote: string;
  estimatedCostNote: {
    whatsappIllustrativeInr: number;
    whatsappRatePerMsgInr: number;
    voiceMinutesEstimate: number;
    disclaimer: string;
  };
  hasApprovedTemplate: boolean | null;
  callingWindow: CallingWindowStatus;
  messageNoteHasPhiWarning: boolean;
  phiFindings: string[];
  draftHref: string;
  snapshotHash: string | null;
  partialErrors: string[];
  generatedAtIso: string;
}

export const ACTIVE_LEAVE_STATUSES = new Set([
  "pending",
  "payment_pending",
  "confirmed",
  "arrived",
  "rescheduling_required",
]);

const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIstDateKey(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const s = raw.trim();
  if (!VALID_DATE_RE.test(s)) return false;
  const parsed = new Date(`${s}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return getIstDateKey(parsed) === s;
}

export function formatIstDisplayDate(dateKey: string): string {
  if (!isValidIstDateKey(dateKey)) return dateKey;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${dateKey}T09:00:00+05:30`));
}

export function getIstHourMinute(now: Date = new Date()): { hour: number; minute: number; label: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return { hour, minute, label: `${hh}:${mm} IST` };
}

export function isWithinCallingWindowIst(
  now: Date = new Date(),
  mode: "care" | "promotional" = "care"
): CallingWindowStatus {
  const { hour, minute, label } = getIstHourMinute(now);
  const mins = hour * 60 + minute;
  const startMins = mode === "care" ? 8 * 60 : 10 * 60;
  const endMins = mode === "care" ? 20 * 60 + 30 : 21 * 60;
  const allowed = mins >= startMins && mins <= endMins;
  const windowLabel = mode === "care" ? "08:00 to 20:30 IST" : "10:00 to 21:00 IST";
  const nextOpenLabel = mode === "care" ? "08:00 IST" : "10:00 IST";
  return { allowed, mode, currentIstTime: label, windowLabel, nextOpenLabel };
}

function getIstMinutesOfDay(iso: string): number {
  const { hour, minute } = getIstHourMinute(new Date(iso));
  return hour * 60 + minute;
}

function isInShift(iso: string, shift: LeaveShift): boolean {
  if (shift === "full_day") return true;
  const mins = getIstMinutesOfDay(iso);
  if (shift === "morning") return mins < 13 * 60;
  return mins >= 13 * 60;
}

export function computeSnapshotHash(payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

export function matchDoctorForPreview(
  doctors: DoctorLite[],
  doctorQuery?: string | null
): {
  matched: DoctorLite | null;
  ambiguous?: DoctorLite[];
  notFound?: boolean;
} {
  const raw = String(doctorQuery ?? "").trim();
  if (!raw) {
    if (doctors.length === 1) return { matched: doctors[0] };
    return { matched: null, ambiguous: doctors.length > 1 ? doctors : undefined };
  }
  const exactId = doctors.find((d) => d.id === raw);
  if (exactId) return { matched: exactId };

  const cleanQ = raw.toLowerCase().replace(/^dr\.?\s*/i, "").trim();
  if (!cleanQ) {
    return { matched: null, ambiguous: doctors };
  }

  const exactName = doctors.find((d) => d.name.replace(/^dr\.?\s*/i, "").trim().toLowerCase() === cleanQ);
  if (exactName) return { matched: exactName };

  const partial = doctors.filter((d) => d.name.toLowerCase().includes(cleanQ));
  if (partial.length === 1) return { matched: partial[0] };
  if (partial.length > 1) return { matched: null, ambiguous: partial };
  return { matched: null, notFound: true };
}

function buildOptOutSets(optOuts: RawOptOutRow[], targetScope: "care" | "marketing"): { waOptOut: Set<string>; voiceOptOut: Set<string> } {
  const waOptOut = new Set<string>();
  const voiceOptOut = new Set<string>();
  for (const row of optOuts) {
    const scope = String(row.scope ?? "").toLowerCase();
    if (scope !== "all" && scope !== targetScope) continue;
    const channel = String(row.channel ?? "").toLowerCase();
    const last10 = normalizeLast10(row.address);
    if (!last10) continue;
    if (channel === "whatsapp" || channel === "all") waOptOut.add(last10);
    if (channel === "voice" || channel === "all") voiceOptOut.add(last10);
  }
  return { waOptOut, voiceOptOut };
}

const ZERO_LEAVE_COUNTS = {
  affectedAppointments: 0,
  distinctPatientsCount: 0,
  uniquePhonesCount: 0,
  sharedPhoneVisitsCount: 0,
  prepaidCount: 0,
  payAtClinicCount: 0,
  waEligible: 0,
  voiceEligible: 0,
  bothEligible: 0,
  unionReachable: 0,
  selectedChannelReachable: 0,
  needsStaffReview: 0,
  untouchedSameDayCount: 0,
};

const REFUND_POLICY_NOTE =
  "Offer free reschedule first. Refunds require a separate Owner Tier-2 confirmation.";

/**
 * Pure deterministic calculator for P1 Doctor Leave Goal Card preview.
 * Fails closed on appointments or opt-out read failures. Never defaults omitted date to today.
 */
export function computeDoctorLeavePreview(params: {
  now?: Date;
  dateIst?: string | null;
  shift?: LeaveShift;
  channelChoice?: LeaveChannelChoice;
  doctorQuery?: string | null;
  locationId?: string | null;
  doctors: DoctorLite[];
  locations: LocationLite[];
  appointments: RawLeaveAppointment[];
  optOuts: RawOptOutRow[];
  walletBalancePaise: number | null;
  walletThresholdPaise: number;
  hasEmergencyTemplate: boolean | null;
  partialErrors?: string[];
  appointmentsReadFailed?: boolean;
  optOutsReadFailed?: boolean;
  doctorsReadFailed?: boolean;
  locationsReadFailed?: boolean;
  errorOverrideMessage?: string;
}): DoctorLeavePreviewResult {
  const now = params.now ?? new Date();
  const shift: LeaveShift = params.shift === "morning" || params.shift === "evening" ? params.shift : "full_day";
  const channelChoice: LeaveChannelChoice =
    params.channelChoice === "whatsapp_voice" || params.channelChoice === "substitute"
      ? params.channelChoice
      : "whatsapp";
  const callingWindow = isWithinCallingWindowIst(now, "care");
  const partialErrors = [...(params.partialErrors ?? [])];
  const walletBalanceInr =
    params.walletBalancePaise !== null ? Math.round((params.walletBalancePaise / 100) * 100) / 100 : null;
  const walletThresholdInr = Math.max(0, Math.round(params.walletThresholdPaise / 100));
  const walletLowWarning = walletBalanceInr !== null && walletBalanceInr < walletThresholdInr;

  const base: DoctorLeavePreviewResult = {
    mode: "read_only_preview",
    status: "ready",
    dateIst: null,
    dateDisplay: null,
    shift,
    selectedDoctor: null,
    availableDoctors: params.doctors,
    availableLocations: params.locations,
    selectedLocationId: null,
    selectedLocationLabel: "All branches",
    channelChoice,
    counts: { ...ZERO_LEAVE_COUNTS },
    voiceMinutesEstimate: 0,
    callingWindow,
    voiceDispatchNote:
      channelChoice !== "whatsapp_voice"
        ? "No outbound Maya Voice calls selected for this preview."
        : callingWindow.allowed
          ? `Inside ${callingWindow.windowLabel} calling window.`
          : `Outside calling window (${callingWindow.currentIstTime}). Voice calls would hold for ${callingWindow.nextOpenLabel} once durable execution ships.`,
    refundPolicyNote: REFUND_POLICY_NOTE,
    walletBalanceInr,
    walletLowWarning,
    hasEmergencyTemplate: params.hasEmergencyTemplate,
    snapshotHash: null,
    partialErrors,
    generatedAtIso: now.toISOString(),
  };

  if (params.errorOverrideMessage) {
    return {
      ...base,
      status: "error",
      message: params.errorOverrideMessage,
    };
  }
  if (params.doctorsReadFailed) {
    return {
      ...base,
      status: "error",
      message: "Doctors list could not be loaded right now. Retry before previewing leave.",
    };
  }
  if (params.locationsReadFailed) {
    return {
      ...base,
      status: "error",
      message: "Clinic branches could not be loaded right now. Retry before previewing leave.",
    };
  }
  if (params.appointmentsReadFailed) {
    return {
      ...base,
      status: "error",
      message: "Appointments could not be loaded right now. Retry before confirming any leave plan.",
    };
  }
  if (params.optOutsReadFailed) {
    return {
      ...base,
      status: "error",
      message: "Opt-out suppression list could not be verified. Preview blocked to protect patient consent.",
    };
  }

  // Reject invalid or foreign locationId instead of silently widening to "All branches"
  let selectedLocationId: string | null = null;
  let selectedLocationLabel = "All branches";
  if (params.locationId) {
    const foundLoc = params.locations.find((l) => l.id === params.locationId);
    if (!foundLoc) {
      return {
        ...base,
        status: "not_found",
        message: "Selected branch was not found in this workspace.",
      };
    }
    selectedLocationId = foundLoc.id;
    selectedLocationLabel = foundLoc.name;
  }
  base.selectedLocationId = selectedLocationId;
  base.selectedLocationLabel = selectedLocationLabel;

  // Explicit date confirmation required (never defaults silently to today)
  if (!isValidIstDateKey(params.dateIst)) {
    return {
      ...base,
      status: "needs_date",
      message: "Choose an explicit IST date to preview affected appointments.",
    };
  }

  const dateIst = params.dateIst.trim();
  const dateDisplay = formatIstDisplayDate(dateIst);
  base.dateIst = dateIst;
  base.dateDisplay = dateDisplay;

  const docMatch = matchDoctorForPreview(params.doctors, params.doctorQuery);
  if (docMatch.ambiguous && docMatch.ambiguous.length > 0) {
    return {
      ...base,
      status: "ambiguous_doctor",
      candidates: docMatch.ambiguous,
      message: "Multiple doctors match. Pick the exact doctor to preview.",
    };
  }
  if (!docMatch.matched) {
    return {
      ...base,
      status: "not_found",
      message: "No matching active doctor was found in this workspace.",
    };
  }

  const selectedDoctor = docMatch.matched;
  const { waOptOut, voiceOptOut } = buildOptOutSets(params.optOuts, "care");

  let affectedAppointments = 0;
  let prepaidCount = 0;
  let payAtClinicCount = 0;
  let waEligible = 0;
  let voiceEligible = 0;
  let bothEligible = 0;
  let unionReachable = 0;
  let selectedChannelReachable = 0;
  let needsStaffReview = 0;
  let untouchedSameDayCount = 0;

  const eligibilityVectors: string[] = [];
  const distinctPatients = new Set<string>();
  const phoneVisitCounts = new Map<string, number>();

  for (const appt of params.appointments) {
    if (!appt.starts_at) continue;
    if (getIstDateKey(new Date(appt.starts_at)) !== dateIst) continue;
    if (String(appt.resource_id ?? "") !== selectedDoctor.id) continue;

    const status = String(appt.status ?? "").toLowerCase();
    if (!ACTIVE_LEAVE_STATUSES.has(status)) continue;

    const matchesBranch = !selectedLocationId || String(appt.location_id ?? "") === selectedLocationId;
    const matchesShift = isInShift(appt.starts_at, shift);

    if (!matchesBranch || !matchesShift) {
      untouchedSameDayCount += 1;
      continue;
    }

    affectedAppointments += 1;
    distinctPatients.add(appt.patient_id ? String(appt.patient_id) : `appt:${appt.id}`);

    const payObj = Array.isArray(appt.payment) ? appt.payment[0] : appt.payment;
    const payStatus = String(payObj?.status ?? appt.payment_status ?? "").toLowerCase();
    const payMode = String(payObj?.payment_mode ?? "").toLowerCase();
    const isPrepaid = payStatus === "paid" && payMode !== "pay_at_clinic" && payMode !== "cash";
    if (isPrepaid) {
      prepaidCount += 1;
    } else {
      payAtClinicCount += 1;
    }

    const last10 = normalizeLast10(appt.customer_phone);
    if (last10) {
      phoneVisitCounts.set(last10, (phoneVisitCounts.get(last10) ?? 0) + 1);
    }

    const hasCareConsent = appt.care_communications_consent !== false;
    const isWaOk = Boolean(last10) && hasCareConsent && !waOptOut.has(last10);
    const isVoiceOk = Boolean(last10) && hasCareConsent && !voiceOptOut.has(last10);

    if (isWaOk) waEligible += 1;
    if (isVoiceOk) voiceEligible += 1;
    if (isWaOk && isVoiceOk) bothEligible += 1;
    if (isWaOk || isVoiceOk) {
      unionReachable += 1;
    }

    const reachableForChoice =
      channelChoice === "whatsapp_voice"
        ? isWaOk || isVoiceOk
        : isWaOk;
    if (reachableForChoice) {
      selectedChannelReachable += 1;
    } else {
      needsStaffReview += 1;
    }

    eligibilityVectors.push(`${appt.id}:${isWaOk ? 1 : 0}:${isVoiceOk ? 1 : 0}:${isPrepaid ? 1 : 0}`);
  }

  let sharedPhoneVisitsCount = 0;
  for (const count of phoneVisitCounts.values()) {
    if (count > 1) sharedPhoneVisitsCount += count;
  }

  eligibilityVectors.sort();
  const snapshotHash = computeSnapshotHash({
    kind: "doctor_leave",
    doctorId: selectedDoctor.id,
    locationId: selectedLocationId ?? "ALL",
    dateIst,
    shift,
    channelChoice,
    eligibilityVectors,
  });

  return {
    ...base,
    status: "ready",
    selectedDoctor,
    counts: {
      affectedAppointments,
      distinctPatientsCount: distinctPatients.size,
      uniquePhonesCount: phoneVisitCounts.size,
      sharedPhoneVisitsCount,
      prepaidCount,
      payAtClinicCount,
      waEligible,
      voiceEligible,
      bothEligible,
      unionReachable,
      selectedChannelReachable,
      needsStaffReview,
      untouchedSameDayCount,
    },
    voiceMinutesEstimate: channelChoice === "whatsapp_voice" ? voiceEligible * 2 : 0,
    snapshotHash,
  };
}

/**
 * Pure deterministic calculator for the 5-Step Broadcast read-only preview.
 * Fails closed on patient, opt-out, or Layer-3 Care Pass read failures.
 */
export function computeBroadcastPreview(params: {
  now?: Date;
  campaignType?: BroadcastCampaignType;
  segment?: BroadcastSegment;
  keyword?: string;
  channelChoice?: BroadcastChannelChoice;
  messageNote?: string;
  patients: RawBroadcastPatient[];
  optOuts: RawOptOutRow[];
  recentAppointmentPatientIds?: Set<string> | null;
  carePassOptOutPhones?: Set<string> | null;
  hasApprovedTemplate: boolean | null;
  partialErrors?: string[];
  patientsReadFailed?: boolean;
  optOutsReadFailed?: boolean;
  carePassReadFailed?: boolean;
}): BroadcastPreviewResult {
  const now = params.now ?? new Date();
  const campaignType: BroadcastCampaignType = params.campaignType === "marketing" ? "marketing" : "care";
  const segment: BroadcastSegment =
    params.segment === "dormant" || params.segment === "health" ? params.segment : "all";
  const keyword = String(params.keyword ?? "").trim().slice(0, 60);
  const channelChoice: BroadcastChannelChoice =
    params.channelChoice === "voice" || params.channelChoice === "whatsapp_voice"
      ? params.channelChoice
      : "whatsapp";
  const messageNote = String(params.messageNote ?? "").trim().slice(0, 1000);
  const callingWindow = isWithinCallingWindowIst(now, campaignType === "care" ? "care" : "promotional");
  const phiFindings = screenBroadcastNoteForPhi(messageNote);
  const partialErrors = [...(params.partialErrors ?? [])];
  const whatsappRatePerMsgInr = campaignType === "care" ? 0.12 : 0.78;

  const mediaPolicy = {
    maxUploadMb: 10 as const,
    allowedTypes: ["JPEG", "PNG", "WebP", "PDF"],
    publicBucketWarning:
      "Campaign brochures upload to a public CDN bucket (10 MB max). Do not upload patient reports or PHI.",
  };
  const emailNote =
    "Email broadcast is not wired to patient profiles yet. Preview covers WhatsApp and Maya Voice.";

  const errorBase = (message: string): BroadcastPreviewResult => ({
    mode: "read_only_preview",
    status: "error",
    message,
    campaignType,
    segment,
    keyword,
    channelChoice,
    counts: {
      totalPatientsInClinic: 0,
      matchedSegment: 0,
      waEligible: 0,
      voiceEligible: 0,
      bothEligible: 0,
      unionReachable: 0,
      optedOutExcluded: 0,
      missingContactOrConsent: 0,
    },
    mediaPolicy,
    emailNote,
    estimatedCostNote: {
      whatsappIllustrativeInr: 0,
      whatsappRatePerMsgInr,
      voiceMinutesEstimate: 0,
      disclaimer: "Illustrative Meta direct rate (0% platform markup). Actual charges depend on your Meta billing card.",
    },
    hasApprovedTemplate: params.hasApprovedTemplate,
    callingWindow,
    messageNoteHasPhiWarning: phiFindings.length > 0,
    phiFindings,
    draftHref: "/app/campaigns",
    snapshotHash: null,
    partialErrors,
    generatedAtIso: now.toISOString(),
  });

  if (params.patientsReadFailed) {
    return errorBase("Patient audience could not be loaded right now. Retry before drafting a broadcast.");
  }
  if (params.optOutsReadFailed) {
    return errorBase("Opt-out suppression list could not be verified. Preview blocked to protect patient consent.");
  }
  if (params.carePassReadFailed) {
    return errorBase("Care Pass broadcast preferences could not be verified. Preview blocked.");
  }

  const { waOptOut, voiceOptOut } = buildOptOutSets(params.optOuts, campaignType);
  const carePassOptOuts = params.carePassOptOutPhones ?? null;
  const recentPatientIds = params.recentAppointmentPatientIds ?? null;
  const dormantCutoffMs = now.getTime() - 90 * 24 * 60 * 60 * 1000;
  const kwLower = keyword.toLowerCase();

  const seenPhones = new Set<string>();
  const eligibleVectors: string[] = [];
  let matchedSegment = 0;
  let waEligible = 0;
  let voiceEligible = 0;
  let bothEligible = 0;
  let unionReachable = 0;
  let optedOutExcluded = 0;
  let missingContactOrConsent = 0;

  for (const p of params.patients) {
    if (segment === "dormant") {
      if (recentPatientIds) {
        if (recentPatientIds.has(p.id)) continue;
      } else if (p.last_seen_at) {
        const lastMs = new Date(p.last_seen_at).getTime();
        if (!Number.isNaN(lastMs) && lastMs >= dormantCutoffMs) continue;
      }
    } else if (segment === "health") {
      if (!kwLower) continue;
      const concern = String(p.health_concern ?? "").toLowerCase();
      if (!concern.includes(kwLower)) continue;
    }

    matchedSegment += 1;

    const last10 = normalizeLast10(p.phone);
    const hasConsent =
      campaignType === "marketing"
        ? p.marketing_consent === true
        : p.care_communications_consent === true;

    if (!last10 || !hasConsent) {
      missingContactOrConsent += 1;
      continue;
    }
    if (seenPhones.has(last10)) continue;
    seenPhones.add(last10);

    if (carePassOptOuts && carePassOptOuts.has(last10)) {
      optedOutExcluded += 1;
      continue;
    }

    const isWaAllowed =
      (channelChoice === "whatsapp" || channelChoice === "whatsapp_voice") &&
      !waOptOut.has(last10);
    const isVoiceAllowed =
      (channelChoice === "voice" || channelChoice === "whatsapp_voice") &&
      !voiceOptOut.has(last10);

    if (isWaAllowed) waEligible += 1;
    if (isVoiceAllowed) voiceEligible += 1;
    if (isWaAllowed && isVoiceAllowed) bothEligible += 1;
    if (isWaAllowed || isVoiceAllowed) {
      unionReachable += 1;
      eligibleVectors.push(`${p.id}:${isWaAllowed ? 1 : 0}:${isVoiceAllowed ? 1 : 0}`);
    } else {
      optedOutExcluded += 1;
    }
  }

  eligibleVectors.sort();
  const whatsappIllustrativeInr = Math.round(waEligible * whatsappRatePerMsgInr * 100) / 100;
  const voiceMinutesEstimate = voiceEligible * 2;
  const snapshotHash = computeSnapshotHash({
    kind: "broadcast",
    campaignType,
    segment,
    keyword: kwLower,
    channelChoice,
    matchedSegment,
    eligibleCount: eligibleVectors.length,
    eligibleDigest: crypto.createHash("sha256").update(eligibleVectors.join(",")).digest("hex").slice(0, 16),
    optedOutExcluded,
  });

  return {
    mode: "read_only_preview",
    status: "ready",
    campaignType,
    segment,
    keyword,
    channelChoice,
    counts: {
      totalPatientsInClinic: params.patients.length,
      matchedSegment,
      waEligible,
      voiceEligible,
      bothEligible,
      unionReachable,
      optedOutExcluded,
      missingContactOrConsent,
    },
    mediaPolicy,
    emailNote,
    estimatedCostNote: {
      whatsappIllustrativeInr,
      whatsappRatePerMsgInr,
      voiceMinutesEstimate,
      disclaimer: "Illustrative Meta direct rate (0% platform markup). Actual billing is controlled by Meta and your wallet.",
    },
    hasApprovedTemplate: params.hasApprovedTemplate,
    callingWindow,
    messageNoteHasPhiWarning: phiFindings.length > 0,
    phiFindings,
    draftHref: "/app/campaigns",
    snapshotHash,
    partialErrors,
    generatedAtIso: now.toISOString(),
  };
}
