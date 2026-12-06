export type SolutionPageData = {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  eyebrow: string;
  heroHeading: string;
  heroSubheading: string;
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
        title: "Zero-Wait Warm Transfer to Front Desk",
        description:
          "Emergency triage (108 guidance) and front-desk escalations bridge directly to your receptionist number with zero post-transfer AI billing.",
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
};
