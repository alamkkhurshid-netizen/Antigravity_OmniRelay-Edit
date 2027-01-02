# Release Record — 2027-01-02 CTO Wave 3 Read-Only Shell Upgrade & 28-Action Catalog

## Summary
Additive, zero-breakage Wave 3 (`5A` read-only shell upgrade) enhancing `/app` AI Home while keeping **Classic CRM 100% untouched** and zero DB migrations:

1. **Typed 28-Action Preview-First Catalog (`lib/copilot/actions-catalog.ts`):**
   - Single frozen catalog matching all **28 live `propose_*` tools** (`11` in `clinic-tools.ts` + `17` in `extended-tools.ts`).
   - Strict role filtering (`owner` = 28, `admin` = 26, `member` = 9, `visiting doctor` = 10) with zero privilege escalation.
   - Honest execution labels matching real server behavior: `Preview first`, `Draft only` (incl. `propose_gbp_review_reply` and `propose_recall_or_review_campaign`), `Handoff note` (`propose_send_patient_message`), `Link only` (`propose_geo_or_report_action`), and `Unavailable` (`propose_manage_voice_reminder`, noting patient-owned Care Pass reminders & Ops Recovery).
   - Honest copy on `propose_knowledge_or_fee_update` (`Owner or Admin required`, matching live server guards).
2. **Accessible Automations Catalog Modal (`components/copilot/actions-catalog-modal.tsx`):**
   - Full dialog focus management (capture opener, initial focus on Close button, `Tab`/`Shift+Tab` trap, `Escape`/backdrop close, restore focus on close).
   - Enforces `canOpenInlineGoals` + `behavior !== "unavailable"` + inline plan notice when `!copilotAllowed`.
3. **Top-Ribbon Doctor Filter & 4 Clickable KPIs (`components/dashboard/ai-command-home.tsx`):**
   - `All Doctors` dropdown filters KPIs and `Today's Schedule` table rows at `₹0` LLM cost.
   - Clicking `Booked Today`, `Online Paid`/`Online Visits`, `Pay at Clinic`/`Clinic Visits`, or `Needs Review` focuses and filters the matching section (with honest `"All clear: 0 items need review right now."` strip when empty and `!hasNonApptReadError`).
   - Early `if (!copilotAllowed) return;` guard on `handleSelectCatalogAction`; zero INR numbers exposed to non-admin roles.
4. **Tests (`tests/cto-wave3-shell.test.ts`):**
   - Exact 28/28 live tool parity, role matrix, honest behavior badges, zero `Sparkles`/`Bot`/em-dashes, focus trap, and `copilotAllowed` guards.

## Verification
- `npx tsc --noEmit --incremental false`: `TSC_EXIT=0` (pending final confirmation from `task-56599`)
- `tests/cto-wave1` + `wave2` + `wave3`: `18/18` passed prior to Round 2; re-run inside `task-56599`
- Dual Independent Audit: `code-reviewer` R2 **`GO`** + `security-reviewer` R2 **`GO`** (0 Critical, 0 High, 0 Medium)
- `npm run knowledge:release-gate`: verified at commit/push
