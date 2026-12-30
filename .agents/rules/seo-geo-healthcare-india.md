# Synthycon SEO, GEO & Google Maps Healthcare Rule (India + Global)

Apply these rules whenever editing public clinic pages, JSON-LD schema, `llms.txt`, sitemaps, review automation, or GBP integrations:

1. **Zero Cannibalization & Clean Canonicals:**
   - `/clinics/[slug]` (and branch/doctor child pages) are the canonical public entity URLs for Google Search and AI crawlers.
   - `/book/[slug]` MUST carry `robots: { index: false, follow: false }` and MUST NOT appear in `app/sitemap.ts`.
   - Never emit programmatic city/locality hubs without at least 3 verified active real clinics.

2. **Multi-Branch & Doctor Schema Completeness (`lib/geo/schema-builder.ts`):**
   - Multi-location clinics emit `MedicalOrganization` / `MedicalClinic` with child branch nodes, `GeoCoordinates` (when `lat`/`lng` present), `hasMap` (`google_maps_url`), `openingHoursSpecification`, E.164 `telephone`, dynamic `availableLanguage` (never hardcoded), and `Physician` nodes with NMC/SMR/HPR registration identifiers when available.

3. **NMC Oct 2026 (`R-13014/01/2024-Ethics`) & Google Review Policy Safety:**
   - **No Review Gating:** Never filter or redirect patients away from Google Reviews based on star rating or sentiment. Keep Google Review CTA unbiased; keep Private Service-Recovery Pulse strictly separate.
   - **Completed-Only & Quiet Hours:** Automated review requests may only trigger for `status = "completed"` appointments and MUST be clamped to `09:00–20:00 IST` (`Asia/Kolkata`).
   - **Tenant Isolation:** Every `review_requests` dispatch and query MUST be scoped by `organization_id`.
   - **Zero-PHI Replies:** All GBP review replies and local posts MUST pass `validateZeroPhiReviewReply`.

4. **GEO & AI Citability (`/llms.txt` & `/clinics/[slug]/llms.txt`):**
   - Keep `llms.txt` factual, structured, and grounded strictly in `business_locations`, `booking_resources`, `organization_services`, and approved `rag_knowledge_items` (never invent prices, timings, or doctor credentials).
