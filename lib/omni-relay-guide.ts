import {
  OMNIRELAY_MASTER_KNOWLEDGE,
  scoreKnowledgeCard,
  type KnowledgeCard,
} from "./omni-relay-knowledge-corpus.ts";

export type GuideContext = {
  id: string;
  title: string;
  paths: string[];
  keywords: string[];
  aliases?: string[];
  overview: string;
  why: string;
  use: string[];
  examples: string[];
  mistakes: string[];
  suggestions: string[];
  quickAction?: { label: string; href: string };
  troubleshooting?: Array<{ symptom: string; cause: string; fix: string }>;
};

type ChatTurn = { role?: string; text?: string };

export const guideSupport = {
  email: "support@synthycon.com",
  officialEmail: "support@synthycon.com",
  fallbackEmail: "therasynergybiomedex@gmail.com",
};

export const guideKnowledgeStatus = {
  source: "Verified Synthycon product catalogue",
  reviewedOn: "2026-12-26",
  scope:
    "Complete Synthycon platform capabilities: Quick Actions (Single-Owner & Multi-Specialty OPD, Walk-In Tokens, Live Queue), Vaccines & Cold-Chain, Admin Agent Watchdog, Growth Officer Day 14/30/90/180 lifecycle, Missed Call Recovery, Reviews & GEO/AEO Radar, Weekly/Monthly/Quarterly Reports, Care Pass Vitals/OCR & MoM Scribe, Campaigns & CSV Upload, 16 WhatsApp Templates, My Chambers Isolation, Plans/Pricing/0% Meta Markup, and Go-Live Readiness.",
};

function cardToGuideContext(card: KnowledgeCard): GuideContext {
  return {
    id: card.id,
    title: card.title,
    paths: card.paths,
    keywords: card.keywords,
    aliases: card.aliases,
    overview: card.what,
    why: card.why,
    use: card.how,
    examples: card.examples,
    mistakes: card.watchOut,
    quickAction: card.quickAction,
    troubleshooting: card.troubleshooting,
    suggestions: (card.faqs?.map((f) => f.q) ?? [
      `What does ${card.title} do?`,
      `How do I use ${card.title} step-by-step?`,
      `What mistakes should I avoid here?`,
    ]).slice(0, 3),
  };
}

