export type OcrFilterMode = "magic_color" | "crisp_bw" | "original";

export type OcrNormalizedPoint = {
  x: number;
  y: number;
};

export type MedicineCandidateOption = {
  catalog_entry_id: number | null;
  display_name: string;
  generic_name: string | null;
  dose_form_name: string | null;
  supplier_name: string | null;
  match_score: number;
  source: "clinic_formulary" | "national_catalog" | "ai_raw";
};

export type ParsedMedicineItem = {
  id: string;
  medicine_name: string;
  candidate_spellings: string[];
  salt_hint: string | null;
  dosage: string;
  frequency: string;
  duration_days: number | null;
  meal_timing: "before_meal" | "after_meal" | "any";
  schedule_times: string[];
  confidence: number;
  needs_verification: boolean;
  catalog_match: string | null;
  catalog_entry_id: number | null;
  salt_composition: string | null;
  candidates: MedicineCandidateOption[];
  duplicate_salt_warning: string | null;
  allergy_warning: string | null;
  confirmed: boolean;
};

export type ParsedRxResult = {
  medicines: ParsedMedicineItem[];
  diagnosis_context: string | null;
  doctor_name: string | null;
  follow_up_days: number | null;
  advice: string | null;
  overall_confidence: number;
};

export type LabParameterStatus = "normal" | "low" | "high" | "critical";
export type LabSystemGroup = "kidney" | "blood" | "diabetes" | "lipids" | "liver" | "thyroid" | "other";
export type LabSeverityTier = "critical" | "attention" | "borderline" | "normal";

export type LabParameterItem = {
  key: string;
  name: string;
  value_numeric: number | null;
  value_display: string;
  unit: string;
  reference_range: string;
  status: LabParameterStatus;
  delta_from_previous: string | null;
  delta_direction: "up" | "down" | "same" | null;
  patient_note: string | null;
  system_group?: LabSystemGroup;
  severity_tier?: LabSeverityTier;
  pct_out_of_range?: number | null;
  intra_normal_delta_flag?: boolean;
  ref_low?: number | null;
  ref_high?: number | null;
  everyday_factors?: string | null;
};

export type LabFirstLookItem = {
  key: string;
  name: string;
  system_group: LabSystemGroup;
  value_display: string;
  severity_tier: LabSeverityTier;
  why: string;
};

export type LabOrganScorecard = {
  system_group: LabSystemGroup;
  label: string;
  status: "steady" | "slight" | "discuss";
  abnormal_count: number;
  total_count: number;
};

export type LabPatternCluster = {
  title: string;
  summary: string;
  supporting: string[];
  missing_expected_tests: string[];
};

export type ParsedLabResult = {
  report_title: string;
  lab_name: string | null;
  report_date: string | null;
  summary_headline: string;
  clinician_digest: string;
  patient_takeaways: string[];
  parameters: LabParameterItem[];
  abnormal_count: number;
  critical_flag: boolean;
  follow_up_cues: string[];
  first_look_top4?: LabFirstLookItem[];
  organ_scorecards?: LabOrganScorecard[];
  pattern_clusters?: LabPatternCluster[];
  lifestyle_recommendations?: string[];
  pre_draft_patient_message?: string;
};

export type ParsedDischargeSummary = {
  follow_up_instructions: string[];
  warning_signs: string[];
  follow_up_days: number | null;
};

export type ParsedDocumentSummary = {
  version: 1;
  kind: "prescription" | "lab_report" | "discharge_summary" | "imaging" | "referral" | "other";
  headline: string;
  clinician_digest: string;
  overall_confidence: number;
  provider: string;
  analyzed_at: string;
  follow_up_days: number | null;
  allergies_detected: string[];
  rx?: ParsedRxResult | null;
  lab?: ParsedLabResult | null;
  discharge?: ParsedDischargeSummary | null;
};

export type RawVisionRxItem = {
  medicine_name: string;
  candidate_spellings: string[];
  salt_hint?: string | null;
  dosage: string;
  frequency: string;
  duration_days?: number | null;
  meal_timing: "before_meal" | "after_meal" | "any";
  confidence: number;
};

export type RawVisionRxOutput = {
  medicines: RawVisionRxItem[];
  diagnosis_context: string | null;
  doctor_name: string | null;
  follow_up_days: number | null;
  advice: string | null;
  provider_used: string;
  escalated_to_pro: boolean;
};

export type RawVisionLabParam = {
  name: string;
  value: string;
  unit?: string | null;
  reference_range?: string | null;
  flag_hint?: string | null;
};

export type RawVisionDocumentOutput = {
  kind: "prescription" | "lab_report" | "discharge_summary" | "imaging" | "referral" | "other";
  report_title: string;
  lab_name: string | null;
  report_date: string | null;
  diagnosis_context: string | null;
  doctor_name: string | null;
  follow_up_days: number | null;
  allergies_detected: string[];
  follow_up_instructions: string[];
  warning_signs: string[];
  lab_parameters: RawVisionLabParam[];
  rx_medicines: RawVisionRxItem[];
  patient_takeaways: string[];
  confidence: number;
  provider_used: string;
};

export interface ClinicalOcrProvider {
  readonly id: string;
  extractPrescription(params: {
    base64Data: string;
    mimeType: string;
    hint?: string;
    escalateIfUnclear?: boolean;
  }): Promise<RawVisionRxOutput>;
  extractClinicalDocument(params: {
    base64Data: string;
    mimeType: string;
    documentTypeHint?: string;
    escalateIfUnclear?: boolean;
  }): Promise<RawVisionDocumentOutput>;
}
