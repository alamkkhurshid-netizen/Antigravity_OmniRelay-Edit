# Release Record: `2026-12-27-jan1-production-release-remediation`

## Scope
Consolidated 10-engineer January 1st production readiness audit and remediation across Next.js App Router, Supabase Postgres migrations, Edge Functions, Vercel crons, Sentry observability, Retail isolation, and the `omnirelay-voice` microservice.

## Highlights
- **Database & Billing Security (`20261228000000_jan1_release_p0_fixes.sql`):** Fixed `activate_saas_subscription` (`primary_phone`), added `walk_in` source constraint, locked down `payment_gateway_connections` and `gbp_connections`, added UTR replay & pending-hold guards, added visiting-doctor SQL lock, closed `debit_patient_voice_call_run` double-debit window (preserving `(p_call_run_id, p_duration_seconds, p_dtmf_or_intent, p_final_status)` parameter order), fixed `set_runtime_control`, added `record_public_booking_attribution`, and added distributed `claim_copilot_proposal_once`.
- **Auth, CSP, Admin, CRM & Patient Portal:** Zero `tsc --noEmit` & zero ESLint errors (`ignoreBuildErrors: false`), fixed Patient Portal v2/v3 emergency chat scope, `/app/my-chambers` service join, Carrier Recovery claim wiring, `booking-concierge` pay-at-clinic confirmation banner, `booking/manage` refresh, legal/KYC disclosures (`/refund-policy`), and Sentry PHI scrubbing.
- **WhatsApp, Edge Functions, Crons & Voice VPS:** Reconciled 11 crons in `vercel.json`, fixed template parameter/button slots, applied constant-time auth across Edge dispatchers, and hardened `omnirelay-voice` (`.dockerignore` `tls/` exclusion, cluster Redis TRAI DND client, `TARGET_ENV` parity, `patient_b2c` clinic billing guard, and zero PII log violations).
