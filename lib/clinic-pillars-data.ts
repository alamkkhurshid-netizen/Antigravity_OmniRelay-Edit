export type FeatureDetail = {
  id: string;
  name: string;
  badge?: "Live" | "Coming Soon";
  what: string;
  why: string;
  how: string;
  output: string;
};

export type ClinicPillar = {
  id: string;
  label: string;
  headline: string;
  subheadline: string;
  features: FeatureDetail[];
};

export const CLINIC_PILLARS: ClinicPillar[] = [
  {
    id: "voice",
    label: "1. Voice AI (Inbound & Outbound)",
    headline: "24/7 Multilingual Receptionist & Automated Patient Calling",
    subheadline:
      "Never lose another patient to a busy tone, lunch break, or unconfirmed slot—powered by Plivo Voice & Indian multilingual speech AI.",
    features: [
      {
        id: "2.1",
        name: "24/7 Multilingual Inbound AI Receptionist (Maya)",
        badge: "Live",
        what: "Answers clinic calls automatically in Indian English, Hindi/Hinglish, and Bengali/Banglish.",
        why: "Clinics miss 30–50% of calls during peak OPD hours, lunch breaks, and after-hours.",
        how: "Plivo streaming connects to our low-latency voice pipeline with real-time caller language matching.",
        output: "Zero missed patient calls 24/7 and drastically lower front-desk call load.",
      },
      {
        id: "2.2",
        name: "Live CRM Doctor Roster & Fee Lookup",
        badge: "Live",
        what: "Speaks exact active doctors, departments, and per-doctor consultation fees.",
        why: "Static bots quote outdated doctors or wrong fees, causing front-desk disputes.",
        how: "Syncs directly with your clinic's doctor profiles, departments, and per-doctor fee settings.",
        output: "100% accurate specialist & fee guidance on every single call.",
      },
      {
        id: "2.3",
        name: "Calendar-Aware Slot Resolution",
        badge: "Live",
        what: "Checks doctor sitting weekdays, chamber hours, leaves/holidays, and existing bookings before offering a slot.",
        why: "Prevents booking patients on Sundays, non-sitting days, or doctor leave days.",
        how: "Evaluates availability rules, active schedule exceptions, and booked slots across a 31-day lookahead.",
        output: "Zero double-bookings or invalid-day appointments.",
      },
      {
        id: "2.4",
        name: "Caller Memory Recognition",
        badge: "Live",
        what: "Greets returning callers by context—referencing upcoming visits or past doctors.",
        why: "Treating repeat patients like strangers feels robotic and slows down rebooking.",
        how: "Loads caller history per clinic organization and tailors the opening greeting.",
        output: "Faster 30-second rebookings and warm clinic hospitality.",
      },
      {
        id: "2.5",
        name: "Dial-108 Emergency Bypass & Warm Front-Desk Transfer",
        badge: "Live",
        what: "If an emergency is described, Maya stops booking, instructs the caller to dial 108, and rings your desk immediately.",
        why: "Synthycon does not assess symptoms or triage—keeping software strictly administrative while connecting urgent callers to staff.",
        how: "Bridges urgent calls straight to your receptionist number, alerts staff on WhatsApp, and stops AI metering on transfer.",
        output: "Instant human escalation with clear non-diagnostic boundaries.",
      },
      {
        id: "2.6",
        name: "24h & 2h Outbound Reminder, No-Show & Missed-Call Callbacks",
        badge: "Live",
        what: "Automatically calls to confirm upcoming visits, recover late no-shows, and call back short hang-ups.",
        why: "Unconfirmed slots and missed callbacks leak daily OPD revenue to competitors.",
        how: "15-minute TRAI-DND-scrubbed scheduler dials during legal IST daytime hours with Redis deduplication.",
        output: "Higher OPD attendance and recovered patient bookings.",
      },
      {
        id: "2.7",
        name: "Outbound Voice Broadcast Campaigns (CRM & CSV)",
        badge: "Live",
        what: "Automated voice outreach to all consented CRM patients or uploaded CSV lists.",
        why: "Calling 100+ patients manually for camps, recalls, or lab reports takes days of staff time.",
        how: "Launch directly from /app/campaigns with DND scrubbing and 09:00–21:00 IST enforcement.",
        output: "Reach hundreds of patients in minutes with zero manual dialing.",
      },
      {
        id: "2.8",
        name: "Call Recordings, Redacted Transcripts & DPDP Retention",
        badge: "Live",
        what: "Stores call MP3s, redacted transcripts, duration, outcome, and INR cost with 30-day auto-purge.",
        why: "Clinics need quality auditability while staying compliant with India's DPDP Act.",
        how: "Logs every call to Supabase with PII redaction and scheduled 30-day retention cleanup.",
        output: "Complete audit trail and DPDP privacy readiness.",
      },
    ],
  },
  {
    id: "whatsapp",
    label: "2. WhatsApp & Email Flow",
    headline: "Official Meta WhatsApp Automation & Clinic-Branded Email",
    subheadline:
      "Every booking, reminder, prescription, doctor roster, and emergency notice delivered cleanly on WhatsApp and email.",
    features: [
      {
        id: "1.1",
        name: "Instant Booking Confirmation (With Fee Transparency)",
        badge: "Live",
        what: "Automated Meta WhatsApp template sent immediately after any voice or web booking.",
        why: "Eliminates 'Did my appointment get confirmed?' follow-up calls to reception.",
        how: "Delivers Doctor, Clinic, Service, Date/Time, Chamber, Consultation Fee, and Booking Ref via Meta Cloud API.",
        output: "Fewer front-desk calls and clear fee expectations before arrival.",
      },
      {
        id: "1.2",
        name: "1-Tap Express Booking Handoff",
        badge: "Live",
        what: "Pre-filled booking link (/book/clinic?handoff=...) sent inside WhatsApp.",
        why: "Patients drop off when forced to re-type name, phone, and doctor on long web forms.",
        how: "Pre-loads patient details, doctor, and next available slot for 10-second confirmation.",
        output: "Higher follow-up and recall conversion into confirmed slots.",
      },
      {
        id: "1.3",
        name: "24h & 2h Pre-Visit Reminders + Reschedule/Cancel Sync",
        badge: "Live",
        what: "Scheduled WhatsApp & email reminders plus instant updates whenever slots move or cancel.",
        why: "Cuts forgotten OPD visits and prevents patients from arriving at old slot times.",
        how: "Automated cron & booking hooks verify consent and dispatch approved Meta templates.",
        output: "Lower no-show rate and fuller doctor chambers.",
      },
      {
        id: "1.4",
        name: "Consent-Safe Broadcasts & Emergency Leave Notices",
        badge: "Live",
        what: "Segmented WhatsApp campaigns (dormant, health concern, CSV) plus targeted doctor-leave alerts.",
        why: "When a doctor has an emergency, calling 30 booked patients manually overwhelms staff.",
        how: "Filters by consent & opt-outs; emergency mode notifies affected patients and creates staff tasks for unreachable ones.",
        output: "Zero missed patients during sudden OPD disruptions.",
      },
      {
        id: "1.5",
        name: "Digital Prescriptions, Medication Reminders & Daily Doctor Roster",
        badge: "Live",
        what: "Printable Rx PDFs, daily medicine reminders, and automated morning OPD rosters sent to doctors.",
        why: "Patients forget dosages and doctors want their daily patient list without logging into dashboards.",
        how: "Rx builder creates structured schedules and daily cron dispatches doctor rosters automatically.",
        output: "Better treatment adherence and prepared doctors every morning.",
      },
      {
        id: "1.6",
        name: "Shared Clinic Inbox & Branded Email Channel",
        badge: "Live",
        what: "Unified staff WhatsApp inbox alongside transactional HTML emails from your clinic domain.",
        why: "Stops reception from losing patient chats across personal phones and gives corporate patients email receipts.",
        how: "Centralizes threads in /app/conversations and sends branded emails via /api/settings/email-domain.",
        output: "Auditable, professional multi-channel patient communication.",
      },
    ],
  },
  {
    id: "followups",
    label: "3. Follow-Ups, Vaccines & Revenue",
    headline: "Turn 'Come Back in 1 Month' Into Tangible Future Revenue",
    subheadline:
      "Schedule revisits and vaccinations in 5 seconds, let AI resolve real future slots, and forecast next month's clinic revenue.",
    features: [
      {
        id: "2.8",
        name: "6 Clinical Follow-Up & Vaccination Case Types",
        badge: "Live",
        what: "Supports Routine Follow-Ups, Critical Follow-Ups, Vaccinations (with dose), Lab Reviews, Chronic Care, and Post-Procedure Checks.",
        why: "Doctors recommend 1-month revisits or booster shots, but 60%+ of patients forget without structured recall.",
        how: "1-click presets (1 Week, 2 Weeks, 1 Month, 3 Months) right inside every patient's profile (/app/contacts).",
        output: "Structured revisit pipeline across every department.",
      },
      {
        id: "2.9",
        name: "Auto-Booking on Reminder Calls + Smart Calendar Shift",
        badge: "Live",
        what: "Maya calls when due, skips Sundays/holidays/leaves automatically, and books the slot directly on the call.",
        why: "A follow-up set '1 month later' often lands on a Sunday or leave day—manual rescheduling wastes staff hours.",
        how: "Scheduler runs calendar-aware slot lookup before dialing and writes confirmed bookings straight to appointments.",
        output: "Higher revisit retention with zero front-desk effort.",
      },
      {
        id: "2.10",
        name: "Executive Analytical Dashboard & AI Operations Copilot (/app/analytics)",
        badge: "Live",
        what: "Real-time clinic KPIs: booking conversion funnel, doctor utilization, OPD wait-time delays, WhatsApp spend, and AI Copilot insights.",
        why: "Clinic owners need instant clarity on which doctors are under-booked, where patients drop off, and why queues slow down.",
        how: "Aggregates appointments, queue tokens, reminders, and care tasks into /app/analytics with CSV export and AI Copilot.",
        output: "Data-driven OPD staffing, faster queues, and measurable clinic ROI.",
      },
      {
        id: "2.11",
        name: "30/60/90-Day Follow-Up & Revenue Forecast (/app/analytics)",
        badge: "Live",
        what: "Shows expected upcoming follow-up visits and projected INR revenue with doctor and date drill-downs.",
        why: "Clinic owners and pediatricians need tangible visibility into next month's expected patient flow and revenue.",
        how: "Maps pending/booked follow-ups to each doctor's real consultation fee and groups by date and doctor.",
        output: "Tangible forward revenue visibility down to individual patient names.",
      },
    ],
  },
  {
    id: "growth",
    label: "4. Google Ranking & Reviews",
    headline: "Climb Google Maps Top 3 & Capture Direct Commission-Free Bookings",
    subheadline:
      "Every patient receives the same Google review invite with zero gating, while private feedback alerts notify your desk immediately.",
    features: [
      {
        id: "3.1",
        name: "Day-After Check-In & Policy-Safe Google Review Invites",
        badge: "Live",
        what: "Day-after AI call checks satisfaction and invites every patient equally to review on Google Maps.",
        why: "Review gating violates Google's Maps policy and risks clinic suspension; sending equal invites plus private desk alerts grows trust safely.",
        how: "Every patient gets the exact same Google review link while low ratings also open a priority desk recovery alert inside Clinic Cloud.",
        output: "Consistent Google review velocity with zero policy-violation risk.",
      },
      {
        id: "3.2",
        name: "QR Standees & Tracked Review Attribution",
        badge: "Live",
        what: "Clinic-branded QR posters and short links (/r/[code]) tracking clicks and conversions.",
        why: "Clinics need to know which desk, doctor, or campaign actually generates Google reviews.",
        how: "Logs every scan and feedback submission per clinic organization.",
        output: "Measurable review ROI across every clinic touchpoint.",
      },
      {
        id: "3.3",
        name: "Local Geo-Grid Google Maps Rank Tracker",
        badge: "Live",
        what: "Tracks how your clinic ranks on Google Maps across surrounding local neighborhoods.",
        why: "You might rank #1 on your street but #12 two kilometers away—invisible to nearby patients.",
        how: "Monitors local search grid positions inside /app/reviews.",
        output: "Clear visibility into where your clinic wins or needs local SEO focus.",
      },
      {
        id: "3.4",
        name: "SEO-Ready Public Clinic Booking Pages (/book/[slug])",
        badge: "Live",
        what: "Dedicated clinic booking pages with MedicalClinic JSON-LD structured data and dynamic sitemaps.",
        why: "Patients searching '<Your Clinic> appointment' should book with you directly—not pay directory commissions.",
        how: "Generates dynamic metadata, schema markup, and sitemap entries for every active clinic.",
        output: "More direct, commission-free patient bookings from Google Search.",
      },
    ],
  },
  {
    id: "payments",
    label: "5. Payments, Deposits & Billing",
    headline: "Razorpay, Cashfree, UPI Deposit Links & 18% GST Invoices",
    subheadline:
      "Flexible payment rules per doctor and transparent prepaid AI metering—built for Indian clinics.",
    features: [
      {
        id: "5.1",
        name: "Per-Doctor Payment Modes (Pay at Clinic / Deposit / Prepay)",
        badge: "Live",
        what: "Configure per doctor/service whether patients pay at the desk or pay an advance deposit online.",
        why: "High-demand specialists need token deposits to prevent no-shows, while routine OPD prefers Pay-at-Clinic.",
        how: "Enforced automatically across web bookings and voice confirmations.",
        output: "Fewer high-value no-shows without adding friction to routine visits.",
      },
      {
        id: "5.2",
        name: "Dual Gateways (Razorpay + Cashfree) & /pay/[token] Links",
        badge: "Live",
        what: "Accept UPI, Cards, and NetBanking via tokenized payment links and clinic wallet top-ups.",
        why: "Patients booking on a phone call can't swipe a card—they need an instant 1-tap UPI link.",
        how: "Cryptographically verified checkout sessions update appointment payment status in real time.",
        output: "Instant online collection directly from voice & WhatsApp journeys.",
      },
      {
        id: "5.3",
        name: "AI Wallet Metering & Automated 18% GST Invoices",
        badge: "Live",
        what: "Prepaid top-ups with per-call INR duration metering, quota checks, and downloadable GST invoices.",
        why: "Manual invoicing wastes admin hours and risks unexpected telecom bills.",
        how: "Tracks exact AI seconds per call (stopping on transfer) and generates structured invoice records.",
        output: "Predictable SaaS billing and audit-ready GST records.",
      },
    ],
  },
  {
    id: "operations",
    label: "6. Operations, Portal & Security",
    headline: "Clinic Operations, Self-Learning AI, Patient Portal & Zero-Trust Security",
    subheadline:
      "Built for real multi-doctor clinics with bulk onboarding, Google Calendar sync, DPDP privacy, and a growing patient portal.",
    features: [
      {
        id: "6.1",
        name: "Bulk Doctor CSV Import & Live OPD Token Queue",
        badge: "Live",
        what: "Onboard 20+ doctors (WBMC reg, chambers, fees, schedules) in minutes and track live OPD tokens.",
        why: "Manual setup takes hours and crowded waiting rooms frustrate patients.",
        how: "CSV importer populates rosters & rules; /app/clinic-operations manages live arrived/called/completed queues.",
        output: "2-minute clinic onboarding and smoother waiting-room flow.",
      },
      {
        id: "6.2",
        name: "Google Calendar Two-Way Sync & .ics Feeds",
        badge: "Live",
        what: "Syncs clinic bookings with doctors' Google Calendars plus live .ics calendar feeds.",
        why: "Doctors already check Google Calendar on their phones throughout the day.",
        how: "OAuth calendar sync + per-doctor and per-patient .ics feed endpoints.",
        output: "Doctors always have live OPD visibility on their phones.",
      },
      {
        id: "6.3",
        name: "Weekly Human-Approved Voice & Prompt Audit",
        badge: "Live",
        what: "Automated weekly log reviews surface missed phonetic doctor names, fee/FAQ gaps, and transfer phrases for 1-click admin approval.",
        why: "Voice receptionists improve fastest when admins review real weekly caller questions and approve exact rule updates.",
        how: "Generates structured review items in /app/agents & /oem/voice-audit before updating approved clinic_voice_rules.",
        output: "Higher booking accuracy through human-reviewed weekly tuning.",
      },
      {
        id: "6.4",
        name: "Zero-Trust Security, TRAI DND & DPDP Compliance",
        badge: "Live",
        what: "Signed webhook verification, LLM output sanitization, silence/loop wallet guards, DND scrubbing, and 30-day call retention cleanup.",
        why: "Healthcare data and prepaid telephony balances must be protected against spoofing and bot loops.",
        how: "Enforces X-Plivo-Signature-V3, X-Hub-Signature-256, RLS tenant isolation, and real-time DND checks.",
        output: "Enterprise-grade clinical privacy and wallet protection.",
      },
      {
        id: "6.5",
        name: "Consultation MOM Transcript, Care Pass 3D Companion & AI Reminders",
        badge: "Live",
        what: "Regional doctor–patient MOM summaries (with portal share toggle), 3D AI companion, 2-call morning/medicine voice scheduler, and OTP self-rescheduling.",
        why: "Patients forget dosages or post-visit advice and need engaging daily follow-through without installing an app.",
        how: "Authenticated /patient portal + /booking/manage OTP flow synced directly to clinic encounters.",
        output: "Fewer routine reception calls and stronger long-term adherence.",
      },
      {
        id: "6.6",
        name: "Closed-Loop Pediatric Immunization & Family Hub",
        badge: "Live",
        what: "Unified doctor–patient vaccine dose schedules, due reminders, auto-booked next visits, QR verification, and family profile switching.",
        why: "Parents manage kids' vaccines and elderly parents' visits and need clear, verified follow-ups.",
        how: "Links family guardians, dose trackers, and verifiable QR vaccine pages (/verify/vaccine/[code]).",
        output: "Higher family retention and zero missed pediatric boosters.",
      },
    ],
  },
];

