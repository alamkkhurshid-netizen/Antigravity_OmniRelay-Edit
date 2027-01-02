# Release Record — 2027-01-02 CTO Wave 1 Safety Hardening

## Summary
Surgical, additive Wave 1 safety release guided by `SAFETY_AND_AUDIT_RULEBOOK_v2.md` with **zero behavior change to existing Classic CRM routes**:

1. **Fail-Closed Doctor Leave / Clinic Closure (`lib/quick-actions/engine.ts`):**
   - Halts immediately before mutating `appointments`, cancelling `reminder_events`, or sending WhatsApp notices if `schedule_exceptions` block fails.
   - Updates `appointments` sequentially **before** cancelling `reminder_events`, checks `reminder_events` errors (`ok: false` + honest partial-failure summary), and scopes both updates by `organization_id`.
   - 60-second dedupe guard preserves blocking for `ok: true, calendarUpdated: false` actions (`opd_delay`, etc.), blocks partial-failure retries (`ok: false, calendarUpdated: true`), and allows retries only when `ok: false && calendarUpdated === false`.
   - Honors `COPILOT_QUICK_ACTION_DRY_RUN=true` for WhatsApp sends with explicit dry-run wording; surfaces `waFailed` counts and sanitizes raw DB errors.
   - Keeps single-use proposal confirmation token contract explicit in `app/api/clinic-copilot/route.ts`.
2. **Additive Active-Organization Scope Helper (`lib/workspace-scope.ts`):**
   - Pure deterministic resolver (`resolveActiveOrgScope`), default-deny `canPerformEncounterAction`, and direct exact-org `fetchActiveOrgScope` (zero `.limit(20)` cap, rejects invalid/revoked explicit org without fallback, dual-role & solo-doctor safe).
   - Leaves existing `lib/workspace.ts` untouched (133 Classic CRM API routes unaffected).
3. **Zero-LLM `CARRIER_EXHAUSTION` Explainer & Prototype-Key Fix (`lib/copilot/error-explainer.ts`, `lib/whatsapp-delivery.ts`):**
   - Instant `₹0` plain-English explanation for `voice_carrier_recovery · CARRIER_EXHAUSTION` linking to `/app/operations`.
   - `Object.prototype.hasOwnProperty.call(...)` guards on both `EXTRA_KNOWN_ERRORS` and `whatsappFailure` (`mapped`).
4. **Floating Guide Pill Clearance on `/app` AI Home (`components/dashboard/ai-command-home.tsx`, `components/omni-relay-guide.tsx`):**
   - Mirrors `document.documentElement.dataset.aiHomeActive` to avoid `next/dynamic` mount races and hides the bottom-right floating pill strictly while AI Home is active on `/app` (reappears on `Classic CRM` and all subpages; `<SynthyconGuide />` stays mounted for `AskCopilotButton`).

## Verification
- `npx tsc --noEmit --incremental false`: `TSC_EXIT=0`
- `npx tsx --test tests/*.test.ts`: 82/83 passed before root `whatsapp-delivery.ts` prototype fix; `tests/cto-wave1-safety.test.ts` 9/9 passed after fix
- Independent Dual Audit: `code-reviewer` R2 `GO` + `security-reviewer` R4 `GO`
- `npm run knowledge:release-gate`: run before push
