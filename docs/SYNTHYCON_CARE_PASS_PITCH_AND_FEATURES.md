# Synthycon Care Pass — Pitch Narrative & Feature Playbook (`What · Why · How`)

**Product:** Synthycon Care Pass (Patient Companion PWA + Clinic CRM Sync)  
**Offer Positioning:** **₹199/month Membership — Complimentary (100% FREE for 12 Months)** exclusively from your Clinic  
**Annual Perceived Value:** ₹2,388 / patient / year — gifted free to registered patients

---

## 1. The Lucrative Offer Narrative: "₹199/Month — Gifted Free for 12 Months"

> **"As a valued patient of [Clinic Name], your ₹199/month Synthycon Care Pass (₹2,388/year value) is unlocked FREE for 12 months. This is a private, clinic-invited health pass — not available to the general public."**

### Why This Framing Wins for Both Patient & Clinic
- **Perceived Value (Not "Free Junk"):** Calling it *"Free forever"* lowers perceived value. Positioning it as a **₹199/month VIP Care Pass sponsored 100% by your clinic for 12 months** makes patients treat it like a club membership they want to protect and use daily.
- **Exclusivity & Scarcity:** By locking sharing by default (`Exclusive Non-Shareable Pass`), patients feel privileged to have access — and when they earn 2 share invites by completing healthy habits or referring 5 friends, those invites carry social status.
- **Compounding Clinic ROI:** Software + AI cost is ~**₹0.20 – ₹1.50 / patient / month**, while a single retained follow-up visit, lab test, pharmacy refill, or referred patient generates **₹500 – ₹5,000+** in clinic revenue.

---

## 2. Complete Feature Breakdown (`What · Why · How`)

### 2.1 Exclusive Non-Shareable Pass & Task-Gated Share Wallet
- **What:** Sharing the Care Pass is **locked by default**. Completing weekly goals (**5 clinic referrals**, **5 morning 6 AM missions**, or **75%+ Habit Score**) unlocks **2 limited share invites per week** (`SYNC-...` code), resetting weekly so patients keep earning fresh invites.
- **Why:** Prevents uncontrolled free-riding while turning your happiest, healthiest patients into a disciplined **word-of-mouth referral engine** for the clinic.
- **How:** Backed by `patient_share_invites` and `patient_referral_progress` in Supabase. Once eligible, the patient taps **Unlock 2 Share Invites Now** and shares via WhatsApp or Copy Link with a 2-use weekly cap.

### 2.2 First-Time Clinic Welcome Unlock + Mandatory 5-Field Signup
- **What:** On first open, the patient sees a **Care Pass Unlocked — Welcome to [Clinic Name]** screen, followed by a mandatory 5-field profile gate (**Full Name, Phone Number, Email, Age, Gender**), persistent login, optional `Sign Out`, and a dedicated Patient PWA (`patient-manifest.webmanifest`) so mobile home-screen installs open `/patient` directly.
- **Why:** Guarantees 100% clean, verified patient demographics for clinic CRM & future health-data/AI personalization while ensuring patients stay 1-tap logged in every day.
- **How:** `patient_accounts` enforces `profile_completed = true` via `/api/patient/workspace`; the dedicated PWA manifest sets `start_url: "/patient"`.

### 2.3 Active-Clinic Sync (`activeOrgId`) & Cross-Clinic Swipe Bookings
- **What:** DigiYatra-style swipeable booking cards showing all upcoming/past visits across Synthycon clinics, plus **Call to Book**, **WhatsApp Booking**, **Reschedule**, **Cancel**, and **+ Add Local Visit** (manual entry for external clinics).
- **Why:** Patients get one unified appointment wallet across every doctor they visit, while every reschedule/cancellation syncs immediately back to the **exact hospital/clinic CRM** without front-desk phone tag.
- **How:** Selecting or swiping a clinic card sets `activeOrgId`, scoping Call/WhatsApp buttons, reschedule slots, and clinic broadcasts to that exact organization. Reschedule/cancel verifies phone ownership and updates `appointments` atomically.

### 2.4 Clinic Broadcasts, Social Links & Pop-Up Camp Alerts
- **What:** Clinic-scoped broadcast feed supporting **YouTube, Instagram, and Facebook** post links, plus **Health Camp / Special Package / New Doctor Pop-Up Alerts** with quick close and notification badges.
- **Why:** Keeps patients engaged with *their* active clinic's camps, preventive packages, and educational videos — driving high-margin camp bookings at zero WhatsApp broadcast cost.
- **How:** Broadcasts filter by `activeOrgId` (`clinic_patient_resources`). Highlighted camps/packages trigger a dismissible pop-up modal stored in `localStorage`.

