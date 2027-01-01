"use client";

import { useState } from "react";
import { formatStatusLabel } from "@/lib/ui/format";

export type CampaignItem = {
  id: string;
  name: string;
  campaign_type: string;
  status: string;
  scheduled_for: string | null;
  eligible_count: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  skipped_count: number;
  audience_filter?: {
    dailyBatchLimit?: number | null;
    totalWaves?: number | null;
  } | null;
};

export interface CampaignListProps {
  campaigns: CampaignItem[];
  busy: boolean;
  error?: string;
  onAction: (id: string, actionName: "pause" | "resume" | "send_now" | "cancel" | "send_test", extra?: { testPhone?: string }) => void;
}

export function CampaignList({ campaigns, busy, error, onAction }: CampaignListProps) {
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState("+919831582626");

  return (
    <section className="campaign-panel">
      <header>
        <div>
          <span className="app-eyebrow">CAMPAIGN OPERATIONS</span>
          <h3>Care communication queue</h3>
        </div>
        <span>{campaigns.length} campaigns</span>
      </header>
      {campaigns.length === 0 ? (
        <div className="campaign-empty">
          <b>No campaigns yet</b>
          <span>Create a consent-safe campaign.</span>
        </div>
      ) : (
        <div className="campaign-list">
          {campaigns.map((c) => (
            <article key={c.id}>
              <i>{c.campaign_type[0].toUpperCase()}</i>
              <div>
                <b>{c.name}</b>
                <span>
                  {c.campaign_type}
                  {c.audience_filter?.totalWaves && c.audience_filter.totalWaves > 1
                    ? ` · ${c.audience_filter.totalWaves} daily waves (${c.audience_filter.dailyBatchLimit}/day)`
                    : ""}
                  {" · "}
                  {c.scheduled_for ? new Date(c.scheduled_for).toLocaleString() : "Draft"}
                </span>
                <small>
                  {c.sent_count} sent · {c.read_count} read · {c.failed_count} failed · {c.skipped_count} excluded
                </small>
              </div>
              <div>
                <b>{c.eligible_count}</b>
                <span>eligible</span>
              </div>
              <div>
                <b>{c.delivered_count}</b>
                <span>delivered</span>
              </div>
              <div className="campaign-ops">
                <em>{formatStatusLabel(c.status)}</em>
                {["scheduled", "running"].includes(c.status) && (
                  <button disabled={busy} onClick={() => onAction(c.id, "pause")}>
                    Pause
                  </button>
                )}
                {c.status === "paused" && (
                  <button disabled={busy} onClick={() => onAction(c.id, "resume")}>
                    Resume
                  </button>
                )}
                {["scheduled", "paused"].includes(c.status) && (
                  <>
                    {testingId === c.id ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="tel"
                          value={testPhone}
                          onChange={(e) => setTestPhone(e.target.value)}
                          placeholder="+919831582626"
                          aria-label="Test WhatsApp phone number"
                          className="h-8 w-36 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={busy || !testPhone.trim()}
                          onClick={() => {
                            onAction(c.id, "send_test", { testPhone: testPhone.trim() });
                            setTestingId(null);
                          }}
                        >
                          Send
                        </button>
                        <button type="button" onClick={() => setTestingId(null)}>
                          Close
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setTestingId(c.id)}
                        title="Send a sample WhatsApp message to verify formatting before bulk dispatch"
                      >
                        Test
                      </button>
                    )}
                    <button disabled={busy} onClick={() => onAction(c.id, "send_now")}>
                      {c.audience_filter?.totalWaves && c.audience_filter.totalWaves > 1 && c.sent_count < c.eligible_count
                        ? "Send next wave"
                        : "Send now"}
                    </button>
                  </>
                )}
                {!["completed", "cancelled"].includes(c.status) && (
                  <button className="danger" disabled={busy} onClick={() => onAction(c.id, "cancel")}>
                    Cancel
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {error && <p className="care-error">{error}</p>}
    </section>
  );
}
