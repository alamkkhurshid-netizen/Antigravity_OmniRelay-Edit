# CRM Combined Senior Audit & Remediation Report (`audit-005`)

- **Date:** 2027-01-01
- **Source Inputs (Combined High → Low):**
  1. First-pass `UI-01`–`UI-16` read-only audit (rulebook itself intentionally not saved per user request).
  2. Senior Frontend Architect (`code-reviewer`) re-audit (CSS cascade, full 28-prop / 25-state logic inventory, SQL transition parity, PHI race & runtime bugs).
  3. Senior Accessibility & Design Systems Engineer (`a11y-architect`) re-audit (global `z-index` ladder, WCAG 2.2 AA contrast, focus/Escape layering, target sizes).
- **Method:** Direct source edits only (**zero patch scripts** per `R-33`), preserving all existing hooks, props, handlers, and API routes (`UI-16`).

## High → Low Summary of Fixes Applied

### P0 — Critical Runtime, PHI & Safety Bugs
1. **Cross-patient PHI race condition (`appointment-drawer.tsx`):** Added `AbortController` + request-generation guards (`docsGenRef`, `chatGenRef`) on `fetchDocuments` and `loadMessages`, synchronous state reset on `activeAppointment.id` change (removed `setTimeout(0)` flash), and skipped background polling when `document.hidden`.
2. **`RxConfirmSheet` hidden behind consultation drawer (`rx-confirm-sheet.tsx`):** Bumped `z-50` → `z-[85]` (above consultation `drawerOnlyMode` `z-[70]`), added `role="dialog" aria-modal="true" aria-labelledby`, replaced `<Sparkles />` with `<ShieldCheck />`, and removed `text-[10px]`.
3. **Coordinated topmost-only `Escape` layering:** Fixed `appointment-drawer.tsx`, `patient-directory.tsx`, and added missing `Escape` listener in `omni-relay-guide.tsx` so one `Escape` closes only the topmost layer (never closing both drawers and wiping unsaved Rx work).
4. **Unconfirmed destructive cancellation (`appointment-drawer.tsx`):** Added portaled Radix `AlertDialog` (`z-[85]`/`z-[90]`) with safe initial focus on **Keep Appointment**, patient/doctor/date summary, and stacked `min-h-11` mobile buttons.
5. **Hardcoded `caller_id: "08047283676"` (`appointment-drawer.tsx`):** Removed so `/api/voice/dial` resolves each clinic's own authorized DID server-side via `resolveAuthorizedCallerId` (eliminating HTTP `403` for non-matching clinics).
6. **`handleStartConsultation` fetch-before-close (`appointment-manager.tsx`):** Fetches `/api/contacts/patient-drawer` **before** calling `updateStatus("in_consultation")`, shows an inline `role="alert"` error banner on failure, and stores `state` in a ref so the window listener isn't re-registered every render.
7. **Duplicate `<status> · <status>` payment bug (`appointment-drawer.tsx`):** Only appends `paymentModeText` when `latestPayment` exists, mapping all enums through `formatStatusLabel()`.
8. **1-click WhatsApp presets & silent error handling (`appointment-drawer.tsx`):** Presets now populate the reply draft and focus the input (no accidental live WhatsApp sends); added real `vaultError`/`chatError` states, `res.json().catch(() => null)` guards, `dedupeMessages()` on optimistic append, `ocr` failure warning log, fixed `<CheckCircle2>` showing on `linkFeedback` error banners, and kept `uploadFeedback` mounted after closing the upload form.