### 2.5 Today's Care Ring, Health Coins & Streak Multiplier (`1x / 1.5x / 2x`)
- **What:** Top-of-screen daily progress ring (`X/Y actions done`) paired with **Health Coins** and streak multipliers (**1.5x at 7+ days, 2x at 30+ days**) plus redeemable perks (**15% OEM Supplement, ₹100 Clinic Credit, Free Sugar Add-On**).
- **Why:** Creates a daily habit loop so patients open the app **every morning and night**, building a sticky, high-DAU patient base that clinics own.
- **How:** `patient_care_coins` + `patient_coin_ledger` track balances, streaks, and `CARE-...` reward voucher codes via `/api/patient/workspace`.

### 2.6 1-Tap Medicine Reminders, AI Handwritten Rx Scanner & Offline `.ics` Alarms
- **What:** One-tap `Taken (+10 Coins)` dose buttons, **Camera/Upload Handwritten Prescription Scanner** powered by Gemini AI, and **1-tap `.ics` Offline Calendar Alarms** that work even without internet.
- **Why:** Solves the #1 patient drop-off problem (forgetting doses or misreading handwriting), dramatically improving treatment outcomes and patient trust in the clinic.
- **How:** `/api/patient/scan-prescription` extracts medicines, dosages, and timings via Gemini; `/api/patient/alarm-ics` generates native calendar alarm files.

### 2.7 Early-Bird 6 AM Wake-Up Mission & 7-Day Habit Matrix
- **What:** Configurable 6 AM wake-up alarm with an interactive **Wake-Up Mission** (math/water/medicine check) to silence it, plus daily habit toggles (`Water`, `Walk`, `Meds`, `Sleep`) and a 7-day visual matrix.
- **Why:** Anchors the app to the patient's morning routine and builds longitudinal lifestyle data linked to their Care Score.
- **How:** Syncs daily habit states and 7-day history in `patient_habit_logs` with rest-day protection.

### 2.8 Personal Care Score (0–1000) & Vitals Trend Sparklines
- **What:** A live **0–1000 Care Score** calculated from habits, streaks, and wake-up missions, alongside **BP & Blood Sugar SVG Trend Sparklines** (`+15 Coins` per logged reading).
- **Why:** Turns raw numbers into a motivating health score patients want to improve weekly — and gives doctors structured home vitals trends before consultations.
- **How:** Vitals log to `patient_vitals_logs`; the UI computes the 0–1000 index and renders inline SVG sparklines.

### 2.9 Daily 60-Second Doctor Tip / Myth-Buster
- **What:** A rotating daily clinician-authored micro-card (e.g., hydration before BP meds, AQI walking safety, post-dinner glucose walk) that awards **+10 Health Coins** on read.
- **Why:** Gives patients a fresh reason to open the app every day while reinforcing credible, doctor-backed preventive care.
- **How:** `claim_daily_tip` records `daily_tip_claimed_date` in `patient_care_coins` so each daily tip is claimed once per day.

### 2.10 Family Care Hub (Parents & Kids)
- **What:** Multi-member profile switcher + **Family Care Hub** allowing the primary user to check on elderly parents' or children's daily care (`Check +5 Coins`) and switch into their medicines/appointments.
- **Why:** Healthcare in India is household-driven; managing parents and kids in one app multiplies daily retention and brings entire families into the clinic.
- **How:** Stored in `patient_family_members` and tied to `family_member_id` across reminders, vitals, and check-ins.

### 2.11 MedGemma AI Health Guide (Pop-Up Window) & Live AQI Radar
- **What:** AI health Q&A powered by **Google Gemini (`gemini-2.0-flash`)** combined with live **PIN-code AQI** from Open-Meteo, displaying answers in a clean **Pop-Up Result Modal** with a `Book Doctor →` CTA.
- **Why:** Gives patients safe, instant, localized answers (never diagnosing/prescribing) while converting worried symptom searches directly into clinic appointments.
- **How:** `medgemma_search` in `/api/patient/workspace` queries Gemini with PIN-code context and opens the structured pop-up modal.

