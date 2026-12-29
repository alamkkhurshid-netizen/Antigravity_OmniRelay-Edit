export type AaravTrainingEntry = {
  id: number;
  step: "identity" | "doctors" | "whatsapp" | "voice" | "billing" | "kyc" | "website";
  keywords: string[];
  question: string;
  answer: string;
};

/**
 * 150 practical, psychologically-driven onboarding & product Q&As for Aarav.
 * Every answer follows: Validate/De-escalate -> Exact Fact -> Confidence Safety Net.
 * Retrieved dynamically (top 8 matches per turn) so prompt token cost stays ultra-low.
 */
export const AARAV_TRAINING_PLAYBOOK: AaravTrainingEntry[] = [
  // === STEP 1: IDENTITY, BRANCHES, PHONE & EMAIL (1-25) ===
  {
    id: 1,
    step: "identity",
    keywords: ["solo", "multi-doctor", "diagnostic", "lab", "choose", "structure", "difference"],
    question: "Should I select Solo Doctor, Multi-Doctor, or Diagnostic/Lab?",
    answer: "Easy choice—pick based on how patients book today, and you can change it anytime without losing data. Solo Doctor fits a single practitioner, Multi-Doctor fits 2–50 OPD doctors sharing a clinic, and Diagnostic/Lab is for scan/pathology centers. Pick what matches your main desk right now and move forward with confidence.",
  },
  {
    id: 2,
    step: "identity",
    keywords: ["change", "practice structure", "later", "mistake", "wrong"],
    question: "What if I pick the wrong practice structure or need to add doctors later?",
    answer: "No stress at all—nothing is locked permanently. You can add doctors, chambers, or upgrade from Solo to Multi-Doctor later inside Clinic Operations without redoing onboarding.",
  },
  {
    id: 3,
    step: "identity",
    keywords: ["multi-branch", "multiple", "branches", "locations", "clinic 1", "clinic 2", "2 clinics"],
    question: "We have 2 or more clinic branches. How does Synthycon keep them separate?",
    answer: "We built multi-branch clarity right into Step 1 so patients never land at the wrong chamber. Each branch gets its own label, address, dedicated forwarding phone number, and desk email—while still letting you manage everything from one clean dashboard.",
  },
  {
    id: 4,
    step: "identity",
    keywords: ["phone", "branch", "required", "forwarding", "number", "same number"],
    question: "Why does each branch require its own Clinic Phone number?",
    answer: "Great question—it protects your patients from confusion. When a patient calls Branch 1 vs Branch 2 and it forwards to Maya (our Voice AI), Maya instantly identifies which branch they called and routes bookings, confirmations, and directions strictly to that branch.",
  },
  {
    id: 5,
    step: "identity",
    keywords: ["desk email", "branch email", "separate email", "bookings@synthycon.com", "notification"],
    question: "Why do I need a separate Desk Email for each branch?",
    answer: "It keeps your reception desks calm and organized. Each branch's booking confirmations, cancellation alerts, and daily schedules go straight to that branch's own desk inbox from bookings@synthycon.com, so Branch 1 never has to filter Branch 2's emails.",
  },
  {
    id: 6,
    step: "identity",
    keywords: ["personal gmail", "no clinic email", "gmail", "email id"],
    question: "I don't have a custom domain email yet. Can I use Gmail for the desk email?",
    answer: "Absolutely—don't let domain setup slow you down. A clean clinic Gmail works perfectly today, and you can switch it to a custom clinic domain email anytime later in Settings.",
  },
  {
    id: 7,
    step: "identity",
    keywords: ["google maps", "map link", "optional", "directions", "g.page", "skip"],
    question: "Is the Google Maps link mandatory right now, or can I add it later?",
    answer: "It's completely optional during setup—no need to hunt for it if you're in a hurry. Adding it unlocks verified Google Maps directions (/m/ links) in WhatsApp confirmations and 5-star review sync, and you can paste it anytime later in Settings.",
  },
  {
    id: 8,
    step: "identity",
    keywords: ["maps error", "not configured", "direction", "broken", "gmap"],
    question: "What happens if a patient clicks Directions before I add the Google Maps link?",
    answer: "Good catch—we never send patients to a wrong pin. If the branch Maps link isn't saved yet, our system won't guess; just paste your exact Google Maps share URL in Branch Settings and all future /m/ direction links work immediately.",
  },
  {
    id: 9,
    step: "identity",
    keywords: ["brand name", "legal name", "display name", "clinic name"],
    question: "Should I enter our legal registered name or our popular clinic brand name?",
    answer: "Use the trade/brand name patients already know and see on your signboard (e.g., 'Cure Clinic'), because that's what appears on WhatsApp, Care Pass, and Voice greetings. Keep your legal name for your GST/KYC documents in Settings later.",
  },
  {
    id: 10,
    step: "identity",
    keywords: ["pin code", "pincode", "city", "state", "address"],
    question: "Why do you ask for full street address and PIN code on Step 1?",
    answer: "Two practical reasons: patients receive accurate landmark directions on WhatsApp after booking, and our local GEO/Google visibility tools use your exact city and PIN code to keep your clinic discoverable.",
  },
  {
    id: 11,
    step: "identity",
    keywords: ["call forwarding", "jio", "airtel", "vi", "bsnl", "08031008500", "lose calls"],
    question: "If I forward my clinic phone to 08031008500, will I lose normal calls or can I turn it off?",
    answer: "You stay 100% in control—nothing is permanent. You can forward only 'when busy/unanswered' or all calls to +91 8031008500, and deactivate it in one tap in your phone settings or carrier app anytime you want.",
  },
  {
    id: 12,
    step: "identity",
    keywords: ["landline", "reception phone", "mobile", "sim"],
    question: "Can we forward a clinic landline or reception mobile SIM?",
    answer: "Yes, both work! Most clinics forward their reception mobile (Jio/Airtel/Vi) using conditional forwarding (if busy or unanswered after 15 seconds), so your staff can pick up first and Maya catches every missed call automatically.",
  },
  {
    id: 13,
    step: "identity",
    keywords: ["how long", "onboarding time", "minutes", "fast", "pause", "save draft"],
    question: "How long does onboarding take, and will I lose progress if I close the browser?",
    answer: "Most clinics finish in 5–8 minutes, and your progress auto-saves on every step. Even if a patient walks in and you close the tab, your draft stays safe right where you left off.",
  },
  {
    id: 14,
    step: "identity",
    keywords: ["timings", "morning", "evening", "split shift", "hours"],
    question: "Our clinic runs split morning and evening shifts. Can Synthycon handle that?",
    answer: "Yes—split OPD shifts (like 9 AM–1 PM and 5 PM–9 PM) are built in natively. You can configure exact shift windows per branch and per doctor so no patient ever books during your afternoon break.",
  },
  {
    id: 15,
    step: "identity",
    keywords: ["holiday", "closed", "leave", "emergency closure"],
    question: "What if a doctor goes on sudden leave or the clinic closes for a festival?",
    answer: "You're covered in seconds. From Quick Actions in your dashboard, you can mark an Emergency Leave or Clinic Closure with a 2-step preview—Synthycon blocks new slots and notifies affected patients automatically.",
  },
  {
    id: 16,
    step: "identity",
    keywords: ["walk-in", "token", "queue", "offline patient"],
    question: "We get many walk-in patients without WhatsApp. Will online bookings clash with them?",
    answer: "Never—our calendar locking prevents double-booking. Reception can issue a conflict-free Walk-in Token in one click on the Today Reception Board, and live queue slots automatically adjust for WhatsApp and Voice callers.",
  },
  {
    id: 17,
    step: "identity",
    keywords: ["visiting doctor", "chamber", "multiple clinics", "isolated"],
    question: "I'm a visiting doctor practicing across 3 different clinics. Can I keep my chambers separate?",
    answer: "Yes, cleanly! Each chamber stays completely isolated with its own timings, fees, and patient roster under My Chambers, while you get one unified daily schedule view.",
  },
  {
    id: 18,
    step: "identity",
    keywords: ["team", "receptionist", "staff", "login", "access", "role"],
    question: "Can my receptionist and manager have their own logins without seeing billing or owner controls?",
    answer: "Yes—role-based access lets your front desk manage Today's Queue, Walk-ins, and Appointments while keeping owner billing, subscription, and analytics restricted to admins.",
  },
  {
    id: 19,
    step: "identity",
    keywords: ["website", "already have", "booking link", "qr"],
    question: "We already have a clinic website. Do we have to replace it?",
    answer: "Not at all! Keep your website and simply drop your Synthycon booking link or QR code onto your 'Book Appointment' button—patients get instant slot booking and Care Pass without rebuilding anything.",
  },
  {
    id: 20,
    step: "identity",
    keywords: ["hospital", "beds", "ipd", "opd", "department"],
    question: "Does Synthycon work for multi-specialty hospitals or only small clinics?",
    answer: "Both! Clinics run on Clinic Core / Pro Growth, and multi-department hospitals run on Hospital OS (₹14,999/mo, 1,000 voice mins) with department routing, multi-branch mapping, and 50+ doctor rosters.",
  },
  {
    id: 21,
    step: "identity",
    keywords: ["language", "english", "hindi", "bengali", "regional"],
    question: "My reception staff prefers Hindi or Bengali. Is the system easy for them?",
    answer: "Yes—the dashboard is clean, visual, and designed for busy front desks, while Maya (Voice AI) and WhatsApp speak English, Hindi, Hinglish, and Bengali/Banglish naturally with patients.",
  },
  {
    id: 22,
    step: "identity",
    keywords: ["support", "stuck", "help", "human", "call", "whatsapp"],
    question: "If I get stuck mid-way, can someone on your team help me live?",
    answer: "Always—you're never left alone with a form. Click Call (+91 93304 83304), WhatsApp, or Email support@synthycon.com right here, and our onboarding team will walk you through it live.",
  },
  {
    id: 23,
    step: "identity",
    keywords: ["manual", "voice", "mute", "turn off", "type"],
    question: "Do I have to use voice with Aarav, or can I type and fill the form manually?",
    answer: "100% your choice! The form works manually at all times even if you mute or pause me, and you can type or talk whenever you want quick guidance.",
  },
  {
    id: 24,
    step: "identity",
    keywords: ["slug", "booking link", "url", "custom link"],
    question: "What will our clinic's booking link look like?",
    answer: "Your clinic gets a clean, memorable Synthycon booking link and printable QR code generated automatically from your clinic name, ready for your Google Business Profile, Instagram bio, and reception standee.",
  },
  {
    id: 25,
    step: "identity",
    keywords: ["two branches", "same doctors", "shared doctor"],
    question: "What if the same doctor sits at Branch 1 in the morning and Branch 2 in the evening?",
    answer: "That works seamlessly—just list the doctor under both branches with their morning hours on Branch 1 and evening hours on Branch 2. Patients always see the right chamber for the right time.",
  },

  // === STEP 2: DOCTORS, OPD PRIORITY, FEES & CSV/EXCEL (26-50) ===
  {
    id: 26,
    step: "doctors",
    keywords: ["csv", "excel", "xlsx", "upload", "template", "sample"],
    question: "I'm not tech-savvy with CSVs. How do I upload my doctors list?",
    answer: "Don't worry—you can download our 1-click sample sheet, or upload any existing Excel/CSV file you already have. We validate it safely and show you a clean preview by branch before saving.",
  },
  {
    id: 27,
    step: "doctors",
    keywords: ["manual add", "add one by one", "no csv", "few doctors"],
    question: "I only have 2 or 3 doctors. Do I have to use CSV upload?",
    answer: "Not at all! For 1–5 doctors, adding them one by one takes less than 60 seconds and is even faster than opening Excel.",
  },
  {
    id: 28,
    step: "doctors",
    keywords: ["csv error", "wrong column", "format", "fail", "messy"],
    question: "What if my CSV/Excel has formatting errors or extra columns?",
    answer: "Nothing breaks—our uploader checks each row safely, highlights only the rows that need a quick fix, and lets you preview branch counts before committing.",
  },
  {
    id: 29,
    step: "doctors",
    keywords: ["branch segregation", "chamber 1", "chamber 2", "which branch"],
    question: "In a multi-branch CSV upload, how do I assign doctors to Branch 1 vs Branch 2?",
    answer: "Just include the branch/chamber label column in your sheet. Our uploader automatically groups and previews the exact doctor count per branch (e.g., Branch 1: 8 doctors, Branch 2: 5 doctors) so you can verify at a glance.",
  },
  {
    id: 30,
    step: "doctors",
    keywords: ["priority", "display_priority", "promote", "big doctor", "full", "overflow"],
    question: "One senior doctor is always full—can we prioritize another doctor so we don't lose patients?",
    answer: "Yes! That's our Doctor OPD Priority feature. Set a higher display_priority on the doctor you want to promote, and WhatsApp Express Book shows them first so patients book an available specialist instead of dropping off.",
  },
  {
    id: 31,
    step: "doctors",
    keywords: ["fee", "consultation fee", "price", "different fee", "service"],
    question: "Can different doctors or different branches have different consultation fees?",
    answer: "Yes—consultation fees are mapped per doctor and per branch/chamber assignment, so a senior consultant can have ₹800 at Main Clinic and ₹600 at Satellite Clinic cleanly.",
  },
  {
    id: 32,
    step: "doctors",
    keywords: ["pay at clinic", "cash", "online payment", "razorpay", "upi", "prepaid"],
    question: "Do patients have to pay online, or can they still pay cash/UPI at the clinic?",
    answer: "You choose per clinic! Pay at Clinic works out of the box with zero payment gateway needed—and if you enable Razorpay UPI/Deposit later, patients can prepay to slash no-shows even further.",
  },
  {
    id: 33,
    step: "doctors",
    keywords: ["4 hour", "4-hour", "refund", "cancel", "prepaid", "auto refund"],
    question: "What happens if a patient prepays online and then needs to cancel?",
    answer: "Our 4-Hour Prepaid Cancellation & Auto-Refund rule protects both sides fairly: if a patient cancels at least 4 hours before the slot, their prepaid amount is refunded automatically and the freed slot is offered to waitlisted patients.",
  },
  {
    id: 34,
    step: "doctors",
    keywords: ["slot duration", "10 min", "15 min", "20 min", "30 min", "tokens"],
    question: "Can we set different slot durations like 10 mins for GP and 20 mins for specialists?",
    answer: "Yes—every doctor or service can have its own slot duration (10, 15, 20, 30+ mins) so your waiting room stays smooth and predictable.",
  },
  {
    id: 35,
    step: "doctors",
    keywords: ["doctor email", "confirmation", "notify doctor", "email"],
    question: "Why should we include each doctor's email address in the roster?",
    answer: "Including the doctor's email lets them receive clean daily OPD roster summaries and instant booking notifications when patients schedule with them.",
  },
  {
    id: 36,
    step: "doctors",
    keywords: ["specialty", "qualification", "mbbs", "md", "cardiologist", "pediatrician"],
    question: "How does entering doctor specialties help WhatsApp and Voice bookings?",
    answer: "When a patient says 'I need a child specialist' or 'heart doctor', both Maya (Voice AI) and WhatsApp match the specialty automatically and present the right doctors without your staff intervening.",
  },
  {
    id: 37,
    step: "doctors",
    keywords: ["2 bookings", "safety lock", "limit", "per day", "spam", "abuse"],
    question: "What stops someone from spam-booking 10 fake slots on WhatsApp or Voice?",
    answer: "We have a built-in 2-Bookings/Day Safety Lock per patient phone number per clinic across both WhatsApp and Voice AI—blocking spam bots while still allowing genuine family bookings.",
  },
  {
    id: 38,
    step: "doctors",
    keywords: ["family", "son", "wife", "father", "same number", "book for someone else"],
    question: "What if a parent books for their child and spouse using the same phone number?",
    answer: "Handled cleanly! Both bookings stay visible in the Family Care Pass under 'For: <Patient Name>', so the parent can view, reschedule, or cancel each family member's visit from one link.",
  },
  {
    id: 39,
    step: "doctors",
    keywords: ["no-show", "reduce", "how", "reminder"],
    question: "How does Synthycon actually reduce our daily no-shows?",
    answer: "Through a 3-layer safety net: automated 24h and 2h WhatsApp reminders, a 1-tap Reschedule/Cancel button on Care Pass, and instant Slot Backfill that fills cancelled slots from your waitlist automatically.",
  },
  {
    id: 40,
    step: "doctors",
    keywords: ["delay", "running late", "opd delay", "late"],
    question: "What if a doctor is stuck in traffic or surgery and OPD is delayed by 45 minutes?",
    answer: "One tap in Quick Actions ('OPD Delay') previews the exact patient list and notifies all upcoming patients with the updated ETA—no angry crowd at reception.",
  },
  {
    id: 41,
    step: "doctors",
    keywords: ["substitute", "another doctor", "cover", "replacement"],
    question: "Can we transfer a doctor's bookings to a substitute doctor if they fall sick?",
    answer: "Yes—Quick Actions includes 'Substitute Doctor' with a 2-step preview so patients are informed transparently before any shift happens.",
  },
  {
    id: 42,
    step: "doctors",
    keywords: ["extra slots", "waitlist", "full", "overflow"],
    question: "If a doctor agrees to see 5 extra patients today, how do we open those slots fast?",
    answer: "Use 'Extra Waitlist Slots' in Quick Actions—it opens those slots and immediately reaches out to patients who couldn't get a slot earlier.",
  },
  {
    id: 43,
    step: "doctors",
    keywords: ["vaccine", "pediatric", "immunization", "camp", "iap", "uip"],
    question: "We run a pediatric clinic / vaccination center. Are vaccine schedules supported?",
    answer: "Yes—closed-loop Pediatric (IAP/UIP) & Maternal vaccine schedules, QR vaccine certificates, Cold-Chain expiry lot tracking, and Health Camp CSV uploads are built right into /app/vaccines.",
  },
  {
    id: 44,
    step: "doctors",
    keywords: ["prescription", "rx", "digital rx", "scribe", "mom"],
    question: "Do doctors have to type long prescriptions?",
    answer: "No—Pro Growth includes Audio MoM Scribe and a clean 2-Page Digital Rx with automatic salt/allergy conflict warnings, saving doctors 3–4 minutes per consultation.",
  },
  {
    id: 45,
    step: "doctors",
    keywords: ["doctor directory", "pdf", "share list"],
    question: "Can patients browse all our doctors and timings on WhatsApp easily?",
    answer: "Yes—WhatsApp Concierge supports instant Doctor Directory PDFs and interactive slot menus so patients pick their doctor and time in under 30 seconds.",
  },
  {
    id: 46,
    step: "doctors",
    keywords: ["follow up", "5d", "10d", "15d", "30d", "recall"],
    question: "Does Synthycon remind patients when their 15-day or 30-day follow-up is due?",
    answer: "Yes—our Follow-Up Desk and Growth Officer automatically track 5D/10D/15D/30D/90D/180D follow-ups and repeat lab reminders without your staff chasing registers.",
  },
  {
    id: 47,
    step: "doctors",
    keywords: ["edit doctor", "change timings", "later"],
    question: "Can I edit a doctor's timings or fee after onboarding?",
    answer: "Yes, anytime in Clinic Operations—changes apply immediately to WhatsApp, Voice AI, and your web booking link.",
  },
  {
    id: 48,
    step: "doctors",
    keywords: ["buffer", "break", "lunch"],
    question: "Can we block lunch hours so patients can't book during doctor breaks?",
    answer: "Yes—configure morning and evening shift windows separately, leaving lunch hours completely unbookable.",
  },
  {
    id: 49,
    step: "doctors",
    keywords: ["reschedule", "patient change time"],
    question: "Can a patient reschedule their own slot without calling reception?",
    answer: "Yes—every confirmation links to their Care Pass where Reschedule and Cancel work in 2 taps, freeing your reception phone.",
  },
  {
    id: 50,
    step: "doctors",
    keywords: ["dental", "eye", "gynec", "derma", "physio", "specialty"],
    question: "Does this work for dental, eye, dermatology, or physiotherapy clinics too?",
    answer: "Yes—it's tailored for GP, Pediatric, Dental, Eye, Ortho, Derma, Gynec, Cardio, Physio, and Multi-Specialty clinics with specialty-specific flows.",
  },

  // === STEP 3: WHATSAPP CLOUD API, COEXISTENCE & CARE PASS (51-75) ===
  {
    id: 51,
    step: "whatsapp",
    keywords: ["lose chats", "existing whatsapp", "coexistence", "history", "mobile app"],
    question: "Will connecting WhatsApp API delete my existing WhatsApp Business chats on my phone?",
    answer: "You won't lose a single chat! With Meta WhatsApp Coexistence, you keep using your WhatsApp Business mobile app normally while Synthycon automates bookings and reminders in parallel on the official Cloud API.",
  },
  {
    id: 52,
    step: "whatsapp",
    keywords: ["1 shared", "separate whatsapp", "multi branch whatsapp", "z numbers"],
    question: "For 2+ branches, do we need separate WhatsApp numbers for each branch?",
    answer: "Your choice! One shared WhatsApp number can smoothly handle all branches (patients pick their branch in chat), OR if your branches have separate numbers, you can map each branch to its own WhatsApp number right in onboarding.",
  },
  {
    id: 53,
    step: "whatsapp",
    keywords: ["markup", "meta fee", "0%", "hidden charge", "wati", "aisensy", "gallabox", "interakt"],
    question: "How is Synthycon's WhatsApp pricing different from Wati, Gallabox, or AiSensy?",
    answer: "Zero middleman markup! Unlike tools that charge 15–30% markup on top of Meta's conversation fees, Synthycon charges 0% markup—you pay Meta's exact rate directly with full transparency.",
  },
  {
    id: 54,
    step: "whatsapp",
    keywords: ["24 hour", "free window", "service conversation", "cost"],
    question: "Do patient-initiated booking chats cost us Meta template fees?",
    answer: "Great news: when a patient messages you first to book, all replies inside the 24-hour customer service window are free from Meta template charges. Only proactive outbound templates (like reminders or backfill) use Meta utility rates.",
  },
  {
    id: 55,
    step: "whatsapp",
    keywords: ["ban", "blocked", "spam", "meta policy"],
    question: "We're scared of our clinic WhatsApp number getting banned. How do you prevent that?",
    answer: "We protect your number strictly: official Meta Cloud API, pre-approved utility templates, opt-in DPDP consent, and our 2/day booking safety lock. Plus, we guide you to never send unconsented promotional blasts.",
  },
  {
    id: 56,
    step: "whatsapp",
    keywords: ["display name", "meta", "facebook", "business manager", "embedded signup"],
    question: "What do I need ready for Meta WhatsApp Embedded Signup?",
    answer: "Just your Facebook login, your clinic's legal/trade name, and an active phone number (not currently registered on a personal WhatsApp—or ready for Coexistence). The popup takes ~2 minutes.",
  },
  {
    id: 57,
    step: "whatsapp",
    keywords: ["personal whatsapp", "number already used"],
    question: "Can I use my personal WhatsApp number for clinic automation?",
    answer: "We strongly recommend using a dedicated clinic number or WhatsApp Business number so personal family chats never mix with patient bookings.",
  },
  {
    id: 58,
    step: "whatsapp",
    keywords: ["template", "approval", "meta review", "how long"],
    question: "Do we have to write and submit WhatsApp templates to Meta ourselves?",
    answer: "No—Synthycon includes ready-to-sync booking, reminder, cancellation, and recovery templates that sync straight into your WABA.",
  },
  {
    id: 59,
    step: "whatsapp",
    keywords: ["care pass", "/p/", "link", "locked", "post visit"],
    question: "What is the Synthycon Care Pass link sent on WhatsApp?",
    answer: "Every confirmed patient gets a private /p/ Care Pass link on WhatsApp. Before the visit, it shows booking details, Maps directions, Reschedule/Cancel, and keeps Rx/Lab Vault safely locked; after consultation, Digital Rx, alarms, and Blood Report OCR unlock automatically.",
  },
  {
    id: 60,
    step: "whatsapp",
    keywords: ["otp", "open", "login", "patient app", "no download"],
    question: "Do patients have to download an app from the Play Store or App Store?",
    answer: "Zero friction—no app store download required! Care Pass opens instantly in their phone browser from WhatsApp and can be saved to their home screen in one tap as a PWA.",
  },
  {
    id: 61,
    step: "whatsapp",
    keywords: ["care pass cost", "patient pay", "₹0"],
    question: "Does the patient Care Pass cost anything extra per patient?",
    answer: "₹0 for your clinic's patients! Care Pass 3D Companion is included in your plan.",
  },
  {
    id: 62,
    step: "whatsapp",
    keywords: ["broadcast", "campaign", "health camp", "flyer", "poster"],
    question: "Can we send health camp or seasonal checkup updates on WhatsApp?",
    answer: "Yes—our Campaigns tool lets you send opt-in CSV broadcasts with auto-generated poster/PDF flyers using approved Meta templates.",
  },
  {
    id: 63,
    step: "whatsapp",
    keywords: ["test", "delay", "slow", "reply"],
    question: "How fast does WhatsApp Concierge reply to a patient?",
    answer: "Typically within 1–3 seconds, guiding the patient step-by-step from doctor selection to instant slot confirmation.",
  },
  {
    id: 64,
    step: "whatsapp",
    keywords: ["emoji", "tone", "polite", "language"],
    question: "Does WhatsApp Concierge sound robotic or rude to elderly patients?",
    answer: "Not at all—messages use warm, respectful phrasing, clean emojis, and simple numbered/button choices so even first-time smartphone users book effortlessly.",
  },
  {
    id: 65,
    step: "whatsapp",
    keywords: ["human takeover", "staff reply", "inbox", "conversations"],
    question: "What if a patient asks a complex question on WhatsApp that needs our receptionist?",
    answer: "Your staff can jump into /app/conversations anytime and reply directly from the unified inbox—AI steps back whenever a human takes over.",
  },
  {
    id: 66,
    step: "whatsapp",
    keywords: ["skip whatsapp", "later", "connect later"],
    question: "Can I finish onboarding now and connect WhatsApp later if my Meta Business Manager isn't ready?",
    answer: "Yes! Don't let Meta verification hold up your setup—you can complete onboarding, test your web booking link, and connect WhatsApp anytime from /app/integrations.",
  },
  {
    id: 67,
    step: "whatsapp",
    keywords: ["waba calc", "estimate", "calculator"],
    question: "How can I estimate my monthly Meta WhatsApp cost before launching?",
    answer: "Check the WABA Calc right in your Billing header—it estimates your exact Meta conversation cost based on your monthly patient volume with 0% Synthycon markup.",
  },
  {
    id: 68,
    step: "whatsapp",
    keywords: ["green tick", "verified badge", "blue tick"],
    question: "Can Synthycon help us get the Meta Verified badge on WhatsApp?",
    answer: "Yes—completing Business Verification with your KYC docs (GST/PAN/Address Proof) is the exact foundation Meta requires for verified display names and badge eligibility.",
  },
  {
    id: 69,
    step: "whatsapp",
    keywords: ["qr code", "standee", "desk"],
    question: "Can we print a QR code for our clinic reception desk?",
    answer: "Yes—you get a ready-to-print WhatsApp Express Book QR code so walk-in or waiting patients can scan and book follow-ups in seconds.",
  },
  {
    id: 70,
    step: "whatsapp",
    keywords: ["document upload", "patient lab", "ocr", "blood report"],
    question: "Can patients upload their blood reports on Care Pass?",
    answer: "Yes—once their visit is active, patients can upload lab reports for instant AI Blood Report OCR breakdown right inside Care Pass.",
  },
  {
    id: 71,
    step: "whatsapp",
    keywords: ["ai call", "adherence", "medicine alarm", "₹20", "₹3.99"],
    question: "What are the Personal AI Adherence calls inside Care Pass?",
    answer: "Post-visit, patients can opt into automated medicine/morning routine reminder calls (powered by our Care Pass AI engine, ₹0 if unanswered)—keeping treatment adherence high.",
  },
  {
    id: 72,
    step: "whatsapp",
    keywords: ["map", "location", "share location"],
    question: "Does WhatsApp confirmation include the clinic's Google Maps link?",
    answer: "Yes—every WhatsApp and email confirmation includes your branch's verified /m/ Google Maps link so patients arrive on time without calling for landmarks.",
  },
  {
    id: 73,
    step: "whatsapp",
    keywords: ["reschedule whatsapp", "cancel whatsapp"],
    question: "Can patients cancel or reschedule directly via WhatsApp or Care Pass?",
    answer: "Yes—both via Care Pass buttons and WhatsApp booking concierge, with instant slot release and backfill.",
  },
  {
    id: 74,
    step: "whatsapp",
    keywords: ["webhook", "app secret", "security"],
    question: "Is our WhatsApp webhook traffic secured against tampering?",
    answer: "Yes—all WhatsApp webhooks are HMAC-SHA256 signature-verified and tokens are encrypted in Supabase Vault.",
  },
  {
    id: 75,
    step: "whatsapp",
    keywords: ["two numbers", "whatsapp onboarding", "choose"],
    question: "During onboarding, how do I tell Synthycon I want 2 separate WhatsApp numbers for 2 clinics?",
    answer: "Right in the WhatsApp step, simply toggle from '1 Shared WhatsApp' to 'Separate WhatsApp Numbers'—you'll get clean per-branch connection slots immediately.",
  },

  // === STEP 4: VOICE AI (MAYA), CALL FORWARDING & RECOVERY ENGINE (76-100) ===
  {
    id: 76,
    step: "voice",
    keywords: ["robotic", "natural", "maya", "voice quality", "accent"],
    question: "Will Maya sound like a stiff robot and scare away older patients?",
    answer: "Not at all—Maya is tuned specifically for Indian healthcare callers in natural English, Hindi, Hinglish, and Bengali/Banglish, with warm pacing and instant barge-in handling if a patient interrupts.",
  },
  {
    id: 77,
    step: "voice",
    keywords: ["languages", "bengali", "hindi", "hinglish", "banglish", "english"],
    question: "Which languages does Maya speak on phone calls?",
    answer: "Maya handles English, Hindi, Hinglish, and Bengali/Banglish fluently—switching naturally to match whichever language the patient speaks.",
  },
  {
    id: 78,
    step: "voice",
    keywords: ["missed call", "<35s", "callback", "hang up", "recovery"],
    question: "How does Missed-Call Recovery work if a patient hangs up quickly?",
    answer: "If a call is missed or ends under 35 seconds without a booking, our Missed-Call Recovery engine checks if they already booked; if not, Maya automatically calls them back during TRAI hours (09:00–20:59 IST) to complete their appointment.",
  },
  {
    id: 79,
    step: "voice",
    keywords: ["drop off", ">=35s", "mid call", "abandoned", "15m", "90m"],
    question: "What if a patient talks to Maya for 40 seconds or starts on WhatsApp and drops off before confirming?",
    answer: "No lead slips away! For >=35s unbooked voice drop-offs or abandoned WhatsApp flows, Synthycon sends a polite WhatsApp nudge at 15 minutes, and if still unbooked, Maya places a gentle follow-up call at 90 minutes.",
  },
  {
    id: 80,
    step: "voice",
    keywords: ["slot backfill", "no show", "cancellation", "top 5", "45m", "60m"],
    question: "If someone cancels an appointment, how does Synthycon fill that empty slot?",
    answer: "Automatically! If the cancelled slot is at least 60 minutes away, Synthycon sends an instant WhatsApp alert to the top 5 matching waitlisted/unbooked patients—and if the slot is still open after 45 minutes, Maya calls to confirm a replacement.",
  },
  {
    id: 81,
    step: "voice",
    keywords: ["trai", "dnd", "night", "time", "spam call", "regulation"],
    question: "Will Maya accidentally call patients at midnight or violate TRAI DND rules?",
    answer: "Never—outbound recovery calls are strictly gated to TRAI compliant hours (09:00–20:59 IST) and DND-scrubbed, so your clinic stays 100% compliant and respectful.",
  },
  {
    id: 82,
    step: "voice",
    keywords: ["starter", "clinic core", "does it include voice", "no voice"],
    question: "Do Starter or Clinic Core plans include Voice AI?",
    answer: "Starter (₹399/mo) and Clinic Core (₹999/mo) focus on web/WhatsApp booking and clinic ops without outbound Voice AI. Voice AI starts at Voice Flex PAYG (₹1,499/mo), Voice Starter (₹2,999/mo, 150 mins), Pro Growth (₹4,999/mo, 300 mins), and Hospital OS (₹14,999/mo, 1,000 mins).",
  },
  {
    id: 83,
    step: "voice",
    keywords: ["bolna", "ringg", "vapi", "retell", "sarvam", "compare"],
    question: "How is Maya better than generic voice bots like Bolna, Ringg, Vapi, or Retell?",
    answer: "Generic voice bots only talk—they don't run your clinic. Maya is natively wired into your live OPD calendar locking, multi-branch routing, 2/day safety lock, Care Pass WhatsApp confirmations, and 4-pillar recovery engine out of the box.",
  },
  {
    id: 84,
    step: "voice",
    keywords: ["confirmation", "whatsapp after call", "email after call"],
    question: "After Maya books an appointment on a phone call, does the patient get a WhatsApp message?",
    answer: "Yes—immediately! As soon as Maya confirms the booking on the call, Synthycon dispatches the WhatsApp confirmation with their /p/ Care Pass link and /m/ Google Maps link, plus an email to your branch desk.",
  },
  {
    id: 85,
    step: "voice",
    keywords: ["emergency", "chest pain", "bleeding", "medical advice"],
    question: "What if a patient asks Maya for medical advice or describes an emergency?",
    answer: "Safety first: Maya never gives medical advice or dosages. For emergencies, she immediately advises visiting the nearest emergency room or calling emergency services and flags your clinic.",
  },
  {
    id: 86,
    step: "voice",
    keywords: ["minutes", "overage", "extra minutes", "cost per minute"],
    question: "What happens if our clinic uses all included monthly Voice minutes?",
    answer: "Calls never cut off mid-patient! Overage simply bills transparently at your plan's PAYG rate (starting at ₹6.50 -> ₹5.49/min on Voice Flex) and you can track live usage in Billing anytime.",
  },
  {
    id: 87,
    step: "voice",
    keywords: ["plivo", "number", "dedicated", "8031008500"],
    question: "Do we have to buy a separate telecom SIP trunk or Plivo account?",
    answer: "No—everything is pre-wired! You simply forward your existing clinic number to +91 8031008500 and Maya answers on your behalf right away.",
  },
  {
    id: 88,
    step: "voice",
    keywords: ["barge in", "interrupt", "patient speaks"],
    question: "What if a patient interrupts Maya while she's listing doctor timings?",
    answer: "Maya supports real-time barge-in—she stops speaking immediately, listens to what the patient said, and responds to their exact request.",
  },
  {
    id: 89,
    step: "voice",
    keywords: ["already booked", "duplicate callback"],
    question: "If a patient hangs up and immediately books on WhatsApp, will Maya still call them back?",
    answer: "Smart check built in: before placing any missed-call callback, our engine checks active appointments for that phone number and skips the call if they already booked.",
  },
  {
    id: 90,
    step: "voice",
    keywords: ["recording", "transcript", "listen", "audit"],
    question: "Can we see what Maya talked about with our patients?",
    answer: "Yes—call summaries, outcomes, and booking records appear cleanly in your Conversations & Action Centre so you always have full visibility.",
  },
  {
    id: 91,
    step: "voice",
    keywords: ["background noise", "traffic", "noisy"],
    question: "Patients often call from noisy streets or autos. Will Maya understand them?",
    answer: "Yes—our voice pipeline includes VAD/noise filtering tuned for Indian mobile networks and real-world clinic calls.",
  },
  {
    id: 92,
    step: "voice",
    keywords: ["custom greeting", "clinic name", "prompt"],
    question: "Does Maya greet callers with our actual clinic name?",
    answer: "Yes—Maya dynamically greets every caller with your exact branch name and doctor roster from Step 1 & Step 2.",
  },
  {
    id: 93,
    step: "voice",
    keywords: ["evening", "after hours", "night calls", "10 pm"],
    question: "If someone calls at 10 PM when reception is closed, can Maya still book tomorrow's OPD?",
    answer: "Yes! Inbound calls to Maya work 24/7—she books tomorrow's or this week's OPD slots while your team sleeps, so you wake up to a full schedule.",
  },
  {
    id: 94,
    step: "voice",
    keywords: ["reschedule call", "cancel call"],
    question: "Can patients also call Maya to check timings or clinic address?",
    answer: "Yes—Maya answers clinic address, branch timings, doctor availability, and consultation fee questions accurately from your live config.",
  },
  {
    id: 95,
    step: "voice",
    keywords: ["admin agent", "morning digest", "8 am", "08:00"],
    question: "What is the Admin Agent 08:00 AM digest?",
    answer: "Included on Pro Growth and Hospital OS, the Admin Agent reviews your upcoming day before OPD starts and sends a crisp 08:00 AM summary of bookings, gaps, and alerts.",
  },
  {
    id: 96,
    step: "voice",
    keywords: ["action centre", "approval", "override"],
    question: "Does AI make risky changes without our permission?",
    answer: "Never—sensitive actions and exceptions flow through your Action Centre priority approval queue, keeping your staff firmly in control.",
  },
  {
    id: 97,
    step: "voice",
    keywords: ["double booking", "simultaneous", "two calls"],
    question: "What if two patients call or message at the exact same second for the last 10:00 AM slot?",
    answer: "Our atomic calendar lock ensures only one patient confirms that 10:00 AM slot while the second is smoothly offered 10:15 AM—zero double-bookings.",
  },
  {
    id: 98,
    step: "voice",
    keywords: ["pause voice", "turn off voice", "holiday"],
    question: "Can we pause outbound recovery calls anytime?",
    answer: "Yes—recovery and voice controls can be toggled cleanly from your workspace settings without affecting your clinic's normal calendar.",
  },
  {
    id: 99,
    step: "voice",
    keywords: ["test call", "demo", "try maya"],
    question: "Can I test Maya myself right after finishing onboarding?",
    answer: "Yes! As soon as you finish activation and forward your test/clinic number to +91 8031008500, call it and experience Maya booking a real slot in under a minute.",
  },
  {
    id: 100,
    step: "voice",
    keywords: ["roi", "missed calls", "worth it", "revenue"],
    question: "We only miss 4–5 calls a day. Is Voice AI actually worth it?",
    answer: "Let's do quick math: 4 missed calls/day = ~120/month. Even if 30% convert at ₹500–₹700 OPD fee, that's ₹18,000–₹25,000+ recovered every month—paying for Pro Growth 4x over.",
  },

  // === STEP 5: TRIAL, ₹1 AUTOPAY, PRICING, CANCELLATION & BILLING (101-125) ===
  {
    id: 101,
    step: "billing",
    keywords: ["₹1", "1 rupee", "autopay", "upi", "mandate", "scam", "afraid"],
    question: "Why do I have to do a ₹1 UPI AutoPay / Card auth for a free 7-day trial?",
    answer: "Totally fair question—here is the honest reason: ₹1 only verifies your payment mandate so AI Voice & WhatsApp infrastructure can be provisioned without bot abuse, and ₹0 plan fee is charged during all 7 days. You can cancel in 1 click before Day 7 and never pay a single rupee.",
  },
  {
    id: 102,
    step: "billing",
    keywords: ["cancel trial", "before day 7", "charged", "auto debit"],
    question: "If I cancel during the 7-day trial, will you still charge me next month?",
    answer: "Never—₹0 future charges. Cancelling during your 7-day trial cancels the mandate immediately and revokes trial access cleanly so you're never billed.",
  },
  {
    id: 103,
    step: "billing",
    keywords: ["cancel paid", "period end", "grace", "paid plan"],
    question: "What happens if I cancel after my paid monthly cycle has already started?",
    answer: "Fair and transparent: cancelling a paid plan stops auto-debit for the next month while keeping all your WhatsApp, Voice, and clinic tools active through the end of the period you already paid for.",
  },
  {
    id: 104,
    step: "billing",
    keywords: ["trial revoke", "immediately", "why stopped"],
    question: "Why do WhatsApp and Voice stop immediately if I cancel during the 7-day trial?",
    answer: "To protect you from accidental overage or billing during a free trial, cancelling a trial immediately suspends live Voice/WhatsApp automation and cancels the mandate so ₹0 is ever billed.",
  },
  {
    id: 105,
    step: "billing",
    keywords: ["plans", "pricing", "starter", "clinic core", "pro growth", "voice flex", "hospital os"],
    question: "Which Synthycon plan should I pick right now?",
    answer: "Pick based on your daily volume: Starter (₹399/mo) for basic setup, Clinic Core (₹999/mo) for WhatsApp + OPD ops, Voice Flex (₹1,499/mo) for PAYG voice, Voice Starter (₹2,999/mo, 150m), Pro Growth (₹4,999/mo, 300m + Scribe + Agents + Reviews—most popular for busy clinics), or Hospital OS (₹14,999/mo, 1,000m).",
  },
  {
    id: 106,
    step: "billing",
    keywords: ["upgrade", "downgrade", "switch plan", "later"],
    question: "Can I upgrade or downgrade my plan later?",
    answer: "Yes, anytime in /app/billing—start where you're comfortable today and scale up or down as your OPD grows.",
  },
  {
    id: 107,
    step: "billing",
    keywords: ["b2b", "tax invoice", "no autopay", "neft", "manual pay"],
    question: "Our hospital accounts team doesn't allow UPI AutoPay. Can we pay by monthly GST invoice?",
    answer: "Yes! Alongside UPI AutoPay, Billing supports B2B Monthly Tax Invoice accounts (with a 3-day grace period) payable via UPI, Cards, or NetBanking.",
  },
  {
    id: 108,
    step: "billing",
    keywords: ["gst", "invoice", "tax", "hsn", "input credit"],
    question: "Do we get proper GST tax invoices for our clinic accounting?",
    answer: "Yes—GST invoices are generated cleanly and stored in Billing -> Invoices & Notices for your CA anytime.",
  },
  {
    id: 109,
    step: "billing",
    keywords: ["geo add-on", "google maps autopilot", "3499", "3999", "4999"],
    question: "What is the AI Search (GEO/AEO) & Google Maps Autopilot add-on?",
    answer: "It's an optional growth engine (+₹3,499/mo on Pro or +₹3,999/mo on Core/Voice/Hospital vs ₹4,999 standalone) that runs weekly ChatGPT/Gemini AI visibility checks and Zero-PHI Google review replies to bring more new patients.",
  },
  {
    id: 110,
    step: "billing",
    keywords: ["no contract", "lock in", "yearly"],
    question: "Is there any 1-year lock-in contract?",
    answer: "Zero lock-in—every plan is month-to-month with transparent pricing.",
  },
  {
    id: 111,
    step: "billing",
    keywords: ["cashfree", "payment failed", "card declined"],
    question: "What if my ₹1 UPI AutoPay verification fails or times out?",
    answer: "Don't worry—your onboarding data stays saved! Just retry with another UPI app (GPay/PhonePe/Paytm) or a debit/credit card, or click Call (+91 93304 83304) if you need help.",
  },
  {
    id: 112,
    step: "billing",
    keywords: ["multiple branches cost", "per branch", "extra branch"],
    question: "Do I have to pay separately for a second branch on Pro Growth?",
    answer: "Multi-branch routing is supported directly in your workspace; you can select your branch count right in Billing to see exact transparent pricing before paying.",
  },
  {
    id: 113,
    step: "billing",
    keywords: ["wallet", "balance", "recharge", "low balance"],
    question: "How does wallet balance work for Meta WhatsApp or Voice overage?",
    answer: "You can view your live Wallet balance and per-item Rate Cards inside /app/billing -> Overview & Wallet and Usage & Rate Cards—no surprise deductions.",
  },
  {
    id: 114,
    step: "billing",
    keywords: ["usd", "international", "dollar", "currency"],
    question: "Do you support USD pricing for clinics outside India?",
    answer: "Yes—our plans carry clean INR and USD equivalents ($12 Clinic Core, $18 Voice Flex, $35 Voice Starter, $59 Pro Growth, $179 Hospital OS).",
  },
  {
    id: 115,
    step: "billing",
    keywords: ["hidden setup fee", "onboarding fee"],
    question: "Is there any extra onboarding or setup fee?",
    answer: "₹0 setup fee! Guided onboarding with me and our team is included.",
  },
  {
    id: 116,
    step: "billing",
    keywords: ["28 days", "30 days", "billing cycle"],
    question: "When does my first paid month start?",
    answer: "Your first paid cycle only starts after your 7-day free trial ends (Day 8), unless you cancel before Day 7.",
  },
  {
    id: 117,
    step: "billing",
    keywords: ["receipt", "email invoice"],
    question: "Where are payment receipts and notices sent?",
    answer: "Both to your registered owner/billing email and archived permanently under Billing -> Invoices & Notices.",
  },
  {
    id: 118,
    step: "billing",
    keywords: ["discount", "annual", "ngo", "trust"],
    question: "Do you offer custom pricing for charitable trust hospitals or large chains?",
    answer: "Yes—our team handles custom multi-site trust or chain deployments via B2B invoicing. Let's connect you via Call (+91 93304 83304) or support@synthycon.com for a custom quote.",
  },
  {
    id: 119,
    step: "billing",
    keywords: ["data export", "cancel leave", "own data"],
    question: "If we ever leave Synthycon, do we lose our patient contact list?",
    answer: "Never—your clinic owns 100% of your patient data under our DPDP Data Processing Agreement, and you can export your records anytime.",
  },
  {
    id: 120,
    step: "billing",
    keywords: ["free hook", "visiting doctor plan", "₹0"],
    question: "What is the Visiting Doctor / Free Hook ₹0/month tier?",
    answer: "It lets individual visiting doctors manage isolated chamber rosters and basic visibility for ₹0/month before upgrading to full clinic automation.",
  },
  {
    id: 121,
    step: "billing",
    keywords: ["why cashfree", "safe payment"],
    question: "Is the ₹1 mandate page safe?",
    answer: "Yes—payments and UPI mandates are processed over RBI-regulated Cashfree Checkout with bank-grade encryption; Synthycon never stores your card or UPI PIN.",
  },
  {
    id: 122,
    step: "billing",
    keywords: ["refund policy", "accidentally charged"],
    question: "What if I forgot to cancel on Day 7 and got charged—can I talk to support?",
    answer: "Reach out immediately via support@synthycon.com or +91 93304 83304—our team reviews genuine cases promptly and fairly.",
  },
  {
    id: 123,
    step: "billing",
    keywords: ["voice flex", "payg", "low call volume"],
    question: "I'm not sure how many Voice minutes I need. Which plan is safest?",
    answer: "Voice Flex (₹1,499/mo + PAYG) or Voice Starter (₹2,999/mo with 150 mins) is the safest low-risk start—you can upgrade to Pro Growth once you see your call volume.",
  },
  {
    id: 124,
    step: "billing",
    keywords: ["pro growth", "worth 4999", "included"],
    question: "What makes Pro Growth (₹4,999/mo) the most popular plan?",
    answer: "It bundles everything a busy clinic needs: 300 Voice AI minutes, Audio MoM Scribe + Digital Rx, Admin Agent + Growth Officer, 0% Meta WhatsApp markup, and Google Review replies in one predictable price.",
  },
  {
    id: 125,
    step: "billing",
    keywords: ["skip payment", "explore dashboard", "demo"],
    question: "Can I look at the dashboard before completing the ₹1 trial activation?",
    answer: "You can configure your entire clinic across Steps 1–5 first without paying anything, and only authorize the ₹1 7-day trial mandate at the final Activation step.",
  },

  // === STEP 6: KYC, DPDP ACT 2023, CDSCO & POST-GO-LIVE TRUST (126-150) ===
  {
    id: 126,
    step: "kyc",
    keywords: ["kyc", "documents", "upload", "pan", "medical council", "trade license", "address proof"],
    question: "What KYC documents are required and why do you ask for them?",
    answer: "To protect your clinic from Meta WhatsApp bans and telecom blocks, we verify 4 simple documents: (1) Business/Proprietor PAN, (2) Medical Council Registration (NMC/WBMC/State), (3) Trade or Clinical Establishment License, and (4) Clinic Address Proof (utility bill/bank statement). Upload them cleanly in Settings -> KYC.",
  },
  {
    id: 127,
    step: "kyc",
    keywords: ["7 days", "grace", "kyc later", "banner", "uncomfortable"],
    question: "Do I have to upload KYC documents right this second before onboarding?",
    answer: "No—don't pause your launch! You get a comfortable 7-day window after activation to upload your KYC documents in /app/settings/kyc, with a gentle reminder banner until verified.",
  },
  {
    id: 128,
    step: "kyc",
    keywords: ["solo doctor", "no gst", "gst optional", "proprietor"],
    question: "I'm a solo practitioner without a GST number. Can I still complete KYC?",
    answer: "Yes! Solo doctors can submit their Personal PAN + Medical Council Registration (NMC/State) + Clinic Address Proof—GST is only needed if your clinic is GST-registered.",
  },
  {
    id: 129,
    step: "kyc",
    keywords: ["dpa", "data processing agreement", "dpdp", "clickwrap", "sign"],
    question: "What is the B2B Data Processing Agreement (DPA) checkbox at Activation?",
    answer: "Under India's DPDP Act 2023, your clinic is the Data Fiduciary (owner) and Synthycon is your Data Processor. Checking that box digitally signs our standard DPA confirming we never own, sell, or trade your patient data.",
  },
  {
    id: 130,
    step: "kyc",
    keywords: ["patient consent", "dpdp consent", "checkbox", "whatsapp opt in"],
    question: "How do we stay compliant with DPDP patient consent rules?",
    answer: "Built right in: every patient booking flow includes explicit consent for WhatsApp and Voice appointment updates & care paths, logged cleanly in your Consent Registry.",
  },
  {
    id: 131,
    step: "kyc",
    keywords: ["cdsco", "medical device", "diagnosis", "ai safety"],
    question: "Is Synthycon a medical device or does it make diagnoses?",
    answer: "No—Synthycon is strictly non-device clinic workflow, scheduling, and documentation software (CDSCO non-device status). Doctors retain 100% clinical authority over every diagnosis and prescription.",
  },
  {
    id: 132,
    step: "kyc",
    keywords: ["data security", "encryption", "who sees", "rls", "hipaa"],
    question: "Can other clinics or unauthorized people see our patient records?",
    answer: "Impossible—every table is isolated by strict tenant Row-Level Security (RLS) in PostgreSQL, secrets live in Vault, and Zero-PHI rules keep patient health details out of public review replies.",
  },
  {
    id: 133,
    step: "kyc",
    keywords: ["go live", "readiness", "hold", "gate", "checklist"],
    question: "How do I know everything is actually ready before patients start using it?",
    answer: "Check /app/readiness! Our Go-Live Readiness Gate runs an automated check across branches, doctors, WhatsApp, Voice, and KYC and gives you a clear GO or exact fix list.",
  },
  {
    id: 134,
    step: "kyc",
    keywords: ["geo", "aeo", "chatgpt", "gemini", "ai search", "google"],
    question: "How does Synthycon help our clinic show up on ChatGPT, Gemini, and Google Search?",
    answer: "Through structured clinic/doctor schema, verified Maps links, Zero-PHI Google review replies, and our Weekly GEO/AEO Radar checks in /app/reviews.",
  },
  {
    id: 135,
    step: "kyc",
    keywords: ["zero phi", "google review", "reply", "privacy"],
    question: "When Synthycon drafts Google review replies, could it accidentally leak a patient's diagnosis?",
    answer: "Never—our Zero-PHI Review Guardrail strictly prohibits mentioning any treatment, diagnosis, or visit details in public replies.",
  },
  {
    id: 136,
    step: "kyc",
    keywords: ["after onboarding", "what happens next", "first day"],
    question: "Once I click Activate Trial, what should I do in the first 10 minutes?",
    answer: "Three quick wins: (1) Send yourself a test booking on WhatsApp, (2) Call your forwarded number to hear Maya live, and (3) Upload your 4 KYC docs in Settings -> KYC whenever convenient within 7 days.",
  },
  {
    id: 137,
    step: "kyc",
    keywords: ["training", "staff training", "reception training"],
    question: "Will my reception staff struggle to learn a new software?",
    answer: "Not at all—most receptionists learn Today's Queue and Walk-in Tokens in 10 minutes, and our Synthycon Guide stays right inside the dashboard 24/7 to answer any 'how-to' question.",
  },
  {
    id: 138,
    step: "kyc",
    keywords: ["mobile", "phone", "tablet", "use on mobile"],
    question: "Can doctors and clinic owners use Synthycon on their mobile phone?",
    answer: "Yes—the entire workspace is mobile-responsive and installable as a PWA with lock-screen alerts.",
  },
  {
    id: 139,
    step: "kyc",
    keywords: ["internet down", "offline", "outage"],
    question: "What if our clinic Wi-Fi goes down for an hour?",
    answer: "Because Synthycon runs in the cloud (OCI + Supabase + Vercel), WhatsApp Concierge and Maya Voice AI keep taking patient bookings 24/7 without interruption, and your staff can view them on mobile 4G/5G.",
  },
  {
    id: 140,
    step: "kyc",
    keywords: ["dead letter", "retry", "failed message"],
    question: "What if a WhatsApp message or email fails to send due to a temporary network blip?",
    answer: "Our /app/operations dead-letter retry system catches failed deliveries and retries automatically so critical confirmations aren't silently lost.",
  },
  {
    id: 141,
    step: "kyc",
    keywords: ["analytics", "reports", "conversion", "owner"],
    question: "How can I see if Synthycon is actually increasing our bookings?",
    answer: "Open /app/reports and /app/analytics anytime for conversion rates, no-show reduction, recovered missed calls, and a 1-click WhatsApp executive summary.",
  },
  {
    id: 142,
    step: "kyc",
    keywords: ["knowledge base", "clinic faq", "train maya"],
    question: "Can we train Maya and WhatsApp on our clinic's specific FAQs (parking, fees, lab prep)?",
    answer: "Yes—in /app/knowledge you can add your clinic's custom FAQs (e.g., fasting rules, wheelchair access, parking) and AI answers patients accurately.",
  },
  {
    id: 143,
    step: "kyc",
    keywords: ["audit log", "who changed", "activity"],
    question: "Can we track which staff member cancelled or edited an appointment?",
    answer: "Yes—/app/activity keeps a clean audit trail of workspace changes for full accountability.",
  },
  {
    id: 144,
    step: "kyc",
    keywords: ["patient 360", "history", "contacts"],
    question: "Where do all patient profiles, visits, and prescriptions live?",
    answer: "Inside /app/contacts (Patient 360)—search any patient by name or phone to view their visits, Rx, care plans, and consent status.",
  },
  {
    id: 145,
    step: "kyc",
    keywords: ["growth officer", "retention", "repeat lab"],
    question: "How does the Growth Officer bring old patients back ethically?",
    answer: "On Pro Growth/Hospital OS, Growth Officer watches Day 14/30/90/180 clinical milestones and prompts gentle follow-ups or repeat lab checks—with your approval.",
  },
  {
    id: 146,
    step: "kyc",
    keywords: ["kyc rejected", "wrong file", "reupload"],
    question: "What if I upload the wrong KYC document by mistake?",
    answer: "No problem—you can re-upload any document cleanly in /app/settings/kyc and our review team updates your status within 24 hours.",
  },
  {
    id: 147,
    step: "kyc",
    keywords: ["why synthycon", "different", "all in one"],
    question: "Why use Synthycon instead of separate tools for WhatsApp, Voice, and EMR?",
    answer: "Because separate tools don't talk to each other—when a call drops, a separate bot can't trigger WhatsApp backfill or unlock a patient's Care Pass. Synthycon unifies Voice, WhatsApp, OPD Queue, Care Pass, and Growth in one system.",
  },
  {
    id: 148,
    step: "kyc",
    keywords: ["scared", "overwhelmed", "too many features"],
    question: "This has so many features—I'm worried it will feel overwhelming for my clinic.",
    answer: "Take a breath—you don't need to use everything on Day 1! Start with just 3 things: (1) Your doctors, (2) WhatsApp booking, and (3) Call forwarding to Maya. Everything else waits quietly until you're ready.",
  },
  {
    id: 149,
    step: "kyc",
    keywords: ["aarav", "who are you", "human", "support"],
    question: "Are you available if I come back tomorrow with more setup questions?",
    answer: "Yes, I'm here 24/7 inside Synthycon—and whenever you want a live human, Call (+91 93304 83304), WhatsApp, or Email (support@synthycon.com) are one click away.",
  },
  {
    id: 150,
    step: "kyc",
    keywords: ["ready", "confidence", "finish", "last check"],
    question: "What's the single best tip to have a smooth Go-Live today?",
    answer: "Keep it simple: finish your branch + doctor details accurately, activate your 7-day risk-free trial, and send one test WhatsApp booking to yourself. Once you see that Care Pass link arrive in 2 seconds, you'll know your clinic is ready!",
  },
];

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9₹+\s/-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

