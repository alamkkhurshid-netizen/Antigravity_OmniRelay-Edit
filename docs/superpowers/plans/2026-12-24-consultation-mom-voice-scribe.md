# Consultation MOM Voice Scribe Implementation Plan (Option A — Zero-Bloat Text-Only)

**Goal:** Enable doctors/clinic staff on Desktop CRM and Mobile browsers to record 2–15 minute patient consultations using chunked 90-second Opus microphone slices (`MediaRecorder` -> Groq `whisper-large-v3-turbo`), immediately discard all raw audio bytes after transcription, and save:
1. **Crisp Consultation MOM Summary** (`chief_complaint`, `clinical_reasoning`, `verbal_advice_lifestyle[]`, `warning_signs_explained[]`, `follow_up_plan`, `suggested_follow_up_days`) shown at the top of encounters.
2. **Full Timestamped Verbatim Discussion Transcript** collapsed inside an expandable CRM accordion for doctor audit/review.
3. **Ecosystem Sync:** Optional explicit doctor toggle (`share_mom_with_patient`) surfaces ONLY the plain-language advice summary card inside the Patient Portal (`/patient`) without exposing raw clinical transcript text, while the Visiting Doctor Modal (`DoctorCareSummaryModal`) displays `"Last Visit Consultation MOM"`.

**Security & Privacy Rules:**
- `/api/encounters/transcribe-chunk` and `/api/encounters/summarize-mom` strictly enforce `requireClinicMember("member")`.
- Raw audio chunks (<= 4 MB each, 90s compressed Opus) are held in memory only for the duration of the Groq Whisper API call and never persisted to Supabase or Cloudflare R2.
- `/api/patient/portal` exposes `mom_summary` ONLY when `share_mom_with_patient === true` and NEVER returns `transcript_text`.
- All queries against `patient_encounters` include graceful schema-cache fallback if `20261224160000_consultation_mom_scribe.sql` has not yet been executed in Supabase.

## Files
1. `supabase/migrations/20261224160000_consultation_mom_scribe.sql`
2. `lib/encounters/mom-scribe.ts` & `tests/consultation-mom-scribe.test.mjs`
3. `app/api/encounters/transcribe-chunk/route.ts`
4. `app/api/encounters/summarize-mom/route.ts`
5. `app/api/patients/encounters/route.ts` (`POST` & `PATCH`)
6. `components/encounters/consultation-voice-recorder.tsx`
7. `components/encounters/encounter-mom-card.tsx`
8. `app/app/contacts/patient-types.ts`, `app/app/contacts/page.tsx`, `app/app/contacts/patient-directory.tsx`
9. `app/api/network/doctor-patient-summary/route.ts`, `components/network/doctor-care-summary-modal.tsx`
10. `app/api/patient/portal/route.ts`, `app/patient/patient-portal.tsx`
