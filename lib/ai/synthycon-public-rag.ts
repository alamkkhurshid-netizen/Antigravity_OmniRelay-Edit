import { OMNIRELAY_KNOWLEDGE } from "@/lib/omni-relay-guide";
import salesRag50Raw from "./sales-rag-50.json";

export interface PublicRagChunk {
  id: string;
  title: string;
  keywords: string[];
  content: string;
  actionLabel?: string;
  actionHref?: string;
}

interface SalesRag50Entry {
  id: string;
  category: string;
  topic: string;
  aliases: string[];
  spoken_summary: string;
  facts: string;
  actionLabel?: string;
  actionHref?: string;
}

const SALES_RAG_50_CHUNKS: PublicRagChunk[] = (salesRag50Raw as SalesRag50Entry[]).map((entry) => ({
  id: entry.id,
  title: entry.topic,
  keywords: entry.aliases,
  content: `${entry.spoken_summary} ${entry.facts}`.trim(),
  actionLabel: entry.actionLabel,
  actionHref: entry.actionHref,
}));

export interface PublicFaqMatch {
  id: string;
  answer: string;
  audioUrl: string;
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
      "platform",
      "company",
      "therasynergy",
      "features",
      "about",
    ],
    content:
      "Synthycon, a Therasynergy Biomedex company, is India's unified Revenue Growth and Operations Engine live for clinics, hospitals, and diagnostic centres worldwide. It unifies twenty-four seven Myna Voice AI under 0.6s pickup, 0% markup Meta WhatsApp booking, 2-Page Digital Prescriptions, and the zero-download Patient Care Pass.",
    actionLabel: "Try 4 Workflows Free",
    actionHref: "/#hero-try",
  },
  {
    id: "myna_engine",
    title: "Myna — Synthycon's Own In-House Multilingual Speech Model",
    keywords: [
      "myna",
      "language",
      "languages",
      "voice",
      "accent",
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
      "Myna is Synthycon's voice orchestration stack (powering Maya) supporting Indian English, Hindi, Hinglish, and Bengali/Banglish live out of the box, with additional Indian regional packs configurable on clinic request. It runs in Mumbai Core cloud or private hospital deployments.",
    actionLabel: "Try Maya Voice",
    actionHref: "/#hero-try",
  },
  {
    id: "pricing_inr_usd",
    title: "INR & USD Pricing Plans and 7-Day Free Trial",
    keywords: [
      "price",
      "pricing",
      "cost",
      "plan",
      "plans",
      "999",
      "1499",
      "2999",
      "4999",
      "14999",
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
      "Every plan starts with a 7-day free trial in INR or USD: Clinic Core is ₹999/mo + GST ($12/mo; unlimited doctors, Quick Actions Live Queue, Digital Rx, Vaccines, Care Pass & 0% markup WhatsApp), Voice Flex PAYG is ₹1,499/mo + GST ($18/mo; 24/7 Voice AI at ₹6.50→₹5.49/min), Voice Starter is ₹2,999/mo + GST ($35/mo; 150 Voice mins, Day-Before follow-ups, Morning Brief & capped Assistant/Scribe), Pro Growth Popular is ₹4,999/mo + GST ($59/mo; 300 mins + Full 13-lang Scribe + Admin & Growth Agents + 5-star Google review engine), and Hospital & Multi-Branch is ₹14,999/mo + GST ($179/mo; 1,000 mins + up to 25 branches & 50+ synced doctors).",
    actionLabel: "Compare INR & USD Plans",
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
      "coexistence",
    ],
    content:
      "Synthycon charges strictly 0% markup on Meta WhatsApp Cloud API conversation fees. Unlike Wati, Gallabox, or Interakt, clinics connect directly via Meta Embedded Signup and pay Meta's official India rate card directly to Meta, saving significantly while automating booking confirmations, 24h/2h reminders, and Digital Rx PDFs.",
    actionLabel: "Compare vs Wati",
    actionHref: "/alternatives/wati",
  },
  {
    id: "four_workflows",
    title: "4 Connected Voice & WhatsApp Workflows",
    keywords: [
      "workflow",
      "workflows",
      "booking",
      "reminder",
      "reminders",
      "followup",
      "follow-up",
      "broadcast",
      "recall",
      "campaign",
      "review",
      "google review",
    ],
    content:
      "Synthycon runs four automated flows: 1) Inbound Booking answers calls in 0.6s, checks live chamber schedules, and locks tokens with WhatsApp Care Pass; 2) 24h and 2h OPD Reminders cut no-shows via 1-tap confirm or reschedule; 3) Day-after Follow-Up checks patient recovery and sends 5-star Google review links; 4) Consent-safe Broadcast recalls 90-day lapsed patients and health camps.",
    actionLabel: "Listen to All 4 Flows",
    actionHref: "/#hero-try",
  },
  {
    id: "roi_revenue_leak",
    title: "Practice Revenue Recovery & Google Rating Growth Evidence",
    keywords: [
      "roi",
      "revenue",
      "loss",
      "leak",
      "missed call",
      "no show",
      "no-show",
      "abandonment",
      "maps",
      "rating",
      "stars",
      "growth",
      "why",
    ],
    content:
      "Indian clinics miss 18–35% of inbound OPD calls and lose 15–30% of booked slots to preventable no-shows, leaking lakhs in monthly revenue. Clinics above 4.5 Google stars convert 5.9% of profile views to calls—more than double the 2.8% under 3.5 stars—so Synthycon turns attended visits into satisfied repeat bookings and 5-star reviews.",
    actionLabel: "Run Cost Simulator",
    actionHref: "/pricing",
  },
  {
    id: "clinic_specialties",
    title: "Supported Clinic Specialties & Hospital Departments",
    keywords: [
      "clinic",
      "hospital",
      "diagnostic",
      "dental",
      "ivf",
      "pediatric",
      "cardiology",
      "dermatology",
      "ophthalmology",
      "polyclinic",
      "30",
      "500 bed",
      "bed",
    ],
    content:
      "Synthycon is ready out-of-the-box for multi-specialty clinics, 30–500 bed hospitals, diagnostic chains, Dental, IVF, Dermatology, Pediatrics, Ophthalmology, and ENT centres—handling multi-chamber doctor rosters, package tariff inquiries, fasting instructions, and priority callbacks.",
    actionLabel: "Explore Clinics OS",
    actionHref: "/clinics",
  },
  {
    id: "care_pass_rx",
    title: "Patient Care Pass & 2-Page Digital Prescription",
    keywords: [
      "care pass",
      "carepass",
      "rx",
      "prescription",
      "digital rx",
      "medicine",
      "pill alarm",
      "patient app",
      "qr",
    ],
    content:
      "Patient Care Pass is complimentary for patients of active Synthycon clinics with zero app download required. Every visit unlocks a mobile pass containing their QR arrival token, 2-Page Digital Prescription PDF, offline medicine dose alarms, Google Maps directions, and report uploads.",
  },
  {
    id: "doc_id_network",
    title: "Visiting Doctor DOC-ID (Free Forever) & Multi-Clinic Locking",
    keywords: [
      "doc-id",
      "doc id",
      "visiting doctor",
      "specialist",
      "chamber",
      "double booking",
      "buffer",
      "8 am",
    ],
    content:
      "Visiting specialists practicing across multiple linked polyclinics or hospitals get a Free Forever Visiting Doctor DOC-ID (₹0). It unifies all chamber sittings in one view, enforces cross-clinic double-booking locks with travel buffers, and sends 8:00 AM daily sitting alerts.",
    actionLabel: "Claim DOC-ID Free",
    actionHref: "/login?next=/app/settings",
  },
  {
    id: "onboarding_setup",
    title: "Fast Onboarding, Existing Phone Number & Calendar Sync",
    keywords: [
      "setup",
      "onboard",
      "onboarding",
      "existing number",
      "phone number",
      "how long",
      "start",
      "live",
      "csv",
      "calendar",
    ],
    content:
      "You keep your existing clinic mobile or landline number and current doctor schedules. Onboarding takes minutes: add your chambers and doctors (or bulk upload via CSV), connect WhatsApp via Meta Embedded Signup without sharing passwords, and switch on Myna Voice pickup.",
  },
  {
    id: "integrations_stack",
    title: "Integrations: Practo, Google Sheets, Calendar, Shopify, CRM & Webhooks",
    keywords: [
      "integration",
      "integrations",
      "practo",
      "google sheets",
      "google calendar",
      "shopify",
      "instagram",
      "salesforce",
      "ehr",
      "his",
      "webhook",
      "api",
    ],
    content:
      "Synthycon connects natively with WhatsApp Cloud API, Google Calendar, Google Sheets, Practo, Instagram leads, Meta Ads, Shopify, and custom REST webhooks so hospitals and enterprises can sync appointments with existing EHR, HIS, or Salesforce workflows.",
  },
  {
    id: "demo_cal_booking",
    title: "Schedule a 15-Minute Live Walkthrough or Contact Support",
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
      "support",
      "connect",
      "whatsapp number",
    ],
    content:
      "Book a live 15-minute Zoom walkthrough directly via Cal.com (cal.com/synthycon/connect) on our Book a Demo or Pricing page, email connect@synthycon.com for partnerships (support@synthycon.com for clinic support), or WhatsApp us directly on +91 93304 83304.",
    actionLabel: "Book 15-Min Call",
    actionHref: "/book-a-demo",
  },
  {
    id: "security_compliance",
    title: "DPDP Act, GDPR, HIPAA, ISO 27001, SOC 2 & Mumbai Hosting",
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
      "recording",
      "purge",
    ],
    content:
      "Synthycon follows DPDP Act, GDPR, HIPAA, ISO 27001, and SOC 2 security controls with Mumbai Core cloud hosting, strict tenant row-level isolation, audit logging, and 30-day automatic call-recording purge options.",
  },
  {
    id: "competitor_comparison",
    title: "How Synthycon Compares vs Bolna, Ringg AI, Sarvam & Wati",
    keywords: [
      "compare",
      "comparison",
      "bolna",
      "ringg",
      "sarvam",
      "vapi",
      "retell",
      "better",
      "difference",
      "alternative",
    ],
    content:
      "Unlike raw voice APIs (Bolna, Vapi, Retell) or pure WhatsApp wrappers (Wati, Gallabox), Synthycon delivers an all-in-one Outcome Engine: Myna voice AI + 0% markup Meta WhatsApp + Clinic CRM + 2-Page Digital Rx + Care Pass + Google Review growth out of the box with no engineering stitched together.",
    actionLabel: "Compare vs Competitors",
    actionHref: "/alternatives/bolna",
  },
  {
    id: "route_zero_markup",
    title: "0% WhatsApp Markup Page & Official Meta Rates",
    keywords: [
      "0% markup",
      "zero markup",
      "meta rate",
      "utility rate",
      "marketing rate",
      "0.12",
      "0.78",
      "whatsapp calculator",
      "waba pricing",
    ],
    content:
      "On /0-percent-whatsapp-markup, Synthycon explains how clinics pay Meta's official Cloud API rate card directly with strictly 0% platform markup: ₹0.12 per utility message (confirmations, 24h/2h reminders, delays) and ₹0.78 per marketing message in India, plus GST.",
    actionLabel: "See 0% Markup Breakdown",
    actionHref: "/0-percent-whatsapp-markup",
  },
  {
    id: "route_pricing_bundles_addons",
    title: "Multi-Branch Chains, AI Growth GEO Bundles, Care Pass & Setup Waiver",
    keywords: [
      "bundle",
      "geo",
      "aeo",
      "maps",
      "addon",
      "add-on",
      "3499",
      "3999",
      "2499",
      "21999",
      "44999",
      "64999",
      "18498",
      "setup fee",
      "9999",
      "annual",
      "quarterly",
      "care pass price",
      "249",
      "2988",
      "299",
    ],
    content:
      "On /pricing: single-clinic plans can add the GEO/AEO AI Search & Maps Autopilot (+₹3,499/mo on Pro Growth saving ₹1,500, or +₹3,999/mo on other single plans saving ₹1,000). Multi-branch bundles: Chain Core ₹18,498/mo (2 branches, 1,000 mins), Specialty Flagship ₹21,999/mo (3 branches, 1,500 mins), Diagnostic & Network ₹44,999/mo (10 branches, 3,500 mins), Enterprise Group ₹64,999+/mo (15–50+ branches). Extra branches are +₹2,499/mo (+$29). The ₹9,999 setup fee is waived on Quarterly or Annual agreements. Consumer Patient Care Pass is ₹249/mo (₹2,988/yr or $3/mo), unlocked free for patients of partner clinics. Note: there is no ₹299/mo clinic plan; Voice Starter is ₹2,999/mo + GST.",
    actionLabel: "Open Pricing Calculator",
    actionHref: "/pricing",
  },
  {
    id: "route_alternatives",
    title: "Alternatives & Competitor Comparisons",
    keywords: ["alternatives", "vs wati", "vs gallabox", "vs bolna", "vs retell", "vs vapi", "vs practo", "comparison"],
    content:
      "The /alternatives hub compares Synthycon side-by-side against Wati, Gallabox, Bolna, Vapi, Retell, and Practo across WhatsApp markup, voice latency, digital prescriptions, Patient Care Pass, and total clinic ownership.",
    actionLabel: "Compare Alternatives",
    actionHref: "/alternatives",
  },
  {
    id: "route_audit_and_voice_audit",
    title: "Live Voice Demo & Free Clinic Consultation",
    keywords: ["audit", "voice audit", "missed call audit", "revenue leak audit", "free audit", "ai visibility check"],
    content:
      "Clinics can test 4 live Myna voice workflows directly on the homepage (/#hero-try) and book a free 15-minute consultation and missed-call leakage walkthrough on /book-a-demo.",
    actionLabel: "Book Free Walkthrough",
    actionHref: "/book-a-demo",
  },
  {
    id: "route_solutions_doctors_clinics",
    title: "Specialty Clinics, Visiting Doctors & Booking Microsites",
    keywords: ["solutions", "for doctors", "clinics", "directory", "microsite", "doc id", "dental", "ivf", "pediatrics", "cardiology", "dermatology", "ortho", "eye"],
    content:
      "Visit /for-doctors for independent and visiting doctors managing DOC-ID multi-clinic schedules, and /clinics to browse live clinic booking microsites across specialties including Dental, IVF, Pediatrics, Ortho, Eye, Diagnostics, Dermatology, and Multi-Specialty.",
    actionLabel: "Explore Clinics",
    actionHref: "/clinics",
  },
  {
    id: "route_knowledge_and_learn",
    title: "Learning Guides & Clinic Playbooks",
    keywords: ["knowledge", "learn", "docs", "guide", "guides", "help", "articles", "tutorials", "documentation"],
    content:
      "The public learning hub at /learn publishes clinic automation guides, WhatsApp template best practices, Care Pass adoption tips, and step-by-step comparisons.",
    actionLabel: "Visit Learning Hub",
    actionHref: "/learn",
  },
  {
    id: "route_security_compliance_policies",
    title: "Security, Compliance, Privacy, Data Deletion & Refund Policy",
    keywords: ["security", "compliance", "dpdp", "hipaa", "privacy", "terms", "data deletion", "refund", "refund policy", "cancellation policy", "encryption"],
    content:
      "Trust and legal pages live at /security (encryption, RBAC, Zero-PHI guards, RLS), /compliance (DPDP Act controls, TRAI calling windows, Meta consent ledger), /privacy, /terms, /data-deletion (erasure instructions), and /refund-policy. Note: Synthycon aligns with DPDP, HIPAA, ISO 27001, and SOC 2 security controls — never claim formal HIPAA/SOC 2/ISO certification or BAA unless confirmed in a signed enterprise agreement.",
    actionLabel: "View Security & Compliance",
    actionHref: "/security",
  },
  {
    id: "route_vaccine_calculator",
    title: "Free IAP/UIP Vaccination Schedule Calculator",
    keywords: ["vaccine", "vaccination", "calculator", "iap", "uip", "immunization", "baby vaccine", "child vaccine", "tools"],
    content:
      "The free tool at /tools/vaccination-schedule-calculator generates an IAP/UIP-aligned immunization schedule from a child's date of birth, helping pediatric clinics and parents track upcoming doses cleanly.",
    actionLabel: "Open Vaccine Calculator",
    actionHref: "/tools/vaccination-schedule-calculator",
  },
  {
    id: "route_camp_contact_about",
    title: "Health Camps, About Synthycon & Contact Support",
    keywords: ["camp", "health camp", "about", "contact", "email", "support", "whatsapp number", "phone", "synthycon.com", "reach us"],
    content:
      "Synthycon (synthycon.com, a Therasynergy Biomedex company) supports health camp registration microsites, shares company background on /about, handles enquiries on /contact, and books 15-minute live walkthroughs on /book-a-demo or WhatsApp +91 93304 83304.",
    actionLabel: "Contact & Demo",
    actionHref: "/contact",
  },
  {
    id: "copilot_and_wallet_billing",
    title: "Wallet Recharge, Billing & Clinic AI Copilot Limits",
    keywords: ["recharge", "top up", "topup", "wallet", "add money", "billing", "autopay", "can copilot recharge", "copilot recharge"],
    content:
      "Clinic AI Copilot can check your live wallet balance and Voice AI minutes, and explain Action Centre wallet alerts in plain English — however it cannot charge cards or recharge wallets autonomously. Owners recharge safely on /app/billing via Razorpay or Cashfree (UPI, card, or autopay).",
    actionLabel: "Open Billing",
    actionHref: "/pricing",
  },
];

