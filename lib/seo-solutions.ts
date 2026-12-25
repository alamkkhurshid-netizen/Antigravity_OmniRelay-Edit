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
    title: "Patient Follow-Up & Vaccination Reminder Software",
    metaTitle: "Automated Patient Follow-Up & Vaccination Reminder Software",
    metaDescription:
      "Never lose a follow-up visit or pediatric vaccine dose. Calendar-aware AI voice calls, 1-month revisit scheduling, and forward revenue forecasting for Indian clinics.",
    keywords: [
      "clinic follow-up and vaccination reminder software",
      "pediatric vaccination reminder India",
      "patient revisit tracking dashboard",
      "hospital follow-up automation",
    ],
    eyebrow: "FOLLOW-UP & REVENUE FORECAST",
    heroHeading: "Automated Patient Follow-Ups, Vaccination Reminders & Revenue Forecasting",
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
        title: "Zero-Login SynthyCare Pass",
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
    title: "Dental Clinic & Implant Chain AI Voice & Recall Automation",
    metaTitle: "Dental Clinic Automation — AI Booking, Recalls & 5★ Reviews",
    metaDescription:
      "Turn dental implant calls into booked chair slots, automate 6-month hygiene & aligner recalls on WhatsApp, and grow local Google Maps rankings for multi-chair practices.",
    keywords: [
      "dental clinic automation software",
      "dental WhatsApp appointment booking",
      "dental clinic AI receptionist",
      "dental patient recall automation",
    ],
    eyebrow: "DENTAL & IMPLANT CLINICS",
    heroHeading: "Fill Every Dental Chair with 24/7 AI Call Pickup & 6-Month Recalls",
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
};
