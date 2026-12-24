# Synthycon Care Pass — Patient Super-App Architecture & Figma UI Registry

> **Living Specification (`docs/patient-interface.md`)**  
> Purpose: Centralize the complete module framework, navigation shell, technical constraints, phased roadmap, and per-module **Figma UI design links** so modules can be developed incrementally without losing context, regressing live clinic features, or cluttering the mobile UX.

---

## 1. Super-App Vision & Core Shell Strategy

Synthycon Care Pass starts as a clinic-gifted Patient Health Vault (`/patient`, `care.synthycon.com`) and evolves cleanly into a **10-module Patient & Family Health Super-App** powered by Myna Voice AI, Gemini Vision/Live, and Capacitor native mobile hooks (`com.synthycon.care`).

### Top-Level Commercial Tiering, Year-1 Retention Gate & Identity Rules

#### Tier 1: Free Core Clinic Care Pass (Year 1 Sponsored + Activity Renewal)
- **Eligibility:** **100% Free in Year 1** as long as the patient's clinic / hospital / doctor maintains an active Synthycon subscription.
- **Post-Year-1 Retention Rule:** Free tier continues automatically after Year 1 only when the user meets tracked Synthycon engagement criteria:
  - Clinic referrals sent & converted
  - Doctor referrals / invites
  - Active app usage cadence & streaks
- **Post-Year-1 Fallback:** If renewal criteria are not met after Year 1, non-essential Care Pass features lock/downgrade cleanly while **appointment Booking in the app always remains free and accessible**.
- **Included Free Core Features (Already Built):**
  1. **Vault** (`PAT-ID` & unique phone number identity, 5-field profile, Family Member linking via `PAT-ID`/phone, Doctor linking, BP/Sugar/Weight logs, Digital Rx & `.ics` alarms, MedGemma & AQI)
  2. **Reports** (Lab/scan uploads, Doctor Reviewed badges, remarks, push messages)
  3. **Urgent Chat** (Doctor Direct 24h free window + Clinic Desk + Emergency Override)
  4. **Bookings** (DigiYatra cross-clinic visits, Schedule/Reschedule/Cancel, DPDP privacy controls)
  5. **Curated YouTube Fitness Videos (Free Section)** — Synthycon-curated & edited condition-safe exercise playlists.

#### Tier 2: Synthycon Plus (Paid Add-On Tier on Top of Core Care Pass)
1. **Meditation & Sleep Application** (sleep tracking, bedtime/wake alarms, calm meditation/breathing tracks, recovery score)
2. **To-Do & Advanced Reminder Application** (dedicated **Alarm App**, universal custom reminders + **Two-Step AI Medicine Call Automation** `T+0` + `T+10m` parent confirmation & child notification sync)
3. **Food & Calories Tracking + AI Dietitian** (daily calorie budget, Indian meal logs, Gemini Vision meal photo analysis, personalized AI dietitian guidance)
4. **Fitness Add-On Capabilities** (Daily 4–5 workout photo Gemini calorie/exercise sheet, Smartwatch/Wearable Health Connect/HealthKit analytics sheet, and **Live 1:1 AI Video Coach** via Multimodal Live / cost-optimized Realtime API)

#### Care Hub Discovery Decision (Locked)
- **Option A Selected:** Paid Plus Add-On modules (**Meditation & Sleep**, **To-Do & Two-Step AI Calls**, **Food/Calories & AI Dietitian**, **Fitness AI Photo/Watch/1:1 Video Coach**) appear cleanly inside **Care Hub** with subtle **`Plus`** badges and an interactive 1-tap preview/upgrade drawer — keeping **Home** focused 100% on daily vitals, adherence, and visits.

#### Patient Identity Graph (`PAT-ID` + Unique Phone Number)
- Once onboarded, any user can add **family members** (`patient_guardians`) or **doctors** using either **`PAT-ID`** or **mobile phone number** as the unique primary identifier, paired with their complete demographic profile.

