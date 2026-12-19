import { OMNIRELAY_KNOWLEDGE } from "@/lib/omni-relay-guide";

export interface PublicRagChunk {
  id: string;
  title: string;
  keywords: string[];
  content: string;
  actionLabel?: string;
  actionHref?: string;
}

export interface PublicFaqMatch {
  id: string;
  answer: string;
  actionLabel?: string;
  actionHref?: string;
}

export const PUBLIC_SYNTHYCON_CORPUS: PublicRagChunk[] = [
  {
    id: "overview",
    title: "What Synthycon Offers (Outcome-Led Revenue Growth & Operations Engine)",
    keywords: [
      "offer",
      "offers",
      "what is synthycon",
      "synthycon",
      "overview",
      "platform",
      "company",
      "therasynergy",
      "do",
      "features",
    ],
    content:
      "Synthycon, a Therasynergy Biomedex company, is India's first unified Revenue Growth and Operations Engine live for clinics, hospitals, and diagnostic centres worldwide. It unifies 24/7 multilingual Myna Voice AI (<0.6s call pickup), 0% markup official Meta WhatsApp booking and follow-up flows, a 2-Page Digital Prescription builder, and the Patient Care Pass companion app to ensure every enquiry is Attended, Satisfied, and turned into repeat visits, referrals, and 5-star Google reviews.",
    actionLabel: "Try 4 Workflows Free",
    actionHref: "/#hero-try",
  },
  {
    id: "myna_engine",
    title: "Myna — Synthycon's In-House Multilingual Speech Model",
    keywords: [
      "myna",
      "language",
      "languages",
      "voice",
      "hindi",
      "bengali",
      "tamil",
      "telugu",
      "kannada",
      "malayalam",
      "marathi",
      "gujarati",
      "hinglish",
      "private",
      "on-premise",
      "vpc",
    ],
    content:
      "Myna is Synthycon's own language model and speech-to-text / text-to-speech stack supporting 25+ languages including Indian English, Hindi, Hinglish, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, and global languages. Synthycon Voice can run in Mumbai Core cloud or deploy privately in your hospital VPC or on-premise with Myna hosted in-house.",
    actionLabel: "Hear Myna Live",
    actionHref: "/#hero-try",
  },
  {
    id: "pricing_plans",
    title: "Pricing Plans (INR & USD) and 7-Day Free Trial",
    keywords: [
      "price",
      "pricing",
      "cost",
      "plan",
      "plans",
      "399",
      "2499",
      "3499",
      "7499",
      "999",
      "payg",
      "pay as you go",
      "usd",
      "dollar",
      "inr",
      "trial",
      "free",
      "enterprise",
    ],
    content:
      "Synthycon offers transparent INR and USD plans with a 7-day free trial: Clinic CRM at ₹399/mo + GST ($5/mo), Voice Starter at ₹2,499/mo + GST ($29/mo, 250 Voice AI mins), Pro Growth Popular at ₹3,499/mo + GST ($42/mo, 500 mins + 5-star Google review engine), and Hospital & Chain at ₹7,499/mo + GST ($89/mo, 1,500 mins + 50+ synced doctors). We also offer a ₹999/mo + GST ($12/mo) Pay-As-You-Go plan starting at ₹6.49/min down to ₹4.35/min, custom Enterprise VPC deployments, and Visiting Doctor DOC-ID free forever at ₹0.",
    actionLabel: "View Full Pricing",
    actionHref: "/pricing",
  },
  {
    id: "whatsapp_zero_markup",
    title: "0% WhatsApp API Markup (Direct Meta Billing)",
    keywords: [
      "whatsapp",
      "markup",
      "meta",
      "wati",
      "gallabox",
      "interakt",
      "charge",
      "api",
      "template",
      "templates",
    ],
    content:
      "Synthycon charges strictly 0% markup on Meta WhatsApp Cloud API conversation fees. Unlike Wati, Gallabox, or Interakt which add platform markups, clinics pay Meta's official India rate card directly to Meta via Embedded Signup, while Synthycon automates booking confirmations, 24-hour and 2-hour reminders, Digital Rx delivery, and review links.",
    actionLabel: "Compare vs Wati & Ringg",
    actionHref: "/alternatives/wati",
  },
  {
    id: "four_workflows",
    title: "4 Automated Voice & WhatsApp Workflows",
    keywords: [
      "workflow",
      "workflows",
      "booking",
      "reminder",
      "reminders",
      "followup",
      "follow-up",
      "broadcast",
      "no show",
      "missed call",
      "review",
      "google review",
    ],
    content:
      "Synthycon runs four connected patient journeys: 1) Inbound Booking answers calls in under 0.6 seconds, checks real doctor chamber schedules, locks tokens, and sends WhatsApp confirmations; 2) Automated 24h & 2h OPD Reminders cut no-shows with 1-tap confirm or reschedule; 3) Day-after Follow-Up checks recovery and sends 5-star Google review links to happy patients; 4) Consent-safe Recall Broadcasts re-engage 90-day overdue patients and screening camps.",
    actionLabel: "Listen to 4 Workflows",
    actionHref: "/#hero-try",
  },
  {
    id: "care_pass_doc_id",
    title: "Patient Care Pass, 2-Page Digital Rx & Visiting Doctor DOC-ID",
    keywords: [
      "care pass",
      "rx",
      "prescription",
      "digital rx",
      "doc-id",
      "doc id",
      "visiting doctor",
      "pill alarm",
      "patient app",
    ],
    content:
      "Patient Care Pass is complimentary for patients of active Synthycon clinics with zero app download needed. It stores QR arrival tokens, 2-Page Digital Prescriptions, offline pill schedule alarms, map directions, and report uploads. Visiting specialists practicing across multiple linked polyclinics also get a free-forever portable Visiting Doctor DOC-ID with cross-clinic double-booking locks and 8:00 AM sitting alerts.",
    actionLabel: "Claim DOC-ID Free",
    actionHref: "/login?next=/app/settings",
  },
  {
    id: "demo_contact_booking",
    title: "Book a Live Demo, Schedule Call or Contact Synthycon",
    keywords: [
      "demo",
      "book",
      "schedule",
      "cal",
      "zoom",
      "meet",
      "contact",
      "email",
      "phone",
      "number",
      "whatsapp number",
      "support",
    ],
    content:
      "You can book a live 15-minute Zoom walkthrough directly via Cal.com at cal.com/synthycon/connect on our Book a Demo or Pricing page, email our team at connect@synthycon.com (or support@synthycon.com for workspace support), or message our WhatsApp desk directly at +91 93304 83304.",
    actionLabel: "Book 15-Min Call",
    actionHref: "/book-a-demo",
  },
  {
    id: "security_compliance",
    title: "Security, DPDP Act, HIPAA, GDPR, ISO 27001 & SOC 2",
    keywords: [
      "security",
      "dpdp",
      "hipaa",
      "gdpr",
      "iso",
      "soc2",
      "privacy",
      "mumbai",
      "data",
      "compliance",
      "ehr",
      "practo",
      "salesforce",
    ],
    content:
      "Synthycon aligns with India's DPDP Act, GDPR, HIPAA, ISO 27001, and SOC 2 security controls with Mumbai Core cloud hosting, tenant row-level isolation, configurable call recording auto-purge, and native connectors for Google Calendar, Sheets, Practo, Shopify, WhatsApp Cloud API, webhooks, and custom EHR/HIS systems.",
  },
];

