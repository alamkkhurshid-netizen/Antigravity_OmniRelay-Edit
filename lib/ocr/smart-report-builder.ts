import type {
  LabFirstLookItem,
  LabOrganScorecard,
  LabParameterItem,
  LabPatternCluster,
  LabSeverityTier,
  LabSystemGroup,
} from "./types";

const SYSTEM_META: Record<
  LabSystemGroup,
  { label: string; keywords: string[]; weight: number }
> = {
  kidney: {
    label: "Kidney Health",
    keywords: ["creatinine", "urea", "bun", "uric_acid", "egfr", "sodium", "potassium", "chloride"],
    weight: 4,
  },
  blood: {
    label: "Blood Counts",
    keywords: ["hemoglobin", "rbc", "wbc", "platelets", "hematocrit", "hct", "mcv", "rdw", "esr"],
    weight: 3,
  },
  diabetes: {
    label: "Sugar & Energy",
    keywords: ["hba1c", "fbs", "ppbs", "rbs", "glucose", "eag", "insulin"],
    weight: 3,
  },
  lipids: {
    label: "Heart & Lipids",
    keywords: ["triglycerides", "hdl", "ldl", "vldl", "cholesterol", "non_hdl"],
    weight: 2,
  },
  liver: {
    label: "Liver Health",
    keywords: ["sgot", "sgpt", "alp", "bilirubin", "albumin", "globulin", "ggt", "protein"],
    weight: 2,
  },
  thyroid: {
    label: "Thyroid",
    keywords: ["tsh", "t3", "t4", "ft3", "ft4"],
    weight: 2,
  },
  other: {
    label: "Other Markers",
    keywords: [],
    weight: 1,
  },
};

const EVERYDAY_FACTORS: Record<string, string> = {
  creatinine: "Hydration before the test, recent painkillers, or blood pressure shifts.",
  urea: "Hydration levels and daily protein intake.",
  hba1c: "Late dinners, festive sweets, or lower evening physical activity.",
  fbs: "Overnight fasting duration, sleep quality, or morning stress.",
  ppbs: "Meal portion size (rice/roti) and post-meal movement.",
  hemoglobin: "Iron or vitamin B12/folate stores and overall nutrition.",
  triglycerides: "Evening snacks, fried foods, or fasting hours before blood draw.",
  hdl: "Daily brisk walking and healthy fats (nuts, seeds) help support HDL.",
  sgot: "Recent viral illness, fatty meals, or certain medications.",
  sgpt: "Recent viral illness, fatty meals, or certain medications.",
  tsh: "Time of blood draw and consistent thyroid tablet timing.",
};

export function inferSystemGroup(key: string, name: string): LabSystemGroup {
  const hay = `${key} ${name}`.toLowerCase();
  for (const [group, meta] of Object.entries(SYSTEM_META) as Array<[LabSystemGroup, { keywords: string[] }]>) {
    if (group === "other") continue;
    if (meta.keywords.some((kw) => hay.includes(kw))) return group;
  }
  return "other";
}

export function computeSeverityTier(p: LabParameterItem): LabSeverityTier {
  if (p.status === "critical") return "critical";
  if (p.status === "high" || p.status === "low") {
    if ((p.pct_out_of_range ?? 0) >= 15) return "attention";
    return "borderline";
  }
  if (p.intra_normal_delta_flag) return "borderline";
  return "normal";
}

export function computePctOutOfRange(
  num: number | null,
  refLow?: number | null,
  refHigh?: number | null
): number | null {
  if (num === null) return null;
  if (typeof refHigh === "number" && refHigh > 0 && num > refHigh) {
    return Math.round(((num - refHigh) / refHigh) * 100);
  }
  if (typeof refLow === "number" && refLow > 0 && num < refLow) {
    return Math.round(((refLow - num) / refLow) * 100);
  }
  return 0;
}

