# Release Knowledge Record: `2027-01-02-copilot-slice2-goal-previews`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Read-Only P1 Doctor Leave Goal Card Preview (`lib/copilot/goal-card-previews.ts`, `app/api/copilot/goal-preview/route.ts`, `components/copilot/goal-card-panel.tsx`):**
  - Requires explicit absolute IST date selection (never silently defaults omitted date to today).
  - Strict doctor disambiguation and branch/shift scoping (reports untouched same-day bookings).
  - Channel **union** math (never sums WA + Voice), preserves per-appointment identity when siblings share 1 phone, separates prepaid vs pay-at-clinic counts (free reschedule first; refunds excluded), computes deterministic `snapshotHash`, checks `08:00-20:30 IST` calling window, and warns on low wallet or missing emergency template.
  - Strictly Zero-PHI aggregates; failed SQL reads return `status: "error"` / `partialErrors` instead of fake `0` counts.
- **Read-Only 5-Step Broadcast Preview:**
  - Interactive 5-step stepper (`Content`, `Audience`, `Channels`, `Timing`, `Summary`) accessible to `owner`/`admin` from `/app` Command Home.
  - Enforces honest **10 MB max** JPEG/PNG/WebP/PDF brochure cap + public CDN bucket Zero-PHI warning, strict `marketing_consent` checks, `care` (`08:00-20:30 IST`) vs `promotional` (`10:00-21:00 IST`) calling windows, illustrative Meta direct cost note, and phone/email/ABHA screening on draft notes.
- **AI Command Home Wiring (`components/dashboard/ai-command-home.tsx`):**
  - Adds `Preview Leave` and `Preview Broadcast` read-only toggle chips for `owner`/`admin` alongside existing direct links (`/app/campaigns`, `/app/quick-actions`).

## Safe Operating Limits
- **100% read-only:** zero DB migrations, zero writes, zero WhatsApp messages, zero Voice calls, zero refunds/charges.
- RBAC enforced server-side: `doctor_leave` allows `owner`/`admin` and linked visiting doctors (strictly scoped to own `resource_id`, fail-closed if unlinked); `broadcast` allows `owner`/`admin` only (`403` for `member` and visiting doctors).
- Email broadcasts are explicitly noted as not wired to `patient_profiles` yet.

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`).
- `npx tsx --test tests/*.test.ts` (**66/66 passed, 0 failed**, covering Section 6 10-patient synthetic fixture, union math, sibling shared-phone preservation, explicit date requirement, ambiguous doctor, fail-closed opt-out/patient/Care Pass/appointment/branch errors, `dormant` 90d parity, Layer-3 Care Pass opt-out, duplicate phone dedupe, and IST calling windows).
- Dual Santa Method audit: `code-reviewer` Round 3 **`GO`** + `security-reviewer` Round 2 **`GO`** (0 CRITICAL, 0 HIGH, 0 MEDIUM).
- `npm run knowledge:release-gate` verified on commit.
- Note (`R-35`): Live authenticated browser click-through was not run from CLI; verify `Preview Leave` and `Preview Broadcast` inside `/app` on `synthycon.com` after Vercel deploys.
