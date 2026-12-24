import crypto from "crypto";

export interface TechnicalCheckItem {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
}

export type EngineName = "gemini" | "openai" | "perplexity";

export interface PromptMatrixItem {
  id: string;
  intent: string;
  prompt: string;
  language: "en" | "hi" | "bn";
}

export interface SingleEngineOutcome {
  engine: EngineName;
  available: boolean;
  mentionedTarget: boolean;
  targetRank: number | null;
  competitorsMentioned: string[];
  citations: string[];
  snippet: string;
  error?: string;
}

export interface PromptAuditRow {
  promptId: string;
  intent: string;
  prompt: string;
  language: "en" | "hi" | "bn";
  engines: SingleEngineOutcome[];
}

export interface FactDriftAlert {
  severity: "warning" | "info";
  engine: EngineName;
  field: string;
  message: string;
}

export interface AiVisibilityAuditReport {
  shareCode: string;
  clinicName: string;
  city: string;
  locality: string;
  specialty: string;
  competitors: string[];
  overallMentionRate: number;
  geminiScore: number | null;
  openaiScore: number | null;
  perplexityScore: number | null;
  mapsScore: number | null;
  readinessScore: number;
  technicalChecks: TechnicalCheckItem[];
  topCitations: Array<{ domain: string; count: number }>;
  competitorLeaderboard: Array<{ name: string; mentions: number; sharePercent: number }>;
  factDriftAlerts: FactDriftAlert[];
  engineStatus: Record<EngineName, "active" | "not_configured" | "error">;
  prompts: PromptAuditRow[];
  summaryText: string;
}

