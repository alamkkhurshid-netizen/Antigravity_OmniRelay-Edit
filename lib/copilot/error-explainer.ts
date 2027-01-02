import { failureCategoryLabel, whatsappFailure } from "@/lib/whatsapp-delivery";

const SAFE_APP_PATH_RE = /^\/app(?:\/[a-zA-Z0-9._-]+)*$/;

export interface KnownErrorExplanation {
  code: string;
  category: string;
  title: string;
  meaning: string;
  impact: string;
  steps: string[];
  suggestedPath: string;
}

const PAGE_LABELS: Record<string, string> = {
  "/app": "Overview",
  "/app/overview": "Overview",
  "/app/appointments": "Appointments",
  "/app/action-centre": "Action Centre",
  "/app/team": "Team Operations",
  "/app/operations": "Operations & Recovery",
  "/app/integrations": "Integrations & WhatsApp",
  "/app/billing": "Plans & Billing",
  "/app/analytics": "Analytics & Insights",
  "/app/reports": "Reports & Updates",
  "/app/conversations": "Conversations",
  "/app/contacts": "Contacts & Patients",
  "/app/care-plans": "Care Plans",
  "/app/care-reminders": "Care Reminders",
  "/app/campaigns": "Campaigns",
  "/app/reviews": "Reviews, GEO & AEO",
  "/app/vaccines": "Vaccines & Camps",
  "/app/knowledge": "Knowledge Base",
  "/app/settings": "Business Setup",
  "/app/readiness": "Go-Live Readiness",
  "/app/logs": "Activity Logs",
};

const EXTRA_KNOWN_ERRORS: Record<string, Omit<KnownErrorExplanation, "code">> = {
  wallet_low: {
    category: "Billing",
    title: "Wallet balance is below alert threshold",
    meaning: "Your clinic prepaid wallet balance is low, which can pause paid Voice AI calls or billable outbound usage.",
    impact: "Automated paid calls or metered services may pause if the balance hits ₹0.",
    steps: [
      "Open /app/billing to review your live wallet balance and Voice AI minutes.",
      "Recharge securely via Razorpay or Cashfree (UPI, card, or autopay).",
    ],
    suggestedPath: "/app/billing",
  },
  whatsapp_not_live: {
    category: "Connection",
    title: "WhatsApp channel is not in Live mode",
    meaning: "Your WhatsApp Business account is connected but not switched to Live sending yet.",
    impact: "Automated patient confirmations and reminders will not go out until the channel is live.",
    steps: [
      "Open /app/integrations and check your WhatsApp Business connection status.",
      "Confirm Meta approval and switch the channel mode to Live.",
    ],
    suggestedPath: "/app/integrations",
  },
  voice_quota_exhausted: {
    category: "Billing",
    title: "Voice AI minutes quota exhausted",
    meaning: "Your included monthly Voice AI minutes and wallet buffer are used up.",
    impact: "Outbound and AI receptionist voice calls are temporarily paused.",
    steps: [
      "Open /app/billing to top up your wallet or upgrade your plan.",
      "Confirm outbound Voice AI is enabled in /app/settings after recharging.",
    ],
    suggestedPath: "/app/billing",
  },
  carrier_exhaustion: {
    category: "Voice Carrier",
    title: "Outbound call cascade exhausted across Exotel and Plivo",
    meaning: "The system tried calling the patient through both configured voice carriers (Exotel and Plivo), and neither completed the call.",
    impact: "Automated outbound voice calls for those items paused. Follow up manually or retry after checking carrier health and wallet balance.",
    steps: [
      "Open /app/operations to view the affected call items and exact carrier failure reason.",
      "Check /app/billing for wallet balance and confirm Exotel/Plivo credentials in /app/integrations.",
      "Follow up manually on urgent patient items, then retry only eligible calls.",
    ],
    suggestedPath: "/app/operations",
  },
};

const CATEGORY_DEFAULT_PATH: Record<string, string> = {
  reply_window: "/app/conversations",
  recipient: "/app/contacts",
  billing: "/app/billing",
  rate_limit: "/app/operations",
  template: "/app/integrations",
  authentication: "/app/integrations",
  configuration: "/app/integrations",
  provider: "/app/operations",
};

