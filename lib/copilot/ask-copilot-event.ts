export const ASK_COPILOT_EVENT = "synthycon:ask-copilot";

export interface AskCopilotPayload {
  title: string;
  message: string;
  sourcePage: string;
  alertCode?: string;
  errorCode?: string;
  eventSource?: string;
  category?: string;
  destinationHref?: string;
}

const MAX_PROMPT_LENGTH = 760;
const SAFE_INTERNAL_PATH_RE = /^\/(?:app|book|pricing|patient)(?:\/[a-zA-Z0-9._-]+)*$/;

const STATIC_CATEGORY_GUIDE_QUERIES: Record<string, string> = {
  agent_draft: "Action Centre AI draft alert wallet WhatsApp channel troubleshooting",
  booking_approval: "How to review pending WhatsApp booking approval in Action Centre",
  waitlist: "How to manage appointment waitlist requests in Action Centre",
  care_task: "How to manage patient follow-up care tasks in Action Centre",
  care_retry: "How to review and retry failed care reminder messages",
  appointment_retry: "How to review and retry failed appointment reminder messages",
  emergency_recipient: "How to resolve failed emergency broadcast recipient alerts",
  carrier_recovery: "How to handle carrier recovery tasks and retry outbound calls",
  schedule_disruption: "How to resolve doctor schedule disruption and notify patients",
  blocked: "Why is a notification or reminder blocked in Action Centre",
};

/**
 * Safely decodes percent-encoding up to once (prevents double-encoded bypasses in regex checks).
 */
function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Validates and strips query strings/fragments from internal routes so no free-text
 * params (e.g. ?reason=... or ?phone=...) ever leak into Copilot prompts.
 */
export function sanitizeSafeRoutePath(raw?: string): string {
  if (!raw) return "";
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === "#" || trimmed.includes("\\")) return "";
  const pathname = trimmed.split(/[?#]/, 1)[0] ?? "";
  return SAFE_INTERNAL_PATH_RE.test(pathname) ? pathname : "";
}

/**
 * Strips likely PII/PHI, healthcare IDs, handles, and secrets from operational alert strings.
 * Preserves harmless clinic amounts and counts (e.g., "₹0", "₹500", "2 alerts").
 */
export function sanitizeAlertTextForCopilot(raw: string): string {
  let out = safeDecode(String(raw ?? ""));
  out = out
    // API keys / JWTs / bearer tokens
    .replace(/\bBearer\s+[A-Za-z0-9._\-~+/]+=*/gi, "[redacted-secret]")
    .replace(/\b(?:sk|rk|pk|whsec)_[A-Za-z0-9_\-]{12,}\b/g, "[redacted-secret]")
    .replace(/\bAIza[0-9A-Za-z\-_]{20,}\b/g, "[redacted-secret]")
    .replace(/\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{6,}\b/g, "[redacted-secret]")
    // Email addresses AND no-dot ABHA handles (e.g., user@abdm, name@sbx)
    .replace(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*/gi, "[redacted-email]")
    // Spaced/hyphenated healthcare IDs prefixed with ABHA / Aadhaar / UHID / MRN / PAN
    .replace(
      /\b(?:abha|aadhaar|aadhar|uhid|mrn|pan)\s*[:#-]?\s*[a-z0-9]{2,}(?:[-\s]+[a-z0-9]{2,})*/gi,
      "[redacted-id]"
    )
    // Phone / long digit runs (9+ digits) without swallowing trailing spaces/parens
    .replace(/\+?\d(?:[\s\-().]*\d){8,}/g, "[redacted-number]")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}

/**
 * Returns a strictly static, zero-workspace-data search query for Clinic Core
 * users who fall back to the read-only Product Guide tab.
 */
export function guideFallbackQueryForAlert(payload: AskCopilotPayload): string {
  const code = String(payload.alertCode ?? "").trim().toLowerCase();
  if (code && STATIC_CATEGORY_GUIDE_QUERIES[code]) {
    return STATIC_CATEGORY_GUIDE_QUERIES[code];
  }
  return "Action Centre alerts, failed reminders, wallet balance, and WhatsApp channel troubleshooting";
}

/**
 * Builds a bounded, Zero-PHI alert explanation prompt (<= 760 chars so it
 * always fits inside /api/clinic-copilot's 800-character request guard).
 */
export function buildAskCopilotPrompt(payload: AskCopilotPayload): string {
  const title = sanitizeAlertTextForCopilot(payload.title).slice(0, 140);
  const message = sanitizeAlertTextForCopilot(payload.message).slice(0, 420);
  const sourcePage = sanitizeSafeRoutePath(payload.sourcePage) || "/app";
  const codePart = payload.alertCode ? `\nCode: ${sanitizeAlertTextForCopilot(payload.alertCode).slice(0, 60)}` : "";
  const safeHref = sanitizeSafeRoutePath(payload.destinationHref);
  const routePart = safeHref ? `\nPage link: ${safeHref}` : "";

  const header =
    `[Explain Alert] Explain this alert simply (What it means, Impact, What to do next).` +
    `\nScreen: ${sourcePage}` +
    (title ? `\nAlert: ${title}` : "") +
    codePart +
    routePart;

  const remaining = Math.max(0, MAX_PROMPT_LENGTH - header.length - 12);
  const detailLine = message ? `\nDetails: ${message.slice(0, remaining)}` : "";
  return `${header}${detailLine}`.slice(0, MAX_PROMPT_LENGTH);
}

/**
 * Dispatches a browser-level request to open the global Clinic Copilot / Guide drawer
 * with a prefilled, Zero-PHI alert explanation request.
 */
export function dispatchAskCopilot(payload: AskCopilotPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<AskCopilotPayload>(ASK_COPILOT_EVENT, {
      detail: payload,
    })
  );
}