// Only trigger static FAQ cache on short, direct standalone queries so multi-part questions always use full RAG!
const FAQ_CACHE: Array<{ patterns: RegExp[]; match: PublicFaqMatch }> = [
  {
    patterns: [/^\s*(hi|hello|hey|namaste|good morning|good evening)[!.\s]*$/i],
    match: {
      id: "faq_greeting",
      audioUrl: "/audio/faq/faq_greeting.mp3",
      answer:
        "Namaste! I am Myna, Synthycon's own language model. Ask me anything about our clinic plans, 0% WhatsApp markup, or live workflows.",
      actionLabel: "Explore Pricing",
      actionHref: "/pricing",
    },
  },
  {
    patterns: [/^\s*what (does|is) synthycon( offer| do)?[?.\s]*$/i, /^\s*what do you offer[?.\s]*$/i],
    match: {
      id: "faq_offer",
      audioUrl: "/audio/faq/faq_offer.mp3",
      answer:
        "Synthycon unifies 24/7 Myna Voice reception, 0% markup Meta WhatsApp automation, a 2-Page Digital Prescription builder, and Patient Care Pass — turning missed enquiries into satisfied repeat visits and 5-star reviews.",
      actionLabel: "Hear 4 Myna Workflows",
      actionHref: "/#hero-try",
    },
  },
  {
    patterns: [/^\s*(show|what are( the)?|tell me) pricing( plans)?[?.\s]*$/i, /^\s*how much (does it )?cost[?.\s]*$/i],
    match: {
      id: "faq_pricing",
      audioUrl: "/audio/faq/faq_pricing.mp3",
      answer:
        "All plans include a 7-day free trial: Clinic Core starts at ₹999/mo, Voice Flex PAYG is ₹1,499/mo, Voice Starter is ₹2,999, Pro Growth is ₹4,999, and Hospital is ₹14,999, with USD plans from $12.",
      actionLabel: "See INR & USD Plans",
      actionHref: "/pricing",
    },
  },
  {
    patterns: [/^\s*how does 0%? ?whatsapp (markup )?work[?.\s]*$/i],
    match: {
      id: "faq_wa_markup",
      audioUrl: "/audio/faq/faq_wa_markup.mp3",
      answer:
        "Synthycon charges strictly 0% markup on WhatsApp API conversations. Clinics pay Meta's official rate card directly to Meta, saving substantially compared to Wati or Gallabox.",
      actionLabel: "Compare vs Wati",
      actionHref: "/alternatives/wati",
    },
  },
  {
    patterns: [/^\s*book (a )?(demo|call)[!.\s]*$/i, /^\s*how (do i|to) book a demo[?.\s]*$/i],
    match: {
      id: "faq_book_demo",
      audioUrl: "/audio/faq/faq_book_demo.mp3",
      answer:
        "You can book a live 15-minute Zoom walkthrough directly via Cal.com on our Book a Demo page, or message us right away on WhatsApp at +91 93304 83304.",
      actionLabel: "Schedule on Cal.com",
      actionHref: "/book-a-demo",
    },
  },
  {
    patterns: [/^\s*(which|what) languages.*(support|speak)[?.\s]*$/i],
    match: {
      id: "faq_languages",
      audioUrl: "/audio/faq/faq_languages.mp3",
      answer:
        "Myna supports Indian English, Hindi, Hinglish, and Bengali/Banglish live out of the box, with additional Indian regional packs (Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati) configurable on clinic request — hosted in Mumbai Core cloud or private hospital VPC.",
      actionLabel: "Hear 10 Languages",
      actionHref: "/#hero-try",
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

interface VectorIndexedDoc {
  chunk: PublicRagChunk;
  tf: Map<string, number>;
  length: number;
  ngrams: Map<string, number>;
  lowerBody: string;
  priorityBoost: number;
}

function tokenizePublicRag(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u0d7f]+/)
    .filter((t) => t.length >= 2);
}

function buildCharNgrams(text: string, n = 3): Map<string, number> {
  const clean = (text || "").toLowerCase().replace(/\s+/g, " ").trim();
  const counts = new Map<string, number>();
  if (!clean) return counts;
  if (clean.length < n) {
    counts.set(clean, 1);
    return counts;
  }
  for (let i = 0; i <= clean.length - n; i++) {
    const gram = clean.slice(i, i + n);
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }
  let normSq = 0;
  for (const v of counts.values()) normSq += v * v;
  const norm = Math.sqrt(normSq) || 1;
  for (const [k, v] of counts.entries()) counts.set(k, v / norm);
  return counts;
}

function cosineNgramSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  for (const [k, va] of a.entries()) {
    const vb = b.get(k);
    if (vb !== undefined) dot += va * vb;
  }
  return dot;
}