export function sanitizeCopilotPathname(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s || s.includes("\\")) return "";
  const pathname = s.split(/[?#]/, 1)[0] ?? "";
  return SAFE_APP_PATH_RE.test(pathname) ? pathname : "";
}

export function describeCopilotPage(pathname: string): string {
  const clean = sanitizeCopilotPathname(pathname);
  if (!clean) return "Clinic Workspace (/app)";
  if (PAGE_LABELS[clean]) return `${PAGE_LABELS[clean]} (${clean})`;
  const prefix = Object.keys(PAGE_LABELS)
    .filter((k) => k !== "/app" && clean.startsWith(`${k}/`))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? `${PAGE_LABELS[prefix]} (${clean})` : `Clinic Workspace (${clean})`;
}

/**
 * Looks up a plain-English explanation for known Meta WhatsApp or clinic operational
 * error codes by reusing lib/whatsapp-delivery.ts as the single source of truth.
 */
export function lookupKnownOperationalError(
  eventSource: string,
  errorCode: string
): KnownErrorExplanation | null {
  const code = String(errorCode ?? "").trim();
  const src = String(eventSource ?? "").trim().toLowerCase();
  if (!code) return null;

  const extraKey = code.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(EXTRA_KNOWN_ERRORS, extraKey)) {
    const extra = EXTRA_KNOWN_ERRORS[extraKey];
    if (extra) {
      return { code, ...extra };
    }
  }

  // Numeric Meta WhatsApp Cloud API error codes (e.g. 131026, 131047, 132001, 190, 10, 200, 100)
  if (/^\d{2,6}$/.test(code) || src.includes("whatsapp")) {
    const wa = whatsappFailure({ failed: true, errors: [{ code }] });
    if (wa && wa.category !== "provider") {
      const path = CATEGORY_DEFAULT_PATH[wa.category] ?? "/app/operations";
      return {
        code: wa.code,
        category: failureCategoryLabel(wa.category),
        title: wa.title,
        meaning: wa.detail,
        impact:
          wa.category === "recipient"
            ? "That WhatsApp message could not be delivered to this recipient."
            : wa.category === "template"
              ? "Messages using this template will fail until the template is fixed or synced."
              : wa.category === "authentication"
                ? "All outbound WhatsApp messages are impacted until Meta authentication is restored."
                : "WhatsApp message delivery is temporarily affected for this clinic.",
        steps: [
          wa.action,
          `Open ${path} to review and resolve the affected item.`,
        ],
        suggestedPath: path,
      };
    }
  }

  return null;
}

export function formatInstantErrorReply(entry: KnownErrorExplanation): string {
  const numbered = entry.steps
    .slice(0, 3)
    .map((s, idx) => `${idx + 1}. ${s}`)
    .join("\n");
  return [
    `What this means: ${entry.title} (code ${entry.code}). ${entry.meaning}`,
    `Impact: ${entry.impact}`,
    `What to do next:\n${numbered}`,
  ].join("\n");
}

function isLookupOrFollowupQuestion(text: string): boolean {
  return /\b(which|who|whose|how many|count|list|show me|find|patient|name|phone|call them|retry it|fix it for me|resolve it)\b/i.test(
    text
  );
}

/**
 * ₹0 zero-LLM fast-path for known Meta/operational error codes.
 * Runs ONLY when the user asks to explain an alert (not when asking for patient lookups/counts/actions).
 */
export function tryInstantAlertExplanation(params: {
  question: string;
  isExplainAlert: boolean;
  alertErrorCode?: string | null;
  alertSource?: string | null;
}): { replyText: string; code: string; suggestedPath: string } | null {
  const { question, isExplainAlert, alertErrorCode, alertSource } = params;

  // Never short-circuit patient lookups, counts, or action requests — let Gemini run live tools.
  if (!isExplainAlert && isLookupOrFollowupQuestion(question)) {
    return null;
  }

  // 1. Explicit error code passed from <AskCopilotButton />
  if (alertErrorCode) {
    const direct = lookupKnownOperationalError(alertSource ?? "", alertErrorCode);
    if (direct) {
      return {
        replyText: formatInstantErrorReply(direct),
        code: direct.code,
        suggestedPath: direct.suggestedPath,
      };
    }
  }

  // 2. Literal Meta error code typed by user (e.g., "what is 131026?")
  const codeMatch = question.match(/\b(131026|131047|131030|131042|131048|131049|130429|80007|132000|132001|132012)\b/);
  if (codeMatch) {
    const hit = lookupKnownOperationalError("whatsapp_delivery", codeMatch[1]);
    if (hit) {
      return {
        replyText: formatInstantErrorReply(hit),
        code: hit.code,
        suggestedPath: hit.suggestedPath,
      };
    }
  }

  // 3. Exact familiar UI alert sentence typed/pasted without the numeric code
  if (/whatsapp could not deliver to (?:the|this) recipient/i.test(question)) {
    const hit = lookupKnownOperationalError("whatsapp_delivery", "131026");
    if (hit) {
      return {
        replyText: formatInstantErrorReply(hit),
        code: hit.code,
        suggestedPath: hit.suggestedPath,
      };
    }
  }

  // 4. Voice carrier cascade exhaustion (Exotel/Plivo)
  if (/carrier[_\s-]*exhaustion|outbound call cascade exhausted/i.test(question)) {
    const hit = lookupKnownOperationalError("voice_carrier_recovery", "CARRIER_EXHAUSTION");
    if (hit) {
      return {
        replyText: formatInstantErrorReply(hit),
        code: hit.code,
        suggestedPath: hit.suggestedPath,
      };
    }
  }

  return null;
}
