import { buildLanguageLearnArticles } from "./seo-learn-languages";

export type LearnArticle = {
  slug: string;
  category: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  publishedAt: string;
  readTime: string;
  excerpt: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
  relatedLinks: Array<{ label: string; href: string }>;
};

export const SEO_LEARN_ARTICLES: Record<string, LearnArticle> = {
  "meta-whatsapp-pricing-india-2026-markups": {
    slug: "meta-whatsapp-pricing-india-2026-markups",
    category: "WhatsApp Cloud API Economics",
    title: "What Meta Actually Charges Indian Clinics for WhatsApp in 2026 (vs Vendor Markups)",
    metaTitle: "Meta WhatsApp API Pricing India 2026 for Clinics vs BSP Markups | Synthycon",
    metaDescription:
      "Detailed 2026 breakdown of Meta WhatsApp Cloud API India pricing (₹0.12 utility, ₹0.29 service, ₹0.78 marketing) vs 11%–30% vendor markups paid by Indian clinics.",
    keywords: [
      "Meta WhatsApp API pricing India 2026",
      "WhatsApp Business API markup comparison India",
      "0 percent markup WhatsApp clinic software",
      "Wati AiSensy Interakt WhatsApp cost clinics",
    ],
    publishedAt: "2026-12-26",
    readTime: "6 min read",
    excerpt:
      "Why Indian clinics often overpay 11% to 30% on every WhatsApp reminder—and how direct Meta Cloud API pass-through keeps 100% of message spend transparent.",
    sections: [
      {
        heading: "1. Meta's Actual Published India Conversation Rates (Oct 2026 Baseline)",
        paragraphs: [
          "Most clinics assume every WhatsApp automation message costs ~₹1 because that is what third-party business solution providers (BSPs) bill per broadcast or reminder. In reality, Meta's direct Cloud API rate card in India splits sharply by template category.",
          "Under Meta's category pricing structure, transactional appointment confirmations and reminder alerts (Utility) are billed at roughly a sixth of promotional Marketing broadcasts.",
        ],
        bullets: [
          "Utility (confirmations, T-24h / T-2h reminders, report ready updates): ₹0.12 per message",
          "Authentication (booking OTPs & portal access): ₹0.12 per message",
          "Service (inbound patient reply windows outside free 24h CSW tiers): ₹0.29 per session",
          "Marketing (30-day wellness outreach, camp promos, non-urgent offers): ₹0.78 per message",
        ],
      },
      {
        heading: "2. How BSP Markups Compound Across a Real 1,500-Patient Polyclinic",
        paragraphs: [
          "When generic marketing BSPs charge a monthly seat fee plus an undisclosed or fixed percentage markup (commonly 11% to ~30% above Meta's Indian rate card, or bill in USD/EUR with FX spread), a clinic sending 4,000 monthly utility reminders and 1,000 preventive camp updates ends up paying a shadow surcharge every month—without gaining any healthcare calendar or voice features.",
          "Worse, clinics locked into rigid Marketing-default templates pay ₹0.78+ instead of ₹0.12 for routine OPD updates simply because nobody configured Utility categories cleanly at onboarding.",
        ],
      },
      {
        heading: "3. Direct Pass-Through vs Bundled Platform Pricing",
        paragraphs: [
          "At Synthycon (THERASYNERGY BIOMEDEX LLP), clinics connect their own Meta WhatsApp Business Account directly via Meta Embedded Signup. Synthycon charges 0% platform markup on Meta Cloud API messages: your wallet deducts Meta's base category cost with a transparent ₹50 Utility care buffer so critical patient reminders are never silently dropped.",
          "Marketing sends still require explicit opt-in consent and enforce a strict ₹0 wallet floor so campaigns never overspend accidentally.",
        ],
      },
    ],
    relatedLinks: [
      { label: "0% Markup Rate Card Page", href: "/0-percent-whatsapp-markup" },
      { label: "Compare Synthycon vs Wati", href: "/alternatives/wati" },
      { label: "Pricing & WABA Cost Calculator", href: "/pricing" },
    ],
  },
  "bengali-banglish-clinic-voice-ai": {
    slug: "bengali-banglish-clinic-voice-ai",
    category: "Clinical Voice AI Engineering",
    title: "Inside a Bengali & Banglish Clinic Call: Why Standard Speech Models Miss OPD Bookings",
    metaTitle: "Bengali & Banglish Clinic Voice AI Engineering Guide | Synthycon",
    metaDescription:
      "Technical breakdown of real mixed Bangla-English OPD phone calls: resolving time words like porshu & shondhe, Indian landline audio, and live doctor roster locking.",
    keywords: [
      "Bengali voice AI clinic India",
      "Banglish speech recognition healthcare",
      "Kolkata OPD phone call automation",
      "AI receptionist Bengali time words",
    ],
    publishedAt: "2026-12-26",
    readTime: "5 min read",
    excerpt:
      "Real callers in Kolkata rarely speak pure textbook Bengali—they blend Bangla grammar, English specialist names, and regional time expressions inside one breath.",
    sections: [
      {
        heading: "1. What Actually Happens on a Kolkata Clinic Phone Line",
        paragraphs: [
          "Western voice APIs trained primarily on clean American English break almost immediately on an Indian 033 clinic line. Even standard Hindi models fail across Bengal and eastern India when a patient says: 'Dada, kal bikel-e Dr. Sen-er OPD chamber khola ache? Amaar maa-er echo checkup korate hobe.'",
          "Within 12 words, the caller mixed Bengali kinship terms, an English doctor honorific, two clinical acronyms ('OPD', 'echo'), and an ambiguous relative date expression ('kal bikel-e' — tomorrow afternoon/evening).",
        ],
      },
      {
        heading: "2. Three Failure Points in Generic Voice Agents",
        paragraphs: [
          "Fixing Bengali & Banglish phone booking is an end-to-end orchestration problem rather than just swapping a language flag:",
        ],
        bullets: [
          "Mixed-script ASR pinning: Forcing strict pure-English ASR mangles Bengali nouns, while pure-Bengali ASR can corrupt medicine or diagnostic terms like 'HbA1c' or 'cardiology'.",
          "Regional time-word resolution: Words like 'aaj', 'kal', 'porshu' (day after tomorrow), 'shokal-e', 'dupur-e', and 'shondhe' must resolve strictly against IST clinic sitting calendars.",
          "Live roster & leave guardrails: Never promising a Tuesday evening slot before verifying schedule exceptions, visiting-doctor chambers, and holiday blocks.",
        ],
      },
      {
        heading: "3. Non-Triage Boundaries & Fallback Safety",
        paragraphs: [
          "Every healthcare call agent must enforce hard clinical boundaries. Synthycon never interprets lab markers, advises medication changes, or performs medical triage: urgent distress triggers an immediate dial-108 instruction and warm-transfers directly to your clinic reception desk while halting AI metering.",
          "If a caller hangs up after 1–2 turns or reception is busy on a warm transfer, the call logs cleanly and queues a verified callback + WhatsApp self-booking link in Action Centre.",
        ],
      },
    ],
    relatedLinks: [
      { label: "Bengali & Banglish AI Receptionist", href: "/solutions/ai-receptionist-bengali" },
      { label: "Kolkata Clinic Voice Agent", href: "/solutions/clinic-voice-agent-kolkata" },
      { label: "Book a Live Voice Demo", href: "/book-a-demo" },
    ],
  },
  ...buildLanguageLearnArticles(),
};
