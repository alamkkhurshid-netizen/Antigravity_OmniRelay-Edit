# Synthycon — Connected Healthcare Network (`DOC-ID` · `CLN-ID` · `PAT-ID`)

**Status:** Implemented MVP on `staging/home-redesign` (pending full E2E staging verification before production `main` release)  
**Scope:** Multi-Clinic Doctors, Visiting Specialists, Hospitals, Reception CRMs, Voice AI (Maya), & Patient Care Pass

---

## 1. Purpose & Problem Statement

Traditional clinic software treats every clinic as an isolated silo. In real-world healthcare—especially across India's polyclinic and visiting-consultant ecosystem—this creates four operational failures:

1. **Double-Booking Across Chambers:** A visiting specialist who sits at 4 independent polyclinics has no unified calendar. A booking at Chamber A does not block slots at Chamber B, causing overlapping patient queues and cancellations.
2. **Duplicate Accounts & Context Switching:** A doctor who owns 3 clinics or visits 5 hospitals is forced to juggle separate logins, separate schedules, and fragmented patient flows.
3. **Payment Routing & Compliance Risk:** Allowing a doctor's personal link to collect online payments on behalf of an independent visiting clinic creates RBI Payment Aggregator / split-settlement compliance risk.
4. **Broadcast Spam & Patient Trust Erosion:** Without clear ownership boundaries, clinics and visiting doctors risk overlapping or unconsented WhatsApp broadcasts to the same patient.

**Synthycon's Connected Healthcare Network** turns isolated clinics into a **unified many-to-many healthcare network** where every Clinic, Doctor, and Patient carries a permanent, portable Unique ID.

---

## 2. Core Building Blocks (Unique IDs)

| ID | Entity | Where Generated | Purpose |
| :--- | :--- | :--- | :--- |
| **`CLN-XXXXXX`** | Clinic / Polyclinic / Hospital | `organizations.cln_code` | Identifies the physical facility, reception CRM, chambers (`booking_resources`), and clinic-level AI/WhatsApp. |
| **`DOC-XXXXXX`** | Doctor / Specialist | `network_doctors.doc_code` | Owned by the doctor. Holds their master cross-clinic schedule, personal chamber directory (`/doc/[doc_code]`), and leave cascade controls. |
| **`PAT-XXXXXX`** | Patient (Care Pass) | `patient_accounts.pat_code` | Portable patient identity tied to verified phone number (`phone_e164`) for cross-clinic appointments, Rx, and consent controls. |

---

## 3. How It Works (End-to-End Architecture)

### 3.1 Many-to-Many Linking & Approval Handshake (`doctor_clinic_links`)
* Instead of creating duplicate doctor accounts, a clinic invites a doctor by **`DOC-ID`** (or a doctor requests to join a clinic by **`CLN-ID`**) via `/app/settings` (`ConnectedNetworkCard` → `/api/network`).
* Every link starts as **`pending`** and requires explicit **Accept / Revoke** approval by the receiving party (`respond_link` checks caller ownership against `network_doctors.user_id` or `organization_id`).
* The clinic maps each linked doctor to its local `booking_resources` calendar (`resource_id` via `map_resource`).

### 3.2 Atomic Cross-Clinic Slot Locking & Travel Buffer
1. **Auto-Fill Trigger:** Whenever an appointment is inserted or updated on `appointments` (from Web, Reception, or Voice AI), the PostgreSQL trigger `sync_appointment_network_doctor()` resolves `network_doctor_id` from active `doctor_clinic_links.resource_id`.
2. **Database-Level Lock:** The PostgreSQL exclusion constraint `appointments_network_doctor_no_overlap` (`EXCLUDE USING gist`) atomically prevents overlapping `pending` / `confirmed` appointments for the same `network_doctor_id` across all clinics.
3. **Travel Buffer Warning & Enforcement:**
   * When inviting a doctor with `< 30` minutes travel buffer between chambers, the CRM shows a mandatory confirmation warning modal.
   * `get_doctor_busy_slots(p_doctor_id, p_from, p_to, p_exclude_org_id)` pads appointments at *other* clinics by `travel_buffer_mins` (default `30` mins) while keeping same-clinic back-to-back slots unpadded.
