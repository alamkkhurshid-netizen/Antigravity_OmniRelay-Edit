# Synthycon Automation & Agent Testing Rulebook

> **Purpose:** Reusable standard operating rulebook for auditing, hardening, chaos-testing, and releasing any AI agent, cron job, webhook, billing/refund flow, or WhatsApp/Voice automation in Synthycon.
>
> **Core Principle:** No automation, agent, or alert change is production-ready until it passes **all 6 gates below** against **real Postgres/Supabase** (never mocked DB layers) with **deterministic seeds**, **verified terminal state invariants**, and **foundational global fixes** that automatically protect every future onboarded clinic.

---

## Ground Rules (Non-Negotiable)

1. **Global & Foundational First:** Every code, trigger, template, and entitlement fix must work automatically for **all existing and future clinics**. Never patch one clinic's ID/name into code; if an older live clinic needs catching up (e.g., Meta template submission), label it explicitly as a **one-time backfill**.
2. **Never Mock the Database Layer:** Constraints (`CHECK`, `UNIQUE`, exclusion), triggers, RLS, and `SECURITY DEFINER` RPCs fail silently in mocks. Always test against real Postgres/Supabase.
3. **Deterministic Seeds Always:** Every chaos/matrix test must accept a deterministic integer seed (e.g., `--chaos-seed=20270101` / `CHAOS_SEED=20270101`) so any failure reproduces identically.
4. **Verify Terminal State Invariants:** Don't just assert HTTP `200` or `{ ok: true }`. Query Postgres afterward and verify final row states, counts, audit logs, notification recipients, and **zero residue**.
5. **Fail Closed on Safety & Billing:** Opt-outs, entitlement checks, missing env vars, malformed URLs, and webhook replays must **fail closed** (block/skip/503) — never silently fall back to hardcoded IPs, global platform tokens, or unguarded sends.
6. **Zero Secret Exposure:** Never print tokens, API keys, or secret values when checking Vercel env vars or Meta/Vault integrations. Verify names and boolean presence only.

---

## The 6-Gate Release Pipeline

```text
[Gate 1: 2-Auditor Loop] → [Gate 2: Global Fix + Migration] → [Gate 3: Real-Postgres Chaos (pytest)]
       ↓
[Gate 6: Launch Scorecard] ← [Gate 5: Live Env & External APIs] ← [Gate 4: Real TS + Docker PG + Fault Injection]
```

---

### Gate 1 — 2-Auditor Adversarial Convergence Loop

Before writing any code fix, run **two independent read-only auditors** on the exact diff/feature:

1. **Auditor 1 (`code-reviewer`):** Functional bugs, state-loss regressions, cron starvation, missing error handling, schema/CHECK mismatches, dead code, intent vs practical implementation.
2. **Auditor 2 (`security-reviewer`):** Critically challenges every finding from Auditor 1 (does **not** rubber-stamp). Upgrades/downgrades severities, dismisses false positives, checks multi-tenant isolation, auth/RBAC bypasses, race conditions, replay attacks, opt-out/TRAI compliance, and cross-checks the **latest** SQL migration chain (not just `initial_schema.sql`).
3. **Convergence Round:** Send Auditor 2's adjustments and new findings back to Auditor 1 until **both agree** (`CONVERGED`) on every defect, exact `file:line`, severity (`CRITICAL` / `HIGH` / `MEDIUM` / `LOW`), and final verdict (`PASS` / `WARNING` / `FAIL` / `BLOCK`).

**Checklist:**
- [ ] Latest migration constraints verified (e.g., `communication_opt_outs.channel`, `operational_events.severity`, `review_requests.status`, `channel_message_templates.event_type`).
- [ ] Exact table/column names verified (no phantom tables like `organization_members` vs `public.agents`).
- [ ] No false positives shipped into the fix list.
- [ ] Product/policy tradeoffs explicitly confirmed with owner before editing (e.g., 4-hour paid cancel cutoff vs rescheduling allowed).

---

### Gate 2 — Foundational Fix & Database Migration

Apply all converged fixes cleanly in a single scoped migration + code patch:

- [ ] **Atomic CAS Claims** for every worker/cron/refund/approval/OTP path (`pending → processing`, `queued → processing`, `pending_approval → processing`, single-use `consumed_at IS NULL`).
- [ ] **Guard Before Claiming:** Check required env vars (`VOICE_ENGINE_URL`, `VOICE_ENGINE_API_KEY`), opt-outs, and entitlements **before** transitioning a row to a terminal/attempted state.
- [ ] **No Silent Errors:** Always inspect Supabase `{ error }` returns on inserts/updates (especially dedup markers and alert tables).
- [ ] **Single Source of Truth for Entitlements:** Use `checkFeatureEntitlement` / `canRunAgentForOrg` everywhere (cron, scanner, API route, Action Centre approval, and sidebar UI). Include `trialing` expiry, `past_due` `grace_ends_at`, legacy plan aliases, and `entitlements.features` overrides.
- [ ] **Anti-Starvation on All Crons:** Paginate/chunk org fetches (`<= 40` UUIDs per `.in()` to avoid `414 URI Too Long`), and always advance scan/attempt timestamps on paused, non-entitled, or throwing orgs.
- [ ] **Strict No Hardcoded Infra Fallbacks:** Use centralized config helpers (e.g., `lib/voice/config.ts`) returning `""` when unset.
- [ ] **Durable Replay Protection:** Use Postgres nonces (`public.consume_voice_request_nonce`) — never in-memory `Map` alone on serverless.
- [ ] **Zero UI/Backend Drift:** Hide unentitled features in `components/app-shell.tsx` to match backend gates.

**Typecheck gate (4 GB heap required on Windows):**
```powershell
Set-Location 'c:\tmp\wt-preview'
$env:NODE_OPTIONS='--max-old-space-size=4096'
npx tsc --noEmit
```
Must exit **`0`** before moving forward.

---

### Gate 3 — Phase 1: Real-Postgres Transactional Chaos Tests (`pytest`)

Run deterministic SQL invariant tests directly against real Postgres/Supabase inside **`BEGIN ... ROLLBACK`** (zero production mutation, zero mocks).

**What every new flow MUST include in `tests/chaos_scenarios/`:**
- [ ] Constraint proof (invalid enum/severity fails `check_violation`; valid enum succeeds).
- [ ] Trigger proof (correct title formatting, no `"Dr. Dr."`, exact recipient roles, works with `auth.uid() IS NULL`).
- [ ] RPC proof (policy cutoff blocks invalid actions with exact `SQLSTATE`, allowed alternate path succeeds with zero side effects, past timestamps rejected).
- [ ] Idempotency proof (calling the same action twice produces exactly 1 event/refund/consume).
- [ ] Randomized seeded matrix (mixing paid/unpaid, time buckets, opt-outs, plan tiers) derived from `--chaos-seed`.
- [ ] Anti-starvation proof (25–27 seeded orgs across `voice_starter`, expired `trialing`, `past_due` active/expired grace, legacy aliases, overrides, and healthy paying clinics).
- [ ] Buried-record proof (310+ newer noise rows so arbitrary `.limit(300)` regressions fail immediately).
- [ ] **Zero-residue test** confirming rolled-back transactions left `0` test rows behind.

**Command:**
```powershell
Set-Location 'c:\tmp\wt-preview'
& 'c:\Users\khurs\OneDrive\Desktop\Antigravity_Omnirelay\omnirelay-voice\.venv\Scripts\python.exe' `
  -m pytest tests/chaos_scenarios/ --chaos-seed=20270101 -v