### Top-Level Navigation Shell (Always 5 Clean Floating Pill Tabs)
To prevent an endless vertical feed as new modules are added, the Patient UI always keeps a clean **Floating Pill Bottom Dock** (`max 5` items):

| Bottom Tab | Primary Role | What Lives Inside |
|---|---|---|
| **1. Home (Today)** | Daily Snapshot & Quick Log | Greeting + Avatar header, Hero **Care Score** bar, **2×2 Insights Grid** (BP, Blood Sugar, Today's Doses, Health Coins), Personalized Care Routine card, 7-day trend |
| **2. Care Hub** | Super-App Module Launcher | Modular grid opening dedicated drawers/sub-views: **Medication & Call Automation**, **Alarm App**, **Sleep**, **Calories**, **Fitness (YouTube / Photo Log / Live Video / Watch)**, **To-Do & Custom Reminders**, **MedGemma & AQI**, **Wellness Store** |
| **3. Reports** | Clinical Diagnostics Vault | Upload lab/imaging reports, `Doctor Reviewed` / `Pending Review` badges, doctor remarks & push messages |
| **4. Urgent Chat** | Live Clinic & Doctor Messaging | WhatsApp-style **Doctor Direct** (`24h` free post-visit window), **Clinic Desk**, and **Emergency Override** |
| **5. Bookings** | Visits, Rx & DPDP Rights | Cross-clinic DigiYatra swipe cards, schedule/reschedule/cancel, 2-Page Digital Rx PDFs, DPDP export/erasure requests |

---

## 2. Live Foundation Already in Codebase (Preserve 100%)

| Component / Route / Migration | Current Capability |
|---|---|
| `app/patient/page.tsx` & `app/patient/patient-portal.tsx` | Mobile-first PWA container, DPDP token/cookie vault, `?demo=portal` interactive preview, Left Portfolio Sidebar with avatar upload, 4-tab layout |
| `components/patient/patient-workspace-enhanced.tsx` | 5-field patient profile (`patient_accounts`), Family Hub (`patient_guardians`), BP/Sugar/Weight vitals + sparklines, Health Coins & Streaks, 7-day Habit Matrix, AI Rx Scan, Offline `.ics` alarms, MedGemma Guide, Local AQI |
| `app/api/patient/portal/route.ts` & `app/api/patient/workspace/route.ts` | Authenticated patient portal fetch, vitals logging (`add_vitals_log`), profile save, reminders, coins, bookings |
| `app/api/patient/scan-prescription/route.ts` & `lib/ai/model-resolver.ts` | Gemini Vision Rx extraction + auto-resolving rolling Gemini/Groq model fallback |
| `supabase/migrations/20260801124500_allow_guardian_managed_patients.sql` | Guardian / Family linking foundation (`patient_guardians`) |
| `supabase/migrations/20261206110000_patient_habits_and_alarms.sql` | Habit state + alarm schedule persistence |
| `capacitor.config.ts` & `docs/android-play-store-alarm.md` | Native Android wrapper (`com.synthycon.care`) for lock-screen alarms (`AlarmManager`) and future Health Connect / HealthKit wearable bridges |

---

## 3. Complete Super-App Module Inventory (Framework Ready -> Incremental Rollout)

### Core Free Clinical Modules (Phase 1 Visual Redesign First — Live Today)
1. **Health Vault & Care Pass Home**
   - `PAT-ID` & unique mobile identity, 5-field profile (`name`, `phone`, `age`, `gender`, `email`, `pin_code`), Care Score progress bar, `2×2` Vitals/Coins/Doses grid, Family member & Doctor linking via `PAT-ID`/phone, slide-up bottom drawers for logging BP, Blood Sugar, and Weight.
2. **Reports & Doctor Remarks**
   - Chronological PDF/photo lab uploads (`patient_documents`), doctor review status & remarks, push messages.
3. **Urgent Clinical Chat**
   - Real-time Doctor Direct vs Clinic Desk vs Emergency tabs synced with clinic CRM.
4. **Bookings & Digital Rx**
   - DigiYatra appointment cards, 1-tap reschedule/cancel, Digital Rx schedule slots (`Morning · Noon · Evening · Bedtime`), DPDP requests (always open even post-Year 1).

### Paid Add-On Modules (Plus Tier — Scaffolded Inside **Care Hub** Modular Registry)

#### 5. To-Do App + Medication Two-Step AI Call Automation + Family Guardian Sync *(Paid Add-On)*
- **Use Case:** A family member living away (e.g., son/daughter) links via **`PAT-ID`** / Guardian invite (`patient_guardians`) and schedules parent medication times (e.g., `10:30 AM`).
- **Automated Two-Step Calling Flow:**
  1. **Call 1 (`T+0`, e.g., `10:30 AM`):** Myna / Synthycon Voice places an automated outbound call in the parent's preferred language reminding them to take the scheduled dose.
  2. **Call 2 (`T+10 min`, e.g., `10:40 AM`):** Follow-up verification call asks *"Have you taken your medicine?"* (DTMF keypress `1` or natural voice `"Yes"`).
  3. **Live Family Sync:** Confirmation writes immediately to adherence logs (`Taken · Confirmed at 10:41 AM`), notifies the child's app in real time, and alerts/escalates if unconfirmed after retries.
- **Customizability:** Patient or guardian can customize dose times, callback delay (`5 / 10 / 15 min`), voice vs WhatsApp fallback, and snooze rules.

#### 6. Dedicated Alarm & Morning Routine App *(Included in Plus Reminder/Sleep Suite)*
- **Features:** Fully customizable recurring alarms (Early Wake-Up, Medication, Hydration, Fasting Window, Bedtime) with custom ringtones, labels, days-of-week recurrence, snooze, and optional verification missions.
- **Platform Note:** Web PWA exports `.ics` calendar alarms + foreground audio; true background lock-screen override uses the native **Capacitor** wrapper (`SCHEDULE_EXACT_ALARM` + `USE_FULL_SCREEN_INTENT` on Android, Alarm/Local Notifications on iOS).

#### 7. Meditation & Sleep Tracking Application *(Paid Add-On)*
- **Features:** Target bedtime & wake schedule, logged sleep duration, quality rating, consistency streak, weekly sleep chart, guided meditation tracks, and wearable sleep import (once watch sync connects).

#### 8. Food, Calories Tracking & AI Dietitian *(Paid Add-On)*
- **Features:** Daily calorie budget, meal buckets (Breakfast, Lunch, Evening Snack, Dinner), hydration glasses counter, quick Indian meal presets, Gemini Vision meal-photo calorie estimation, and interactive AI Dietitian Q&A/meal tuning.

#### 9. Fitness Super-Module *(Free Curated Videos + Paid AI Add-Ons)*
1. **Curated YouTube Therapy & Exercise Library *(FREE Core)*:** Admin/doctor-curated embedded YouTube playlists with Synthycon edits tagged by condition (diabetes walk, knee rehab, posture, prenatal, light cardio).
2. **Daily Exercise Photo Journal + Gemini Vision Calorie Sheet *(Paid Add-On)*:** User captures/uploads **4–5 workout photos/day** -> Gemini Vision analyzes posture/activity, estimates duration & calories burned -> appends structured rows into a **daily/weekly Exercise & Calorie Sheet** in Supabase.
3. **Live 1:1 AI Video Form Coaching *(Paid Add-On)*:** Real-time camera stream providing live spoken posture & rep correction (*"doing right or wrong"*).
   - *Architecture Note:* Implemented via **WebRTC / Multimodal Live Video+Voice API** (Gemini Multimodal Live API for lowest COGS, or OpenAI Realtime) gated by tier/minutes quota due to streaming token cost.
4. **Smartwatch / Wearable Sync + Unified Analytics Sheet *(Paid Add-On)*:** Syncs steps, heart rate, active calories, and sleep into a unified patient metrics sheet + trend analysis.
   - *Platform Note:* Requires native bridge (**Health Connect on Android / Apple HealthKit on iOS via Capacitor**, plus optional Web Bluetooth for supported BLE bands) because browser PWAs cannot read Apple Watch or Wear OS background sensors directly.

#### 10. Universal To-Do & Custom Reminders Hub *(Paid Add-On)*
- **Features:** Personal daily health & lifestyle checklist (walk, fasting test prep, water, medicines, doctor follow-up, custom tasks) with selectable reminder channel per item: **In-App Alarm**, **WhatsApp**, or **Two-Step AI Voice Call**.

---

## 4. Per-Module Figma UI Reference Registry

> Paste Figma `/design/<fileKey>/...` URLs here per module as you select them. Every entry keeps its exact Figma `fileKey`, target `nodeId`(s), and key screens to replicate.

| Module / Screen | Aesthetic Direction / Status | Figma `/design/...` URL | Key Reference Nodes (`nodeId`) | Adaptation Notes |
|---|---|---|---|---|
| **Global App Theme (All Patient Screens)** | Medics Medical UI Kit applied across Home, Schedule, Messages & Profile — **Active Build** | `https://www.figma.com/design/VtQTGUx1LU0RZA1as4JC8a/Medics---Medical-App-UI-Kit--Community-` | `1:797` (`19_Home`), `1:951` (`29_Message History`), `1:1060` (`25_Chat with Doctor`), `1:1000` (`28_Schedule`), `1:1113` (`36_Profile`), `21:2622` (`37_Log Out`) | Primary Teal `#199A8E` (gradient `#52D1C6 -> #199A8E`), Soft Mint `#E8F3F1`, Ink `#101623`, Muted `#717784`/`#A1A8B0`, clean `#FFFFFF` / `#FBFBFB` cards, 4-tab Medics Bottom Bar (`Home`, `Message`, `Schedule`, `Profile`) |
| **Global Shell & Future Super-App Modules** | Complementary wellness reference (Sleep, Meditation & Care Hub Plus modules) | `https://www.figma.com/design/hGEyecgq8KNA4i2XhnkdNF/Meditation-app-UI--Community-` | `1:2` (`home`), `1:1192` (`Meditate v2`), `1:1462` (`COURSE Details`), `1:1608` (`choose topic`), `1:3480`–`1:3661` (`welcome`/`sign up`), `3:2` (`sleep`) | Layered inside Care Hub drawers & future Plus modules while inheriting Medics `#199A8E` / `#E8F3F1` global chrome |
| **Medication + Two-Step Call Reminders** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | `1:3427` (`Reminders` day/time UI also usable from Silent Moon) | Must show Parent/Child link badge (`PAT-ID`), `T+0` call time, `T+10m` confirmation status badge, live guardian feed |
| **Alarm App** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | `1:3427` (`Reminders`) | Time wheel, repeat day pills (`S M T W T F S`), alarm toggles, wake-up mission badge |
| **Sleep Tracking** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | `3:2` (`sleep`), `3:3216` (`sleep music`) | Calm dark/twilight card view or mist card showing bedtime, wake time, duration, recovery quality |
| **Calories & Nutrition** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | _TBD_ | Calorie ring, macro/meal breakdown cards, quick food log drawer |
| **Fitness (YouTube, Photo AI, Live 1:1 Video, Watch Sheet)** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | _TBD_ | 4 clean sub-cards: Curated Videos, Daily 4–5 Photo Log + Gemini Analysis Sheet, Live 1:1 Coach session, Watch Sync |
| **To-Do & Custom Reminders** | Pending user's preferred Figma link | _TBD — awaiting Figma URL_ | _TBD_ | Clean checkbox list + `+ Add Reminder` bottom drawer with Push / WhatsApp / AI Call selector |
| **Urgent Clinical Chat (Alternate WhatsApp Kit)** | Superseded visually by Medics `Message` theme (`VtQTGUx1LU0RZA1as4JC8a`) | `https://www.figma.com/design/wt4JKzKRKlHTsKPFA0JADj/WhatsApp-UI-Clone-%E2%80%93-Modern-Chat-App-UI-Kit--Figma---Community-` | `1:5590` (`Chat list`), `1:5745` (`Messages`) | Backend scopes (`doctor_direct`, `clinic_desk`, `emergency`) & polling preserved verbatim inside Medics Message & Chat screens |

---

## 5. Closed-Loop Clinical Ecosystem Flow (Patient Habits -> Doctor Portfolio -> Clinician Validation)

To make Care Pass medically essential (not a standalone "for fun" wellness tracker), **all daily health modules feed a clean pre-visit clinical loop** inside the Doctor/Clinic CRM:

```text
[Patient Super-App Modules]
  ├─ Medicine Timing & T+10m Voice Confirmations
  ├─ BP, Blood Sugar & Weight Vitals
  ├─ Sleep Duration & Bedtime Consistency
  ├─ Meditation & Recovery Minutes
  ├─ Food / Calories & AI Dietitian Logs
  └─ Fitness Photo Logs, Watch Telemetry & Calories Burned
          │
          ▼  (DPDP Consent-Gated Cross-Clinic Rollup via PAT-ID / phone_e164)
[Monthly (30d) · Quarterly (90d) · Yearly (365d) Clinical Headline Aggregator]
  • Shared cleanly across all linked clinics & specialists where DPDP consent is ON
  • Computes averages, % adherence, trends & anomaly flags at a glance
  • Prevents raw log noise in the doctor's view
          │
          ▼
[Doctor CRM — Pre-Visit Patient Portfolio Header (30d / 90d / 365d Selector)]
  (app/app/contacts/patient-directory.tsx)
  • Displayed directly beside Lab Reports & Digital Rx before consultation:
    - Medicine Adherence: e.g., 94% on-time (10:30 AM slot)
    - BP & Fasting Sugar Avg + variance arrows
    - Sleep Avg (h/night), Meditation (min/day)
    - Avg Intake vs Active Burn (kcal/day)
          │
          ▼  (1-Click "Clinician Validated & Reviewed")
[Patient Care Pass Verification Stamp + Cross-Specialist Continuity]
  • Shows "Validated by Dr. [Name] · [Date]" inside Patient Care Pass and linked specialist views
  • Locks clinical accountability and drives daily patient retention
```

### Key Guardrails for the Ecosystem Data Bridge
1. **DPDP Explicit Consent First & Cross-Clinic Continuity:** Patients toggle *"Share Daily Vitals, Meds, Sleep, Diet & Fitness with Linked Clinics"* (`patient_consent_events`), revocable anytime. When ON, the longitudinal summary travels across all linked clinics and specialists tied to the patient's `PAT-ID` / `phone_e164`.
2. **Monthly / Quarterly / Yearly At-a-Glance Windows (Zero Doctor Overload):** The CRM Portfolio defaults to clean **Monthly (`30d`), Quarterly (`90d`), and Yearly (`365d`)** headline KPIs + red/amber anomaly flags, with optional drill-down charts — never raw unfiltered photo/diary feeds.
3. **Clinician Validation Closes the Loop:** When the doctor taps **Validate Lifestyle Brief** in the CRM (optionally adding a 1-line clinical note), it stamps the record with `validated_by_doctor`, `validated_at`, and pushes a live summary card back to the patient's **Reports / Home** feed (visible across follow-up visits and linked specialists).

---

## 6. Phased Implementation Plan (Safe, Non-Breaking Order)

- **Phase 0 (Architecture, Ecosystem Contract & Modular Registry):**
  - Introduce `lib/patient/modules-registry.ts` (Free Core vs Paid `Plus` badges + preview drawers inside **Care Hub**) and define the **Monthly (`30d`) / Quarterly (`90d`) / Yearly (`365d`) Clinical Lifestyle Headline Summary** contract (`patient_clinical_lifestyle_summary` + `doctor_lifestyle_validations`).
- **Phase 1 (Upmarket UI Overhaul of Live Patient Portal):**
  - Apply the clean `#F7F8FA` minimalist shell, Hero Care Score bar, `2×2` BP/Sugar/Doses/Coins grid, Slide-up Bottom Drawers, and Floating Pill Dock across existing live features (**Vault, Reports, Chat, Bookings**) with zero API/data regression.
- **Phase 2 (Two-Step AI Medicine Call Automation + Guardian Sync + Alarm UI):**
  - Add `patient_medication_call_schedules` + cron/voice dispatch (`T+0` reminder + `T+10m` confirmation webhook) writing back to guardian notifications.
- **Phase 3 (Fitness Photo Journal + Calories + Sleep):**
  - Wire 4–5/day Gemini Vision workout & meal photo analysis + unified analytics table export.
- **Phase 4 (Live 1:1 Multimodal Video Coach + Capacitor Native Watch Sync & Lock-Screen Alarms):**
  - Add WebRTC Live Video Coach + native Android/iOS Health Connect / HealthKit and `AlarmManager` bridge.

---

## 7. Shipped Medics Booking, Doctor 360° & Attributed Reports Hub (Latest Update)

1. **Prominent Clinic Switcher & Top Upcoming Bookings Hero (`app/patient/patient-portal.tsx`, `components/patient/medics-booking-sheets.tsx`):**
   - Home renders a clickable clinic header pill (`Aurelia Medicity · Kolkata ▾`) and places the **Upcoming Bookings Carousel** at the very top of Home with direct actions (`Reschedule`, `Cancel`, `Book Again`, `+ Book New`) and 1-tap navigation to `ClinicBookingSheet` or `Doctor360Sheet`.
   - Zero internal `CRM Login` or developer theme labels exist anywhere inside `/patient`.
2. **Clinic Profile & Live Booking Window (`ClinicBookingSheet` + `app/api/patient/booking-directory/route.ts`):**
   - Displays verified clinic address/PIN, Call/WhatsApp quick actions, existing bookings at that clinic, and a live booking composer supporting **`For Me` vs `For Someone Else`** (family/guest details + `create_public_appointment_v2` / `attach_public_booking_identity`).
3. **Doctor 360° Window (`Doctor360Sheet`) & Visited Doctors Directory (`DoctorsDirectoryModal`):**
   - Displays all mapped chambers (`doctor_clinic_links` + `network_doctors`) with per-chamber services, active bookings with that doctor, `For Me` / `For Others` booking, and `Visits`, `Rx`, and `Labs` tabs.
4. **Top Quick-Access `ReportsHubSheet` & Doctor-Attributed Upload (`supabase/migrations/20261220150000_patient_documents_doctor_attribution.sql`):**
   - Home's `Reports` tile and top notification bell open `ReportsHubSheet`, organizing doctor remarks (`Dr. X · Clinic Y · Re: [Report]`) and uploaded lab reports grouped by doctor & clinic.
   - Upload modal pairs each report with an **"Ordered By / Send To Doctor (`Dr. X · Clinic Y`)"** selector writing `doctor_name`, `resource_id`, and `network_doctor_id` on `patient_documents` and notifying both the ordering doctor and clinic CRM desk (`organization_id`).

---

## 8. Cognitive & Behavioral Psychology UX Architecture & Future 4-Hub Upgrade Roadmap

> Recorded permanently from architectural review (`2026-12-20`) so future verticals (**Care Hub**, **To-Do Hub**, **Wellness Hub**, **Fitness Hub**) expand cleanly without re-brainstorming or cluttering Home. Interactive prototype saved at artifact `patient_calm_home_4hubs_mockup.html`.

### Core Psychological Principles Enforced
1. **Hick's Law & Miller's Law (`4 ± 1` Cognitive Chunks):** Anxious/unwell patients abandon `16`-section Home feeds. Home must stay strictly clinical, personal, and scannable (`< 1.5` mobile screens): Clinic & Family Switcher → Personal Reassurance Greeting → Upcoming Visit → Doctor's Requested Note → Today's 1-Tap Medicine Checklist → 4 Clinical Quick Tiles (`Doctors`, `Reports`, `Log Vitals`, `Urgent`) → Care Team & Vitals Snapshot.
2. **Emotional Separation (Clinical Trust vs Commercial Upsell):** Commercial modules (**Clinic Pharmacy Store**, **Health Coins Perks**, **OEM Supplement Picks**, **Pass Share Gates**) live strictly in **`Profile`** (or Rewards), never inline on Clinical Home.
3. **1-Thumb Family Context (`PAT-ID`):** Family member switching (`For: Aarav ▾` ↔ `For: Mom ▾`) belongs in the top bar alongside the clinic selector so caregivers never confuse whose visit, report, or tablet checklist they are viewing.

### Future Pluggable 4-Hub Registry (`lib/patient/hub-registry.ts`) & 3-Layer Spoke Standard

As Synthycon progresses through Phase 2–4 upgrades, every paid and free vertical plugs into a dedicated **`Hubs`** launcher using one standardized **3-Layer Progressive Disclosure Spoke Chrome** (`Layer 1: 1-Glance Status Hero → Layer 2: Max 3 1-Tap Actions → Layer 3: 3 Sub-Tabs`):

1. **Care Hub** *(Free Year 1 Core)* — BP/Sugar/Weight trends, MedGemma Q&A, Family Care Hub, Emergency Hospital Finder → exports 30d/90d/365d vitals summary & flags to Doctor CRM.
2. **To-Do Hub** *(Core Meds Free + Two-Step AI Calls `Plus`)* — Daily dose checklist, `.ics` & native Capacitor alarms, **Two-Step Parent AI Voice Confirmation Calls (`T+0` + `T+10m`)** synced to child guardian app → exports `% on-time adherence` to Doctor CRM.
3. **Wellness Hub** *(Paid `Plus`)* — Sleep tracker, bedtime/wake consistency, guided meditation & breathing recovery → exports `sleep avg (h/night)` & calm minutes to Doctor CRM.
4. **Fitness Hub** *(Curated Rehab Videos Free + AI/Watch `Plus`)* — Curated YouTube workouts, Indian meal & calorie tracking, AI Dietitian, **4–5 Daily Workout Photo Gemini Analysis Sheet**, **Live 1:1 AI Video Coach**, **Smartwatch Health Connect/HealthKit Sync** → exports `kcal intake vs active burn` to Doctor CRM.

### Immediate Live Implementation Policy (Zero Feature Loss)
- Restructure the currently built features cleanly across **5 Bottom Tabs** (`Home` · `Care Hub` · `Message` · `Schedule` · `Profile`) so **100% of existing built tools remain intact and usable today**:
  - **`Home`:** Calm 5-block clinical experience + top Family Switcher + Doctor's Note + Today's Doses + 10-second Quick Vitals Log modal.
  - **`Care Hub`:** Hosts all existing Vitals/Sparklines, Family Care Hub, Medicine Reminders/Rx Scan/Offline Alarms, Habit Matrix/Hydration/Early Wake-Up, Daily Doctor Tip, MedGemma & AQI, Emergency Search, Cross-Clinic Discovery, and Clinic Broadcasts behind clean filter tabs.
  - **`Profile`:** Preserves Profile/PAT-ID/DPDP settings + houses **Health Coins Rewards, Clinic Pharmacy Store, Weekly Pass Share Gate, and OEM Wellness Picks**.




---

## 9. Planned Future Module — Ambient Consultation Scribe & Visit MOM (Minutes of Meeting)

> Recorded (`2026-12-24`) as a post-OCR phase so the architecture stays cleanly ready across both Desktop & Mobile CRM / Visiting Doctor Hubs without losing verbal clinical context between visits.

- **Core Problem Solved:** During consultations, doctors give critical verbal explanations, dietary/lifestyle rules, red-flag warnings, and reasoning for why certain tests or medications were chosen—none of which appear on a terse printed prescription. On the next follow-up visit, the doctor (and patient) forgets what was verbally discussed.
- **How It Works (Zero-Extra-Server Architecture):**
  1. **Cross-Device Capture (Desktop CRM + Mobile App):** An optional *"Record Visit Summary (MOM)"* button on the active Appointment Drawer / Doctor Encounter uses native Web Speech / browser mic audio chunking (plus explicit patient recording consent toggle).
  2. **Structured Encounter MOM Generation:** Extracts a concise **Consultation MOM Card** (`patient_encounters` + cached `mom_json`) containing:
     - **Verbal Advice & Lifestyle Rules** (e.g., *"Cut refined sugar; 30-min walk post dinner"*)
     - **Why Tests / Meds Were Ordered** (clinical rationale)
     - **Warning Signs & Red Flags Explained** (when to call/visit urgently)
     - **Verbal Follow-Up Plan**
  3. **Seamless Ecosystem Sync:**
     - **CRM & Visiting Doctor Next-Visit Recall:** Surfaces *"Last Visit Consultation MOM"* at the top of the patient summary modal & encounter drawer before the follow-up starts.
     - **Consented Patient Portal Summary:** Optionally shares the plain-English *"What Doctor Advised During Your Visit"* card directly inside the patient's Visits/Reports timeline so patients retain verbal care instructions after leaving the clinic.


---

## 10. OCR & Document Intelligence Fair-Use Capping & Pricing Binding (Future Commercial Policy)

> Recorded (`2026-12-24`) so every clinic tier and Patient `Plus` subscription binds AI Vision & R2 costs safely before high-volume scaling.

- **Verified COGS Baseline (as of Dec 2026):**
  - Pass 1 (`Flash-Lite` / `Flash`): ~₹0.03 – ₹0.25 per scan; selective `Pro` messy cursive fallback: ~₹1.25 per scan (~₹0.28 blended Rx COGS). Repeat document views = **₹0.00** (cached `parsed_summary`).
- **Recommended Binding & Caps (To Enforce via Quota Guard Before Billing Rollout):**
  1. **Clinic Starter / Free Patient Care Pass:** Fair-use monthly cap (e.g., **30 Rx/Lab scans per clinic/month** or **5–8 scans/patient/month**) with Flash Pass 1 only or capped Pro escalations, then soft nudge to upgrade or attach raw photo to Clinic Desk.
  2. **Pro Healthcare Clinic Plan:** Bundled pool (e.g., **500 scans/month** included, automatic `Flash -> Pro` cursive escalation, Priority Critical Lab Digest).
  3. **Hospital / Enterprise Chain Plan:** Pooled high-volume allowance (**2,500+ scans/month** or custom overage rate ~₹1.50–₹2.00/scan for ~75%+ gross margin), with optional toggle to route `OCR_PROVIDER_MODE=external_vlm` once monthly scans exceed ~15,000–25,000/month.
  4. **Hard Technical Safeguards:** Rate-limit per `patient_id` / `organization_id` (`ocr_usage_events` counter), deduplicate identical file hashes (`"Parse Once, Cache Forever"`), and block unverified loops from re-calling `force: true` repeatedly.
