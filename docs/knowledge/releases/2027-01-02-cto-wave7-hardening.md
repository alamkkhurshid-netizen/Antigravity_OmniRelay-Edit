# Release Record: 2027-01-02 CTO Wave 7 Runtime Hardening & Compact Banners

## Summary
Additive, zero-breakage Wave 7 release hardening WhatsApp credential validation at the source and compacting top Trial/KYC banners for narrow desktop and mobile screens (Classic CRM workflows untouched):

1. **Meta Credential Validation (`lib/whatsapp/meta-template-sync.ts`):**
   - Separate trim-before-coalesce fallback for `phoneNumberId` (`addr.address` then `conn.external_phone_number_id`) and `wabaId` (`extra.waba_id` then `conn.external_account_id`) so whitespace-only primary values fall back cleanly while non-empty malformed values fail closed.
   - Enforced `isValidMetaPhoneNumberId` on `phoneNumberId` unconditionally and on `wabaId` whenever non-empty (even when `requireWabaId: false`).
   - Wrapped both `extra.graph_api_version` and `process.env.WHATSAPP_CLOUD_API_VERSION` in `normalizeGraphVersion(...)` with static warning logs (no raw secrets or IDs logged).
2. **Compact Trial & KYC Banners (`components/app-shell.tsx`):**
   - Tightened `trialBanner` and `kycBanner` into compact 1-line strips (`px-3 py-2 mb-2.5 text-xs`) preserving `role="status"` and existing CTA `href` destinations.
   - Replaced `shrink-0` with `min-w-0 break-words text-xs font-bold` on banner titles to prevent mobile horizontal overflow.
   - Kept detail copy visible and wrapped on mobile for critical states (`past_due`/`expired` Trial and `critical` KYC) while hiding only non-critical details below `md`.
3. **Behavioral & Source Tests (`tests/cto-wave7-runtime-hardening.test.ts`):**
   - Mocked-Supabase runtime tests for bad `phoneNumberId`, bad required and optional `wabaId`, whitespace `addr.address` fallback, empty optional `wabaId`, malicious DB and env `graph_api_version`, `mapMetaTemplateStatus`, and AppShell banner checks.

## Verification
- `npx tsc --noEmit --incremental false`: `TSC_EXIT=0`
- `tests/cto-wave1`..`cto-wave7`: **35/35 PASS** (`UNIT_EXIT=0`, verified in `task-56897`)
- Dual Independent Audit: `code-reviewer` R2 **`GO`** + `security-reviewer` R2 **`GO`** (0 Critical, 0 High, 0 Medium, 0 Low)
- `npm run knowledge:release-gate`: verified at commit/push
