export type ImmunizationProgram = "iap" | "uip" | "maternal";

export type ScheduleMilestone = {
  milestone_key: string;
  age_label: string;
  vaccine_name: string;
  dose_label: string;
  route: "IM" | "SC" | "ID" | "Oral" | "Nasal";
  recommended_site: string;
  due_date: string;
  status: "due" | "overdue";
  program: ImmunizationProgram;
};

type RuleDef = {
  key: string;
  ageLabel: string;
  offsetDays?: number;
  offsetWeeks?: number;
  offsetMonths?: number;
  offsetYears?: number;
  vaccines: Array<{
    name: string;
    doseLabel: string;
    route: "IM" | "SC" | "ID" | "Oral" | "Nasal";
    site: string;
    programs: Array<ImmunizationProgram>;
  }>;
};

const PEDIATRIC_RULES: RuleDef[] = [
  {
    key: "birth",
    ageLabel: "At Birth",
    offsetDays: 0,
    vaccines: [
      { name: "BCG", doseLabel: "Birth Dose", route: "ID", site: "Left Upper Arm", programs: ["iap", "uip"] },
      { name: "OPV-0", doseLabel: "Zero Dose", route: "Oral", site: "Oral", programs: ["iap", "uip"] },
      { name: "Hepatitis B", doseLabel: "Birth Dose (HepB-1)", route: "IM", site: "Anterolateral Thigh", programs: ["iap", "uip"] },
    ],
  },
  {
    key: "6w",
    ageLabel: "6 Weeks",
    offsetWeeks: 6,
    vaccines: [
      { name: "DTwP / DTaP + IPV + Hib", doseLabel: "Dose 1 (Hexavalent/Penta)", route: "IM", site: "Left Thigh", programs: ["iap", "uip"] },
      { name: "Rotavirus", doseLabel: "Dose 1", route: "Oral", site: "Oral", programs: ["iap", "uip"] },
      { name: "PCV (Pneumococcal)", doseLabel: "Dose 1", route: "IM", site: "Right Thigh", programs: ["iap", "uip"] },
    ],
  },
  {
    key: "10w",
    ageLabel: "10 Weeks",
    offsetWeeks: 10,
    vaccines: [
      { name: "DTwP / DTaP + IPV + Hib", doseLabel: "Dose 2 (Hexavalent/Penta)", route: "IM", site: "Left Thigh", programs: ["iap", "uip"] },
      { name: "Rotavirus", doseLabel: "Dose 2", route: "Oral", site: "Oral", programs: ["iap", "uip"] },
      { name: "PCV (Pneumococcal)", doseLabel: "Dose 2", route: "IM", site: "Right Thigh", programs: ["iap"] },
    ],
  },
  {
    key: "14w",
    ageLabel: "14 Weeks",
    offsetWeeks: 14,
    vaccines: [
      { name: "DTwP / DTaP + IPV + Hib", doseLabel: "Dose 3 (Hexavalent/Penta)", route: "IM", site: "Left Thigh", programs: ["iap", "uip"] },
      { name: "Rotavirus", doseLabel: "Dose 3", route: "Oral", site: "Oral", programs: ["iap", "uip"] },
      { name: "PCV (Pneumococcal)", doseLabel: "Dose 3", route: "IM", site: "Right Thigh", programs: ["iap", "uip"] },
    ],
  },
  {
    key: "6m",
    ageLabel: "6 Months",
    offsetMonths: 6,
    vaccines: [
      { name: "Influenza (IIV)", doseLabel: "Dose 1", route: "IM", site: "Anterolateral Thigh", programs: ["iap"] },
      { name: "Hepatitis B", doseLabel: "Dose 4 (Catch-up if needed)", route: "IM", site: "Anterolateral Thigh", programs: ["iap"] },
    ],
  },
  {
    key: "9m",
    ageLabel: "9 Months",
    offsetMonths: 9,
    vaccines: [
      { name: "MMR (Measles, Mumps, Rubella)", doseLabel: "MMR-1 / MR-1", route: "SC", site: "Right Upper Arm", programs: ["iap", "uip"] },
      { name: "Typhoid Conjugate (TCV)", doseLabel: "Single Primary Dose", route: "IM", site: "Anterolateral Thigh", programs: ["iap"] },
    ],
  },
  {
    key: "12m",
    ageLabel: "12 Months",
    offsetMonths: 12,
    vaccines: [
      { name: "Hepatitis A", doseLabel: "Dose 1", route: "IM", site: "Anterolateral Thigh", programs: ["iap"] },
      { name: "PCV (Pneumococcal)", doseLabel: "Booster", route: "IM", site: "Deltoid / Thigh", programs: ["iap", "uip"] },
    ],
  },
  {
    key: "15m",
    ageLabel: "15 Months",
    offsetMonths: 15,
    vaccines: [
      { name: "MMR (Measles, Mumps, Rubella)", doseLabel: "MMR-2", route: "SC", site: "Deltoid", programs: ["iap", "uip"] },
      { name: "Varicella (Chickenpox)", doseLabel: "Dose 1", route: "SC", site: "Deltoid", programs: ["iap"] },
    ],
  },
  {
    key: "18m",
    ageLabel: "18 Months",
    offsetMonths: 18,
    vaccines: [
      { name: "DTwP / DTaP + IPV + Hib", doseLabel: "Booster 1", route: "IM", site: "Deltoid / Thigh", programs: ["iap", "uip"] },
      { name: "Hepatitis A", doseLabel: "Dose 2", route: "IM", site: "Deltoid", programs: ["iap"] },
    ],
  },
  {
    key: "5y",
    ageLabel: "4 - 6 Years",
    offsetYears: 5,
    vaccines: [
      { name: "DTwP / DTaP + IPV", doseLabel: "Booster 2 (School Entry)", route: "IM", site: "Left Deltoid", programs: ["iap", "uip"] },
      { name: "Varicella (Chickenpox)", doseLabel: "Dose 2", route: "SC", site: "Right Deltoid", programs: ["iap"] },
    ],
  },
  {
    key: "10y",
    ageLabel: "10 - 12 Years",
    offsetYears: 10,
    vaccines: [
      { name: "Tdap / Td", doseLabel: "Adolescent Booster", route: "IM", site: "Left Deltoid", programs: ["iap", "uip"] },
      { name: "HPV (Cervical Cancer)", doseLabel: "Dose 1 (2-Dose Series)", route: "IM", site: "Right Deltoid", programs: ["iap"] },
    ],
  },
];