export function buildSmartReportExtras(params: LabParameterItem[]) {
  const enriched = params.map((p) => {
    const sys = p.system_group ?? inferSystemGroup(p.key, p.name);
    const tier = p.severity_tier ?? computeSeverityTier(p);
    const factors = p.everyday_factors ?? EVERYDAY_FACTORS[p.key] ?? null;
    return { ...p, system_group: sys, severity_tier: tier, everyday_factors: factors };
  });

  // 1. Top-4 First Look (deterministic ranking)
  const tierScore: Record<LabSeverityTier, number> = {
    critical: 100,
    attention: 50,
    borderline: 20,
    normal: 0,
  };
  const candidates = enriched
    .filter((p) => p.severity_tier !== "normal")
    .map((p) => {
      const sysWeight = SYSTEM_META[p.system_group ?? "other"].weight * 8;
      const pct = Math.min(80, p.pct_out_of_range ?? 0);
      const deltaBonus = p.delta_from_previous ? 10 : 0;
      const score = tierScore[p.severity_tier ?? "normal"] + sysWeight + pct + deltaBonus;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const first_look_top4: LabFirstLookItem[] = candidates.map(({ p }, idx) => {
    const pctText = p.pct_out_of_range ? `${p.pct_out_of_range}% outside reference` : "outside reference";
    const deltaText = p.delta_from_previous ? ` (${p.delta_from_previous})` : "";
    return {
      key: p.key,
      name: p.name,
      system_group: p.system_group ?? "other",
      value_display: p.value_display,
      severity_tier: p.severity_tier ?? "attention",
      why: `Why #${idx + 1}: ${pctText}${deltaText} — prioritized for ${SYSTEM_META[p.system_group ?? "other"].label.toLowerCase()} review.`,
    };
  });

  // 2. Organ Scorecards (for Patient Care Pass)
  const byGroup = new Map<LabSystemGroup, typeof enriched>();
  for (const p of enriched) {
    const g = p.system_group ?? "other";
    const arr = byGroup.get(g) ?? [];
    arr.push(p);
    byGroup.set(g, arr);
  }
  const organ_scorecards: LabOrganScorecard[] = Array.from(byGroup.entries()).map(([group, items]) => {
    const hasCrit = items.some((i) => i.severity_tier === "critical");
    const abnCount = items.filter((i) => i.severity_tier !== "normal").length;
    const status = hasCrit ? "discuss" : abnCount > 0 ? "slight" : "steady";
    return {
      system_group: group,
      label: SYSTEM_META[group].label,
      status,
      abnormal_count: abnCount,
      total_count: items.length,
    };
  });

  // 3. AI-Suggested Pattern Clusters (clinical correlation aids)
  const pattern_clusters: LabPatternCluster[] = [];
  const hasKidneyAbn = enriched.some(
    (p) =>
      p.system_group === "kidney" &&
      p.severity_tier !== "normal" &&
      !(p.status === "low" && ["creatinine", "urea", "bun"].includes(p.key))
  );
  const hasHbLow = enriched.some(
    (p) => p.key === "hemoglobin" && p.status === "low" && p.severity_tier !== "normal"
  );
  const hasSugarAbn = enriched.some(
    (p) => p.system_group === "diabetes" && p.severity_tier !== "normal"
  );
  const hasSugarHigh = enriched.some(
    (p) => p.system_group === "diabetes" && p.status === "high" && p.severity_tier !== "normal"
  );
  const hasLipidAbn = enriched.some(
    (p) => p.system_group === "lipids" && p.severity_tier !== "normal"
  );
  const hasLipidHigh = enriched.some(
    (p) =>
      p.system_group === "lipids" &&
      p.severity_tier !== "normal" &&
      (p.status === "high" || p.key.includes("hdl"))
  );

  if (hasKidneyAbn && (hasHbLow || hasSugarAbn)) {
    const supporting = enriched
      .filter((p) => (p.system_group === "kidney" || p.key === "hemoglobin" || p.key === "hba1c") && p.severity_tier !== "normal")
      .map((p) => `${p.name} ${p.value_display}`);
    pattern_clusters.push({
      title: "Kidney + blood/sugar pattern — needs clinical correlation",
      summary: "Kidney markers alongside haemoglobin or HbA1c changes are best evaluated together before adjusting any dose.",
      supporting: supporting.slice(0, 5),
      missing_expected_tests: ["Urine routine & microscopy", "eGFR", "Iron studies"],
    });
  }
  if (hasLipidAbn && hasSugarAbn) {
    const supporting = enriched
      .filter((p) => (p.system_group === "lipids" || p.system_group === "diabetes") && p.severity_tier !== "normal")
      .map((p) => `${p.name} ${p.value_display}`);
    pattern_clusters.push({
      title: "Metabolic pattern — lipids & sugar together",
      summary: "Triglycerides/HDL and glucose markers often move together with evening diet and activity patterns.",
      supporting: supporting.slice(0, 5),
      missing_expected_tests: ["Repeat fasting lipid profile"],
    });
  }

  // 4. Calm Indian Lifestyle Tips (max 3, zero diagnosis, zero medication advice)
  const tips: string[] = [];
  if (hasSugarHigh || hasLipidHigh) {
    tips.push("Walk 15 minutes after dinner to help steady post-meal sugar and triglycerides.");
    tips.push("Pair rice or roti with extra dal, paneer, or green sabzi this week.");
  }
  if (hasKidneyAbn) {
    tips.push("Drink water steadily as advised and avoid taking over-the-counter painkillers before doctor review.");
  }
  if (hasHbLow && tips.length < 3) {
    tips.push("Include iron-rich home foods (palak, chana, dates, lemon) and discuss with your doctor.");
  }
  if (tips.length === 0) {
    tips.push("Keep up your regular sleep, daily 20-minute walk, and steady water intake.");
  }

  // 5. Short 2-4 line Doctor-Voiced Pre-Draft Message
  const topNames = first_look_top4.slice(0, 2).map((x) => `${x.name} (${x.value_display})`).join(" and ");
  const pre_draft_patient_message =
    first_look_top4.length === 0
      ? "I reviewed your latest lab report — all checked markers look steady. Continue your routine habits and current plan; message here anytime if you have questions."
      : `I reviewed your latest report. ${topNames} need a quick look together. Please don't change any medicines on your own — book a short review visit this week so we can go through it calmly.`;

  return {
    enriched,
    first_look_top4,
    organ_scorecards,
    pattern_clusters,
    lifestyle_recommendations: tips.slice(0, 3),
    pre_draft_patient_message,
  };
}
