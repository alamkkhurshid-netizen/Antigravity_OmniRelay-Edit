"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, MessageSquareHeart, Star } from "lucide-react";

interface ReviewLandingClientProps {
  organizationId: string;
  organizationName: string;
  locationId: string;
  locationName: string;
  googleReviewUrl: string | null;
  reviewRequestId: string | null;
  customerName?: string | null;
}

export function ReviewLandingClient({
  organizationId,
  organizationName,
  locationId,
  locationName,
  googleReviewUrl,
  reviewRequestId,
  customerName,
}: ReviewLandingClientProps) {
  const [showPrivateForm, setShowPrivateForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [name, setName] = useState(customerName || "");
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function submitPrivateFeedback(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/reviews/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          locationId,
          reviewRequestId,
          rating,
          comment,
          customerName: name,
          customerContact: contact,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to submit feedback.");
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  function trackGoogleCtaClick() {
    if (!reviewRequestId) return;
    const payload = JSON.stringify({ reviewRequestId, event: "google_cta_click" });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/reviews/track", blob);
    } else {
      void fetch("/api/reviews/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Star className="h-6 w-6 fill-teal-600 text-teal-600" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            {organizationName}
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            How was your visit{locationName ? ` at ${locationName}` : ""}?
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {customerName ? `Hi ${customerName}, thank` : "Thank"} you for visiting us. Your 30-second review helps local families and patients find trusted care on Google Maps.
          </p>
        </div>

        {/* Primary CTA: Always visible, zero review gating */}
        {googleReviewUrl ? (
          <a
            href={googleReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={trackGoogleCtaClick}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-teal-800"
          >
            <span>Leave a Google Review</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        ) : (
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-800">
            Google Review link is being updated for this location.
          </div>
        )}

        <div className="mt-6 border-t border-slate-100 pt-5">
          {submitted ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-700" />
              <p className="mt-2 text-sm font-semibold text-emerald-900">
                Thank you for sharing your feedback!
              </p>
              <p className="mt-1 text-xs text-emerald-700">
                Our management team has received your note.
              </p>
            </div>
          ) : !showPrivateForm ? (
            <button
              type="button"
              onClick={() => setShowPrivateForm(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <MessageSquareHeart className="h-4 w-4 text-slate-500" />
              <span>Share private feedback with management</span>
            </button>
          ) : (
            <form onSubmit={submitPrivateFeedback} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  Private Feedback to Management
                </span>
                <button
                  type="button"
                  onClick={() => setShowPrivateForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-700"
                >
                  Cancel
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Rating</label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-semibold transition ${
                        rating >= n
                          ? "border-amber-400 bg-amber-50 text-amber-700"
                          : "border-slate-200 bg-white text-slate-400"
                      }`}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Your feedback
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tell us what went well or what we can improve..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Phone / email (optional)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? "Sending..." : "Submit Private Feedback"}
              </button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-400">
          Powered by Synthycon
        </p>
      </div>
    </div>
  );
}