export const ADULT_VACCINE_PRESETS = [
  { name: "Influenza (Quadrivalent Flu)", doseLabel: "Annual Dose", route: "IM" as const, nextDays: 365 },
  { name: "Hepatitis B (Adult)", doseLabel: "Dose 1 / Booster", route: "IM" as const, nextDays: 30 },
  { name: "Tdap (Tetanus-Diphtheria-Pertussis)", doseLabel: "10-Yr Booster", route: "IM" as const, nextDays: null },
  { name: "HPV (9-Valent / Quadrivalent)", doseLabel: "Dose 1", route: "IM" as const, nextDays: 60 },
  { name: "Pneumococcal (PCV13 / PPSV23)", doseLabel: "Senior / Risk Dose", route: "IM" as const, nextDays: null },
  { name: "Typhoid Conjugate (Travel)", doseLabel: "Travel Dose", route: "IM" as const, nextDays: null },
  { name: "Meningococcal (Hajj / Umrah / Study)", doseLabel: "Travel Certificate Dose", route: "IM" as const, nextDays: null },
];

function computeOffsetDateIso(dob: Date, rule: RuleDef): string {
  const d = new Date(Date.UTC(dob.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate()));
  if (rule.offsetDays) d.setUTCDate(d.getUTCDate() + rule.offsetDays);
  if (rule.offsetWeeks) d.setUTCDate(d.getUTCDate() + rule.offsetWeeks * 7);
  if (rule.offsetMonths) d.setUTCMonth(d.getUTCMonth() + rule.offsetMonths);
  if (rule.offsetYears) d.setUTCFullYear(d.getUTCFullYear() + rule.offsetYears);
  return d.toISOString().slice(0, 10);
}

/**
 * Generates an Indian Pediatric IAP or Govt UIP immunization schedule from Date of Birth.
 */
