# Clinical OCR, Messy Rx Decoder & Lab Report Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a zero-extra-infrastructure clinical OCR & report intelligence pipeline across both the Patient Portal and Clinic CRM / Visiting Doctor hubs—decoding messy handwritten Indian prescriptions with mandatory human confirmation, auto-summarizing diagnostic/lab PDFs & photos with out-of-range flags and historical trends, extracting follow-up/discharge hooks, and isolating vendor inference behind a swappable provider adapter.

**Architecture:** CamScanner-grade browser canvas preprocessing (`4-corner perspective flatten`, `rotate`, shadow-removal `Magic Clean` illumination division, and `Crisp B&W Ink`) eliminates server image-processing load. A two-tier `GeminiClinicalOcrProvider` (`Flash` temperature `0` -> selective `Pro` escalation only when `confidence < 0.72` or zero drug match, reading both photos and native `application/pdf`) feeds deterministic PostgreSQL `pg_trgm` + clinic formulary + Jaro-Winkler/phonetic drug matching (`medicine_catalog_entries` + `prescription_items`) and Indian diagnostic reference-range normalization. Results are parsed **once** and cached as `parsed_summary` JSON on `patient_documents`, with a `ClinicalOcrProvider` adapter interface ready for future self-hosted GPU VLM swap via env config (`OCR_PROVIDER_MODE`).

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, HTML5 Canvas (browser preprocessing), Gemini Flash/Pro REST (`fetchWithGeminiFallback`), Supabase PostgreSQL (`pg_trgm` GIN trigram index + RLS), Cloudflare R2 (`lib/storage/clinical-vault.ts`), Node native test runner (`node --test`).

## Global Constraints

- **$0 Extra Infrastructure:** Zero external Python/GPU/Docker servers or paid OCR SaaS—runs strictly on Browser + Vercel Next.js + Supabase PostgreSQL + Cloudflare R2 + existing Vision API keys.
- **Mandatory Human Confirmation:** No scanned medication may auto-activate a reminder or enter a clinic prescription record without explicit per-medicine user confirmation (`verified_by_human = true`).
- **Parse Once, Cache Forever:** Structured OCR output (`parsed_summary`) is stored once on `public.patient_documents` so Patient Portal, Clinic CRM, and Visiting Doctor Inbox never re-run AI inference on view.
- **Multi-Tenant Security:** Clinic/CRM endpoints must enforce `requireClinicMember("member")`; Patient endpoints must enforce `verifyPatientPortalSession(request, admin, new Set(["records", "all"]))`; Visiting Doctors only access `network_doctor_id = myDoc.id` inside active `doctor_clinic_links`.
- **Clean Swappability:** All Vision/LLM calls go through `ClinicalOcrProvider` in `lib/ocr/provider.ts` (`gemini` default, `external_vlm` env hook for future scaling).

## Review Focus

- **Incomplete / illegible cursive scan:** An unreadable blue-pen prescription where confidence < `0.72` must escalate cleanly to Pro reasoning and present `needs_verification: true` with top 3 catalog options, never blocking upload or fabricating an unverified reminder.
- **Digital vs scanned multi-page lab PDF:** Both native text PDFs and image-based scanned PDFs from Indian labs (HbA1c, CBC, Lipid, LFT, KFT, Thyroid) must parse tables cleanly with exact units and reference status (`normal` / `low` / `high` / `critical`).
- **Duplicate salt & allergy collision:** Scanning Brand B (same salt as active Rx Brand A, e.g., two Paracetamol/Pantoprazole brands) or matching a patient-noted allergy must emit a visible warning badge before confirmation.
- **Repeated viewing & concurrent clicks:** Opening the same lab report 10 times across Patient Portal, CRM, and Doctor Inbox must serve cached `parsed_summary` with `0` extra Gemini calls, while re-analyzing respects an in-progress guard.
- **Bypassed confirmation payload:** Calling `POST /api/patient/confirm-scanned-medicines` or CRM Rx import with `confirmed !== true` on any medicine item must reject or skip unconfirmed rows cleanly (`400`).

---

### Task 1: Database Migration for Cached OCR Summaries & Fuzzy Indian Drug RPC

**Files:**
- Create: `C:\tmp\wt-preview\supabase\migrations\20261224100000_clinical_ocr_and_report_intelligence.sql`
- Verify against: `C:\tmp\wt-preview\supabase\migrations\00000000000000_initial_schema.sql`

