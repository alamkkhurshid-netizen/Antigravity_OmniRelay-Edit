# Release Record: AI Guide Full Product Mastery & Zero-Drift Parity Gate (2026-12-26)

## Scope
- Unified `OMNIRELAY_MASTER_KNOWLEDGE` (`31` verified feature, workflow, troubleshooting, and commercial cards) in `lib/omni-relay-knowledge-corpus.ts` and removed contradictory legacy card duplicates in `lib/omni-relay-guide.ts`.
- Added missing verified documentation for `/app/quick-actions` (Single-Owner vs Multi-Specialty OPD, Walk-In Tokens, Live Queue), `/app/vaccines` (Pediatric/Maternal schedules, QR certificates, Cold-Chain), `/app/reviews` (GEO/AEO Radar, Zero-PHI replies), `/app/reports` & `/app/analytics`, `/app/my-chambers` (Visiting Doctor isolation), Missed Call Recovery, Patient Companion v3 / Clinical OCR / Audio MoM Scribe, and published INR/USD pricing (`0%` Meta markup) + Myna Voice AI.
- Upgraded `guideContextForConversation` with multi-card path retrieval, colloquial alias/symptom scoring, Compact Platform Map grounding, `900` output token cap, and safe clickable `[[GO:...]]` navigation chips in `components/omni-relay-guide.tsx`.
- Enforced CI anti-drift check in `tests/guide-coverage.test.mjs` ensuring every sidebar route in `components/app-shell/nav-config.ts` stays documented.
