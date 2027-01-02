# Release Knowledge Record: `2027-01-02-copilot-slice4-calm-home`

- **Date:** 2027-01-02
- **RAG Impact:** `guide_only`
- **Verified Guide Articles:** `crm-2027-01-01-updates`, `quick-actions-command-bar`

## Product Areas Changed
- **Calm Daylight AI Home Cleanup (`components/dashboard/ai-command-home.tsx`):**
  - Applied the calm layout inspired by the reviewed Figma references: Greeting + `Calm View / Compact Desk` density toggle + `History & Reports` drawer trigger + `Classic CRM ✕` → conditional Attention Strip → 4 calm KPI cards (role-scoped, `0` LLM cost) → compact Mission Strip → clean Doctor Schedule table → bottom Ask composer with **3 quiet chips** (`Today's revenue`, `Doctor leave`, `Draft broadcast`), removing the duplicate 6-button row.
  - Enforces single solid `#2E37A4` primary CTA (`Recharge ₹1,000` when wallet is low, otherwise `Ask`).
- **90-Day Scoped Memory Recall & Erasure (`lib/copilot/memory-helpers.ts`, `app/api/copilot/memory/route.ts`, `components/copilot/memory-drawer.tsx`):**
  - `GET /api/copilot/memory`: strictly `expires_at > now()`, role- & `doctor_scope_id`-scoped, safe relative `/app` deep-link validation (blocks `//`, `/\`, external URLs, control chars).
  - `DELETE /api/copilot/memory?id=<uuid>`: Owner/Admin explicit erasure support inside own org.
- **Preferences & Opt-In Executive Reports (`app/api/copilot/preferences/route.ts`, `app/api/reports/monthly-summary/route.ts`):**
  - `GET`/`PATCH /api/copilot/preferences` bound strictly to caller's own `user_id` and verified `role_scope`.
  - Hardened existing `/api/reports/monthly-summary` with `owner`/`admin` RBAC (`403` for `member` / visiting doctors), `period=weekly|monthly`, `download=1` attachment mode, `Cache-Control: no-store`, and sanitized error messages.

## Safe Operating Limits
- Zero DB migrations required (uses the live 6 `copilot_*` tables already verified in production Postgres).
- Opt-in digest toggles persist preference only; no unrequested scheduled emails are sent.
- Live outbound workflow dispatch stays **off** (`COPILOT_WORKFLOW_LIVE_DISPATCH` unset).

## Verification Performed
- `npx tsc --noEmit` (`TSC_EXIT=0`).
- `npx tsx --test tests/*.test.ts` (**74/74 passed**, `copilot-slice4.test.ts` `3/3` re-verified after Round 1 fixes, covering `sanitizeMemoryHref` traversal/encoded-slash/length guards, dual-role RBAC scopes, Weekly vs Monthly report titles, CR/LF subject sanitization, and Zero-PHI `action_note` omission).
- Dual Santa Method Round 2 audit: `code-reviewer` **`GO`** (0 CRITICAL, 0 HIGH, 0 MEDIUM) + `security-reviewer` **`GO`**.
- `npm run knowledge:release-gate` verified on commit.
- Note (`R-35`): Live authenticated browser click-through was not run from CLI; please spot-check the Calm Daylight `/app` home, `Compact Desk` toggle, `History & Reports` drawer, and Weekly/Monthly HTML download on `synthycon.com`.
