import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  MedicineCandidateOption,
  ParsedMedicineItem,
  RawVisionRxItem,
} from "./types";

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9.\s/+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function jaroWinklerSimilarity(rawA: string, rawB: string): number {
  const s1 = normalizeText(rawA);
  const s2 = normalizeText(rawB);
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const len1 = s1.length;
  const len2 = s2.length;
  const matchDistance = Math.max(0, Math.floor(Math.max(len1, len2) / 2) - 1);
  const s1Matches = new Array<boolean>(len1).fill(false);
  const s2Matches = new Array<boolean>(len2).fill(false);

  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, len2);
    for (let j = start; j < end; j++) {
      if (s2Matches[j] || s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < len1; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const m = matches;
  const jaro = (m / len1 + m / len2 + (m - transpositions / 2) / m) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, len1, len2); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Phonetic skeleton tailored to handwritten Indian pharmaceutical spellings
 * (e.g., Seftriaxone <-> Ceftriaxone, Azithral <-> Azythrall, Cefixime <-> Sefixim).
 */
export function phoneticDrugSkeleton(raw: string): string {
  return normalizeText(raw)
    .replace(/\b(tab|tablet|cap|capsule|syr|syrup|inj|drop|drops|gel|cream|oint|susp)\b/g, " ")
    .replace(/ph/g, "f")
    .replace(/ce/g, "se")
    .replace(/ci/g, "si")
    .replace(/cy/g, "si")
    .replace(/ch/g, "k")
    .replace(/[cq]/g, "k")
    .replace(/z/g, "s")
    .replace(/w/g, "v")
    .replace(/ae|oe/g, "e")
    .replace(/y/g, "i")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/(?<=[a-z])[aeiou](?=[a-z])/g, "")
    .replace(/\s+/g, "");
}

function extractStrengthTokens(raw: string): string[] {
  const matches = normalizeText(raw).match(/\b\d+(?:\.\d+)?(?:\s*(?:mg|mcg|g|ml|iu))?\b/g);
  return (matches ?? []).map((m) => m.replace(/\s+/g, "").replace(/(mg|mcg|g|ml|iu)$/i, ""));
}

export function defaultTimesForIndianRx(frequency: string, mealTiming: string): string[] {
  const f = frequency.toLowerCase();
  const isBefore = mealTiming === "before_meal";
  if (f.includes("1-1-1-1") || f.includes("qid")) {
    return ["07:30", "12:30", "17:30", "22:00"];
  }
  if (f.includes("1-1-1") || f.includes("tds") || f.includes("thrice")) {
    return isBefore ? ["07:30", "13:00", "19:30"] : ["08:30", "14:00", "20:30"];
  }
  if (f.includes("1-0-1") || f.includes("bd") || f.includes("twice")) {
    return isBefore ? ["07:30", "19:30"] : ["08:30", "20:30"];
  }
  if (f.includes("0-1-0") || f.includes("noon") || f.includes("afternoon")) {
    return isBefore ? ["12:30"] : ["13:30"];
  }
  if (f.includes("hs") || f.includes("night") || f.includes("0-0-1")) {
    return isBefore ? ["21:00"] : ["22:00"];
  }
  return isBefore ? ["07:30"] : ["08:30"];
}