### 2.12 Emergency & Medical Finder (Pop-Up Embedded Map + Call 108)
- **What:** Instant search and 1-tap chips (**Hospitals, Ambulance, Blood Banks, 24x7 Pharmacy, Lab/Diagnostics**) opening an **in-app Pop-Up Embedded Google Map** near the patient's PIN code plus a `Call 108` button.
- **Why:** Makes the Care Pass genuinely life-saving in emergencies at zero AI cost, cementing its spot on the user's home screen.
- **How:** Embeds Google Maps (`maps.google.com/maps?q=...&output=embed`) inside an in-app modal with direct `tel:108` and full-map fallback.

### 2.13 Patient Report Uploads → CRM Follow-Up Review Queue → Doctor Remarks & Push Messages
- **What:**
  - **Patient Side:** Dedicated **`Reports`** tab (sorted by date & time) + `Upload Reports or Scans` (PDF/JPG/PNG up to 15 MB) showing `Pending Review` / `Doctor Reviewed` badges, doctor remarks, and doctor-pushed messages.
  - **Clinic CRM Side:** **Upcoming Follow-Up & Patient Uploaded Reports** panel (`/app/appointments`) with automatic notifications, inline **Doctor Remark (`Post & Push`)**, and a **Push Note to Patient** composer.
- **Why:** Eliminates WhatsApp photo clutter for doctors and closes the clinical loop — patients upload blood tests from home, doctors review & reply in 10 seconds inside CRM, and patients see the remark permanently in their Care Pass.
- **How:** Uploads save to Supabase Storage (`clinical-documents`) and `patient_documents`, trigger `app_notifications`, and sync `doctor_remark` + `patient_doctor_messages` back to `/api/patient/portal`.

### 2.14 Synthycon OEM Curated Wellness & Supplement Picks + Clinic Pharmacy Store
- **What:** DPDP-consent-gated **Synthycon OEM Wellness & Supplement Picks** (affiliate offers, diagnostics packages) alongside the clinic's own **Pharmacy & Health Essentials Store** (`/[workspace]/store`).
- **Why:** Creates high-margin ancillary revenue (supplements, preventive blood panels, BP monitors) per active patient that more than pays for the entire platform cost.
- **How:** Controlled by `oem_wellness_offers` and `patient_consents.personalized_wellness_offers`.

---

## 3. Tech Stack, Dependencies & Monthly Per-Patient Cost

### Core Dependencies & Services
- **Frontend & APIs:** Next.js `16.2.6`, React `19.2.6`, Node.js `>=22.13.0` hosted on **Vercel**
- **Database, Auth & Document Vault:** **Supabase** (PostgreSQL + RLS + `clinical-documents` storage)
- **AI Engine:** **Google Gemini (`gemini-2.0-flash`)** via `@google/generative-ai` (MedGemma Health Guide + Handwritten Rx Scanner)
- **Messaging & Notifications:** **Meta WhatsApp Cloud API** (Care Pass invite/link & utility reminders) + in-app Pop-Up alerts + `.ics` offline alarms
- **Maps & Environmental Data:** **Google Maps Embed** (Emergency Finder) + **Open-Meteo** (free live AQI)
- **Payments & Monitoring:** **Razorpay / Cashfree** (store/deposits) + **Sentry** (`@sentry/nextjs`)

### Estimated Recurring Cost (Without AI Voice Calls)
| Cost Component | Base / Unit Rate | Notes |
|---|---|---|
| **Fixed Base Platform** (Vercel Pro + Supabase Pro) | **~\$45–\$70 / month (~₹3,800–₹6,000/mo)** | Shared across all clinics & patients |
| **App Usage** (DB, Coins, Habits, Vitals, Reports, Maps, `.ics`) | **~₹0.05 – ₹0.20 / patient / month** | Open-Meteo AQI, Maps Embed & `.ics` alarms are ₹0 |
| **AI Usage** (MedGemma Q&A + Rx Scanner via Gemini Flash) | **~₹0.15 – ₹0.50 / patient / month** | ~5–10 AI queries/scans per active patient per month |
| **WhatsApp Cloud API** (India Meta utility rate) | **~₹0.12 – ₹0.15 / message** | In-app notifications & `.ics` alarms minimize WhatsApp spend |
| **Blended Cost at 10,000+ Active Patients** | **~₹1.00 – ₹1.80 / patient / month** | Drops to **~₹0.50–₹1.00/patient/mo** at 50,000+ patients |
| **Store App Transition (Capacitor: Play Store + App Store)** | **\$25 one-time** (Google) + **\$99/yr** (Apple) | ~2–3 weeks packaging & review with zero Next.js rewrite |