const FAQ_CACHE: Array<{ patterns: RegExp[]; match: PublicFaqMatch }> = [
  {
    patterns: [/\b(hi|hello|hey|namaste)\b/i],
    match: {
      id: "faq_greeting",
      answer:
        "Namaste! I am Myna, Synthycon's own language model. I can explain our clinic and hospital pricing, 0% WhatsApp markup, 24/7 voice workflows, or help you book a 15-minute walkthrough.",
      actionLabel: "Explore Pricing",
      actionHref: "/pricing",
    },
  },
  {
    patterns: [/what (does|is) synthycon|what (do )?you offer/i],
    match: {
      id: "faq_offer",
      answer:
        "Synthycon unifies 24/7 Myna Voice reception, 0% markup Meta WhatsApp booking and follow-up flows, a 2-Page Digital Prescription builder, and Patient Care Pass so clinics recover missed calls and convert visits into repeat care and 5-star reviews.",
      actionLabel: "Hear 4 Myna Workflows",
      actionHref: "/#hero-try",
    },
  },
  {
    patterns: [/whatsapp.*markup|markup.*whatsapp|meta.*fee|direct.*meta/i],
    match: {
      id: "faq_wa_markup",
      answer:
        "Synthycon charges zero markup on WhatsApp API conversations. You connect directly via Meta Embedded Signup and pay Meta's official rate card directly, saving substantially versus Wati or Gallabox.",
      actionLabel: "Compare vs Wati",
      actionHref: "/alternatives/wati",
    },
  },
  {
    patterns: [/book.*demo|schedule.*call|talk to|zoom|cal\.com/i],
    match: {
      id: "faq_book_demo",
      answer:
        "You can schedule a live 15-minute Zoom walkthrough right away via Cal.com on our Book a Demo page, or ping our desk directly on WhatsApp at +91 93304 83304.",
      actionLabel: "Schedule on Cal.com",
      actionHref: "/book-a-demo",
    },
  },
  {
    patterns: [/pricing|how much|plans|cost/i],
    match: {
      id: "faq_pricing",
      answer:
        "Plans start with a 7-day free trial: Clinic CRM at ₹399 per month, Voice Starter at ₹2,499, Pro Growth at ₹3,499, Hospital & Chain at ₹7,499, plus a ₹999 Pay-As-You-Go option and USD global plans starting at $5. Visiting doctors get DOC-ID free forever.",
      actionLabel: "See INR & USD Plans",
      actionHref: "/pricing",
    },
  },
];

