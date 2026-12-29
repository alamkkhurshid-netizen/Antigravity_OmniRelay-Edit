# Synthycon Complete Clinic Demo Playbook

## 1. Demo Credentials & Reset
- **Clinic Owner / Front-Desk Login:** `demo@synthycon.com` / `Demo@2026!` (at `https://synthycon.com/login?switch=1`)
- **Visiting Specialist Login (Booked-Patient Isolation):** `demo-doctor@synthycon.com` / `Demo@2026!`
- **Live Patient Care Pass Phone:** `+91 93304 83304` (**Rajeshwari Devi, 55F**)
- **1-Click Reset Before Every Pitch:** Run `supabase/seed/demo_clinic_arogya.sql` in the Supabase SQL Editor. It resets Rajeshwari's report back to *Pending Doctor Review*, restores all 2-report sparklines, and prints the fresh `/p/<code>` Care Pass link in the SQL **Messages** output.

## 2. 5-Minute Live Walkthrough Script
1. **Clinic CRM & Multi-Branch Overview (`demo@synthycon.com`):**
   - Open `/app` → show **Arogya Care Polyclinic & Diagnostics** (2 branches, `Pro Growth + GEO`, active DPDP & KYC).
   - Open **Appointments** → show today's confirmed OPD + the cancelled 4:00 PM slot ready for No-Show Backfill.
2. **Smart Blood Report 3-Way Live Sync (`Rajeshwari Devi`):**
   - Open Rajeshwari Devi's latest report (**Doctor Smart Report View**) → show **Top-4 Priority Cards**, **+26% Creatinine 2-report SVG sparkline**, **Pattern Cluster** (`Kidney + blood/sugar`), and the pre-drafted 3-line message.
   - Open Rajeshwari's **Patient Care Pass** (`/p/<code>` from SQL output) on your phone/second tab → show **Pending Doctor Review**, **Organ Scorecards**, and **Lifestyle Tips** (*zero diagnosis*).
   - Click **Verify & Message** in the Doctor view → refresh Care Pass to show the live flip to **Reviewed by Dr. Aarav Sengupta** + delivered message.
3. **Booked-Doctor-Only Privacy (`demo-doctor@synthycon.com`):**
   - Sign in as `demo-doctor@synthycon.com` to show visiting consultants see **only** patients booked under their own name.
4. **Onboarding Manager & Compliance:**
   - Open `/compliance` (DPDP Act 2023, TRAI 1600/1601, CDSCO) and `/for-doctors` (`₹0` Visiting Doctor tier).
