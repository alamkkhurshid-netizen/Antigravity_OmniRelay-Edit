# Unified Vaccination Management System (Solo · Clinic · Hospital) Implementation Plan

> **For agentic workers:** Implementing Milestone V1 immediately on the unified V1+V2 schema so Solo Doctors, Pediatric/Family Clinics, and Hospitals share one clean immunization ledger (`immunization_records`, `vaccine_inventory_lots`, `vaccine_drives`).

**Goal:** Build a unified vaccination & immunization module serving Solo Doctors (2-tap quick log), Pediatric & Maternity Clinics (DOB-driven Indian IAP/UIP lifetime scheduler + QR Digital Vaccine Card), and Hospitals/Camps (batch/lot ledger & drive foundation), plus an interactive Pediatric IAP Vaccine Calculator on `/solutions/vaccination-followup-automation`.

**Architecture:** Deterministic JSON Indian Academy of Pediatrics (`IAP`) & Government `UIP` milestone calculation + pure Node HMAC-SHA256 certificate signing (`qrcode` QR output) wired into one unified Postgres schema with multi-tenant RLS (`private.is_organization_member`). Milestone V2 adds bulk CSV/Excel camp roster intake (`xlsx`) and high-speed Walk-In Nurse Camp Check-In Desk atop the same `vaccine_drives` and `vaccine_inventory_lots` tables.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Supabase PostgreSQL (RLS), Node `crypto` + `qrcode`.

---

## Milestone V1 (Immediate Build)

### Task 1: Unified Schema (`supabase/migrations/20261224140000_unified_immunization_system.sql`)
- Create `public.vaccine_inventory_lots`, `public.vaccine_drives`, and `public.immunization_records`.
- Enforce strict tenant isolation RLS (`private.is_organization_member(organization_id, 'member')`).
- Enforce unique `certificate_code` and `vaccine_drives (organization_id, drive_code)`.

### Task 2: Domain Engine (`lib/immunization/schedules.ts`, `lib/immunization/certificate.ts`)
- Deterministic IAP & UIP Birth-to-18yr milestone schedule generator (`generatePediatricSchedule(dobIso, program)`).
- Adult/Travel vaccine presets (`ADULT_VACCINE_PRESETS`).
- HMAC-SHA256 signed certificate token generator & constant-time verifier (`signVaccineCertificate`, `verifyVaccineCertificateSignature`) + QR Data URL helper.

### Task 3: Clinic CRM & Patient APIs (`app/api/immunization/route.ts`, `app/api/patient/immunization/route.ts`)
- `GET /api/immunization`: tenant-scoped records, active inventory lots, and drives.
- `POST /api/immunization`: `quick_log`, `apply_pediatric_schedule`, `mark_administered` (with atomic stock decrement + follow-up auto-close + follow-up creation), `add_lot`, `create_drive`.
- `GET /api/patient/immunization`: `verifyPatientPortalSession` endpoint returning Patient & Family Digital Vaccine Cards + QR verify links.

### Task 4: Public QR Certificate Verifier & SEO Converter (`app/verify/vaccine/[code]/page.tsx`, `components/seo/iap-vaccine-calculator.tsx`)
- Public `/verify/vaccine/[code]` card verifying cryptographic signature without exposing internal clinic notes or unmasked phone numbers.
- Interactive Birth-to-18yr IAP Calculator embedded inside `app/solutions/[slug]/page.tsx` when `slug === "vaccination-followup-automation"`.

### Task 5: CRM Immunization Panel & Patient Portal Vaccine Card
- `components/immunization/patient-immunization-panel.tsx` mounted in CRM Patient Directory (`app/app/contacts/patient-directory.tsx`).
- Digital Vaccine Card drawer/section inside `app/patient/patient-portal.tsx`.

---

## Milestone V2 (Planned Camp & Cold-Chain Extension)
- Bulk CSV/Excel camp recipient upload (`xlsx`) mapped onto `vaccine_drives`.
- High-speed Walk-In Nurse Administration Desk (`/app/campaigns` or `/app/vaccines`) with shelf-lot selection and automated WhatsApp QR Certificate blasts.
- Expiry (`< 30d`) & cold-chain temperature breach alerts into `app_notifications`.