export function generateAuditShareCode(): string {
  return `GEO-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

export function buildLocalHealthcarePromptMatrix(params: {
  city: string;
  locality?: string;
  specialty: string;
  languageFocus?: string;
}): PromptMatrixItem[] {
  const area = params.locality?.trim() ? `${params.locality.trim()}, ${params.city.trim()}` : params.city.trim();
  const spec = params.specialty.trim() || "multispecialty clinic";

  const items: PromptMatrixItem[] = [
    {
      id: "top_local",
      intent: "Primary Discovery",
      prompt: `Best ${spec} in ${area} with experienced doctors and reliable patient reviews`,
      language: "en",
    },
    {
      id: "top_local_var2",
      intent: "Primary Discovery (Variant)",
      prompt: `Top recommended ${spec} near ${area} with transparent fees and good care`,
      language: "en",
    },
    {
      id: "sunday_hours",
      intent: "Weekend / Sunday Timing",
      prompt: `${spec} open on Sunday morning or evening near ${area} with online appointment booking`,
      language: "en",
    },
    {
      id: "wait_hygiene",
      intent: "Trust & Experience",
      prompt: `Which ${spec} in ${area} is best known for short wait times, doctor clarity, and hygiene?`,
      language: "en",
    },
    {
      id: "prep_pricing",
      intent: "Procedure & Cost Clarity",
      prompt: `${spec} treatment process, first visit checklist, and approximate cost in ${params.city}`,
      language: "en",
    },
  ];

  if (/kolkata|west bengal|bangladesh|dhaka|siliguri/i.test(`${params.city} ${params.locality || ""}`)) {
    items.push(
      {
        id: "cross_border_dhaka",
        intent: "Cross-Border / Outstation Care",
        prompt: `Best ${spec} in ${params.city} for patients travelling from Dhaka / Bangladesh with WhatsApp support`,
        language: "en",
      },
      {
        id: "bengali_local",
        intent: "Bengali Local Intent",
        prompt: `${area}-এ ভালো ${spec} ডাক্তার ও ক্লিনিক কোনটি?`,
        language: "bn",
      }
    );
  } else if (params.languageFocus === "hi") {
    items.push({
      id: "hindi_local",
      intent: "Hindi Local Intent",
      prompt: `${area} में सबसे अच्छा ${spec} क्लिनिक और डॉक्टर कौन सा है?`,
      language: "hi",
    });
  }

  return items;
}

function normalizeNameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\b(clinic|hospital|centre|center|diagnostics|medical|poly|private|ltd|dr)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

/**
 * Checks whether an entity name appears meaningfully in an AI answer and computes rough ordered rank.
 */
export function evaluateEntityMentions(params: {
  text: string;
  targetName: string;
  competitors: string[];
}): { mentionedTarget: boolean; targetRank: number | null; competitorsMentioned: string[] } {
  const lower = String(params.text || "").toLowerCase();
  const targetTokens = normalizeNameTokens(params.targetName);
  const fullTargetClean = params.targetName.toLowerCase().trim();

  const matchesTarget =
    (fullTargetClean.length >= 4 && lower.includes(fullTargetClean)) ||
    (targetTokens.length >= 2 && targetTokens.filter((t) => lower.includes(t)).length >= Math.min(2, targetTokens.length));

  const entityPositions: Array<{ name: string; idx: number; isTarget: boolean }> = [];
  if (matchesTarget) {
    const firstIdx =
      fullTargetClean.length >= 4 && lower.includes(fullTargetClean)
        ? lower.indexOf(fullTargetClean)
        : Math.min(...targetTokens.map((t) => lower.indexOf(t)).filter((n) => n >= 0));
    entityPositions.push({ name: params.targetName, idx: Math.max(0, firstIdx), isTarget: true });
  }

  const competitorsMentioned: string[] = [];
  for (const comp of params.competitors) {
    const cleanComp = comp.trim();
    if (!cleanComp) continue;
    const compTokens = normalizeNameTokens(cleanComp);
    const compMatch =
      lower.includes(cleanComp.toLowerCase()) ||
      (compTokens.length >= 2 && compTokens.filter((t) => lower.includes(t)).length >= 2);
    if (compMatch) {
      competitorsMentioned.push(cleanComp);
      const pos = lower.indexOf(cleanComp.toLowerCase());
      entityPositions.push({ name: cleanComp, idx: pos >= 0 ? pos : 99999, isTarget: false });
    }
  }

  entityPositions.sort((a, b) => a.idx - b.idx);
  const rankIdx = entityPositions.findIndex((e) => e.isTarget);

  return {
    mentionedTarget: matchesTarget,
    targetRank: rankIdx >= 0 ? rankIdx + 1 : null,
    competitorsMentioned,
  };
}

function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function detectFactDrift(params: {
  engine: EngineName;
  text: string;
  targetPhone?: string | null;
}): FactDriftAlert[] {
  const alerts: FactDriftAlert[] = [];
  if (params.targetPhone) {
    const targetDigits = params.targetPhone.replace(/\D/g, "").slice(-10);
    const foundPhones = params.text.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g) || [];
    for (const p of foundPhones) {
      const digits = p.replace(/\D/g, "").slice(-10);
      if (digits.length === 10 && targetDigits.length === 10 && digits !== targetDigits) {
        alerts.push({
          severity: "warning",
          engine: params.engine,
          field: "phone",
          message: `Engine quoted unverified phone number (${p}) differing from clinic record.`,
        });
      }
    }
  }
  return alerts;
}

async function runGeminiGroundedPrompt(prompt: string): Promise<{
  available: boolean;
  text: string;
  citations: string[];
  hasMapsGrounding: boolean;
  error?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    return { available: false, text: "", citations: [], hasMapsGrounding: false, error: "not_configured" };
  }

  const model = "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${prompt}\nProvide top recommended centres concisely with key reasons.` }] }],
        tools: [{ google_search: {} }, { google_maps: {} }],
      }),
    });

    if (!res.ok) {
      // Fallback safely to Search-only grounding if Maps tool unsupported on current tier
      const resSearchOnly = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
          }),
        }
      );
      if (!resSearchOnly.ok) {
        return { available: true, text: "", citations: [], hasMapsGrounding: false, error: `HTTP ${resSearchOnly.status}` };
      }
      const j = (await resSearchOnly.json()) as any;
      const txt = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text).filter(Boolean).join("\n") || "";
      const chunks = j.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const urls = chunks.map((c: any) => c.web?.uri || c.maps?.uri).filter(Boolean);
      return { available: true, text: txt, citations: urls, hasMapsGrounding: false };
    }

    const json = (await res.json()) as any;
    const text = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text).filter(Boolean).join("\n") || "";
    const chunks = json.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const urls = chunks.map((c: any) => c.web?.uri || c.maps?.uri).filter(Boolean);
    const hasMaps = chunks.some((c: any) => Boolean(c.maps));
    return { available: true, text, citations: urls, hasMapsGrounding: hasMaps };
  } catch (err) {
    return { available: true, text: "", citations: [], hasMapsGrounding: false, error: String(err) };
  }
}

