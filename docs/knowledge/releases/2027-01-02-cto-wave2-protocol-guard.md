# Release Record — 2027-01-02 CTO Wave 2 Protocol Assurance Guard & Day+1 Cron Hardening

## Summary
Additive, zero-breakage Wave 2 release implementing lean Protocol Assurance (`v3` `0D-01`/`0D-02` minimal) and hardening the Day+1 post-visit experience cron without altering existing Classic CRM workflows:

1. **Lean Protocol Assurance Guard (`lib/assurance/protocol-guard.ts`):**
   - Frozen `PROTOCOL_CONTRACTS` registry (`post_visit_experience_check`, `public_review_request`) separating experience check-ins from public review requests.
   - `verifyTemplateForProtocol` blocks wrong-purpose templates, mismatched param counts, empty params, non-string/prototype inputs, and unapproved template states before any Meta Graph API request. Missing synced status on legacy Meta-approved clinics returns `allowed: true, severity: "warning"` (no silent outage; `requireExplicitApproval: true` available for strict callers).
   - `normalizeGraphVersion` (`/^\v\d{1,2}\.\d{1,2}$/`), `isValidMetaPhoneNumberId` (`/^\d{5,30}$/`), and hardened `sanitizeTemplateParamStrict` (`string | finite number`, strips ASCII control + invisible/bidi Unicode).
2. **Hardened Day+1 Experience Cron (`app/api/cron/day1-experience/route.ts`):**
   - Deterministic `.order("id").range(...)` pagination past 100 rows (max 500 per run) filtering `.is("metadata->>day1_experience_touched", null)` to prevent starvation.
   - Canonical `communication_opt_outs` check using column `address` + `.in("channel", ["voice", "whatsapp"]).in("scope", ["all", "care"])`; any global `scope === "all"` opt-out (e.g., WhatsApp `STOP`) suppresses **both** voice and WhatsApp.
   - Ambiguous voice dial timeout/network error locks as `voice_acceptance_unknown` (never double-dials or double-sends WhatsApp); `Idempotency-Key: day1:${apptId}`, `MAX_DAY1_ATTEMPTS = 3`, 60m cooldown, and `.eq("metadata->>day1_experience_at", claimIso)` claim ownership on every update.
   - Fail-closed secondary DB checks (`patient_feedback`, `whatsapp_booking_settings`, `patient_followups`), `language_code = "en"` template lookup, `isValidMetaPhoneNumberId` URL guard, `AbortSignal.timeout(10_000)`, and sanitized HTTP 500 responses.
   - Tracks `heldTemplateMismatch`, `unverifiedTemplate`, `suppressedOptOut`, `deliveryFailed`, and `truncated` honestly.

## Verification
- `npx tsc --noEmit --incremental false`: verified clean (see task log)
- `tests/cto-wave2-protocol-guard.test.ts` + `tests/cto-wave1-safety.test.ts`: **15/15 PASS** (`UNIT_EXIT=0`)
- Dual Independent Audit: `code-reviewer` R2 **`GO`** + `security-reviewer` R3 **`GO`** (0 Critical, 0 High, 0 blocking Medium)
- `npm run knowledge:release-gate`: verified before push
