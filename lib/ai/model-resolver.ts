/**
 * Shared dynamic AI model resolver for Gemini and Groq.
 * Automatically handles deprecated/retired model IDs (HTTP 404 / model_not_found)
 * by trying rolling aliases and querying the live /models catalog with a 12h cache.
 */

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

let geminiCache: { model: string; expiresAt: number } | null = null;
let groqCache: { model: string; expiresAt: number } | null = null;

/** Sanitize an API key or model env value against accidental quotes, whitespace, or VAR= prefixes. */
export function cleanEnvValue(raw: string | undefined | null, envName?: string): string {
  if (!raw) return "";
  let cleaned = String(raw).trim();
  if (envName) {
    const prefix = `${envName}=`;
    if (cleaned.toUpperCase().startsWith(prefix.toUpperCase())) {
      cleaned = cleaned.slice(prefix.length).trim();
    }
  }
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function isModelUnavailableStatus(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  const low = bodyText.toLowerCase();
  return (
    low.includes("model_not_found") ||
    low.includes("no longer available") ||
    low.includes("not found") ||
    low.includes("deprecated")
  );
}

function uniqueModels(list: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = cleanEnvValue(item);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/** Query Google Generative Language API for currently live text/chat Gemini models. */
async function discoverLiveGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const skip = [
      "tts",
      "image",
      "nano-banana",
      "lyria",
      "robotics",
      "computer-use",
      "transcribe",
      "embedding",
      "gemma",
    ];
    const candidates = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((id) => id.startsWith("gemini-") && !skip.some((s) => id.includes(s)));

    // Prefer lite/flash latest and newest numeric flash versions first
    return candidates.sort((a, b) => {
      const score = (id: string) => {
        if (id === "gemini-flash-lite-latest") return 100;
        if (id === "gemini-flash-latest") return 95;
        if (id.includes("flash-lite")) return 85;
        if (id.includes("flash")) return 80;
        return 50;
      };
      return score(b) - score(a) || b.localeCompare(a);
    });
  } catch {
    return [];
  }
}

/** Execute a Gemini generateContent or streamGenerateContent fetch with automatic model fallback. */
export async function fetchWithGeminiFallback({
  apiKey,
  preferredModel,
  pinPreferredModel = false,
  buildUrl,
  body,
  useQueryKey = false,
}: {
  apiKey: string;
  preferredModel?: string;
  pinPreferredModel?: boolean;
  buildUrl: (model: string) => string;
  body: Record<string, unknown>;
  useQueryKey?: boolean;
}): Promise<{ response: Response | null; model: string; lastStatus: number }> {
  const cleanKey = cleanEnvValue(apiKey, "GEMINI_API_KEY");
  if (!cleanKey) {
    return { response: null, model: "", lastStatus: 0 };
  }

  const now = Date.now();
  const initialCandidates = pinPreferredModel
    ? uniqueModels([
        preferredModel,
        cleanEnvValue(process.env.GEMINI_MODEL),
        "gemini-flash-latest",
        "gemini-flash-lite-latest",
      ])
    : uniqueModels([
        geminiCache && geminiCache.expiresAt > now ? geminiCache.model : null,
        cleanEnvValue(process.env.GEMINI_MODEL),
        preferredModel,
        "gemini-flash-lite-latest",
        "gemini-flash-latest",
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
      ]);

  let lastResponse: Response | null = null;
  let lastStatus = 0;
  let sawModelError = false;

  const tryList = async (models: string[], tried: Set<string>) => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);
      const url = useQueryKey
        ? `${buildUrl(model)}${buildUrl(model).includes("?") ? "&" : "?"}key=${encodeURIComponent(cleanKey)}`
        : buildUrl(model);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (!useQueryKey) headers["x-goog-api-key"] = cleanKey;

      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      }).catch(() => null);

      if (!res) continue;
      lastResponse = res;
      lastStatus = res.status;

      if (res.ok) {
        geminiCache = { model, expiresAt: Date.now() + CACHE_TTL_MS };
        return { response: res, model, lastStatus };
      }

      const errText = await res.clone().text().catch(() => "");
      if (isModelUnavailableStatus(res.status, errText)) {
        sawModelError = true;
        if (geminiCache?.model === model) geminiCache = null;
        continue;
      }

      // Auth / quota / bad request — don't hammer remaining models unnecessarily
      return { response: res, model, lastStatus };
    }
    return null;
  };

  const tried = new Set<string>();
  const firstPass = await tryList(initialCandidates, tried);
  if (firstPass) return firstPass;

  if (sawModelError) {
    const discovered = await discoverLiveGeminiModels(cleanKey);
    const secondPass = await tryList(discovered.slice(0, 5), tried);
    if (secondPass) return secondPass;
  }

  return { response: lastResponse, model: initialCandidates[0] || "", lastStatus };
}

