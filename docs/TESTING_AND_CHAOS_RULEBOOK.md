# Synthycon / OmniRelay — Safety, Audit & Chaos Testing Rulebook

**Repositories:** `omnirelay-main` / `wt-preview` (Next.js / TypeScript / Supabase) and `omnirelay-voice` (Python / FastAPI / Pipecat)
**Owner:** THERASYNERGY BIOMEDEX LLP
**Version:** 2.0 — 1 January 2027 *(merges the Safety & Audit Rulebook v1.0 with the 6-Gate Automation & Chaos Testing Rulebook)*
**Applies to:** every human contributor and every AI coding agent with write access.

---

## 0. Scope & Regulatory Boundary — Read Before Anything Else

This rulebook governs **administrative clinic operations**: appointment booking, reminders, confirmations, follow-up messaging, billing, and review workflows.

**This system is not a clinical device and must never be described as one.** The published security disclosure states that the product *"does not diagnose, advise, triage, or interpret lab tests."* Internal engineering documents are read by regulators and acquirers. Do **not** write *"patient emergency automation,"* *"triage,"* *"clinical alerting,"* or *"emergency notification system"* into code comments, commit messages, module names, test names, or documents in this repository.

**The only permitted emergency behaviour, stated once:** when a caller indicates an emergency, the agent stops the booking flow, instructs the caller to dial 108, and transfers to clinic staff. It does not assess, prioritise, or advise. Any change to this path requires **written sign-off from the owner**, not a code review.

A rulebook that promises more than the product does is a liability, not a safeguard.

---

## 1. Core Principles

> **A working feature that breaks is worse than an optimisation that was never applied.**

1. **Global & Foundational First:** Every code, trigger, template, and entitlement fix must work automatically for **all existing and future clinics**. Never patch one clinic's ID/name into code; if an older live clinic needs catching up (e.g., Meta template submission), label it explicitly as a **one-time backfill**.
2. **Detectability Over Cleverness:** The dominant failure mode in this codebase has been **code that reported success without doing the work** — simulated email recorded as `sent`, a cache that never hit due to voice-ID mismatch, an entitlement function with zero call sites, a tenant fix defeated at its own call site, or `.catch()` silently failing on a PostgrestBuilder.
3. **Never Mock the Database Layer:** Constraints (`CHECK`, `UNIQUE`, exclusion), triggers, RLS, and `SECURITY DEFINER` RPCs fail silently in mocks. Always test against real Postgres/Supabase.
4. **Deterministic Seeds Always:** Every chaos/matrix test accepts a deterministic integer seed (e.g., `--chaos-seed=20270101` / `seed=42`) so any failure reproduces identically.
5. **Verify Terminal State Invariants:** Do not just assert HTTP `200` or `{ ok: true }`. Query Postgres afterward and verify final row states, counts, audit logs, notification recipients, and **zero residue**.
6. **Zero Secret Exposure:** Never print tokens, API keys, or secret values in logs, terminal checks, or PRs. Check names and boolean presence only.

---

## 2. Rule 1 — The Golden Baseline Lock

### 1.1 Tag the Working State in **Both** Repos
Before any audit fix or feature, tag the last manually verified commit in **both** the web repo and `omnirelay-voice`:
```bash
git tag baseline-verified-$(date +%Y%m%d) && git push origin --tags
```

### 1.2 Revert, Do Not Repair Forward
If an agent-generated patch breaks two or more previously working flows, do **not** ask the agent to fix its own output. Branch fresh from the last verified tag. *(Note: `git revert` does not undo an already-applied database migration — which is why Rule 6.4 expand-and-contract DDL is mandatory.)*

### 1.3 Golden Smoke Tests — Current Reality & Staged Adoption

