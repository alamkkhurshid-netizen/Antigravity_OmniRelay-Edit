"use client";

import { useState } from "react";
import type { EmailSenderMode } from "@/lib/email/sender-config";

interface DnsRecordRow {
  record: string;
  name: string;
  type: string;
  value: string;
  status?: string;
}

interface EmailSenderEditorProps {
  orgName: string;
  primaryEmail: string;
  emailSenderMode: EmailSenderMode;
  setEmailSenderMode: (val: EmailSenderMode) => void;
  emailSenderName: string;
  setEmailSenderName: (val: string) => void;
  emailReplyTo: string;
  setEmailReplyTo: (val: string) => void;
  emailCustomFrom: string;
  setEmailCustomFrom: (val: string) => void;
  emailCustomVerified: boolean;
  setEmailCustomVerified: (val: boolean) => void;
}

export function EmailSenderEditor({
  orgName,
  primaryEmail,
  emailSenderMode,
  setEmailSenderMode,
  emailSenderName,
  setEmailSenderName,
  emailReplyTo,
  setEmailReplyTo,
  emailCustomFrom,
  setEmailCustomFrom,
  emailCustomVerified,
  setEmailCustomVerified,
}: EmailSenderEditorProps) {
  const [verifying, setVerifying] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testRecipient, setTestRecipient] = useState(primaryEmail || "");
  const [statusNotice, setStatusNotice] = useState("");
  const [dnsRecords, setDnsRecords] = useState<DnsRecordRow[]>([]);

  const effectiveName = (emailSenderName || orgName || "Synthycon").trim();
  const effectiveReplyTo = (emailReplyTo || primaryEmail || "").trim();
  const previewFrom =
    emailSenderMode === "custom_domain" && emailCustomVerified && emailCustomFrom.includes("@")
      ? `${effectiveName} <${emailCustomFrom.trim()}>`
      : `${effectiveName} via Synthycon <notifications@omnirelay.in>`;

  async function handleVerifyDomain() {
    setVerifying(true);
    setStatusNotice("");
    try {
      const res = await fetch("/api/settings/email-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_domain",
          customFromEmail: emailCustomFrom,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Domain verification failed.");
      setEmailCustomVerified(Boolean(data.verified));
      setDnsRecords(Array.isArray(data.records) ? data.records : []);
      if (data.simulated) {
        setStatusNotice(data.message || "Preview mode: RESEND_API_KEY required for live DNS verification.");
      } else if (data.verified) {
        setStatusNotice(`Domain ${data.domain} is verified and active for white-label sending.`);
      } else {
        setStatusNotice(
          `Domain ${data.domain} status: ${data.status}. Add the DNS records below at your domain registrar, then click Verify again.`
        );
      }
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : "Failed to verify domain.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleTestSend() {
    setTesting(true);
    setStatusNotice("");
    try {
      const res = await fetch("/api/settings/email-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_send",
          mode: emailSenderMode,
          senderName: emailSenderName,
          replyToEmail: effectiveReplyTo,
          customFromEmail: emailCustomFrom,
          testRecipient: testRecipient || effectiveReplyTo,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Test email failed.");
      const simNote = data.simulated ? " (Preview mode: add RESEND_API_KEY for live delivery)" : "";
      setStatusNotice(`Test email sent via ${data.resolved?.from || previewFrom}.${simNote}`);
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : "Test email failed.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="foundation-section" id="email-sender-settings">
      <header>
        <div>
          <span className="app-eyebrow">CUSTOMER EMAIL IDENTITY</span>
          <h2>Email Sender &amp; Custom Domain Configuration</h2>
        </div>
        <span
          className="section-status"
          style={{
            background: emailSenderMode === "custom_domain" && emailCustomVerified ? "#ecfdf5" : "#eff6ff",
            color: emailSenderMode === "custom_domain" && emailCustomVerified ? "#059669" : "#1d4ed8",
          }}
        >
          {emailSenderMode === "custom_domain" && emailCustomVerified
            ? "Custom Domain Verified"
            : "Synthycon Domain + Reply-To"}
        </span>
      </header>
      <p className="required-note">
        Choose how booking confirmations, reminders, and payment receipts appear to your customers. Works with any Gmail/business email out of the box, or upgrade to your own verified domain.
      </p>

      <div className="editor-card">
        <div className="form-grid">
          <label className="wide inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="radio"
              name="emailSenderMode"
              checked={emailSenderMode === "platform_reply_to"}
              onChange={() => setEmailSenderMode("platform_reply_to")}
            />
            Option 1: Synthycon Verified Domain + Reply-To (Recommended for Gmail / Zero DNS setup)
          </label>

          <label className="wide inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="radio"
              name="emailSenderMode"
              checked={emailSenderMode === "custom_domain"}
              onChange={() => setEmailSenderMode("custom_domain")}
            />
            Option 2: Custom Clinic / Business Domain (White-Label DNS)
          </label>

          <label>
            Display Sender Name
            <input
              type="text"
              value={emailSenderName}
              onChange={(e) => setEmailSenderName(e.target.value)}
              placeholder={orgName || "Neoclinic"}
            />
            <small className="field-help">Shown as the sender name in customer inboxes.</small>
          </label>

          <label>
            Reply-To Email (Gmail or Business)
            <input
              type="email"
              value={emailReplyTo}
              onChange={(e) => setEmailReplyTo(e.target.value)}
              placeholder={primaryEmail || "clinic@gmail.com"}
            />
            <small className="field-help">Customer replies go straight to this inbox. Defaults to {primaryEmail || "workspace email"}.</small>
          </label>

          {emailSenderMode === "custom_domain" && (
            <label className="wide">
              Custom Domain From Email
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <input
                  type="email"
                  value={emailCustomFrom}
                  onChange={(e) => {
                    setEmailCustomFrom(e.target.value);
                    setEmailCustomVerified(false);
                  }}
                  placeholder="care@yourclinic.in"
                  style={{ flex: 1, minWidth: "240px" }}
                />
                <button
                  type="button"
                  onClick={handleVerifyDomain}
                  disabled={verifying || !emailCustomFrom.trim()}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "6px",
                    border: "1px solid #0d9488",
                    background: "#f0fdfa",
                    color: "#0f766e",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {verifying ? "Checking DNS…" : emailCustomVerified ? "Re-check DNS" : "Verify Domain & DNS"}
                </button>
              </div>
              <small className="field-help">
                Requires a domain you own (Gmail/Yahoo/Outlook cannot be verified as custom From; if unverified, emails safely fall back to Option 1).
              </small>
            </label>
          )}
        </div>

        <div style={{ marginTop: "14px", padding: "10px 12px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "13px" }}>
          <div><strong>Live Preview From:</strong> <code>{previewFrom}</code></div>
          <div><strong>Live Preview Reply-To:</strong> <code>{effectiveReplyTo || "(not set)"}</code></div>
        </div>

        {dnsRecords.length > 0 && (
          <div style={{ marginTop: "12px", overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "6px" }}>Type</th>
                  <th style={{ padding: "6px" }}>Host / Name</th>
                  <th style={{ padding: "6px" }}>Value</th>
                  <th style={{ padding: "6px" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {dnsRecords.map((rec, idx) => (
                  <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "6px" }}><code>{rec.type}</code></td>
                    <td style={{ padding: "6px" }}><code>{rec.name}</code></td>
                    <td style={{ padding: "6px", wordBreak: "break-all" }}><code>{rec.value}</code></td>
                    <td style={{ padding: "6px" }}>{rec.status || "pending"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginTop: "16px", paddingTop: "14px", borderTop: "1px solid #e2e8f0", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="email"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder={effectiveReplyTo || "test@example.com"}
            style={{ minWidth: "220px" }}
          />
          <button
            type="button"
            onClick={handleTestSend}
            disabled={testing}
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {testing ? "Sending Test…" : "Send Test Email"}
          </button>
          {statusNotice && (
            <span
              style={{
                fontSize: "13px",
                color: statusNotice.toLowerCase().includes("fail") || statusNotice.toLowerCase().includes("error") || statusNotice.toLowerCase().includes("invalid") ? "#be123c" : "#0f766e",
                fontWeight: 600,
              }}
            >
              {statusNotice}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
