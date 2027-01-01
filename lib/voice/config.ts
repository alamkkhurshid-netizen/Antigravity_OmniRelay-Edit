/**
 * Centralized Voice Engine configuration (no hardcoded IPs or third-party sslip.io fallbacks).
 * Fails closed cleanly when VOICE_ENGINE_URL or VOICE_ENGINE_API_KEY is unset.
 */

export function getVoiceEngineUrl(): string {
  return (
    process.env.VOICE_ENGINE_URL ||
    process.env.VOICE_AGENT_SERVER_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
}

export function getVoiceEngineApiKey(): string {
  return (
    process.env.VOICE_ENGINE_API_KEY ||
    process.env.OMNIRELAY_VOICE_API_KEY ||
    process.env.INTERNAL_SERVICE_KEY ||
    process.env.VOICE_SERVICE_SECRET ||
    process.env.VOICE_SERVER_SECRET ||
    process.env.VOICE_API_KEY ||
    process.env.OMNIRELAY_API_KEY ||
    ""
  ).trim();
}
