import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Task 1: Voice Audit Migration & Patch Schema Validator", async () => {
  const {
    sanitizeAuditPatch,
    applyPatchToPersonaSettings,
    rollbackPersonaSettings,
  } = await import("../lib/voice/audit-schema.ts");

  const migrationSql = readFileSync(
    new URL("../supabase/migrations/20261206010000_synthycon_voice_audit_loop.sql", import.meta.url),
    "utf8"
  );

  // Migration covers all 5 required tables + RLS
  for (const tbl of [
    "voice_audit_runs",
    "voice_clinic_weekly_audits",
    "voice_audit_suggestions",
    "voice_audit_global_proposals",
    "platform_voice_rules",
  ]) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}`), `Missing ${tbl}`);
    assert.match(migrationSql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`), `Missing RLS on ${tbl}`);
  }

  // Valid patch accepted & HTML stripped
  const clean = sanitizeAuditPatch({
    custom_faqs: [
      { question: "<b>Home blood collection?</b>", answer: "Yes, 6 AM - 11 AM daily for Rs 150.", category: "diagnostics" },
    ],
    doctor_aliases: { "Dr. Chatterjee": ["Dr. Chatterji", "Chatterjee Sir"] },
    diagnostic_prep_rules: [
      {
        test_name: "Lipid Profile",
        prep_instructions: "10-12 hours overnight fasting required.",
        home_collection_available: true,
        home_collection_fee_inr: 150,
      },
    ],
    greeting_message: "Namaste! Welcome to City Clinic.",
  });

  assert.equal(clean.custom_faqs?.[0]?.question, "Home blood collection?");
  assert.equal(clean.diagnostic_prep_rules?.[0]?.home_collection_fee_inr, 150);

  // Unknown or dangerous keys rejected
  assert.throws(() =>
    sanitizeAuditPatch({
      custom_faqs: [],
      evil_exec: "rm -rf /",
    })
  );

  // Apply & Rollback preserve unrelated _persona_settings fields
  const originalSettings = {
    bot_name: "Maya",
    clinic_city: "Kolkata",
    custom_faqs: [{ question: "Parking?", answer: "Basement parking available." }],
  };
  const { nextSettings, previousSnapshot } = applyPatchToPersonaSettings(originalSettings, clean);

  assert.equal(nextSettings.bot_name, "Maya");
  assert.equal(nextSettings.clinic_city, "Kolkata");
  assert.equal(nextSettings.custom_faqs.length, 2);
  assert.equal(nextSettings.greeting_message, "Namaste! Welcome to City Clinic.");

  const restored = rollbackPersonaSettings(nextSettings, previousSnapshot);
  assert.deepEqual(restored.custom_faqs, originalSettings.custom_faqs);
  assert.equal(restored.greeting_message, undefined);
  assert.equal(restored.bot_name, "Maya");
});