```
**Pass bar:** `100%` passed, `0` failed, `0` residue.

---

### Gate 4 — Phase 2: Real TypeScript Execution + Disposable Postgres 17 + Fault Injection

DB tests prove Postgres; Phase 2 proves the **actual production TypeScript code** behaves correctly under real network failures, missing env vars, and true parallel concurrency.

**Stack:**
- Disposable `public.ecr.aws/supabase/postgres:17.6.1.166` (`127.0.0.1:55432`)
- Disposable `postgrest/postgrest:v12.2.3` (`127.0.0.1:55433`)
- Local `/rest/v1` proxy + outbound `fetch` fault injector (Meta Graph, Cashfree, Voice Engine, Resend)

**Mandatory scenarios to test for every agent/automation:**
1. **External HTTP `500` / timeout fault injection:** Verify attempt backoff is recorded, success marker stays `NULL`, and recovery succeeds once upstream returns `200`.
2. **Missing env var fault injection:** Unset `VOICE_ENGINE_URL` / `VOICE_ENGINE_API_KEY` and verify **0 rows are burned** to terminal/attempted states.
3. **True parallel concurrency (`Promise.all` with 3×–5× callers):**
   - Refunds → exactly **1** Cashfree POST; final state `'succeeded'`; loser never clobbers `'failed'`.
   - Review dispatcher → exactly **1** Meta POST; email opt-out ends as `'skipped'`.
   - Voice webhook nonce → exactly **1 `true`**, `N-1 false`.
   - Doctor claim OTP consume → exactly **1** winner.
4. **Opt-out & entitlement boundary tests:**
   - Voice-specific opt-outs (`channel = 'voice'`) block outbound voice calls.
   - Email opt-outs block review emails.
   - Downgraded org with stale `premium_*_active = true` boolean is **blocked**.
   - Expired `past_due` grace is **blocked**.
   - Paused org flag reports `pausedByOrg: true`.
5. **Payload sanitization:** Verify Meta template params collapse `\n`, `\t`, and excess spaces.
6. **Second-run deduplication:** Calling a scanner twice back-to-back produces **`0`** new duplicate drafts.
7. **Clean teardown:** Always remove `chaos-pg-disposable`, `chaos-postgrest-disposable`, `chaos-net`, and temp schema dump files.

**Run command:**
```powershell
Set-Location 'c:\tmp\wt-preview'
.\node_modules\.bin\tsx.cmd tests/chaos_scenarios/ts/run_ts_agent_chaos.ts
```
**Pass bar:** `100%` passed against real Postgres 17 + PostgREST.

---

### Gate 5 — Live Production Env, External APIs & VM Parity

1. **Vercel Production Env Check (names only — never echo values):**
   ```powershell
   Set-Location 'c:\tmp\wt-preview'
   npx vercel env ls production
   ```
   Confirm all required keys exist (`VOICE_ENGINE_URL`, `VOICE_ENGINE_API_KEY`, `VOICE_WEBHOOK_SECRET`, `SUPABASE_SECRET_KEY`, `OTP_SIGNING_SECRET`, `WHATSAPP_REVIEW_TEMPLATE_NAME`, etc.).
2. **Meta Graph API Template Reality Check:**
   - Query `GET /v24.0/{waba_id}/message_templates?fields=name,language,status,category&limit=250` for connected WABAs.
   - Verify actual Meta **`status`** (`APPROVED` vs `PENDING` vs `REJECTED`) **and actual Meta `category`** (`MARKETING` vs `UTILITY` — Meta can reclassify templates silently!).
   - Confirm wallet preflight category (`canSendMessage`) matches Meta's actual billing category.
3. **Voice VM Parity Check (Zero Downtime):**
   - Compare SHA-256 of active Python files local vs VM (`130.210.29.75`).
   - Confirm VM git `HEAD` matches `origin/main` with `0` code diff (`git diff --ignore-cr-at-eol --stat`).
   - Confirm `/health` returns `{"status":"healthy",...}` without unnecessary container restarts.

---

### Gate 6 — Release Scorecard Template (Copy-Paste Into PR / Report)

```markdown
## Release Verification Scorecard — <Feature / Agent Name>
- **Commit(s):** `<sha>` (web) / `<sha>` (voice, if touched)
- **Seed Used:** `<CHAOS_SEED>`
- **2-Auditor Verdict:** `PASS` | `WARNING` | `FAIL` | `BLOCK` (0 unresolved disagreements)
- **Global / Foundational Check:** Applies to all existing & future clinics? YES / NO (list any one-time backfill separately)
- **TypeScript (`4 GB heap`):** `TSC_EXIT=0`
- **Hardcoded Infra / Secret Sweep:** 0 hardcoded IPs, 0 leaked secrets, 0 invalid `severity: 'info'` inserts
- **Phase 1 Real-Postgres Chaos (`pytest`):** X/X PASSED (0 production residue)
- **Phase 2 Real-TS + Docker PG 17 + Fault Injection:** X/X PASSED (containers torn down)
- **Live Env & External API Check:** Vercel names verified / Meta actual status & category verified / Voice VM `/health` OK
- **External Platform Caveats (Be Honest):** (e.g., pending Meta approval, Google GBP API QPM quota, Meta MARKETING reclassification)
- **Final Launch Call:** `GO` (Production) | `GO` (Controlled Pilot) | `BLOCK`
```

---

## Reference Test Files in This Repo
- [`tests/chaos_scenarios/conftest.py`](../tests/chaos_scenarios/conftest.py) — Deterministic `--chaos-seed` + `BEGIN ... ROLLBACK` Postgres harness
- [`tests/chaos_scenarios/test_cancellation_refund_invariants.py`](../tests/chaos_scenarios/test_cancellation_refund_invariants.py) — 4-hr cutoff, reschedule, refund CAS, seeded matrix
- [`tests/chaos_scenarios/test_alerts_otp_and_recovery_invariants.py`](../tests/chaos_scenarios/test_alerts_otp_and_recovery_invariants.py) — Morning brief, `operational_events`, OTP, reviews, opt-out channels
- [`tests/chaos_scenarios/test_admin_and_growth_agents_workflow.py`](../tests/chaos_scenarios/test_admin_and_growth_agents_workflow.py) — Admin/Growth workflows, anti-starvation, GEO gating, triggers, durable nonce
- [`tests/chaos_scenarios/ts/bootstrap_schema.mjs`](../tests/chaos_scenarios/ts/bootstrap_schema.mjs) — Disposable Postgres migration replay helper
- [`tests/chaos_scenarios/ts/run_ts_agent_chaos.ts`](../tests/chaos_scenarios/ts/run_ts_agent_chaos.ts) — 10-scenario real TypeScript chaos runner with HTTP fault injection & parallel race stress tests