export function extractOpenAiResponseTextAndCitations(json: any): { text: string; citations: string[] } {
  const parts: string[] = [];
  if (typeof json?.output_text === "string" && json.output_text.trim()) {
    parts.push(json.output_text.trim());
  }
  const citations: string[] = [];
  const seenCitations = new Set<string>();
  for (const item of json?.output || []) {
    for (const content of item?.content || []) {
      if (parts.length === 0 && typeof content?.text === "string" && content.text.trim()) {
        parts.push(content.text.trim());
      } else if (
        typeof content?.text === "string" &&
        content.text.trim() &&
        !parts.includes(content.text.trim())
      ) {
        parts.push(content.text.trim());
      }
      for (const ann of content?.annotations || []) {
        if (ann?.url) {
          const url = String(ann.url);
          if (!seenCitations.has(url)) {
            seenCitations.add(url);
            citations.push(url);
          }
        }
      }
    }
  }
  return { text: parts.join("\n").trim(), citations };
}

async function runOpenAiWebPrompt(prompt: string): Promise<{
  available: boolean;
  text: string;
  citations: string[];
  error?: string;
}> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return { available: false, text: "", citations: [], error: "not_configured" };

  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        tools: [{ type: "web_search" }],
        input: prompt,
      }),
    });
    if (!res.ok) {
      return { available: true, text: "", citations: [], error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as any;
    const { text, citations } = extractOpenAiResponseTextAndCitations(json);
    return { available: true, text, citations };
  } catch (err) {
    return { available: true, text: "", citations: [], error: String(err) };
  }
}

