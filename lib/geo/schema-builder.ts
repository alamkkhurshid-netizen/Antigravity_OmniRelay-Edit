const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

export interface ClinicEntityInput {
  id: string;
  name: string;
  slug: string;
  category?: string | null;
  phone?: string | null;
  customDomain?: string | null;
  locations: Array<{
    id: string;
    name: string;
    phone?: string | null;
    address?: Record<string, string> | null;
    google_maps_url?: string | null;
  }>;
  doctors: Array<{
    id: string;
    name: string;
    specialization?: string | null;
    qualifications?: string | null;
  }>;
  services: Array<{
    id: string;
    name: string;
    description?: string | null;
    price_paise?: number | null;
    duration_minutes?: number | null;
  }>;
  faqs: Array<{
    question: string;
    answer: string;
  }>;
}

export function buildClinicEntityJsonLd(clinic: ClinicEntityInput) {
  const baseUrl = `${SITE}/clinics/${encodeURIComponent(clinic.slug)}`;
  const bookingUrl = `${SITE}/book/${encodeURIComponent(clinic.slug)}`;
  const isDiagnostic = /diag|lab|path|imaging|mri|scan/i.test(
    `${clinic.name} ${clinic.category || ""}`
  );
  const clinicType = isDiagnostic ? "DiagnosticLab" : "MedicalClinic";

  const mainLoc = clinic.locations[0];
  const addr = mainLoc?.address || {};
  const graphNodes: Record<string, unknown>[] = [
    {
      "@type": clinicType,
      "@id": `${baseUrl}#clinic`,
      name: clinic.name,
      url: baseUrl,
      telephone: mainLoc?.phone || clinic.phone || undefined,
      priceRange: "₹₹",
      address: mainLoc
        ? {
            "@type": "PostalAddress",
            streetAddress: addr.line1 || addr.street || mainLoc.name,
            addressLocality: addr.city || "",
            addressRegion: addr.state || "",
            postalCode: addr.postal_code || "",
            addressCountry: "IN",
          }
        : undefined,
      availableLanguage: [
        { "@type": "Language", name: "English" },
        { "@type": "Language", name: "Hindi" },
        { "@type": "Language", name: "Bengali" },
      ],
      sameAs: clinic.locations
        .map((l) => l.google_maps_url)
        .filter((u): u is string => Boolean(u && u.startsWith("http"))),
      potentialAction: {
        "@type": "ReserveAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: bookingUrl,
          actionPlatform: [
            "http://schema.org/DesktopWebPlatform",
            "http://schema.org/MobileWebPlatform",
          ],
        },
        result: {
          "@type": "Reservation",
          name: `Book Appointment at ${clinic.name}`,
        },
      },
    },
  ];

  for (const doc of clinic.doctors.slice(0, 20)) {
    graphNodes.push({
      "@type": "Physician",
      "@id": `${baseUrl}#doctor-${doc.id}`,
      name: doc.name,
      medicalSpecialty: doc.specialization || "General Medicine",
      worksFor: { "@id": `${baseUrl}#clinic` },
      ...(doc.qualifications ? { description: doc.qualifications } : {}),
    });
  }

  for (const svc of clinic.services.slice(0, 20)) {
    graphNodes.push({
      "@type": "MedicalProcedure",
      "@id": `${baseUrl}#service-${svc.id}`,
      name: svc.name,
      description: svc.description || `${svc.name} consultation and clinical workflow`,
      ...(svc.price_paise != null && svc.price_paise > 0
        ? {
            offers: {
              "@type": "Offer",
              price: String(Math.round(svc.price_paise / 100)),
              priceCurrency: "INR",
            },
          }
        : {}),
    });
  }

  if (clinic.faqs.length > 0) {
    graphNodes.push({
      "@type": "FAQPage",
      "@id": `${baseUrl}#faq`,
      mainEntity: clinic.faqs.slice(0, 15).map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.answer,
        },
      })),
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graphNodes,
  };
}

export interface TechnicalGeoCheckResult {
  score: number;
  checks: Array<{
    key: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

/**
 * Deterministic technical GEO/AEO Readiness Audit (0–100) for a clinic's Synthycon presence.
 */
export function computeClinicTechnicalGeoScore(clinic: {
  slug?: string | null;
  hasLocations: boolean;
  hasAddressAndPhone: boolean;
  hasGoogleReviewUrl: boolean;
  doctorCount: number;
  serviceCount: number;
  faqCount: number;
  recentReviews30d: number;
}): TechnicalGeoCheckResult {
  const checks = [
    {
      key: "ssr_entity_page",
      label: "SSR AI-Readable Entity Page",
      passed: Boolean(clinic.slug),
      detail: clinic.slug ? `/clinics/${clinic.slug} live SSR & schema` : "Public booking slug missing",
    },
    {
      key: "nap_completeness",
      label: "NAP (Name, Address, Phone) Verified",
      passed: clinic.hasLocations && clinic.hasAddressAndPhone,
      detail: clinic.hasAddressAndPhone
        ? "Location address & phone configured"
        : "Complete branch street address and phone",
    },
    {
      key: "doctor_roster_schema",
      label: "Physician Schema Markup",
      passed: clinic.doctorCount > 0,
      detail: `${clinic.doctorCount} bookable specialist(s) exported`,
    },
    {
      key: "procedure_catalog",
      label: "Services & Fee Schema",
      passed: clinic.serviceCount > 0,
      detail: `${clinic.serviceCount} clinical service(s) structured`,
    },
    {
      key: "faq_prep_guides",
      label: "Approved Patient FAQs & Prep Guides",
      passed: clinic.faqCount >= 3,
      detail: `${clinic.faqCount} approved knowledge FAQ(s)`,
    },
    {
      key: "google_review_pipeline",
      label: "Google Maps Review Automation Link",
      passed: clinic.hasGoogleReviewUrl,
      detail: clinic.hasGoogleReviewUrl
        ? "Google Review link / Place ID mapped"
        : "Add Google Place ID or Review link",
    },
    {
      key: "review_velocity_30d",
      label: "30-Day Review Velocity Active",
      passed: clinic.recentReviews30d >= 5,
      detail: `${clinic.recentReviews30d} review touchpoints in last 30d`,
    },
  ];

  const weights = [20, 15, 15, 15, 15, 10, 10];
  let score = 0;
  checks.forEach((c, idx) => {
    if (c.passed) score += weights[idx] ?? 10;
  });

  return { score, checks };
}