**Interfaces:**
- Produces SQL columns on `public.patient_documents`: `ocr_status text`, `ocr_provider text`, `ocr_confidence numeric(4,3)`, `parsed_summary jsonb`, `abnormal_count integer`, `critical_flag boolean`, `parsed_at timestamptz`
- Produces SQL columns on `public.medicine_reminders`: `verified_by_human boolean`, `source_document_id uuid`, `salt_composition text`
- Produces SQL RPC: `public.search_fuzzy_medicines(p_query text, p_limit integer DEFAULT 6)` returning `(id bigint, display_name text, generic_name text, dose_form_name text, sim real)`

- [ ] **Step 1: Inspect existing `medicine_catalog_entries` & `search_active_medicines` definitions**

Confirm `pg_trgm` schema (`extensions`) and exact column types in `00000000000000_initial_schema.sql` (`id bigint`, `search_text text`, `status text`).

- [ ] **Step 2: Write migration `20261224100000_clinical_ocr_and_report_intelligence.sql`**

Add columns safely with `IF NOT EXISTS` and `CHECK` constraints (`ocr_status in ('none','processing','completed','failed')`), create index `idx_patient_documents_critical_unreviewed` on `(organization_id, critical_flag, reviewed_at)`, add `search_fuzzy_medicines(p_query text, p_limit integer default 6)` with `SET search_path TO public, extensions` querying `medicine_catalog_entries` using `extensions.similarity(entry.search_text, v_query) >= 0.20` ordered descending, and grant `EXECUTE` appropriately to `authenticated` and `service_role`.

- [ ] **Step 3: Validate SQL migration safety**

Run: `node scripts/ci-validate-migrations.mjs`
Expected: `0` validation errors on the new migration file.

---

### Task 2: Browser Image Preprocessing, Cropper & OCR Provider Types

**Files:**
- Create: `C:\tmp\wt-preview\lib\ocr\types.ts`
- Create: `C:\tmp\wt-preview\lib\ocr\preprocess-client.ts`
- Create: `C:\tmp\wt-preview\components\ocr\clinical-scan-cropper.tsx`
- Modify: `C:\tmp\wt-preview\lib\patient\compress-image.ts`

**Interfaces:**
- Produces `lib/ocr/types.ts`: `ParsedMedicineItem`, `ParsedRxResult`, `LabParameterItem`, `ParsedLabResult`, `ParsedDocumentSummary` (`kind: "prescription" | "lab_report" | "discharge_summary" | "other"`, `headline`, `follow_up_days`, `allergies_detected`, `rx`, `lab`)
- Produces `lib/ocr/preprocess-client.ts`: `prepareClinicalScanImage(file: File, options?: { crop?: { x: number; y: number; width: number; height: number }; corners?: [Point, Point, Point, Point]; rotateDeg?: 0 | 90 | 180 | 270; filterMode?: "magic_color" | "crisp_bw" | "original"; maxDim?: number }): Promise<{ file: File; base64: string; mimeType: string }>`
- Produces `components/ocr/clinical-scan-cropper.tsx`: `<ClinicalScanCropper file={File} mode="rx" | "lab" onCancel={...} onReady={({ file, base64, mimeType }) => ...} />`

- [ ] **Step 1: Define strict TypeScript contracts in `lib/ocr/types.ts`**

Define `ParsedMedicineItem`, `ParsedRxResult`, `LabParameterItem`, `ParsedLabResult`, `ParsedDocumentSummary`, and `ClinicalOcrProvider` interface cleanly without `any`.

- [ ] **Step 2: Implement CamScanner-style browser pipeline in `lib/ocr/preprocess-client.ts`**

Apply optional rotation, 4-corner perspective warp (bilinear/homography transform on Canvas to flatten tilted paper sheets) or normalized crop rectangle, resize (`maxDim = 1800`), and implement three open-math document filters on `ImageData`:
1. **`magic_color` (default for Rx/Lab):** Estimate uneven paper lighting / hand shadows via a fast downsampled box-blurred background luminance map (`blurRadius ~24px`), divide pixel luminance by background (`out = clamp(255 * src / bg)`) to turn shadowed/yellowish paper pure white while preserving blue/black pen ink and colored hospital stamps, followed by mild sharpening.
2. **`crisp_bw` (high-contrast grayscale ink):** Divide out lighting shadows, convert to grayscale, and stretch ink contrast cleanly (`(lum - 128) * 1.55 + 128`) for faint pencil/carbon prescriptions.
3. **`original`:** Color pass without enhancement (optional). Leave `application/pdf` untouched.