export function findCachedPublicFaq(question: string): PublicFaqMatch | null {
  const clean = question.trim();
  if (!clean) return null;
  for (const item of FAQ_CACHE) {
    if (item.patterns.some((re) => re.test(clean))) {
      return item.match;
    }
  }
  return null;
}

export function retrievePublicRagContext(question: string, historyTexts: string[] = []): PublicRagChunk[] {
  const combined = [question, ...historyTexts.slice(-3)].join(" ").toLowerCase();
  const tokens = combined
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((t) => t.length >= 2);

  const publicScores = PUBLIC_SYNTHYCON_CORPUS.map((chunk) => {
    let score = 0;
    for (const kw of chunk.keywords) {
      if (combined.includes(kw)) score += kw.includes(" ") ? 10 : 5;
    }
    const lowerBody = `${chunk.title} ${chunk.content}`.toLowerCase();
    for (const t of tokens) {
      if (lowerBody.includes(t)) score += 1;
    }
    return { chunk, score };
  });

  // Also borrow relevant product documentation details from OMNIRELAY_KNOWLEDGE
  const guideExtras: PublicRagChunk[] = OMNIRELAY_KNOWLEDGE.map((g) => ({
    id: `guide_${g.id}`,
    title: g.title,
    keywords: g.keywords,
    content: `${g.overview} ${g.why} ${g.use.slice(0, 2).join(" ")}`,
  }));

  for (const extra of guideExtras) {
    let score = 0;
    for (const kw of extra.keywords) {
      if (combined.includes(kw)) score += kw.includes(" ") ? 7 : 3;
    }
    if (score >= 5) {
      publicScores.push({ chunk: extra, score });
    }
  }

  publicScores.sort((a, b) => b.score - a.score);
  const top = publicScores.filter((x) => x.score > 0).slice(0, 3).map((x) => x.chunk);
  return top.length > 0 ? top : [PUBLIC_SYNTHYCON_CORPUS[0], PUBLIC_SYNTHYCON_CORPUS[2]];
}
