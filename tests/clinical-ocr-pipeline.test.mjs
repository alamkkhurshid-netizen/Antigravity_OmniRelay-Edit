import test from "node:test";
import assert from "node:assert/strict";
import {
  detectSaltAndAllergyWarnings,
  jaroWinklerSimilarity,
  matchIndianMedicines,
  phoneticDrugSkeleton,
} from "../lib/ocr/indian-drug-matcher.ts";
import { normalizeLabParameters } from "../lib/ocr/lab-normalizer.ts";

test("jaroWinklerSimilarity & phoneticDrugSkeleton match messy Indian cursive spellings", () => {
  const sim = jaroWinklerSimilarity("Augmntn 625", "Augmentin 625 Duo");
  assert.ok(sim > 0.78, `Expected similarity > 0.78, got ${sim}`);

  const skelA = phoneticDrugSkeleton("Seftriaxone");
  const skelB = phoneticDrugSkeleton("Ceftriaxone");
  assert.equal(skelA, skelB);

  const azA = phoneticDrugSkeleton("Azythrall 500");
  const azB = phoneticDrugSkeleton("Azithral 500");
  assert.equal(azA, azB);
});

test("detectSaltAndAllergyWarnings flags duplicate active salt and patient allergy", () => {
  const dup = detectSaltAndAllergyWarnings({
    medicineName: "Dolo 650",
    saltComposition: "Paracetamol (650mg)",
    activeSalts: ["Paracetamol (500mg)"],
    knownAllergies: ["Sulfa"],
  });
  assert.ok(dup.duplicateSaltWarning, "Should warn on duplicate Paracetamol salt");
  assert.equal(dup.allergyWarning, null);

  const allergy = detectSaltAndAllergyWarnings({
    medicineName: "Augmentin 625 Duo",
    saltComposition: "Amoxycillin (500mg) + Clavulanic Acid (125mg)",
    activeSalts: [],
    knownAllergies: ["Amoxycillin"],
  });
  assert.ok(allergy.allergyWarning, "Should warn on Amoxycillin allergy conflict");
});

test("matchIndianMedicines enforces human verification and prioritizes clinic formulary", async () => {
  const mockAdmin = {
    from() {
      return {
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        limit() {
          return Promise.resolve({
            data: [
              {
                medicine_name: "Augmentin 625 Duo Tablet",
                catalogue_snapshot: { generic_name: "Amoxycillin (500mg) + Clavulanic Acid (125mg)" },
              },
            ],
          });
        },
      };
    },
    rpc() {
      return Promise.resolve({
        data: [
          {
            id: 401,
            display_name: "Augmentin 625 Duo Tablet",
            generic_name: "Amoxycillin (500mg) + Clavulanic Acid (125mg)",
            dose_form_name: "Tablet",
            supplier_name: "GSK",
            sim: 0.71,
          },
        ],
      });
    },
  };

  const results = await matchIndianMedicines({
    admin: mockAdmin,
    organizationId: "00000000-0000-0000-0000-000000000001",
    rawMedicines: [
      {
        medicine_name: "Augmntn 625",
        candidate_spellings: ["Augmentin 625", "Augmntn 625"],
        salt_hint: "Amoxycillin Clavulanate",
        dosage: "1 tab",
        frequency: "1-0-1",
        meal_timing: "after_meal",
        confidence: 0.68,
      },
    ],
    activeSalts: ["Amoxycillin 500mg"],
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].medicine_name, "Augmentin 625 Duo Tablet");
  assert.equal(results[0].confirmed, false);
  assert.equal(results[0].needs_verification, true);
  assert.ok(results[0].duplicate_salt_warning);
  assert.deepEqual(results[0].schedule_times, ["08:30", "20:30"]);
});

test("normalizeLabParameters sorts abnormal/critical values first and computes historical trend deltas", () => {
  const result = normalizeLabParameters({
    rawParams: [
      { name: "Total Cholesterol", value: "172", unit: "mg/dL" },
      { name: "Glycosylated Hemoglobin (HbA1c)", value: "8.4", unit: "%" },
      { name: "Hemoglobin", value: "6.8", unit: "g/dL" },
      { name: "25-OH Vitamin D", value: "14", unit: "ng/mL" },
    ],
    priorLabSummary: {
      report_title: "Prior Lab",
      lab_name: null,
      report_date: null,
      summary_headline: "",
      clinician_digest: "",
      patient_takeaways: [],
      abnormal_count: 1,
      critical_flag: false,
      follow_up_cues: [],
      parameters: [
        {
          key: "hba1c",
          name: "HbA1c",
          value_numeric: 7.8,
          value_display: "7.8 %",
          unit: "%",
          reference_range: "< 5.7 %",
          status: "high",
          delta_from_previous: null,
          delta_direction: null,
          patient_note: null,
        },
      ],
    },
  });

  assert.equal(result.abnormal_count, 3);
  assert.equal(result.critical_flag, true);
  assert.equal(result.parameters[0].key, "hemoglobin");
  assert.equal(result.parameters[0].status, "critical");

  const hba1c = result.parameters.find((p) => p.key === "hba1c");
  assert.equal(hba1c?.status, "high");
  assert.equal(hba1c?.delta_direction, "up");
  assert.ok(hba1c?.delta_from_previous?.includes("+0.6"));
  assert.ok(result.clinician_digest.includes("3 abnormal:"));
});

test("normalizeLabParameters normalizes platelet scale and falls back safely on non-numeric flags", () => {
  const res = normalizeLabParameters({
    rawParams: [
      { name: "Platelet Count", value: "110000", unit: "/cumm" },
      { name: "Urine Sugar", value: "Trace", flag_hint: "high" },
    ],
  });

  const plt = res.parameters.find((p) => p.key === "platelets");
  assert.equal(plt?.value_numeric, 110);
  assert.equal(plt?.status, "low");

  const urine = res.parameters.find((p) => p.key === "urine_sugar");
  assert.equal(urine?.value_numeric, null);
  assert.equal(urine?.status, "high");
  assert.equal(res.abnormal_count, 2);
});
