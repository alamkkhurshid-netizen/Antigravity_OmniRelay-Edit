/**
 * Deterministic Synthycon Plan & WhatsApp Cost Calculator.
 * Mirrors exact constants from components/pricing/PricingPlansMatrix.tsx
 * and components/oem/rate-card-manager.tsx (0% Meta markup).
 */

export const WORKING_DAYS_PER_MONTH = 26;
export const META_UTILITY_INR = 0.12;
export const AVG_UTILITY_MSGS_PER_VISIT = 3; // confirmation + 24h reminder + 2h reminder
export const AVG_VOICE_MINS_PER_CALL = 2;

export const PLAN_CATALOG = {
  clinic_core: {
    id: "starter",
    name: "Clinic Core",
    baseInr: 999,
    baseUsd: 12,
    includedVoiceMins: 0,
    extraVoiceRateInr: 0,
  },
  voice_flex: {
    id: "voice_flex",
    name: "Voice Flex (PAYG)",
    baseInr: 1499,
    baseUsd: 18,
    includedVoiceMins: 0,
  },
  voice_starter: {
    id: "voice_starter",
    name: "Voice Starter",
    baseInr: 2999,
    baseUsd: 35,
    includedVoiceMins: 150,
    extraVoiceRateInr: 6,
  },
  pro_growth: {
    id: "pro_growth",
    name: "Pro Growth Suite",
    baseInr: 4999,
    baseUsd: 59,
    includedVoiceMins: 300,
    extraVoiceRateInr: 6,
  },
  hospital: {
    id: "hospital",
    name: "Hospital & Multi-Branch",
    baseInr: 14999,
    baseUsd: 179,
    includedVoiceMins: 1000,
    extraVoiceRateInr: 5.5,
  },
  enterprise_chain: {
    id: "enterprise_chain",
    name: "Enterprise Group",
    baseInr: 64999,
    baseUsd: 779,
    includedVoiceMins: 3500,
    extraVoiceRateInr: 5.49,
  },
} as const;

export interface ClinicSizingInput {
  doctors?: number;
  patientsPerDay?: number;
  missedCallsPerDay?: number;
  branches?: number;
  needsGrowthAgents?: boolean;
  needsGeo?: boolean;
  mentioned299Typo?: boolean;
}

export interface PlanEstimateBreakdown {
  estimatedMonthlyVisits: number;
  estimatedVoiceMins: number;
  estimatedWaUtilityInr: number;
  flexVoiceTotalInr: number;
  voiceStarterTotalInr: number;
  proGrowthTotalInr: number;
  hospitalTotalInr: number;
  recommendedPlanName: string;
  recommendedPlanId: string;
  recommendedSoftwareInr: number;
  recommendedAllInInr: number;
  geoAddonInr: number;
  reason: string;
}

export function calcVoiceFlexSlabCost(minutes: number): number {
  const m = Math.max(0, minutes);
  const s1 = Math.min(m, 250);
  const s2 = Math.min(Math.max(0, m - 250), 250);
  const s3 = Math.max(0, m - 500);
  return Math.round(s1 * 6.5 + s2 * 5.99 + s3 * 5.49);
}

