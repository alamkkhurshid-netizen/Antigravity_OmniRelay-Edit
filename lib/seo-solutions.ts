import { METRO_LOCAL_GROWTH_SOLUTIONS } from "./seo-metro-local-growth";

export type SolutionPageData = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  eyebrow: string;
  heroHeading: string;
  heroSubheading: string;
  audience?: string[];
  primaryCtaHref?: string;
  primaryCtaLabel?: string;
  highlights: Array<{ title: string; description: string }>;
  faqs: Array<{ question: string; answer: string }>;
};

export const SEO_SOLUTIONS: Record<string, SolutionPageData> = {
  "ai-voice-receptionist": {
    slug: "ai-voice-receptionist",
    title: "AI Voice Receptionist for Clinics in India",
    metaTitle: "AI Voice Receptionist for Clinics & Hospitals in India",
    metaDescription:
      "24/7 multilingual AI phone receptionist for Indian clinics in Hindi, Bengali, and English. Books real doctor slots, checks live fees, and transfers urgent calls to reception.",
    keywords: [
      "AI voice receptionist for clinics in India",
      "clinic AI phone agent",
      "multilingual medical receptionist AI",
      "Synthycon Voice",
    ],
    eyebrow: "SYNTHYCON VOICE AI",
    heroHeading: "24/7 Multilingual AI Voice Receptionist for Indian Clinics",
    heroSubheading:
      "Never miss a patient call again. Maya answers inbound clinic calls in English, Hindi, and Bengali, checks real doctor availability and consultation fees, books appointments directly into your calendar, and warms-transfers complex queries to your front desk.",
    highlights: [
      {
        title: "Real-Time Doctor Roster & Fee Accuracy",
        description:
          "Syncs live with your clinic's doctor profiles, chamber hours, leaves/holidays, and per-doctor consultation fees.",
      },
      {
        title: "Instant WhatsApp Confirmation & Express Booking",
        description:
          "Every booked call triggers an instant WhatsApp appointment confirmation with clinic details, fee, and booking reference.",
      },
      {
        title: "Instant Dial-108 & Desk Warm Transfer",
        description:
          "Urgent clinical emergencies bypass booking immediately, instruct callers to dial 108, and warm-transfer directly to your clinic desk with zero post-transfer AI billing.",
      },
    ],
    faqs: [
      {
        question: "Which languages does Synthycon's AI Voice Receptionist speak?",
        answer:
          "Synthycon Voice speaks natural Indian English, Hindi/Hinglish, Bengali/Banglish, and regional Indian languages, automatically matching the caller's language.",
      },
      {
        question: "Does the AI receptionist check real doctor availability and leave?",
        answer:
          "Yes. Before offering any slot, it checks each doctor's sitting weekdays, chamber hours, active holidays/leaves, and existing appointments.",
      },
      {
        question: "Can it transfer urgent calls to our clinic reception?",
        answer:
          "Yes. Calls can be bridged directly to your configured reception number at any time, and AI metering stops immediately upon transfer.",
      },
    ],
  },
  "whatsapp-clinic-booking": {
    slug: "whatsapp-clinic-booking",
    title: "WhatsApp Appointment Booking for Clinics India",
    metaTitle: "WhatsApp Appointment Booking & Express OPD Flow for Clinics",
    metaDescription:
      "Turn WhatsApp into an instant clinic booking desk. Automated confirmations, 1-tap Express Booking links, queue updates, and Google review growth for Indian doctors.",
    keywords: [
      "WhatsApp appointment booking software for doctors India",
      "clinic WhatsApp booking automation",
      "OPD queue WhatsApp alerts",
      "Synthycon Flow",
    ],
    eyebrow: "SYNTHYCON FLOW & WHATSAPP",
    heroHeading: "WhatsApp Appointment Booking & Express OPD Flow for Clinics",
    heroSubheading:
      "Let patients book doctor consultations in seconds via WhatsApp and pre-filled Express Booking links—with automated reminders, fee transparency, and post-visit Google review routing.",
    highlights: [
      {
        title: "1-Tap Express Booking Links",
        description:
          "Pre-filled booking pages let returning patients confirm follow-up or vaccination slots in under 10 seconds without re-typing details.",
      },
      {
        title: "Automated Confirmation & Fee Clarity",
        description:
          "Approved Meta WhatsApp templates deliver doctor name, chamber, date/time, consultation fee, and booking reference automatically.",
      },
      {
        title: "Consent-Safe Patient Broadcasts",
        description:
          "Launch health camps, preventive screening packages, and doctor availability updates to opted-in CRM patients or uploaded CSV lists.",
      },
    ],
    faqs: [
      {
        question: "Do clinics need a separate WhatsApp API setup?",
        answer:
          "Synthycon connects directly with official Meta WhatsApp Cloud API templates for confirmations, reminders, and post-visit review requests.",
      },
      {
        question: "Can patients reschedule or book from a WhatsApp reminder?",
        answer:
          "Yes. Patients can tap Book Express Slot to open a pre-filled slot picker or complete booking directly in WhatsApp.",
      },
    ],
  },
  "vaccination-followup-automation": {
    slug: "vaccination-followup-automation",
    title: "Vaccination Tracking Software & Follow-Up Automation",
    metaTitle: "Vaccination Tracking Software & Patient Follow-Ups",
    metaDescription:
      "Real time vaccination tracking software & patient follow-up automation. Track vaccine doses, calendar-aware AI calls & 1-month revisits for clinics.",
    keywords: [
      "vaccination tracking software",
      "clinic follow-up and vaccination reminder software",
      "pediatric vaccination reminder India",
      "patient revisit tracking dashboard",
      "hospital follow-up automation",
    ],
    eyebrow: "FOLLOW-UP & REVENUE FORECAST",
    heroHeading: "Vaccination Tracking Software & Automated Patient Follow-Ups",
    heroSubheading:
      "Doctors schedule a 1-week, 2-week, 1-month, or vaccination revisit right inside the patient profile. Synthycon checks the doctor's real future availability, calls or messages the patient when due, and projects expected clinic visits and revenue by date.",
    highlights: [
      {
        title: "Calendar-Aware Future Slot Resolution",
        description:
          "If a 1-month revisit lands on a Sunday, clinic holiday, or doctor leave day, Synthycon automatically picks the doctor's next real open slot.",
      },
      {
        title: "6 Built-In Clinical Follow-Up Case Types",
        description:
          "Supports Routine Follow-Ups, Critical Follow-Ups, Pediatric/Adult Vaccinations (with dose tracking), Lab Report Reviews, Chronic Care, and Post-Procedure Checks.",
      },
      {
        title: "Tangible 30/60/90-Day Revenue Forecast",
        description:
          "Clinic owners and doctors see expected upcoming visits and projected consultation revenue with date-by-date patient drill-downs.",
      },
    ],
    faqs: [
      {
        question: "What happens if a follow-up due date falls on a doctor's leave day?",
        answer:
          "Synthycon checks availability rules, active schedule exceptions (leaves/holidays), and booked slots to automatically propose the doctor's next available date and time.",
      },
      {
        question: "Can pediatric clinics track specific vaccine names and dose numbers?",
        answer:
          "Yes. Staff can record the exact vaccine name (e.g., DTP Booster) and dose number, which Maya references on outbound reminder calls.",
      },
    ],
  },
  "ai-voice-agent": {
    slug: "ai-voice-agent",
    title: "AI Voice Agent for Inbound & Outbound Business Automation",
    metaTitle: "AI Voice Agent — 24/7 Multilingual Phone Automation",
    metaDescription:
      "Deploy a 24/7 multilingual AI voice agent that answers calls in under 1 second, books calendar slots, qualifies ad leads, and triggers 0% markup WhatsApp follow-ups.",
    keywords: [
      "AI voice agent",
      "AI voice agent India",
      "multilingual AI calling agent",
      "missed call recovery AI voice",
      "Synthycon Voice",
    ],
    eyebrow: "HORIZONTAL AI VOICE AGENT",
    heroHeading: "24/7 Multilingual AI Voice Agent for Every Inbound & Outbound Call",
    heroSubheading:
      "Stop losing high-intent callers to busy lines or voicemail. Synthycon's AI Voice Agent answers promptly across English, Hindi/Hinglish, and Bengali/Banglish live (+ regional packs on request), books real-time appointments, and automates WhatsApp follow-ups.",
    audience: [
      "Healthcare Clinics & Hospitals",
      "Real Estate & Hospitality Teams",
      "Financial & Service Businesses",
      "D2C & E-Commerce Brands",
    ],
    primaryCtaHref: "/book-a-demo",
    primaryCtaLabel: "Book Live Voice Demo",
    highlights: [
      {
        title: "Sub-Second Pickup & Multilingual Switching",
        description:
          "Handles Hinglish, Banglish, Indian English, and regional languages mid-call with natural low-latency speech synthesis.",
      },
      {
        title: "Live Calendar & Webhook Execution",
        description:
          "Checks real team/doctor schedules, books slots cleanly, logs CRM leads, and bridges complex queries to humans immediately.",
      },
      {
        title: "Unified Voice + 0% Markup WhatsApp",
        description:
          "Every call automatically hands off to official Meta WhatsApp messages—confirmations, brochures, prep guides, or payment links—with zero markup.",
      },
    ],
    faqs: [
      {
        question: "What makes Synthycon different from standalone AI voice APIs like Bolna or Vapi?",
        answer:
          "Unlike raw developer APIs that only place a phone call, Synthycon connects the AI voice agent directly to live slot calendars, 0% markup WhatsApp Business journeys, CRM lead attribution, and Google review automation out of the box.",
      },
      {
        question: "Can businesses outside healthcare use Synthycon's AI Voice Agent?",
        answer:
          "Yes. While Synthycon powers multi-specialty clinics, IVF centres, dental chains, and diagnostic labs, the exact same engine serves hospitality, real estate, service businesses, and D2C brands.",
      },
    ],
  },
  "whatsapp-business-automation": {
    slug: "whatsapp-business-automation",
    title: "0% Markup WhatsApp AI & Workflow Automation",
    metaTitle: "0% Markup WhatsApp Automation & Voice Handoff Platform",
    metaDescription:
      "Automate bookings, broadcasts, lead follow-ups, and AI voice recovery on your official Meta WhatsApp Business API with 0% message markup.",
    keywords: [
      "WhatsApp automation platform",
      "0% markup WhatsApp Business API",
      "AI WhatsApp booking automation",
      "WhatsApp voice workflow automation",
      "Synthycon Flow",
    ],
    eyebrow: "0% MARKUP WHATSAPP AUTOMATION",
    heroHeading: "Unified AI Voice & 0% Markup WhatsApp Automation",
    heroSubheading:
      "Stop paying 15%–25% markup per WhatsApp message on legacy BSPs. Connect your official Meta WhatsApp Cloud API once and automate confirmations, missed-call callbacks, broadcasts, and post-visit feedback.",
    audience: [
      "Service & Consulting Businesses",
      "Healthcare Clinics & Diagnostic Chains",
      "Hospitality & Travel Teams",
      "D2C & Retail Brands",
    ],
    primaryCtaHref: "/pricing",
    primaryCtaLabel: "Calculate 0% Markup Savings",
    highlights: [
      {
        title: "Zero Platform Markup on Meta Rates",
        description:
          "Pay Meta's direct conversation fee with 0% Synthycon surcharge—saving thousands per month as outreach scales.",
      },
      {
        title: "Closed-Loop Voice + WhatsApp Triggers",
        description:
          "Trigger an AI voice follow-up call automatically when an unconfirmed lead ignores a WhatsApp reminder or abandons booking.",
      },
      {
        title: "Consent-Safe Campaigns & Attribution",
        description:
          "Track every WhatsApp click, Meta CAPI conversion, booked slot, and walk-in revenue from one dashboard.",
      },
    ],
    faqs: [
      {
        question: "Does Synthycon add any fee per WhatsApp conversation?",
        answer:
          "No. You pay 0% platform markup on top of official Meta WhatsApp Cloud API conversation charges.",
      },
      {
        question: "Can WhatsApp flows combine with automated outbound calls?",
        answer:
          "Yes. Synthycon pairs WhatsApp reminders with AI voice confirmation calls for critical high-ticket bookings and follow-ups.",
      },
    ],
  },
  "healthcare-automation": {
    slug: "healthcare-automation",
    title: "AI Healthcare Automation for Clinics & Hospitals",
    metaTitle: "Healthcare Automation — AI Voice, WhatsApp & Patient Care OS",
    metaDescription:
      "Complete healthcare automation for Indian clinics, polyclinics, and hospitals. Automate OPD phone reception, WhatsApp scheduling, Care Pass, Digital Rx, and Google reviews.",
    keywords: [
      "healthcare automation",
      "AI automation in healthcare",
      "clinic automation software India",
      "hospital patient communication automation",
    ],
    eyebrow: "HEALTHCARE AUTOMATION OS",
    heroHeading: "End-to-End Healthcare Automation from First Call to Repeat Visit",
    heroSubheading:
      "Connect your clinic phone lines, official WhatsApp number, doctor calendars, Digital Rx, vaccination reminders, and Google Business Profile into one DPDP-ready healthcare automation stack.",
    audience: ["Multi-Specialty Clinics", "30–500 Bed Hospitals", "Diagnostic Chains", "Polyclinics"],
    highlights: [
      {
        title: "Zero-Wait Patient Front Desk",
        description:
          "Answers simultaneous patient enquiries in regional languages and books doctor slots without adding receptionist headcount.",
      },
      {
        title: "Zero-Login Synthycon Care Pass",
        description:
          "Patients access QR arrival tokens, 2-page Digital Rx PDFs, pill alarms, and clinic maps right on mobile.",
      },
      {
        title: "Built for DPDP Act 2023 & Clinical Guardrails",
        description:
          "Enforces tenant isolation, zero-PHI public review responses, and instant emergency escalation to your reception desk.",
      },
    ],
    faqs: [
      {
        question: "Do we need to replace our existing Hospital Management System (HMS)?",
        answer:
          "No. Synthycon works alongside your current phone lines, WhatsApp number, and clinic calendars to automate patient capture and retention cleanly.",
      },
      {
        question: "Does it support multi-doctor and multi-branch rosters?",
        answer:
          "Yes. Visiting doctors and multi-branch chambers map cleanly to real sitting hours, leave overrides, and consultation fees.",
      },
    ],
  },
  "ivf-fertility-automation": {
    slug: "ivf-fertility-automation",
    title: "IVF & Fertility Clinic AI Voice & WhatsApp Automation",
    metaTitle: "IVF Clinic Automation — Discreet AI Voice & Patient Follow-Up",
    metaDescription:
      "Capture every high-ticket IVF & fertility enquiry 24/7 with discreet multilingual AI voice agents, Dhaka & outstation WhatsApp checklists, and zero-PHI Google review growth.",
    keywords: [
      "IVF clinic automation",
      "fertility clinic CRM and WhatsApp automation",
      "AI voice agent for IVF centres",
      "cross-border IVF patient coordinator",
    ],
    eyebrow: "IVF & FERTILITY CENTRES",
    heroHeading: "Discreet 24/7 Lead Capture & Cycle Continuity for IVF & Fertility Clinics",
    heroSubheading:
      "Every missed call or slow WhatsApp reply costs an IVF centre high-value consultations. Synthycon responds in seconds in Bengali, Hindi, or English, coordinates outstation/international check-ins, and keeps follow-up cycles on track.",
    audience: ["IVF & Fertility Centres", "Reproductive Medicine Hospitals", "Obstetrics Clinics"],
    highlights: [
      {
        title: "Instant High-Intent Enquiry Qualification",
        description:
          "Never lose evening or weekend fertility enquiries from Meta/Google ads—book specialist consultations directly into doctor slots.",
      },
      {
        title: "Cross-Border & Outstation Care Guides",
        description:
          "Deliver clean first-visit preparation checklists, document lists, and chamber maps automatically on WhatsApp.",
      },
      {
        title: "Zero-PHI Public Review Guardrails",
        description:
          "Protect patient privacy completely: automated review replies never repeat diagnoses, fertility treatments, or sensitive medical terms.",
      },
    ],
    faqs: [
      {
        question: "Can Maya speak Bengali and Hindi fluently for Eastern India and Bangladesh fertility patients?",
        answer:
          "Yes. Natural Bengali/Banglish, Hindi/Hinglish, and English voice + WhatsApp templates are supported natively for multi-city and cross-border clinics.",
      },
      {
        question: "How does Synthycon protect IVF patient privacy on Google reviews?",
        answer:
          "Our Zero-PHI reply engine enforces strict deterministic and LLM guardrails so public responses remain appreciative without ever mentioning procedures or conditions.",
      },
    ],
  },
  "dental-clinic-automation": {
    slug: "dental-clinic-automation",
    title: "Dental Office Automation & Implant Recall AI",
    metaTitle: "Dental Office Automation — AI Booking & Chair Recalls",
    metaDescription:
      "Complete dental office automation & practice management: 24/7 AI call pickup, WhatsApp appointment scheduling, 6-month hygiene recalls & 5★ reviews.",
    keywords: [
      "dental office automation",
      "dental clinic automation software",
      "dental WhatsApp appointment booking",
      "dental clinic AI receptionist",
      "dental patient recall automation",
    ],
    eyebrow: "DENTAL & IMPLANT CLINICS",
    heroHeading: "Dental Office Automation: 24/7 AI Call Pickup & 6-Month Recalls",
    heroSubheading:
      "Dentists and front-desk staff stay chairside while Synthycon answers implant, ortho, and emergency toothache calls, books multi-chair slots, automates 6-month checkup recalls, and drives verified Google reviews.",
    audience: ["Dental Implant Centres", "Orthodontic Chains", "Multi-Chair Dental Clinics"],
    highlights: [
      {
        title: "Chairside Call Overflow Protection",
        description:
          "Answers calls while your front desk handles walk-in billing or patients—booking implant and root-canal consults automatically.",
      },
      {
        title: "Automated 6-Month Hygiene & Aligner Recalls",
        description:
          "Schedule periodic checkups and scaling reminders once; Synthycon verifies open chair hours and follows up by WhatsApp and voice.",
      },
      {
        title: "Local Maps & Review Velocity",
        description:
          "Post-visit Care Pass nudges encourage genuine patients to share visit feedback, boosting Google Maps discovery for 'dentist near me' searches.",
      },
    ],
    faqs: [
      {
        question: "Can Synthycon manage schedules across multiple dentists and branches?",
        answer:
          "Yes. Visiting specialists (endodontists, implantologists, orthodontists) get their own branch-wise schedules and fee rules.",
      },
      {
        question: "Does it help dental practices rank higher on Google Maps?",
        answer:
          "Yes. Consistent post-visit Google review nudges, accurate opening-hour Schema markup, and local review response tracking strengthen Google Maps signals.",
      },
    ],
  },
  "diagnostic-lab-automation": {
    slug: "diagnostic-lab-automation",
    title: "Diagnostic Lab, MRI & CT Scan Automation Software",
    metaTitle: "Diagnostic Centre Automation — MRI Slot Booking & Fasting Prep",
    metaDescription:
      "Eliminate morning phone queues at diagnostic & imaging centres. Automate MRI/CT slot booking, WhatsApp fasting checklists, home sample pickups, and report alerts.",
    keywords: [
      "diagnostic centre automation",
      "MRI CT booking software WhatsApp",
      "pathology lab patient communication AI",
      "home collection booking automation",
    ],
    eyebrow: "DIAGNOSTIC & IMAGING CHAINS",
    heroHeading: "Automate Scan Slots, Fasting Prep Guides & Report Delivery",
    heroSubheading:
      "Morning call spikes flood diagnostic reception desks with repeat pricing, fasting, and report status calls. Synthycon answers unlimited parallel callers, shares exact prep rules on WhatsApp, and fills MRI/CT slots cleanly.",
    audience: ["MRI & CT Imaging Centres", "Pathology Lab Chains", "Radiology & Wellness Centres"],
    highlights: [
      {
        title: "Zero Morning Peak Hold Queues",
        description:
          "Handle dozens of simultaneous 7 AM–11 AM fasting, price, and home-collection calls without dropping enquiries.",
      },
      {
        title: "Machine-Readable Scan & Prep Guides",
        description:
          "Auto-publish accurate scan timings and fasting protocols for Google and AI search engines while sending evening reminders to patients.",
      },
      {
        title: "Branch-Wise Package Routing",
        description:
          "Route callers to the nearest lab branch with live slot availability, home sample pickup windows, and WhatsApp directions.",
      },
    ],
    faqs: [
      {
        question: "Can patients receive fasting or contrast MRI instructions before their scan?",
        answer:
          "Yes. Immediately after booking, WhatsApp delivers branch-specific preparation checklists and timed evening reminders.",
      },
      {
        question: "Does this support multi-branch diagnostic chains?",
        answer:
          "Yes. Each branch maintains separate machines/doctors, hours, prep protocols, and SSR local landing pages.",
      },
    ],
  },
  "geo-ai-visibility": {
    slug: "geo-ai-visibility",
    title: "Healthcare GEO & AI Search Visibility Radar",
    metaTitle: "Healthcare GEO & AI Visibility Radar (ChatGPT, Gemini, Maps)",
    metaDescription:
      "Track and grow how ChatGPT, Google Gemini, AI Overviews, and Google Maps recommend your clinic vs local competitors—with Schema.org entity pages and zero-PHI GBP automation.",
    keywords: [
      "healthcare GEO optimization",
      "AI visibility radar clinics",
      "clinic Google Business Profile automation",
      "ChatGPT Google Gemini ranking for hospitals",
    ],
    eyebrow: "SYNTHYCON GEO & AI RADAR",
    heroHeading: "Win Google Maps & AI Answer Engines (ChatGPT, Gemini & Perplexity)",
    heroSubheading:
      "Stop paying SEO agencies for vanity impressions. Synthycon turns your live doctor rosters, prep guides, and verified Google reviews into structured Schema.org entity pages and weekly AI visibility benchmarks against top local competitors.",
    audience: ["Specialty Hospitals", "IVF & Fertility Chains", "Dental & Diagnostic Networks"],
    highlights: [
      {
        title: "Auto-Generated AI-Readable Entity Pages",
        description:
          "Publishes SSR Schema.org JSON-LD, doctor rosters, and /llms.txt endpoints synced directly from your live clinic calendar.",
      },
      {
        title: "Weekly Multi-Engine Visibility Radar",
        description:
          "Monitors share of AI answers, competitor citations, and clinical fact drift across Google Search/Maps grounding, OpenAI Web Search, and Perplexity.",
      },
      {
        title: "Policy-Safe GBP Review & Zero-PHI Replies",
        description:
          "Boosts genuine post-visit Google review velocity via WhatsApp Care Pass and drafts multilingual replies with strict medical-privacy guardrails.",
      },
    ],
    faqs: [
      {
        question: "What is GEO for healthcare clinics and hospitals?",
        answer:
          "Generative Engine Optimization (GEO) ensures AI answer engines like ChatGPT, Google Gemini, and Perplexity cite accurate doctor rosters, timings, and verified patient sentiment when locals search for care nearby.",
      },
      {
        question: "Do you gate unhappy reviews or post fake AI reviews?",
        answer:
          "Never. Synthycon strictly follows Google Business Profile policies—inviting genuine reviews from verified visits with topic prompts and zero review gating.",
      },
    ],
  },
  "ai-receptionist-bengali": {
    slug: "ai-receptionist-bengali",
    title: "Bengali & Banglish AI Voice Receptionist for Clinics",
    metaTitle: "Bengali & Banglish AI Clinic Receptionist (নমস্কার · EN/HI/BN) | Synthycon",
    metaDescription:
      "Native Bengali and Banglish AI voice receptionist for West Bengal & East India clinics. Understands mixed Bangla-English time words, checks real doctor schedules, and confirms slots on WhatsApp.",
    keywords: [
      "AI receptionist Bengali",
      "Banglish clinic voice AI",
      "Bengali medical receptionist software",
      "West Bengal clinic appointment voice bot",
    ],
    eyebrow: "BENGALI & BANGLISH VOICE AI",
    heroHeading: "Natural Bengali & Banglish AI Receptionist That Books Real OPD Slots",
    heroSubheading:
      "Patients across Kolkata, Siliguri, Durgapur, and Dhaka rarely speak textbook pure Bengali or English on the phone—they switch naturally in one sentence. Maya on the Myna Voice Engine answers in natural Bengali, Banglish, Hindi, and English with zero IVR phone menus.",
    audience: ["West Bengal Clinics", "Kolkata Polyclinics", "Diagnostic & Maternity Centres"],
    highlights: [
      {
        title: "Banglish Code-Switching & Bengali Time Words",
        description:
          "Accurately resolves real patient speech such as 'kal shokal-e', 'porshu bikel-e', or 'shondhe 6-tar pore' against live doctor chamber schedules.",
      },
      {
        title: "Zero 'Press 1' Drop-Offs for Elderly Callers",
        description:
          "Elderly callers simply speak naturally in Bengali or Hindi; Maya checks live leave blocks, doctor fees, and books verified slots directly.",
      },
      {
        title: "0% Markup WhatsApp Confirmations & Missed Call Callback",
        description:
          "Unanswered rings trigger automated callback queues and bilingual WhatsApp self-booking links paying Meta's direct rate with zero surcharge.",
      },
    ],
    faqs: [
      {
        question: "Can Maya handle mixed Bengali and English in the same sentence?",
        answer:
          "Yes. Banglish callers frequently mix medical terms and dates in English with conversational Bengali. Our pipeline handles mixed utterances out of the box alongside Hindi/Hinglish and Indian English.",
      },
      {
        question: "What happens if a Bengali caller asks an urgent medical or diagnostic question?",
        answer:
          "Synthycon is strictly non-diagnostic. Urgent symptoms trigger an immediate dial-108 instruction and warm-transfer to your reception desk; general questions route from clinic-approved FAQ knowledge only.",
      },
    ],
  },
  "clinic-voice-agent-kolkata": {
    slug: "clinic-voice-agent-kolkata",
    title: "Clinic Voice Agent & OPD Automation in Kolkata",
    metaTitle: "AI Clinic Voice Agent for Kolkata Hospitals & Polyclinics | Synthycon",
    metaDescription:
      "Engineered in Kolkata by THERASYNERGY BIOMEDEX LLP: 033 landline & mobile AI call pickup, Salt Lake to Behala multi-chamber visiting doctor locking, and 0% markup WhatsApp.",
    keywords: [
      "clinic voice agent Kolkata",
      "Kolkata hospital AI receptionist",
      "AI appointment booking Kolkata polyclinic",
      "visiting doctor scheduling Salt Lake Park Street",
    ],
    eyebrow: "BUILT IN KOLKATA · MULTILINGUAL OPD OS",
    heroHeading: "24/7 Clinic Voice Agent & Multi-Chamber OPD Sync Built for Kolkata",
    heroSubheading:
      "Whether your specialists practice across Salt Lake, New Town, Park Street, Ballygunge, Behala, Gariahat, or Howrah, Synthycon keeps 033 clinic lines answered in Bengali, Hindi, and English while locking visiting-doctor chambers so no specialist gets double-booked.",
    audience: ["Kolkata Polyclinics", "Salt Lake & New Town Clinics", "South & North Kolkata Hospitals"],
    highlights: [
      {
        title: "033 Landline Forwarding & After-Hours Capture",
        description:
          "Keep your existing clinic phone number across Salt Lake, Ballygunge, or Behala—unanswered rings forward to Maya and log every missed caller for instant recovery.",
      },
      {
        title: "Multi-Chamber Visiting Doctor Conflict Lock",
        description:
          "Built for Kolkata specialists who split morning, evening, and alternate-day sittings across multiple clinics—blocking overlapping slots automatically.",
      },
      {
        title: "Puja, Strike & Doctor-Leave One-Tap Cascades",
        description:
          "When a specialist cancels an evening chamber due to traffic or hospital surgery, Admin Agent identifies every impacted slot and queues approved WhatsApp reschedule notices in seconds.",
      },
    ],
    faqs: [
      {
        question: "Do clinics in Kolkata need a new phone number or SIM?",
        answer:
          "No. Keep your published Google Maps landline or mobile number. Unanswered or busy calls forward via SIP/carrier routing straight to Synthycon.",
      },
      {
        question: "Where is Synthycon based and supported from?",
        answer:
          "Synthycon is built and operated from Kolkata, West Bengal by THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420) with India-residency data hosting in Mumbai.",
      },
    ],
  },
  "clinic-voice-agent-mumbai": {
    slug: "clinic-voice-agent-mumbai",
    title: "Synthycon Clinic Voice Agent for Mumbai, Thane & Navi Mumbai (022)",
    metaTitle: "Mumbai Clinic AI Voice Agent | 022 Calls | Synthycon",
    metaDescription:
      "Missed 022 calls in Andheri, Bandra, Thane or Navi Mumbai? Maya returns calls in <35s in EN, Hindi & Hinglish with 0% Meta markup. Start ₹1 trial.",
    keywords: [
      "clinic voice agent Mumbai",
      "022 missed call recovery clinic",
      "Hinglish AI receptionist Andheri Bandra",
      "WhatsApp coexistence clinic Thane Navi Mumbai",
      "doctor appointment AI Mumbai",
    ],
    eyebrow: "022 · MUMBAI, THANE & NAVI MUMBAI CLINICS",
    heroHeading:
      "Evening rush at the desk shouldn't cost you tomorrow's patient queue.",
    heroSubheading:
      "From Andheri and Bandra practices to Lower Parel specialists, Thane family clinics, and Navi Mumbai polyclinics, Synthycon closes the full patient loop—returning missed 022 calls in English, Hindi, or Hinglish, confirming the slot, sharing a Patient Care Pass (with an optional Marathi 'नमस्कार' welcome badge in the UI), issuing a Doctor Smart Report after the visit, and sending follow-ups or backfilling late-train cancellations.",
    audience: [
      "Visiting specialists splitting weekly sessions across Lower Parel, Bandra, and Thane chambers",
      "High-footfall diagnostic-linked polyclinics in Andheri West and Navi Mumbai nodes",
      "Boutique dental, dermatology, and fertility practices handling monsoon and commute-driven reschedules",
    ],
    highlights: [
      {
        title: "Beat the 7 PM Andheri–Lower Parel Pileup",
        description:
          "Four-pillar recovery turns unanswered 022 rings into Maya callbacks in under 35 seconds, sends Hinglish WhatsApp confirmations, nudges delayed local-train patients to shift cleanly, and backfills cancelled evening slots before your doctor loses chair time.",
      },
      {
        title: "Keep Your Established Bandra or Thane WhatsApp Number",
        description:
          "Meta Cloud API Coexistence leaves your existing WhatsApp Business app and years of patient chat history untouched. Automated utility reminders and confirmations run at Meta's direct ₹0.1150 utility rate (+GST) with 0% Synthycon markup.",
      },
      {
        title: "Isolated Visiting Chambers, Care Pass & 4-Hour Auto-Refund",
        description:
          "Doctors practicing at multiple Mumbai hospitals keep patient records separated inside Visiting Doctor Chambers. Patients receive a clean Care Pass before arrival and a Doctor Smart Report after consults, with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Patient–Clinic–Doctor Ecosystem & End-to-End Workflow Automation",
        description:
          "Connects Patient Care Pass, Visiting Doctor Chambers, and Clinic CRM in one automated loop: 24h/2h WhatsApp reminder flows, 1-tap OPD Delay & Leave cascades, 5D–180D clinical recalls, and an 08:00 AM Admin Agent daily digest.",
      },
    ],
    faqs: [
      {
        question:
          "Our Bandra patients have saved our clinic WhatsApp number for years—do we have to switch it?",
        answer:
          "No. Meta Coexistence connects your existing WhatsApp Business number directly so your reception staff keeps using the same app and chat history. Automated clinic utility messages are billed at Meta's direct ₹0.1150 utility rate (+GST) with 0% markup from Synthycon.",
      },
      {
        question:
          "Does Maya speak Marathi on phone calls for Thane and Mumbai patients?",
        answer:
          "To stay honest about current voice coverage: Maya Voice AI speaks English, Hindi, Hinglish, and Bengali/Banglish—not Marathi voice yet. Your Patient Care Pass and written WhatsApp screens can still greet patients with a Marathi 'नमस्कार' badge, and Aarav runs clinic onboarding in English or Hindi.",
      },
      {
        question:
          "How do TRAI DND, DPDP Act 2023, and the ₹1 7-day trial work for multi-branch clinics?",
        answer:
          "Outreach stays tied to patient-initiated inquiries and consent-based clinic communication aligned with TRAI DND norms and DPDP Act 2023 safeguards, with doctor-level separation inside Visiting Doctor Chambers. Test the setup on one 022 line via the ₹1 7-day trial before rolling out across branches.",
      },
    ],
  },
  "clinic-voice-agent-delhi": {
    slug: "clinic-voice-agent-delhi",
    title: "Synthycon Clinic Voice Agent for Delhi, Gurugram & Noida (011)",
    metaTitle: "Delhi NCR Clinic AI Voice Agent | 011 | Synthycon",
    metaDescription:
      "Handle 011 & NCR calls across South Delhi, Saket, Dwarka, Rohini, Gurugram & Noida. <35s Maya callbacks, 0% Meta markup, DPDP-ready. ₹1 7-day trial.",
    keywords: [
      "clinic voice agent Delhi NCR",
      "AI receptionist South Delhi Saket clinic",
      "clinic missed call software Dwarka Rohini",
      "Hindi Hinglish clinic AI Gurugram Noida",
      "011 WhatsApp appointment automation",
    ],
    eyebrow: "011 · DELHI, GURUGRAM & NOIDA",
    heroHeading:
      "When NCR traffic shifts your OPD, Maya keeps every slot moving.",
    heroSubheading:
      "Clinics serving South Delhi, Saket, Dwarka, Rohini, Gurugram, and Noida juggle cross-border callers who expect a warm 'Namaste, appointment confirm karein?' instead of voicemail. Synthycon runs the entire journey—catching missed 011 inquiries, booking the slot, delivering a Patient Care Pass with prep instructions, compiling a Doctor Smart Report post-visit, and triggering follow-ups or opening cancelled times automatically.",
    audience: [
      "Senior consultants holding morning rounds in Saket or South Delhi and evening OPDs in Gurugram or Noida",
      "Multi-specialty neighborhood clinics across Dwarka sectors and Rohini handling heavy family call volume",
      "Corporate-facing orthopedic, ENT, and endocrine practices managing frequent DND and NH-48 reschedules",
    ],
    highlights: [
      {
        title: "One Private Workspace Across Delhi, Gurugram & Noida Chambers",
        description:
          "Each visiting consultant owns a ring-fenced patient workspace inside Visiting Doctor Chambers—no cross-clinic leakage. Every completed consult flows into a crisp Doctor Smart Report paired with a Patient Care Pass patients can reopen on WhatsApp without hunting through old PDFs.",
      },
      {
        title: "Under-35-Second Callbacks & 4-Hour Prepaid Auto-Refund",
        description:
          "Our four-pillar recovery loop catches dropped calls with a <35s Maya callback in Hindi, Hinglish, or English, confirms arrivals on WhatsApp, smoothly reschedules stuck commuters, and backfills freed slots—with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Coexistence Billing Without Hidden BSP Margins",
        description:
          "Keep the 011 desk WhatsApp Business app your patients already trust under Meta Coexistence. Synthycon adds 0% markup over Meta's direct ₹0.1150 utility rate (+GST), keeping high-volume reminder bills predictable across NCR.",
      },
      {
        title: "Unified Patient–Clinic–Doctor Workflow Automation",
        description:
          "Automates the full NCR OPD day without extra staff: 24h/2h reminder retries, 1-tap OPD Delay/Substitute Doctor cascades, Smart Lab Auto-OCR routing, 5D–180D follow-up recalls, and an 08:00 AM Admin Agent digest.",
      },
    ],
    faqs: [
      {
        question:
          "How does Synthycon respect TRAI DND rules and DPDP Act 2023 when following up across Delhi, Haryana, and UP?",
        answer:
          "Callbacks and WhatsApp flows respond to active patient inquiries, bookings, and explicit consent rather than cold promotional blasts—aligned with TRAI DND discipline and DPDP Act 2023 data-minimization expectations. Individual doctor data stays isolated inside Visiting Doctor Chambers.",
      },
      {
        question:
          "Can we keep our existing Saket or Rohini clinic WhatsApp Business phone number and control costs?",
        answer:
          "Yes. Coexistence links your live WhatsApp Business app without wiping prior patient threads, and utility reminders run at Meta's direct ₹0.1150 utility rate (+GST) with 0% Synthycon markup.",
      },
      {
        question:
          "What does the ₹1 7-day trial include, and which languages are live today?",
        answer:
          "For ₹1 you get 7 days to test call recovery, slot booking, Care Pass, and Smart Report workflows on your own line. Maya speaks English, Hindi, Hinglish, and Bengali/Banglish, and Aarav guides your clinic onboarding step by step in English or Hindi.",
      },
    ],
  },
  "clinic-voice-agent-bengaluru": {
    slug: "clinic-voice-agent-bengaluru",
    title: "Synthycon Clinic Voice Agent for Bengaluru Clinics (080)",
    metaTitle: "Bengaluru Clinic Voice Agent | 080 Calls | Synthycon",
    metaDescription:
      "Built for 080 clinics in Indiranagar, Koramangala, Whitefield, HSR & Jayanagar. <35s EN/HI callbacks, Care Pass, 0% Meta markup. Try ₹1 for 7 days.",
    keywords: [
      "clinic voice agent Bengaluru",
      "080 AI receptionist Indiranagar Koramangala",
      "clinic appointment automation Whitefield HSR",
      "Jayanagar clinic missed call recovery",
      "WhatsApp coexistence clinics Bangalore",
    ],
    eyebrow: "080 · BENGALURU SPECIALIST & TECH-CORRIDOR OPDS",
    heroHeading:
      "Zero phone tag for patients who book between stand-ups and traffic.",
    heroSubheading:
      "Whether a Whitefield product manager is rescheduling during an ORR jam or a Jayanagar family calls for a follow-up, unanswered 080 lines lose trust fast. Synthycon completes the whole care cycle—returning missed calls in English, Hindi, or Hinglish, locking the slot, sending a Patient Care Pass (supporting a Kannada 'ನಮಸ್ಕಾರ' UI welcome badge), surfacing a Doctor Smart Report post-visit, and automating recalls or slot backfill.",
    audience: [
      "Modern dental, dermatology, and mental-wellness studios across Indiranagar, Koramangala, and HSR Layout",
      "Whitefield outpatient clinics serving weekday lunch-hour and late-evening tech-corridor patients",
      "Established multi-generational specialist practices in Jayanagar replacing busy landline bottlenecks",
    ],
    highlights: [
      {
        title: "Coexistence on Your Current Clinic WhatsApp at ₹0.1150",
        description:
          "Plug Synthycon into your active WhatsApp Business app through Meta Coexistence—front-desk coordinators keep live chats right where they are while automated confirmations and reminders bill at Meta's direct ₹0.1150 utility rate (+GST) with 0% markup.",
      },
      {
        title: "Care Pass Clarity, Smart Reports & Chamber-Level Privacy",
        description:
          "Time-pressed Bengaluru patients get a crisp digital Care Pass with directions and prep notes instead of buried texts; doctors review structured Smart Reports after visits and protect separate visiting-clinic rosters inside Visiting Doctor Chambers.",
      },
      {
        title: "Four-Pillar Recovery Built Around ORR & Rain Delays",
        description:
          "When rain or Silk Board traffic forces sudden drops, Maya triggers a <35-second callback, follows up on WhatsApp, collects reschedule intent early, and backfills freed evening chairs—with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "End-to-End Clinic Workflow Automation & 3-Way Ecosystem",
        description:
          "Syncs Patient Care Pass, Visiting Doctor CRM, and Clinic Desk automatically: 24h/2h reminders, 1-tap OPD Delay cascades, Smart Blood Report Auto-OCR, 5D–180D recall workflows, and the 08:00 AM Admin Agent summary.",
      },
    ],
    faqs: [
      {
        question:
          "Can Maya handle voice calls in Kannada for our Jayanagar and HSR patients?",
        answer:
          "Not yet—we are direct about voice readiness. Maya currently speaks English, Hindi, Hinglish, and Bengali/Banglish on calls, while written Patient Care Pass screens can show a Kannada 'ನಮಸ್ಕಾರ' welcome badge. Aarav handles clinic onboarding in English and Hindi.",
      },
      {
        question:
          "Why does Synthycon charge 0% markup on Meta WhatsApp messages, and how does Coexistence work?",
        answer:
          "We do not resell WhatsApp messages at inflated BSP slabs—you pay Meta's direct ₹0.1150 utility rate (+GST). Coexistence keeps your clinic's existing WhatsApp Business app and chat archive running alongside automated flows.",
      },
      {
        question:
          "How do you handle DPDP Act 2023, TRAI DND rules, and trying it risk-free?",
        answer:
          "Patient calls and WhatsApp nudges stay tied to active bookings and explicit opt-in under TRAI DND norms and DPDP Act 2023 controls, with per-doctor isolation in Visiting Doctor Chambers. Engineering-minded clinic owners can inspect the live workflow during the ₹1 7-day trial.",
      },
    ],
  },
  "clinic-voice-agent-hyderabad": {
    slug: "clinic-voice-agent-hyderabad",
    title: "Synthycon Clinic Voice Agent for Hyderabad & Secunderabad (040)",
    metaTitle: "Hyderabad Clinic Voice Agent | 040 Calls | Synthycon",
    metaDescription:
      "Serve Banjara Hills, Jubilee Hills, Gachibowli, KPHB & Secunderabad on 040 lines. <35s Maya callbacks, Doctor Smart Reports, ₹0.1150 Meta rate.",
    keywords: [
      "clinic voice agent Hyderabad",
      "040 clinic missed call callback",
      "AI receptionist Banjara Hills Jubilee Hills",
      "clinic automation Gachibowli KPHB",
      "Secunderabad doctor appointment WhatsApp",
    ],
    eyebrow: "040 · HYDERABAD & SECUNDERABAD",
    heroHeading:
      "From Banjara Hills consults to Secunderabad follow-ups, no ring goes cold.",
    heroSubheading:
      "Clinics across Banjara Hills, Jubilee Hills, Gachibowli, KPHB, and Secunderabad handle both busy weekday tech callers and outstation families travelling into town for specialist days. Synthycon keeps the entire loop tight—calling back missed 040 inquiries in English, Hindi, or Hinglish, confirming times, issuing a Patient Care Pass (with an optional Telugu 'నమస్కారం' written UI badge), generating a Doctor Smart Report, and automating recalls plus cancelled-slot backfill.",
    audience: [
      "Fertility, aesthetic, and elective-care clinics along Banjara Hills and Jubilee Hills Road Nos.",
      "Gachibowli outpatient centers serving bilingual IT professionals with tight evening slots",
      "High-throughput family and specialist chambers in KPHB and heritage Secunderabad hosting outstation patients",
    ],
    highlights: [
      {
        title: "Rescue Outstation & Peak-Hour Calls Before Patients Dial Elsewhere",
        description:
          "Four-pillar recovery answers missed 040 lines with Maya callbacks in under 35 seconds, follows up with clear directions on WhatsApp, captures reschedule timing early, and backfills cancelled consult blocks—with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Patient Care Pass, Doctor Smart Report & Private Chambers",
        description:
          "Outstation families keep appointment details, visit prep, and follow-up dates together in one Patient Care Pass; consultants review concise Doctor Smart Reports and lock separate clinic histories inside Visiting Doctor Chambers.",
      },
      {
        title: "WhatsApp Business Coexistence With Zero Message Markup",
        description:
          "Retain your familiar Hyderabad clinic number and staff chat inbox via Meta Coexistence. Automated utility reminders and confirmations flow through at Meta's direct ₹0.1150 utility rate (+GST)—no Synthycon markup added.",
      },
      {
        title: "Connected Patient–Clinic–Doctor Workflow Automation",
        description:
          "Unifies Patient Care Pass, Standalone Doctor CRM, and Clinic Desk with 24h/2h reminder flows, 1-tap OPD Delay/Leave cascades, 5D–180D follow-up recalls, and an 08:00 AM Admin Agent digest.",
      },
    ],
    faqs: [
      {
        question:
          "We serve many Telugu-speaking families in KPHB and Secunderabad—does Maya speak Telugu yet?",
        answer:
          "No, we keep voice claims strictly verified: Maya speaks English, Hindi, Hinglish, and Bengali/Banglish on calls—not Telugu voice yet. Written Patient Care Pass interfaces can display a Telugu 'నమస్కారం' greeting badge, and Aarav onboards your staff in English or Hindi.",
      },
      {
        question:
          "Will switching to Synthycon erase our existing Banjara Hills WhatsApp history or inflate messaging costs?",
        answer:
          "Neither. Meta Coexistence keeps your live WhatsApp Business app and past threads intact while routing automated utility templates at Meta's direct ₹0.1150 utility rate (+GST) with 0% markup.",
      },
      {
        question:
          "What safeguards cover TRAI DND, DPDP Act 2023, and the ₹1 7-day trial?",
        answer:
          "Communication stays tied to inbound patient calls, active appointments, and consent-based reminders aligned with TRAI DND rules and DPDP Act 2023 privacy principles, with chamber separation in Visiting Doctor Chambers. Evaluate everything live on one 040 line with the ₹1 7-day trial.",
      },
    ],
  },
  "clinic-voice-agent-chennai": {
    slug: "clinic-voice-agent-chennai",
    title: "Synthycon Clinic Voice Agent for Chennai Clinics (044)",
    metaTitle: "Chennai Clinic Voice Agent | 044 Calls | Synthycon",
    metaDescription:
      "For 044 clinics across Adyar, Anna Nagar, Velachery, T. Nagar & Greams Rd. EN-first <35s callbacks, 0% Meta markup, DPDP Act 2023 ready. ₹1 trial.",
    keywords: [
      "clinic voice agent Chennai",
      "044 clinic callback automation",
      "Greams Rd specialist appointment AI",
      "clinic WhatsApp coexistence Adyar Anna Nagar",
      "Velachery T Nagar clinic software",
    ],
    eyebrow: "044 · CHENNAI REFERRAL & FAMILY PRACTICES",
    heroHeading:
      "Measured, privacy-first call handling built for Chennai's referral standards.",
    heroSubheading:
      "Around Adyar, Anna Nagar, Velachery, T. Nagar, and Greams Rd, patients expect calm accuracy over pushy automation. Synthycon manages the complete clinical coordination loop—returning missed 044 calls in clear English (plus Hindi, Hinglish, or Bengali/Banglish where needed), locking appointments, sharing a Patient Care Pass (with an optional Tamil 'வணக்கம்' UI greeting badge), producing a Doctor Smart Report, and handling follow-ups or cancellation backfill quietly.",
    audience: [
      "Cardiac, endocrine, and second-opinion specialist chambers around Greams Rd",
      "Established diagnostic and family practices in Adyar and Anna Nagar valuing restrained, reliable communication",
      "Busy multi-chair dental, ortho, and pediatric clinics in T. Nagar and Velachery",
    ],
    highlights: [
      {
        title: "Doctor-Scoped Privacy in Visiting Chambers & Structured Reporting",
        description:
          "Senior consultants affiliated with multiple Chennai institutions keep patient queues and records segregated inside Visiting Doctor Chambers. Every visit wraps cleanly into a Doctor Smart Report while patients carry one clear Care Pass with prep and review timing.",
      },
      {
        title: "Transparent ₹0.1150 Meta Utility Rates & 4-Hour Auto-Refund",
        description:
          "Meta Coexistence preserves your clinic's existing WhatsApp Business app and institutional number with 0% Synthycon markup over Meta's direct ₹0.1150 utility rate (+GST), paired with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Calm Four-Pillar Recovery Without Aggressive Calling",
        description:
          "Instead of leaving patients on busy tones during peak morning OPDs, Maya returns unanswered 044 calls within 35 seconds, confirms via WhatsApp, manages respectful reschedules, and quietly offers vacated slots to waiting patients.",
      },
      {
        title: "End-to-End Clinic Workflow Automation & 3-Way Sync",
        description:
          "Links Patient Care Pass, Visiting Doctor Chambers, and Clinic CRM via automated 24h/2h reminders, 1-tap Leave/Substitute Doctor cascades, Smart Lab Auto-OCR, 5D–180D recalls, and the 08:00 AM Admin Agent digest.",
      },
    ],
    faqs: [
      {
        question:
          "Is Tamil voice supported on Maya right now, or only written greetings?",
        answer:
          "Only written UI greetings right now—we disclose that plainly. Maya Voice AI handles calls in English, Hindi, Hinglish, and Bengali/Banglish (not Tamil voice yet), while Patient Care Pass screens can feature a Tamil 'வணக்கம்' greeting badge. Aarav runs onboarding in English and Hindi.",
      },
      {
        question:
          "How does Synthycon satisfy DPDP Act 2023 expectations and TRAI DND rules for referral practices?",
        answer:
          "Automated callbacks and WhatsApp templates are tied strictly to patient-initiated inquiries, scheduled visits, and consent-led reminders aligned with TRAI DND norms and DPDP Act 2023 safeguards—with each consultant's data kept separate inside Visiting Doctor Chambers.",
      },
      {
        question:
          "Can we keep our Greams Rd or Adyar WhatsApp number and trial the workflow before committing?",
        answer:
          "Yes. Meta Coexistence attaches directly to your existing WhatsApp Business app at Meta's direct ₹0.1150 utility rate (+GST) with 0% markup. You can verify call quality and reporting on your own line during the ₹1 7-day trial.",
      },
    ],
  },
  "clinic-voice-agent-pune": {
    slug: "clinic-voice-agent-pune",
    title: "Synthycon Clinic Voice Agent for Pune Clinics (020)",
    metaTitle: "Pune Clinic AI Voice Agent | 020 Calls | Synthycon",
    metaDescription:
      "Cover midday & peak 020 calls in Baner, Aundh, Kothrud, Wakad & Koregaon Park. <35s callbacks, slot backfill & 0% Meta markup. ₹1 7-day trial.",
    keywords: [
      "clinic voice agent Pune",
      "020 missed call recovery Baner Wakad",
      "AI receptionist Aundh Kothrud clinic",
      "Koregaon Park boutique clinic WhatsApp",
      "Hinglish clinic appointment AI Pune",
    ],
    eyebrow: "020 · PUNE MULTI-GENERATIONAL & IT-BELT CLINICS",
    heroHeading:
      "Stop losing patients to the 1 PM–4 PM clinic break.",
    heroSubheading:
      "Between midday clinic pauses in Kothrud, after-office surges in Baner, Wakad, and Aundh, and quiet specialist scheduling in Koregaon Park, missed 020 calls pile up fast. Synthycon finishes the entire care sequence—calling back missed inquiries in English, Hindi, or Hinglish, booking the evening slot, sending a Patient Care Pass (with an optional Marathi 'नमस्कार' written badge), preparing a Doctor Smart Report, and automating follow-ups or cancellation backfill.",
    audience: [
      "Trusted family physicians, pediatricians, and ENT clinics in Kothrud and Aundh closing midday between sessions",
      "Young-family polyclinics and dental chains expanding across Baner and Wakad IT corridors",
      "Appointment-only dermatology, physiotherapy, and nutrition studios in Koregaon Park",
    ],
    highlights: [
      {
        title: "Midday-to-Evening Recovery & Automatic Slot Backfill",
        description:
          "When phones ring while shutters are down or evening OPDs hit capacity, four-pillar recovery triggers a <35s Maya callback, shares confirmation on WhatsApp, coordinates clean reschedules, and backfills cancelled chairs before your evening queue opens.",
      },
      {
        title: "Warm Care Pass, Doctor Smart Report & 4-Hour Auto-Refund",
        description:
          "Parents and caregivers get one uncluttered Patient Care Pass instead of scattered screenshots; consultants receive a post-visit Doctor Smart Report, keep independent clinic panels separate in Visiting Doctor Chambers, and offer free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Keep Your Family Clinic's WhatsApp Number at 0% Markup",
        description:
          "Meta Coexistence connects straight to your current WhatsApp Business app so loyal patients message the exact number they already know. Automated utility reminders bill at Meta's direct ₹0.1150 utility rate (+GST) with zero Synthycon markup.",
      },
      {
        title: "Patient–Clinic–Doctor Ecosystem & Workflow Automation",
        description:
          "Automates 24h/2h reminder retries, pediatric vaccine schedules, 1-tap OPD Delay/Closure cascades, 5D–180D follow-up recalls, and an 08:00 AM Admin Agent digest synced across Patient, Doctor, and Clinic.",
      },
    ],
    faqs: [
      {
        question:
          "Does Maya speak Marathi for Kothrud and Aundh patients who prefer it?",
        answer:
          "Not on voice calls yet—we state that clearly upfront. Maya currently speaks English, Hindi, Hinglish, and Bengali/Banglish, while Patient Care Pass screens can show a Marathi 'नमस्कार' greeting badge for written warmth. Aarav guides onboarding in English and Hindi.",
      },
      {
        question:
          "How do Coexistence and the ₹0.1150 Meta utility rate work for a single-doctor or two-branch Pune clinic?",
        answer:
          "Your existing WhatsApp Business app stays live with all past chats intact under Meta Coexistence. Synthycon takes 0% markup on WhatsApp messaging, passing through Meta's direct ₹0.1150 utility rate (+GST) so small clinics never subsidize BSP overhead.",
      },
      {
        question:
          "Are afternoon callbacks compliant with TRAI DND and DPDP Act 2023, and how does the ₹1 trial work?",
        answer:
          "Yes—callbacks and reminders follow active patient calls, appointments, and consent-based communication aligned with TRAI DND and DPDP Act 2023 requirements, with isolated rosters in Visiting Doctor Chambers. Test the midday-break workflow first with the ₹1 7-day trial.",
      },
    ],
  },
  "clinic-voice-agent-ahmedabad": {
    slug: "clinic-voice-agent-ahmedabad",
    title: "Synthycon Clinic Voice Agent for Ahmedabad Clinics (079)",
    metaTitle: "Ahmedabad Clinic Voice Agent | 079 Calls | Synthycon",
    metaDescription:
      "079 voice AI for SG Highway, Navrangpura & Satellite clinics. <35s callbacks, ₹0.1150 direct Meta rate (0% markup) & Care Pass. Start ₹1 7-day trial.",
    keywords: [
      "clinic voice agent Ahmedabad",
      "079 clinic missed call automation",
      "AI receptionist SG Highway Navrangpura",
      "Satellite clinic WhatsApp coexistence",
      "diagnostic clinic booking AI Ahmedabad",
    ],
    eyebrow: "079 · WEST AHMEDABAD & DIAGNOSTIC PRACTICES",
    heroHeading:
      "Direct Meta pricing and faster callbacks—every rupee on the ledger makes sense.",
    heroSubheading:
      "Clinic owners and diagnostic directors along SG Highway, Navrangpura, and Satellite look closely at real operating cost before adopting software. Synthycon runs the full appointment-to-review cycle—calling back missed 079 lines in Hindi, Hinglish, or English, confirming fasting or visit prep on a Patient Care Pass (supporting a Gujarati 'નમસ્તે' UI greeting badge), building a Doctor Smart Report, and handling recalls plus cancelled-slot backfill without reseller bloat.",
    audience: [
      "Diagnostic-linked specialty centers and multi-specialty OPDs along SG Highway",
      "Senior consultant practices and dental/eye clinics in Navrangpura with repeat-family billing",
      "Growing outpatient clinics across Satellite replacing manual phone registers with WhatsApp confirmation",
    ],
    highlights: [
      {
        title: "Zero WhatsApp Markup & 4-Hour Prepaid Auto-Refund",
        description:
          "Skip inflated BSP messaging margins: Meta Coexistence keeps your live WhatsApp Business app running while automated templates bill strictly at Meta's direct ₹0.1150 utility rate (+GST) with 0% Synthycon markup, plus free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Recover Unanswered 079 Calls & Empty Diagnostic Slots",
        description:
          "Four-pillar recovery turns dropped calls into Maya callbacks under 35 seconds, confirms arrival and fasting prep over WhatsApp, catches reschedule intent before no-shows happen, and backfills cancelled consult or test slots promptly.",
      },
      {
        title: "Clean Care Pass, Doctor Smart Report & Visiting Chambers",
        description:
          "Patients hold one tidy Care Pass on WhatsApp from booking through repeat visits. Partners and visiting doctors receive post-consult Smart Reports while keeping individual clinic lists segregated inside Visiting Doctor Chambers.",
      },
      {
        title: "End-to-End Diagnostic & Clinic Workflow Automation",
        description:
          "Connects Patient Care Pass, Visiting Doctor CRM, and Clinic Desk with automated 24h/2h reminders, Smart Lab Auto-OCR alerts, 1-tap OPD Delay cascades, 5D–180D repeat-lab recalls, and an 08:00 AM Admin Agent digest.",
      },
    ],
    faqs: [
      {
        question:
          "How does 0% Meta markup save cost compared to typical WhatsApp providers, and will our number stay the same?",
        answer:
          "Instead of adding per-message margin on top of Meta's fee, Synthycon passes through Meta's direct ₹0.1150 utility rate (+GST) with 0% markup. Meta Coexistence connects straight to your current WhatsApp Business app, keeping your Navrangpura or Satellite number and chat history intact.",
      },
      {
        question:
          "Can Maya converse in Gujarati on phone calls?",
        answer:
          "Not yet—we do not claim unsupported voice languages. Maya currently speaks Hindi, Hinglish, English, and Bengali/Banglish on calls, while Patient Care Pass screens can display a Gujarati 'નમસ્તે' welcome badge. Aarav runs clinic onboarding in Hindi or English.",
      },
      {
        question:
          "How do you handle TRAI DND compliance, DPDP Act 2023, and verifying fit before paying full price?",
        answer:
          "Calls and WhatsApp reminders attach strictly to patient-initiated inquiries, active slots, and consent-led follow-ups aligned with TRAI DND rules and DPDP Act 2023 safeguards, with doctor-level separation in Visiting Doctor Chambers. Prove the fit on your own 079 line via the ₹1 7-day trial.",
      },
    ],
  },
  "clinic-voice-agent-jaipur": {
    slug: "clinic-voice-agent-jaipur",
    title: "Synthycon Clinic Voice Agent for Jaipur Clinics (0141)",
    metaTitle: "Jaipur Clinic AI Voice Agent | 0141 Calls | Synthycon",
    metaDescription:
      "Replace cold IVRs on 0141 lines in Vaishali Nagar, Malviya Nagar & C-Scheme. Hindi/Hinglish <35s callbacks, 0% Meta markup & Care Pass. ₹1 trial.",
    keywords: [
      "clinic voice agent Jaipur",
      "0141 Hindi AI receptionist clinic",
      "Vaishali Nagar Malviya Nagar clinic AI",
      "C-Scheme doctor appointment WhatsApp",
      "clinic missed call callback Rajasthan",
    ],
    eyebrow: "0141 · JAIPUR URBAN & OUTSTATION OPDS",
    heroHeading:
      "Replace \"1 dabaiye\" IVR menus with polite Hindi & Hinglish callbacks.",
    heroSubheading:
      "In Vaishali Nagar, Malviya Nagar, and C-Scheme, patients calling from across Jaipur—or travelling in from nearby Rajasthan towns—prefer a courteous 'Namaste, doctor sahab ka slot book karein?' over robotic keypad trees. Synthycon completes the whole visit cycle: catching missed 0141 calls, locking appointments, sharing a Patient Care Pass (with a warm 'नमस्ते' welcome badge), delivering a Doctor Smart Report after consults, and running follow-ups or empty-slot backfill.",
    audience: [
      "Multi-specialty outpatient clinics and diagnostic hubs across Vaishali Nagar and Malviya Nagar",
      "Established consultant chambers in C-Scheme seeing both urban families and outstation district referrals",
      "Orthopedic, maternal, dental, and eye practices tired of busy tones during morning rush hours",
    ],
    highlights: [
      {
        title: "Polite Under-35-Second Callbacks & Outstation Slot Protection",
        description:
          "Four-pillar recovery calls missed 0141 callers back in under 35 seconds in natural Hindi, Hinglish, or English, locks timing via WhatsApp, checks travel delays before a no-show hits, and backfills cancelled slots cleanly.",
      },
      {
        title: "Same Clinic WhatsApp Number at Meta's Direct ₹0.1150 Rate",
        description:
          "Meta Coexistence connects straight to your live WhatsApp Business app so reception keeps existing patient threads untouched. Automated visit confirmations and reminders run at Meta's direct ₹0.1150 utility rate (+GST) with 0% Synthycon markup.",
      },
      {
        title: "Care Pass, Doctor Smart Report, Chamber Privacy & 4-Hr Refund",
        description:
          "Visiting patients carry clear clinic timing and prep inside one Care Pass; specialists review a concise Doctor Smart Report post-visit, keep private patient rosters isolated in Visiting Doctor Chambers, and allow free cancellation with auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Patient–Clinic–Doctor Ecosystem & Workflow Automation",
        description:
          "Runs 24h/2h WhatsApp reminders, 1-tap OPD Delay & Leave cascades, walk-in conflict-free tokens, 5D–180D patient recalls, and the 08:00 AM Admin Agent digest across Patient, Doctor, and Clinic.",
      },
    ],
    faqs: [
      {
        question:
          "What languages does Maya actually speak with Jaipur and outstation patients, and who helps us set up?",
        answer:
          "Maya Voice AI speaks Hindi, Hinglish, English, and Bengali/Banglish cleanly without keypad menus. Written Patient Care Pass screens can open with a warm 'नमस्ते' greeting, and Aarav guides your front desk through onboarding in Hindi or English.",
      },
      {
        question:
          "Will our C-Scheme or Vaishali Nagar clinic lose WhatsApp chats, or pay extra markup on reminders?",
        answer:
          "No. Meta Coexistence works alongside your existing WhatsApp Business app and chat history, and automated utility templates pass through at Meta's direct ₹0.1150 utility rate (+GST) with 0% markup from Synthycon.",
      },
      {
        question:
          "How are TRAI DND rules, DPDP Act 2023, and the ₹1 7-day trial handled?",
        answer:
          "All automated outreach ties to active patient calls, scheduled visits, and consent-based reminders aligned with TRAI DND norms and DPDP Act 2023 privacy rules, with consultant-level isolation inside Visiting Doctor Chambers. Try the full 0141 workflow for ₹1 across 7 days before deciding.",
      },
    ],
  },
  "clinic-voice-agent-surat": {
    slug: "clinic-voice-agent-surat",
    title: "Synthycon Clinic Voice Agent for Surat Clinics (0261)",
    metaTitle: "Surat Clinic AI Voice Agent | 0261 Calls | Synthycon",
    metaDescription:
      "Built for high-volume 0261 OPDs in Vesu, Adajan & Ring Rd. <35s HI/EN callbacks, instant slot backfill, 0% Meta markup & Care Pass. Try ₹1 for 7 days.",
    keywords: [
      "clinic voice agent Surat",
      "0261 high volume OPD automation",
      "AI receptionist Vesu Adajan clinic",
      "Ring Rd clinic missed call recovery",
      "WhatsApp coexistence doctor Surat",
    ],
    eyebrow: "0261 · SURAT HIGH-THROUGHPUT OPDS",
    heroHeading:
      "Built for fast-moving OPDs where the phone rings while the counter is full.",
    heroSubheading:
      "From Vesu specialty practices and Adajan family clinics to busy Ring Rd chambers handling back-to-back tokens, front-desk staff cannot check in walk-ins and answer every 0261 ring simultaneously. Synthycon keeps the complete patient flow moving—returning missed calls in Hindi, Hinglish, or English, confirming the slot, sending a Patient Care Pass (supporting a Gujarati 'નમસ્તે' UI greeting badge), creating a Doctor Smart Report, and automating follow-ups plus cancelled-slot backfill.",
    audience: [
      "High-throughput general, pediatric, and orthopedic OPDs across Adajan and Ring Rd",
      "Fast-growing dental, dermatology, and fertility clinics along Vesu serving business families",
      "Multi-doctor polyclinics managing simultaneous evening token rush and repeat follow-up queues",
    ],
    highlights: [
      {
        title: "Keep Queues Full Without Overloading the Counter",
        description:
          "Four-pillar recovery turns unanswered 0261 calls into <35-second Maya callbacks, drops WhatsApp confirmations automatically, shifts delayed callers cleanly, and backfills cancelled chairs fast—with free cancellation and auto-refund up to 4 hours before the appointment slot.",
      },
      {
        title: "Direct ₹0.1150 Meta Utility Rate With Live App Coexistence",
        description:
          "High-volume Surat reminders get expensive fast with reseller margins. Meta Coexistence keeps your current WhatsApp Business app and chat history live while routing automated messages at Meta's direct ₹0.1150 utility rate (+GST) and 0% Synthycon markup.",
      },
      {
        title: "Patient Care Pass, Smart Reports & Separate Chamber Records",
        description:
          "Cut repetitive counter questions by putting timing, token prep, and clinic directions inside one Patient Care Pass. Doctors receive post-visit Smart Reports and maintain strict per-doctor privacy inside Visiting Doctor Chambers.",
      },
      {
        title: "High-Speed Clinic Workflow Automation (Patient–Doctor–Clinic)",
        description:
          "Automates 24h/2h reminder retries, 1-tap OPD Delay/Substitute cascades, Smart Lab Auto-OCR routing, 5D–180D follow-up recalls, and an 08:00 AM Admin Agent digest across all three interfaces.",
      },
    ],
    faqs: [
      {
        question:
          "Does Maya speak Gujarati on calls for Adajan and Ring Rd patients?",
        answer:
          "No—we keep spoken language claims strictly verified. Maya currently handles calls in Hindi, Hinglish, English, and Bengali/Banglish (not Gujarati voice yet). Your Patient Care Pass UI can show a Gujarati 'નમસ્તે' greeting badge, and Aarav runs clinic onboarding in Hindi or English.",
      },
      {
        question:
          "Our OPD sends heavy daily confirmation volume—does Coexistence keep our number and cost predictable?",
        answer:
          "Yes. Meta Coexistence attaches to your existing WhatsApp Business app so desk staff keeps using the same inbox and history. Automated utility messages bill at Meta's direct ₹0.1150 utility rate (+GST) with 0% Synthycon markup.",
      },
      {
        question:
          "How do TRAI DND rules, DPDP Act 2023, and the ₹1 7-day trial apply to fast-moving OPDs?",
        answer:
          "Callbacks and WhatsApp flows run strictly around patient-initiated inquiries, active bookings, and consent-led reminders aligned with TRAI DND and DPDP Act 2023 expectations, with consultant-level isolation in Visiting Doctor Chambers. Stress-test a single 0261 line with the ₹1 7-day trial.",
      },
    ],
  },
  "smart-blood-report-easy-view": {
    slug: "smart-blood-report-easy-view",
    title: "Smart Blood Report Easy View & Doctor Sync for Indian Clinics",
    metaTitle: "Smart Blood Report Software for Clinics India | Synthycon",
    metaDescription:
      "Turn 4–6 page lab PDFs into a ~90-second Doctor Smart Report View and a calm Patient Care Pass Easy View—organ scorecards, sparklines, zero diagnosis.",
    keywords: [
      "smart blood report software for clinics India",
      "OCR blood report summary software",
      "patient friendly blood report app India",
      "lab report OCR software India",
      "WhatsApp pathology report summary",
    ],
    eyebrow: "DUAL-VIEW LAB INTELLIGENCE · DOCTOR + PATIENT SYNC",
    heroHeading:
      "Smart blood report software for clinics: 90-second review for doctors, calm clarity for patients.",
    heroSubheading:
      "Raw 6-page PDFs trigger late-night patient panic and slow down 3-minute OPDs. Synthycon runs automated OCR with an inline original PDF viewer, plots 2nd-report sparklines, and keeps booked-patient-only privacy across Care Pass, Visiting Doctor Chambers, and Clinic CRM.",
    audience: ["OPD Doctors & Polyclinics", "Diagnostic & Pathology Labs", "Visiting Consultants"],
    highlights: [
      {
        title: "Doctor Smart View: OPD Mode, Top-4 First Look & Sparklines",
        description:
          "Skip squinting at 4–6 page PDFs during rush hours. See patient context beside Top-4 Priority Cards, visual range bars, automatic 2nd+ report sparklines, pattern clusters, and a pre-drafted 2–4 line message ready in 1 tap.",
      },
      {
        title: "Patient Care Pass: Organ Health Scorecards & Lifestyle Tips",
        description:
          "Patients see calm Organ Scorecards (Steady / Slightly off / Worth discussing), clickable drill-downs, 'What to Do This Week' lifestyle habits, and an inline Original Report viewer—with zero diagnosis and calm, non-alarmist framing.",
      },
      {
        title: "Booked-Doctor-Only Privacy & 3-Way Live Sync",
        description:
          "Reports are strictly visible only to the booked doctor, clinic CRM, and patient. Opening or verifying a report flips Patient Care Pass from Pending to Reviewed automatically.",
      },
    ],
    faqs: [
      {
        question: "Does Smart Blood Report replace the doctor or pathologist?",
        answer:
          "No. Under CDSCO non-device intended-use rules, Synthycon is strictly a readability and workflow tool. It never diagnoses or changes medicines—the licensed clinician always verifies and sends.",
      },
      {
        question: "How does automatic comparison work on the 2nd test report?",
        answer:
          "Every extracted biomarker is normalized to a canonical Indian lab dictionary and stored chronologically, so uploading a 2nd report automatically plots real sparklines and surfaces ≥20% mathematical delta flags for clinician review (not automated severity triage).",
      },
      {
        question: "Do patients need to download an app to see their Easy View report?",
        answer:
          "No. Care Pass opens directly from WhatsApp in any mobile browser (without broken PDF viewer links), with zoom, brighten, and 1-tap download controls.",
      },
      {
        question: "Which Indian lab formats and unit systems are supported?",
        answer:
          "Synthycon normalizes multi-page PDFs and phone-camera scans from major Indian pathology chains and local labs, mapping common unit variations (such as mg/dL vs mmol/L) alongside an inline original PDF viewer for instant verification.",
      },
      {
        question: "Is Smart Blood Report included in the ₹0 Visiting Doctor tier and DPDP-compliant?",
        answer:
          "Yes. Booked-patient-only Smart Blood Report Views are included in the ₹0 Visiting Doctor tier, with Mumbai data residency and zero-data-retention (ZDR) LLM handling under our DPDP Act 2023 DPA.",
      },
    ],
  },
  ...METRO_LOCAL_GROWTH_SOLUTIONS,
};
