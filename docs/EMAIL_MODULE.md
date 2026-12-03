# OmniRelay Email Module — Architecture & Reference

## 1. Overview
OmniRelay's Email Module is a **zero-VPS-load, Edge/Worker-safe transactional & engagement email layer** powered by **Resend** (`https://api.resend.com/emails`) inside `Omnirelay-main`. It is designed to be **multi-vertical** (`clinic`, `healthcare`, `retail`, `hospitality`, `restaurant`, `general`) and reusable across booking confirmations, reminders, payment receipts, GST invoices, wallet alerts, roster digests, support tickets, and post-visit Google Review invites.

---

## 2. Core Capabilities & File Map

| Component | Path | Purpose |
| :--- | :--- | :--- |
| **Public Exports** | `lib/email/index.ts` | Barrel export for types, branding, templates, sender config, and `sendEmail`. |
| **Types** | `lib/email/types.ts` | Defines `EmailVertical`, `EmailTemplateId`, `SendEmailInput`, `SendEmailResult`, `EmailAttachment`. |
| **Resend Client** | `lib/email/client.ts` | `sendEmail()` — Edge/Worker-safe `fetch` client with `RESEND_API_KEY` simulation fallback, 1 automatic retry on `429`/`5xx`, base64 attachment encoding, and vertical/template/org tags. |
| **Dual-Mode Sender Config** | `lib/email/sender-config.ts` | `resolveEmailSender()`, `isFreeWebmailDomain()`, `extractEmailAddress()`, `extractEmailDomain()`. |
| **Vertical Branding** | `lib/email/vertical-branding.ts` | `getVerticalEmailCopy()` — maps vertical to terminology (`Doctor / Specialist` vs `Host / Concierge` vs `Representative / Store`), accent colors, and footer notes. |
| **HTML/Text Templates** | `lib/email/templates.ts` | `renderBookingConfirmationEmail`, `renderBookingReminderEmail`, `renderPaymentReceiptEmail`, `renderLowWalletAlertEmail`, `renderReviewRequestEmail` (all HTML-escaped via `escapeHtml()`). |
| **Domain Verification API** | `app/api/settings/email-domain/route.ts` | Saves `organizations.extra.email_sender` settings and provisions/verifies custom sending domains via Resend Domains API (`https://api.resend.com/domains`). |

---

## 3. Dual-Mode Sender Architecture (`resolveEmailSender`)
Businesses (especially clinics) often only have a Gmail/Yahoo address on Day 1, while larger hospitals/brands want emails sent from their own domain (`appointments@myclinic.com`). OmniRelay supports **both**:

1. **Option 1 — `platform_reply_to` (Default, Works with Gmail/Yahoo/Any Email):**
   * Sends from OmniRelay's verified platform address (`NOTIFICATION_FROM_EMAIL`, fallback `notifications@omnirelay.in`) formatted as:
     `"<Clinic Name> via OmniRelay <notifications@omnirelay.in>"`
   * Sets `reply_to` to the business's configured `replyToEmail` (e.g., their Gmail), so patient/customer replies go straight to their inbox without failing DMARC/SPF.

2. **Option 2 — `custom_domain` (White-Label Verified Domain):**
   * Sends directly as `"<Sender Name> <customFromEmail>"` **only** when:
     * `mode === "custom_domain"`
     * `customDomainVerified === true`
     * The domain is **not** a free webmail provider (`FREE_WEBMAIL_DOMAINS` in `lib/email/sender-config.ts`: `gmail.com`, `yahoo.com`, `outlook.com`, `icloud.com`, `zoho.com`, etc.).
   * Fails open to Option 1 (`platform_reply_to`) if verification is incomplete, preventing bounced emails.

Settings are stored per organization inside `organizations.extra.email_sender` (`mode`, `senderName`, `replyToEmail`, `customFromEmail`, `customDomainVerified`, `resendDomainId`).

---

## 4. Supported Templates (`EmailTemplateId`)
* `booking_confirmation` — Confirmation details + optional `.ics` calendar attachment
* `booking_reminder` — Upcoming appointment/reservation reminder
* `booking_rescheduled` / `booking_cancelled`
* `payment_receipt` / `gst_invoice`
* `low_wallet_alert` — Automated 24h-deduplicated operational wallet alerts
* `roster_digest` — Daily doctor/chamber schedule email + CSV attachment
* `support_ticket` — Escalation & support notifications
* `review_request` — Post-visit Google Review invite (used by the Reviews & Local SEO module)

---

## 5. Call Sites in Production
* `app/api/cron/reminders/route.ts` — Sends companion emails alongside WhatsApp booking confirmations, reminders, and post-visit review requests.
* `app/api/webhooks/appointments/calendar-sync/route.ts` — Sends booking confirmation emails on calendar sync.
* `app/api/clinic-operations/roster/dispatch/route.ts` — Dispatches daily clinic & doctor roster digest emails with CSV attachments.
* `app/api/reviews/route.ts` & `lib/reviews/dispatcher.ts` — Dispatches `review_request` emails.

---

## 6. Environment Variables
* `RESEND_API_KEY` — Resend API key (if omitted, `sendEmail` returns `{ success: true, simulated: true }`).
* `NOTIFICATION_FROM_EMAIL` — Platform default sender address (e.g., `notifications@omnirelay.in`).

---

## 7. Future Roadmap (Dittofeed / Multi-Channel Journeys)
Every `sendEmail()` call already accepts `organizationId`, `vertical`, and `templateId` and attaches them as Resend tags (`vertical`, `template`, `org_id`). When OmniRelay adds **Dittofeed** (`dittofeed/dittofeed`, MIT) for visual multi-channel drip journeys later, events can be mirrored at this single boundary without rewriting callers.
