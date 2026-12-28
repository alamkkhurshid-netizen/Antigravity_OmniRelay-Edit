import { normalizePlanId, SAAS_PLANS, type SubscriptionPlanId } from "../billing/subscription.ts";

export type OnboardingStepId =
  | "plan"
  | "identity"
  | "doctors"
  | "payments"
  | "voice"
  | "whatsapp"
  | "activation";

export type OnboardingBillingChoice = "trial_7d" | "direct_paid";

export interface OnboardingBranchDraft {
  name: string;
  addressLine1: string;
  city: string;
  state?: string;
  postalCode?: string;
  phone?: string;
  deskEmail?: string;
  googleReviewUrl?: string;
}

export interface OnboardingStatePayload {
  selected_plan?: SubscriptionPlanId;
  billing_mode?: OnboardingBillingChoice;
  include_geo_addon?: boolean;
  branch_count?: number;
  plan_preselected?: boolean;
  pending_activation?: boolean;
  mandate_verified?: boolean;
  mandate_subscription_id?: string | null;
  completed_steps?: OnboardingStepId[];
  skipped_steps?: OnboardingStepId[];
  current_step?: OnboardingStepId;
  status?: "in_progress" | "deferred_integrations" | "completed";
  dismissed_until?: string | null;
  draft_clinic?: {
    clinicName?: string;
    businessCategory?: string;
    primaryPhone?: string;
    clinicEmail?: string;
    clinicMode?: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
    branchNames?: string[];
    branches?: OnboardingBranchDraft[];
    googleReviewUrl?: string;
  };
  draft_voice?: {
    bot_name?: string;
    primary_language?: string;
    enabled_languages?: string[];
    greeting_message?: string;
    forwarding_carrier?: string;
    receptionist_phone?: string;
    forwarding_phone_number?: string;
  };
}

export interface OnboardingPlanCard {
  id: SubscriptionPlanId;
  name: string;
  badge?: string;
  monthlyInr: number;
  voiceMinutes: number;
  maxBranches: number;
  summary: string;
  highlights: string[];
  hasVoice: boolean;
  hasWhatsapp: boolean;
  hasPayments: boolean;
  hasGeo: boolean;
}

