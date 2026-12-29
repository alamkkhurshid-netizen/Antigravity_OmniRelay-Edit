import { buildSmartReportExtras, computePctOutOfRange } from "./smart-report-builder";
import type {
  LabParameterItem,
  LabParameterStatus,
  ParsedLabResult,
  RawVisionLabParam,
} from "./types";

type BiomarkerRule = {
  key: string;
  canonicalName: string;
  aliases: string[];
  unit: string;
  minNormal?: number;
  maxNormal?: number;
  criticalLow?: number;
  criticalHigh?: number;
  refRangeText: string;
  patientHintHigh?: string;
  patientHintLow?: string;
};

const BIOMARKER_RULES: BiomarkerRule[] = [
  {
    key: "hba1c",
    canonicalName: "HbA1c",
    aliases: ["hba1c", "glycosylated hemoglobin", "glycated hemoglobin", "a1c"],
    unit: "%",
    minNormal: 4.0,
    maxNormal: 5.6,
    criticalHigh: 10.0,
    refRangeText: "< 5.7 %",
    patientHintHigh: "3-month average blood sugar is above target; review diet & diabetes meds.",
  },
  {
    key: "fbs",
    canonicalName: "Fasting Blood Sugar",
    aliases: ["fasting blood sugar", "fbs", "glucose fasting", "blood glucose fasting", "fasting sugar"],
    unit: "mg/dL",
    minNormal: 70,
    maxNormal: 99,
    criticalLow: 55,
    criticalHigh: 250,
    refRangeText: "70 - 99 mg/dL",
    patientHintHigh: "Fasting glucose is elevated.",
    patientHintLow: "Low fasting glucose; check for hypoglycaemia symptoms.",
  },
  {
    key: "ppbs",
    canonicalName: "Post-Meal Blood Sugar (PPBS)",
    aliases: ["ppbs", "post prandial", "post meal sugar", "pp blood sugar", "glucose pp"],
    unit: "mg/dL",
    minNormal: 70,
    maxNormal: 140,
    criticalLow: 60,
    criticalHigh: 300,
    refRangeText: "< 140 mg/dL",
    patientHintHigh: "Post-meal sugar is elevated.",
  },
  {
    key: "hemoglobin",
    canonicalName: "Hemoglobin (Hb)",
    aliases: ["hemoglobin", "haemoglobin", "hb", "hgb"],
    unit: "g/dL",
    minNormal: 12.0,
    maxNormal: 16.5,
    criticalLow: 7.5,
    refRangeText: "12.0 - 16.5 g/dL",
    patientHintLow: "Low hemoglobin indicates anaemia; discuss iron/B12 or follow-up with doctor.",
  },
  {
    key: "platelets",
    canonicalName: "Platelet Count",
    aliases: ["platelet count", "platelets", "plt"],
    unit: "x10^3/uL",
    minNormal: 150,
    maxNormal: 450,
    criticalLow: 50,
    criticalHigh: 900,
    refRangeText: "150 - 450 x10^3/uL",
    patientHintLow: "Low platelets require prompt clinician review (especially in fever).",
  },
  {
    key: "wbc",
    canonicalName: "Total WBC Count",
    aliases: ["wbc", "total leukocyte count", "tlc", "white blood cell"],
    unit: "/cumm",
    minNormal: 4000,
    maxNormal: 11000,
    criticalLow: 2000,
    criticalHigh: 25000,
    refRangeText: "4,000 - 11,000 /cumm",
    patientHintHigh: "Elevated WBC can signal infection or inflammation.",
  },
  {
    key: "creatinine",
    canonicalName: "Serum Creatinine",
    aliases: ["creatinine", "s. creatinine", "serum creatinine"],
    unit: "mg/dL",
    minNormal: 0.6,
    maxNormal: 1.3,
    criticalHigh: 2.5,
    refRangeText: "0.6 - 1.3 mg/dL",
    patientHintHigh: "Kidney filtration marker is elevated; stay hydrated and review NSAID/med doses.",
  },
  {
    key: "urea",
    canonicalName: "Blood Urea",
    aliases: ["blood urea", "urea", "serum urea"],
    unit: "mg/dL",
    minNormal: 15,
    maxNormal: 40,
    criticalHigh: 85,
    refRangeText: "15 - 40 mg/dL",
  },
  {
    key: "uric_acid",
    canonicalName: "Uric Acid",
    aliases: ["uric acid", "s. uric acid"],
    unit: "mg/dL",
    minNormal: 3.4,
    maxNormal: 7.0,
    criticalHigh: 10.0,
    refRangeText: "3.4 - 7.0 mg/dL",
  },
  {
    key: "sgot",
    canonicalName: "SGOT (AST)",
    aliases: ["sgot", "ast", "aspartate aminotransferase"],
    unit: "U/L",
    minNormal: 5,
    maxNormal: 40,
    criticalHigh: 160,
    refRangeText: "< 40 U/L",
    patientHintHigh: "Liver enzyme AST is elevated.",
  },
  {
    key: "sgpt",
    canonicalName: "SGPT (ALT)",
    aliases: ["sgpt", "alt", "alanine aminotransferase"],
    unit: "U/L",
    minNormal: 5,
    maxNormal: 45,
    criticalHigh: 180,
    refRangeText: "< 45 U/L",
    patientHintHigh: "Liver enzyme ALT is elevated.",
  },
  {
    key: "bilirubin_total",
    canonicalName: "Total Bilirubin",
    aliases: ["total bilirubin", "bilirubin total", "s. bilirubin"],
    unit: "mg/dL",
    minNormal: 0.2,
    maxNormal: 1.2,
    criticalHigh: 3.5,
    refRangeText: "0.2 - 1.2 mg/dL",
  },
  {
    key: "total_cholesterol",
    canonicalName: "Total Cholesterol",
    aliases: ["total cholesterol", "cholesterol total"],
    unit: "mg/dL",
    minNormal: 100,
    maxNormal: 200,
    criticalHigh: 280,
    refRangeText: "< 200 mg/dL",
  },
  {
    key: "ldl",
    canonicalName: "LDL Cholesterol",
    aliases: ["ldl", "ldl cholesterol", "ldl-c"],
    unit: "mg/dL",
    minNormal: 0,
    maxNormal: 100,
    criticalHigh: 190,
    refRangeText: "< 100 mg/dL",
    patientHintHigh: "LDL ('bad' cholesterol) is high.",
  },
  {
    key: "hdl",
    canonicalName: "HDL Cholesterol",
    aliases: ["hdl", "hdl cholesterol", "hdl-c"],
    unit: "mg/dL",
    minNormal: 40,
    maxNormal: 90,
    criticalLow: 25,
    refRangeText: "> 40 mg/dL",
    patientHintLow: "HDL ('good' protective cholesterol) is below target.",
  },
  {
    key: "triglycerides",
    canonicalName: "Triglycerides",
    aliases: ["triglycerides", "triglyceride", "tg"],
    unit: "mg/dL",
    minNormal: 40,
    maxNormal: 150,
    criticalHigh: 450,
    refRangeText: "< 150 mg/dL",
    patientHintHigh: "Triglycerides are above normal; reduce refined carbs & sugars.",
  },
  {
    key: "tsh",
    canonicalName: "TSH",
    aliases: ["tsh", "thyroid stimulating hormone"],
    unit: "uIU/mL",
    minNormal: 0.4,
    maxNormal: 4.5,
    criticalLow: 0.05,
    criticalHigh: 15.0,
    refRangeText: "0.4 - 4.5 uIU/mL",
    patientHintHigh: "High TSH may indicate underactive thyroid (hypothyroidism).",
    patientHintLow: "Low TSH may indicate overactive thyroid or excess dose.",
  },
  {
    key: "vit_d",
    canonicalName: "Vitamin D (25-OH)",
    aliases: ["vitamin d", "25-oh vitamin d", "vit d", "25 hydroxy vitamin d"],
    unit: "ng/mL",
    minNormal: 30,
    maxNormal: 100,
    criticalLow: 10,
    refRangeText: "30 - 100 ng/mL",
    patientHintLow: "Vitamin D deficiency is common and treats easily with prescribed supplementation.",
  },
  {
    key: "vit_b12",
    canonicalName: "Vitamin B12",
    aliases: ["vitamin b12", "vit b12", "cobalamin"],
    unit: "pg/mL",
    minNormal: 200,
    maxNormal: 900,
    criticalLow: 120,
    refRangeText: "200 - 900 pg/mL",
    patientHintLow: "Low Vitamin B12 can cause fatigue or nerve tingling.",
  },
  {
    key: "crp",
    canonicalName: "CRP (C-Reactive Protein)",
    aliases: ["crp", "c-reactive protein", "hs-crp"],
    unit: "mg/L",
    minNormal: 0,
    maxNormal: 5.0,
    criticalHigh: 40.0,
    refRangeText: "< 5.0 mg/L",
    patientHintHigh: "Elevated CRP suggests active inflammation.",
  },
  {
    key: "sodium",
    canonicalName: "Serum Sodium (Na+)",
    aliases: ["sodium", "na+", "serum sodium"],
    unit: "mEq/L",
    minNormal: 135,
    maxNormal: 145,
    criticalLow: 125,
    criticalHigh: 155,
    refRangeText: "135 - 145 mEq/L",
  },
  {
    key: "potassium",
    canonicalName: "Serum Potassium (K+)",
    aliases: ["potassium", "k+", "serum potassium"],
    unit: "mEq/L",
    minNormal: 3.5,
    maxNormal: 5.1,
    criticalLow: 2.8,
    criticalHigh: 6.0,
    refRangeText: "3.5 - 5.1 mEq/L",
  },
];

