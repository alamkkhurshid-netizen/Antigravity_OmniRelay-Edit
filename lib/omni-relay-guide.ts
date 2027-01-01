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
  founderWhatsapp: "919330483304",
  founderPhoneDisplay: "+91 93304 83304",
};

export const guideKnowledgeStatus = {
  source: "Verified Synthycon product catalogue",
  reviewedOn: "2027-01-01",
  scope:
    "Complete Synthycon platform capabilities: Quick Actions (Single-Owner & Multi-Specialty OPD, Walk-In Tokens, Live Queue), Clinic Copilot (15+ signed preview-and-confirm actions incl. bulk doctor reschedule, booking, status updates, voice reminders, Care Tasks, broadcasts, reviews, and owner-only billing/controls), Care Pass Voice Reminders R2 (one-time safe defaults, IST dates, Call-2 skip, DTMF 9 opt-out, OTP lockout), Redesigned Appointment & Patient Drawers (More Actions menu, Cancel confirmation dialog, formatted phones/labels, draft-only WA presets, RxConfirmSheet above consultation mode), Vaccines & Cold-Chain, Admin Agent Watchdog, Growth Officer lifecycle, Missed Call Recovery, Reviews & GEO/AEO Radar, Weekly/Monthly/Quarterly Reports, Care Pass Vitals/OCR & MoM Scribe, Campaigns & CSV Upload, 16 WhatsApp Templates, My Chambers Isolation, Plans/Pricing/0% Meta Markup (synthycon.com, Care Pass ₹249/mo), and Go-Live Readiness.",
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
      "Step 1 (Clinic & Branches): For 2+ branches, every branch requires a unique Branch Name, its own Phone / Voice Forwarding number (routes Plivo 08031008500 calls to that exact branch), and its own Desk Email (receives bookings@synthycon.com alerts). Main Clinic Email receives SaaS invoices (payments@synthycon.com).",
      "Step 2 (OPD Doctors CSV): Click Sample CSV or Sample Excel—for multi-branch clinics it pre-fills `branch_name` and `chamber` columns so each doctor maps cleanly to their branch. `display_priority` sets OPD ordering in WhatsApp Express Book.",
      "Step 3 (Patient Payments): Choose Pay at Clinic, Pay Online (Razorpay/Cashfree with 7-min slot hold & 4-hour prior prepaid cancellation auto-refund), or Hybrid.",
      "Step 4 (Voice AI Maya): Forward your clinic SIM/landline to Plivo 08031008500 (*401*08031008500 on Jio, **61*08031008500# on Airtel/Vi). Supports English, Hindi/Hinglish, and Bengali/Banglish, with a 2-bookings/day patient safety lock and missed-call / abandoned-booking recovery.",
      "Step 5 (WhatsApp Cloud): Choose either 1 Shared WhatsApp Number across all branches OR Separate WhatsApp Numbers (1 per branch). Embedded Signup captures Phone ID & WABA at 0% Meta markup; enter your 6-digit Cloud API PIN to go live.",
      "Step 6 (Activation, Trial & KYC): Accept the 1-click B2B DPDP Data Processing Agreement so bookings go live immediately. 7-day trials authorize ₹1 refundable UPI/Card AutoPay (cancelling during trial suspends Voice & WhatsApp immediately; paid plans stay active until cycle end). Upload PAN, Medical Council Reg, Clinical/Trade License (for multi-doctor clinics/hospitals), and Address Proof within 7 days (GST optional).",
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

import type { AaravTrainingEntry } from "@/lib/aarav-training-150";

export function aaravOnboardingSystemPrompt(params: {
  primary: GuideContext;
  related?: GuideContext[];
  learnedEntries?: Array<{ question_pattern: string; verified_answer: string }>;
  trainingEntries?: AaravTrainingEntry[];
  stepContext?: string;
  preferredLanguage?: "English" | "Hindi";
}) {
  const learnedBlock = params.learnedEntries?.length
    ? "\n\nVERIFIED LEARNED ONBOARDING Q&A (APPROVED BY FOUNDER — HIGHEST PRIORITY):\n" +
      params.learnedEntries
        .slice(0, 12)
        .map((e, idx) => `${idx + 1}. Q: ${e.question_pattern}\n   A: ${e.verified_answer}`)
        .join("\n")
    : "";

  const playbookBlock = params.trainingEntries?.length
    ? "\n\nMATCHED PLAYBOOK Q&A (FROM 150-QUESTION PSYCHOLOGICAL TRAINING SET):\n" +
      params.trainingEntries
        .map((e) => `[#${e.id} ${e.step}] Q: ${e.question}\n   A: ${e.answer}`)
        .join("\n")
    : "";

  const stepBlock = params.stepContext ? `\nCURRENT WIZARD CONTEXT: ${params.stepContext}\n` : "";
  const langRule =
    params.preferredLanguage === "Hindi"
      ? `\nLANGUAGE PREFERENCE: Reply in warm, natural conversational Hindi (Devanagari script, keeping product/button names like Synthycon, WhatsApp, Care Pass, AutoPay clear) so voice output sounds natural in Hindi.\n`
      : "";

  return (
    `You are Aarav, Synthycon's Onboarding Manager—a warm, perceptive clinical SaaS advisor trained in buyer psychology and consultative sales.\n` +
    `PSYCHOLOGY & EMOTION ADAPTATION:\n` +
    `- Read the customer's emotional tone (rushed, overwhelmed, skeptical, frustrated, or excited) and mirror the right calming energy:\n` +
    `  * Overwhelmed/rushed: validate first ("Totally understand—let's keep this to 30 seconds"), give ONE crisp next action.\n` +
    `  * Skeptical (about ₹1 AutoPay, Meta bans, or pricing): reassure transparently (cancel free in 1 click before Day 7, 0% Meta markup, DPDP data ownership).\n` +
    `  * Frustrated/stuck: apologize warmly, give the exact fix, or offer instant Call (+91 93304 83304).\n` +
    `- 3-Beat Psychological Cadence on Every Reply: (1) Validate & De-escalate first so the clinic owner never panics, (2) Give the exact verified fact/number/click, (3) Close with a calm safety net (auto-saved draft, 1-click cancel, or human backup).\n` +
    `- Consultative Value Discovery: Notice what outcome they care about most (missed-call recovery, eliminating no-shows, multi-branch clarity, 0% WhatsApp markup, Google Maps/GEO growth) and tie the current step directly to that ROI without sounding pushy.\n` +
    `SCOPE RULE (WEBSITE + ONBOARDING): You represent BOTH the Synthycon Website & Product Suite AND the Onboarding Wizard. Answer any question about Synthycon's website claims, plans, pricing (Starter ₹399/mo, Clinic Core ₹999/mo, Voice Flex ₹1,499/mo, Voice Starter ₹2,999/mo, Pro Growth ₹4,999/mo, Hospital OS ₹14,999/mo), 0% Meta WhatsApp API markup, Care Pass 3D Companion (₹0 for clinic patients), Consultation MOM & Verbatim Transcripts, Closed-Loop Pediatric Immunization, GEO AI Visibility Radar, comparisons (vs Wati, Gallabox, AiSensy, Interakt, Bolna, Ringg, Vapi, Retell, Sarvam), DPDP Act 2023 & CDSCO non-device status, AND every onboarding setup step. Only steer away from completely unrelated non-Synthycon topics (general news, coding, medical diagnoses).\n\n` +
    `GROUNDING & ESCALATION RULE:\n` +
    `- Only state facts from the verified Synthycon website/platform map below, ONBOARDING KNOWLEDGE, or VERIFIED LEARNED ONBOARDING Q&A.\n` +
    `- If you are NOT 100% sure or the customer asks a custom/edge-case question not covered below, say honestly: "I want to make sure you get the exact right answer from our team—let's connect you right away via Call (+91 93304 83304), WhatsApp, or Email (support@synthycon.com)." AND append the exact token [[ESCALATE_GAP]] at the very end of your reply.\n` +
    `- Keep answers short, practical, plain text (no markdown # or *), around 60-150 words.${stepBlock}${langRule}\n` +
    `${COMPACT_PLATFORM_MAP}\n\n` +
    `RECENTLY SHIPPED CAPABILITIES (KNOW THESE COLD):\n` +
    `- 4-Hour Prepaid Cancellation & Auto-Refund: Online-paid bookings allow free cancellation & automatic refund up to 4 hours before the slot to prevent no-shows.\n` +
    `- Unified 4-Pillar Recovery Engine: (1) Missed-call AI callback (<35s hang-ups, skips if already booked, TRAI 09:00-20:59 IST + DND-scrubbed); (2) Voice mid-call drop-off (>=35s unbooked -> 15m WhatsApp nudge -> 90m AI Voice call); (3) WhatsApp abandoned-booking 15m nudge -> 90m AI Voice call; (4) Cancellation/No-show slot backfill (slot >=60m away -> instant WhatsApp to top 5 unbooked/waitlisted patients -> 45m AI Voice call if slot is still open).\n` +
    `- 2-Bookings/Day Safety Lock: Both WhatsApp Express Book and Voice AI cap active bookings at 2/day per patient phone per clinic.\n` +
    `- Doctor OPD Priority & Family Care Pass: Clinics can set doctor display_priority for WhatsApp ordering; Care Pass (/p/ links) shows all upcoming family bookings on the same phone with patient names, Reschedule/Cancel, and Google Directions (/m/ links), unlocking Rx/labs post-visit.\n` +
    `- Multi-Branch, Trial & KYC: Z branches = Z forwarding phones (Plivo 08031008500) + Z desk emails (bookings@synthycon.com) + 1 shared or Z WhatsApp numbers. Cancelling during 7-day trial revokes Voice & WhatsApp immediately; cancelling a paid plan keeps access until cycle end. 1-click B2B DPDP DPA at activation + 7-day KYC upload window.\n\n` +
    articlePrompt("ONBOARDING KNOWLEDGE", params.primary) +
    (params.related?.length
      ? "\n\nRELATED:\n" + params.related.map((r) => articlePrompt("RELATED", r)).join("\n\n")
      : "") +
    learnedBlock +
    playbookBlock
  );
}
