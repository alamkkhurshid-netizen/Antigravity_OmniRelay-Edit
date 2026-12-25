# Admin Agent, Growth Officer & Closed-Loop Patient Care Release

**Date:** 25 December 2026  
**Status:** Implemented and verified against automated unit tests, ESLint, and route checks.

## Summary of Capabilities

1. **Admin Agent Watchdog (`lib/agents/admin-scanner.ts`):**
   - Runs silent zero-click maintenance (`1x` transient failed reminder retry) and prepares 6 actionable operational drafts in `ai_agent_drafts`:
     - Schedule block / leave collision reschedule (`admin_collision_reschedule`)
     - Same-day unconfirmed/unpaid confirmation nudges (`admin_same_day_nudge`)
     - 24h unbooked Voice drop-off & paused WhatsApp recovery (`admin_unbooked_inquiry_recovery`)
     - Cancelled slot to Waitlist matching (`admin_waitlist_fill`)
     - Unreviewed abnormal reports & overdue clinical backlog (`admin_clinical_backlog`)
     - Per-tenant WhatsApp channel, template & wallet threshold guard (`admin_channel_wallet_guard`)
   - Dispatches optional 08:00 AM IST Owner WhatsApp Brief via approved `omnirelay_care_update` template.

2. **Growth Officer Retention & Visibility Engine (`lib/agents/growth-scanner.ts`):**
   - Longitudinal post-visit touchbase ladder (`Day +14`, `Day +30`, `Day +90`, `Day +180`) backed by `patient_touchbase_logs` deduplication, active-booking exclusion, and 72h frequency caps.
   - Missed/cancelled visit win-backs, 90-day repeat lab recalls for abnormal OCR reports, Care Pass vitals tracking reminders, Zero-PHI Google Business Profile review replies (`gbp_reviews`), and Weekly AI Search (`ai_visibility_audits`) GBP post drafts.

3. **Atomic Action Centre Executors & Closed-Loop Patient Care Pass:**
   - Added Postgres `processing` claim locks in `resolveAgentDraft()`, 24h-window-compliant Meta template execution, interactive `/app/agents` controls, and non-diagnostic OCR Watchlist Pills + vitals trend prompts in `/patient/v3`.
