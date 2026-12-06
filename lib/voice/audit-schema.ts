import { z } from "zod";

function stripUnsafeText(input: string, maxLen: number): string {
  return input
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

const CleanString = (maxLen: number) =>
  z.string().transform((val) => stripUnsafeText(val, maxLen)).refine((v) => v.length > 0, "Must not be empty");

export const CustomFaqItemSchema = z
  .object({
    question: CleanString(200),
    answer: CleanString(500),
    category: CleanString(60).optional(),
  })
  .strict();

export const DiagnosticPrepItemSchema = z
  .object({
    test_name: CleanString(120),
    prep_instructions: CleanString(400),
    home_collection_available: z.boolean().optional(),
    home_collection_fee_inr: z.number().min(0).max(50000).optional(),
  })
  .strict();

export const SalesPackagePatchSchema = z
  .object({
    name: CleanString(120),
    price_inr: z.number().min(0).max(500000),
    description: CleanString(300),
  })
  .strict();

export const VoicePatchSchema = z
  .object({
    custom_faqs: z.array(CustomFaqItemSchema).max(20).optional(),
    doctor_aliases: z.record(CleanString(80), z.array(CleanString(80)).max(10)).optional(),
    diagnostic_prep_rules: z.array(DiagnosticPrepItemSchema).max(20).optional(),
    greeting_message: CleanString(300).optional(),
    followup_language_mode: z.enum(["auto_location", "english_only", "hindi_first", "bengali_first", "multilingual"]).optional(),
    sales_packages: z.array(SalesPackagePatchSchema).max(15).optional(),
  })
  .strict();

export type ValidVoicePatch = z.infer<typeof VoicePatchSchema>;

export function sanitizeAuditPatch(rawPatch: unknown): ValidVoicePatch {
  return VoicePatchSchema.parse(rawPatch);
}

/**
 * Merges a validated Track 2 audit patch into existing `_persona_settings`
 * and captures exact `previousSnapshot` keys for deterministic 1-click rollback.
 */
export function applyPatchToPersonaSettings(
  currentSettings: Record<string, any> | null | undefined,
  patch: ValidVoicePatch
): { nextSettings: Record<string, any>; previousSnapshot: Record<string, any> } {
  const base = { ...(currentSettings || {}) };
  const previousSnapshot: Record<string, any> = {};
  const nextSettings: Record<string, any> = { ...base };

  const captureKey = (key: string) => {
    previousSnapshot[key] = Object.prototype.hasOwnProperty.call(base, key) ? base[key] : "__OMNI_UNSET__";
  };

  if (patch.custom_faqs) {
    captureKey("custom_faqs");
    const existing = Array.isArray(base.custom_faqs) ? [...base.custom_faqs] : [];
    const seen = new Set(existing.map((f: any) => String(f?.question || "").toLowerCase()));
    for (const item of patch.custom_faqs) {
      if (!seen.has(item.question.toLowerCase())) {
        existing.push(item);
        seen.add(item.question.toLowerCase());
      }
    }
    nextSettings.custom_faqs = existing.slice(0, 50);
  }

  if (patch.doctor_aliases) {
    captureKey("doctor_aliases");
    const existingAliases = typeof base.doctor_aliases === "object" && base.doctor_aliases ? { ...base.doctor_aliases } : {};
    for (const [doc, aliases] of Object.entries(patch.doctor_aliases)) {
      const merged = Array.from(new Set([...(Array.isArray(existingAliases[doc]) ? existingAliases[doc] : []), ...aliases]));
      existingAliases[doc] = merged.slice(0, 15);
    }
    nextSettings.doctor_aliases = existingAliases;
  }

  if (patch.diagnostic_prep_rules) {
    captureKey("diagnostic_prep_rules");
    const existingRules = Array.isArray(base.diagnostic_prep_rules) ? [...base.diagnostic_prep_rules] : [];
    const seenTests = new Set(existingRules.map((r: any) => String(r?.test_name || "").toLowerCase()));
    for (const item of patch.diagnostic_prep_rules) {
      if (!seenTests.has(item.test_name.toLowerCase())) {
        existingRules.push(item);
        seenTests.add(item.test_name.toLowerCase());
      }
    }
    nextSettings.diagnostic_prep_rules = existingRules.slice(0, 50);
  }

  if (patch.greeting_message) {
    captureKey("greeting_message");
    nextSettings.greeting_message = patch.greeting_message;
  }

  if (patch.followup_language_mode) {
    captureKey("followup_language_mode");
    nextSettings.followup_language_mode = patch.followup_language_mode;
  }

  if (patch.sales_packages) {
    captureKey("sales_packages");
    nextSettings.sales_packages = patch.sales_packages;
  }

  return { nextSettings, previousSnapshot };
}

/**
 * Restores `_persona_settings` using `previousSnapshot` saved prior to patch application.
 */
export function rollbackPersonaSettings(
  currentSettings: Record<string, any> | null | undefined,
  previousSnapshot: Record<string, any> | null | undefined
): Record<string, any> {
  const next = { ...(currentSettings || {}) };
  if (!previousSnapshot) return next;
  for (const [key, prevVal] of Object.entries(previousSnapshot)) {
    if (prevVal === "__OMNI_UNSET__") {
      delete next[key];
    } else {
      next[key] = prevVal;
    }
  }
  return next;
}
