import type { LearnArticle } from "./seo-learn";

type LanguageSpec = {
  slug: string;
  language: string;
  cities: string;
  samplePhrase: string;
  timeWords: string;
  regionLabel: string;
};

const LANGUAGE_SPECS: LanguageSpec[] = [
  {
    slug: "hindi-hinglish-clinic-voice-ai",
    language: "Hindi & Hinglish",
    cities: "Delhi NCR, Mumbai, Lucknow, Jaipur, Indore, Patna & Bhopal",
    samplePhrase: "Bhaiya, kal shaam ko Dr. Sharma ki OPD slot milegi kya? Mummy ka sugar checkup karana hai.",
    timeWords: "aaj, kal, parson, subah, dopahar, shaam",
    regionLabel: "North & Central India",
  },
  {
    slug: "tamil-tanglish-clinic-voice-ai",
    language: "Tamil & Tanglish",
    cities: "Chennai, Coimbatore, Madurai, Trichy & Salem",
    samplePhrase: "Sir, naalaiku evening Dr. Karthik OPD open-aa irukka? Amma-ku ECG appointment venum.",
    timeWords: "innaiku, naalaiku, naalanniku, kaalai, maalai",
    regionLabel: "Tamil Nadu",
  },
  {
    slug: "telugu-clinic-voice-ai",
    language: "Telugu & Tenglish",
    cities: "Hyderabad, Visakhapatnam, Vijayawada, Tirupati & Warangal",
    samplePhrase: "Repu evening Dr. Reddy garu untara? Ma father ki ortho review book cheyyali.",
    timeWords: "ivala, repu, ellundi, udayam, sayantram",
    regionLabel: "Telangana & Andhra Pradesh",
  },
  {
    slug: "marathi-clinic-voice-ai",
    language: "Marathi",
    cities: "Mumbai, Pune, Nagpur, Nashik & Thane",
    samplePhrase: "Udya sandhyakali Dr. Deshmukh yancha appointment milel ka? Blood report dakhvaycha aahe.",
    timeWords: "aaj, udya, parva, sakali, dupari, sandhyakali",
    regionLabel: "Maharashtra",
  },
  {
    slug: "gujarati-clinic-voice-ai",
    language: "Gujarati",
    cities: "Ahmedabad, Surat, Vadodara, Rajkot & Gandhinagar",
    samplePhrase: "Aavtikale sanje Dr. Patel no OPD slot chhe? Papa no routine checkup karavo chhe.",
    timeWords: "aaje, aavtikale, paramdivase, savare, bapore, sanje",
    regionLabel: "Gujarat",
  },
  {
    slug: "kannada-clinic-voice-ai",
    language: "Kannada & Kanglish",
    cities: "Bengaluru, Mysuru, Mangaluru & Hubballi",
    samplePhrase: "Naale evening Dr. Rao clinic open idiya? Amma-ge thyroid follow-up book maadbeku.",
    timeWords: "ivattu, naale, naaliddu, beligge, sanje",
    regionLabel: "Karnataka",
  },
  {
    slug: "malayalam-clinic-voice-ai",
    language: "Malayalam & Manglish",
    cities: "Kochi, Thiruvananthapuram, Kozhikode & Thrissur",
    samplePhrase: "Naale vaikittu Dr. Menon-te token kittumo? Ente mother-nu BP check cheyyanam.",
    timeWords: "innu, naale, mattennaal, ravile, vaikittu",
    regionLabel: "Kerala",
  },
  {
    slug: "punjabi-clinic-voice-ai",
    language: "Punjabi",
    cities: "Chandigarh, Mohali, Ludhiana, Amritsar & Jalandhar",
    samplePhrase: "Kal shaam nu Dr. Gill di OPD da time mil jayega? Papa da checkup karwana si.",
    timeWords: "ajj, kal, parson, savere, shaam",
    regionLabel: "Punjab & Chandigarh Tricity",
  },
  {
    slug: "odia-clinic-voice-ai",
    language: "Odia",
    cities: "Bhubaneswar, Cuttack, Rourkela & Puri",
    samplePhrase: "Kali sandhya re Dr. Mohanty nka chamber khola achi ki? Appointment book karibara thila.",
    timeWords: "aji, kali, paharadina, sakala, sandhya",
    regionLabel: "Odisha",
  },
  {
    slug: "assamese-clinic-voice-ai",
    language: "Assamese",
    cities: "Guwahati, Dibrugarh, Silchar & Jorhat",
    samplePhrase: "Kailoi abeli Dr. Baruah-r chamber-ot slot pabo ne? Ma-r report dekhua ase.",
    timeWords: "aji, kailoi, porohi, rati-puwa, abeli",
    regionLabel: "Assam & Northeast India",
  },
  {
    slug: "urdu-clinic-voice-ai",
    language: "Urdu",
    cities: "Hyderabad, Lucknow, Srinagar, Bhopal & Old Delhi",
    samplePhrase: "Kal shaam ko Doctor sahab ka waqt mil sakta hai? Follow-up checkup ke liye aana tha.",
    timeWords: "aaj, kal, parson, subah, shaam",
    regionLabel: "Pan-India Urdu-Speaking OPDs",
  },
  {
    slug: "konkani-clinic-voice-ai",
    language: "Konkani",
    cities: "Panaji, Margao, Mangaluru & Karwar",
    samplePhrase: "Falyam sanjer Dr. Kamat-acho slot mellto-lo? Amma-cho checkup korcho asa.",
    timeWords: "aaj, falyam, porva, sakalim, sanjer",
    regionLabel: "Goa & Coastal Karnataka",
  },
  {
    slug: "manipuri-clinic-voice-ai",
    language: "Manipuri (Meitei)",
    cities: "Imphal & Manipur Valley Clinics",
    samplePhrase: "Hingminba numit-ta doctor appointment phangbigadara? Follow-up checkup touge.",
    timeWords: "ngasi, hayeng, ayuk, numidang",
    regionLabel: "Manipur",
  },
  {
    slug: "nepali-clinic-voice-ai",
    language: "Nepali",
    cities: "Siliguri, Darjeeling, Kalimpong & Gangtok",
    samplePhrase: "Bholi beluka Dr. Pradhan ko OPD slot khali chha? Report dekhaunu thiyo.",
    timeWords: "aaja, bholi, parsi, bihana, beluka",
    regionLabel: "North Bengal & Sikkim",
  },
  {
    slug: "kashmiri-clinic-voice-ai",
    language: "Kashmiri",
    cities: "Srinagar, Jammu, Anantnag & Baramulla",
    samplePhrase: "Pagah shaam-as chu Doctor sahab-as slot dastiyab? Checkup karawun os.",
    timeWords: "az, pagah, kal, subah, shaam",
    regionLabel: "Jammu & Kashmir",
  },
  {
    slug: "maithili-clinic-voice-ai",
    language: "Maithili",
    cities: "Darbhanga, Madhubani, Patna & Muzaffarpur",
    samplePhrase: "Kailh saanjh me Doctor sahab ke OPD khulal rahath ki? Number lagawbaak chhal.",
    timeWords: "aaju, kailh, parsu, bhor, saanjh",
    regionLabel: "Mithila & North Bihar",
  },
  {
    slug: "sindhi-clinic-voice-ai",
    language: "Sindhi",
    cities: "Ulhasnagar, Ahmedabad, Gandhidham & Pune",
    samplePhrase: "Subhaane shaam jo Doctor sahab jo appointment milando? Checkup karayino aa.",
    timeWords: "aj, subhaane, subuh, shaam",
    regionLabel: "Sindhi Polyclinic Hubs",
  },
  {
    slug: "sanskrit-clinic-voice-ai",
    language: "Sanskrit & Ayurveda Clinics",
    cities: "Kochi, Haridwar, Rishikesh, Varanasi & Pune",
    samplePhrase: "Shvah sayamkale Vaidya mahodayasya samayah labhyate kim? Panchakarma pariksha karaniyasti.",
    timeWords: "adya, shvah, parashvah, pratah, sayam",
    regionLabel: "Ayurveda & Traditional Wellness Centers",
  },
  {
    slug: "indian-english-clinic-voice-ai",
    language: "Indian English",
    cities: "Delhi NCR, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata & Pune",
    samplePhrase: "Hi, can I prepone my mother's 6 PM cardiology follow-up with Dr. Sengupta to tomorrow morning?",
    timeWords: "today, tomorrow, day after, morning OPD, evening slot, prepone",
    regionLabel: "Metro Multi-Specialty OPDs",
  },
  {
    slug: "arabic-clinic-voice-ai",
    language: "Arabic",
    cities: "Dubai, Abu Dhabi, Riyadh & Indian Medical Tourism Desks",
    samplePhrase: "Marhaba, hal yujad mawid ghadan masa'an maa Al-Doktor lil-fuhusat?",
    timeWords: "alyawm, ghadan, sabahan, masa'an",
    regionLabel: "GCC & Medical Tourism Desks",
  },
  {
    slug: "spanish-clinic-voice-ai",
    language: "Spanish",
    cities: "International Telehealth & US/LATAM Clinics",
    samplePhrase: "Hola, tienen cita disponible manana por la tarde con el doctor para revision?",
    timeWords: "hoy, manana, por la manana, por la tarde",
    regionLabel: "International Bilingual Clinics",
  },
  {
    slug: "french-clinic-voice-ai",
    language: "French",
    cities: "Puducherry, International Desks & Francophone Clinics",
    samplePhrase: "Bonjour, est-ce que le docteur a un creneau demain soir pour un bilan?",
    timeWords: "aujourd'hui, demain, matin, soir",
    regionLabel: "Francophone & Puducherry Clinics",
  },
  {
    slug: "german-clinic-voice-ai",
    language: "German",
    cities: "International Medical Concierge & DACH Clinics",
    samplePhrase: "Guten Tag, gibt es morgen Nachmittag einen freien Termin beim Arzt?",
    timeWords: "heute, morgen, vormittag, nachmittag",
    regionLabel: "DACH & International Medical Travel",
  },
];

