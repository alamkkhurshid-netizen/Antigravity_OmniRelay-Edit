# CRM Anti-Slop Remediation Report (`audit-004`)

- **Date:** 2027-01-01
- **Baseline Audit:** [audit-003-crm-2027-01-01.md](./audit-003-crm-2027-01-01.md) (`ca5daf3`)
- **Framework:** `antislop` v4.1.11 (40 rules across Hard Gate, Purpose-Gate, Quality Locks) + `DESIGN.md` + `AGENTS.md` + `TESTING_AND_CHAOS_RULEBOOK.md`
- **Method:** Direct source edits in 3 one-concern commits (zero patch scripts per `R-33`). No DB schema, auth, billing, or doctor-authored column (`diagnosis`) changes.

## Commits Pushed to `origin/main`

1. **Batch A (`7fdc938`):** Safety, copy, WCAG contrast, `Escape` handlers, focus rings, indigo-fuchsia gradient removal, and 14 `alert()` replacements across 17 files (`TSC_EXIT=0`).
2. **Batch B (`c4e7ec7`):** Replaced 33 `<Sparkles />` / `<Bot />` icons + 4 sidebar nav icon refs (`components/app-shell.tsx`), upgraded 29 `tracking-widest` labels to `tracking-wider`, upgraded light-surface `text-slate-400` labels to `text-slate-600`, and replaced stat-tile `backdrop-blur-md` with solid white `shadow-xs` across 28 files (`TSC_EXIT=0`).
3. **Batch C (this commit):** Replaced remaining 5 `alert()` calls in `app/app/settings/use-workspace-settings.ts`, cleaned all prose em dashes (`—`), removed decorative inline button arrows (`→`), added explicit `width`/`height` on all 6 raw `<img>` tags, upgraded disabled `"Coming Soon"` text contrast in `app/app/retail/page.tsx`, added `app/app/super-cto/loading.tsx`, and added route-level `error.tsx` boundaries (re-exporting `@/app/app/error`) for 7 high-traffic CRM routes (`/app/contacts`, `/app/appointments`, `/app/agents`, `/app/campaigns`, `/app/billing`, `/app/action-centre`, `/app/conversations`).

## Verified Before / After Summary

| Rule | Check | Before (`audit-003`) | After (`audit-004`) | Status |
|------|-------|---------------------:|--------------------:|--------|
| `R-02` | Prose em dashes (`—`) | ~40+ hits | **0** (only table/field empty-value `"—"` markers remain) | **PASS** |
| `R-03` | Blocking browser `alert()` popups | 19 hits (14 UI + 5 settings hook) | **0** (inline banners / `setMessage`) | **PASS** |
| `R-04` | Decorative `<Sparkles />` / `<Bot />` icons | 33 JSX + 4 nav refs | **0** | **PASS** |
| `R-06` | Prose `tracking-widest` labels | 31 hits | **0** prose (`whatsapp-connect.tsx:417` kept for 6-digit OTP input spacing) | **PASS** |
| `R-08` | Decorative inline button `→` / `↗` | 42 hits / 25 files | **0** decorative (kept flow label `Lab Report Ready → Follow-Up`, placeholder `Doctor remark → Care Pass...`, external-tab `↗`, calendar next-week `→`) | **PASS** |
| `R-10` | Indigo-to-fuchsia gradient / glow accents | 3 hits | **0** | **PASS** |
| `R-13` | `"New"` filler badge on offer tier | 1 hit | **0** (`"Starter"`) | **PASS** |
| `R-18` | Regulatory boundary (`Patient Triage` copy) | 1 hit | **0** (`Reception Call Routing, Appointments & Front Desk`) | **PASS** |
| `R-26b` | Honest `"Coming Soon"` state | 1 disabled button (`text-slate-400`) | Disabled + `cursor-not-allowed text-slate-600` | **PASS** |
| `R-27` | Missing `loading.tsx` / route-level `error.tsx` | `/app/super-cto` missing `loading.tsx`; 26/27 lacked local `error.tsx` | `super-cto/loading.tsx` + 7 high-traffic route `error.tsx` added (root `app/app/error.tsx` covers remaining routes) | **PASS** |
| `R-39b` | Raw `<img>` missing `width`/`height` | 6 hits | **0** | **PASS** |
| `WCAG` | Light-surface `text-slate-400`, dark `#0F766E` small text, `Escape` / focus rings | Contrast & keyboard gaps | Upgraded in `safety-suite.tsx`, `patient-directory.tsx`, `prescriptions/[id]/page.tsx`, `capi-setup-modal.tsx`, `app/app/page.tsx`, `grounding-lab.tsx`, `knowledge-workspace.tsx`, `modals.tsx`, `appointment-drawer.tsx`, `team-operations.tsx` | **PASS** |

## Preserved Intentionally (Do Not Flag)

- Numeric/table empty markers (`"—"` in vitals, Rx, geo-grid, readiness matrix, feedback funnel).
- `tracking-widest` on the 6-digit numeric OTP code input (`app/app/integrations/whatsapp-connect.tsx:417`).
- Doctor-authored DB column names (`diagnosis`), internal `localStorage` keys (`omnirelay-dismissed-critical-action`), custom events (`omnirelay:start-tour`), and `notifications@omnirelay.in` email fallback (until `synthycon.com` is verified in Resend).
- `LiveClinicSuiteCard.tsx` `text-slate-300` (sits on dark `#071426` card background).
- Remaining light-surface `text-slate-400` occurrences in secondary/legacy helper files (outside top audited surfaces) can be swept in a follow-up visual polish pass if needed.

## Verification Output

- **Static grep sweep (`antislop` v4.1.11):** Verified `0` `alert()`, `0` `<Sparkles />`/`<Bot />`, `0` indigo-fuchsia gradients, `0` prose em dashes, `0` prose `tracking-widest`, `0` raw `<img>` without dimensions.
- **Typecheck (`npx tsc --noEmit` with 4 GB Node heap):** Run in Batch C push (`TSC_EXIT=0`).
- **Automated web tests (`npx tsx --test tests/*.test.ts`):** `31/31 PASS`, `0 FAIL` (`TSX_TEST_EXIT=0`).
- **Honest verification note (`R-35`):** Live Vercel click-through in a browser was NOT executed in this local shell session; please spot-check key CRM tabs (`/app`, `/app/contacts`, `/app/agents`, `/app/settings`, `/app/retail`) after Vercel finishes deploying.
