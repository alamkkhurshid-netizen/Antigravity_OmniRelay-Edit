export type EmailVertical =
  | "clinic"
  | "healthcare"
  | "retail"
  | "hospitality"
  | "restaurant"
  | "general";

export type EmailTemplateId =
  | "booking_confirmation"
  | "booking_reminder"
  | "booking_rescheduled"
  | "booking_cancelled"
  | "payment_receipt"
  | "gst_invoice"
  | "low_wallet_alert"
  | "roster_digest"
  | "support_ticket"
  | "review_request";

export interface EmailAttachment {
  filename: string;
  /** UTF-8 string or base64-encoded content; set `encoding: "base64"` if already base64. */
  content: string;
  encoding?: "utf8" | "base64";
  contentType?: string;
}

export interface EmailTag {
  name: string;
  value: string;
}

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
  tags?: EmailTag[];
  /** Optional metadata for audit/future Dittofeed mirroring */
  organizationId?: string;
  vertical?: EmailVertical;
  templateId?: EmailTemplateId;
}

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  error?: string;
}
