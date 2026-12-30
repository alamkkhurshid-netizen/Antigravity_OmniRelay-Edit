import type { SolutionPageData } from "./seo-solutions";

interface MetroCityConfig {
  slug: string;
  name: string;
  localities: string;
  languages: string;
  stateNote: string;
}

const TOP_10_METROS: MetroCityConfig[] = [
  {
    slug: "kolkata",
    name: "Kolkata",
    localities: "Salt Lake Sector V, Gariahat, Park Street, New Town, Ballygunge & Behala",
    languages: "English, Hindi, and Bengali/Banglish",
    stateNote: "West Bengal",
  },
  {
    slug: "mumbai",
    name: "Mumbai",
    localities: "Andheri, Bandra, Thane, Navi Mumbai, Dadar & Powai",
    languages: "English, Hindi, and Marathi",
    stateNote: "Maharashtra",
  },
  {
    slug: "delhi",
    name: "Delhi NCR",
    localities: "South Delhi, Gurugram, Noida, Dwarka, Rohini & Saket",
    languages: "English, Hindi, and Hinglish",
    stateNote: "Delhi NCR",
  },
  {
    slug: "bengaluru",
    name: "Bengaluru",
    localities: "Indiranagar, Whitefield, HSR Layout, Koramangala & Jayanagar",
    languages: "English, Hindi, and Kannada",
    stateNote: "Karnataka",
  },
  {
    slug: "hyderabad",
    name: "Hyderabad",
    localities: "Banjara Hills, Jubilee Hills, Gachibowli, Secunderabad & Madhapur",
    languages: "English, Hindi, and Telugu",
    stateNote: "Telangana",
  },
  {
    slug: "chennai",
    name: "Chennai",
    localities: "Adyar, Anna Nagar, Greams Road, T. Nagar & Velachery",
    languages: "English, Tamil, and Hindi",
    stateNote: "Tamil Nadu",
  },
  {
    slug: "pune",
    name: "Pune",
    localities: "Baner, Aundh, Kothrud, Wakad, Viman Nagar & Koregaon Park",
    languages: "English, Marathi, and Hindi",
    stateNote: "Maharashtra",
  },
  {
    slug: "ahmedabad",
    name: "Ahmedabad",
    localities: "SG Highway, Navrangpura, Satellite, Prahlad Nagar & Bopal",
    languages: "English, Gujarati, and Hindi",
    stateNote: "Gujarat",
  },
  {
    slug: "jaipur",
    name: "Jaipur",
    localities: "Vaishali Nagar, Malviya Nagar, C-Scheme, Mansarovar & Raja Park",
    languages: "English and Hindi",
    stateNote: "Rajasthan",
  },
  {
    slug: "surat",
    name: "Surat",
    localities: "Vesu, Adajan, Ring Road, Piplod & Athwa",
    languages: "English, Gujarati, and Hindi",
    stateNote: "Gujarat",
  },
];

