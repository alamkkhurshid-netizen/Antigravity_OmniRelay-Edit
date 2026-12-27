export type ReplyLanguage = "en" | "hi" | "bn";

const CLINICAL_PHI_PATTERNS: RegExp[] = [
  /\b(ivf|icsi|iui|embryo|blastocyst|egg\s*freezing|sperm|fertility\s*treatment|conceive|transfer)\b/i,
  /\b(pregnant|pregnancy|delivery|c-section|cesarean|abortion|miscarriage|ultrasound|sonography)\b/i,
  /\b(mri|ct\s*scan|pet\s*scan|x-?ray|endoscopy|colonoscopy|biopsy|mammography|pathology|hba1c|thyroid|ecg|echo|scan|report|test\s*result)\b/i,
  /\b(diabetes|diabetic|hypertension|blood\s*pressure|bp|sugar|insulin|dengue|tb|tuberculosis|allergy|cancer|tumor|oncology|chemo|dialysis|cardiac|angioplasty|stent|fracture|admitted|icu)\b/i,
  /\b(surgery|operation|root\s*canal|dental\s*implant|extraction|braces|crown|filling|cataract|lasik)\b/i,
  /\b(vaccine|vaccination|immunization|pcv|rotavirus|tdap|prescription|medication|dosage|tablet|injection)\b/i,
  /\b(depression|anxiety|psychiatric|therapy|hiv|std|infection|fever|diagnosis|prognosis|condition)\b/i,
  /(मधुमेह|शुगर|सुगर|बीपी|इंसुलिन|ऑपरेशन|सर्जरी|प्रेगनेंसी|डिलीवरी|रिपोर्ट|जांच|एक्स-रे|दवा|गोली|इंजेक्शन|बुखार|एलर्जी|डेंगू|भर्ती|আইভিএফ|ডায়াবেটিস|ব্লাড\s*সুগার|অপারেশন|সার্জারি|রিপোর্ট|ওষুধ|ইনজেকশন|প্রেগন্যান্সি|জ্বর|অ্যালার্জি|ডেঙ্গু)/,
  /(?:\+?\d[\d\s-]{8,14}\d|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
];

const SOLICITATION_OR_URL_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\b(?:wa\.me\/|[a-z0-9-]+\.(?:com|in|org|net|co|io|health|care))\b/i,
  /\b(\d+%\s*off|discount|coupon|promo\s*code|voucher|cashback|free\s*consultation|special\s*offer)\b/i,
];

export interface PhiGuardResult {
  safe: boolean;
  violations: string[];
}

/**
 * Deterministic Zero-PHI + Anti-Solicitation guardrail for public Google Business Profile replies.
 * Blocks confirming any diagnosis, procedure, test, medication, URL, or promotional offer.
 */
export function validateZeroPhiReviewReply(text: string): PhiGuardResult {
  const clean = String(text || "").trim();
  const violations: string[] = [];

  if (!clean || clean.length < 8) {
    violations.push("Reply text is too short.");
  }

  for (const rx of CLINICAL_PHI_PATTERNS) {
    const m = clean.match(rx);
    if (m) {
      violations.push(`Contains clinical/PHI term ("${m[0]}") which is prohibited in public review replies.`);
    }
  }

  for (const rx of SOLICITATION_OR_URL_PATTERNS) {
    const m = clean.match(rx);
    if (m) {
      violations.push(`Contains link or promotional text ("${m[0]}") which triggers Google policy rejections.`);
    }
  }

  return {
    safe: violations.length === 0,
    violations,
  };
}