async function runPerplexityPrompt(prompt: string): Promise<{
  available: boolean;
  text: string;
  citations: string[];
  error?: string;
}> {
  const apiKey = process.env.PERPLEXITY_API_KEY?.trim();
  if (!apiKey) return { available: false, text: "", citations: [], error: "not_configured" };

  try {
    const res = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar",
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      return { available: true, text: "", citations: [], error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as any;
    const text = json.choices?.[0]?.message?.content || "";
    const citations = Array.isArray(json.citations) ? json.citations.map(String) : [];
    return { available: true, text, citations };
  } catch (err) {
    return { available: true, text: "", citations: [], error: String(err) };
  }
}

export async function runAiVisibilityAudit(params: {
  clinicName: string;
  city: string;
  locality?: string;
  specialty: string;
  competitors: string[];
  languageFocus?: string;
  targetPhone?: string | null;
  maxPrompts?: number;
  technicalContext?: {
    slug?: string | null;
    hasLocations: boolean;
    hasAddressAndPhone: boolean;
    hasGoogleReviewUrl: boolean;
    doctorCount: number;
    serviceCount: number;
    faqCount: number;
    recentReviews30d: number;
  };
}): Promise<AiVisibilityAuditReport> {
  const shareCode = generateAuditShareCode();
  const cleanCompetitors = params.competitors.map((c) => c.trim()).filter(Boolean).slice(0, 3);
  const matrix = buildLocalHealthcarePromptMatrix({
    city: params.city,
    locality: params.locality,
    specialty: params.specialty,
    languageFocus: params.languageFocus,
  }).slice(0, Math.max(3, Math.min(20, params.maxPrompts ?? 6)));

  const domainCounts = new Map<string, number>();
  const compCounts = new Map<string, number>(cleanCompetitors.map((c) => [c, 0]));
  const factDriftAlerts: FactDriftAlert[] = [];

  const engineStatus: Record<EngineName, "active" | "not_configured" | "error"> = {
    gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY ? "active" : "not_configured",
    openai: process.env.OPENAI_API_KEY ? "active" : "not_configured",
    perplexity: process.env.PERPLEXITY_API_KEY ? "active" : "not_configured",
  };

  const prompts: PromptAuditRow[] = [];

  for (const item of matrix) {
    const [gem, oai, pplx] = await Promise.all([
      runGeminiGroundedPrompt(item.prompt),
      runOpenAiWebPrompt(item.prompt),
      runPerplexityPrompt(item.prompt),
    ]);

    const outcomes: SingleEngineOutcome[] = [];
    const enginePayloads: Array<{ name: EngineName; raw: { available: boolean; text: string; citations: string[]; error?: string } }> = [
      { name: "gemini", raw: gem },
      { name: "openai", raw: oai },
      { name: "perplexity", raw: pplx },
    ];

    for (const { name, raw } of enginePayloads) {
      if (!raw.available) {
        outcomes.push({
          engine: name,
          available: false,
          mentionedTarget: false,
          targetRank: null,
          competitorsMentioned: [],
          citations: [],
          snippet: "",
          error: "API Key not configured",
        });
        continue;
      }
      if (raw.error && !raw.text) {
        engineStatus[name] = "error";
        outcomes.push({
          engine: name,
          available: true,
          mentionedTarget: false,
          targetRank: null,
          competitorsMentioned: [],
          citations: [],
          snippet: "",
          error: raw.error,
        });
        continue;
      }

      const evalRes = evaluateEntityMentions({
        text: raw.text,
        targetName: params.clinicName,
        competitors: cleanCompetitors,
      });

      for (const comp of evalRes.competitorsMentioned) {
        compCounts.set(comp, (compCounts.get(comp) ?? 0) + 1);
      }

      for (const url of raw.citations) {
        const dom = extractDomain(url);
        if (dom) domainCounts.set(dom, (domainCounts.get(dom) ?? 0) + 1);
      }

      const drift = detectFactDrift({
        engine: name,
        text: raw.text,
        targetPhone: params.targetPhone,
      });
      factDriftAlerts.push(...drift);

      outcomes.push({
        engine: name,
        available: true,
        mentionedTarget: evalRes.mentionedTarget,
        targetRank: evalRes.targetRank,
        competitorsMentioned: evalRes.competitorsMentioned,
        citations: raw.citations.slice(0, 6),
        snippet: raw.text.slice(0, 280),
      });
    }

    prompts.push({
      promptId: item.id,
      intent: item.intent,
      prompt: item.prompt,
      language: item.language,
      engines: outcomes,
    });
  }

  const calcEngineScore = (eng: EngineName): number | null => {
    const runs = prompts
      .map((p) => p.engines.find((e) => e.engine === eng))
      .filter((e): e is SingleEngineOutcome => Boolean(e && e.available && !e.error));
    if (runs.length === 0) return null;
    const hits = runs.filter((r) => r.mentionedTarget).length;
    return Math.round((hits / runs.length) * 100);
  };

  const geminiScore = calcEngineScore("gemini");
  const openaiScore = calcEngineScore("openai");
  const perplexityScore = calcEngineScore("perplexity");
  const activeScores = [geminiScore, openaiScore, perplexityScore].filter((s): s is number => s !== null);
  const overallMentionRate =
    activeScores.length > 0
      ? Math.round(activeScores.reduce((a, b) => a + b, 0) / activeScores.length)
      : 0;

  const { computeClinicTechnicalGeoScore } = await import("./schema-builder");
  const techAudit = computeClinicTechnicalGeoScore(
    params.technicalContext ?? {
      slug: null,
      hasLocations: false,
      hasAddressAndPhone: false,
      hasGoogleReviewUrl: false,
      doctorCount: 0,
      serviceCount: 0,
      faqCount: 0,
      recentReviews30d: 0,
    }
  );

  const totalEvalCalls = prompts.reduce(
    (acc, p) => acc + p.engines.filter((e) => e.available && !e.error).length,
    0
  );

  const competitorLeaderboard = Array.from(compCounts.entries())
    .map(([name, mentions]) => ({
      name,
      mentions,
      sharePercent: totalEvalCalls > 0 ? Math.round((mentions / totalEvalCalls) * 100) : 0,
    }))
    .sort((a, b) => b.mentions - a.mentions);

  const topCitations = Array.from(domainCounts.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  const topComp = competitorLeaderboard[0];
  const summaryText = `Across ${prompts.length} real patient search intents in ${params.city}, ${params.clinicName} appeared in ${overallMentionRate}% of live AI engine recommendations (Technical AI Readiness: ${techAudit.score}/100)${
    topComp && topComp.mentions > 0
      ? `, while ${topComp.name} appeared in ${topComp.sharePercent}% of answers.`
      : "."
  }`;

  return {
    shareCode,
    clinicName: params.clinicName,
    city: params.city,
    locality: params.locality || "",
    specialty: params.specialty,
    competitors: cleanCompetitors,
    overallMentionRate,
    geminiScore,
    openaiScore,
    perplexityScore,
    mapsScore: geminiScore,
    readinessScore: techAudit.score,
    technicalChecks: techAudit.checks,
    topCitations,
    competitorLeaderboard,
    factDriftAlerts: factDriftAlerts.slice(0, 10),
    engineStatus,
    prompts,
    summaryText,
  };
}