- [ ] **Step 3: Build interactive `ClinicalScanCropper` modal component**

Render a fast document-scanner UI with draggable 4-corner / edge crop handles, `Rotate 90°`, one-tap filter pills (`Magic Clean`, `Crisp B&W`, `Original`), live instant preview on canvas, and `Scan Now` CTA.

---

### Task 3: Indian Drug Fuzzy Matcher, Salt Collision Guard & Lab Normalizer

**Files:**
- Create: `C:\tmp\wt-preview\lib\ocr\indian-drug-matcher.ts`
- Create: `C:\tmp\wt-preview\lib\ocr\lab-normalizer.ts`
- Test: `C:\tmp\wt-preview\tests\clinical-ocr-pipeline.test.mjs`

**Interfaces:**
- Consumes: `lib/ocr/types.ts`, Supabase `search_fuzzy_medicines` RPC, `prescription_items`
- Produces `lib/ocr/indian-drug-matcher.ts`:
  - `jaroWinklerSimilarity(a: string, b: string): number`
  - `phoneticDrugSkeleton(name: string): string`
  - `matchIndianMedicines({ admin, organizationId, candidates, activeSalts, knownAllergies }): Promise<MatchedMedicineCandidates>`
- Produces `lib/ocr/lab-normalizer.ts`:
  - `normalizeLabParameters(rawParams: RawLabInput[], priorLabSummary?: ParsedLabResult | null): { parameters: LabParameterItem[]; abnormalCount: number; criticalFlag: boolean; clinicianDigest: string; takeaways: string[] }`

- [ ] **Step 1: Write failing unit tests in `tests/clinical-ocr-pipeline.test.mjs`**

Assert:
1. `jaroWinklerSimilarity("Augmntn 625", "Augmentin 625 Duo") > 0.78` and `phoneticDrugSkeleton("Seftriaxone") === phoneticDrugSkeleton("Ceftriaxone")`.
2. Duplicate active salt (`Amoxycillin`) and allergy match (`Penicillin` / `Amoxycillin`) both emit structured warnings.
3. `normalizeLabParameters` flags `HbA1c = 8.4` (`High`), `Hemoglobin = 6.2` (`Critical` Low), computes `delta_from_previous` against prior `7.8` (`+0.6`), and outputs concise 1-line `clinicianDigest`.

- [ ] **Step 2: Run test to verify failure before implementation**

Run: `node --test tests/clinical-ocr-pipeline.test.mjs`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `lib/ocr/indian-drug-matcher.ts` and `lib/ocr/lab-normalizer.ts`**

Rank each scanned medicine against (1) clinic's own recent `prescription_items` (`organizationId`), (2) `search_fuzzy_medicines` RPC candidates scored with combined `0.45 * pg_trgm + 0.35 * jaroWinkler + 0.20 * phoneticMatch + strengthExactBonus`, and attach `duplicate_salt_warning` + `allergy_warning`. In `lab-normalizer.ts`, cover ~45 common Indian pathology biomarkers with standard low/high/critical thresholds and historical trend deltas.

- [ ] **Step 4: Re-run tests to verify pass**

Run: `node --test tests/clinical-ocr-pipeline.test.mjs`
Expected: PASS.

---

### Task 4: Swappable OCR Provider Adapter & Tiered Gemini Vision Engine

**Files:**
- Create: `C:\tmp\wt-preview\lib\ocr\provider.ts`
- Modify: `C:\tmp\wt-preview\app\api\patient\scan-prescription\route.ts`
- Create: `C:\tmp\wt-preview\app\api\patient\confirm-scanned-medicines\route.ts`
- Create: `C:\tmp\wt-preview\app\api\ocr\analyze-document\route.ts`
- Create: `C:\tmp\wt-preview\app\api\patients\scan-prescription\route.ts`

