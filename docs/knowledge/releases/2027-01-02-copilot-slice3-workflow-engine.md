# Release Knowledge Record: `2027-01-02-copilot-slice3-workflow-engine`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Expand-Only 5-Table SQL Migration (`supabase/migrations/20270102120000_copilot_slice3_workflow_engine.sql`):**
  - Strictly additive: creates `copilot_workflow_runs`, `copilot_workflow_steps`, `copilot_clinic_budgets`, `copilot_memory_items` (90d TTL enforced inside RLS `expires_at > now()`), and `copilot_user_preferences`.
  - **Zero** modifications to any existing table, column, trigger, RLS policy, or cron job.
  - 4 `service_role`-only `SECURITY DEFINER` (`SET search_path = ''`) RPCs: `claim_copilot_workflow_steps` (`FOR UPDATE SKIP LOCKED`), `reserve_copilot_clinic_budget`, `release_copilot_clinic_budget`, and `purge_expired_copilot_memory`.
  - Safe DB-internal daily memory purge cron (`purge-expired-copilot-memory-daily` at `02:45 IST`); zero external HTTP cron blasts.
- **Durable Workflow Engine & Intent Router (`lib/copilot/workflow-engine.ts`):**
  - **Policy D5:** Eligible WhatsApp scheduled immediately; Voice deferred to next `08:00 IST` (`02:30 UTC`) when outside `08:00-20:30 IST`.
  - **Policy D6:** Prepaid visits on Doctor Leave offer free reschedule first; zero auto-refunds (refunds remain separate Owner Tier-2 actions).
  - **Policy D10:** Standardized `outreach_broadcast` intent pack name.
  - Unique `idempotency_key` per `(runId, channel, appointmentId)` preserves siblings sharing 1 phone; monotonic status rank guards late webhooks; pre-dispatch Voice recheck evaluates rebooking, consent, opt-outs, kill-switch, calling window, wallet, and daily clinic budget.
- **Worker & Mission Card Surfaces:**
  - `app/api/cron/copilot-workflow-worker/route.ts` (`CRON_SECRET` protected, `?dry_run=1`, gated off unless `COPILOT_WORKFLOW_LIVE_DISPATCH === "true"`).
  - `app/api/copilot/workflow-runs/route.ts` + `components/copilot/mission-card-panel.tsx` (gracefully handles pre-migration `42P01` without breaking `/app`).

## Safe Operating Limits
- Live outbound workflow dispatch stays **off by default** (`COPILOT_WORKFLOW_LIVE_DISPATCH !== "true"`).
- Migration file is committed and ready to apply; **not yet executed against hosted Supabase** until founder review/approval.

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`).
- `npx tsx --test tests/*.test.ts` (**71/71 passed**, covering full 10-patient `21:10 IST` fixture, `08:00 IST` deferral & recheck, `D6` no-auto-refund, sibling `idempotency_key` preservation, fail-closed null/`NaN` wallet & missing appointment & `no_show`, explicit baseline `coveragePct`, `isMissingRelationOrRpcError`, and SQL expand-only hygiene).
- Dual Santa Method Round 3 audit: `code-reviewer` **`GO`** (0/0/0/0) + `security-reviewer` **`GO`** (0 CRITICAL, 0 HIGH, 0 MEDIUM).
- `npm run knowledge:release-gate` verified on commit.
- Note (`R-35`): Expand-only SQL migration is committed and **ready to apply** (zero changes to existing tables/triggers/crons). Live dispatch remains **off** (`COPILOT_WORKFLOW_LIVE_DISPATCH` unset) until you review/apply the SQL file and enable live dispatch.