/**
 * Fast deterministic hybrid retriever (<2ms) that picks only the top relevant
 * Q&A entries from the 150-question playbook so Aarav stays accurate without
 * bloating system-prompt token costs.
 */
export function retrieveAaravTrainingMatches(params: {
  question: string;
  stepContext?: string;
  history?: Array<{ role?: string; text?: string }>;
  limit?: number;
}): AaravTrainingEntry[] {
  const limit = Math.max(1, Math.min(params.limit ?? 8, 12));
  const lastUserTurn = [...(params.history ?? [])]
    .reverse()
    .find((h) => h.role !== "model" && h.text)?.text ?? "";
  const queryText = `${params.question} ${lastUserTurn}`.toLowerCase();
  const queryTokens = tokenize(queryText);
  const stepLower = (params.stepContext ?? "").toLowerCase();

  const scored = AARAV_TRAINING_PLAYBOOK.map((entry) => {
    let score = 0;
    if (stepLower && stepLower.includes(entry.step)) {
      score += 2;
    }
    for (const kw of entry.keywords) {
      if (queryText.includes(kw.toLowerCase())) {
        score += kw.includes(" ") ? 5 : 3;
      }
    }
    const qTokens = tokenize(entry.question);
    for (const tok of queryTokens) {
      if (qTokens.has(tok)) score += 1.5;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score || a.entry.id - b.entry.id);
  const positive = scored.filter((s) => s.score > 2).slice(0, limit).map((s) => s.entry);
  if (positive.length >= 3) return positive;

  // Fallback: include top step-matched foundational items
  const stepMatched = AARAV_TRAINING_PLAYBOOK.filter(
    (e) => !stepLower || stepLower.includes(e.step)
  ).slice(0, limit);
  return stepMatched.length ? stepMatched : AARAV_TRAINING_PLAYBOOK.slice(0, limit);
}
