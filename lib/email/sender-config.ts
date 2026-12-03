export type EmailSenderMode = "platform_reply_to" | "custom_domain";

export interface EmailSenderConfig {
  mode: EmailSenderMode;
  senderName?: string | null;
  replyToEmail?: string | null;
  customFromEmail?: string | null;
  customDomainVerified?: boolean;
  resendDomainId?: string | null;
}

const FREE_WEBMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.in",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "aol.com",
  "zoho.com",
]);

export function extractEmailAddress(value?: string | null): string {
  const raw = (value || "").trim();
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim().toLowerCase();
}

export function extractEmailDomain(email?: string | null): string {
  const addr = extractEmailAddress(email);
  const at = addr.lastIndexOf("@");
  return at >= 0 ? addr.slice(at + 1).toLowerCase() : "";
}

export function isFreeWebmailDomain(email?: string | null): boolean {
  const domain = extractEmailDomain(email);
  return domain ? FREE_WEBMAIL_DOMAINS.has(domain) : false;
}

function sanitizeDisplayName(name: string): string {
  return name.replace(/[<>"]/g, "").trim() || "OmniRelay";
}

/**
 * Resolves the safe `from` and `replyTo` headers for an organization:
 * - Option 1 (`platform_reply_to`, default): sends via OmniRelay's verified domain
 *   as `"<Clinic> via OmniRelay <notifications@omnirelay.in>"` with `replyTo` set
 *   to the clinic's Gmail/contact email.
 * - Option 2 (`custom_domain`): sends directly as `"<Sender> <customFromEmail>"`
 *   ONLY when verified and not a free webmail domain; otherwise fails open to Option 1.
 */
export function resolveEmailSender(params: {
  orgName: string;
  orgExtra?: Record<string, unknown> | null;
  fallbackReplyTo?: string | null;
  platformFromEmail?: string;
}): { from: string; replyTo?: string; mode: EmailSenderMode } {
  const platformAddr =
    extractEmailAddress(params.platformFromEmail || process.env.NOTIFICATION_FROM_EMAIL) ||
    "notifications@omnirelay.in";

  const cfg = ((params.orgExtra?.email_sender || {}) as Partial<EmailSenderConfig>) || {};
  const displayOrg = sanitizeDisplayName(cfg.senderName || params.orgName || "OmniRelay");
  const replyToCandidate = extractEmailAddress(cfg.replyToEmail || params.fallbackReplyTo);
  const replyTo = replyToCandidate.includes("@") ? replyToCandidate : undefined;

  const customAddr = extractEmailAddress(cfg.customFromEmail);
  const canUseCustom =
    cfg.mode === "custom_domain" &&
    Boolean(cfg.customDomainVerified) &&
    customAddr.includes("@") &&
    !isFreeWebmailDomain(customAddr);

  if (canUseCustom) {
    return {
      mode: "custom_domain",
      from: `${displayOrg} <${customAddr}>`,
      replyTo: replyTo || customAddr,
    };
  }

  return {
    mode: "platform_reply_to",
    from: `${displayOrg} via OmniRelay <${platformAddr}>`,
    replyTo,
  };
}