4. **Zero Patient Leakage:** `get_doctor_busy_slots` returns only `(starts_at, ends_at, 'BUSY_EXTERNAL')` — Clinic B never sees Clinic A's patient names, phone numbers, or clinic identity.
5. **Web & Voice AI Sync:**
   * **Web Booking:** `get_public_booking_slots(...)` excludes cross-clinic busy slots upfront before displaying time pills on `/book/[slug]` and `/doc/[doc_code]`.
   * **Voice AI (Maya):** `omnirelay-voice` (`tools/supabase_client.py`) calls `get_doctor_busy_slots` with `p_exclude_org_id` inside `find_next_available_slot` so Maya never offers a conflicting slot across chambers.

### 3.3 Ownership-Safe Payment Rule (`owner` vs `visiting`)
* **`owner` links:** `payment_mode = 'online_and_offline'` (supports online gateway + pay at clinic).
* **`visiting` links:** `payment_mode = 'pay_at_clinic'` — enforced both in the `/book/[slug]` UI and via a server-side `403` guard in `/api/payments/order` so visiting consultations settle directly at the clinic counter without third-party split-payment routing risk.

### 3.4 Multi-Chamber Doctor Router & Dashboard Switcher
* **Doctor Public Page (`/doc/[doc_code]`):** Patients scanning a doctor's QR or link see all active chambers (`CLN-ID`, payment mode, travel buffer), a **WhatsApp Doctor** quick-chat button, and **Book Slot** buttons routing into `/book/[slug]?provider=[resource_id]&source=doc_qr_[doc_code]`.
* **Multi-Clinic Switcher (`lib/workspace.ts`):** Doctors linked to multiple clinics can switch their active CRM workspace via `synthycon_active_org_id` (`switch_clinic` in `/api/network`) from **Settings**.

### 3.5 Holiday Cascade (`All` vs `Selected` Chambers)
* From `/app/settings`, a doctor can preview impacted appointments across **all** linked clinics or **selected** chambers (`preview_holiday_impact`).
* Applying the cascade (`apply_holiday_cascade`):
  1. Inserts active `schedule_exceptions` (`exception_type = 'holiday'`) across the targeted chambers to block new bookings immediately.
  2. Marks affected `pending` / `confirmed` appointments with `reschedule_status = 'awaiting_patient_choice'`.
  3. Surfaces a **Doctor on leave — pick a new slot or request refund** action bar inside the patient's **Care Pass** (`/patient`).

### 3.6 Care Pass (`PAT-ID`) & 3-Layer Broadcast Ownership
1. **Layer 1 (Clinic Broadcasts):** Clinics message their own clinic patient roster (`clinic_broadcast_opt_in`).
2. **Layer 2 (Doctor Broadcasts):** Campaigns scoped via `networkDoctorId` filter recipients to patients who consulted that specific `DOC-ID` (`doctor_broadcast_opt_in`).
3. **Layer 3 (Patient Consent Control):** Inside `/patient` Care Pass, patients see their portable `PAT-ID` and can independently toggle **Clinic Updates** and **Doctor Updates** (`update_broadcast_prefs`), enforced in `/api/campaigns`.

---

## 4. Solution & Value Added to the Synthycon Ecosystem

* **Solves All 3 Practice Topologies on One Platform:**
  1. **1 Doctor, N Owned Clinics:** One login switches across all owned `CLN-ID` dashboards.
  2. **1 Visiting Specialist, N Polyclinics:** Automatic cross-chamber slot sync + `30`-minute travel buffer prevents double-booking without exposing one clinic's patients to another.
  3. **1 Hospital, 50+ Doctors:** Hospitals link doctors by `DOC-ID` while each doctor keeps full autonomy over external evening chambers.
* **Viral B2B Network Effect:** Every visiting doctor invited by one clinic brings their `DOC-ID` to other clinics (and vice versa), turning single-clinic onboarding into organic multi-clinic adoption.
* **Patient Retention via Care Pass:** Patients get one `PAT-ID` across every clinic they visit, with transparent reschedule-first handling during doctor leave and granular broadcast consent.

---

## 5. Implementation Status & Remaining Roadmap

### Built on Staging (`staging/home-redesign`)
* **SQL Migrations:** `20261207235000_connected_healthcare_network.sql`, `20261208001500_network_engine_hardening.sql`, `20261208074500_public_slots_network_sync.sql`
* **APIs & Helpers:** `app/api/network/route.ts`, `lib/workspace.ts`, `app/api/payments/order/route.ts`, `app/api/patient/workspace/route.ts`, `app/api/campaigns/route.ts`
* **UI Pages & Components:** `components/settings/connected-network-card.tsx`, `app/doc/[doc_code]/page.tsx`, `app/book/[slug]/page.tsx`, `components/patient/patient-workspace-enhanced.tsx`
* **Voice AI (`omnirelay-voice` `main`):** `tools/supabase_client.py` (`_get_network_doctor_busy_ranges`)