export function calculateBestSynthyconPlan(input: {
  doctors: number;
  patientsPerDay: number;
  missedCallsPerDay: number;
  branches?: number;
  needsGrowthAgents?: boolean;
  needsGeo?: boolean;
}): PlanEstimateBreakdown {
  const doctors = Math.max(1, Math.min(500, Math.round(input.doctors)));
  const patientsPerDay = Math.max(1, Math.min(5000, Math.round(input.patientsPerDay)));
  const missedCallsPerDay = Math.max(0, Math.min(1000, Math.round(input.missedCallsPerDay)));
  const branches = Math.max(1, Math.min(50, Math.round(input.branches ?? 1)));

  const estimatedMonthlyVisits = patientsPerDay * WORKING_DAYS_PER_MONTH;
  const estimatedVoiceMins = missedCallsPerDay * WORKING_DAYS_PER_MONTH * AVG_VOICE_MINS_PER_CALL;
  const estimatedWaUtilityInr = Math.round(
    estimatedMonthlyVisits * AVG_UTILITY_MSGS_PER_VISIT * META_UTILITY_INR
  );

  const flexVoiceTotalInr = PLAN_CATALOG.voice_flex.baseInr + calcVoiceFlexSlabCost(estimatedVoiceMins);
  const voiceStarterTotalInr =
    PLAN_CATALOG.voice_starter.baseInr +
    Math.max(0, estimatedVoiceMins - PLAN_CATALOG.voice_starter.includedVoiceMins) *
      PLAN_CATALOG.voice_starter.extraVoiceRateInr;
  const proGrowthTotalInr =
    PLAN_CATALOG.pro_growth.baseInr +
    Math.max(0, estimatedVoiceMins - PLAN_CATALOG.pro_growth.includedVoiceMins) *
      PLAN_CATALOG.pro_growth.extraVoiceRateInr;
  const hospitalTotalInr =
    PLAN_CATALOG.hospital.baseInr +
    Math.max(0, estimatedVoiceMins - PLAN_CATALOG.hospital.includedVoiceMins) *
      PLAN_CATALOG.hospital.extraVoiceRateInr;

  let recommendedPlanName: string = PLAN_CATALOG.voice_starter.name;
  let recommendedPlanId: string = PLAN_CATALOG.voice_starter.id;
  let recommendedSoftwareInr = voiceStarterTotalInr;
  let geoAddonInr = 0;
  let reason = "";

  if (branches > 25) {
    recommendedPlanName = PLAN_CATALOG.enterprise_chain.name;
    recommendedPlanId = PLAN_CATALOG.enterprise_chain.id;
    recommendedSoftwareInr = PLAN_CATALOG.enterprise_chain.baseInr;
    reason = `More than 25 branches (${branches}) fits Enterprise Group (from ₹64,999/mo with custom VPC, HIS connectors, and SLA).`;
  } else if (branches >= 3 || doctors >= 10 || estimatedVoiceMins >= 750) {
    recommendedPlanName = input.needsGeo && branches >= 2 ? "Hospital & Chain Core" : PLAN_CATALOG.hospital.name;
    recommendedPlanId = PLAN_CATALOG.hospital.id;
    recommendedSoftwareInr = hospitalTotalInr;
    geoAddonInr = input.needsGeo
      ? branches === 1
        ? 3999
        : 3499 + Math.max(0, branches - 2) * 2499
      : 0;
    reason = `Scale (${doctors} doctors, ${branches} branch${branches > 1 ? "es" : ""}, ~${estimatedVoiceMins} voice mins/mo) fits Hospital OS with 1,000 included mins and ₹5.50/min extra.`;
  } else if (missedCallsPerDay === 0 && !input.needsGrowthAgents) {
    recommendedPlanName = PLAN_CATALOG.clinic_core.name;
    recommendedPlanId = PLAN_CATALOG.clinic_core.id;
    recommendedSoftwareInr = PLAN_CATALOG.clinic_core.baseInr;
    geoAddonInr = input.needsGeo ? 3999 : 0;
    reason = "Zero Voice AI calls needed right now — Clinic Core (₹999/mo) covers Live Queue, Digital Rx, Care Pass, and 0% markup WhatsApp.";
  } else if (input.needsGrowthAgents || input.needsGeo || estimatedVoiceMins > 250) {
    recommendedPlanName = PLAN_CATALOG.pro_growth.name;
    recommendedPlanId = PLAN_CATALOG.pro_growth.id;
    recommendedSoftwareInr = proGrowthTotalInr;
    geoAddonInr = input.needsGeo ? 3499 : 0;
    reason = `Pro Growth adds 300 Voice mins, 13-language Scribe, Admin & Growth Agents, and Google Review Engine${input.needsGeo ? " (saves ₹1,500 on GEO add-on)" : ""}.`;
  } else if (estimatedVoiceMins <= 100 && flexVoiceTotalInr < voiceStarterTotalInr) {
    recommendedPlanName = PLAN_CATALOG.voice_flex.name;
    recommendedPlanId = PLAN_CATALOG.voice_flex.id;
    recommendedSoftwareInr = flexVoiceTotalInr;
    reason = `At ~${estimatedVoiceMins} voice mins/mo, Voice Flex PAYG (₹${flexVoiceTotalInr.toLocaleString("en-IN")}/mo) costs less than Voice Starter (₹2,999/mo).`;
  } else {
    recommendedPlanName = PLAN_CATALOG.voice_starter.name;
    recommendedPlanId = PLAN_CATALOG.voice_starter.id;
    recommendedSoftwareInr = voiceStarterTotalInr;
    reason = `At ~${estimatedVoiceMins} voice mins/mo, Voice Starter (₹2,999/mo, 150 included mins, Morning Brief & Copilot) is the best value.`;
  }

  return {
    estimatedMonthlyVisits,
    estimatedVoiceMins,
    estimatedWaUtilityInr,
    flexVoiceTotalInr,
    voiceStarterTotalInr,
    proGrowthTotalInr,
    hospitalTotalInr,
    recommendedPlanName,
    recommendedPlanId,
    recommendedSoftwareInr,
    recommendedAllInInr: recommendedSoftwareInr + estimatedWaUtilityInr + geoAddonInr,
    geoAddonInr,
    reason,
  };
}

