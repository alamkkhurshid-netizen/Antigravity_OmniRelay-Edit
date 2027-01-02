# Release Record — 2027-01-02 CTO Wave 4 Consultation Consent, Auto-MOM & Collect-Arrive Foundation

## Summary
Additive, zero-breakage Wave 4 release hardening the consultation voice scribe against cross-patient leaks and DPDP consent gaps, plus adding a pure Reception-First Collect & Arrive state helper matching real Supabase CHECK constraints:

1. **Consultation Voice Scribe Hardening (`components/encounters/consultation-voice-recorder.tsx`, `app/app/contacts/patient-directory.tsx`, `app/api/encounters/transcribe-chunk/route.ts`):**
   - Explicit patient verbal consent checkbox (`consentConfirmed`, default `false`) gating `Start Mic`; typed notes remain always enabled.
   - Server-side `consentConfirmed === "true"` check on `POST /api/encounters/transcribe-chunk` (`400` otherwise).
   - `Stop & Draft MOM` (`autoGenerateMomOnStop = true`) flushes final audio and drafts a reviewable MOM without auto-saving.
   - Cross-patient PHI isolation: `abortAndDetachRecorder()` detaches `ondataavailable`/`onstop`, aborts in-flight chunk fetches via `AbortController`, bumps `sliceGenRef` + `momRequestGenRef`, resets transcript/counters/consent, and `patient-directory.tsx` passes both `key={active.id}` and `encounterScopeKey={active.id}`.
   - Per-recorder local `sliceChunks` eliminates 90s rotation audio mixing; post-`await getUserMedia` re-check stops stale tracks; removed `Sparkles` icon.
2. **Reception-First Collect & Arrive State Helper (`lib/appointments/collect-arrive.ts`):**
   - Pure foundation helper keeping `shouldMarkArrived` and `shouldRecordOfflinePayment` independent.
   - Matches real Supabase CHECK constraints: `ARRIVABLE_STATUSES = ["confirmed"]`, `OFFLINE_COLLECTIBLE_STATUSES` includes `"not_required"` (DB default for pay-at-clinic) while blocking `feePaise === 0` (`free_visit_mark_arrived_only`), blocks all gateway/pending/partial/refund/unknown states, prevents double-charging paid visits, validates `collectionMethod`, and enforces Reception-First + opt-in Solo-Doctor (`isReceptionOrClinicStaff` override included).
3. **Tests (`tests/cto-wave4-consult-collect.test.ts`):**
   - Full gateway/status/role/method matrix plus `not_required` paid vs free visit and recorder/API/caller invariants.

## Verification
- `npx tsc --noEmit --incremental false`: `TSC_EXIT=0`
- `tests/cto-wave1` + `wave2` + `wave3` + `wave4`: **25/25 PASS** (`UNIT_EXIT=0`)
- Dual Independent Audit: `code-reviewer` R3 **`GO`** + `security-reviewer` R2 **`GO`** (0 Critical, 0 High, 0 Medium)
- `npm run knowledge:release-gate`: run at commit/push