export function buildLanguageLearnArticles(): Record<string, LearnArticle> {
  const out: Record<string, LearnArticle> = {};
  for (const spec of LANGUAGE_SPECS) {
    out[spec.slug] = {
      slug: spec.slug,
      category: "Clinical Voice AI & Plivo Telephony",
      title: `${spec.language} Clinic Voice AI & Plivo Receptionist: Capturing Real OPD Bookings`,
      metaTitle: `${spec.language} Clinic Voice AI Receptionist & Plivo OPD Automation | Synthycon`,
      metaDescription: `How Synthycon Myna Voice AI + Plivo 8kHz telephony handle live ${spec.language} clinic calls, code-switching, and WhatsApp Care Pass follow-ups across ${spec.cities}.`,
      keywords: [
        `${spec.language} voice AI clinic`,
        `${spec.language} AI receptionist healthcare`,
        `Plivo ${spec.language} clinic automation`,
        `OPD missed call recovery ${spec.regionLabel}`,
      ],
      publishedAt: "2026-12-30",
      readTime: "4 min read",
      excerpt: `Patients calling clinics across ${spec.cities} naturally mix ${spec.language} with English medical terms. Here is how Synthycon + Plivo lock slots in under a second.`,
      sections: [
        {
          heading: `1. Real-World ${spec.language} Caller Patterns on Clinic Lines`,
          paragraphs: [
            `On busy OPD phone lines across ${spec.cities}, callers rarely speak formal textbook sentences. A typical patient asks: "${spec.samplePhrase}"`,
            `Generic Western bots struggle with regional phonetics, 8kHz Plivo/Exotel PSTN audio compression, and mid-sentence medical terms like "ECG", "HbA1c", or "OPD".`,
          ],
        },
        {
          heading: `2. How Myna Voice AI + Plivo Handle ${spec.language} Calls`,
          paragraphs: [
            `Synthycon pairs Plivo carrier-grade Indian and international telephony with the Myna speech pipeline and live Supabase doctor calendars:`,
          ],
          bullets: [
            `Code-switching ASR & TTS: Understands mixed ${spec.language} + English clinical vocabulary without forcing the caller to repeat.`,
            `Regional time resolution: Resolves everyday expressions (${spec.timeWords}) directly against IST sitting hours and doctor leave blocks.`,
            `Instant WhatsApp Care Pass: Immediately sends the booking confirmation, digital prescription link, and Easy View lab portal on WhatsApp.`,
          ],
        },
        {
          heading: "3. Clinical Safety, DPDP Compliance & Zero Missed Calls",
          paragraphs: [
            "Every call enforces strict non-triage medical guardrails (emergency symptoms trigger immediate 108 guidance and warm receptionist transfer), DPDP Act 2023 call disclosure, and TRAI DND checks on outbound reminders.",
          ],
        },
      ],
      relatedLinks: [
        { label: "Try Live Voice Demo Now", href: "/#hero-try" },
        { label: "0% Markup WhatsApp Pricing", href: "/0-percent-whatsapp-markup" },
        { label: "View Plans & Calculator", href: "/pricing" },
      ],
    };
  }
  return out;
}