| Stage | What Exists | Merge Rule |
|---|---|---|
| **Stage 1 (current — 1 Jan 2027)** | Real-Postgres `pytest` chaos suite (`tests/chaos_scenarios/` — 19/19 passed) + Docker PG 17 / PostgREST TS runner (`run_ts_agent_chaos.ts` — 10/10 passed) | All existing suites must pass + every PR states which flows were manually exercised |
| **Stage 2 (week 2)** | All **5 Golden Smoke Tests** below automated as permanent tests (`supabase test db` + `pytest` + `tsx`) | All 5 Golden Smoke Tests must pass |
| **Stage 3 (month 1)** | RLS policy tests (`allow` & `deny`) for every tenant table | Full RLS matrix gates merge |
| **Stage 4** | Chaos tapes (`tests/chaos_harness/tapes/`) for all live incidents | Full chaos tape suite gates merge |

**The Five Golden Smoke Tests (priority order):**
1. A booking made on one tenant is not readable or writable by another tenant.
2. A message recorded as `sent` was actually accepted by the provider — a simulated or credential-less send must record `simulated`, never `sent`.
3. A wallet debit never produces a negative balance and never exceeds the configured overage cap.
4. An inbound call with Bengali audio returns a Bengali or Banglish transcript, not English.
5. An appointment cannot be double-booked on the same resource and time window.

For tests 1 and 5, Supabase ships a DB test runner: write `supabase/tests/<table>_rls_test.sql` asserting **allow and deny** for `select`, `insert`, `update`, and `delete` for both `anon` and `authenticated`, and run `supabase test db`.

---

## 3. Rule 2 — Blast Radius & Diff Budgets

1. **One concern per session.** Never paste an entire audit report into an agent prompt. One isolated defect per session and per commit.
2. **File allow-listing.** Every task prompt names the exact files the agent may modify. Edits outside the list are rejected without review.
3. **Diff budget — per concern, with explicit carve-outs:**

| Change Type | Budget | Notes |
|---|---|---|
| Logic fix in existing files | **150 changed lines, 2 application files** | Hard cap per commit |
| New module (new file only) | **600 lines** | Adding a file is safer than editing a shared one |
| Migration | **1 migration file, 1 concern** | See Rule 6.4 |
| Cross-repo contract fix | Sequential single-concern PRs | e.g., PR 1: DB expand → PR 2: Web/Edge fix → PR 3: Voice fix |
| Anything larger | **Stop** | Write a short ADR in `docs/adr/` first |

*The 150-line cap applies to edits, not brand-new modules/files (e.g., the India language fix, TTS cost patch, and Cartesia bridging decorator required larger additions).*

4. **Zero drive-by changes.** While fixing a logic bug, do **not** rename variables, reformat files, reorder imports, change shared types, touch `package.json`, or alter unrelated schema.

---

## 4. Rule 3 — The Red / Green / Commit Loop

1. **Contract (3 lines before any code):**
   ```text
   Trigger:   <what condition starts this>
   Expected:  <the exact state transition>
   Fallback:  <what happens when the dependency fails>
   ```
2. **RED:** Write a deterministic test that reproduces the defect and **watch it fail** against the baseline. Never write the fix first.
3. **GREEN:** Apply the smallest change inside the allow-listed files that makes the new test and all current Golden/chaos tests pass.
4. **Commit & Reset Context:** Commit immediately with a scoped message (e.g., `fix(recovery): ignore completed visits in abandoned booking Stage 2`), then start a **fresh agent context** before the next defect.

---

## 5. Rule 4 — System Invariants

These hold across every test run and every deployment, regardless of what changed:

1. **4.1 No silent drops:** Every record in an automated flow reaches an explicit terminal state within its SLA window — `DELIVERED`, `ACKNOWLEDGED`, `ESCALATED_TO_VOICE`, `ESCALATED_TO_DESK`, or `MANUAL_ATTENTION_REQUIRED`. Nothing remains in `PENDING` or `PROCESSING` past the window.
2. **4.2 A success return requires a real side effect:** Missing credentials, unreachable providers, or simulated paths must record a distinct status (e.g., `simulated`), never `status: "sent"`. Every consumer must branch on it.
3. **4.3 Strict idempotency:** Every outbound message carries a deterministic key (`incident_id + patient_id + channel + attempt_no`). Replayed webhooks and duplicate triggers never produce a second send. Copy the existing `billing.consume_voice_minutes` pattern (`wallet_transactions.razorpay_payment_id = 'voice_<call_id>'`).
4. **4.4 Deterministic fallback:** On `429`, `5xx`, rate limit, or timeout, the primary channel hands off to a configured secondary or human queue — never an ad-hoc runtime branch.
5. **4.5 Corrupt input is isolated, never fatal:** A malformed phone, missing contact, or opted-out record routes to `MANUAL_ATTENTION_REQUIRED` and the loop continues for remaining records.
6. **4.6 Immutable audit trail:** Every state transition appends `previous_state`, `new_state`, `reason_code`, `provider_message_id`, and a UTC timestamp. Append-only; no updates, no deletes.
7. **4.7 Tenant isolation is proven, not assumed:** Every new table carries `organization_id`. Every write endpoint filters by it. Every RLS `UPDATE` policy declares **both** `USING` and `WITH CHECK` (plus a matching `SELECT` policy so updates don't silently affect zero rows).
8. **4.8 Money has floors, ceilings, and one source of truth:** Balance mutations wrap in `greatest(0, …)`. Declared cap columns must be read by code. Plan prices, quotas, and overage rates live in exactly one place.
9. **4.9 No published secret is ever valid:** Credentials appearing in docs, examples, READMEs, or support tickets are rejected at startup. *(Compare against SHA-256 hashes or env validation — never commit a literal leaked secret string into source code to reject it.)*
10. **4.10 Trusted origins only (no SSRF / key exfiltration):** Never send `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, API keys, or internal HMAC headers to a URL read from a database row editable by tenants (e.g., `whatsapp_booking_settings.patient_portal_base_url`). Use a server-owned env var / explicit allowlist only.
11. **4.11 Log header & token redaction:** Reverse-proxy (Caddy) and application access logs must redact `Authorization`, `X-Api-Key`, `Cookie`, and webhook secret headers.

---

## 6. Rule 5 — Chaos, Replay & Incident-to-Tape Harness

1. **No live third-party calls in automated tests:** WhatsApp, voice, SMS, and payment providers sit behind a `NotificationGateway` / local fault-injecting proxy. Tests run against `ChaosGateway` with a fixed seed (`--chaos-seed=20270101` / `seed=42`).
2. **Virtual clock only:** No `sleep()` in tests. Escalation timers read an injectable `Clock` so a 15-minute window runs in milliseconds.
3. **Incident to tape:** Every defect found in staging or production becomes a permanent JSON fixture in `tests/chaos_harness/tapes/` before the ticket closes. First two canonical tapes:
   - Neoclinic call (`d21451bb…`, DID `9330483304`, 1m22s): Bengali audio sent to English-pinned STT with three contradictory language instructions.
   - Apex Clinic false recovery call (`d5279b58…`, 1 Jan 2027 `12:14 PM IST`): Stage 2 abandoned booking recovery dialed a patient who had already completed visit `9f067bf6…` the night before.
4. **Fail the test, not the vendor:** Update tapes in a separate commit from code changes.

---

## 7. Rule 6 — Deployment, Kill-Switches, Dependencies & Migrations

1. **6.1 Shadow mode first:** New escalation or routing logic on a live patient path launches in `SHADOW_LOG_ONLY` for 24–48 hours of real traffic before enabling.
2. **6.2 Kill-switches — Postgres flag rows first (NOT env vars):**
   - **An environment variable is not a kill-switch on Vercel** (env changes apply only to new deployments).
   - Because this system spans **three runtimes** (Next.js on Vercel, Supabase Edge Functions, and Python `omnirelay-voice` on Oracle VM), use a **Postgres flag table read at request time** as the single cross-runtime kill-switch. Vercel Edge Config may supplement Next.js-only UI flags; Vercel Instant Rollback is break-glass for bad deploys.
3. **6.3 Deploy verification is part of the change:** Confirm the deployed commit, serving region, and VM file parity (`git diff --ignore-cr-at-eol --stat` + `/health`) before closing the ticket.
4. **6.4 Migrations use expand and contract:** Five separate deploys: expand (add nullable) → dual-write → backfill in batches → switch reads → contract (drop old), with ≥1 deploy cycle between switch and contract.
   - Add columns **nullable** first (`NOT NULL` breaks still-running old code).
   - Non-volatile `DEFAULT` is catalog-only on PG 11+; volatile defaults rewrite the table.
   - For `NOT NULL` later: `ADD CONSTRAINT … CHECK (col IS NOT NULL) NOT VALID`, then `VALIDATE CONSTRAINT`.
   - Use `CREATE INDEX CONCURRENTLY` on live tables.
   - `SET lock_timeout = '3s'` before DDL, with retry.
   - Never `RENAME` in place.
5. **6.5 Dependencies are pinned and verified:** Pin every Python dependency with `==` (not `>=`). Verify every declared extra exists (pip silently ignores unknown extras like `pipecat-ai[silero]`). Before upgrades, snapshot `pip freeze > requirements.lock.txt`.
6. **6.6 Public claims must match code:** Any change to marketing copy, `llms.txt`, comparison tables, or FAQs requires a grep proving the code implements it.

---

## 8. Rule 7 — Dead Code Is a Defect

Before claiming a guard, gate, cap, or policy works, **grep for its call sites**. Zero call sites means the control does not exist, whatever the code says. Every PR touching a security control, entitlement gate, or limit states the number of call sites and names them.

---

## 9. The 6-Gate Automation & Agent Release Pipeline

Every AI agent, cron job, webhook, billing/refund flow, or WhatsApp/Voice automation runs through these 6 gates:

```text
[Gate 1: 2-Auditor Loop] → [Gate 2: Scoped Fix (RED→GREEN) + Expand DDL] → [Gate 3: Real-PG Chaos (pytest)]
       ↓
[Gate 6: Release Scorecard] ← [Gate 5: Live Env, Meta & VM Parity] ← [Gate 4: Real TS + Docker PG 17]
```

### Gate 1 — 2-Auditor Adversarial Convergence Loop (Read-Only)
1. **Auditor 1 (`code-reviewer`):** Functional bugs, state loss, cron starvation, swallowed errors, schema/`CHECK` mismatches, dead code, intent vs implementation.
2. **Auditor 2 (`security-reviewer`):** Independently challenges Auditor 1 (no rubber-stamping); verifies tenant isolation, auth/RBAC, SSRF, log redaction, races, replay protection, opt-out/TRAI compliance, and latest migration chain.
3. **Convergence:** Resolve all adjustments until both agree (`CONVERGED`) on every `file:line`, severity (`CRITICAL`/`HIGH`/`MEDIUM`/`LOW`), and verdict (`PASS`/`WARNING`/`FAIL`/`BLOCK`).

### Gate 2 — Scoped Fix & Expand-Only Migration
- Follow **Rules 2, 3, 4, 6.4, and 7** (one concern, allow-listed files, failing test watched first, atomic CAS claims, guard before claiming, no silent `{ error }`, single entitlement helper, no hardcoded infra fallbacks, durable Postgres nonces).
- **Typecheck gate (4 GB heap required on Windows):**
  ```powershell
  Set-Location 'c:\tmp\wt-preview'
  $env:NODE_OPTIONS='--max-old-space-size=4096'
  npx tsc --noEmit
  ```
  Must exit **`0`**.

### Gate 3 — Phase 1: Real-Postgres Transactional Chaos Tests (`pytest`)
Tests constraints, triggers, RPCs, idempotency, seeded matrices, anti-starvation, buried records (310+ noise rows), and **zero residue** inside `BEGIN ... ROLLBACK`:
```powershell
Set-Location 'c:\tmp\wt-preview'
& 'c:\Users\khurs\OneDrive\Desktop\Antigravity_Omnirelay\omnirelay-voice\.venv\Scripts\python.exe' `
  -m pytest tests/chaos_scenarios/ --chaos-seed=20270101 -v
```
**Pass bar:** `100%` passed, `0` failed, `0` residue.

### Gate 4 — Phase 2: Real TypeScript + Disposable Postgres 17 + Fault Injection
Tests actual production TS under HTTP `500`/timeout injection, missing env vars, true parallel `Promise.all` races (refunds, reviews, webhook nonces, OTP consume), opt-out/entitlement boundaries, payload sanitization, second-run dedupe, and clean container teardown:
```powershell
Set-Location 'c:\tmp\wt-preview'
.\node_modules\.bin\tsx.cmd tests/chaos_scenarios/ts/run_ts_agent_chaos.ts
```
**Pass bar:** `100%` passed against real Postgres 17 + PostgREST.

### Gate 5 — Live Env, External APIs & VM Parity
1. **Vercel Production env names** (never values!): `npx vercel env ls production`
2. **Pre-flight before fail-closed changes:** Verify required env var names exist on the Oracle VM (`130.210.29.75`) **before** deploying code that fails closed on them.
3. **Meta Graph API reality check:** Verify actual Meta template `status` **and** `category` (`MARKETING` vs `UTILITY`) against wallet preflight.
4. **Voice VM parity & health:** Confirm SHA-256 / `git diff --ignore-cr-at-eol --stat`, commit SHA, and `/health` (`{"status":"healthy",...}`), and verify Caddy access logs redact auth headers.

### Gate 6 — Release Scorecard Template
```markdown
## Release Verification Scorecard — <Feature / Fix Name>
- **Commit(s) / Baseline Tag:** `<sha>` (web) / `<sha>` (voice, if touched)
- **One-Concern Scope & Allow-List:** <files touched, +X/-Y lines>
- **Seed Used:** `<CHAOS_SEED>`
- **2-Auditor Verdict:** `PASS` | `WARNING` | `FAIL` | `BLOCK` (0 unresolved disagreements)
- **Global / Foundational Check:** All existing & future clinics? YES / NO
- **RED Test First:** <test name — confirmed failing before fix>
- **Call Sites Counted (for guards/limits):** `<count>` (`<file:line, ...>`)
- **TypeScript (`4 GB heap`):** `TSC_EXIT=0`
- **Phase 1 Real-PG Chaos (`pytest`):** X/X PASSED (0 residue)
- **Phase 2 Real-TS + Docker PG 17:** X/X PASSED (torn down)
- **Live Env / Region / VM Parity / Meta Category:** Verified (no secrets printed)
- **External Platform Caveats:** (be honest)
- **Final Launch Call:** `GO` (Production) | `GO` (Shadow/Pilot) | `BLOCK`
```

---

## 10. AI Agent Prompt Header

Paste into `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, and `.cursorrules` (both repos):

```markdown
## STRICT EXECUTION RULES

SCOPE: This is administrative clinic software — booking, reminders, billing,
reviews. It is not a medical device. Never introduce diagnosis, triage,
clinical advice, or lab interpretation, and never use those words to describe it.

1. Fix exactly ONE issue per prompt. Never batch audit items.
2. Edit ONLY the files listed in the prompt. No renames, no reformatting,
   no shared-type changes, no schema changes, no package.json edits.
3. Write a failing test that reproduces the bug BEFORE touching application code.
   Report that you saw it fail.
4. Budget: 150 changed lines and 2 application files for a logic fix;
   600 lines for a brand-new module. Cross-repo changes split into sequential
   single-concern PRs. Larger -> stop and ask.
5. Before claiming any guard, gate, or limit works, grep its call sites and
   report the count. Zero call sites means it does not exist.
6. Never return success without the side effect. A simulated or
   credential-less path must record a distinct status, and callers must
   branch on it.
7. Every new table carries organization_id. Every write endpoint filters by it.
   Every UPDATE policy declares both USING and WITH CHECK.
8. Never send privileged headers (SERVICE_ROLE_KEY, CRON_SECRET, API keys, HMAC)
   to tenant/DB-editable URLs. Redact auth headers in reverse-proxy/app logs.
9. Kill-switches and feature flags read from a Postgres flag table (shared across
   Next.js, Edge Functions, and Python Voice VM) — never process.env.
10. Migrations: expand and contract, one concern per migration, nullable first,
    never drop in the same release as the code change.
11. Pin dependencies exactly. Verify that any package extra actually exists.
12. Finish by confirming: relevant Golden/chaos tests pass, and invariants
    4.1–4.11 hold. If you cannot verify one, say so plainly.
```

---

## 11. Adoption Sequence (Next Steps)

| Window | Action |
|---|---|
| **Now (Day 1)** | Tag `baseline-verified-20270101` on **both** repos (`wt-preview` and `omnirelay-voice`). Add `.github/pull_request_template.md`. Update `AGENTS.md` prompt header. |
| **Week 1** | Fix Wave 1 defects one isolated RED → GREEN → Commit at a time (starting with today's `12:14 PM IST` false recovery call bug). |
| **Week 2** | Add `supabase test db` RLS tests for Golden Tests 1 & 5. Pin all 17 Python deps in `omnirelay-voice`. Redact `X-Api-Key` in Caddy logs. |
| **Week 3** | Add Golden Tests 2 & 3 (no false `sent`, wallet floor/cap). Remove dead entitlement code. Move cross-runtime kill-switches to Postgres flag table. |
| **Week 4** | Add `NotificationGateway` + `ChaosGateway` (`seed=42`) and record first JSON incident tapes (`d21451bb…` and `d5279b58…`). |
| **Month 2** | Add Golden Test 4 (Bengali STT). Shadow mode on first live routing change. Embed deploy commit/region verification into release routine. |

---

## 12. What This Rulebook Does Not Cover

Stated honestly, so nobody assumes coverage that does not exist:
- **It is not a substitute for authorisation design.** The rules catch regressions; they do not design a permission model.
- **It cannot prove absence of PHI leakage.** Only a data-flow review can.
- **It does not address the voice service's single-call-per-number limit**, which is a capacity decision, not a code defect.
- **The Golden test list is a starting five, not a suite.** It will evolve as it meets real traffic and should be amended by evidence rather than defended.

---

## Reference Test Files in This Repo
- [`tests/chaos_scenarios/conftest.py`](../tests/chaos_scenarios/conftest.py) — Deterministic `--chaos-seed` + `BEGIN ... ROLLBACK` Postgres harness
- [`tests/chaos_scenarios/test_cancellation_refund_invariants.py`](../tests/chaos_scenarios/test_cancellation_refund_invariants.py) — 4-hr cutoff, reschedule, refund CAS, seeded matrix
- [`tests/chaos_scenarios/test_alerts_otp_and_recovery_invariants.py`](../tests/chaos_scenarios/test_alerts_otp_and_recovery_invariants.py) — Morning brief, `operational_events`, OTP, reviews, opt-out channels
- [`tests/chaos_scenarios/test_admin_and_growth_agents_workflow.py`](../tests/chaos_scenarios/test_admin_and_growth_agents_workflow.py) — Admin/Growth workflows, anti-starvation, GEO gating, triggers, durable nonce
- [`tests/chaos_scenarios/ts/bootstrap_schema.mjs`](../tests/chaos_scenarios/ts/bootstrap_schema.mjs) — Disposable Postgres migration replay helper
- [`tests/chaos_scenarios/ts/run_ts_agent_chaos.ts`](../tests/chaos_scenarios/ts/run_ts_agent_chaos.ts) — 10-scenario real TypeScript chaos runner with HTTP fault injection & parallel race stress tests
