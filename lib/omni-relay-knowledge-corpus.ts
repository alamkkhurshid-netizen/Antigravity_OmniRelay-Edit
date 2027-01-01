export interface KnowledgeCard {
  id: string;
  title: string;
  category: string;
  paths: string[];
  keywords: string[];
  aliases?: string[];
  roleScope?: "all" | "admin" | "doctor";
  what: string;
  why: string;
  how: string[];
  watchOut: string[];
  examples: string[];
  quickAction?: { label: string; href: string };
  faqs?: Array<{ q: string; a: string }>;
  troubleshooting?: Array<{ symptom: string; cause: string; fix: string }>;
}

export const OMNIRELAY_MASTER_KNOWLEDGE: KnowledgeCard[] = [
  // ==========================================
  // 1. OVERVIEW & QUICK ACTIONS (DAILY COMMAND)
  // ==========================================
  {
    id: "overview-command-snapshot",
    title: "Workspace Overview & Daily 5-Minute Routine",
    category: "Workspace",
    paths: ["/app"],
    keywords: [
      "overview", "dashboard", "home", "daily check", "setup path", "first thing",
      "clinic owner", "5 minute", "onboarding status"
    ],
    aliases: ["what should i check first", "home screen", "morning routine", "clinic overview"],
    what: "Overview (/app) is the clinic owner's command snapshot summarizing booking momentum, setup completion, Action Centre priorities, and quick workspace links so clinic managers spend 5-10 minutes a day instead of checking 20 tabs.",
    why: "Solo practitioners and busy reception teams need one instant health pulse before OPD starts without mistaking summary counts for clinical evidence.",
    how: [
      "Start with Quick Actions (/app/quick-actions) if today's doctor timings or walk-in queue changed.",
      "Review any urgent approvals or missed-call escalations in Action Centre (/app/action-centre).",
      "Finish any incomplete clinic chambers, services, or schedules in Business setup (/app/settings) before sharing your public booking link."
    ],
    watchOut: [
      "Dashboard totals reflect operational metrics and never constitute a clinical record or diagnosis.",
      "Always mark arrivals or completions inside Appointments / Reception Today board rather than relying only on dashboard summaries."
    ],
    examples: [
      "At 8:45 AM, a solo doctor checks Overview, spots 1 pending inquiry recovery draft in Action Centre, clicks Approve, and starts OPD cleanly."
    ],
    quickAction: { label: "Open Overview", href: "/app" },
    faqs: [
      {
        q: "What should I check first each day in Synthycon?",
        a: "Open Overview or Action Centre for your 5-minute morning brief, confirm today's doctor availability in Quick Actions if delays/leaves occur, and monitor the live Reception Today board."
      }
    ]
  },
  {
    id: "quick-actions-command-bar",
    title: "Doctor & Front-Desk Quick Actions (Single-Owner & Multi-Specialty OPD)",
    category: "Workspace",
    paths: ["/app/quick-actions"],
    keywords: [
      "quick actions", "quick action", "opd delay", "running late", "emergency leave",
      "walk in token", "live queue", "now serving", "substitute doctor", "waitlist",
      "clinic closure", "health camp", "care pass blast", "manual walk-in"
    ],
    aliases: [
      "doctor is late", "delay opd", "emergency holiday", "cancel chamber", "issue token",
      "walk-in patient", "notify waiting patients", "single clinic mode", "multi specialty opd"
    ],
    what: "Quick Actions (/app/quick-actions) is Synthycon's 1-click operational hub covering 9 day-to-day scenarios across Single-Owner Clinics (1 doctor, auto-selected) and Multi-Specialty OPDs/Hospitals (multi-doctor & substitute handovers). Every broadcast action runs a mandatory 2-step preview before sending and syncs Calendar, Live Queue, Voice AI, and WhatsApp simultaneously.",
    why: "When a doctor is stuck in surgery or takes emergency leave, reception should not edit 4 separate modules and send unverified messages. Quick Actions updates live Voice AI callers, blocks overlapping bookings, generates a manual phone callback list for walk-ins/opted-out numbers, and enforces 60-second duplicate safety locks.",
    how: [
      "Open Quick actions (/app/quick-actions) directly below Overview in the sidebar.",
      "For counter walk-ins, enter Patient Name and optional phone in the top Instant Walk-In Token bar and click 'Issue Walk-In Token' — walk-ins save as status='arrived' so they never fail booking slot overlap constraints.",
      "For Live Queue Turn Nudge, set 'Now Serving #' and 'Unlogged Walk-Ins Ahead' so online patients get realistic wait estimates before triggering turn alerts.",
      "For delays, emergency leave, extra waitlist slots, substitute doctor handover, clinic closure, or health camp: click any card -> click '1. Preview Recipients' -> verify WhatsApp 24h free session count vs Utility template count vs Front-Desk Phone Callback list -> click '2. Apply & Notify Now'."
    ],
    watchOut: [
      "Visiting Doctors in Isolated Chamber mode can run OPD delay, emergency leave, extra slots, walk-in tokens, queue nudges, and Care Pass catch-ups for their own chamber only — clinic closure, health camp blasts, and substitute doctor handovers remain Clinic Admin only.",
      "Wait for Meta approval of omnirelay_opd_delay_notice and omnirelay_queue_turn_alert for out-of-window alerts; patients inside an open 24h WhatsApp chat receive free session updates immediately, and others appear cleanly in the Callback List."
    ],
    examples: [
      "Dr. Sen is running 30 minutes late with 4 unlogged walk-ins ahead: Selecting '+30 mins' and '4 walk-ins ahead' warns incoming Voice AI callers automatically ('running ~30 minutes behind schedule'), updates live_queue_state, and notifies booked patients.",
      "Emergency leave on a Multi-Specialty OPD: Clinic Admin runs Substitute Doctor Handover to shift afternoon slots safely to a covering doctor or trigger omnirelay_emergency_notice without touching other doctors' chambers."
    ],
    quickAction: { label: "Open Quick Actions", href: "/app/quick-actions" },
    faqs: [
      {
        q: "How does Quick Actions handle walk-in patients who didn't book on WhatsApp or Voice?",
        a: "Use Instant Walk-In Token (top bar) so counter visitors join the same Live Queue without slot overlap errors, or enter 'Unlogged Walk-Ins Ahead' in Live Queue Control so turn nudges stay accurate."
      },
      {
        q: "Will clicking OPD Delay double-send messages or charge me unexpectedly?",
        a: "No. Step 1 (Preview Recipients) shows the exact split between free 24h active chats, Utility template messages, and manual phone callbacks before sending, plus a 60-second duplicate safety lock blocks accidental double clicks."
      }
    ],
    troubleshooting: [
      {
        symptom: "Patient moved to Front-Desk Callback List instead of WhatsApp",
        cause: "Patient has no phone number, opted out with STOP, lacks care consent, or is outside the 24h chat window while a Utility template is still pending Meta approval.",
        fix: "Click 'Copy List' or tap the tel: link right inside the Preview drawer so reception calls them directly."
      }
    ]
  },

  // ==========================================
  // 2. BROADCAST CAMPAIGNS & PATIENT OUTREACH
  // ==========================================
  {
    id: "campaigns-broadcast-composer",
    title: "Campaigns & Broadcast Composer",
    category: "Campaigns",
    paths: ["/app/campaigns"],
    keywords: [
      "campaign", "broadcast", "campaigns", "bulk message", "bulk whatsapp", "marketing campaign",
      "care campaign", "emergency notice", "audience", "dispatch", "poster", "flyer"
    ],
    aliases: ["send bulk whatsapp", "health package blast", "promotional flyer", "emergency broadcast"],
    what: "Campaigns (/app/campaigns) is Synthycon's Broadcast Composer for delivering health packages, screening camps, clinic announcements, and doctor-specific emergency notices via Meta-approved WhatsApp templates across CRM cohorts or uploaded CSV lists.",
    why: "Sending unapproved bulk messages risks Meta number bans. Synthycon enforces Utility vs Marketing consent filtering, STOP opt-out exclusion, and media compliance automatically.",
    how: [
      "Click 'New campaign' on Campaigns (/app/campaigns).",
      "Choose Campaign Type: Marketing (Health Packages, Eye Camps), Care Update (Chronic Recall), or Emergency Disruption (doctor-scoped notice).",
      "Select Audience Source: 'All consented CRM patients' or upload a CSV contact list.",
      "Pick the approved Meta template and enter message details for variable {{3}}.",
      "Optionally attach a JPEG/PNG flyer or PDF brochure (up to 10MB) and a direct booking link (https://care.synthycon.com/book/...).",
      "Verify the live WhatsApp preview bubble and click 'Schedule Campaign' or 'Send now'."
    ],
    watchOut: [
      "Marketing campaigns only dispatch to patients with marketing consent; emergency notices scope strictly to the unavailable doctor and chamber.",
      "Patients who reply STOP are automatically placed in the opt-out registry and excluded.",
      "Uploaded campaign images and PDFs are purged post-dispatch to preserve Zero-PHI safety."
    ],
    examples: [
      "Free Eye Screening Camp: Reaches 250 consented contacts with an attached camp poster and a 1-tap booking URL.",
      "Doctor-specific Emergency Notice: Dr. Alex is unavailable on Friday — only patients booked with Dr. Alex in that chamber are notified."
    ],
    quickAction: { label: "Open Campaigns", href: "/app/campaigns" },
    faqs: [
      {
        q: "Can I send photos or PDF brochures with my campaign?",
        a: "Yes — JPEG/PNG images and PDF brochures up to 10MB can be attached and are delivered as WhatsApp media headers, then purged post-dispatch."
      },
      {
        q: "Who receives a doctor-specific emergency notice?",
        a: "Only eligible appointments booked with the selected unavailable doctor, chamber, and date — never patients belonging to another doctor sharing the clinic."
      }
    ]
  },
  {
    id: "campaigns-csv-upload",
    title: "Campaign CSV Audience Upload & Sample Template",
    category: "Campaigns",
    paths: ["/app/campaigns"],
    keywords: [
      "csv", "excel", "upload contacts", "sample csv", "import phone numbers", "audience upload",
      "download sample", "e164", "phone format", "contact list"
    ],
    aliases: ["upload excel list", "import patient numbers", "csv broadcast"],
    what: "CSV Audience Upload lets clinics import external spreadsheets into Campaigns with a downloadable sample CSV (`phone`, `name`, `health_concern`), automatic E.164 standardization (+91), and duplicate row removal.",
    why: "Clinics with existing records in Excel or legacy billing desks can launch compliant broadcasts without manual typing or risking duplicate messages.",
    how: [
      "Open New Campaign -> select 'Upload CSV Contact List'.",
      "Download the Sample CSV template and populate patient rows.",
      "Upload the `.csv` file; Synthycon validates phone formats, strips duplicates, and previews the exact sendable count."
    ],
    watchOut: [
      "Include country code or clean 10-digit Indian mobile numbers (auto-normalized to +91).",
      "Invalid rows and duplicates are flagged transparently before dispatch."
    ],
    examples: [
      "A diagnostic centre exports 500 cardiac checkup contacts from Excel, uploads the CSV, and dispatches a Diwali checkup package in under 2 minutes."
    ],
    quickAction: { label: "Open Campaigns", href: "/app/campaigns" }
  },

  // ==========================================
  // 3. WHATSAPP INTEGRATION & META CLOUD API
  // ==========================================
  {
    id: "whatsapp-meta-integration",
    title: "WhatsApp Cloud API & Coexistence Mode",
    category: "Integrations",
    paths: ["/app/integrations"],
    keywords: [
      "whatsapp", "meta", "cloud api", "coexistence", "embedded signup", "waba", "phone id",
      "meta connection", "webhook", "live status", "whatsapp business"
    ],
    aliases: ["connect whatsapp", "meta embedded signup", "keep my whatsapp app", "business app coexistence"],
    what: "Integrations (/app/integrations) connects your clinic's official WhatsApp number to Meta Cloud API via Meta Embedded Signup. When offered by Meta for eligible numbers, Coexistence Mode lets staff keep using their WhatsApp Business mobile app alongside Synthycon's automated Cloud API workflows.",
    why: "Clinics keep full ownership of their Meta WABA and existing chat workflows while gaining 0% markup automated reminders, booking flows, and OTP delivery.",
    how: [
      "Go to Integrations (/app/integrations) and click 'Continue with Meta'.",
      "Sign into Meta Business Manager directly inside Meta's popup (Synthycon never sees your password).",
      "Select your WABA and choose Coexistence only if Meta explicitly offers it for your phone number, or register a dedicated SIM.",
      "Verify via 6-digit SMS/Voice OTP; Synthycon wires webhooks and channel health checks automatically."
    ],
    watchOut: [
      "Never disconnect or alter Meta webhooks mid-pilot or during App Review freezes.",
      "Coexistence availability is controlled strictly by Meta per phone eligibility."
    ],
    examples: [
      "A clinic connects its primary number in Coexistence mode: reception chats manually on mobile while Synthycon dispatches 24h reminders automatically."
    ],
    quickAction: { label: "Go to Integrations", href: "/app/integrations" }
  },
  {
    id: "whatsapp-template-library",
    title: "WhatsApp Template Library & Event Triggers",
    category: "Integrations",
    paths: ["/app/integrations"],
    keywords: [
      "templates", "approved templates", "11/11", "14 templates", "meta templates",
      "template readiness", "template approval", "confirmation template", "reminder template",
      "opd delay notice", "queue turn alert", "care pass invite", "sync templates"
    ],
    aliases: ["meta pending approval", "why template rejected", "marketing vs utility", "template mapping"],
    what: "The Template Library (/app/integrations) tracks pre-approved Meta WhatsApp templates mapped to Synthycon events: Confirmation, 24h & 2h Reminders, Cancellation, Reschedule, Follow-Up, Booking Resume, Payment Action/Confirmation, Care Reminder, Emergency Notice, Care Pass Invite, Doctor Roster Summary, Doctor Message Alert, plus Quick Action Utility templates (`omnirelay_opd_delay_notice` and `omnirelay_queue_turn_alert`).",
    why: "Meta rejects free-form automated messages sent outside the 24-hour Customer Service Window. Approved Utility templates guarantee deliverability at lowest Meta rates and prevent number suspension.",
    how: [
      "Open Integrations (/app/integrations) to inspect each template card's real-time status (Approved / Pending).",
      "Click 'Sync / Activate Templates' to map newly approved Meta templates into the clinic's `channel_message_templates` table.",
      "Confirm live delivery using one verified test recipient before counting a template pilot-ready."
    ],
    watchOut: [
      "Meta can reclassify promotional-sounding templates from UTILITY to MARKETING; never edit {{1}}..{{N}} variables directly in Meta without matching variable maps in Synthycon.",
      "11/11 displayed on core setup reflects 100% core booking & care readiness (24h and 2h share one Appointment Reminder template card)."
    ],
    examples: [
      "Booking Confirmation injects {{1}} patient name, {{2}} doctor name, clinic, date, time, chamber, fee, and booking reference automatically."
    ],
    quickAction: { label: "View Template Library", href: "/app/integrations" },
    troubleshooting: [
      {
        symptom: "WhatsApp provider rejected this message",
        cause: "Either the 24h chat window expired and requires an approved template, the template parameters did not match, or the patient opted out.",
        fix: "Check Template Library approval status in Integrations, verify variable count, and use an approved Utility template instead of free-form text."
      }
    ]
  },

  // ==========================================
  // 4. APPOINTMENTS, RECEPTION & CLINIC OPS
  // ==========================================
  {
    id: "appointments-calendar-manager",
    title: "Appointments & Multi-Doctor Slot Locking",
    category: "Appointments",
    paths: ["/app/appointments"],
    keywords: [
      "appointment", "appointments", "book appointment", "calendar", "slot", "availability",
      "doctor shift", "chamber", "reschedule", "cancel appointment", "double booking", "overlap"
    ],
    aliases: ["prevent double booking", "reschedule slot", "book patient"],
    what: "Appointments (/app/appointments) manages multi-doctor clinic scheduling with Week and Agenda views, live slot availability, double-booking prevention via Postgres exclusion locks, payment tracking, and automated WhatsApp confirmations.",
    why: "Protects clinic capacity so two active patients (`pending`, `payment_pending`, `confirmed`) can never be booked for the same doctor and time window simultaneously.",
    how: [
      "Open Appointments (/app/appointments) and click 'New appointment' or pick an open slot.",
      "Select Patient, Service, Named Doctor, and Chamber.",
      "Save to lock the slot and trigger instant WhatsApp confirmation + Bell alert.",
      "To move a visit, use Reschedule on the appointment card rather than creating a duplicate entry."
    ],
    watchOut: [
      "Recurring availability must be saved in Business Setup (/app/settings) before live slots appear.",
      "Active schedule exceptions (`emergency`, `leave`, `holiday`) immediately remove blocked slots from public booking and Voice AI."
    ],
    examples: [
      "If Dr. Sen already has a confirmed 10:30 AM slot, any overlapping online or WhatsApp booking attempt is automatically blocked."
    ],
    quickAction: { label: "Open Appointments", href: "/app/appointments" }
  },
  {
    id: "appointments-today-reception-board",
    title: "Reception Today Board, Arrival & Queue States",
    category: "Appointments",
    paths: ["/app/appointments"],
    keywords: [
      "today board", "reception board", "mark arrived", "token", "patient queue",
      "in consultation", "complete visit", "consultation note", "diagnosis", "continued care", "custom date"
    ],
    aliases: ["check in patient", "mark no show", "front desk queue", "document consultation"],
    what: "The Reception Today Board on `/app/appointments` lets front-desk staff run physical OPD check-ins with one click (`Confirmed -> Arrived -> In Consultation -> Completed / No-show`), assign live tokens, document MoM / clinical notes, and use Continued Care to schedule follow-ups.",
    why: "Busy front desks need one fast screen for arrivals and checkout follow-ups with clean audit trails.",
    how: [
      "Select Today or a Custom Date for your chosen doctor and chamber.",
      "Click 'Mark arrived' when the patient reaches reception.",
      "Advance to 'In consultation' on chamber entry, then click 'Document visit' to record notes, prescriptions, and follow-up dates."
    ],
    watchOut: [
      "Completing a visit requires an encounter note for audit integrity.",
      "Marking absent bookings as 'No-show' keeps analytics accurate and enables automated missed-visit recovery."
    ],
    examples: [
      "Reception checks in morning arrivals on Today Board and uses Continued Care to assign 10-day review recalls without reopening each profile."
    ],
    quickAction: { label: "Go to Reception Board", href: "/app/appointments" }
  },
  {
    id: "clinic-operations-multi-doctor",
    title: "Clinic Operations, Daily Roster & Multi-Doctor Continuity",
    category: "Clinic Operations",
    paths: ["/app/clinic-operations"],
    keywords: [
      "clinic operations", "roster", "doctor queue", "provider queue", "shift",
      "doctor whatsapp", "bulk import", "department", "multi doctor", "visiting doctor", "morning evening"
    ],
    aliases: ["manage multiple doctors", "doctor roster message", "department routing"],
    what: "Clinic Operations (/app/clinic-operations) coordinates multi-doctor rosters, departments, morning/evening split sessions, booking density, and automated Doctor Daily Roster WhatsApp summaries (`doctor_daily_roster_summary`).",
    why: "Multi-specialty clinics need named doctors, chamber assignments, and shift-level roster visibility without exposing full patient PHI on a doctor's lock screen.",
    how: [
      "Configure named providers (not generic labels), departments, and separate morning/evening sessions in Business Setup (/app/settings).",
      "Inspect daily density and visiting doctor rosters inside Clinic Operations (/app/clinic-operations).",
      "Enable doctor shift summaries for opted-in doctors so they receive a morning schedule count."
    ],
    watchOut: [
      "Keep morning and evening chamber hours as separate sessions rather than one continuous block.",
      "Doctor roster notifications only dispatch when provider phone, consent, and approved template rules pass."
    ],
    examples: [
      "Dr. Alam visits Mon/Wed/Fri 10 AM-1 PM and 5 PM-8 PM across two chambers; separate sessions prevent accidental afternoon slots."
    ],
    quickAction: { label: "Open Clinic Operations", href: "/app/clinic-operations" }
  },
  {
    id: "visiting-doctor-my-chambers",
    title: "Visiting Doctor Portal (/app/my-chambers) & Isolation",
    category: "Clinic Operations",
    paths: ["/app/my-chambers"],
    keywords: [
      "my chambers", "visiting doctor", "isolated doctor", "chamber inbox",
      "doctor login", "doctor scope", "rbac"
    ],
    aliases: ["doctor view", "visiting consultant access", "what can a visiting doctor see"],
    what: "My Chambers (/app/my-chambers) is the scoped workspace for Visiting Doctors (`isVisitingDoctorOnly`). It displays only their own upcoming 7-day appointments, chamber WhatsApp inbox, chamber reports, and public chamber booking link, plus allowed Quick Actions and Vaccines.",
    why: "Clinics with multiple visiting consultants need strict privacy and control isolation so each doctor sees and controls only their own schedule.",
    how: [
      "Invite a doctor via Team Operations with their linked provider profile (`doctor_clinic_links`).",
      "When the doctor logs in, Synthycon routes them to My Chambers (/app/my-chambers) and restricts sidebar access to Doctor Chambers + Quick Actions + Vaccines.",
      "Doctors can delay their own OPD or request leave without modifying other doctors' patients or clinic-wide billing/closures."
    ],
    watchOut: [
      "Visiting doctors cannot run clinic-wide closures, health camp broadcasts, substitute handovers, or view Admin Reports/Settings."
    ],
    examples: [
      "A visiting cardiologist opens My Chambers on Tuesday morning to see her 12 booked tokens across Ranikhuthi and Salt Lake chambers."
    ],
    quickAction: { label: "Open My Chambers", href: "/app/my-chambers" }
  },

  // ==========================================
  // 5. CONVERSATIONS, CONCIERGE & PAYMENTS
  // ==========================================
  {
    id: "conversations-shared-inbox",
    title: "Conversations Inbox & 24-Hour WhatsApp Rules",
    category: "Inbox",
    paths: ["/app/conversations"],
    keywords: [
      "inbox", "conversation", "reply", "free form", "service window", "24h window",
      "human handoff", "whatsapp reply", "template reply", "rejected message"
    ],
    aliases: ["why cannot send free message", "24 hour limit", "staff chat handoff"],
    what: "Conversations (/app/conversations) is the shared clinic WhatsApp workspace showing message threads, 24-hour Customer Service Window countdowns, approved template starters, media attachments, and human hand-off state.",
    why: "Centralizes reception WhatsApp replies while enforcing Meta's 24-hour window rules and keeping clinical files outside ad-hoc text chat.",
    how: [
      "Select a patient thread and check whether the 24-hour inbound service window is open.",
      "If open, send a free-form reply or approved attachment (`type: 'text'` or `'file'`).",
      "If closed (>24h since patient's last message), choose an approved Meta template to re-engage cleanly."
    ],
    watchOut: [
      "Do not paste sensitive diagnostic secrets or payment card numbers in chat.",
      "Sending free-form text after the 24-hour window is blocked by Meta and fails compliance."
    ],
    examples: [
      "A patient asks a follow-up question at 2 PM: staff reply free-form right away; 3 days later, staff send a templated reminder instead."
    ],
    quickAction: { label: "Open Conversations", href: "/app/conversations" }
  },
  {
    id: "booking-concierge-flow",
    title: "WhatsApp Booking Concierge, Directory PDF & Maps",
    category: "Concierge",
    paths: ["/app/booking-concierge", "/book"],
    keywords: [
      "booking concierge", "qr code", "wa.me", "doctor directory", "clinic brochure",
      "timings", "front desk", "menu", "stop", "start", "patient booking", "self booking", "my bookings"
    ],
    aliases: ["qr poster", "whatsapp bot", "after hours booking", "patient reschedule whatsapp"],
    what: "Booking Concierge (/app/booking-concierge) runs 24/7 WhatsApp self-booking via QR codes and `wa.me` links. Patients get one-tap menus for Choose Appointment, Doctor Directory & Brochure PDF, Clinic Timings & Google Maps link, My Bookings (reschedule/cancel), and Speak to Front Desk.",
    why: "Captures late-night and weekend appointment demand automatically without reception lifting a phone.",
    how: [
      "Download your clinic QR poster or copy the `wa.me` entry link in `/app/booking-concierge`.",
      "Upload a custom PDF brochure (up to 10MB) and Google Maps share links in Business Setup (/app/settings), or let Synthycon auto-generate the doctor directory PDF.",
      "Patients pick a doctor, live slot, and payment choice (Pay at Clinic / Pay Now / Pay Deposit) via interactive tap buttons."
    ],
    watchOut: [
      "Patients can type MENU anytime to restart, or STOP / START to manage communication consent.",
      "Published clinic hours show general timings; live slots are always checked at booking selection."
    ],
    examples: [
      "A parent scans your clinic standee QR at 11 PM, opens the Doctor Directory PDF, picks a Pediatric slot, pays ₹150 deposit, and receives confirmation + Google Maps pin."
    ],
    quickAction: { label: "Configure Concierge", href: "/app/booking-concierge" }
  },
  {
    id: "booking-payments-razorpay",
    title: "Patient Payment Modes: Pay at Clinic vs Razorpay",
    category: "Payments",
    paths: ["/app/settings", "/app/billing"],
    keywords: [
      "payment", "razorpay", "deposit", "consultation fee", "pay at clinic", "pay now",
      "online payment", "no-show protection", "upi"
    ],
    aliases: ["advance fee", "upi booking", "collect deposit"],
    what: "Synthycon lets clinics offer up to three one-tap payment options after showing the doctor's exact consultation fee: Pay at Clinic, Pay Now (full UPI/card via Razorpay), or Pay Deposit (partial advance).",
    why: "Collecting even a small UPI booking deposit dramatically lowers patient no-shows compared to unverified verbal bookings.",
    how: [
      "Set each doctor's consultation fee and enabled payment options in Business Setup (/app/settings).",
      "Patients booking via WhatsApp Concierge or Web (/book) see the exact fee and select their preferred mode.",
      "Successful Razorpay payments mark the slot `paid` or `deposit_paid` immediately."
    ],
    watchOut: [
      "Keep test/sandbox payment runs clearly separated from live clinic settlements.",
      "Do not share secret API keys inside WhatsApp messages."
    ],
    examples: [
      "For an ₹800 consultation, a clinic enables Pay at Clinic + ₹150 UPI Deposit; the patient pays via Google Pay inside checkout to lock the slot."
    ],
    quickAction: { label: "Configure Fees", href: "/app/settings" }
  },

  // ==========================================
  // 6. PATIENT 360, CARE PLANS, VACCINES & DIGITAL RX
  // ==========================================
  {
    id: "contacts-patient-360",
    title: "Contacts, Guardians & Patient 360 Records",
    category: "Patients",
    paths: ["/app/contacts"],
    keywords: [
      "contacts", "patient", "patients", "patient 360", "medical record", "guardian",
      "family booking", "consent", "opt in", "duplicate patient"
    ],
    aliases: ["merge duplicate", "patient profile", "booking for child", "consent log"],
    what: "Contacts (/app/contacts) unifies patient identity across Voice, WhatsApp, Web, and Walk-Ins using normalized mobile numbers—linking booking history, care vs marketing consents, guardian contacts, prescriptions, encounters, and lab documents.",
    why: "Prevents duplicate patient profiles and keeps clinical documents isolated inside authenticated views while allowing parents/guardians to coordinate bookings.",
    how: [
      "Search by patient name or 10-digit mobile number in Contacts (/app/contacts).",
      "Verify existing consent status (`care_communications_consent` vs `marketing_consent`) before launching reminders or broadcasts.",
      "Record guardian numbers for coordination without merging clinical histories."
    ],
    watchOut: [
      "Booking guardian permission supports scheduling coordination only and never grants unrestricted historical clinical access.",
      "Respect STOP opt-outs strictly across care and marketing scopes."
    ],
    examples: [
      "Searching a mother's mobile pulls up her own profile plus linked pediatric immunization and consultation timelines cleanly."
    ],
    quickAction: { label: "Open Contacts", href: "/app/contacts" }
  },
  {
    id: "care-plans-follow-up-desk",
    title: "Care Plans, Follow-Up Desk & Continued Care",
    category: "Care Plans",
    paths: ["/app/care-plans"],
    keywords: [
      "care plan", "follow-up", "follow up desk", "5d", "10d", "15d", "30d",
      "patient recall", "care task", "overdue review", "continuity of care"
    ],
    aliases: ["post consultation follow up", "recall patient", "missed review"],
    what: "Care Plans & Follow-Up Desk (/app/care-plans) organizes post-visit follow-ups with named staff owners, preset intervals (`5D`, `10D`, `15D`, `30D`, or Custom date), patient reminders, and overdue escalation queues.",
    why: "Prevents post-OPD drop-offs after consultation and creates accountable, measurable follow-up revenue.",
    how: [
      "Open Care Plans (/app/care-plans) or the Reception Continued Care panel.",
      "Use 'Set all' for common follow-up intervals (e.g., 10D) and customize exceptions.",
      "Assign an owner and review date; overdue tasks surface automatically in Action Centre."
    ],
    watchOut: [
      "Care plans are for routine continued care, never emergency triage.",
      "Keep the original consulting doctor selected first to preserve continuity."
    ],
    examples: [
      "After an evening OPD of 18 patients, staff bulk-assign 10D follow-ups in 30 seconds and adjust 2 post-op cases to 5D."
    ],
    quickAction: { label: "View Care Plans", href: "/app/care-plans" }
  },
  {
    id: "care-pass-vitals-lab-loop",
    title: "Care Pass Vitals & Blood Report OCR Watchlist",
    category: "Patient Care",
    paths: ["/app/care-plans", "/app/appointments"],
    keywords: [
      "care pass", "vitals log", "bp sugar weight", "uric acid", "hba1c", "abnormal report",
      "ocr watchlist", "vitals inactivity", "between visit tracking"
    ],
    aliases: ["patient logs bp", "blood test ocr", "lab parameter alert", "care pass link"],
    what: "Synthycon Care Pass links patient-logged vitals (`BP`, `Blood Sugar`, `Weight` in `patient_vitals_logs`) and automated OCR blood report extraction (out-of-range biomarkers like Uric Acid or HbA1c) directly back to doctor consultations and Growth AI tracking nudges.",
    why: "Patients actively open Care Pass between appointments when they know their doctor tracks their trend logs before visits—driving stronger adherence and timely repeat lab bookings.",
    how: [
      "Patients open their zero-download Care Pass link (`/patient` or `/patient/v3`) sent via `synthycon_care_pass_invite` or Quick Actions Care Pass Catch-Up.",
      "They log daily vitals or upload lab PDFs; OCR highlights high/low parameters as a non-diagnostic Report Watchlist pill.",
      "Unreviewed abnormal reports >24h flag doctors in Admin Agent, while 14-day vitals inactivity or 90-day un-rechecked high labs trigger polite tracking reminders."
    ],
    watchOut: [
      "OCR Watchlist pills and reminders provide informational habit awareness only—they never diagnose conditions or alter prescribed dosages."
    ],
    examples: [
      "A patient uploads a blood report showing HbA1c 7.9 (High): Care Pass displays the Report Watchlist pill and queues a 90-day repeat test recall."
    ],
    quickAction: { label: "Open Care Plans", href: "/app/care-plans" }
  },
  {
    id: "patient-portal-v3-ocr-mom-rx",
    title: "Digital Rx, Audio MoM Scribe & Patient Companion v3",
    category: "Patient Care",
    paths: ["/app/prescriptions/:id", "/patient", "/patient/v3"],
    keywords: [
      "prescription", "medicine", "medication", "dose", "print prescription", "adherence",
      "mom scribe", "indian medicine", "salt warning", "allergy check", "patient v3",
      "nixtio", "voice reminder pack", "30s pulse", "3.99", "2.85"
    ],
    aliases: ["audio transcription", "write prescription", "drug interaction", "patient ai call", "care pass app"],
    what: "Synthycon includes a fast 2-Page Digital Prescription builder (`/app/prescriptions/:id`) with fuzzy Indian medicine search, active-salt duplication & allergy checks, 90-second chunked Consultation MoM Scribe across metro languages, and the Patient Companion (`/patient/v3`) supporting optional Personal AI Voice Adherence Calls (`₹3.99` -> `₹2.85/min` in 30-second pulse billing).",
    why: "Doctors save documentation time while eliminating duplicate-salt prescription errors, and elderly patients who miss text reminders can receive gentle spoken check-in calls.",
    how: [
      "Open a consultation -> launch MoM Scribe to capture structured Chief Complaint, Diagnosis hints, and Follow-Up intervals across Indian metro languages.",
      "Add medicines using fuzzy Indian brand search (with mandatory human confirmation) while Synthycon flags duplicate salts or patient allergies.",
      "Issue & print the 2-Page Digital Rx and share via Care Pass; patients can activate dose reminders or recharge optional Voice Adherence Packs."
    ],
    watchOut: [
      "Medicine suggestions always require clinician confirmation; Synthycon never auto-prescribes.",
      "Unanswered Personal AI Reminder calls bill `₹0` (30-second pulses apply only when answered)."
    ],
    examples: [
      "Typing a misspelled brand name surfaces the exact Indian formulation with duplicate-salt warning if another active drug contains Paracetamol."
    ],
    quickAction: { label: "Open Appointments", href: "/app/appointments" }
  },
  {
    id: "vaccines-immunization-cold-chain",
    title: "Vaccines, Pediatric/Maternal Schedules & Cold-Chain",
    category: "Vaccines & Camps",
    paths: ["/app/vaccines"],
    keywords: [
      "vaccine", "vaccines", "immunization", "pediatric", "iap", "uip", "maternal",
      "td", "tdap", "cold chain", "batch", "expiry", "lot", "qr certificate", "camp roster"
    ],
    aliases: ["baby vaccine schedule", "vaccine stock", "camp excel upload", "immunization certificate"],
    what: "Vaccines & Camps (/app/vaccines) runs unified Pediatric (IAP & UIP milestones from DOB) and Maternal (EDD/Td/Tdap) vaccination schedules, generates signed tamper-proof QR Vaccine Certificates, monitors Cold-Chain batch expiry/low-stock alerts (<=30 days), and imports mass camp rosters.",
    why: "Pediatricians and maternity clinics lose follow-up doses without automated milestone shifting and risk spoilage or compliance issues without cold-chain lot tracking.",
    how: [
      "Open Vaccines & Camps (/app/vaccines) to inspect pending/completed vaccine queues.",
      "Add Cold-Chain vaccine lots (`Save Cold-Chain Batch`) to track expiry and remaining doses automatically.",
      "Generate a patient's IAP/UIP or Maternal schedule, record administration linked to a cold-chain lot, and issue a verifiable QR certificate.",
      "Upload Excel/CSV rosters for school or society vaccination drives."
    ],
    watchOut: [
      "Always link administered doses to an active, non-expired cold-chain lot.",
      "Tampering with a QR certificate payload fails cryptographic signature verification."
    ],
    examples: [
      "A clinic uploads a 120-student vaccination camp Excel sheet (auto-deduplicating phones), administers doses from Batch LOT-2026A, and sends QR certificates on WhatsApp."
    ],
    quickAction: { label: "Open Vaccines & Camps", href: "/app/vaccines" }
  },

  // ==========================================
  // 7. VOICE AI, MISSED CALLS & AI AGENTS
  // ==========================================
  {
    id: "voice-ai-telephony",
    title: "Myna Voice AI (Maya), Languages & Live Schedule Sync",
    category: "AI Agents",
    paths: ["/app/agents"],
    keywords: [
      "voice", "voice ai", "maya", "myna", "phone call", "telephony", "voice booking",
      "call log", "reception escalation", "voice availability", "hindi", "bengali", "hinglish"
    ],
    aliases: ["ai receptionist", "how does phone booking work", "languages maya speaks", "voice latency"],
    what: "Synthycon's Voice AI (`Maya` powered by the `Myna` multilingual orchestration stack) answers clinic phone lines under 0.6s in Indian English, Hindi, Hinglish, and Bengali/Banglish (with additional regional packs configurable). It queries real-time doctor slots, live OPD delays, and emergency blocks before booking confirmed slots directly into your CRM.",
    why: "Eliminates busy phone lines and lost after-hours callers while guaranteeing Voice callers never book a slot blocked by a doctor's Emergency Leave or arrive unknowingly during a 45-minute delay.",
    how: [
      "Callers dial your clinic line; Maya answers conversationally and checks `/api/voice/availability`.",
      "Active `schedule_exceptions` and today's `live_queue_state` (`delay_minutes` / reason) automatically adjust slot results and spoken notices.",
      "Booked appointments trigger instant WhatsApp confirmation + Bell notification + Care Pass invite."
    ],
    watchOut: [
      "Maya handles scheduling, clinic timings, directions, and status only—medical symptom/emergency queries escalate immediately to front-desk humans.",
      "Call transcripts and durations log automatically in `voice_call_logs`."
    ],
    examples: [
      "Caller: 'Can I see Dr. Sen at 11 AM?' -> Since Quick Actions marked '+30 min late', Maya informs the caller of the ~30 min delay before confirming the 11:30 AM opening."
    ],
    quickAction: { label: "Open AI Agents", href: "/app/agents" }
  },
  {
    id: "missed-call-recovery-pipeline",
    title: "Missed Call Recovery & Carrier Failover Pipeline",
    category: "Operations",
    paths: ["/app/action-centre", "/app/agents"],
    keywords: [
      "missed call", "missed calls", "abandoned call", "carrier recovery", "busy call",
      "voice carrier recovery", "inquiry recovery", "callback", "dropped call"
    ],
    aliases: ["what happens on missed call", "unanswered call", "recover missed call", "patient hung up"],
    what: "When a clinic call goes unanswered, hits carrier busy, or drops before booking completes, Synthycon captures the event (`voice_carrier_recovery` + `voice_call_logs`), surfaces an urgent recovery item in Action Centre, and queues a compliant WhatsApp booking/callback nudge via Admin Agent.",
    why: "Missed inbound patient calls are the #1 silent revenue leak in Indian clinics; instant WhatsApp recovery turns abandoned calls into booked OPD tokens within minutes.",
    how: [
      "Any dropped/unanswered call logs an operational recovery event (`event_source: 'voice_carrier_recovery'`).",
      "Admin Agent packages unrecovered inquiries into Action Centre (`/app/action-centre`) with exact patient counts and booking values.",
      "Click 'Approve' (or claim the manual callback item) to dispatch the approved WhatsApp callback / instant self-booking link."
    ],
    watchOut: [
      "Recovery alerts auto-close once the caller converts to a booking or staff mark the callback resolved.",
      "Outside the 24h window, recovery dispatches strictly via approved Meta templates."
    ],
    examples: [
      "3 callers hang up during peak 10 AM line congestion: Admin Agent surfaces '3 Dropped Inquiry Calls (~₹2,400 value)' in Action Centre for 1-click WhatsApp recovery."
    ],
    quickAction: { label: "Open Action Centre", href: "/app/action-centre" }
  },
  {
    id: "admin-agent-watchdog",
    title: "Admin Agent (Daily OPD Operations Watchdog)",
    category: "AI Agents",
    paths: ["/app/agents", "/app/action-centre"],
    keywords: [
      "admin agent", "pre opd", "daily audit", "morning brief", "collision reschedule",
      "same day nudge", "abandoned calls", "waitlist match", "unreviewed reports", "wallet alert"
    ],
    aliases: ["ai admin", "daily opd watchdog", "morning digest", "auto triage"],
    what: "Admin Agent (/app/agents) scans 6 critical operational areas automatically each morning (schedule collisions, unconfirmed same-day visits, dropped call inquiries, fillable waitlist openings, >24h unreviewed lab reports, and wallet/channel health) plus silently dispatches 07:30 AM doctor rosters and 1x transient reminder retries.",
    why: "Lets doctors and clinic managers supervise the entire clinic in 5-10 minutes via 1-click Action Centre approvals instead of manually auditing every screen.",
    how: [
      "Open AI Agents (/app/agents) -> click 'Run Pre-OPD Audit' or let the morning cron prepare drafts automatically.",
      "Review drafted cards in Action Centre (/app/action-centre) or tap the 08:00 AM WhatsApp Owner Morning Brief link.",
      "Click 'Approve' to execute atomically without duplicate dispatches."
    ],
    watchOut: [
      "Concurrent approvals are locked atomically.",
      "External WhatsApp dispatches respect 24h window, consent, and Meta template rules."
    ],
    examples: [
      "A cancelled 5:00 PM slot matches 2 waitlist patients: Admin Agent drafts the waitlist offer in Action Centre for instant approval."
    ],
    quickAction: { label: "Open AI Agents", href: "/app/agents" }
  },
  {
    id: "growth-officer-lifecycle",
    title: "Growth Officer AI, Touchbase Ladder & GEO/AEO",
    category: "AI Agents",
    paths: ["/app/agents", "/app/reviews", "/app/action-centre"],
    keywords: [
      "growth officer", "growth ai", "day 14", "day 30", "day 90", "day 180", "monthly check-in",
      "post visit", "repeat lab", "google review reply", "geo radar", "missed visit winback"
    ],
    aliases: ["patient retention automation", "monthly wellness check", "winback patients"],
    what: "Growth Officer AI (/app/agents) powers longitudinal retention across Day 14 recovery checks, Day 30 monthly wellness check-ins, Day 90 specialty/repeat-lab recalls, Day 180 preventive checkups, missed-visit win-backs, Zero-PHI Google review replies, and Weekly AI Search (GEO/AEO) visibility audits.",
    why: "Turns one-time OPD patients into repeat lifetime families while growing Google Maps ratings and AI Search citations automatically.",
    how: [
      "Run 'Growth & GEO Scan' in AI Agents (/app/agents) or wait for the scheduled scan.",
      "Eligibility filters automatically skip patients who already booked a future visit, opted out, or were contacted within 72 hours.",
      "Approve drafted cohorts and Google review replies cleanly inside Action Centre (/app/action-centre)."
    ],
    watchOut: [
      "Day 30/180 check-ins require `marketing_consent` and respect Reply STOP.",
      "Google review replies are screened by `validateZeroPhiReviewReply()` so zero patient treatment details are ever exposed publicly."
    ],
    examples: [
      "Patient visited on Jan 1 and never returned -> receives a warm Day-30 check-in in Feb with a 1-tap booking link."
    ],
    quickAction: { label: "Open AI Agents", href: "/app/agents" }
  },

  // ==========================================
  // 8. REVIEWS, GEO/AEO RADAR, REPORTS & ANALYTICS
  // ==========================================
  {
    id: "reviews-geo-aeo-radar",
    title: "Google Reviews, Zero-PHI Replies & GEO/AEO Radar",
    category: "Growth & SEO",
    paths: ["/app/reviews"],
    keywords: [
      "reviews", "google reviews", "geo", "aeo", "geo radar", "ai search",
      "chatgpt search", "perplexity", "google business profile", "gbp", "zero phi"
    ],
    aliases: ["reply to google reviews", "check ai ranking", "seo audit inside crm", "geo aeo report"],
    what: "Reviews, GEO & AEO (/app/reviews and `?tab=geo`) connects your Google Business Profile to monitor patient reviews, generate Zero-PHI compliant review replies, and run GEO/AEO Radar checks showing how ChatGPT, Perplexity, and Google AI Overviews cite your clinic.",
    why: "Patients increasingly ask AI assistants for the best specialist nearby; GEO Radar tracks visibility drops while Zero-PHI replies boost Google Maps trust safely.",
    how: [
      "Open Reviews, GEO & AEO (/app/reviews) to review synced Google ratings and un-replied feedback.",
      "Switch to the GEO & AEO Radar tab (`/app/reviews?tab=geo`) to view AI Search citation audits, keyword gaps, and weekly GBP post suggestions.",
      "Review and approve Zero-PHI replies before publishing."
    ],
    watchOut: [
      "Never confirm a patient's visit details, diagnosis, or procedure inside a public Google review reply.",
      "Feedback requests must never gate or selectively suppress negative reviews (violates Google Maps policy)."
    ],
    examples: [
      "A 5-star review thanking 'the doctor' gets a compliant, warm thank-you mentioning clinic timings without naming conditions."
    ],
    quickAction: { label: "Open Reviews & GEO", href: "/app/reviews" }
  },
  {
    id: "reports-and-analytics-hub",
    title: "Reports & Updates (Weekly / Monthly / Quarterly) & Analytics",
    category: "Analytics & Reports",
    paths: ["/app/reports", "/app/analytics"],
    keywords: [
      "reports", "weekly report", "monthly report", "quarterly report", "analytics",
      "insights", "executive summary", "copy whatsapp summary", "no show rate", "revenue conversion"
    ],
    aliases: ["download report", "clinic kpi", "weekly geo update", "share owner summary"],
    what: "Reports & Updates (/app/reports) compiles Weekly Briefs, Monthly Executive Summaries, and Quarterly Operational + GEO/AEO Reviews with 1-click WhatsApp owner summary copy, while Analytics & Insights (/app/analytics) visualizes booking conversion funnels, no-show reduction, and AI voice recovery.",
    why: "Gives clinic owners and partners board-ready proof of appointments saved, missed calls recovered, and GEO visibility progress.",
    how: [
      "Open Reports & Updates (/app/reports) and switch between Weekly, Monthly, and Quarterly tabs.",
      "Click 'Refresh' for live metrics or 'Copy WhatsApp Summary' to share an executive digest cleanly.",
      "Open Analytics & Insights (/app/analytics) to drill into channel attribution (WhatsApp vs Voice vs Web) and doctor load."
    ],
    watchOut: [
      "Analytics track operational throughput and recovered bookings—not medical outcomes.",
      "Visiting Doctors are redirected to `/app/my-chambers` since full clinic executive reports require admin scope."
    ],
    examples: [
      "On Sunday evening, the clinic partner opens Reports -> Weekly tab -> taps Copy WhatsApp Summary to review recovered appointments with co-founders."
    ],
    quickAction: { label: "Open Reports", href: "/app/reports" }
  },

  // ==========================================
  // 9. FLOW BUILDER, KNOWLEDGE, ACTION CENTRE & OPS
  // ==========================================
  {
    id: "automations-flow-builder",
    title: "Flow Builder & Care Reminders",
    category: "Automations",
    paths: ["/app/automations"],
    keywords: [
      "automation", "flow builder", "care reminder", "medication reminder", "cron",
      "retry", "worker stall", "automation runs", "delayed worker"
    ],
    aliases: ["stop reminders", "why reminder did not send", "automated reminder schedule"],
    what: "Care Reminders & Flow Builder (/app/automations) governs deterministic appointment (`24h`, `2h`), medication, and follow-up reminder jobs with consent guards, bounded retries (up to 3x), worker stall detection (15-min threshold), and dead-letter visibility.",
    why: "Eliminates manual reminder calls while guaranteeing failed jobs never silently vanish or loop forever.",
    how: [
      "Inspect scheduled vs delivered vs failed reminder runs inside `/app/automations`.",
      "Verify patients have `care_communications_consent` enabled and a valid WhatsApp number.",
      "Investigate bounded retries in Operations (/app/operations) before re-triggering."
    ],
    watchOut: [
      "Patients who reply STOP are automatically skipped across reminder workers.",
      "Automated flows never deliver emergency or acute triage guidance."
    ],
    examples: [
      "Tuesday 4:00 PM visit automatically queues Monday 4:00 PM (24h) and Tuesday 2:00 PM (2h) reminders."
    ],
    quickAction: { label: "Go to Automations", href: "/app/automations" }
  },
  {
    id: "action-centre-daily-queue",
    title: "Action Centre, Priority Claims & Approval Queue",
    category: "Operations",
    paths: ["/app/action-centre"],
    keywords: [
      "action centre", "action center", "priority alert", "exception", "waitlist",
      "booking approval", "schedule disruption", "failed reminder", "attention", "claim", "ai drafts"
    ],
    aliases: ["approve ai agent", "claim task", "handle exception"],
    what: "Action Centre (/app/action-centre) is the clinic's single accountable queue for Admin Agent / Growth Officer drafts, WhatsApp booking approvals (with 15-min escalation countdown), waitlist matches, missed-call carrier recovery items, and overdue care exceptions.",
    why: "Prevents duplicate staff effort via item 'Claim' ownership and keeps human sign-off mandatory before sensitive patient dispatches.",
    how: [
      "Open Action Centre (/app/action-centre) and prioritize Critical / High items first.",
      "Approve vetted AI Agent drafts in one click, or click 'Claim' before resolving a manual patient callback.",
      "Only retry failed deliveries after confirming the root issue (consent, template, or number format) is fixed."
    ],
    watchOut: [
      "Never mark an operational exception complete without completing the real-world follow-up."
    ],
    examples: [
      "Reception claims an overdue follow-up exception, calls the patient, schedules a Tuesday review, and marks the task complete."
    ],
    quickAction: { label: "Open Action Centre", href: "/app/action-centre" }
  },
  {
    id: "knowledge-base-concierge-training",
    title: "Clinic Knowledge Base (Concierge Training & Grounding)",
    category: "AI Agents",
    paths: ["/app/knowledge"],
    keywords: [
      "knowledge base", "clinic faq", "train concierge", "rag", "clinic documents",
      "concierge training", "faq upload", "grounding"
    ],
    aliases: ["teach concierge my clinic info", "add clinic faq", "upload price list to ai"],
    what: "Knowledge Base (/app/knowledge) lets clinic admins publish clinic-specific non-clinical FAQs, policies, directions, and pre-visit prep guides so your customer-facing booking concierge cites verified clinic documents with zero hallucination.",
    why: "Separates tenant-specific clinic rules (like fasting guidelines or parking) from clinical medical advice and keeps Synthycon Guide separate from patient data.",
    how: [
      "Open Knowledge Base (/app/knowledge) -> add approved clinic FAQs, lab prep instructions, or address notes.",
      "Test retrieval in preview mode to inspect exact cited sources before enabling on patient channels."
    ],
    watchOut: [
      "Never upload confidential patient records, diagnostic test results, or prescriptions into the public clinic FAQ knowledge base."
    ],
    examples: [
      "Adding 'Pre-Ultrasound Full Bladder Instructions' lets the booking concierge answer patient preparation questions consistently."
    ],
    quickAction: { label: "Open Knowledge Base", href: "/app/knowledge" }
  },

  // ==========================================
  // 10. PRICING, BILLING, WABA CALC & SETUP
  // ==========================================
  {
    id: "pricing-plans-myna-voice",
    title: "Synthycon Plans, INR/USD Pricing, PAYG & 0% Meta Markup",
    category: "Billing",
    paths: ["/app/billing", "/pricing"],
    keywords: [
      "price", "pricing", "plan", "plans", "999", "1499", "2999", "4999", "14999",
      "payg", "pay as you go", "usd", "inr", "trial", "0% markup", "zero markup", "wati", "gallabox"
    ],
    aliases: ["how much does synthycon cost", "subscription fee", "meta markup", "voice minute pricing"],
    what: "Every Synthycon plan starts with a 7-day free trial in INR or USD (+ GST in India): Clinic Core (`₹999/mo`, `$12/mo`, Quick Actions/Queue/Rx/Care Pass/0% WABA), Voice Flex PAYG (`₹1,499/mo`, `$18/mo`, 24/7 Voice AI at `₹6.50→₹5.49/min`), Voice Starter (`₹2,999/mo`, `$35/mo`, 150 Voice mins + Day-Before Follow-Ups + Morning Brief + Capped Copilot/Scribe), Pro Growth Popular (`₹4,999/mo`, `$59/mo`, 300 Voice mins + Full 13-Lang Scribe + Admin & Growth Agents + Google Review Engine), and Hospital & Multi-Branch (`₹14,999/mo`, `$179/mo`, 1,000 Voice mins + up to 25 branches & 50+ synced doctors). Meta WhatsApp Cloud API carries strictly `0%` markup.",
    why: "Clarity on included voice minutes, AI tools, and direct-to-Meta conversation billing lets clinics budget transparently without surprise overcharges.",
    how: [
      "Open Plans & Billing (/app/billing) to compare deliverables per tier or initiate secure checkout.",
      "Connect your Meta WABA directly in Integrations so Meta bills official Utility/Marketing conversation fees directly at 0% Synthycon markup.",
      "Optional extra Voice minute top-up packs start cleanly at ₹6.00/min (`₹600 / 100 mins`) on Starter/Pro Growth and ₹5.50/min on Hospital."
    ],
    watchOut: [
      "WABA Calc planning estimates and shadow pilot ledgers are decision aids—not live invoices—until wallet activation is explicitly authorized."
    ],
    examples: [
      "A polyclinic picks Pro Growth (₹4,999/mo + GST) for 300 Voice minutes, Full 13-Lang Scribe, Admin & Growth Agents, Google Reviews, and 0% Meta markup."
    ],
    quickAction: { label: "View Plans & Billing", href: "/app/billing" },
    faqs: [
      {
        q: "Does Synthycon add markup on WhatsApp API messages?",
        a: "No. Synthycon charges 0% markup on Meta WhatsApp Cloud API fees—clinics connect via Meta Embedded Signup and pay Meta directly."
      }
    ]
  },
  {
    id: "billing-waba-calculator",
    title: "WABA Cost Calculator & Shadow Operational Wallet",
    category: "Billing",
    paths: ["/app/billing"],
    keywords: [
      "waba calc", "calculator", "whatsapp cost", "rate card", "billing", "wallet",
      "razorpay topup", "paise", "utility rate", "marketing rate", "shadow mode", "reconciliation"
    ],
    aliases: ["estimate whatsapp cost", "patients per doctor field", "why shadow wallet"],
    what: "WABA Calc (accessible beside 'Take a tour' and inside `/app/billing`) simulates monthly WhatsApp utility and marketing expenditure based on average patients per doctor per day x active doctors x 26 working days, alongside a shadow-mode reconciliation ledger.",
    why: "Clinics see realistic conversation volume (3 core utility messages per booking: Confirmation, 24h Reminder, 2h Reminder) before activating live wallet billing.",
    how: [
      "Open WABA Calc and enter average daily patients per **one** doctor (not total clinic volume), number of doctors, and optional follow-up/marketing counts.",
      "Use the `i` info icons for plain-language explanations of rate cards and 24-hour free service windows.",
      "Inspect Shadow Mode exports inside `/app/billing` for pilot reconciliation."
    ],
    watchOut: [
      "Customer-initiated 24h service window replies incur ₹0 Meta utility fee.",
      "Operational wallet top-ups and live debits stay disabled in shadow mode until pilot reconciliation is approved."
    ],
    examples: [
      "2 doctors seeing 20 patients/day x 26 days = 1,040 visits -> 3,120 core utility reminders modeled transparently."
    ],
    quickAction: { label: "Open Billing & WABA Calc", href: "/app/billing" }
  },
  {
    id: "settings-business-setup",
    title: "Business Setup: Branches, Maps Links, Chambers & Sessions",
    category: "Settings",
    paths: ["/app/settings"],
    keywords: [
      "settings", "business setup", "clinic setup", "chambers", "services", "doctors",
      "consultation fee", "google maps", "working hours", "availability", "brochure", "pdf"
    ],
    aliases: ["add google maps link", "upload clinic pdf brochure", "add doctor schedule", "morning evening slots"],
    what: "Business Setup (/app/settings) is the single source of truth for clinic profile, public PDF brochure (up to 10MB), branch Google Maps share links, examination chambers, services/durations/fees, named doctors, and recurring weekly shift sessions.",
    why: "Voice AI, WhatsApp Booking Concierge, public links, and Reception Today boards all derive live slots and map directions directly from Business Setup.",
    how: [
      "Open Business Setup (/app/settings).",
      "Add each clinic branch with full address + Google Maps share URL.",
      "Define services (duration, buffer, fee) and chambers.",
      "Add named doctors and create separate weekly sessions for morning and evening shifts or multi-branch visits."
    ],
    watchOut: [
      "Never leave a live provider named 'Primary provider'; use real doctor names.",
      "Never upload confidential patient records into the public brochure slot."
    ],
    examples: [
      "Pasting Ranikhuthi Chamber's Google Maps link ensures WhatsApp 'Clinic timings & location' replies include a tappable route pin."
    ],
    quickAction: { label: "Go to Business Setup", href: "/app/settings" }
  },

  // ==========================================
  // 11. TEAM, READINESS, OPERATIONS, LOGS, PWA & GUIDE SAFETY
  // ==========================================
  {
    id: "readiness-pilot-gate",
    title: "Go-Live Readiness, Owners & Operations Recovery",
    category: "Administration",
    paths: ["/app/readiness", "/app/operations", "/app/activity", "/app/team", "/app/super-cto"],
    keywords: [
      "readiness", "pilot", "planned pilot start date", "go hold", "launch hold", "acceptance",
      "rollback", "closeout", "operations", "dead letter", "incident", "activity logs",
      "team", "roles", "owner", "admin", "member", "deactivate", "super cto"
    ],
    aliases: ["go live checklist", "how to add staff", "failed job retry", "audit trail", "remove staff"],
    what: "Administration covers Go-Live Readiness (/app/readiness — named pilot & rollback owners, planned pilot start date, GO/HOLD gates, synthetic acceptance), Operations (/app/operations — dead-letter recovery, bounded retries, incident records), Team Operations (/app/team — staff invites, personal tasks, role separation, safe deactivation), and Activity Logs (/app/activity — immutable workspace audit trail).",
    why: "Ensures clinics never launch on guesswork, resolves stalled background workers transparently, and preserves audit history when team members change.",
    how: [
      "Record pilot owner, rollback owner, and planned pilot start date in Go-Live Readiness (/app/readiness) and keep HOLD until synthetic booking + WhatsApp template tests pass.",
      "Invite receptionists or co-admins in Team Operations (/app/team); deactivate departed staff rather than deleting them to preserve logs.",
      "Use Operations (/app/operations) to inspect failed job causes before retrying, and Activity Logs (/app/activity) to audit who ran protected actions."
    ],
    watchOut: [
      "A planned pilot start date never unlocks live traffic on its own—GO requires verified evidence.",
      "Never store clinical diagnoses inside general operational incident notes."
    ],
    examples: [
      "If pilot or rollback owner is blank, Readiness enforces HOLD even when calendar slots are configured."
    ],
    quickAction: { label: "Open Go-Live Readiness", href: "/app/readiness" }
  },
  {
    id: "notifications-bell-system",
    title: "Dashboard Bell Notifications & Mark-Read Flow",
    category: "Notifications",
    paths: ["/app"],
    keywords: [
      "bell", "notification", "notifications", "unread badge", "mark all read",
      "booking notification", "template approved alert", "alerts"
    ],
    aliases: ["top right bell", "unread alerts"],
    what: "The header Bell Notification tray alerts clinic users immediately when new Voice/WhatsApp/Web bookings arrive, Meta approves templates, or urgent reminders fail.",
    why: "Front desk teams spot new arrivals and escalations without manual page refreshes and can jump straight to the relevant booking.",
    how: [
      "Click the Bell icon in the top header to view recent alerts.",
      "Tap a notification to mark it read and open its record, or click 'Mark all read'."
    ],
    watchOut: [
      "Opening an alert does not complete an Action Centre exception—finish ownership work in Action Centre."
    ],
    examples: [
      "A new WhatsApp booking immediately increments the header Bell badge with patient name, doctor, and time."
    ],
    quickAction: { label: "Open Overview", href: "/app" }
  },
  {
    id: "notifications-pwa-push",
    title: "PWA Install (Android/iOS/Desktop) & Lock-Screen Alerts",
    category: "Notifications",
    paths: ["/app"],
    keywords: [
      "pwa", "mobile app", "install app", "service worker", "lock screen alert",
      "web push", "enable alerts", "omnirelay-sw.js", "android", "ios", "download pwa"
    ],
    aliases: ["install synthycon app", "desktop shortcut", "push alert not coming"],
    what: "Synthycon installs as a Progressive Web App (PWA) with background Service Worker (`omnirelay-sw.js`) WebPush support for Chrome, Edge, Android, and iOS 16.4+ Safari Home Screen apps.",
    why: "Lets doctors receive zero-PHI lock-screen booking and urgent disruption pings without installing an App Store binary.",
    how: [
      "Open Synthycon CRM in Chrome or Edge -> use the browser Install icon or sidebar/header install prompt ('Add to Home Screen' on mobile Safari).",
      "Click 'Enable alerts' on your trusted device and grant notification permission."
    ],
    watchOut: [
      "Enable push alerts only on trusted clinic/doctor devices; iOS requires Safari -> Add to Home Screen on iOS 16.4+.",
      "Push alerts contain zero clinical details (Zero-PHI) for lock-screen privacy."
    ],
    examples: [
      "A clinic owner installs the Synthycon PWA on Android and gets instant lock-screen alerts whenever Maya books a Voice appointment."
    ],
    quickAction: { label: "Open Overview", href: "/app" }
  },
  {
    id: "guided-start-onboarding",
    title: "Safe First-Time Clinic Setup Order",
    category: "Workspace",
    paths: ["/app/settings", "/app/readiness"],
    keywords: [
      "first time", "getting started", "setup order", "onboarding", "new clinic", "new account", "go live"
    ],
    aliases: ["how to start new clinic", "step by step setup"],
    what: "Follow Synthycon's proven 5-step launch order: Business Setup (branches, Maps links, services, doctors, schedules) -> Team Roles -> WhatsApp Embedded Signup & Template Sync -> Synthetic Test Booking & Delivery -> Go-Live Readiness GO.",
    why: "Prevents public links or automated reminders from exposing incomplete doctor schedules or unverified templates.",
    how: [
      "Complete branches, chambers, services, named doctors, and shift sessions in Business Setup (/app/settings).",
      "Connect WhatsApp in Integrations (/app/integrations) and verify approved templates.",
      "Run one synthetic booking & test delivery, then record owners and planned pilot start date in Go-Live Readiness (/app/readiness)."
    ],
    watchOut: [
      "Stay in HOLD until a verified synthetic delivery succeeds—never assume readiness from a planned date alone."
    ],
    examples: [
      "New clinic finishes Business Setup first, runs 1 test booking on WhatsApp, confirms template receipt, and marks GO on Pilot Day."
    ],
    quickAction: { label: "Go to Business Setup", href: "/app/settings" }
  },
  {
    id: "guide-safety-boundaries",
    title: "Guide Safety & Read-Only Privacy Boundaries",
    category: "Help & Safety",
    paths: [],
    keywords: [
      "guide privacy", "guide access", "what can guide access", "safe answer", "patient data", "phi", "support ticket"
    ],
    aliases: ["can guide see my patients", "raise support ticket"],
    what: "Synthycon Guide is strictly an informational product expert powered by the verified Synthycon knowledge corpus. It has zero access to workspace database rows, patient identities, phone numbers, prescriptions, chat history, or credentials.",
    why: "Separating explanatory product help from live tenant records guarantees patient privacy and prevents unintended data mutations.",
    how: [
      "Ask anything about Synthycon features, billing, Meta templates, Voice AI, or troubleshooting.",
      "Use the relevant CRM workspace (`/app/action-centre`, `/app/quick-actions`, `/app/appointments`) to act on real clinic records.",
      "Click 'Raise Support Ticket' inside the Guide drawer to escalate workspace-specific engineering issues directly."
    ],
    watchOut: [
      "Never paste patient names, mobile numbers, test reports, passwords, or payment secrets into Guide chat.",
      "Guide never provides medical diagnoses, medicine dosages, legal opinions, or financial guarantees."
    ],
    examples: [
      "Asking Guide how Emergency Leave works returns exact steps and a link to Quick Actions without ever reading your appointment database."
    ],
    quickAction: { label: "Open Action Centre", href: "/app/action-centre" }
  },
  {
    id: "crm-2027-01-01-updates",
    title: "2027-01-01 CRM, Care Pass Voice Reminders R2 & Copilot Safety Updates",
    category: "Release & Safety Updates",
    paths: ["/app/appointments", "/app/contacts", "/app/action-centre", "/app/integrations", "/patient"],
    keywords: [
      "more actions", "cancel appointment dialog", "care pass voice reminders", "call 2 skip",
      "dtmf 9", "opt out", "rx confirm", "one time reminder", "copilot actions", "bulk reschedule",
      "synthycon.com", "249", "runtime controls", "expires_at", "family otp", "medical icon"
    ],
    aliases: ["what changed", "latest updates", "new drawer", "tennis reminder fix", "copilot 400 fix"],
    what: "Covers all live updates through 01 Jan 2027: redesigned Appointment & Patient Drawers (single status-driven primary CTA, More Actions overflow menu, AlertDialog cancel confirmation, draft-only WhatsApp presets, formatted +91 phones and human-readable status labels, RxConfirmSheet raised above consultation mode, abort-safe PHI loading, server-resolved caller ID), Care Pass Voice Reminders R2 (one-time safe defaults, IST dates, Call-2 skip, DTMF 9 opt-out, OTP cooldown/lockout/CAS), anti-slop CRM hardening (zero browser alert popups, inline banners, route error boundaries), 2/day express-slot cap & holiday/leave reschedule guards, direct_byo refund parity, canonical synthycon.com branding (₹249/mo Care Pass), and Clinic Copilot Gemini tool schema + system_runtime_controls.expires_at fixes.",
    why: "Prevents accidental cancellations, cross-patient data flashes, unintended recurring voice reminder calls, and stale product answers inside Guide and Copilot.",
    how: [
      "On /app/appointments, click a visit to see one status-driven primary CTA plus More Actions for Start Consultation, Complete Visit, AI Outbound Call, Reschedule, Assign Substitute, Mark No-Show, or Cancel Appointment (with confirmation dialog).",
      "On Care Pass reminders, new reminders default to one-time in IST. Patients can skip Call 2 from the UI or press DTMF 9 on the call to opt out.",
      "Use Clinic Copilot for signed preview-and-confirm workflows across scheduling, reminders, tasks, campaigns, and reports; every write requires clicking Confirm & Execute."
    ],
    watchOut: [
      "Automated WhatsApp cancellation and emergency notices require patient care consent, connected WhatsApp, and approved Meta templates (cancellation / emergency_notice) under /app/integrations.",
      "Clinic Copilot never signs prescriptions, edits diagnoses/dosages, deletes patient records, or modifies API keys/bank settings."
    ],
    examples: [
      "Asking 'How do I cancel Dr. Soumya's visits today?' routes to either Emergency change on /app/appointments or Clinic Copilot's emergency_leave preview card."
    ],
    quickAction: { label: "Open Appointments", href: "/app/appointments" }
  }
];

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s/_-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function scoreKnowledgeCard(card: KnowledgeCard, fullText: string, pathname = ""): number {
  const haystack = fullText.toLowerCase();
  const tokens = tokenizeQuery(haystack);
  let score = 0;

  if (pathname && card.paths.some((p) => p === pathname || (p !== "/app" && pathname.startsWith(p)))) {
    score += 10;
  }

  for (const phrase of [...card.keywords, ...(card.aliases ?? [])]) {
    const p = phrase.toLowerCase();
    if (haystack.includes(p)) {
      score += p.includes(" ") ? 10 : 5;
    }
  }

  for (const faq of card.faqs ?? []) {
    const fq = faq.q.toLowerCase();
    for (const token of tokens) {
      if (fq.includes(token)) score += 3;
    }
  }

  for (const ts of card.troubleshooting ?? []) {
    const sym = ts.symptom.toLowerCase();
    if (haystack.includes(sym)) score += 12;
    for (const token of tokens) {
      if (sym.includes(token) || ts.cause.toLowerCase().includes(token)) score += 2;
    }
  }

  for (const token of tokens) {
    if (card.title.toLowerCase().includes(token)) score += 6;
    if (card.what.toLowerCase().includes(token)) score += 2;
    if (card.why.toLowerCase().includes(token)) score += 1;
    if (card.how.some((h) => h.toLowerCase().includes(token))) score += 2;
  }

  return score;
}

export function searchMasterKnowledge(query: string, pathname = ""): KnowledgeCard[] {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return [];

  return OMNIRELAY_MASTER_KNOWLEDGE
    .map((card) => ({ card, score: scoreKnowledgeCard(card, normalized, pathname) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.card);
}