const ALL_PUBLIC_RAG_CHUNKS: Array<{ chunk: PublicRagChunk; priorityBoost: number }> = [
  ...SALES_RAG_50_CHUNKS.map((chunk) => ({ chunk, priorityBoost: 1.25 })),
  ...PUBLIC_SYNTHYCON_CORPUS.map((chunk) => ({ chunk, priorityBoost: 1.0 })),
  ...OMNIRELAY_KNOWLEDGE.map((g) => ({
    chunk: {
      id: `guide_${g.id}`,
      title: g.title,
      keywords: g.keywords,
      content: `${g.overview} ${g.why} ${g.use.slice(0, 2).join(" ")}`,
    } satisfies PublicRagChunk,
    priorityBoost: 0.9,
  })),
];

const VECTOR_INDEX = (() => {
  const df = new Map<string, number>();
  const docs: VectorIndexedDoc[] = [];
  let totalLen = 0;

  for (const item of ALL_PUBLIC_RAG_CHUNKS) {
    const combined = `${item.chunk.title} ${item.chunk.keywords.join(" ")} ${item.chunk.content}`;
    const tokens = tokenizePublicRag(combined);
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    totalLen += tokens.length;
    docs.push({
      chunk: item.chunk,
      tf,
      length: tokens.length || 1,
      ngrams: buildCharNgrams(combined, 3),
      lowerBody: combined.toLowerCase(),
      priorityBoost: item.priorityBoost,
    });
  }

  const nDocs = Math.max(1, docs.length);
  const idf = new Map<string, number>();
  for (const [t, freq] of df.entries()) {
    idf.set(t, Math.log(1 + (nDocs - freq + 0.5) / (freq + 0.5)));
  }
  const avgdl = totalLen / nDocs || 1;
  return { docs, idf, avgdl };
})();

