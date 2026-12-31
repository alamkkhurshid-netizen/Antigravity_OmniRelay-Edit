"use client";

import { useState } from "react";
import { Mail, ShieldCheck, Send } from "lucide-react";
import type { EmailSenderMode } from "@/lib/email/sender-config";
import {
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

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

  const isCustomVerified = emailSenderMode === "custom_domain" && emailCustomVerified;

  return (
    <SettingsCard
      id="email-sender-settings"
      eyebrow="CUSTOMER EMAIL IDENTITY"
      title="Email Sender & Custom Domain Configuration"
      subtitle="Choose how booking confirmations, reminders, and payment receipts appear to your customers. Works with any Gmail/business email out of the box, or upgrade to your own verified domain."
      icon={<Mail className="h-5 w-5" />}
      status={
        <StatusPill tone={isCustomVerified ? "success" : "indigo"}>
          {isCustomVerified ? "Custom Domain Verified" : "Synthycon Domain + Reply-To"}
        </StatusPill>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label
            className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
              emailSenderMode === "platform_reply_to"
                ? "border-[#2E37A4] bg-[#EEF0FA]/50"
                : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
            }`}
          >
            <input
              type="radio"
              name="emailSenderMode"
              className="mt-0.5 h-4 w-4 text-[#2E37A4]"
              checked={emailSenderMode === "platform_reply_to"}
              onChange={() => setEmailSenderMode("platform_reply_to")}
            />
            <div>
              <b className="block text-xs font-bold text-slate-900">
                Synthycon Verified Domain + Reply-To
              </b>
              <span className="block text-[11px] text-slate-500 mt-0.5">
                Recommended for Gmail / zero DNS setup.
              </span>
            </div>
          </label>

          <label
            className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
              emailSenderMode === "custom_domain"
                ? "border-[#2E37A4] bg-[#EEF0FA]/50"
                : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
            }`}
          >
            <input
              type="radio"
              name="emailSenderMode"
              className="mt-0.5 h-4 w-4 text-[#2E37A4]"
              checked={emailSenderMode === "custom_domain"}
              onChange={() => setEmailSenderMode("custom_domain")}
            />
            <div>
              <b className="block text-xs font-bold text-slate-900">
                Custom Clinic / Business Domain
              </b>
              <span className="block text-[11px] text-slate-500 mt-0.5">
                Full white-label sending via verified DNS.
              </span>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={settingsLabelCls}>
            Display Sender Name
            <input
              className={settingsInputCls}
              type="text"
              value={emailSenderName}
              onChange={(e) => setEmailSenderName(e.target.value)}
              placeholder={orgName || "Neoclinic"}
            />
            <span className={settingsHelpCls}>Shown as the sender name in customer inboxes.</span>
          </label>

          <label className={settingsLabelCls}>
            Reply-To Email (Gmail or Business)
            <input
              className={settingsInputCls}
              type="email"
              value={emailReplyTo}
              onChange={(e) => setEmailReplyTo(e.target.value)}
              placeholder={primaryEmail || "clinic@gmail.com"}
            />
            <span className={settingsHelpCls}>
              Replies go straight to this inbox. Defaults to {primaryEmail || "workspace email"}.
            </span>
          </label>

          {emailSenderMode === "custom_domain" && (
            <div className="sm:col-span-2">
              <label className={settingsLabelCls}>
                Custom Domain From Email
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    className="flex-1 min-w-[240px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
                    type="email"
                    value={emailCustomFrom}
                    onChange={(e) => {
                      setEmailCustomFrom(e.target.value);
                      setEmailCustomVerified(false);
                    }}
                    placeholder="care@yourclinic.in"
                  />
                  <button
                    type="button"
                    onClick={handleVerifyDomain}
                    disabled={verifying || !emailCustomFrom.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {verifying
                      ? "Checking DNS…"
                      : emailCustomVerified
                      ? "Re-check DNS"
                      : "Verify Domain & DNS"}
                  </button>
                </div>
                <span className={settingsHelpCls}>
                  Requires a domain you own (if unverified, emails safely fall back to Option 1).
                </span>
              </label>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs text-slate-700 space-y-1">
          <div>
            <strong className="text-slate-900">Live Preview From:</strong>{" "}
            <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200 text-[11px]">{previewFrom}</code>
          </div>
          <div>
            <strong className="text-slate-900">Live Preview Reply-To:</strong>{" "}
            <code className="rounded bg-white px-1.5 py-0.5 border border-slate-200 text-[11px]">
              {effectiveReplyTo || "(not set)"}
            </code>
          </div>
        </div>

        {dnsRecords.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 font-semibold">Type</th>
                  <th className="px-3 py-2 font-semibold">Host / Name</th>
                  <th className="px-3 py-2 font-semibold">Value</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dnsRecords.map((rec, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-mono">{rec.type}</td>
                    <td className="px-3 py-2 font-mono">{rec.name}</td>
                    <td className="px-3 py-2 font-mono break-all">{rec.value}</td>
                    <td className="px-3 py-2">{rec.status || "pending"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <input
            type="email"
            className="min-w-[220px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 shadow-2xs focus:border-[#2E37A4] focus:outline-none"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder={effectiveReplyTo || "test@example.com"}
          />
          <button
            type="button"
            onClick={handleTestSend}
            disabled={testing}
            className={settingsSecondaryBtnCls}
          >
            <Send className="h-3.5 w-3.5" />
            {testing ? "Sending Test…" : "Send Test Email"}
          </button>
          {statusNotice && (
            <span
              className={`text-xs font-semibold ${
                statusNotice.toLowerCase().includes("fail") ||
                statusNotice.toLowerCase().includes("error") ||
                statusNotice.toLowerCase().includes("invalid")
                  ? "text-rose-700"
                  : "text-[#0F766E]"
              }`}
            >
              {statusNotice}
            </span>
          )}
        </div>
      </div>
    </SettingsCard>
  );
}
