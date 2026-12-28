import type { SendEmailInput, SendEmailResult } from "./types.ts";

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "Synthycon Payments <payments@synthycon.com>";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

function toBase64(content: string, encoding?: "utf8" | "base64"): string {
  if (encoding === "base64") return content;
  if (typeof Buffer !== "undefined") {
    return Buffer.from(content, "utf-8").toString("base64");
  }
  // Edge / Web Worker fallback
  const bytes = new TextEncoder().encode(content);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

/**
 * Unified, Edge/Worker-safe Resend email sender with:
 * - Graceful simulated mode when RESEND_API_KEY is absent
 * - 1 automatic retry on transient 429 / 5xx responses
 * - Vertical & template tagging for multi-vertical analytics / future Dittofeed bridging
 */
export async function sendEmail(
  input: SendEmailInput,
  options?: { fetchImpl?: typeof fetch; apiKey?: string; retryDelayMs?: number }
): Promise<SendEmailResult> {
  const apiKey = options?.apiKey ?? process.env.RESEND_API_KEY;
  const from = input.from || process.env.NOTIFICATION_FROM_EMAIL || DEFAULT_FROM;
  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((r) => r.trim())
    .filter((r) => r.includes("@"));

  if (recipients.length === 0) {
    return { success: false, error: "No valid recipient email address provided" };
  }

  if (!apiKey) {
    return { success: true, simulated: true };
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const tags = [...(input.tags || [])];
  if (input.vertical) tags.push({ name: "vertical", value: input.vertical });
  if (input.templateId) tags.push({ name: "template", value: input.templateId });
  if (input.organizationId) tags.push({ name: "org_id", value: input.organizationId });

  const payload: Record<string, unknown> = {
    from,
    to: recipients,
    subject: input.subject,
    html: input.html,
  };
  if (input.text) payload.text = input.text;
  if (input.replyTo) payload.reply_to = input.replyTo;
  if (tags.length > 0) payload.tags = tags;
  if (input.attachments && input.attachments.length > 0) {
    payload.attachments = input.attachments.map((att) => ({
      filename: att.filename,
      content: toBase64(att.content, att.encoding),
    }));
  }

  const maxAttempts = 2;
  let lastError = "Unknown email delivery error";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetchFn(RESEND_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const data = (await response.json().catch(() => ({}))) as { id?: string };
        return { success: true, messageId: data.id };
      }

      const bodyText = await response.text().catch(() => "");
      lastError = `Resend HTTP ${response.status}: ${bodyText.slice(0, 300)}`;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        break;
      }
      await new Promise((r) => setTimeout(r, options?.retryDelayMs ?? 250));
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt === maxAttempts) break;
      await new Promise((r) => setTimeout(r, options?.retryDelayMs ?? 250));
    }
  }

  console.error(
    `[EmailService] Delivery failed (${input.templateId || "custom"}) to ${recipients.map(maskEmail).join(",")}: ${lastError}`
  );
  return { success: false, error: lastError };
}