function buildSafeTemplateReply(params: {
  clinicName: string;
  reviewerName: string;
  rating: number;
  language: ReplyLanguage;
}): string {
  const name = params.reviewerName?.trim() ? ` ${params.reviewerName.trim()}` : "";
  const clinic = params.clinicName?.trim() || "our team";

  if (params.language === "hi") {
    if (params.rating <= 3) {
      return `नमस्ते${name}, अपनी प्रतिक्रिया साझा करने के लिए धन्यवाद। ${clinic} में हम हर मरीज के अनुभव को बेहतर बनाने के लिए प्रतिबद्ध हैं। कृपया अपने सुझाव हमारे फ्रंट डेस्क से साझा करें ताकि हम तुरंत सहायता कर सकें।`;
    }
    return `नमस्ते${name}, आपके सकारात्मक शब्दों के लिए हार्दिक धन्यवाद! ${clinic} में हमारी टीम हमेशा सहज, स्पष्ट और समय पर सेवा देने के लिए तत्पर है।`;
  }

  if (params.language === "bn") {
    if (params.rating <= 3) {
      return `নমস্কার${name}, আপনার মূল্যবান মতামতের জন্য ধন্যবাদ। ${clinic}-এ আমরা সবসময় সেবার মান আরও উন্নত করতে সচেষ্ট। অনুগ্রহ করে আমাদের হেল্পডেস্কে যোগাযোগ করলে আমরা বিষয়টি দ্রুত সমাধান করতে পারব।`;
    }
    return `নমস্কার${name}, আপনার সুন্দর মতামতের জন্য আন্তরিক ধন্যবাদ! ${clinic}-এ আমাদের পুরো টিম সবসময় যত্নশীল ও সুশৃঙ্খল সেবা দিতে প্রতিশ্রুতিবদ্ধ।`;
  }

  if (params.rating <= 3) {
    return `Thank you for sharing your feedback,${name || ""}. At ${clinic}, we take every experience seriously and continuously work to improve wait times and front-desk coordination. Please reach out to our patient relations desk directly so we can assist you promptly.`;
  }
  return `Thank you very much for your kind words,${name || ""}! Our entire team at ${clinic} is glad you had a smooth and comfortable visit. We appreciate your trust in our care team.`;
}

export async function draftZeroPhiReviewReply(params: {
  clinicName: string;
  reviewerName: string;
  rating: number;
  reviewText: string;
  language?: ReplyLanguage;
}): Promise<{ draft: string; language: ReplyLanguage; phiGuardPassed: boolean; usedFallback: boolean }> {
  const language: ReplyLanguage = params.language === "hi" || params.language === "bn" ? params.language : "en";
  const safeTemplate = buildSafeTemplateReply({ ...params, language });

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return { draft: safeTemplate, language, phiGuardPassed: true, usedFallback: true };
  }

  const langLabel = language === "hi" ? "Hindi" : language === "bn" ? "Bengali" : "English";
  const prompt = [
    `Write a warm, concise (max 55 words) public Google Business Profile owner reply in ${langLabel} for ${params.clinicName}.`,
    `Reviewer: ${params.reviewerName || "Patient"} | Rating: ${params.rating}/5`,
    `Review excerpt: "${String(params.reviewText || "").slice(0, 350)}"`,
    `CRITICAL PRIVACY & GOOGLE POLICY RULES:`,
    `1. NEVER mention, confirm, or hint at any medical procedure, scan, diagnosis, doctor treatment, illness, or visit reason—even if the reviewer wrote it.`,
    `2. Only appreciate general hospitality, staff helpfulness, punctuality, clarity, or cleanliness.`,
    `3. NEVER include any URLs, phone numbers, discounts, or promotional offers.`,
    `4. Output ONLY the reply text cleanly.`,
  ].join("\n");

  try {
    const { fetchWithGeminiFallback } = await import("@/lib/ai/model-resolver");
    const { response } = await fetchWithGeminiFallback({
      apiKey,
      preferredModel: "gemini-flash-lite-latest",
      buildUrl: (m) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
      body: { contents: [{ parts: [{ text: prompt }] }] },
    });

    if (response?.ok) {
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const candidate = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      const check = validateZeroPhiReviewReply(candidate);
      if (candidate && check.safe) {
        return { draft: candidate, language, phiGuardPassed: true, usedFallback: false };
      }
    }
  } catch {
    // Fall back deterministically to safe template
  }

  return { draft: safeTemplate, language, phiGuardPassed: true, usedFallback: true };
}

/**
 * Policy-safe, topic-prompted post-visit WhatsApp review request copy (zero review gating).
 */
export function buildTopicPromptedReviewMessage(params: {
  customerName: string;
  orgName: string;
  landingUrl: string;
}): string {
  const name = params.customerName?.trim() || "there";
  return `Hi ${name}, thank you for visiting ${params.orgName}! If you have 30 seconds, feel free to share how your waiting time, doctor clarity, or visit comfort went on Google Maps: ${params.landingUrl}`;
}
