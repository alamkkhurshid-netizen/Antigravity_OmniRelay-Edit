"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { guideContextForPath, guideSupport } from "@/lib/omni-relay-guide";

interface PendingProposal {
  id: string;
  actionType: string;
  title: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  preview: {
    scopeSummary: string;
    totalAffected: number;
    whatsappReady: number;
    sessionFreeCount: number;
    templateRequiredCount: number;
    callbackNeededCount: number;
    warnings: string[];
    estimatedCostLabel: string;
  };
}

interface ExecutedProposalSummary {
  ok: boolean;
  summaryText: string;
  waSent: number;
  callbackNeededCount: number;
  calendarUpdated: boolean;
}

type Message = {
  role: "user" | "model";
  text: string;
  proposal?: PendingProposal | null;
  executed?: ExecutedProposalSummary | null;
  dismissed?: boolean;
};

type GuideNavAction = { label: string; href: string };

const SAFE_INTERNAL_ROUTE = /^\/(app|book|pricing|patient)(\/[^\s\]|]*)?(\?[^\s\]|]*)?$/;

const COPILOT_STARTER_PROMPTS = [
  "How many patients do we have today across all doctors?",
  "What is my wallet balance, voice minutes left & monthly WA cost?",
  "Analyze this month's clinic data & what I should improve first",
  "Cancel Doctor A's or today's clinic appointments cleanly",
];

function extractGuideActions(rawText: string): { cleanText: string; actions: GuideNavAction[] } {
  const actions: GuideNavAction[] = [];
  const seen = new Set<string>();
  const completeTagRegex = /\[\[GO:([^|\]]+)\|([^\]]+)\]\]/g;
  let withoutTags = rawText.replace(completeTagRegex, (_match, label: string, href: string) => {
    const cleanHref = href.trim();
    const cleanLabel = label.trim();
    if (cleanLabel && SAFE_INTERNAL_ROUTE.test(cleanHref) && !seen.has(cleanHref)) {
      seen.add(cleanHref);
      actions.push({ label: cleanLabel, href: cleanHref });
    }
    return "";
  });
  // Hide incomplete trailing [[GO:... tag while token stream is mid-tag
  withoutTags = withoutTags.replace(/\[\[GO:[^\]]*$/, "").trim();
  return { cleanText: withoutTags, actions: actions.slice(0, 2) };
}