export const ONBOARDING_PLAN_CARDS: OnboardingPlanCard[] = [
  {
    id: "starter",
    name: "Clinic Core",
    monthlyInr: 999,
    voiceMinutes: 0,
    maxBranches: 1,
    summary: "WhatsApp Concierge, Live Queue, Care Pass & Digital Rx",
    highlights: ["1,500 WA chats/mo (0% markup)", "Unlimited doctors · 1 branch", "Care Pass PWA & Patient UPI"],
    hasVoice: false,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: false,
  },
  {
    id: "payg",
    name: "Voice Flex (PAYG)",
    monthlyInr: 1499,
    voiceMinutes: 0,
    maxBranches: 1,
    summary: "Clinic Core + Pay-as-you-go Maya Voice AI (₹6.50/min)",
    highlights: ["Maya AI Call Pickup (₹6.50/min)", "Unlimited doctors · 1 branch", "MOM Follow-Up Automation"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: false,
  },
  {
    id: "voice_starter",
    name: "Voice Starter",
    monthlyInr: 2999,
    voiceMinutes: 150,
    maxBranches: 2,
    summary: "150 Voice AI mins/mo + Clinic Copilot + Missed-Call Recovery",
    highlights: ["150 Maya AI voice mins/mo", "Clinic Copilot & 2 branches", "Day+1 Experience & WA Concierge"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: false,
  },
  {
    id: "pro_growth",
    name: "Pro Growth Suite",
    badge: "Most Popular",
    monthlyInr: 4999,
    voiceMinutes: 300,
    maxBranches: 5,
    summary: "300 Voice AI mins, Clinical Scribe/OCR, 5★ Google Review Boost",
    highlights: ["300 Maya AI voice mins/mo", "Clinical Scribe + Lab OCR", "Automated Google Review engine"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: false,
  },
  {
    id: "hospital",
    name: "Hospital & Multi-Branch",
    monthlyInr: 14999,
    voiceMinutes: 1000,
    maxBranches: 25,
    summary: "1,000 Voice AI mins, 25 branches & HQ Command Dashboard",
    highlights: ["1,000 Maya AI voice mins/mo", "Up to 25 hospital branches", "Bulk OPD roster + Admin Watchdog"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: false,
  },
  {
    id: "specialty_flagship",
    name: "Specialty Flagship",
    monthlyInr: 21999,
    voiceMinutes: 1500,
    maxBranches: 3,
    summary: "1,500 Voice mins + Full GEO/AEO AI Search included",
    highlights: ["1,500 Maya AI voice mins/mo", "3 GEO AI Search branches included", "Dedicated clinical workflows"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: true,
  },
  {
    id: "network_chain",
    name: "Diagnostic & Chain",
    monthlyInr: 44999,
    voiceMinutes: 3500,
    maxBranches: 10,
    summary: "3,500 Voice mins, 10 GEO branches & Multi-City Control Plane",
    highlights: ["3,500 Maya AI voice mins/mo", "10 GEO AI Search branches", "Network Chain SLA & OEM access"],
    hasVoice: true,
    hasWhatsapp: true,
    hasPayments: true,
    hasGeo: true,
  },
  {
    id: "geo_standalone",
    name: "AI Search (GEO/AEO)",
    monthlyInr: 4999,
    voiceMinutes: 0,
    maxBranches: 1,
    summary: "Rank your clinic on ChatGPT, Gemini & Google Maps without CRM",
    highlights: ["Google Review & GEO audits", "1 primary clinic + add-on branches", "Local Schema + AEO visibility"],
    hasVoice: false,
    hasWhatsapp: false,
    hasPayments: false,
    hasGeo: true,
  },
  {
    id: "free",
    name: "Visiting Doctor / Free",
    monthlyInr: 0,
    voiceMinutes: 0,
    maxBranches: 1,
    summary: "₹0 forever · Single doctor schedule, holiday notices & DOC-ID",
    highlights: ["₹0/mo · No card required", "1 Doctor · 1 Chamber", "Network DOC-ID presence"],
    hasVoice: false,
    hasWhatsapp: false,
    hasPayments: false,
    hasGeo: false,
  },
];

export function planIncludesVoice(planId: SubscriptionPlanId): boolean {
  const def = SAAS_PLANS[planId];
  return Boolean(def.features.includes("voice_ai_agent") || planId === "payg");
}

export function planIncludesWhatsapp(planId: SubscriptionPlanId): boolean {
  return planId !== "free" && planId !== "geo_standalone";
}

export function planIncludesPayments(planId: SubscriptionPlanId): boolean {
  return planId !== "free" && planId !== "geo_standalone";
}

export function planNeedsDoctorsRoster(planId: SubscriptionPlanId): boolean {
  return planId !== "geo_standalone";
}

export function planSupportsGoogleReviewOrGeo(planId: SubscriptionPlanId, includeGeoAddon = false): boolean {
  const def = SAAS_PLANS[planId];
  return Boolean(includeGeoAddon || def.features.includes("geo_ai_growth") || def.features.includes("google_reviews_enabled"));
}

/**
 * Computes the ordered dynamic step sequence for a selected plan.
 * Payment / AutoPay Mandate ("activation") is ALWAYS LAST to maximize setup momentum and endowed progress.
 */
export function getOnboardingStepsForPlan(params: {
  planId: string;
  hasPreselectedPlan?: boolean;
}): OnboardingStepId[] {
  const planId = normalizePlanId(params.planId);
  const steps: OnboardingStepId[] = [];

  if (!params.hasPreselectedPlan) {
    steps.push("plan");
  }

  steps.push("identity");

  if (planNeedsDoctorsRoster(planId)) {
    steps.push("doctors");
  }
  if (planIncludesPayments(planId)) {
    steps.push("payments");
  }
  if (planIncludesVoice(planId)) {
    steps.push("voice");
  }
  if (planIncludesWhatsapp(planId)) {
    steps.push("whatsapp");
  }
  if (planId !== "free") {
    steps.push("activation");
  }

  return steps;
}

/**
 * Resolves the exact step to resume when reopening `/onboarding` or `/app`.
 */
export function sanitizeHttpsLocationUrl(raw?: string | null): string | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && parsed.hostname) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeBranchDrafts(params: {
  count?: number;
  branches?: OnboardingBranchDraft[] | null;
  branchNames?: string[] | null;
  fallbackGoogleReviewUrl?: string | null;
}): OnboardingBranchDraft[] {
  const rawBranches = Array.isArray(params.branches) ? params.branches : [];
  const rawNames = Array.isArray(params.branchNames) ? params.branchNames : [];
  const targetCount = Math.max(1, Number(params.count || rawBranches.length || rawNames.length || 1));
  const out: OnboardingBranchDraft[] = [];
  for (let i = 0; i < targetCount; i++) {
    const src = rawBranches[i];
    const defaultName = i === 0 ? "Clinic 1" : `Branch ${i + 1}`;
    const candidateName = (src?.name ?? rawNames[i] ?? defaultName).trim() || defaultName;
    out.push({
      name: candidateName,
      addressLine1: src?.addressLine1 ?? "",
      city: src?.city ?? "",
      state: src?.state ?? "",
      postalCode: src?.postalCode ?? "",
      phone: src?.phone ?? "",
      deskEmail: src?.deskEmail ?? "",
      googleReviewUrl: src?.googleReviewUrl ?? (i === 0 ? params.fallbackGoogleReviewUrl || "" : ""),
    });
  }
  return out;
}

export function computeNextResumeStep(params: {
  state: OnboardingStatePayload | null | undefined;
  steps: OnboardingStepId[];
  paymentConnected?: boolean;
  whatsappConnected?: boolean;
  doctorCount?: number;
}): OnboardingStepId {
  const completed = new Set(params.state?.completed_steps ?? []);
  const skipped = new Set(params.state?.skipped_steps ?? []);

  // Only jump straight to deferred integrations once activation itself is cleared.
  // If pending_activation !== false, finish Step 7 activation first!
  if (params.state?.status === "deferred_integrations" && params.state?.pending_activation === false) {
    for (const s of skipped) {
      if (s === "whatsapp" && params.whatsappConnected) continue;
      if (s === "payments" && params.paymentConnected) continue;
      if (params.steps.includes(s)) return s;
    }
  }

  for (const step of params.steps) {
    if (completed.has(step) || skipped.has(step)) continue;
    return step;
  }

  return params.steps[params.steps.length - 1] || "activation";
}