export const PATIENT_JOURNEY_STEPS = [
  {
    step: "01",
    title: "Call or WhatsApp",
    desc: "Patient calls at midnight or taps your WhatsApp link. Maya answers in English, Hindi, or Bengali.",
  },
  {
    step: "02",
    title: "Calendar-Aware Booking",
    desc: "AI checks real sitting hours, doctor leaves, and fees—then sends WhatsApp + Express payment/booking details.",
  },
  {
    step: "03",
    title: "OPD Queue, MOM & Digital Rx",
    desc: "24h/2h reminders cut no-shows; doctors record regional Consultation MOMs and issue structured Digital Rx PDFs.",
  },
  {
    step: "04",
    title: "Policy-Safe Google Reviews",
    desc: "Day-after AI call checks satisfaction—every patient gets the same Google Review link while issues alert staff privately.",
  },
  {
    step: "05",
    title: "1-Month Follow-Up & Forecast",
    desc: "Doctor schedules revisit or vaccine dose in 1 click; AI recalls the patient and forecasts next month's revenue.",
  },
];

export const CLINIC_COMPARISON_ROWS = [
  {
    feature: "Flat Pricing (Unlimited Doctors)",
    synthycon: "₹999 – ₹14,999/mo",
    practo: "₹1,499 – ₹5,000+/mo + commissions",
    whatsappOnly: "₹1,500 – ₹2,799/mo",
  },
  {
    feature: "24/7 Multilingual Voice AI (EN / HI / BN)",
    synthycon: "Included (Inbound + Outbound)",
    practo: "Not included",
    whatsappOnly: "Not included",
  },
  {
    feature: "Calendar-Aware Leave & Holiday Slot Logic",
    synthycon: "Included (31-day lookahead)",
    practo: "Manual only",
    whatsappOnly: "Not included",
  },
  {
    feature: "Follow-Up, Vaccination & Revenue Forecast",
    synthycon: "Included (30/60/90-day drill-down)",
    practo: "Not included",
    whatsappOnly: "Not included",
  },
  {
    feature: "Policy-Safe Google Reviews & Geo-Grid",
    synthycon: "Included (Zero gating, Pro Growth+)",
    practo: "Not included",
    whatsappOnly: "Not included",
  },
  {
    feature: "Razorpay / Cashfree Deposits & GST Invoices",
    synthycon: "Included",
    practo: "High platform fees",
    whatsappOnly: "Add-on / Manual",
  },
  {
    feature: "Patient Data Ownership",
    synthycon: "100% Yours (Zero marketplace poaching)",
    practo: "Shared marketplace",
    whatsappOnly: "Yours",
  },
];

export const CLINIC_FAQS = [
  {
    question: "How quickly can our clinic go live on Synthycon?",
    answer:
      "Most clinics import their full doctor roster, fees, chambers, and sitting schedules via CSV in under 5 minutes and start taking AI voice and WhatsApp bookings the same day.",
  },
  {
    question: "What happens if a doctor is on leave or a follow-up falls on a Sunday?",
    answer:
      "Synthycon checks each doctor's availability rules, clinic holidays, active leaves (schedule exceptions), and existing appointments to automatically propose the next real open slot.",
  },
  {
    question: "Does Synthycon charge per-doctor fees or booking commissions?",
    answer:
      "No. Every clinic plan supports unlimited doctors and chambers under fixed monthly pricing with zero per-booking commissions.",
  },
  {
    question: "What happens when a caller has a medical emergency or wants a human receptionist?",
    answer:
      "Emergencies bypass the booking agent immediately—Maya tells the caller to dial 108 and transfers to your front desk right away. It does not assess symptoms, advise, or triage.",
  },
];
