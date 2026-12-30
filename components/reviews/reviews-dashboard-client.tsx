"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageSquareHeart,
  QrCode,
  Send,
  Star,
} from "lucide-react";
import { GeoGridPanel } from "@/components/reviews/geo-grid-panel";
import { AiGrowthRadarPanel } from "@/components/reviews/ai-growth-radar-panel";

interface LocationRow {
  id: string;
  name: string;
  google_place_id: string | null;
  google_review_url: string | null;
  google_maps_url: string | null;
  review_automation_enabled: boolean;
  review_delay_minutes: number;
  review_cooldown_days: number;
  resolved_review_url: string | null;
}

interface ReviewRequestRow {
  id: string;
  location_id: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  channel: string;
  status: string;
  short_code: string;
  sent_at: string | null;
  clicked_at: string | null;
  metadata?: { google_cta_clicked_at?: string } | null;
  created_at: string;
  location?: { name: string } | { name: string }[] | null;
}

interface PrivateFeedbackRow {
  id: string;
  location_id: string;
  rating: number;
  comment: string;
  customer_name: string | null;
  customer_contact: string | null;
  resolved: boolean;
  created_at: string;
  location?: { name: string } | { name: string }[] | null;
}

interface DashboardPayload {
  organization: { id: string; name: string; vertical: string };
  kpis: {
    sent30d: number;
    clicks30d: number;
    googleCtaClicks30d?: number;
    ctrPercent: number;
    qrScans30d: number;
    privateFeedbackTotal: number;
    unresolvedFeedback: number;
    prevSent30d?: number;
    prevGoogleCtaClicks30d?: number;
  };
  locations: LocationRow[];
  requests: ReviewRequestRow[];
  feedback: PrivateFeedbackRow[];
}

function getLocationName(loc: { name: string } | { name: string }[] | null | undefined): string {
  if (!loc) return "Location";
  return Array.isArray(loc) ? loc[0]?.name || "Location" : loc.name || "Location";
}

