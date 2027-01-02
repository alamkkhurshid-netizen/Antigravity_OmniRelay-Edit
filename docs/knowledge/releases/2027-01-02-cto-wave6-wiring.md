# Release Record — 2027-01-02 CTO Wave 6 Collect & Arrive Drawer Wiring & Hardening

## Summary
Additive, zero-breakage Wave 6 release wiring `CollectArriveSheet` cleanly into `AppointmentDrawer` (`More Actions` menu only — Classic CRM `Mark Arrived` primary button stays 100% untouched), adding a live authoritative fee `GET` endpoint, and closing every lifecycle/bubbling/fail-open race:

1. **Collect & Arrive API (`app/api/appointments/collect-arrive/route.ts`):**
   - Shared `resolveAuthoritativeFeePaise()` filtering `provider_location_assignments` by `active = true` ordered by `created_at desc`, integer/non-negative checks, and deterministic `updated_at desc` ordering on `provider_location_services`.
   - New RBAC/org-scoped `GET /api/appointments/collect-arrive?appointmentId=...` returning authoritative fee + `depositPaidBalanceDue`; returns early on `!canCollect` with `feePaise: null, paymentStatus: null, depositPaidBalanceDue: false` (zero fee/deposit metadata leaked).
   - `POST` enforces RBAC (`403`) strictly before business `409` checks (`deposit_paid_balance_due`, `fee_not_configured`).
2. **Collect & Arrive Sheet (`components/appointments/collect-arrive-sheet.tsx`):**
   - Click isolation (`ev.stopPropagation()` on both backdrop `z-[85]` & dialog), `data-state="open"`, `ev.preventDefault()` on `Escape` (guarded by `!busyRef.current`).
   - Fail-closed defaults (`canCollect = false`, `method = "none"`, `resolvedFeePaise = null`); explicit `feeLoadError` banner (`"Fee check failed. Arrive Only is still available."`); Cash/UPI & submit gated on `feeReadyForOffline` and `!loadingFee`.
   - `AbortController` checked before and after `await res.json()`; `mountedRef` + `activeIdRef` + `appointmentId` passed in `onCompleted`.
3. **AppointmentDrawer (`components/appointments/appointment-drawer.tsx`):**
   - Added `Collect Fee & Arrive` inside `More Actions` (`status === "confirmed"`), keeping existing `Mark Arrived` primary action intact.
   - Added `collectArriveOpen` to `Escape` guard & deps, guarded `onCompleted` with `drawerMountedRef.current && lastAppointmentIdRef.current === res.appointmentId`, and called `router.refresh()` on real update.
4. **Tests (`tests/cto-wave5-collect-arrive-api.test.ts`, `tests/cto-wave6-wiring.test.ts`):**
   - Full Wave 1–6 suite updated and passing.

## Verification
- `npx tsc --noEmit --incremental false`: verified clean (see task log)
- `tests/cto-wave1`..`cto-wave6`: **31/31 PASS** (verified in `task-56828`)
- Dual Independent Audit: `code-reviewer` R2 **`GO`** + `security-reviewer` R2 **`GO`** (0 Critical, 0 High, 0 Medium)
- `npm run knowledge:release-gate`: verified at commit/push