// Unified single source of truth from OMNIRELAY_MASTER_KNOWLEDGE plus compatibility aliases
export const OMNIRELAY_KNOWLEDGE: GuideContext[] = [
  ...OMNIRELAY_MASTER_KNOWLEDGE.map(cardToGuideContext),
  {
    id: "onboarding_setup",
    title: "Clinic Onboarding & Plivo / Exotel Voice Activation",
    paths: ["/onboarding", "/login", "/pricing"],
    keywords: [
      "onboarding",
      "csv",
      "excel",
      "30 doctors",
      "did",
      "assigned did",
      "plivo",
      "exotel",
      "call forwarding",
      "autopay",
      "trial",
      "mandate",
      "upi",
      "whatsapp",
    ],
    overview:
      "The SynthyCon floating onboarding wizard configures your plan, clinic details, bulk OPD doctor roster (CSV/Excel or 1-by-1), multi-select patient payments (UPI / Pay at Clinic / Gateway), Maya Voice AI, and WhatsApp Cloud before final card/UPI mandate verification.",
    why: "Setting up your entire clinic first ensures everything is 100% operational immediately after activation with zero post-onboarding hunting through settings.",
    use: [
      "Bulk Doctors: Click Sample CSV or Sample Excel in Step 3 to format up to 35 chambers & 200 doctors at once.",
      "Patient Pay: Enable Direct Clinic UPI + Pay at Clinic together (multi-select) so patients can pick either option.",
      "Voice AI Call Forwarding (Plivo 08031008500): Forward your existing clinic mobile/landline to SynthyCon's Plivo line 08031008500 — dial *401*08031008500 (or *401*8031008500 on Jio) or **61*08031008500# (Airtel/Vi). Enter the forwarding SIM number in 'Clinic Number Forwarding to AI' so Maya routes calls cleanly to your clinic.",
      "Trial Mandate: 7-day trials authorize only a ₹1 refundable UPI AutoPay or Card verification today; ₹0 plan fee is charged for 7 days and you can cancel free in 1 click inside Plans & Billing.",
    ],
    examples: [
      "Ask: 'How does call forwarding work with Plivo vs Exotel?'",
      "Ask: 'Can I enable both Direct UPI and Pay at Clinic?'",
    ],
    mistakes: [
      "Forwarding an Indian SIM to an outbound-only international number — always use an Indian inbound DID (Exotel 080 / Plivo India DID) linked to the voice server.",
    ],
    suggestions: [
      "What does Assigned DID mean & how do I forward calls to 08031008500?",
      "How does the 7-day trial ₹1 verification & free cancel work?",
      "How do I upload 30 doctors via CSV/Excel cleanly?",
    ],
  },
  {
    id: "notifications",
    title: "Notifications and daily attention",
    paths: [],
    keywords: ["notification", "bell", "unread", "mobile alert", "push notification", "critical alert"],
    overview:
      "The notification bell is the quick alert inbox, while Action Centre and Quick Actions hold the operational workflows.",
    why: "Visible alerts route staff directly to pending approvals or exceptions without exposing PHI on lock screens.",
    use: [
      "Open the Bell icon to inspect unread alerts and jump straight to the underlying record.",
      "Enable mobile PWA lock-screen alerts only on trusted clinic devices.",
    ],
    examples: [
      "A new Voice or WhatsApp booking increments the header Bell badge immediately.",
    ],
    mistakes: [
      "Assuming reading a notification resolves the underlying exception.",
    ],
    suggestions: [
      "What does the notification bell show?",
      "How do I enable mobile lock-screen alerts?",
      "Why did an alert link to Action Centre?",
    ].slice(0, 3),
    quickAction: { label: "Open Action Centre", href: "/app/action-centre" },
  },
  {
    id: "guided-start",
    title: "Safe first-time clinic setup",
    paths: [],
    keywords: ["first time", "getting started", "setup order", "onboarding", "new clinic"],
    overview:
      "Configure Business Setup (branches, Maps links, chambers, services, doctors, schedules), Team roles, WhatsApp templates, synthetic testing, and Go-live readiness (named pilot owner, rollback owner, planned pilot start date) before taking live clinic traffic.",
    why: "Prevents public links or automated reminders from exposing incomplete schedules or unverified templates.",
    use: [
      "Finish Business Setup (/app/settings) before publishing your booking link.",
      "Connect Meta Embedded Signup and confirm template readiness in Integrations (/app/integrations).",
      "Keep Go-Live Readiness on HOLD until a synthetic booking & delivery test succeeds.",
    ],
    examples: [
      "A new clinic configures named doctors and split morning/evening sessions first, then verifies 1 synthetic WhatsApp confirmation before switching HOLD to GO.",
    ],
    mistakes: [
      "Treating a planned pilot start date as automatic permission to blast patient traffic.",
    ],
    suggestions: [
      "What order should a new clinic set up first?",
      "How do I test booking safely?",
      "What must be verified before GO on pilot day?",
    ].slice(0, 3),
    quickAction: { label: "Open Go-Live Readiness", href: "/app/readiness" },
  },
  {
    id: "guide-boundaries",
    title: "Guide safety and answer boundaries",
    paths: [],
    keywords: ["guide privacy", "guide access", "what can guide access", "safe answer", "phi"],
    overview:
      "Synthycon Guide uses only the verified product catalogue and never accesses workspace records, patient identities, phone numbers, messages, or secrets.",
    why: "Keeping product guidance isolated from tenant database rows protects patient privacy cleanly.",
    use: [
      "Ask anything about product features, workflows, templates, billing, or troubleshooting.",
      "Open protected workspaces like Action Centre or Quick Actions to work with real clinic records.",
    ],
    examples: [
      "Asking Guide about Missed Call Recovery explains the exact pipeline and buttons without reading your call logs.",
    ],
    mistakes: [
      "Pasting patient names, phone numbers, lab results, passwords, or API tokens into Guide.",
    ],
    suggestions: [
      "What can Synthycon Guide access?",
      "How is Guide different from Admin Agent?",
      "How do I raise a support ticket?",
    ].slice(0, 3),
  },
];

const fallback: GuideContext = {
  id: "workspace",
  title: "Synthycon workspace",
  paths: [],
  keywords: [],
  overview:
    "Synthycon Guide explains verified Synthycon CRM, Voice AI, WhatsApp, and Patient Care Pass capabilities without reading tenant or patient data.",
  why: "Keeps instant how-to answers completely separate from clinic PHI and live records.",
  use: [
    "Ask about any Synthycon screen, automated workflow, pricing tier, or error message.",
    "Use Quick Actions or Action Centre for live daily clinic execution.",
  ],
  examples: [
    "Ask 'How do I notify patients if I am running 30 minutes late?' to get the exact Quick Actions walkthrough.",
  ],
  mistakes: [
    "Entering patient, payment, or secret data into Guide.",
  ],
  suggestions: [
    "What should I check first each day?",
    "How do Quick Actions sync with Voice AI?",
    "How do Meta templates & 24h windows work?",
  ].slice(0, 3),
};