export function retrievePublicRagContext(
  question: string,
  historyTexts: string[] = []
): { chunks: PublicRagChunk[]; topScore: number } {
  const qLower = question.toLowerCase();
  const contextText = [question, ...historyTexts.slice(-2)].join(" ").toLowerCase();
  const qTokens = tokenizePublicRag(question);
  const qNgrams = buildCharNgrams(question, 3);
  const k1 = 1.5;
  const b = 0.75;

  const scored = VECTOR_INDEX.docs.map((doc) => {
    let bm25 = 0;
    for (const t of qTokens) {
      const f = doc.tf.get(t) || 0;
      if (f === 0) continue;
      const idfVal = VECTOR_INDEX.idf.get(t) || 0;
      bm25 += idfVal * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * doc.length) / VECTOR_INDEX.avgdl)));
    }

    const ngramCos = cosineNgramSimilarity(qNgrams, doc.ngrams);

    let phraseBoost = 0;
    for (const kw of doc.chunk.keywords) {
      if (qLower.includes(kw.toLowerCase())) phraseBoost += kw.includes(" ") ? 6 : 3;
      else if (contextText.includes(kw.toLowerCase())) phraseBoost += 0.75;
    }

    const score = (bm25 * 2.2 + ngramCos * 12 + phraseBoost) * doc.priorityBoost;
    return { chunk: doc.chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topScore = scored[0]?.score || 0;
  const matched = scored.filter((x) => x.score > 1.5).slice(0, 3).map((x) => x.chunk);
  return {
    chunks: matched.length > 0 ? matched : [SALES_RAG_50_CHUNKS[0], SALES_RAG_50_CHUNKS[7]],
    topScore,
  };
}

