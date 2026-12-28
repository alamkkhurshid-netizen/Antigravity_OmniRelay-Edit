/**
 * Shared symptom-to-specialty triage and Branch QR payload extractor
 * for WhatsApp Booking Concierge.
 */

export interface BranchLike {
  id: string;
  name: string;
  location_type?: string | null;
  address?: unknown;
}

export interface DepartmentLike {
  id: string;
  name: string;
  description?: string | null;
}

const SYMPTOM_MAP: Array<{ patterns: RegExp[]; deptKeywords: RegExp[]; emergency?: boolean }> = [
  {
    patterns: [/\b(chest pain|heart attack|severe breath|unconscious|stroke|paralysis|heavy bleeding|seizure)\b/i],
    deptKeywords: [/cardio|emergency|general medicine/i],
    emergency: true,
  },
  {
    patterns: [/\b(child|kid|baby|infant|toddler|baccha|pediatric|paediatric|vaccination|newborn)\b/i],
    deptKeywords: [/pediatric|paediatric|neonat|child/i],
  },
  {
    patterns: [/\b(ear|nose|throat|sinus|tonsil|hearing|vertigo|gala|kan)\b/i],
    deptKeywords: [/ent|otolaryng/i],
  },
  {
    patterns: [/\b(skin|rash|acne|pimple|allergy|itch|eczema|hair fall|dandruff|fungal|derma)\b/i],
    deptKeywords: [/dermat/i],
  },
  {
    patterns: [/\b(tooth|teeth|gum|cavity|root canal|braces|dental|wisdom tooth|dant)\b/i],
    deptKeywords: [/dent/i],
  },
  {
    patterns: [/\b(heart|palpitation|bp|blood pressure|hypertension|cardiac|ecg|echo|cholest)\b/i],
    deptKeywords: [/cardio/i],
  },
  {
    patterns: [/\b(bone|joint|knee|back pain|spine|fracture|arthritis|shoulder|neck pain|ortho)\b/i],
    deptKeywords: [/ortho/i],
  },
  {
    patterns: [/\b(eye|vision|blurry|cataract|glasses|itchy eye|red eye|ophthalm)\b/i],
    deptKeywords: [/ophthalm|eye/i],
  },
  {
    patterns: [/\b(pregnan|period|pcos|gynae|gyne|fertility|ivf|delivery|ultrasound|maternity|women)\b/i],
    deptKeywords: [/obstet|gyne|gyn|fertilit|ivf/i],
  },
  {
    patterns: [/\b(stomach|acidity|gas|gastric|liver|ulcer|constipation|diarrhea|vomit|abdom|gastro)\b/i],
    deptKeywords: [/gastro|general medicine/i],
  },
  {
    patterns: [/\b(kidney|urine|stone|renal|prostate|urolog|nephro|dialysis)\b/i],
    deptKeywords: [/nephro|urol/i],
  },
  {
    patterns: [/\b(fever|cold|cough|flu|headache|weakness|thyroid|sugar|diabetes|checkup|bukhar)\b/i],
    deptKeywords: [/general medicine|internal|physician/i],
  },
];

export function extractBranchQrTrigger(
  inboundText: string,
  branches: BranchLike[]
): BranchLike | null {
  const clean = String(inboundText || "").trim();
  if (!clean || !branches.length) return null;

  // Match explicit UUID tag like "[QR:<uuid>]" or "branch:<uuid>"
  const uuidMatch = clean.match(/\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i);
  if (uuidMatch) {
    const byId = branches.find((b) => b.id.toLowerCase() === uuidMatch[1].toLowerCase());
    if (byId) return byId;
  }

  const lower = clean.toLowerCase();

  // Pass 1: Full branch name match across all branches
  for (const branch of branches) {
    const bName = String(branch.name || "").trim().toLowerCase();
    if (bName && lower.includes(bName)) return branch;
  }

  // Pass 2: Unique suffix/campus token match (e.g. "Panihati" in "Cure Clinic - Panihati")
  for (const branch of branches) {
    const bName = String(branch.name || "").trim().toLowerCase();
    if (!bName) continue;
    const parts = bName.split(/[-–,/]/).map((s) => s.trim()).filter((s) => s.length >= 4);
    const tailParts = parts.length > 1 ? parts.slice(1) : parts;
    for (const part of tailParts) {
      if (new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(clean)) {
        return branch;
      }
    }
  }
  return null;
}

export function detectSymptomDepartment(
  inboundText: string,
  departments: DepartmentLike[]
): { department: DepartmentLike; emergency: boolean } | null {
  const text = String(inboundText || "").trim();
  if (text.length < 3 || /^\d+$/.test(text) || !departments.length) return null;

  // Direct department name match first
  const lower = text.toLowerCase();
  for (const dept of departments) {
    const dName = String(dept.name || "").toLowerCase();
    if (dName && lower.includes(dName)) {
      return { department: dept, emergency: false };
    }
  }

  for (const rule of SYMPTOM_MAP) {
    if (rule.patterns.some((re) => re.test(text))) {
      for (const dk of rule.deptKeywords) {
        const match = departments.find((d) => dk.test(d.name || ""));
        if (match) {
          return { department: match, emergency: Boolean(rule.emergency) };
        }
      }
    }
  }

  return null;
}
