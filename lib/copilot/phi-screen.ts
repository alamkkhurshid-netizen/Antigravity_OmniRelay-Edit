const PHONE_IN_TEXT_RE = /(?:\+?\d[\d\s.\-()]{8,18}\d)/;
const EMAIL_IN_TEXT_RE = /[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,128}\.[a-z]{2,12}/i;
const ABHA_IN_TEXT_RE = /\b\d{2}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b[a-z0-9._-]{3,64}@(?:abdm|sbx)\b/i;

/**
 * Pure, browser-safe Zero-PHI advisory screening for broadcast draft notes.
 * Contains zero Node.js imports so Client Components can run it locally without
 * transmitting draft text over HTTP or pulling node:crypto into browser bundles.
 */
export function screenBroadcastNoteForPhi(rawText: string): string[] {
  const text = String(rawText ?? "").slice(0, 2000);
  const findings: string[] = [];
  if (!text) return findings;
  if (PHONE_IN_TEXT_RE.test(text)) findings.push("Possible phone number detected");
  if (EMAIL_IN_TEXT_RE.test(text)) findings.push("Possible email address detected");
  if (ABHA_IN_TEXT_RE.test(text)) findings.push("Possible ABHA ID or health address detected");
  return findings;
}