function parsePositiveInt(raw: string): number {
  return Number(raw.replace(/,/g, ""));
}

function hasSizingNumbers(text: string): boolean {
  return /\b[\d,]+\s*(?:doctors?|docs?|dr\.?s?|physicians?|patients?|opd|visits?|footfall|missed\s*calls?|calls?|enquiries|inquiries|branch(?:es)?|locations?|centres?|centers?)\b/i.test(
    text
  );
}

export function isPlanConsultativeQuestion(question: string, historyUserTexts: string[] = []): boolean {
  const planIntentRe =
    /\b(which plan|what plan|best plan|should i (?:go|buy|choose|take|pick)|recommend|worth it|(?<![\d,])299\b|2,?999|999\b|1,?499|4,?999|14,?999|voice starter|pro growth|clinic core|voice flex|hospital os|calculate|estimator|my clinic|per month|monthly cost|roi|budget)\b/i;
  if (planIntentRe.test(question)) return true;
  // Support Turn-2 replies where the visitor only answers with clinic sizing numbers!
  if (hasSizingNumbers(question) && historyUserTexts.slice(-4).some((t) => planIntentRe.test(t))) {
    return true;
  }
  // Also trigger on standalone clinic sizing messages containing >= 2 sizing clues (e.g., "1 doctor, 20 patients per day, 0 calls").
  const sizingHits = [
    /\b\d{1,3}\s*(?:doctors?|docs?|dr\.?s?|physicians?)\b/i.test(question),
    /\b[\d,]+\s*(?:patients?|opd|visits?|footfall)\b/i.test(question),
    /\b[\d,]+\s*(?:missed\s*)?(?:calls?|enquiries|inquiries|phone\s*calls?)\b/i.test(question),
    /\b\d{1,2}\s*(?:branch(?:es)?|locations?|centres?|centers?)\b/i.test(question),
  ].filter(Boolean).length;
  return sizingHits >= 2;
}

function lastMatchNumber(text: string, re: RegExp): number | undefined {
  let latest: RegExpExecArray | null = null;
  const globalRe = new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = globalRe.exec(text)) !== null) {
    latest = m;
  }
  if (!latest) return undefined;
  const num = parsePositiveInt(latest[1]);
  if (!Number.isFinite(num)) return undefined;
  const period = (latest[2] ?? latest[3] ?? "").toLowerCase();
  return period.includes("month") ? Math.max(0, Math.round(num / WORKING_DAYS_PER_MONTH)) : num;
}

/**
 * Extracts the LATEST clinic sizing numbers across recent user history + current turn.
 * Handles commas (1,000), explicit per-month conversion (/26), and Turn-2 corrections.
 */
