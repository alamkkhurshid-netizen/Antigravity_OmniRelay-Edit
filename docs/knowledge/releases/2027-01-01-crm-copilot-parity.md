# Release Knowledge Record: `2027-01-01-crm-copilot-parity`

- **Date:** 2027-01-01
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Product Knowledge & Guide Sync (`2026-12-26 → 2027-01-01`):** Brought `guideKnowledgeStatus.reviewedOn` to `2027-01-01` and added `crm-2027-01-01-updates` covering Care Pass Voice Reminders R2, redesigned Appointment & Patient Drawers (`e75d358`), anti-slop CRM hardening (`7fdc938`–`5bef4a5`), express-slot daily cap & holiday/leave guards, `direct_byo` refund fixes, STOP/START normalization, `synthycon.com` domain parity (`₹249/mo` Care Pass), Copilot Gemini `400` fix (`f2acf96`), and `system_runtime_controls.expires_at`.
- **Durable Proposal Replay Hardening (`lib/copilot/proposal-token.ts`):** Added `{ failClosed?: boolean }` to `claimCopilotProposalAtomically()` and removed bare silent catch swallowing so financial/kill-switch Copilot actions fail closed if `claim_copilot_proposal_once` errors.

## Safe Operating Limits
- Zero patient data, credentials, or production tokens included.
- Clinic Copilot never signs prescriptions, edits diagnoses/dosages, deletes patient records, or alters bank/API secrets.
- Automated WhatsApp notifications outside 24h windows require approved Meta templates and patient care consent.

## Verification Performed
- `npm run typecheck`, `npx tsx --test tests/*.test.ts`, `node --test tests/guide-coverage.test.mjs tests/omni-relay-guide.test.mjs tests/clinic-copilot.test.mjs`, and `npm run knowledge:release-gate`.