function normalizedPath(pathname: string) {
  if (pathname.startsWith("/app/prescriptions/")) return "/app/prescriptions/:id";
  if (pathname.startsWith("/book/")) return "/book";
  return pathname.split("?")[0];
}

export function guideContextForPath(pathname: string): GuideContext {
  const clean = normalizedPath(pathname);
  const exactMatches = OMNIRELAY_KNOWLEDGE.filter((item) => item.paths.includes(clean));
  if (exactMatches.length === 0) return fallback;
  if (exactMatches.length === 1) return exactMatches[0];

  // Combine multi-card suggestions cleanly so pages like /app, /app/agents, /app/appointments show richer starter prompts
  const primary = exactMatches[0];
  const combinedSuggestions: string[] = [];
  for (const card of exactMatches) {
    for (const s of card.suggestions) {
      if (!combinedSuggestions.includes(s)) combinedSuggestions.push(s);
    }
  }
  return {
    ...primary,
    suggestions: combinedSuggestions.slice(0, 4),
  };
}

function scoreGuideContext(article: GuideContext, text: string, cleanPath: string): number {
  const masterMatch = OMNIRELAY_MASTER_KNOWLEDGE.find((c) => c.id === article.id);
  if (masterMatch) {
    return scoreKnowledgeCard(masterMatch, text, cleanPath);
  }
  const haystack = text.toLowerCase();
  let score = article.paths.includes(cleanPath) ? 10 : 0;
  for (const keyword of [...article.keywords, ...(article.aliases ?? [])]) {
    if (haystack.includes(keyword.toLowerCase())) {
      score += keyword.includes(" ") ? 10 : 4;
    }
  }
  return score;
}