function buildMetroPages(): Record<string, SolutionPageData> {
  const pages: Record<string, SolutionPageData> = {};

  for (const city of TOP_10_METROS) {
    // Page 1: Google Maps & Local SEO
    const mapsSlug = `google-maps-local-seo-clinics-${city.slug}`;
    pages[mapsSlug] = {
      slug: mapsSlug,
      title: `Google Maps & Local SEO for Clinics in ${city.name}`,
      metaTitle: `Google Maps & Local SEO for Clinics in ${city.name} | Synthycon`,
      metaDescription: `Rank your ${city.name} clinic in the Google Maps Top 3 across ${city.localities}. Dedicated branch & doctor pages, NAP consistency, and direct OPD slot booking.`,
      keywords: [
        `clinic local SEO ${city.name}`,
        `Google Maps ranking for doctors ${city.name}`,
        `hospital SEO ${city.name}`,
        `Google Business Profile clinic ${city.name}`,
      ],
      eyebrow: `${city.name.toUpperCase()} LOCAL SEO & GOOGLE MAPS`,
      heroHeading: `Rank #1 on Google Maps Across ${city.name} — Without Paying Aggregator Commissions`,
      heroSubheading: `Turn "doctor near me" searches across ${city.localities} into direct OPD bookings. Synthycon combines verified branch & doctor pages, NAP consistency, and 24/7 AI call capture on your Google Maps pin.`,
      audience: [
        `Single & multi-branch clinics in ${city.name}`,
        `Dental, IVF, Diagnostics & Specialty centres across ${city.stateNote}`,
      ],
      primaryCtaHref: "/book-a-demo",
      primaryCtaLabel: `Book ${city.name} Maps Audit`,
      highlights: [
        {
          title: `Dedicated ${city.name} Branch & Doctor Pages`,
          description: `Publish verified clinic, branch, and specialist pages with Google Maps directions, transparent INR fees, and direct slot booking—avoiding thin doorway pages.`,
        },
        {
          title: "Consistent Name, Address & Phone (NAP)",
          description: `Standardize E.164 phone numbers and branch addresses across your Google Business Profile and clinic pages so Google trusts your ${city.name} entity.`,
        },
        {
          title: "24/7 Maps Call Capture in Local Languages",
          description: `Every patient tapping Call on your ${city.name} Google Maps pin reaches Maya in ${city.languages}—zero missed enquiries after hours or during Monday OPD rush.`,
        },
      ],
      faqs: [
        {
          question: `How does Synthycon help clinics in ${city.name} rank higher on Google Maps?`,
          answer: `Google Maps rewards complete branch profiles, consistent NAP data, steady authentic Google reviews, and fast call/booking responses. Synthycon automates all four in one closed-loop workflow.`,
        },
        {
          question: `Can multi-branch clinics in ${city.name} manage separate neighborhood pages?`,
          answer: `Yes. Each active branch across ${city.localities} gets its own structured MedicalClinic schema, Google Maps link, and pre-selected booking flow.`,
        },
      ],
    };

    // Page 2: Automated Google Reviews & NMC-Safe Patient Feedback
    const reviewsSlug = `google-review-automation-clinics-${city.slug}`;
    pages[reviewsSlug] = {
      slug: reviewsSlug,
      title: `Automated Google Review Engine for Clinics in ${city.name}`,
      metaTitle: `Automated Google Reviews for Clinics in ${city.name} (NMC-Safe) | Synthycon`,
      metaDescription: `Grow authentic Google reviews for your ${city.name} clinic after completed OPD visits. 09:00–20:00 IST quiet hours, private feedback queue, and Zero-PHI reply drafts.`,
      keywords: [
        `Google review automation clinics ${city.name}`,
        `patient review software ${city.name}`,
        `NMC compliant clinic reviews ${city.name}`,
        `hospital reputation management ${city.name}`,
      ],
      eyebrow: `${city.name.toUpperCase()} GOOGLE REVIEWS & REPUTATION`,
      heroHeading: `Turn Completed OPD Visits in ${city.name} Into Authentic Google Reviews`,
      heroSubheading: `Patients across ${city.localities} compare Google ratings before booking. Send a 1-tap WhatsApp review link right after completed consultations—respecting 09:00–20:00 IST quiet hours and Zero-PHI reply guardrails.`,
      audience: [
        `High-OPD clinics & diagnostic centres in ${city.name}`,
        `Medical directors needing NMC-aware review & reply hygiene`,
      ],
      primaryCtaHref: "/pricing",
      primaryCtaLabel: "See Review & Growth Plans",
      highlights: [
        {
          title: "Completed-Visit Triggers Only (Zero No-Show Pings)",
          description: `Automated invites trigger strictly for completed OPD appointments—never for cancelled slots or no-shows—with per-patient cooldowns.`,
        },
        {
          title: "Unbiased Google Links + Separate Private Feedback",
          description: `Every patient gets a direct 1-tap Google review button (zero sentiment-gating) plus a separate Private Feedback option routed to your clinic's Unresolved Feedback queue.`,
        },
        {
          title: "Zero-PHI AI Reply Drafts",
          description: `Draft policy-safe, non-clinical replies in English, Hindi, or Bengali that never leak diagnoses, phone numbers, or patient medical history on public Google Maps.`,
        },
      ],
      faqs: [
        {
          question: `When are Google review WhatsApp links sent to patients in ${city.name}?`,
          answer: `Requests are scheduled after completed appointments and strictly clamped to 09:00–20:00 IST quiet hours so patients are never disturbed late at night.`,
        },
        {
          question: "How does Synthycon protect patient privacy in public Google review replies?",
          answer: `Every reply passes a deterministic Zero-PHI policy guard that blocks medical terms, diagnoses, phone numbers, and emails before saving or publishing.`,
        },
      ],
    };

    // Page 3: AI Search (GEO) & Booked-OPD Attribution
    const geoSlug = `ai-search-geo-clinic-growth-${city.slug}`;
    pages[geoSlug] = {
      slug: geoSlug,
      title: `AI Search (GEO) & Booked-OPD Attribution for Clinics in ${city.name}`,
      metaTitle: `AI Search (GEO) & OPD Booking Attribution for ${city.name} Clinics | Synthycon`,
      metaDescription: `Get your ${city.name} clinic cited accurately in ChatGPT, Gemini & Perplexity—and track real booked OPD appointments and ₹ revenue instead of vanity clicks.`,
      keywords: [
        `GEO for clinics ${city.name}`,
        `AI search optimization doctors ${city.name}`,
        `clinic booking attribution ${city.name}`,
        `ChatGPT clinic recommendations ${city.name}`,
      ],
      eyebrow: `${city.name.toUpperCase()} AI SEARCH (GEO) & OPD ATTRIBUTION`,
      heroHeading: `Get Cited by ChatGPT & Gemini in ${city.name} — and Count Booked OPD Slots, Not Clicks`,
      heroSubheading: `AI search works best when your local SEO fundamentals are rock solid. Synthycon pairs structured clinic data and verified doctor rosters with real OPD booking attribution across ${city.localities}.`,
      audience: [
        `Growth-focused clinics & multi-specialty centres in ${city.name}`,
        `Founders replacing opaque SEO agencies with real OPD attribution`,
      ],
      primaryCtaHref: "/book-a-demo",
      primaryCtaLabel: `Run Free ${city.name} AI Audit`,
      highlights: [
        {
          title: "Count Booked OPD Appointments, Not Vanity Clicks",
          description: `Filter out bot traffic and link-preview crawlers. Track exact direct OPD bookings and verified service fees from Google Maps and AI discovery.`,
        },
        {
          title: "Structured Clinic Entities & AI Fact Sheets",
          description: `Serve clean MedicalClinic, Physician, and MedicalProcedure JSON-LD alongside a machine-readable /llms.txt grounded in your real timings and fees.`,
        },
        {
          title: "Live Multi-Engine AI Visibility Audit",
          description: `Benchmark how ChatGPT, Gemini, and Perplexity cite your ${city.name} clinic against local competitors and catch wrong fee or timing drift early.`,
        },
      ],
      faqs: [
        {
          question: `What is GEO for clinics in ${city.name}, and do I need it without Local SEO?`,
          answer: `GEO (Generative Engine Optimization) helps AI assistants cite accurate clinic details, but it relies on strong local SEO fundamentals—Google Maps profiles, consistent NAP, real reviews, and verified clinic pages.`,
        },
        {
          question: "How does Synthycon prove ROI to a clinic owner?",
          answer: `Instead of showing only impressions, Synthycon tracks real Google/AI-attributed OPD bookings and verified consultation revenue in your dashboard and weekly summary.`,
        },
      ],
    };
  }

  return pages;
}

export const METRO_LOCAL_GROWTH_SOLUTIONS: Record<string, SolutionPageData> = buildMetroPages();

