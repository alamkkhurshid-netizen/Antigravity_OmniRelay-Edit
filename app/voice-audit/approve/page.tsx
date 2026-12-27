"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, ShieldCheck, Loader2 } from "lucide-react";

function VoiceAuditApproveInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const via = params.get("via") || "email_link";

  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<any | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      queueMicrotask(() => {
        setError("Missing approval token.");
        setLoading(false);
      });
      return;
    }
    fetch(`/api/voice/audit/approve?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Invalid link");
        setSuggestion(d.suggestion);
        if (d.suggestion?.status === "approved_applied") setDone(true);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  const handleConfirm = async () => {
    setApplying(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/audit/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, via }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to deploy change");
      setDone(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
          <ShieldCheck className="h-4 w-4" /> Synthycon Voice AI Tune-Up
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-300 py-6">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading proposed upgrade...
          </div>
        ) : error ? (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        ) : done ? (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold">
              <CheckCircle2 className="h-5 w-5" /> Approved &amp; Live on Your Voice Line!
            </div>
            <p className="text-xs text-slate-300">
              Maya will use this update on the very next call. You can undo or review history anytime inside Synthycon Dashboard → Agents.
            </p>
          </div>
        ) : suggestion ? (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg font-bold text-white">{suggestion.title}</h1>
              <p className="text-xs text-slate-400 mt-1">{suggestion.reason}</p>
            </div>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs font-mono text-slate-300 overflow-x-auto">
              <pre className="whitespace-pre-wrap">{JSON.stringify(suggestion.proposed_patch, null, 2)}</pre>
            </div>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={applying}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2.5 px-4 text-sm font-bold text-white transition-colors"
            >
              {applying ? "Pushing to Live Voice AI..." : "Confirm & Push Live Now"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function VoiceAuditApprovePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <VoiceAuditApproveInner />
    </Suspense>
  );
}
