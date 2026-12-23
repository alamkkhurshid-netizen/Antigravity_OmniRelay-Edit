"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, HeartPulse, MessageSquare, Send } from "lucide-react";
import { DoctorCareSummaryModal } from "./doctor-care-summary-modal";

type DoctorThread = {
  conversation_id: string;
  organization_id: string;
  clinic_name: string;
  cln_code?: string | null;
  patient_name: string;
  patient_phone: string;
  chat_scope: "doctor_direct" | "emergency";
  free_window_expires_at?: string | null;
  messages: Array<{
    id: string;
    direction: string;
    text: string;
    attachmentUrl?: string | null;
    attachmentType?: string | null;
    timestamp: string;
  }>;
};

export function DoctorChambersInbox() {
  const [threads, setThreads] = useState<DoctorThread[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [summaryTarget, setSummaryTarget] = useState<{ phone: string; name: string } | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/network/doctor-inbox", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setThreads(Array.isArray(json.threads) ? json.threads : []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void loadThreads();
    }, 0);
    const timer = window.setInterval(() => {
      void loadThreads();
    }, 3000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
    };
  }, [loadThreads]);

  async function sendReply(conversationId: string) {
    const text = (drafts[conversationId] ?? "").trim();
    if (!text || sendingId) return;
    setSendingId(conversationId);
    setActionError("");
    try {
      const res = await fetch("/api/network/doctor-inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation_id: conversationId, text }),
      });
      if (res.ok) {
        setDrafts((prev) => ({ ...prev, [conversationId]: "" }));
        await loadThreads();
      } else {
        const err = await res.json().catch(() => ({}));
        setActionError(String(err.error || "Unable to send reply."));
      }
    } finally {
      setSendingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <MessageSquare className="size-4 text-[#087fb9]" /> Direct Patient Chats (Only Assigned to Your DOC-ID)
        </h2>
        <span className="text-[11px] font-semibold text-slate-500">{threads.length} active thread(s)</span>
      </div>

      {actionError && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 flex items-center justify-between">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError("")} className="font-bold cursor-pointer">✕</button>
        </div>
      )}

      {threads.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          No direct patient follow-ups or emergency chats routed to your DOC-ID yet.
        </p>
      ) : (
        <div className="space-y-3">
          {threads.map((t) => (
            <div key={t.conversation_id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <strong className="text-xs text-slate-900">{t.patient_name}</strong>
                  <span className="text-[10px] font-mono text-slate-500">{t.patient_phone}</span>
                  <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                    {t.clinic_name} {t.cln_code ? `(${t.cln_code})` : ""}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {t.patient_phone && (
                    <button
                      type="button"
                      onClick={() => setSummaryTarget({ phone: t.patient_phone, name: t.patient_name })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[#199A8E] text-[10px] font-bold hover:bg-teal-100 cursor-pointer"
                    >
                      <HeartPulse className="size-3" /> Care Summary
                    </button>
                  )}
                  {t.chat_scope === "emergency" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                      <AlertTriangle className="size-3" /> EMERGENCY
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      24h Follow-Up
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-lg bg-white border border-slate-200 p-2.5">
                {t.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg max-w-[85%] space-y-1 ${
                      m.direction === "outgoing"
                        ? "ml-auto bg-[#071426] text-white"
                        : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    {m.text && <div>{m.text}</div>}
                    {m.attachmentUrl && (
                      <a
                        href={m.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block underline font-semibold text-[10px]"
                      >
                        View {m.attachmentType || "attachment"} ↗
                      </a>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <input
                  value={drafts[t.conversation_id] ?? ""}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [t.conversation_id]: e.target.value }))}
                  placeholder="Reply directly to patient…"
                  className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={sendingId === t.conversation_id || !(drafts[t.conversation_id] ?? "").trim()}
                  onClick={() => void sendReply(t.conversation_id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#087fb9] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Send className="size-3" /> Reply
                </button>
                <button
                  type="button"
                  disabled={sendingId === t.conversation_id}
                  onClick={async () => {
                    setSendingId(t.conversation_id);
                    setActionError("");
                    try {
                      const res = await fetch("/api/network/doctor-inbox", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "handoff_to_clinic",
                          conversation_id: t.conversation_id,
                          text: (drafts[t.conversation_id] ?? "").trim() || undefined,
                        }),
                      });
                      if (res.ok) {
                        await loadThreads();
                      } else {
                        const err = await res.json().catch(() => ({}));
                        setActionError(String(err.error || "Unable to hand off thread to clinic desk."));
                      }
                    } finally {
                      setSendingId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 disabled:opacity-50"
                  title="Forward this query to Clinic Reception"
                >
                  Hand off to Clinic
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <DoctorCareSummaryModal
        patientPhone={summaryTarget?.phone ?? null}
        patientName={summaryTarget?.name}
        onClose={() => setSummaryTarget(null)}
      />
    </section>
  );
}