export function ReviewsDashboardClient() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedLocId, setSelectedLocId] = useState("");
  const [qrData, setQrData] = useState<{ dataUrl: string; landingUrl: string; googleReviewUrl: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  // Manual invite state
  const [inviteName, setInviteName] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [upgradeReason, setUpgradeReason] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"geo" | "grid" | "reviews" | "gbp" | "feedback">("reviews");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "geo" || t === "grid" || t === "reviews" || t === "gbp" || t === "feedback") {
      const id = window.setTimeout(() => setActiveTab(t), 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  function selectTab(next: "geo" | "grid" | "reviews" | "gbp" | "feedback") {
    setActiveTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", url.toString());
  }

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/reviews");
      const json = (await res.json().catch(() => ({}))) as DashboardPayload & { error?: string; code?: string };
      if (!res.ok) {
        if (res.status === 402 || json.code === "UPGRADE_REQUIRED") {
          setUpgradeReason(
            json.error || "5-Star Google Review Engine & GEO Visibility requires Pro Growth Suite or GEO/AEO Add-On."
          );
          return;
        }
        throw new Error(json.error || "Failed to load reviews dashboard");
      }
      setUpgradeReason(null);
      setData(json);
      if (!selectedLocId && json.locations.length > 0) {
        setSelectedLocId(json.locations[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [selectedLocId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadDashboard]);

  useEffect(() => {
    if (!selectedLocId) return;
    let active = true;
    fetch(`/api/reviews/qr?locationId=${encodeURIComponent(selectedLocId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setQrData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedLocId]);

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setNotice("");
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationId: selectedLocId,
          customerName: inviteName,
          customerPhone: invitePhone,
          customerEmail: inviteEmail,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to send review invite");
      const sentNow = Number(json.summary?.dispatched || 0);
      setNotice(
        sentNow > 0
          ? "Review invite queued and dispatched."
          : "Review invite queued (pending WhatsApp/Email delivery)."
      );
      setInviteName("");
      setInvitePhone("");
      setInviteEmail("");
      await loadDashboard();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : "Failed to send invite.");
    } finally {
      setSending(false);
    }
  }

  async function toggleFeedbackResolved(id: string, resolved: boolean) {
    await fetch("/api/reviews", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedbackId: id, resolved }),
    });
    await loadDashboard();
  }

  function copyQrLink() {
    if (!qrData?.landingUrl) return;
    navigator.clipboard.writeText(qrData.landingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-500">Loading Google Reviews &amp; Local Growth...</div>;
  }

  if (upgradeReason && !data) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-indigo-200 bg-indigo-50/60 p-6 space-y-4">
        <span className="inline-flex rounded-full bg-indigo-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
          Pro Growth / GEO Add-On
        </span>
        <h2 className="text-xl font-bold text-slate-900">Unlock 5-Star Google Reviews &amp; AI Visibility Radar</h2>
        <p className="text-sm text-slate-700 leading-relaxed">{upgradeReason}</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/app/billing?plan=pro_growth"
            className="rounded-xl bg-[#2E37A4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#232a82]"
          >
            Upgrade to Pro Growth Suite
          </Link>
          <Link
            href="/app/billing?plan=geo_standalone"
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Add Standalone GEO/AEO
          </Link>
        </div>
      </div>
    );
  }

  const locations = data?.locations || [];
  const selectedLoc = locations.find((l) => l.id === selectedLocId) || locations[0];

  return (
    <div className="space-y-6">
      {/* Unified Header + 5-Tab Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Reviews, GEO &amp; AEO Visibility Growth</h2>
            <p className="mt-1 text-sm text-slate-600">
              AI Answer Engine optimization (ChatGPT Search, Gemini, Perplexity), Google Maps Geo-Grid tracking, post-visit review invites, and Zero-PHI GBP replies.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/app/reports"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#2E37A4] hover:bg-indigo-50"
            >
              Weekly / Monthly Reports
            </Link>
            <Link
              href="/app/settings"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Configure Locations &amp; Delay
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1" role="tablist" aria-label="Reviews and GEO sections">
          {(
            [
              ["geo", "AI Visibility Radar (GEO/AEO)"],
              ["grid", "Geo-Grid Maps Rank"],
              ["reviews", "Reviews & Reception QR"],
              ["gbp", "GBP Reply Inbox"],
              ["feedback", "Private Feedback"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => selectTab(key)}
              className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                activeTab === key
                  ? "bg-white text-[#2E37A4] shadow-xs"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "reviews" && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Invites Sent (30d)</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{data?.kpis.sent30d ?? 0}</span>
                {typeof data?.kpis.prevSent30d === "number" && (
                  <span className={`text-xs font-semibold ${(data.kpis.sent30d - data.kpis.prevSent30d) >= 0 ? "text-emerald-700" : "text-amber-700"}`}>
                    {(data.kpis.sent30d - data.kpis.prevSent30d) >= 0 ? "+" : ""}
                    {data.kpis.sent30d - data.kpis.prevSent30d} vs prior 30d
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Link Opens &amp; Google Taps (30d)</div>
              <div className="mt-1 text-2xl font-bold text-teal-700">
                {data?.kpis.clicks30d ?? 0}{" "}
                <span className="text-sm font-medium text-slate-500">({data?.kpis.ctrPercent ?? 0}% · {data?.kpis.googleCtaClicks30d ?? 0} Google taps)</span>
              </div>
              {typeof data?.kpis.prevGoogleCtaClicks30d === "number" && (
                <div className="mt-1 text-[11px] font-medium text-slate-500">
                  Prior 30d Google taps: {data.kpis.prevGoogleCtaClicks30d}
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Reception QR Scans (30d)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{data?.kpis.qrScans30d ?? 0}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Unresolved Private Feedback</div>
              <div className="mt-1 text-2xl font-bold text-amber-700">
                {data?.kpis.unresolvedFeedback ?? 0}{" "}
                <span className="text-sm font-medium text-slate-500">/ {data?.kpis.privateFeedbackTotal ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Location Selector + QR Kit + Manual Send */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Reception QR Kit */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode className="h-5 w-5 text-teal-700" />
                  <h3 className="font-semibold text-slate-900">Reception &amp; Billing QR Poster</h3>
                </div>
                {locations.length > 0 && (
                  <select
                    value={selectedLocId}
                    onChange={(e) => setSelectedLocId(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!selectedLoc?.resolved_review_url ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Add a <strong>Google Place ID</strong>, <strong>Direct Review URL</strong>, or <strong>Google Maps link</strong> in{" "}
                  <Link href="/app/settings" className="underline">
                    Business Setup
                  </Link>{" "}
                  to activate this QR code.
                </div>
              ) : (
                <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                  {qrData?.dataUrl && (
                    <img
                      src={qrData.dataUrl}
                      alt={`Review QR for ${selectedLoc.name}`}
                      className="h-40 w-40 rounded-xl border border-slate-200 p-2"
                    />
                  )}
                  <div className="flex-1 space-y-3 text-sm">
                    <p className="text-slate-600">
                      Print and place at your reception or billing counter. Walk-in patients scan to leave a Google Review in 30 seconds.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`/api/reviews/qr?locationId=${encodeURIComponent(selectedLoc.id)}&format=svg`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download SVG
                      </a>
                      <button
                        type="button"
                        onClick={copyQrLink}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copied ? "Copied!" : "Copy QR Link"}
                      </button>
                      <a
                        href={selectedLoc.resolved_review_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-teal-700 hover:bg-teal-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Test Google Link
                      </a>
                    </div>
                    <p className="text-xs text-slate-500">
                      Auto-invites: <strong>{selectedLoc.review_automation_enabled ? "Active" : "Paused"}</strong> ({selectedLoc.review_delay_minutes} min delay, {selectedLoc.review_cooldown_days}d cooldown)
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Send Manual / Test Invite */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2">
                <Send className="h-5 w-5 text-teal-700" />
                <h3 className="font-semibold text-slate-900">Send Instant Review Invite</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Send a one-off or test review invite via WhatsApp and/or Email right now.
              </p>
              <form onSubmit={handleSendInvite} className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Customer / Patient name"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    value={invitePhone}
                    onChange={(e) => setInvitePhone(e.target.value)}
                    placeholder="WhatsApp (+91...)"
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Email address (optional if phone entered)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {notice && <p className={`text-xs font-medium ${notice.toLowerCase().includes("fail") || notice.toLowerCase().includes("unable") || notice.toLowerCase().includes("error") ? "text-rose-700" : "text-teal-700"}`}>{notice}</p>}
                <button
                  type="submit"
                  disabled={sending || !selectedLoc?.resolved_review_url}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Sending..." : "Send Review Invite"}
                </button>
              </form>
            </div>
          </div>

          {/* Recent Review Invites */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Star className="h-5 w-5 text-teal-700" />
              <h3 className="font-semibold text-slate-900">Recent Review Invites &amp; QR Activity (30d)</h3>
            </div>
            {!data?.requests.length ? (
              <p className="mt-3 text-sm text-slate-500">No review invites or QR scans recorded in the last 30 days.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-4">Customer</th>
                      <th className="py-2 pr-4">Location</th>
                      <th className="py-2 pr-4">Channel</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.requests.slice(0, 20).map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-4 font-medium text-slate-800">{row.customer_name || row.customer_phone || row.customer_email || "Guest"}</td>
                        <td className="py-2 pr-4 text-slate-600">{getLocationName(row.location)}</td>
                        <td className="py-2 pr-4 text-xs uppercase text-slate-500">{row.channel.replaceAll("_", " + ")}</td>
                        <td className="py-2 pr-4">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {row.status}
                          </span>
                          {row.metadata?.google_cta_clicked_at && (
                            <span className="ml-1.5 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
                              Google tapped
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-xs text-slate-500">
                          {new Date(row.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "feedback" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-amber-600" />
            <h3 className="font-semibold text-slate-900">Private Management Feedback</h3>
          </div>
          {!data?.feedback.length ? (
            <p className="mt-3 text-sm text-slate-500">No private feedback submitted yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {data.feedback.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                      <span>{"★".repeat(item.rating)}{"☆".repeat(5 - item.rating)}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700">{getLocationName(item.location)}</span>
                      {item.customer_name && <span className="text-slate-500">· {item.customer_name}</span>}
                      {item.customer_contact && <span className="text-slate-500">({item.customer_contact})</span>}
                    </div>
                    <p className="mt-1 text-sm text-slate-800">{item.comment}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFeedbackResolved(item.id, !item.resolved)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                      item.resolved
                        ? "bg-emerald-100 text-emerald-800"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {item.resolved ? "Resolved" : "Mark Resolved"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "grid" && (
        <GeoGridPanel
          locationId={selectedLocId}
          locationName={data?.locations.find((l) => l.id === selectedLocId)?.name}
        />
      )}

      {activeTab === "geo" && (
        <AiGrowthRadarPanel locationId={selectedLocId} section="radar" />
      )}

      {activeTab === "gbp" && (
        <AiGrowthRadarPanel locationId={selectedLocId} section="gbp" />
      )}
    </div>
  );
}
