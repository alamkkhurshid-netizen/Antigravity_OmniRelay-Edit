# DESIGN.md — Synthycon Brand & UI Direction

Declarative design tokens and identity for Synthycon (clinic/hospital operations SaaS + Care Pass patient portal).

## Identity & Mood
- **Product:** Administrative clinic & hospital operating system (voice reception, 0% markup WhatsApp booking, multi-doctor OPD scheduling, Care Pass digital health diary).
- **Audience:** Indian clinic owners, doctors, reception teams, and patients on mid-range Android devices and desktop browsers.
- **Personality:** Calm, trustworthy, clinical-grade clarity, honest pricing, zero hype.

## Dials
- **ENERGY:** 2 (composed, purposeful accents; never loud/neon)
- **RHYTHM:** 2 (clear visual hierarchy between hero, proof, workflow, pricing, and workspace views)
- **MOTION:** 1 (functional micro-transitions only; respect `prefers-reduced-motion: reduce`)

## Color Tokens (Single Source of Truth)
- **CRM Primary Action Indigo:** `#2E37A4` (hover `#232A82`, tint `#EEF0FA`) — workspace primary CTA buttons, active tabs, and focus rings (matches live `app/globals.css`).
- **Brand Care Teal:** `#199A8E` (marketing/Care Pass accent) and **Deep Teal (Text/Buttons/WCAG AA):** `#0F766E` / `#148278` (5.47:1 on white).
- **Dark Navy Surface:** `#071426` / `#0B1F3A` (high-contrast wallet/hero headers & primary dark buttons).
- **Soft Tint Surface:** `#E8F3F1` / `#F8FAFC` (subtle tinted containers, alternating sections).
- **Borders:** `#E2E8F0` (slate-200) / `#E8F3F1`.
- **Body Text:** `#0F172A` (slate-900 primary), `#334155` (slate-700 secondary), `#475569` (slate-600 muted — never `text-slate-400` on light surfaces).
- **Semantic States (compact badges/validation text — never full-width rainbow buttons):** Emerald `#047857` (5.33:1 on white for solid pills/buttons), Amber `#B45309` (5.02:1 on white), Rose `#BE123C` (6.10:1 on white).

## Canonical Z-Index Ladder (App Workspace)
- `z-20`: Sticky topbar · `z-30`: Critical banner & mobile bottom nav · `z-40`: Floating Copilot/Guide FAB & nudge (never covers open drawers) · `z-45`: Mobile nav backdrop · `z-50`: Mobile nav drawer & standalone `PatientDirectory` drawer · `z-60`: `AppointmentDrawer` · `z-[70]`: `PatientDirectory` consultation `drawerOnlyMode` & open Guide panel · `z-[80]`: Dropdown menus (`More Actions`) · `z-[85]`–`z-[90]`: Portaled nested modals (`RxConfirmSheet`, `AlertDialog`, `ClinicalModal`).

## Typography
- Clean geometric/humanist sans loaded via Next.js font optimization (`font-sans`).
- Tabular/mono strictly for times (`09:30`), OTPs, currency ledgers, and IDs.
- Maintain clear heading hierarchy (one `h1` per page; no skipped levels; no decorative wide-tracked uppercase headings).

## Iconography
- **Healthcare-domain slots** (specialties, OPD, Rx, Labs, Vitals, Vaccinations, Care Pass): `<MedicalIcon />` (`components/icons/medical/index.tsx` — 49 normalized UIX `Stroke Rounded` `24x24` `currentColor` icons).
- **Generic UI chrome** (arrows, close, bell, edit, trash, calendar): `lucide-react`.
- **Avoid** generic `Sparkles` icons as decoration and avoid mixing a third icon library.

## Layout, Elevation & Overlays
- **Radii:** Cards `rounded-2xl` (16px), inner panels/buttons `rounded-xl` (12px) or `rounded-lg` (8px), pills strictly for status chips and compact filter toggles.
- **Shadows:** Selective `shadow-sm` / `shadow-xs` only to separate floating overlays or key focal cards.
- **Floating overlays:** Must never cover primary row actions on desktop or mobile; workspace scroll views reserve bottom safe padding (`pb-24`) when floating guides/install banners are present.

## Regulatory & Honesty Copy Rules
- Administrative clinic software only: never write "triage", "diagnosis", "clinical alerting", or "emergency notification system".
- Compliance certificates: always disclose truthfully that SOC 2 / ISO 27001 belong to infrastructure providers (Supabase, Vercel, Plivo, Razorpay) until Synthycon completes its own independent audit.
- Zero em dashes (`—`) in UI copy; use commas, colons, periods, or parentheses.