export function extractClinicSizingFromConversation(
  question: string,
  historyUserTexts: string[] = []
): ClinicSizingInput {
  const combined = [...historyUserTexts.slice(-6).map((t) => t.slice(0, 320)), question.slice(0, 500)].join(" ");
  const out: ClinicSizingInput = {};

  if (/(?<![\d,])299(?!\d|\s*,\s*999|\s*9)/.test(question)) {
    out.mentioned299Typo = true;
  }

  const doctors = lastMatchNumber(combined, /(\d{1,3})\s*(?:doctors?|docs?|dr\.?s?|physicians?)\b/i);
  if (doctors !== undefined) out.doctors = doctors;

  const branches = lastMatchNumber(combined, /(\d{1,2})\s*(?:branch(?:es)?|locations?|centers?|centres?|clinics?)\b/i);
  if (branches !== undefined && branches >= 2) out.branches = branches;

  const patientsPerDay = lastMatchNumber(
    combined,
    /(\d[\d,]{0,5})\s*(?:patients?|opd|visits?|footfall)(?:\s*(?:per|a|\/)\s*(day|month)|\s*(daily|monthly))?\b/i
  );
  if (patientsPerDay !== undefined) out.patientsPerDay = patientsPerDay;

  const missedCallsPerDay = lastMatchNumber(
    combined,
    /(\d[\d,]{0,4})\s*(?:missed\s*)?(?:calls?|enquiries|inquiries|phone\s*calls?)(?:\s*(?:per|a|\/)\s*(day|month)|\s*(daily|monthly))?\b/i
  );
  if (missedCallsPerDay !== undefined) out.missedCallsPerDay = missedCallsPerDay;

  if (/\b(growth agent|review|recall|google review|13.?lang|scribe)\b/i.test(combined)) {
    out.needsGrowthAgents = true;
  }
  if (/\b(geo|aeo|maps|ai search|chatgpt ranking|google ranking)\b/i.test(combined)) {
    out.needsGeo = true;
  }

  return out;
}