### Remaining Roadmap Before Full Production Vision
1. **Live E2E Staging Verification:** Execute multi-clinic, Voice AI, `pay_at_clinic`, and Holiday Cascade tests on staging before merging `staging/home-redesign` → `main`.
2. **Automated Doctor WhatsApp Bot Webhook:** Conversational chamber-picker inside Meta WhatsApp Cloud API (complementing `/doc/[doc_code]`).
3. **Consolidated Doctor Analytics View:** Single combined OPD & revenue view across all linked chambers.
4. **Automated Holiday WhatsApp & Gateway Refund Execution:** Automatic WhatsApp template dispatch and Cashfree/Razorpay refund API calls on `awaiting_patient_choice` / `refund_initiated`.
5. **Subscription Tier Gate & Campaign UI Doctor Dropdown:** Enforce `₹0 Visiting` vs `₹399+ Personal Bot` billing entitlements and add a `DOC-ID` selector to the Campaign Creator UI.

---

## 6. Care Pass Chat Routing & 24h Window Roadmap (`PAT-ID → CLN-ID → DOC-ID`) *(Planned)*

### 6.1 Routing & Window Rules
* **Visit-Anchored Routing:** Every chat thread binds to `(appointment_id, organization_id, network_doctor_id)`. In multispecialty clinics, patient chats route directly to the **consulted Doctor (`DOC-ID`)** + Clinic CRM (never other doctors).
* **Free 24-Hour Post-Visit Window:** Patients can freely chat with their consulted Doctor (`DOC-ID`) and Clinic (`CLN-ID`) for **24 hours** after their visit.
* **Post-24h Rules:**
  * **General Doctor Chat (`doctor_direct`):** Locked after 24h unless unlocked via Paid Extended Chat.
  * **Clinic Reception Desk (`clinic_desk`):** Remains open for bookings, billing, and general clinic queries.
  * **Emergency Override (`emergency`):** **Always Free** after 24h with high-priority bell alert (`ai_paused = true`), emergency disclaimer, and per-visit spam rate limit.

### 6.2 Phased Delivery Plan
1. **Phase 1 — Visit-Anchored Schema:** Add `appointment_id`, `network_doctor_id`, `chat_scope`, and `free_window_expires_at` on `conversations` / `messages`.
2. **Phase 2 — Server Window Gate:** Enforce the 24h window, `clinic_desk` pass-through, and free `emergency` lane in `POST /api/patient/portal/chat`.
3. **Phase 3 — Multispecialty CRM & Doctor Inbox:** Route `doctor_direct` & `emergency` threads to both the clinic's `/app/appointments` drawer and the consulted doctor's `/app/my-chambers` inbox.
4. **Phase 4 — Patient Care Pass UI:** Display live 24h countdown pill + post-24h action choices (**Clinic Reception**, **🚨 Emergency (Free)**, **Book Follow-Up / Unlock Paid Chat**).
5. **Phase 5 — Configurable Paid Extended Chat, Behavioral Rules & Future Store *(Later Stage)*:**
   * **CRM Owner Controls (`/app/settings`):**
     * Toggle `free_emergency_enabled` (`ON` / `OFF` per clinic).
     * Configure `post_window_chat_fee` (per-session fee or doctor-specific subscription pass) and `doctor_clinic_split_pct` (`100%` doctor, `100%` clinic, or custom split), with **5% Synthycon platform commission**.
   * **Doctor Protection Rules (Zero Headache):**
     * **10-Minute Active Session Timer:** The 10-minute live chat clock starts **when the doctor sends their first reply** (not while the doctor is in OPD/surgery), auto-closing cleanly after 10 minutes of active session.
     * **Doctor Block / Soft-Route Brake:** Any doctor can mute/block a patient from direct `DOC-ID` chat; the patient is softly routed to **Clinic Reception (`clinic_desk`)** without harsh confrontation.
     * **Emergency Triage Tag:** When `free_emergency_enabled` is ON, patients select a quick symptom category before sending to deter casual non-emergency misuse.
   * **Later-Stage Clinic Store & Chronic Subscriptions:**
     * Doctor-specific monthly/annual Care Pass subscriptions for chronic patients, plus a full in-app **Clinic Store** (medicines, lab packages, wellness kits) inside `/patient`.