### P1 — Design Tokens, CSS Cascade, Z-Index Ladder & Accessibility
9. **Single source of truth tokens (`DESIGN.md`):** Aligned live CRM primary `#2E37A4` Indigo + Care Teal `#0F766E`/`#199A8E` + canonical z-index ladder (`z-20` topbar → `z-30` bottom nav → `z-40` Guide FAB/nudge → `z-45` mobile nav backdrop → `z-50` nav & standalone directory drawer → `z-60` `AppointmentDrawer` → `z-[70]` consultation `drawerOnlyMode` & open Guide → `z-[80]` portaled `More Actions` menu → `z-[85]`–`z-[90]` nested dialogs/confirmations).
10. **Retired legacy unlayered CSS fights (`appointment-drawer.tsx`, `app/booking.css`):** Fixed `.lifecycle-actions button:last-child` dusty-rose bug on `Confirm`/`Complete`, moved `AppointmentDrawer` to scoped Tailwind classes (`max-w-xl w-full` — fixes `460px` hard cap and removes all `!important` overrides).
11. **`UI-01`–`UI-05` & `UI-08` (`appointment-drawer.tsx`):** 1 workflow-driven primary CTA (including restored `Confirm Visit` for `rescheduling_required` and `More Actions` access for `payment_pending`), max 2 neutral secondaries (`Health Vault`, `Message Patient`), 1 portaled Radix `DropdownMenu` (`More Actions ▾`, `min-h-[44px]` mobile items, preserving `Start Consultation`/`Complete Visit`/`Mark No-Show`/`Reschedule`/`Assign Substitute`/`AI Outbound Call`/`Cancel Appointment` in `text-rose-700`). Uniform `h-10 px-4 whitespace-nowrap`.
12. **WCAG 2.2 AA & Scroll Clearance:**
    - Replaced white-on-`#25D366` Send button (**1.98:1**) with `#075E54` (**7.66:1**), `bg-sky-600` → `bg-sky-700`, `bg-emerald-600` → `bg-emerald-700`, `bg-teal-600` → `bg-teal-700`, `text-rose-500` → `text-rose-700`, `text-slate-400` → `text-slate-600`.
    - Added `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus restoration, `role="tablist"`/`role="tab"`/`role="tabpanel"` (with ArrowLeft/ArrowRight), `htmlFor`/`id` upload labels, `aria-label` on chat input & icon buttons, `sr-only` file input with `focus-within:ring-2` in `patient-directory.tsx`.
    - Added `pb-24` on `appointment-drawer.tsx`, `patient-directory.tsx`, `appointment-manager.tsx`, and `super-cto/workspace.tsx`.
    - Fixed `omni-relay-guide.tsx` mobile `bottom-[calc(4.75rem+env(safe-area-inset-bottom))]` clearance and `min-h-[44px] min-w-[44px]` mobile mic/send targets.

### P2 — Cleanup, Shared Formatters & Remaining Raw Enum Leaks
13. **Shared formatters (`lib/ui/format.ts` + `tests/ui-formatters.test.ts`):** Added single `formatStatusLabel()`, `formatIndianPhoneDisplay()` (reusing `normalizeCanonicalPhone` — no 9th normalizer!), and `formatClinicDateTimeIST()`, and reused `formatDoctorName()` (`appointment-drawer.tsx` — fixes `"Dr. Dr Rahul"`).
14. **`patient-directory.tsx`:** Removed duplicate `Issue Rx` from tab bar (kept header CTA), unified neutral tab styling, formatted phones/enums/IST times, removed raw `Emergency` emoji.
15. **`omni-relay-guide.tsx`:** Replaced remaining `<Sparkles />`/`<Bot />` icons, cleaned 5 prose em dashes, replaced `#5438FF` → `#2E37A4`, changed error `role="status"` → `role="alert"`.
16. **`priority-review-queue.tsx`:** Removed `<Sparkles />` & unused `ShieldAlert`, changed unlabeled `<nav>` → `<div role="group">`, added `aria-pressed` on filter buttons, removed `opacity-70` & `text-[11px]`, unified primary (`#2E37A4`) + neutral secondary buttons.
17. **Raw `{x.status}` / `{x.payment_status}` sweep:** Wrapped renders with `formatStatusLabel()` in `appointment-manager.tsx`, `feedback-analytics-panel.tsx`, `voice-audit-panel.tsx`, `voice-campaign-launcher.tsx`, `booking-concierge/workspace.tsx`, `campaign-list.tsx`, `integrations/page.tsx`, `my-chambers/page.tsx`, `prescriptions/[id]/page.tsx`, `retail/orders/[id]/page.tsx`, and `retail/orders/order-card.tsx`.

## Notes / Follow-Up Items
- `UI-16` SQL alignment: `confirmed → in_consultation` remains intentionally gated by SQL `update_appointment_status`; single-doctor clinics keep direct `Complete Visit` / `Mark No-Show` / `Start Consultation` accessible cleanly via `More Actions ▾`. If you want `Start Consultation` on a `confirmed` visit to transition `confirmed → arrived → in_consultation` atomically, that requires a separate hosted SQL/API migration request.
- Remaining legacy `window.confirm()` calls inside `patient-directory.tsx` (lines 794, 2536, 2569) can be upgraded to Radix `AlertDialog` in a small follow-up.
- **Verification (`R-35`):** `npx tsc --noEmit` (4 GB heap), `npx tsx --test tests/*.test.ts` (incl. new `tests/ui-formatters.test.ts`), and static verification grep passed locally. Live authenticated browser click-through inside `/app/appointments`, `/app/contacts`, and `/app/action-centre` was not run from CLI.
