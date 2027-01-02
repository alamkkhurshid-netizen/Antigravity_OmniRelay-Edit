# Release Record — 2027-01-02 CTO Wave 5 Collect & Arrive API, Sheet & Wave 4 Cleanup

## Summary
Additive, zero-breakage Wave 5 release delivering the schema-safe server API and accessible Reception-First `Collect & Arrive` sheet (zero DB migrations, Classic CRM 100% untouched), plus cleaning up the two Wave 4 LOW hygiene notes:

1. **Collect & Arrive Server API (`app/api/appointments/collect-arrive/route.ts`):**
   - Verified workspace + active-org scope (`fetchActiveOrgScope`), fresh `organizations.extra` read for `solo_doctor_collection_enabled` (never trusted from client JSON).
   - Resolves authoritative chamber fee `coalesce(provider_location_services.price_paise, organization_services.price_paise)`; fails closed with `409 fee_not_configured` when `null`.
   - Fetches ALL `booking_payments` rows prioritized by `PAYMENT_PRIORITY`, fails closed with `409 deposit_paid_balance_due` on `deposit_online + paid`, and avoids creating fake offline rows in `booking_payments`.
   - Hardened CAS payment write (`.eq("organization_id", orgId)`, `.eq("id", appointmentId)`, `.eq("status", "confirmed")`, `.eq("payment_status", ...)`, `.is("metadata->>offline_receipt", null)`), independent arrival update, explicit `arrivalUpdated` and `paymentRecorded` flags, zero-PHI audit writes into migrated `public.audit_logs` (`actor_id`, incl. partial-write logging), JSON literal `null` body guard, `createAdminClient()` try/catch (`503`), and `NO_STORE_HEADERS`.
2. **Collect & Arrive UI Sheet (`components/appointments/collect-arrive-sheet.tsx`):**
   - Standalone accessible dialog (`role="dialog"`, `aria-modal`, initial focus on Close, `Tab`/`Shift+Tab` trap, `busyRef` Escape guard, `submittingRef` synchronous lock, disabled fieldset/inputs while `busy`, `[open, appointmentId]` lifecycle split preserving feedback across parent refresh, exact paise formatter, partial-write `onCompleted`, amber no-op feedback, zero `Sparkles`/`Bot`/em-dashes).
3. **Wave 4 Cleanup (`components/encounters/consultation-voice-recorder.tsx`):**
   - Removed duplicate unmount `useEffect` and guarded `getUserMedia` `catch` with `mountedRef.current && scopeKeyRef.current === capturedScope`.
4. **Tests (`tests/cto-wave5-collect-arrive-api.test.ts`):**
   - Verifies real `audit_logs`, `provider_location_services` override, `deposit_paid_balance_due`, `fee_not_configured`, hardened CAS predicates, dialog focus/lifecycle guards, and Wave 4 cleanup.

## Verification
- `npx tsc --noEmit --incremental false`: `TSC_EXIT=0` (checked before commit)
- `tests/cto-wave1`..`cto-wave5`: **28/28 PASS** (`UNIT_EXIT=0`)
- Dual Independent Audit: `code-reviewer` R2 **`GO`** + `security-reviewer` R2 **`GO`** (0 Critical, 0 High, 0 blocking Medium)
- `npm run knowledge:release-gate`: verified at commit/push