/**
 * Deterministic smart RAG composer used when external LLM APIs are unconfigured or rate-limited.
 * Picks specific, non-repetitive sentences from matched chunks avoiding phrases already spoken recently.
 */
export function composeNonRepetitiveRagReply(
  chunks: PublicRagChunk[],
  question: string,
  recentAssistantReplies: string[] = []
): string {
  const seenJoined = recentAssistantReplies.slice(-3).join(" ").toLowerCase();
  const qTokens = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const candidateSentences: Array<{ text: string; score: number }> = [];
  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const sentences = chunks[cIdx].content
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 12);
    for (const s of sentences) {
      const sLower = s.toLowerCase();
      // Skip sentence if nearly identical prefix was already spoken recently
      const prefix = sLower.slice(0, 36);
      if (prefix && seenJoined.includes(prefix)) continue;

      let score = (chunks.length - cIdx) * 3;
      for (const t of qTokens) {
        if (sLower.includes(t)) score += 4;
      }
      candidateSentences.push({ text: s, score });
    }
  }

  candidateSentences.sort((a, b) => b.score - a.score);
  const chosen = candidateSentences.slice(0, 2).map((c) => c.text);
  if (chosen.length > 0) {
    return chosen.join(" ");
  }

  return "Synthycon connects Myna Voice AI, 0% markup Meta WhatsApp workflows, and Patient Care Pass. You can try all 4 live audio workflows above or book a 15-minute Zoom walkthrough on Cal.com.";
}