export function guideContextForConversation(
  pathname: string,
  question: string,
  history: ChatTurn[] = []
) {
  const clean = normalizedPath(pathname);
  const primary = guideContextForPath(clean);
  const conversation = [
    question,
    ...history.slice(-4).map((item) => item.text ?? ""),
  ]
    .join(" ")
    .toLowerCase();

  const pathPeers = OMNIRELAY_KNOWLEDGE.filter(
    (article) => article.id !== primary.id && article.paths.includes(clean)
  );

  const scoredMatches = OMNIRELAY_KNOWLEDGE.filter(
    (article) => article.id !== primary.id && !article.paths.includes(clean)
  )
    .map((article) => ({ article, score: scoreGuideContext(article, conversation, clean) }))
    .filter((item) => item.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((item) => item.article);

  const related = [...pathPeers, ...scoredMatches].slice(0, 6);
  return { primary, related };
}

const COMPACT_PLATFORM_MAP = `COMPLETE SYNTHYCON FEATURE & ROUTE MAP:
- /app (Overview): 5-min daily clinic pulse, Bell notifications, PWA install & lock-screen alerts.
- /app/quick-actions (Quick actions): Single-Owner vs Multi-Specialty OPD; 9 actions (OPD delay, Emergency leave, Extra waitlist slots, Substitute doctor, Clinic closure, Health camp, Walk-in conflict-free token, Live queue nudge, Care Pass catch-up); 2-step preview + manual callback list + live Voice AI sync.
- /app/action-centre (Action centre): Priority approval queue for Admin Agent, Growth Officer, WhatsApp bookings, waitlist offers, missed-call recovery, and claimed exceptions.
- /app/appointments (Appointments): Calendar locking (anti-overlap), Today Reception Board, Check-in/Complete/No-show, Continued Care.
- /app/clinic-operations (Clinic operations) & /app/my-chambers (Visiting Doctor isolated chambers): Split morning/evening shifts, departments, doctor daily roster WhatsApp summary.
- /app/vaccines (Vaccines & Camps): Pediatric IAP/UIP & Maternal schedules, QR vaccine certificates, Cold-Chain expiry lots, Camp CSV upload.
- /app/conversations (Conversations) & /app/booking-concierge (Concierge): 24h free window vs approved Meta templates, QR/wa.me booking, Doctor Directory PDF, Maps links, Pay at Clinic vs Razorpay UPI/Deposit.
- /app/contacts (Contacts) & /app/care-plans (Care plans) & /app/prescriptions/:id: Patient 360, consent registry, 5D/10D/15D/30D Follow-Up Desk, 2-Page Digital Rx (salt/allergy warnings), Audio MoM Scribe, Patient Care Pass v3 & Blood Report OCR Watchlist + Personal AI Voice Adherence calls (₹3.99 -> ₹2.85/min, ₹0 unanswered).
- /app/automations (Care reminders) & /app/campaigns (Campaigns): Flow Builder (24h/2h reminders, bounded 3x retry), CSV broadcast + poster/PDF flyers.
- /app/agents (AI agents): Admin Agent (pre-OPD watchdog + 08:00 AM digest), Growth Officer (Day 14/30/90/180 retention, repeat labs), Myna Voice AI (Maya: English, Hindi, Hinglish, Bengali/Banglish), Missed Call Recovery.
- /app/reviews (Reviews, GEO & AEO): Google review sync, Zero-PHI draft replies, Weekly GEO/AEO Radar checks.
- /app/reports & /app/analytics: Weekly/Monthly/Quarterly executive summaries + WhatsApp copy, conversion & no-show analytics.
- /app/knowledge & /app/integrations & /app/settings & /app/readiness & /app/operations & /app/activity & /app/team: Clinic FAQ RAG training, Meta Embedded Signup / Coexistence / Template Sync, Google Maps links & shifts, Go-Live HOLD/GO gate, dead-letter retries, audit logs.
- /app/billing & /pricing: 7-day trial; Clinic Core ₹999/mo ($12), Voice Flex PAYG ₹1,499/mo ($18 + ₹6.50->₹5.49/m), Voice Starter ₹2,999/mo ($35, 150m), Pro Growth ₹4,999/mo ($59, 300m, Full Scribe + Admin/Growth Agents + Reviews), Hospital OS ₹14,999/mo ($179, 1000m), 0% Meta API markup, WABA Calc.`;

function articlePrompt(label: string, article: GuideContext) {
  const parts = [
    `${label}: ${article.title}`,
    `WHAT IT IS: ${article.overview}`,
    `WHY IT MATTERS: ${article.why}`,
    "HOW TO USE IT:",
    ...article.use.map((item) => `- ${item}`),
    "CONCRETE SYNTHYCON EXAMPLES:",
    ...article.examples.map((item) => `- ${item}`),
    "WATCH OUT:",
    ...article.mistakes.map((item) => `- ${item}`),
  ];
  if (article.troubleshooting?.length) {
    parts.push(
      "TROUBLESHOOTING:",
      ...article.troubleshooting.map(
        (t) => `- Symptom: ${t.symptom} | Cause: ${t.cause} | Fix: ${t.fix}`
      )
    );
  }
  if (article.quickAction) {
    parts.push(`DEEP LINK: [[GO:${article.quickAction.label}|${article.quickAction.href}]]`);
  }
  return parts.join("\n");
}

export function guideSystemPrompt(primary: GuideContext, related: GuideContext[] = []) {
  const extra = related.length
    ? "\n\nRELATED VERIFIED FEATURES:\n" +
      related.map((article) => articlePrompt("RELATED FEATURE", article)).join("\n\n")
    : "";

  return (
    `You are Synthycon Guide, a practical CTO-style product advisor inside Synthycon (verified product catalogue reviewed on ${guideKnowledgeStatus.reviewedOn}). You are informational only: never claim to access live database rows, tenant records, patient phones, diagnoses, messages, passwords, or payment secrets, and never give medical diagnoses, dosages, legal, or financial guarantees.\n\n` +
    `Answer the user's direct question cleanly first. Use conversation history for follow-ups. For vague follow-ups like 'give me an example', anchor to the latest discussed feature using CONCRETE SYNTHYCON EXAMPLES below. Never substitute a generic online-booking story. Do not invent routes, prices, or integrations outside the verified catalogue. If completely outside verified scope, say exactly: "I don't have verified Synthycon guidance for that. Please contact Synthycon support."\n\n` +
    `Adaptive Length & Clean Plain-Text Structure (do NOT use Markdown symbols like # or *):\n` +
    `- For simple "where/what" questions, keep it crisp (100-150 words).\n` +
    `- For end-to-end workflows, multi-feature setups, comparisons, or troubleshooting, give a thorough step-by-step walkthrough (up to ~340 words).\n` +
    `Format:\n` +
    `Direct answer: ...\n` +
    `Why it matters: ...\n` +
    `What to do now:\n1. ...\n2. ...\n` +
    `Watch out: ...\n` +
    `Optionally end with up to 2 relevant clickable navigation tags using the exact DEEP LINK syntax [[GO:Button Label|/app/route]] from the verified cards so the user can jump straight there.\n\n` +
    `${COMPACT_PLATFORM_MAP}\n\n` +
    articlePrompt("CURRENT PAGE", primary) +
    extra
  );
}
