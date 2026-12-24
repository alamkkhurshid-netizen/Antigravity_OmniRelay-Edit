export type AttributionChannelGroup =
  | "chatgpt"
  | "perplexity"
  | "gemini"
  | "google_maps"
  | "bing_copilot"
  | "whatsapp"
  | "organic_or_direct";

export interface AppointmentAttribution {
  channel_group: AttributionChannelGroup;
  source?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  referrer_domain?: string | null;
  captured_at: string;
}

export function classifyAiAttribution(input: {
  source?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
}): AppointmentAttribution {
  const src = String(input.utmSource || input.source || "").toLowerCase().trim();
  const ref = String(input.referrer || "").toLowerCase().trim();
  const combined = `${src} ${ref}`;

  let channel: AttributionChannelGroup = "organic_or_direct";
  if (/chatgpt|openai\.com/.test(combined)) {
    channel = "chatgpt";
  } else if (/perplexity/.test(combined)) {
    channel = "perplexity";
  } else if (/gemini|bard/.test(combined)) {
    channel = "gemini";
  } else if (/gbp|google_maps|maps\.google|gmb/.test(combined)) {
    channel = "google_maps";
  } else if (/bing|copilot/.test(combined)) {
    channel = "bing_copilot";
  } else if (/whatsapp/.test(combined)) {
    channel = "whatsapp";
  }

  let refDomain: string | null = null;
  if (ref) {
    try {
      refDomain = new URL(ref).hostname.replace(/^www\./, "");
    } catch {
      refDomain = ref.slice(0, 80);
    }
  }

  return {
    channel_group: channel,
    source: input.source?.slice(0, 60) || null,
    utm_source: input.utmSource?.slice(0, 60) || null,
    utm_medium: input.utmMedium?.slice(0, 60) || null,
    utm_campaign: input.utmCampaign?.slice(0, 80) || null,
    referrer_domain: refDomain,
    captured_at: new Date().toISOString(),
  };
}