function cleanParamName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9+/\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SHORT_BOUNDARY_ALIASES = new Set(["hb", "tg", "tc", "ast", "alt", "bun", "cr", "plt", "wbc", "tlc", "fbs", "a1c"]);

function aliasMatches(clean: string, alias: string): boolean {
  if (clean === alias) return true;
  if (/\bratio\b|\ba\/g\b|\bast\/alt\b|\bbun\/creat/i.test(clean)) {
    return alias === clean;
  }
  if (SHORT_BOUNDARY_ALIASES.has(alias) || alias.length <= 4) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\b|\\s)${escaped}(?:$|\\b|\\s)`, "i").test(clean);
  }
  return clean.includes(alias);
}

function findBiomarkerRule(name: string): BiomarkerRule | null {
  const clean = cleanParamName(name);
  if (!clean) return null;
  for (const rule of BIOMARKER_RULES) {
    if (rule.aliases.some((a) => aliasMatches(clean, a))) {
      return rule;
    }
  }
  return null;
}

function parseNumericValue(raw: string): number | null {
  const match = String(raw || "")
    .replace(/,/g, "")
    .match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function normalizePlateletScale(ruleKey: string, num: number, unit: string): number {
  if (ruleKey !== "platelets") return num;
  const u = unit.toLowerCase();
  if ((u.includes("cumm") || u.includes("/ul") || !u.includes("10")) && num > 10000) {
    return Number((num / 1000).toFixed(1));
  }
  return num;
}

function parseRangeBounds(refText: string): { min?: number; max?: number } {
  const clean = refText.replace(/,/g, "");
  const between = clean.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)/i);
  if (between) {
    return { min: Number(between[1]), max: Number(between[2]) };
  }
  const lt = clean.match(/(?:<|less than|upto|up to)\s*(\d+(?:\.\d+)?)/i);
  if (lt) return { max: Number(lt[1]) };
  const gt = clean.match(/(?:>|greater than|more than)\s*(\d+(?:\.\d+)?)/i);
  if (gt) return { min: Number(gt[1]) };
  return {};
}

export function normalizeLabParameters(params: {
  rawParams: RawVisionLabParam[];
  priorLabSummary?: ParsedLabResult | null;
  reportTitle?: string;
  labName?: string | null;
  reportDate?: string | null;
  visionTakeaways?: string[];
  followUpCues?: string[];
}): ParsedLabResult {
  const {
    rawParams,
    priorLabSummary,
    reportTitle = "Diagnostic Report Summary",
    labName = null,
    reportDate = null,
    visionTakeaways = [],
    followUpCues = [],
  } = params;

  const priorMap = new Map<string, LabParameterItem>();
  for (const prev of priorLabSummary?.parameters ?? []) {
    priorMap.set(prev.key.toLowerCase(), prev);
  }

  const normalized: LabParameterItem[] = [];
  const seenKeys = new Set<string>();

  for (const raw of rawParams.slice(0, 45)) {
    const rawName = String(raw.name || "").trim();
    const rawValue = String(raw.value || "").trim();
    if (!rawName || !rawValue) continue;

    const rule = findBiomarkerRule(rawName);
    const baseKey = rule?.key || cleanParamName(rawName).replace(/\s+/g, "_").slice(0, 40) || rawName;
    let key = baseKey;
    if (seenKeys.has(key)) {
      const slugKey = cleanParamName(rawName).replace(/\s+/g, "_").slice(0, 40);
      key = slugKey && !seenKeys.has(slugKey) ? slugKey : `${baseKey}_${normalized.length + 1}`;
    }
    seenKeys.add(key);

    const unit = String(raw.unit || rule?.unit || "").trim();
    const rawNum = parseNumericValue(rawValue);
    let num =
      rawNum !== null && rule ? normalizePlateletScale(rule.key, rawNum, unit) : rawNum;
    const isGlucoseRule = rule?.key === "fbs" || rule?.key === "ppbs";
    const isMmolGlucose = isGlucoseRule && unit.toLowerCase().includes("mmol");
    if (num !== null && isMmolGlucose && !raw.reference_range) {
      num = Number((num * 18.0182).toFixed(1));
    }

    const refRangeText = String(raw.reference_range || rule?.refRangeText || "").trim();
    const parsedBounds = raw.reference_range ? parseRangeBounds(raw.reference_range) : {};
    const ruleCompatibleWithUnit =
      !rule || !unit || unit.toLowerCase() === rule.unit.toLowerCase() || isMmolGlucose || rule.key === "platelets";
    const minNormal = parsedBounds.min ?? (ruleCompatibleWithUnit ? rule?.minNormal : undefined);
    const maxNormal = parsedBounds.max ?? (ruleCompatibleWithUnit ? rule?.maxNormal : undefined);

    let status: LabParameterStatus = "normal";
    if (num !== null) {
      if (
        (rule?.criticalLow !== undefined && num <= rule.criticalLow) ||
        (rule?.criticalHigh !== undefined && num >= rule.criticalHigh)
      ) {
        status = "critical";
      } else if (minNormal !== undefined && num < minNormal) {
        status = "low";
      } else if (maxNormal !== undefined && num > maxNormal) {
        status = "high";
      }
    } else if (raw.flag_hint) {
      const fh = raw.flag_hint.toLowerCase();
      if (fh.includes("crit")) status = "critical";
      else if (fh.includes("high")) status = "high";
      else if (fh.includes("low")) status = "low";
    }

    // Historical trend delta + intra-normal >=20% shift detection
    let deltaFromPrevious: string | null = null;
    let deltaDirection: "up" | "down" | "same" | null = null;
    let intraNormalDeltaFlag = false;
    const prior = priorMap.get(key.toLowerCase());
    if (num !== null && prior && prior.value_numeric !== null) {
      const diff = Number((num - prior.value_numeric).toFixed(2));
      if (Math.abs(diff) < 0.001) {
        deltaDirection = "same";
        deltaFromPrevious = `Same as last (${prior.value_numeric})`;
      } else {
        deltaDirection = diff > 0 ? "up" : "down";
        deltaFromPrevious = `${diff > 0 ? "+" : ""}${diff} vs last (${prior.value_numeric})`;
        if (prior.value_numeric > 0 && Math.abs(diff) / prior.value_numeric >= 0.2) {
          intraNormalDeltaFlag = true;
        }
      }
    }

    const patientNote =
      status === "critical" || status === "high"
        ? rule?.patientHintHigh ?? null
        : status === "low"
          ? rule?.patientHintLow ?? null
          : null;

    const refLow = typeof minNormal === "number" ? minNormal : null;
    const refHigh = typeof maxNormal === "number" ? maxNormal : null;
    const pctOut = computePctOutOfRange(num, refLow, refHigh);

    normalized.push({
      key,
      name: rule?.canonicalName || rawName,
      value_numeric: num,
      value_display: unit && !rawValue.includes(unit) ? `${rawValue} ${unit}` : rawValue,
      unit,
      reference_range: refRangeText || "Refer to lab sheet",
      status,
      delta_from_previous: deltaFromPrevious,
      delta_direction: deltaDirection,
      patient_note: patientNote,
      pct_out_of_range: pctOut,
      intra_normal_delta_flag: intraNormalDeltaFlag,
      ref_low: refLow,
      ref_high: refHigh,
    });
  }

  // Sort abnormal & critical parameters first for immediate clinical readability
  const statusWeight: Record<LabParameterStatus, number> = {
    critical: 0,
    high: 1,
    low: 2,
    normal: 3,
  };
  normalized.sort((a, b) => statusWeight[a.status] - statusWeight[b.status]);

  const abnormal = normalized.filter((p) => p.status !== "normal");
  const criticalFlag = abnormal.some((p) => p.status === "critical");

  const digestParts = abnormal.slice(0, 4).map((p) => {
    const arrow = p.delta_direction === "up" ? " ↑" : p.delta_direction === "down" ? " ↓" : "";
    const tag = p.status === "critical" ? "CRIT" : p.status === "high" ? "High" : "Low";
    return `${p.name} ${p.value_display} (${tag}${arrow})`;
  });

  const clinicianDigest =
    abnormal.length === 0
      ? normalized.length > 0
        ? `All ${normalized.length} key biomarkers within normal reference range.`
        : "Report uploaded and indexed."
      : `${abnormal.length} abnormal: ${digestParts.join(", ")}`;

  const summaryHeadline =
    abnormal.length === 0
      ? `All ${normalized.length} checked values appear within normal range.`
      : criticalFlag
        ? `${abnormal.length} out-of-range value(s) need prompt doctor attention.`
        : `${abnormal.length} parameter(s) are outside normal range.`;

  const takeaways = Array.from(
    new Set([
      ...visionTakeaways.filter(Boolean).slice(0, 3),
      ...abnormal.slice(0, 3).map((p) => p.patient_note).filter((x): x is string => Boolean(x)),
    ])
  ).slice(0, 4);

  const smart = buildSmartReportExtras(normalized);

  return {
    report_title: reportTitle,
    lab_name: labName,
    report_date: reportDate,
    summary_headline: summaryHeadline,
    clinician_digest: clinicianDigest,
    patient_takeaways: takeaways,
    parameters: smart.enriched,
    abnormal_count: abnormal.length,
    critical_flag: criticalFlag,
    follow_up_cues: followUpCues.slice(0, 4),
    first_look_top4: smart.first_look_top4,
    organ_scorecards: smart.organ_scorecards,
    pattern_clusters: smart.pattern_clusters,
    lifestyle_recommendations: smart.lifestyle_recommendations,
    pre_draft_patient_message: smart.pre_draft_patient_message,
  };
}
