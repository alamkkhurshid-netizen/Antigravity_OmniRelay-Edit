# OmniRelay Google Maps, Reviews & Local SEO Module — Architecture & Reference

## 1. Strategic Architecture: Why Zero-VPS-Load Native Serverless
* **Decision:** Build natively inside `Omnirelay-main` (Next.js + Vercel Crons + Supabase + Resend + Meta WhatsApp) instead of self-hosting `synectus/OpenGMB` on the Voice AI VPS (`130.210.29.75`).
* **Why:**
  1. **Protects Voice AI Latency:** The Oracle Cloud VPS (`130.210.29.75`) runs real-time audio/WebSocket pipelines; Docker builds (~4 GB RAM) and extra Postgres/worker containers risk CPU/memory contention.
  2. **0% Extra Infra Cost & White-Label UX:** Single login inside `/app/reviews`, reuses existing `business_locations`, `googleapis`, `qrcode`, `lib/email/`, and `app/api/cron/reminders/route.ts`.
  3. **Multi-Vertical Ready:** Works for Clinics/Hospitals, Retail, and Hospitality using `business_locations`.

---

## 2. Phase 1: Automated Post-Visit Review & QR Engine *(Implemented & Deployed)*

Phase 1 requires **zero Google Business Profile API approval** and works from Day 1.

### Database Schema (`supabase/migrations/20261203180000_google_reviews_phase1.sql`)
* **`business_locations` extensions:**
  * `google_place_id text` — Auto-builds `https://search.google.com/local/writereview?placeid=...`
  * `google_review_url text` — Optional HTTPS override (falls back to `place_id`, then `google_maps_url`)
  * `review_automation_enabled boolean default false`
  * `review_delay_minutes integer default 120` (15–10080 min; default 2 hours post-visit)
  * `review_cooldown_days integer default 90` (1–365 days; prevents spamming repeat patients)
* **`review_requests`:**
  * Tracks every WhatsApp, Email, and Walk-in QR review touchpoint (`short_code`, `channel`, `status`, `scheduled_for`, `sent_at`, `clicked_at`, `failure_reason`).
  * Unique index on `(appointment_id)` prevents duplicate invites per visit; index on `(organization_id, customer_phone, sent_at desc)` enforces cooldowns.
* **`private_feedback`:**
  * Stores optional 1–5 star private feedback sent directly to clinic/store management (`resolved` flag for follow-up).
* **RLS:** Both new tables use `private.is_organization_member(organization_id, 'member')`.

### Code Map (Phase 1)
| Component | Path | Responsibility |
| :--- | :--- | :--- |
| **Link & QR Helpers** | `lib/reviews/links.ts` | `resolveGoogleReviewUrl()`, `generateReviewShortCode()`, `buildReviewLandingUrl()`, `buildLocationQrLandingUrl()`, `generateQrSvg()`, `generateQrDataUrl()` (uses `qrcode`). |
| **Sweep & Dispatcher** | `lib/reviews/dispatcher.ts` | `sweepCompletedAppointmentsForReviews()` + `dispatchDueReviewRequests()` (enforces cooldowns; sends WhatsApp + Email). |
| **Email Template** | `lib/email/templates.ts` | `renderReviewRequestEmail()` (`templateId: "review_request"`). |
| **Cron Hook** | `app/api/cron/reminders/route.ts` | Part 3 runs every minute on Vercel (`vercel.json`) to sweep ended visits and dispatch due invites. |
| **Tracked Landing Page** | `app/r/[code]/page.tsx` + `components/reviews/review-landing-client.tsx` | Handles both `rv_...` invite links and `loc-...` walk-in QR scans; logs `clicked_at`; renders Google-compliant non-gated page. |
| **APIs** | `app/api/reviews/route.ts`, `app/api/reviews/qr/route.ts`, `app/api/reviews/feedback/route.ts` | Dashboard KPIs/feed, manual invite send, feedback resolution, QR SVG/JSON export, and public private-feedback submission. |
| **Dashboard & Settings UI** | `app/app/reviews/page.tsx`, `components/reviews/reviews-dashboard-client.tsx`, `components/settings/locations-editor.tsx`, `components/app-shell/nav-config.ts` | Sidebar link (**Google Reviews**), KPI strip, Reception QR Poster downloader, Instant Invite form, Private Feedback inbox, and per-location settings. |

### Google Compliance & WhatsApp Guardrails
* **No Review Gating:** The *"Leave a Google Review"* button is **always visible** to every visitor on `/r/[code]`. Private management feedback sits separately below it and never hides or filters the Google link.
* **WhatsApp 24h Service Window (`WHATSAPP_REVIEW_TEMPLATE_NAME`):**
  * If `WHATSAPP_REVIEW_TEMPLATE_NAME` is set in Vercel, `dispatcher.ts` sends an approved Meta template (`{{1}}` name, `{{2}}` org name, `{{3}}` landing URL), which delivers even days after booking.
  * If unset, it falls back to a free-form WhatsApp text message (only delivered by Meta if the customer messaged within 24 hours). Email (`sendEmail`) always delivers independently if `customer_email` is present.

---

## 3. Phase 2 Blueprint: Official GBP Sync, AI Replies & Geo-Grid Rank Tracking *(Planned)*

Once Google approves **Basic API Access** on OmniRelay's single Google Cloud project, Phase 2 layers onto the same module:

1. **Google Business Profile API (`https://www.googleapis.com/auth/business.manage`):**
   * **Cost:** Free (`$0` API usage fees from Google).
   * **Single-App OAuth Model:** One approved OmniRelay Google Cloud project (`300 QPM` default Basic Access quota). Each clinic connects via OAuth into a `google_business_connections` table (mirroring `google_calendar_connections`).
   * **Approval Prerequisite:** Google starts new projects at `0 QPM` until manual Basic Access approval (requires a 60+ day verified GBP + product website).
2. **GBP Review Inbox + AI Reply Copilot (Healthcare-Safe):**
   * Syncs Google reviews into OmniRelay, generates AI-drafted replies with **1-click human approval**.
   * **Privacy Guardrail:** Reply prompts must never confirm someone was a patient or mention any diagnosis/treatment in public Google replies.
3. **Profile Guard & Weekly Google Posts:**
   * Schedule weekly Google Posts (doctor schedules, health camps, store offers) and alert owners on unauthorized external Maps edits (hours, phone, category).
4. **Local Geo-Grid Rank Tracking (Serverless DataForSEO):**
   * OmniRelay holds one prepaid **DataForSEO** account and runs a weekly Vercel Cron / Supabase Edge Function (`$0.0006` per Standard Queue SERP request).
   * Example cost: 3×3 grid (9 points) × 3 keywords × 4 weeks = 108 requests/month ≈ **\$0.065/month (~₹5.50/clinic/month)**, bundled into a ₹999–₹1,499/month clinic add-on.
5. **Automated Monthly "Patient Growth ROI" Report:**
   * Emails clinic owners a monthly summary combining GBP Performance Metrics (Calls, Direction Clicks, Website Clicks, Impressions), Review Velocity, and OmniRelay booking attribution.
