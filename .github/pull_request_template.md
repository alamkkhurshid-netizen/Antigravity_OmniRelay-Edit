### Change
- [ ] One concern only
- [ ] Files changed are within the allow-list
- [ ] Diff within budget (150 changed lines / 2 app files, new module ≤600 lines, or sequential cross-repo PR)
- [ ] No renames, reformatting, shared-type, or unrelated schema changes bundled in
- [ ] Regulatory boundary respected (administrative clinic software only — no diagnosis/triage/clinical alerting wording)

### Proof
- [ ] Failing test written first — watched it fail against baseline (RED → GREEN)
- [ ] New test passes; relevant `tests/chaos_scenarios/` / Golden Smoke Tests pass
- [ ] Call sites counted for any guard, entitlement gate, or limit touched: ____
- [ ] Flows exercised manually: ____________________

### Invariants (4.1–4.11)
- [ ] No record can remain in `PENDING`/`PROCESSING` past its SLA
- [ ] No success return without a real side effect (`simulated` is distinct from `sent`)
- [ ] Idempotency key present and deterministic
- [ ] Fallback path defined and tested
- [ ] Tenant isolation test passes (if a table or write endpoint changed; `USING` + `WITH CHECK` on `UPDATE`)
- [ ] Balance floor (`greatest(0, …)`) and cap enforced (if money is touched)
- [ ] Audit row records `previous_state`, `new_state`, `reason_code`, `provider_message_id`, UTC
- [ ] No privileged headers sent to tenant/DB-editable URLs; auth headers redacted from logs

### Deploy
- [ ] Flag/kill-switch read from Postgres flag table (not `process.env`)
- [ ] Shadow mode first, if touching a live patient path
- [ ] Migration is expand-only, or contract ≥1 deploy cycle after switch (`lock_timeout = '3s'`, nullable first)
- [ ] Dependencies pinned (`==`); declared extras verified to exist
- [ ] Pre-flight env var names verified on Vercel / Voice VM before fail-closed changes (never echo values)
- [ ] Post-merge: deployed commit, region, VM parity, and `/health` confirmed
- [ ] Public claims still match code behaviour
