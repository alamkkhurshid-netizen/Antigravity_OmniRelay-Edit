"use client";

import { useEffect, useState } from "react";
import { BookOpenCheck, CheckCircle2, Sparkles, XCircle } from "lucide-react";

type KbItem = {
  id: string;
  question_pattern: string;
  verified_answer: string | null;
  step_id: string | null;
  status: "gap_pending" | "approved" | "dismissed";
  asked_count: number;
  sample_user_phone: string | null;
  updated_at: string;
};

export default function OemKnowledgePage() {
  const [items, setItems] = useState<KbItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [newQ, setNewQ] = useState("");
  const [newA, setNewA] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function reload() {
    try {
      const res = await fetch("/api/oem/knowledge", { cache: "no-store" });
      const json = (await res.json()) as { items?: KbItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load knowledge base.");
      setItems(json.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/oem/knowledge", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) throw new Error(json?.error || "Failed to load knowledge base.");
        setItems((json?.items as KbItem[]) || []);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function approveItem(item: KbItem) {
    const answer = (answers[item.id] ?? item.verified_answer ?? "").trim();
    if (!answer) {
      setError("Please enter a verified answer before teaching Aarav.");
      return;
    }
    setError("");
    setBusyId(item.id);
    try {
      const res = await fetch("/api/oem/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, verified_answer: answer, decision: "approve" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to approve.");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to approve.");
    } finally {
      setBusyId(null);
    }
  }

  async function dismissItem(id: string) {
    setBusyId(id);
    try {
      await fetch("/api/oem/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision: "dismiss" }),
      });
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  async function addManualQa(e: React.FormEvent) {
    e.preventDefault();
    if (!newQ.trim() || !newA.trim()) return;
    setBusyId("new");
    setError("");
    try {
      const res = await fetch("/api/oem/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_pattern: newQ.trim(), verified_answer: newA.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add Q&A.");
      setNewQ("");
      setNewA("");
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add Q&A.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-black uppercase tracking-widest text-[#1bc5a8]">
          Self-Improving Onboarding Manager
        </span>
        <h1 className="mt-1 text-2xl font-bold text-white">Aarav Knowledge &amp; Unanswered Gaps</h1>
        <p className="mt-1 text-sm text-slate-400">
          Review questions Aarav couldn&apos;t answer during clinic onboarding, approve verified answers once, and Aarav learns them immediately for all future clinics.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-800 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void addManualQa(e)} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Sparkles className="size-4 text-[#1bc5a8]" />
          <span>Teach Aarav a New Onboarding Q&amp;A Directly</span>
        </div>
        <input
          type="text"
          value={newQ}
          onChange={(e) => setNewQ(e.target.value)}
          placeholder="Customer Question (e.g. Can I change my branch forwarding number after onboarding?)"
          className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
        />
        <textarea
          rows={2}
          value={newA}
          onChange={(e) => setNewA(e.target.value)}
          placeholder="Verified Answer for Aarav..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-white"
        />
        <button
          type="submit"
          disabled={busyId === "new" || !newQ.trim() || !newA.trim()}
          className="rounded-lg bg-[#1bc5a8] px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#17ad93] cursor-pointer disabled:opacity-50"
        >
          {busyId === "new" ? "Saving…" : "Approve & Teach Aarav"}
        </button>
      </form>

      {loading ? (
        <div className="text-sm text-slate-400">Loading Aarav&apos;s knowledge queue…</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          No unanswered onboarding questions captured yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <BookOpenCheck className="size-4 text-[#1bc5a8]" />
                    <span className="text-sm font-bold text-white">{item.question_pattern}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Step: {item.step_id || "onboarding"} · Asked {item.asked_count}x · User: {item.sample_user_phone || "—"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    item.status === "approved"
                      ? "bg-emerald-950 text-emerald-300 border border-emerald-700"
                      : item.status === "dismissed"
                        ? "bg-slate-800 text-slate-400"
                        : "bg-amber-950 text-amber-300 border border-amber-700"
                  }`}
                >
                  {item.status.replace("_", " ")}
                </span>
              </div>

              <textarea
                rows={2}
                value={answers[item.id] ?? item.verified_answer ?? ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))}
                placeholder="Type the verified answer for Aarav to use..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-white"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => void approveItem(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="size-3.5" />
                  Approve &amp; Teach Aarav
                </button>
                {item.status === "gap_pending" && (
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void dismissItem(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
                  >
                    <XCircle className="size-3.5" />
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