function tokenizeSalts(rawSalt: string | null | undefined): string[] {
  if (!rawSalt) return [];
  return rawSalt
    .toLowerCase()
    .split(/[+,/&]| plus /i)
    .map((part) =>
      part
        .replace(/\([^)]*\)/g, "")
        .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%)\b/gi, "")
        .replace(/[^a-z\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((t) => t.length >= 4);
}

export function detectSaltAndAllergyWarnings(params: {
  medicineName: string;
  saltComposition: string | null;
  activeSalts: string[];
  knownAllergies: string[];
}): { duplicateSaltWarning: string | null; allergyWarning: string | null } {
  const candidateTokens = Array.from(
    new Set([
      ...tokenizeSalts(params.saltComposition),
      ...tokenizeSalts(params.medicineName),
    ])
  );

  let duplicateSaltWarning: string | null = null;
  for (const active of params.activeSalts) {
    const activeTokens = tokenizeSalts(active);
    const shared = candidateTokens.find((tok) =>
      activeTokens.some((a) => a === tok || jaroWinklerSimilarity(a, tok) >= 0.88)
    );
    if (shared) {
      duplicateSaltWarning = `Duplicate active salt detected (${shared}) matching an active medication.`;
      break;
    }
  }

  let allergyWarning: string | null = null;
  for (const allergy of params.knownAllergies) {
    const cleanAllergy = normalizeText(allergy);
    if (cleanAllergy.length < 3) continue;
    const hit = candidateTokens.find(
      (tok) => tok.includes(cleanAllergy) || cleanAllergy.includes(tok) || jaroWinklerSimilarity(tok, cleanAllergy) >= 0.86
    );
    if (hit) {
      allergyWarning = `Possible allergy conflict with noted sensitivity: "${allergy}".`;
      break;
    }
  }

  return { duplicateSaltWarning, allergyWarning };
}

function scoreCandidateMatch(
  queryVariants: string[],
  candidateName: string,
  genericName: string | null,
  pgTrgmSim: number,
  isClinicFormulary: boolean
): number {
  let best = 0;
  const candStrengths = extractStrengthTokens(`${candidateName} ${genericName ?? ""}`);

  for (const q of queryVariants) {
    const jw = Math.max(
      jaroWinklerSimilarity(q, candidateName),
      genericName ? jaroWinklerSimilarity(q, genericName) * 0.92 : 0
    );
    const skelQ = phoneticDrugSkeleton(q);
    const skelC = phoneticDrugSkeleton(candidateName);
    const skelScore = skelQ && skelC ? jaroWinklerSimilarity(skelQ, skelC) : 0;

    const qStrengths = extractStrengthTokens(q);
    const strengthBonus =
      qStrengths.length > 0 && qStrengths.some((s) => candStrengths.includes(s)) ? 0.1 : 0;
    const formularyBoost = isClinicFormulary ? 0.06 : 0;

    const combined = Math.min(
      0.99,
      0.38 * Math.max(pgTrgmSim, jw) + 0.42 * jw + 0.20 * skelScore + strengthBonus + formularyBoost
    );
    if (combined > best) best = combined;
  }
  return Number(best.toFixed(3));
}

export async function matchIndianMedicines(params: {
  admin?: SupabaseClient | null;
  organizationId?: string | null;
  rawMedicines: RawVisionRxItem[];
  activeSalts?: string[];
  knownAllergies?: string[];
}): Promise<ParsedMedicineItem[]> {
  const { admin, organizationId, rawMedicines, activeSalts = [], knownAllergies = [] } = params;
  const seenBatchSalts: string[] = [...activeSalts];

  // Fetch clinic's own recent formulary once (zero ML cost, per-clinic personalization)
  const clinicFormulary: Array<{
    medicine_name: string;
    generic_name: string | null;
    dose_form_name: string | null;
  }> = [];

  if (admin && organizationId) {
    const { data: recentItems } = await admin
      .from("prescription_items")
      .select("medicine_name, catalogue_snapshot, prescription:prescriptions!inner(organization_id)")
      .eq("prescription.organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(120);

    const seenNames = new Set<string>();
    for (const row of (recentItems ?? []) as Array<{
      medicine_name: string;
      catalogue_snapshot?: { generic_name?: string | null; dose_form_name?: string | null } | null;
    }>) {
      const k = row.medicine_name.trim().toLowerCase();
      if (!k || seenNames.has(k)) continue;
      seenNames.add(k);
      clinicFormulary.push({
        medicine_name: row.medicine_name.trim(),
        generic_name: row.catalogue_snapshot?.generic_name ?? null,
        dose_form_name: row.catalogue_snapshot?.dose_form_name ?? null,
      });
    }
  }

  const out: ParsedMedicineItem[] = [];

  for (const raw of rawMedicines.slice(0, 12)) {
    const primaryName = String(raw.medicine_name || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);
    if (!primaryName) continue;

    const queryVariants = Array.from(
      new Set([
        primaryName,
        ...(raw.candidate_spellings ?? []).map((s) => String(s || "").trim()).filter(Boolean),
        raw.salt_hint ? String(raw.salt_hint).trim() : "",
      ].filter((q) => q.length >= 2))
    ).slice(0, 4);

    const pool = new Map<string, MedicineCandidateOption>();

    // 1. Score clinic's own formulary
    for (const cf of clinicFormulary) {
      const score = scoreCandidateMatch(queryVariants, cf.medicine_name, cf.generic_name, 0, true);
      if (score >= 0.52) {
        pool.set(cf.medicine_name.toLowerCase(), {
          catalog_entry_id: null,
          display_name: cf.medicine_name,
          generic_name: cf.generic_name,
          dose_form_name: cf.dose_form_name,
          supplier_name: "Clinic Saved Formulary",
          match_score: score,
          source: "clinic_formulary",
        });
      }
    }

    // 2. Query pg_trgm search_fuzzy_medicines RPC for top candidate readings
    if (admin) {
      const rpcQueries = queryVariants.slice(0, 2);
      const rpcResults = await Promise.all(
        rpcQueries.map((q) =>
          admin.rpc("search_fuzzy_medicines", { p_query: q.slice(0, 60), p_limit: 5 })
        )
      );
      for (const r of rpcResults) {
        for (const row of (r.data ?? []) as Array<{
          id: number;
          display_name: string;
          generic_name: string | null;
          dose_form_name: string | null;
          supplier_name: string | null;
          sim: number;
        }>) {
          const score = scoreCandidateMatch(
            queryVariants,
            row.display_name,
            row.generic_name,
            Number(row.sim ?? 0),
            false
          );
          const key = row.display_name.toLowerCase();
          const prev = pool.get(key);
          if (!prev || score > prev.match_score) {
            pool.set(key, {
              catalog_entry_id: Number(row.id),
              display_name: row.display_name,
              generic_name: row.generic_name,
              dose_form_name: row.dose_form_name,
              supplier_name: row.supplier_name,
              match_score: score,
              source: "national_catalog",
            });
          }
        }
      }
    }

    const ranked = Array.from(pool.values())
      .sort((a, b) => b.match_score - a.match_score)
      .slice(0, 3);

    const topMatch = ranked[0] && ranked[0].match_score >= 0.7 ? ranked[0] : null;
    const freq = String(raw.frequency || "1-0-1").trim().slice(0, 40);
    const meal =
      raw.meal_timing === "before_meal" || raw.meal_timing === "after_meal"
        ? raw.meal_timing
        : "any";
    const aiConf = Math.min(1, Math.max(0, Number(raw.confidence ?? 0.5)));
    const effectiveConf = topMatch
      ? Number(Math.min(0.99, aiConf * 0.6 + topMatch.match_score * 0.4).toFixed(3))
      : Number((aiConf * 0.85).toFixed(3));

    const saltComp = topMatch?.generic_name || raw.salt_hint || null;
    const { duplicateSaltWarning, allergyWarning } = detectSaltAndAllergyWarnings({
      medicineName: topMatch?.display_name || primaryName,
      saltComposition: saltComp,
      activeSalts: seenBatchSalts,
      knownAllergies,
    });
    if (saltComp) seenBatchSalts.push(saltComp);

    out.push({
      id: crypto.randomUUID(),
      medicine_name: topMatch?.display_name || primaryName,
      candidate_spellings: queryVariants,
      salt_hint: raw.salt_hint ?? null,
      dosage: String(raw.dosage || "1 dose").trim().slice(0, 60),
      frequency: freq,
      duration_days:
        typeof raw.duration_days === "number" && raw.duration_days > 0 && raw.duration_days <= 365
          ? Math.round(raw.duration_days)
          : null,
      meal_timing: meal,
      schedule_times: defaultTimesForIndianRx(freq, meal),
      confidence: effectiveConf,
      needs_verification: true,
      catalog_match: topMatch?.display_name ?? null,
      catalog_entry_id: topMatch?.catalog_entry_id ?? null,
      salt_composition: saltComp,
      candidates: ranked,
      duplicate_salt_warning: duplicateSaltWarning,
      allergy_warning: allergyWarning,
      confirmed: false,
    });
  }

  return out;
}