export function generatePediatricSchedule(
  dobIso: string,
  program: ImmunizationProgram = "iap",
  referenceDate: Date = new Date()
): ScheduleMilestone[] {
  const cleanDob = String(dobIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) return [];
  const parsedDob = new Date(`${cleanDob}T00:00:00Z`);
  if (Number.isNaN(parsedDob.getTime())) return [];

  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);

  const milestones: ScheduleMilestone[] = [];
  for (const rule of PEDIATRIC_RULES) {
    const dueDate = computeOffsetDateIso(parsedDob, rule);
    const isOverdue = dueDate < todayKey;
    for (const v of rule.vaccines) {
      if (!v.programs.includes(program)) continue;
      milestones.push({
        milestone_key: `${program}_${rule.key}_${v.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 24)}`,
        age_label: rule.ageLabel,
        vaccine_name: v.name,
        dose_label: v.doseLabel,
        route: v.route,
        recommended_site: v.site,
        due_date: dueDate,
        status: isOverdue ? "overdue" : "due",
        program,
      });
    }
  }
  return milestones;
}

/**
 * Computes Expected Date of Delivery (EDD = LMP + 280 days) in YYYY-MM-DD.
 */
export function computeEddFromLmp(lmpIso: string): string | null {
  const cleanLmp = String(lmpIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanLmp)) return null;
  const parsed = new Date(`${cleanLmp}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setUTCDate(parsed.getUTCDate() + 280);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Generates lightweight Indian OB-GYN Maternal Immunization milestones from Last Menstrual Period (LMP).
 */
export function generateMaternalSchedule(
  lmpIso: string,
  priorTdDosesInLast3Yrs = 0,
  referenceDate: Date = new Date()
): ScheduleMilestone[] {
  const cleanLmp = String(lmpIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanLmp)) return [];
  const parsedLmp = new Date(`${cleanLmp}T00:00:00Z`);
  if (Number.isNaN(parsedLmp.getTime())) return [];

  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);

  const addWeeks = (weeks: number) => {
    const d = new Date(parsedLmp.getTime());
    d.setUTCDate(d.getUTCDate() + weeks * 7);
    return d.toISOString().slice(0, 10);
  };

  const candidates: Array<{
    key: string;
    ageLabel: string;
    name: string;
    doseLabel: string;
    dueDate: string;
  }> = [];

  if (priorTdDosesInLast3Yrs >= 2) {
    candidates.push({
      key: "td_booster",
      ageLabel: "Antenatal Early",
      name: "Td / TT Booster",
      doseLabel: "Single Maternal Booster",
      dueDate: addWeeks(12) < todayKey ? todayKey : addWeeks(12),
    });
  } else {
    const td1Due = addWeeks(12) < todayKey ? todayKey : addWeeks(12);
    const td2D = new Date(`${td1Due}T00:00:00Z`);
    td2D.setUTCDate(td2D.getUTCDate() + 28);
    candidates.push(
      {
        key: "td1",
        ageLabel: "1st ANC Visit (12w+)",
        name: "Td-1 (Tetanus-Diphtheria)",
        doseLabel: "Maternal Dose 1",
        dueDate: td1Due,
      },
      {
        key: "td2",
        ageLabel: "4 Weeks after Td-1",
        name: "Td-2 (Tetanus-Diphtheria)",
        doseLabel: "Maternal Dose 2",
        dueDate: td2D.toISOString().slice(0, 10),
      }
    );
  }

  candidates.push(
    {
      key: "flu",
      ageLabel: "2nd Trimester (20w)",
      name: "Influenza (Maternal IIV)",
      doseLabel: "Pregnancy Protection Dose",
      dueDate: addWeeks(20),
    },
    {
      key: "tdap",
      ageLabel: "27 - 36 Weeks",
      name: "Tdap (Acellular Pertussis)",
      doseLabel: "3rd Trimester Booster",
      dueDate: addWeeks(28),
    }
  );

  return candidates.map((c) => ({
    milestone_key: `maternal_${c.key}`,
    age_label: c.ageLabel,
    vaccine_name: c.name,
    dose_label: c.doseLabel,
    route: "IM" as const,
    recommended_site: "Left Deltoid",
    due_date: c.dueDate,
    status: c.dueDate < todayKey ? "overdue" : "due",
    program: "maternal" as const,
  }));
}

/**
 * Safely shifts a YYYY-MM-DD date string by deltaDays (supports positive doctor deferrals).
 */
export function shiftIsoDateByDays(dateIso: string, deltaDays: number): string | null {
  const clean = String(dateIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || !Number.isFinite(deltaDays)) return null;
  const d = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + Math.round(deltaDays));
  return d.toISOString().slice(0, 10);
}
