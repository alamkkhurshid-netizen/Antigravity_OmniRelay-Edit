# Release Knowledge Record: `2027-01-01-crm-copilot-parity`

- **Date:** 2027-01-01
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Product Knowledge & Guide Sync (`2026-12-26 → 2027-01-01`):** Brought `guideKnowledgeStatus.reviewedOn` to `2027-01-01` and added `crm-2027-01-01-updates` covering Care Pass Voice Reminders R2, redesigned Appointment & Patient Drawers (`e75d358`), anti-slop CRM hardening (`7fdc938`–`5bef4a5`), express-slot daily cap & holiday/leave guards, `direct_byo` refund fixes, STOP/START normalization, `synthycon.com` domain parity (`₹249/mo` Care Pass), Copilot Gemini `400` fix (`f2acf96`), and `system_runtime_controls.expires_at`.
- **Durable Proposal Replay Hardening (`lib/copilot/proposal-token.ts`):** Defaulted `claimCopilotProposalAtomically()` to `failClosed: true` globally with strict `claimed === true` checking and bounded `consumedKeys` (max 5,000), and verified RBAC/visiting-doctor chamber links before burning replay tokens in `app/api/clinic-copilot/route.ts`.
- **Clinic Copilot 17 Extended Executable Actions (`lib/copilot/extended-tools.ts`, `lib/copilot/extended-executors.ts`, `lib/billing/cashfree-refunds.ts`):** Wired Waves 1–3 actions (`bulk_reschedule_doctor_date`, `create_appointment`, `update_appointment_status`, `manage_voice_reminder`, `send_patient_message`, `trigger_voice_call`, `decide_booking_request`, `manage_care_task`, `ops_recovery_action`, `send_recall_or_review_campaign`, `update_schedule_rule`, `reply_gbp_review`, `geo_or_report_action`, `schedule_vaccine_followup`, `upsert_knowledge_or_fee`, `payment_or_refund_action`, `toggle_service_control`), audited across 3 Santa Method rounds to **dual GO** (`0` CRITICAL, `0` HIGH, `0` MEDIUM):
  - Strictly tenant-scoped `processBookingRefundForAppointment(admin, apptId, expectedOrganizationId)` and `payment_link` status/payment guards with verified `private.customer_booking_access` token rotation.
  - Personal consumer `patient_ai_voice_reminders` explicitly blocked (`403`) from clinic-staff mutation to protect B2C patient wallets & privacy.
  - `whatsapp_enabled` key parity with `lib/service-controls.ts`, `userSupabase` execution for `decide_whatsapp_booking_request` / `create_schedule_exception` / `patient_care_tasks` (preserving `auth.uid()` and trigger invariants), normalized `last10` opt-out + consent enforcement on `trigger_voice_call`, `operational_events` schema-valid auditing, Zero-PHI screening across GBP reviews & RAG KB entries, and honest non-stub manual handoffs on `send_patient_message` / `geo_or_report_action`.

## Safe Operating Limits
- Zero patient data, credentials, or production tokens included.
- Clinic Copilot never signs prescriptions, edits diagnoses/dosages, deletes patient records, or alters bank/API secrets.
- Automated WhatsApp notifications outside 24h windows require approved Meta templates and patient care consent.

## Verification Performed
- `npm run typecheck` (`TSC_EXIT=0`), `npx tsx --test tests/*.test.ts` (45/45 pass target), dual Santa Method Round 3 `GO` (`code-reviewer` + `security-reviewer`), and `npm run knowledge:release-gate`.