**Interfaces:**
- Consumes: `fetchWithGeminiFallback`, `lib/storage/clinical-vault.ts`, `lib/ocr/indian-drug-matcher.ts`, `lib/ocr/lab-normalizer.ts`
- Produces:
  - `getClinicalOcrProvider(): ClinicalOcrProvider` (`OCR_PROVIDER_MODE` defaults to `"gemini"`; supports `"external_vlm"` HTTP JSON contract via `OCR_PROVIDER_ENDPOINT` + `OCR_PROVIDER_TOKEN`)
  - `POST /api/patient/scan-prescription`: tiered `Flash -> Pro` scan + fuzzy matches (never activates reminders automatically)
  - `POST /api/patient/confirm-scanned-medicines`: validates per-item `confirmed === true`, writes `medicine_reminders` (`verified_by_human: true`), returns active count + warnings
  - `POST /api/ocr/analyze-document`: parses R2/Supabase document (`patient_documents.id`), caches `parsed_summary`, updates `critical_flag` & notifies clinic/doctor if critical
  - `POST /api/patients/scan-prescription`: `requireClinicMember("member")` endpoint powering CRM Paper Rx digitization

- [ ] **Step 1: Implement `lib/ocr/provider.ts` with `GeminiClinicalOcrProvider` & external adapter**

In `extractPrescription`: pass `temperature: 0`, request primary reading + `candidate_spellings[]` (max 3), `salt_hint`, `diagnosis_context`, and `follow_up_days`. If any medicine has `confidence < 0.72` or zero catalog candidates after fuzzy match, run a targeted second pass with `gemini-2.5-pro` (falling back gracefully via `fetchWithGeminiFallback`).
In `extractLabReport`: accept images or `application/pdf` (`inlineData`), classify `report_type` (`lab_report | discharge_summary | imaging | referral | prescription`), and extract structured biomarker rows + follow-up recommendations.

- [ ] **Step 2: Upgrade `/api/patient/scan-prescription` & add `/api/patient/confirm-scanned-medicines`**

Keep strict `verifyPatientPortalSession(..., ["records", "all"])` gate and demo fixture support (`demo === true`). Enforce explicit `confirmed === true` per item in `confirm-scanned-medicines`, rejecting invalid or unconfirmed lists with `400`.

- [ ] **Step 3: Build `/api/ocr/analyze-document` ("Parse Once, Cache Forever") and `/api/patients/scan-prescription`**

On `POST /api/ocr/analyze-document`: verify session (`patient_portal` OR `requireClinicMember`), return cached `parsed_summary` immediately when `ocr_status === 'completed'` (unless `force === true`), otherwise fetch object from R2 (`createR2PresignedGetUrl`) or Supabase `clinical-documents`, run OCR once, compute historical lab deltas vs prior `patient_documents` for the same patient, persist `parsed_summary`, `ocr_status: 'completed'`, `abnormal_count`, `critical_flag`, and emit an urgent notification row if `critical_flag === true`.

- [ ] **Step 4: Add integration validation tests in `tests/clinical-ocr-pipeline.test.mjs`**

Test unconfirmed medicine payload rejection (`confirmed: false` rejected with `400`) and external VLM adapter contract fallback behavior.

---

### Task 5: Patient Portal Mandatory Rx Confirm Sheet & Lab Summary UI

**Files:**
- Create: `C:\tmp\wt-preview\components\ocr\rx-confirm-sheet.tsx`
- Create: `C:\tmp\wt-preview\components\ocr\lab-summary-card.tsx`
- Modify: `C:\tmp\wt-preview\components\patient\patient-workspace-enhanced.tsx`
- Modify: `C:\tmp\wt-preview\app\patient\patient-portal.tsx`

**Interfaces:**
- Consumes: `ClinicalScanCropper`, `POST /api/patient/scan-prescription`, `POST /api/patient/confirm-scanned-medicines`, `POST /api/ocr/analyze-document`

- [ ] **Step 1: Build `RxConfirmSheet` enforcing mandatory per-medicine verification**

Display scanned medicines with **Green** (`Match >= 0.80`) / **Amber** (`Needs Check`) badges, clickable top-3 Indian medicine suggestions (Brand + Salt + Dose Form), editable dosage/frequency/meal timing fields, duplicate-salt & allergy alert pills, and an explicit per-row **"Confirmed"** checkbox required before submitting to `confirm-scanned-medicines`.

- [ ] **Step 2: Build `LabSummaryCard` for Patient Reports tab**