export function buildSalesConsultContext(
  question: string,
  historyUserTexts: string[] = []
): {
  isConsultative: boolean;
  hasSizing: boolean;
  promptBlock: string;
  fallbackReply: string | null;
  breakdown?: PlanEstimateBreakdown;
} {
  const isConsultative = isPlanConsultativeQuestion(question, historyUserTexts);
  if (!isConsultative) {
    return { isConsultative: false, hasSizing: false, promptBlock: "", fallbackReply: null };
  }

  const sizing = extractClinicSizingFromConversation(question, historyUserTexts);
  const typoNote = sizing.mentioned299Typo
    ? "CLARIFICATION: There is no ₹299/mo clinic plan. Clarify politely that Voice Starter is ₹2,999/mo + GST (150 Voice mins) and consumer Patient Care Pass is ₹249/mo (free via partner clinics)."
    : "";

  const hasEnoughSizing =
    sizing.patientsPerDay !== undefined ||
    sizing.missedCallsPerDay !== undefined ||
    sizing.doctors !== undefined;

  if (!hasEnoughSizing) {
    const promptBlock = [
      "SALES CONSULTATION MODE (MISSING CLINIC NUMBERS):",
      typoNote,
      "Briefly answer what the asked plan includes (Voice Starter ₹2,999/mo = 150 Voice mins, Morning Brief, Copilot, 0% WA markup; Clinic Core ₹999/mo = no Voice; Pro Growth ₹4,999/mo = 300 mins + Agents + 13-lang Scribe).",
      "Then ask 3 short questions to calculate the exact best-fit plan: (1) How many doctors and branches? (2) Patients/OPD visits per day? (3) Missed or inbound calls per day?",
    ]
      .filter(Boolean)
      .join("\n");

    const fallbackReply = sizing.mentioned299Typo
      ? "Quick note: Voice Starter is ₹2,999/mo + GST (150 Voice mins) and consumer Care Pass is ₹249/mo. To calculate your best-fit plan, share: 1) doctors/branches, 2) patients per day, and 3) missed or inbound calls per day."
      : "I can calculate your best-fit plan and 0% markup WhatsApp cost. Share: 1) doctors and branches, 2) patients per day, and 3) missed or inbound calls per day.";

    return { isConsultative: true, hasSizing: false, promptBlock, fallbackReply };
  }

  const doctors = Math.max(1, sizing.doctors ?? 1);
  const patientsPerDay = Math.max(1, sizing.patientsPerDay ?? doctors * 25);
  const missedCallsPerDay = sizing.missedCallsPerDay ?? Math.max(3, Math.round(patientsPerDay * 0.15));
  const branches = sizing.branches ?? 1;
  const breakdown = calculateBestSynthyconPlan({
    doctors,
    patientsPerDay,
    missedCallsPerDay,
    branches,
    needsGrowthAgents: sizing.needsGrowthAgents,
    needsGeo: sizing.needsGeo,
  });

  const promptBlock = [
    "SALES CONSULTATION MODE (VERIFIED DETERMINISTIC CALCULATOR OUTPUT — QUOTE THESE EXACT NUMBERS):",
    typoNote,
    `Inputs (${sizing.doctors !== undefined ? "given" : "assumed"} ${doctors} doc, ${sizing.patientsPerDay !== undefined ? "given" : "assumed"} ${patientsPerDay} pts/day, ${sizing.missedCallsPerDay !== undefined ? "given" : "assumed"} ${missedCallsPerDay} calls/day, ${branches} branch${branches > 1 ? "es" : ""}, 26 working days/mo):`,
    `- Est. monthly visits: ${breakdown.estimatedMonthlyVisits}`,
    `- Est. Voice AI mins: ${breakdown.estimatedVoiceMins} mins/mo`,
    `- Est. Meta WA Utility (0% markup @ ₹${META_UTILITY_INR}): ₹${breakdown.estimatedWaUtilityInr.toLocaleString("en-IN")}/mo`,
    `- Totals (before GST & WA): Voice Flex ₹${breakdown.flexVoiceTotalInr.toLocaleString("en-IN")} | Voice Starter ₹${breakdown.voiceStarterTotalInr.toLocaleString("en-IN")} | Pro Growth ₹${breakdown.proGrowthTotalInr.toLocaleString("en-IN")} | Hospital OS ₹${breakdown.hospitalTotalInr.toLocaleString("en-IN")}`,
    `- Recommended: ${breakdown.recommendedPlanName} (₹${breakdown.recommendedSoftwareInr.toLocaleString("en-IN")}/mo${breakdown.geoAddonInr > 0 ? ` + ₹${breakdown.geoAddonInr.toLocaleString("en-IN")} GEO` : ""} + ~₹${breakdown.estimatedWaUtilityInr.toLocaleString("en-IN")} WA = ~₹${breakdown.recommendedAllInInr.toLocaleString("en-IN")}/mo + GST).`,
    `- Why: ${breakdown.reason}`,
    "Present warmly in 2–4 short plain sentences and point them to /pricing or /book-a-demo.",
  ]
    .filter(Boolean)
    .join("\n");

  const geoPart = breakdown.geoAddonInr > 0 ? ` + ₹${breakdown.geoAddonInr.toLocaleString("en-IN")} GEO` : "";
  const fallbackReply = `${sizing.mentioned299Typo ? "Note: Voice Starter is ₹2,999/mo (not ₹299). " : ""}For ${doctors} doc, ${patientsPerDay} pts/day & ${missedCallsPerDay} calls/day (~${breakdown.estimatedVoiceMins} mins/mo), ${breakdown.recommendedPlanName} fits best: ₹${breakdown.recommendedSoftwareInr.toLocaleString("en-IN")}/mo${geoPart} + ~₹${breakdown.estimatedWaUtilityInr.toLocaleString("en-IN")} WA (~₹${breakdown.recommendedAllInInr.toLocaleString("en-IN")}/mo + GST).`;

  return { isConsultative: true, hasSizing: true, promptBlock, fallbackReply, breakdown };
}