/** Resolve an active Gemini model ID (for SDK callers like @google/generative-ai). */
export async function resolveGeminiModelName(
  apiKey: string,
  preferredModel?: string
): Promise<string> {
  const now = Date.now();
  if (geminiCache && geminiCache.expiresAt > now) {
    return geminiCache.model;
  }
  const envModel = cleanEnvValue(process.env.GEMINI_MODEL);
  if (envModel) return envModel;

  const cleanKey = cleanEnvValue(apiKey, "GEMINI_API_KEY");
  if (cleanKey) {
    const discovered = await discoverLiveGeminiModels(cleanKey);
    if (discovered.length > 0) {
      geminiCache = { model: discovered[0], expiresAt: now + CACHE_TTL_MS };
      return discovered[0];
    }
  }
  return preferredModel || "gemini-flash-lite-latest";
}

async function discoverLiveGroqChatModels(apiKey: string, maxTokens: number): Promise<string[]> {
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const exclude = ["whisper", "orpheus", "prompt-guard", "safeguard"];
    return (data.data || [])
      .map((m) => String(m.id || ""))
      .filter((id) => {
        if (!id || exclude.some((e) => id.includes(e))) return false;
        // gpt-oss reasoning models often exhaust short max_tokens in internal reasoning
        if (maxTokens < 400 && id.includes("gpt-oss")) return false;
        return true;
      })
      .sort((a, b) => {
        const score = (id: string) => {
          if (id.includes("qwen")) return 95;
          if (id.includes("llama-3.3")) return 90;
          if (id.includes("llama")) return 80;
          return 50;
        };
        return score(b) - score(a) || b.localeCompare(a);
      });
  } catch {
    return [];
  }
}

/** Execute a Groq chat completion fetch with automatic active-model discovery fallback. */
export async function fetchWithGroqFallback({
  apiKey,
  preferredModel,
  bodyWithoutModel,
}: {
  apiKey: string;
  preferredModel?: string;
  bodyWithoutModel: Record<string, unknown>;
}): Promise<{ response: Response | null; model: string; lastStatus: number }> {
  const cleanKey = cleanEnvValue(apiKey, "GROQ_API_KEY");
  if (!cleanKey) {
    return { response: null, model: "", lastStatus: 0 };
  }

  const maxTokens = Number(bodyWithoutModel.max_tokens || 256);
  const now = Date.now();
  const initialCandidates = uniqueModels([
    groqCache && groqCache.expiresAt > now ? groqCache.model : null,
    cleanEnvValue(process.env.GROQ_RAG_MODEL),
    preferredModel,
    "qwen/qwen3.8-27b",
    "allam-2-7b",
  ]);

  let lastResponse: Response | null = null;
  let lastStatus = 0;
  let sawModelError = false;

  const tryList = async (models: string[], tried: Set<string>) => {
    for (const model of models) {
      if (tried.has(model)) continue;
      tried.add(model);

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cleanKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model, ...bodyWithoutModel }),
        signal: AbortSignal.timeout(12000),
      }).catch(() => null);

      if (!res) continue;
      lastResponse = res;
      lastStatus = res.status;

      if (res.ok) {
        groqCache = { model, expiresAt: Date.now() + CACHE_TTL_MS };
        return { response: res, model, lastStatus };
      }

      const errText = await res.clone().text().catch(() => "");
      if (isModelUnavailableStatus(res.status, errText)) {
        sawModelError = true;
        if (groqCache?.model === model) groqCache = null;
        continue;
      }

      return { response: res, model, lastStatus };
    }
    return null;
  };

  const tried = new Set<string>();
  const firstPass = await tryList(initialCandidates, tried);
  if (firstPass) return firstPass;

  if (sawModelError) {
    const discovered = await discoverLiveGroqChatModels(cleanKey, maxTokens);
    const secondPass = await tryList(discovered.slice(0, 4), tried);
    if (secondPass) return secondPass;
  }

  return { response: lastResponse, model: initialCandidates[0] || "", lastStatus };
}