Display plain-English **Summary Headline**, **Abnormal Values First** (Red `Critical` / Amber `High/Low` / Green `Normal` with reference range & `↑/↓` delta vs last test), extracted **Follow-up / Discharge Cue** button, and `"Analyze Report"` / `"Refresh Summary"` trigger when a newly uploaded document is not yet parsed (auto-triggers once after upload in `patient-portal.tsx`).

- [ ] **Step 3: Wire `ClinicalScanCropper` + `RxConfirmSheet` into `patient-workspace-enhanced.tsx` & `patient-portal.tsx`**

Replace direct raw `Scan Rx` auto-read with `ClinicalScanCropper` -> `RxConfirmSheet` flow; add `"Analyze"` & cached `LabSummaryCard` rendering in Patient Portal **Reports**.

---

### Task 6: Clinic CRM Rx Digitizer, Lab Digest Feeds & Doctor Inbox Sync

**Files:**
- Modify: `C:\tmp\wt-preview\app\api\patient\portal\route.ts`
- Modify: `C:\tmp\wt-preview\app\api\clinic-operations\patient-reports\route.ts`
- Modify: `C:\tmp\wt-preview\app\api\network\doctor-reports\route.ts`
- Modify: `C:\tmp\wt-preview\app\api\network\doctor-patient-summary\route.ts`
- Modify: `C:\tmp\wt-preview\app\app\contacts\patient-directory.tsx`
- Modify: `C:\tmp\wt-preview\components\appointments\appointment-drawer.tsx`
- Modify: `C:\tmp\wt-preview\components\clinic-operations\follow-up-reports-panel.tsx`
- Modify: `C:\tmp\wt-preview\components\network\doctor-care-summary-modal.tsx`
- Modify: `C:\tmp\wt-preview\components\network\doctor-chambers-reports.tsx`

**Interfaces:**
- Reads cached `ocr_status, parsed_summary, abnormal_count, critical_flag` from `patient_documents` (zero live AI calls)

- [ ] **Step 1: Expose cached `parsed_summary`, `abnormal_count`, `critical_flag` in all 4 document/summary API routes**

Ensure `portal/route.ts`, `patient-reports/route.ts`, `doctor-reports/route.ts`, and `doctor-patient-summary/route.ts` select and return cached OCR metadata + an aggregated `latest_lab_digest` in the clinician summary.

- [ ] **Step 2: Wire CRM **"Scan Paper Rx → Add to Chart"** + Lab Summary views**

In `patient-directory.tsx` and `appointment-drawer.tsx`, add a `"Scan Rx Photo"` button opening `ClinicalScanCropper` -> `RxConfirmSheet` (saving confirmed medicines to `patient_care_plans` / Rx draft). On upload (`POST`), trigger `/api/ocr/analyze-document` asynchronously in background if PDF/image is a report.

- [ ] **Step 3: Surface Critical Flag & 1-Line Clinician Digest in Clinic Follow-Up Queue & Doctor Care Summary**

Render Red `Critical` / Amber `Out-of-Range` chips, expand/collapse `LabSummaryCard`, and pin `latest_lab_digest` cleanly inside `FollowUpReportsPanel`, `DoctorCareSummaryModal`, and `DoctorChambersReports`.

---

### Task 7: Verification Suite, Documentation & Pending UAT Checklist Update

**Files:**
- Modify: `C:\Users\khurs\.gemini\antigravity\brain\faade1db-a7a9-4845-a4f8-07f0ca1d25ca\pending_uat_checklist.md`

- [ ] **Step 1: Run unit tests, ESLint, and TypeScript verification**

Run:
```powershell
cd "C:\tmp\wt-preview"
node --test tests/clinical-ocr-pipeline.test.mjs
$env:NODE_OPTIONS="--max-old-space-size=4096"
npx eslint lib/ocr/*.ts components/ocr/*.tsx app/api/ocr/**/*.ts app/api/patient/scan-prescription/route.ts app/api/patient/confirm-scanned-medicines/route.ts app/api/patients/scan-prescription/route.ts
npx tsc --noEmit
```
Expected: All OCR tests pass (`0` failures), ESLint exits `0`, and `0` TS errors in modified/created files.

- [ ] **Step 2: Update `pending_uat_checklist.md` Section 6 with concrete Clinical OCR test cases**

Append exact patient + CRM + visiting doctor UAT checks (cursive Rx scan + mandatory confirm, duplicate salt guard, lab PDF abnormal highlight + trend delta, R2 cached re-view speed, critical triage badge).