export function SynthyconGuide() {
  const pathname = usePathname();
  const context = guideContextForPath(pathname);
  const supportHref = `mailto:${guideSupport.email}?subject=${encodeURIComponent(`Synthycon Guide support — ${context.title}`)}`;

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"copilot" | "guide">("copilot");
  const [voiceSpeak, setVoiceSpeak] = useState(false);

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);

  // Voice recording state (uses existing Groq Whisper multilingual endpoint)
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Support Ticket Escalation State
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketEmail, setTicketEmail] = useState("");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketPriority, setTicketPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{
    success: boolean;
    message: string;
    ticketNumber?: string;
  } | null>(null);

  useEffect(() => {
    const reset = window.setTimeout(() => {
      setMessages([]);
      setQuestion("");
      setError("");
    }, 0);
    return () => window.clearTimeout(reset);
  }, [pathname]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, transcribing]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakText(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
    utter.lang = "en-IN";
    utter.rate = 1.03;
    window.speechSynthesis.speak(utter);
  }

  async function ask(value = question, spokenReply = voiceSpeak) {
    const prompt = value.trim();
    if (prompt.length < 2 || busy) return;
    const previous = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setQuestion("");
    setError("");
    setBusy(true);

    if (mode === "copilot") {
      setMessages((current) => [
        ...current,
        { role: "user", text: prompt },
        { role: "model", text: "" },
      ]);
      try {
        const response = await fetch("/api/clinic-copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "chat", question: prompt, history: previous }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          replyText?: string;
          pendingProposal?: PendingProposal | null;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Clinic Copilot could not process that request.");
        }
        const reply = data.replyText || "Done.";
        setMessages((current) =>
          current.map((item, idx) =>
            idx === current.length - 1
              ? { role: "model", text: reply, proposal: data.pendingProposal ?? null }
              : item
          )
        );
        if (spokenReply) speakText(reply);
      } catch (caught) {
        setMessages((current) => current.slice(0, -1));
        setError(caught instanceof Error ? caught.message : "Clinic Copilot could not respond right now.");
      } finally {
        setBusy(false);
      }
      return;
    }

    // Product Guide Read-Only SSE stream
    setMessages((current) => [
      ...current,
      { role: "user", text: prompt },
      { role: "model", text: "" },
    ]);

    try {
      const response = await fetch("/api/omni-relay-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: prompt, pathname, history: previous }),
      });
      if (!response.ok || !response.body) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(result.error ?? "Synthycon Guide could not answer right now.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullReply = "";
      while (true) {
        const { done, value: chunkBytes } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(chunkBytes, { stream: true });
        fullReply += chunk;
        setMessages((current) =>
          current.map((item, index) =>
            index === current.length - 1 ? { ...item, text: item.text + chunk } : item
          )
        );
      }
      if (spokenReply) speakText(fullReply.replace(/\[\[GO:[^\]]+\]\]/g, ""));
    } catch (caught) {
      setMessages((current) => current.slice(0, -1));
      setError(caught instanceof Error ? caught.message : "Synthycon Guide could not answer right now.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmProposal(msgIndex: number, proposal: PendingProposal) {
    setConfirmingId(proposal.id);
    setError("");
    try {
      const res = await fetch("/api/clinic-copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_execute",
          proposal: {
            actionType: proposal.actionType,
            payload: proposal.payload,
            idempotencyKey: proposal.idempotencyKey,
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        result?: ExecutedProposalSummary;
      };
      if (!res.ok || !json.result) {
        throw new Error(json.error ?? "Failed to apply confirmed action.");
      }
      setMessages((current) =>
        current.map((item, idx) =>
          idx === msgIndex ? { ...item, executed: json.result } : item
        )
      );
      if (voiceSpeak && json.result.summaryText) {
        speakText(json.result.summaryText);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not execute confirmed action.");
    } finally {
      setConfirmingId(null);
    }
  }

  function handleDismissProposal(msgIndex: number) {
    setMessages((current) =>
      current.map((item, idx) => (idx === msgIndex ? { ...item, dismissed: true } : item))
    );
  }

  async function toggleMicRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording requires a modern browser microphone permission.");
      return;
    }

    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        setRecording(false);
        for (const t of stream.getTracks()) t.stop();
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 400) return;

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("audio", blob, "voice-command.webm");
          form.append("language", "en-IN");
          const res = await fetch("/api/encounters/transcribe-chunk", {
            method: "POST",
            body: form,
          });
          const data = (await res.json().catch(() => ({}))) as { text?: string; transcript?: string; error?: string };
          const text = String(data.text || data.transcript || "").trim();
          if (!res.ok || !text) {
            throw new Error(data.error || "Could not transcribe audio command cleanly.");
          }
          // Speak back automatically when the user asked via voice mic
          await ask(text, true);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Voice transcription failed.");
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access denied. Allow mic access or type your request below.");
    }
  }

  async function handleTicketSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ticketMessage.trim() || !ticketEmail.trim()) return;
    setTicketBusy(true);
    setTicketFeedback(null);

    try {
      const res = await fetch("/api/support/ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: ticketEmail,
          subject: ticketSubject.trim() || `Help inquiry regarding ${context.title}`,
          message: ticketMessage.trim(),
          pathname,
          priority: ticketPriority,
          chatHistory: messages,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setTicketFeedback({ success: false, message: data.error || "Failed to submit ticket." });
      } else {
        setTicketFeedback({
          success: true,
          message: data.message,
          ticketNumber: data.ticketNumber,
        });
        setTicketMessage("");
      }
    } catch {
      setTicketFeedback({ success: false, message: "Network error submitting ticket. Please try again." });
    } finally {
      setTicketBusy(false);
    }
  }

  const activeSuggestions = mode === "copilot" ? COPILOT_STARTER_PROMPTS : context.suggestions;

  return (
    <>
      <button
        type="button"
        className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/95 px-3.5 py-2 text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-xl cursor-pointer backdrop-blur-sm"
        onClick={() => setOpen(true)}
        aria-label="Open Synthycon Guide"
      >
        <div className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#2E37A4] to-[#0F766E]">
          <Sparkles aria-hidden="true" className="size-3.5 text-white" />
        </div>
        <span className="text-xs font-bold tracking-tight">AI Copilot & Guide</span>
      </button>

      {open && (
        <aside
          className="fixed bottom-4 right-4 z-50 flex h-[min(620px,calc(100vh-2rem))] w-[min(410px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-xl"
          aria-label="Synthycon Guide"
        >
          {/* Header */}
          <header className="relative flex shrink-0 flex-col gap-2.5 border-b border-slate-100 bg-white/80 p-4 backdrop-blur-md">
            <div className="absolute right-3 top-3 flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceSpeak;
                  setVoiceSpeak(next);
                  if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                title={voiceSpeak ? "Mute spoken AI replies" : "Read AI replies aloud"}
                className="grid size-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#2E37A4] cursor-pointer"
                aria-label="Toggle voice replies"
              >
                {voiceSpeak ? <Volume2 className="size-4 text-[#0F766E]" /> : <VolumeX className="size-4" />}
              </button>
              <button
                type="button"
                className="grid size-8 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                onClick={() => {
                  setOpen(false);
                  setTicketOpen(false);
                }}
                aria-label="Close Synthycon Guide"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
                {mode === "copilot" ? (
                  <Bot aria-hidden="true" className="size-5 text-[#0F766E]" />
                ) : (
                  <BookOpenCheck aria-hidden="true" className="size-5" />
                )}
              </span>
              <div className="pr-14">
                <span className="mb-0.5 block text-xs font-bold uppercase tracking-widest text-[#2E37A4]">
                  {mode === "copilot" ? "Clinic AI Copilot (Voice + Text)" : "Synthycon Guide"}
                </span>
                <h2 className="text-base font-bold leading-tight text-slate-900">
                  {mode === "copilot" ? "Ask clinic counts or issue commands." : "Practical help, in context."}
                </h2>
              </div>
            </div>

            {/* Dual Mode Switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("copilot");
                  setMessages([]);
                  setError("");
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                  mode === "copilot"
                    ? "bg-white text-[#2E37A4] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Clinic Copilot (Live)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("guide");
                  setMessages([]);
                  setError("");
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
                  mode === "guide"
                    ? "bg-white text-[#2E37A4] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Product Guide (Docs)
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-500">
              {mode === "copilot" ? (
                <>
                  Reads your authenticated clinic schedule, RAG FAQs &amp; queues. Cancellations always preview first.
                </>
              ) : (
                <>
                  Verified product help for <b className="text-slate-700">{context.title}</b>. It never reads workspace or patient data.
                </>
              )}
            </p>
          </header>

          {/* Ticket Submission Overlay */}
          {ticketOpen ? (
            <div className="flex-1 overflow-y-auto p-4 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <LifeBuoy className="size-4 text-[#2E37A4]" />
                  <b className="text-sm text-slate-900">Raise Support Ticket</b>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTicketOpen(false);
                    setTicketFeedback(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-700 font-semibold"
                >
                  ← Back to chat
                </button>
              </div>

              {ticketFeedback ? (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    ticketFeedback.success
                      ? "bg-teal-50 border-teal-200 text-teal-900"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {ticketFeedback.success ? (
                      <CheckCircle2 className="size-4 text-teal-600" />
                    ) : (
                      <X className="size-4 text-rose-600" />
                    )}
                    <span>
                      {ticketFeedback.success ? `Ticket #${ticketFeedback.ticketNumber} Raised` : "Submission Failed"}
                    </span>
                  </div>
                  <p className="leading-relaxed">{ticketFeedback.message}</p>
                  {ticketFeedback.success && (
                    <button
                      type="button"
                      onClick={() => {
                        setTicketOpen(false);
                        setTicketFeedback(null);
                      }}
                      className="mt-2 w-full rounded-lg bg-teal-600 py-1.5 font-bold text-white shadow-sm hover:bg-teal-700"
                    >
                      Done
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleTicketSubmit} className="space-y-3 text-xs">
                  <p className="text-slate-600 leading-relaxed">
                    Need help from our engineering team? Submit your question and we will follow up directly.
                  </p>

                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">Your Email Address *</span>
                    <input
                      type="email"
                      required
                      value={ticketEmail}
                      onChange={(e) => setTicketEmail(e.target.value)}
                      placeholder="doctor@clinic.com"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#2E37A4]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">Subject</span>
                    <input
                      type="text"
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder={`Question regarding ${context.title}`}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#2E37A4]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">Detailed Question or Issue *</span>
                    <textarea
                      required
                      rows={4}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      placeholder="Explain what you need assistance with..."
                      className="w-full rounded-lg border border-slate-200 p-3 text-xs text-slate-900 focus:outline-none focus:border-[#2E37A4]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">Priority Level</span>
                    <select
                      value={ticketPriority}
                      onChange={(e) => setTicketPriority(e.target.value as "normal" | "high" | "urgent")}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#2E37A4]"
                    >
                      <option value="normal">Normal (General Product Question)</option>
                      <option value="high">High (Feature Configuration)</option>
                      <option value="urgent">Urgent (Live Dispatch / Booking Blocker)</option>
                    </select>
                  </label>

                  <button
                    type="submit"
                    disabled={ticketBusy || !ticketMessage.trim() || !ticketEmail.trim()}
                    className="w-full rounded-xl bg-[#2E37A4] py-2.5 font-bold text-white shadow-sm hover:bg-[#066d9c] disabled:opacity-50 cursor-pointer"
                  >
                    {ticketBusy ? "Submitting Ticket…" : "Submit Support Ticket"}
                  </button>
                </form>
              )}
            </div>
          ) : (
            /* Thread */
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50" ref={threadRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="flex items-start gap-3 rounded-2xl bg-indigo-50 p-4 border border-indigo-100/50">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-indigo-500 text-white shadow-sm shadow-indigo-500/20">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <b className="mb-1 block text-sm font-bold text-indigo-900">
                      {mode === "copilot" ? "Your live Clinic X assistant" : "Get unstuck quickly"}
                    </b>
                    <p className="text-xs leading-relaxed text-indigo-700/80">
                      {mode === "copilot"
                        ? "Type or tap the mic to check today's bookings, look up a patient, search clinic FAQs, delay OPD, or cancel today's appointments safely."
                        : "Ask what this page does, why it matters, or how any Synthycon function works."}
                    </p>
                  </div>
                </div>
              )}

              {messages.map((message, index) => {
                if (message.role === "user") {
                  return (
                    <article className="flex w-full justify-end" key={`user-${index}`}>
                      <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-[#2E37A4] px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap text-white shadow-sm">
                        {message.text}
                      </div>
                    </article>
                  );
                }

                const { cleanText, actions } = extractGuideActions(message.text);
                const isUnverified = cleanText.includes("I don't have verified Synthycon guidance for that");
                const priorUserPrompt =
                  index > 0 && messages[index - 1]?.role === "user" ? messages[index - 1].text : "";
                const proposal = message.proposal;
                const executed = message.executed;

                return (
                  <article className="flex w-full justify-start" key={`model-${index}`}>
                    <div className="max-w-[92%] space-y-2.5 rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white px-4 py-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                      <div className="whitespace-pre-wrap">
                        {cleanText ||
                          (busy ? (
                            <span className="flex items-center gap-2 text-slate-400">
                              <Loader2 className="size-3.5 animate-spin" />
                              {mode === "copilot" ? "Checking clinic records…" : "Analyzing knowledge base…"}
                            </span>
                          ) : (
                            ""
                          ))}
                      </div>

                      {/* Staged 2-Step Confirmation Card for Copilot Mutations */}
                      {proposal && !message.dismissed && !executed && (
                        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                          <div className="flex items-start gap-2 font-bold text-amber-950">
                            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                            <span>{proposal.title}</span>
                          </div>
                          <p className="text-amber-900">{proposal.preview.scopeSummary}</p>
                          <div className="grid grid-cols-3 gap-1.5 text-center">
                            <div className="rounded-lg border border-amber-200 bg-white p-1.5">
                              <div className="font-bold text-slate-900">{proposal.preview.totalAffected}</div>
                              <div className="text-slate-500">Affected</div>
                            </div>
                            <div className="rounded-lg border border-emerald-200 bg-white p-1.5">
                              <div className="font-bold text-emerald-700">{proposal.preview.whatsappReady}</div>
                              <div className="text-slate-500">WhatsApp</div>
                            </div>
                            <div className="rounded-lg border border-amber-200 bg-white p-1.5">
                              <div className="font-bold text-amber-700">{proposal.preview.callbackNeededCount}</div>
                              <div className="text-slate-500">Callbacks</div>
                            </div>
                          </div>
                          {proposal.preview.warnings.length > 0 && (
                            <p className="text-amber-800">{proposal.preview.warnings[0]}</p>
                          )}
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={confirmingId === proposal.id}
                              onClick={() => void handleConfirmProposal(index, proposal)}
                              className="flex-1 rounded-lg bg-[#2E37A4] py-1.5 font-semibold text-white hover:bg-[#232b85] disabled:opacity-50 cursor-pointer"
                            >
                              {confirmingId === proposal.id ? "Applying…" : "Confirm & Execute"}
                            </button>
                            <button
                              type="button"
                              disabled={confirmingId === proposal.id}
                              onClick={() => handleDismissProposal(index)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {executed && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                            <CheckCircle2 className="size-4 shrink-0" />
                            <span>Action Executed</span>
                          </div>
                          <p className="mt-1">{executed.summaryText}</p>
                        </div>
                      )}

                      {message.dismissed && !executed && (
                        <p className="italic text-slate-500">Action cancelled before execution.</p>
                      )}

                      {actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                          {actions.map((act) => (
                            <Link
                              key={act.href}
                              href={act.href}
                              onClick={() => setOpen(false)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#2E37A4]/25 bg-indigo-50/70 px-2.5 py-1 text-xs font-semibold text-[#2E37A4] transition hover:bg-indigo-100"
                            >
                              <span>{act.label}</span>
                              <ArrowUpRight className="size-3" />
                            </Link>
                          ))}
                        </div>
                      )}

                      {isUnverified && !busy && (
                        <div className="border-t border-slate-100 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTicketSubject(`Guide coverage request — ${context.title}`);
                              setTicketMessage(priorUserPrompt ? `Question asked: ${priorUserPrompt}` : "");
                              setTicketOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#2E37A4] hover:text-[#2E37A4]"
                          >
                            <LifeBuoy className="size-3" />
                            <span>Request Guide Coverage / Support</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Input Area */}
          {!ticketOpen && (
            <div className="shrink-0 border-t border-slate-100 bg-white p-3 space-y-2.5">
              {messages.length === 0 && (
                <div className="space-y-1.5" aria-label="Suggested questions">
                  {activeSuggestions.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      disabled={busy || transcribing}
                      onClick={() => void ask(suggestion)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-[#2E37A4] hover:text-[#2E37A4] disabled:opacity-50 cursor-pointer"
                    >
                      <span className="truncate">{suggestion}</span>
                      <ArrowUpRight className="size-3 shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {(recording || transcribing) && (
                <div className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs text-teal-900">
                  <span className="font-medium">
                    {recording ? "Listening… tap stop to run voice command" : "Transcribing voice command…"}
                  </span>
                  {transcribing && <Loader2 className="size-3.5 animate-spin text-teal-700" />}
                </div>
              )}

              <form
                className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-[#2E37A4] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#2E37A4]/20 transition-all"
                onSubmit={(event) => {
                  event.preventDefault();
                  void ask();
                }}
              >
                <textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder={
                    mode === "copilot"
                      ? "Ask clinic status or speak a command…"
                      : `Ask anything about ${context.title}…`
                  }
                  maxLength={800}
                  rows={1}
                  className="w-full resize-none bg-transparent py-2.5 pl-3 pr-20 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void ask();
                    }
                  }}
                />
                <div className="absolute right-1.5 flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy || transcribing}
                    onClick={() => void toggleMicRecording()}
                    aria-label={recording ? "Stop voice recording" : "Speak voice command"}
                    className={`grid size-7 place-items-center rounded-lg transition-colors cursor-pointer ${
                      recording
                        ? "bg-rose-600 text-white animate-pulse"
                        : "bg-slate-200/80 text-slate-700 hover:bg-teal-600 hover:text-white"
                    } disabled:opacity-50`}
                  >
                    {recording ? <Square className="size-3" /> : <Mic className="size-3.5" />}
                  </button>
                  <button
                    type="submit"
                    disabled={busy || transcribing || question.trim().length < 2}
                    aria-label="Ask Synthycon Guide"
                    className="grid size-7 place-items-center rounded-lg bg-[#2E37A4] text-white transition-colors hover:bg-[#066d9c] disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                  >
                    <Send className="size-3.5 ml-0.5" />
                  </button>
                </div>
              </form>

              {error && (
                <p className="text-xs font-medium text-rose-500" role="status">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setTicketSubject(question.trim() || `Inquiry regarding ${context.title}`);
                    setTicketOpen(true);
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#2E37A4] hover:underline cursor-pointer"
                >
                  <LifeBuoy className="size-3.5" />
                  <span>Raise Support Ticket</span>
                </button>

                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="size-3.5 text-slate-400" />
                  <a href={supportHref} className="font-semibold text-slate-600 hover:text-[#2E37A4] hover:underline">
                    Email support
                  </a>
                </div>
              </div>
            </div>
          )}

          <footer className="shrink-0 bg-slate-50 py-2 text-center text-xs font-medium uppercase tracking-wider text-slate-400 border-t border-slate-100">
            {mode === "copilot"
              ? "Tenant-scoped Clinic Copilot · Cancellations always require preview approval."
              : "Informational only · Do not enter patient, customer, payment or secret data."}
          </footer>
        </aside>
      )}
    </>
  );
}
