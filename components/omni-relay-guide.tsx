"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, Send, ShieldCheck, Sparkles, X, Loader2, LifeBuoy, CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { guideContextForPath, guideSupport } from "@/lib/omni-relay-guide";

type Message = { role: "user" | "model"; text: string };
type GuideNavAction = { label: string; href: string };

const SAFE_INTERNAL_ROUTE = /^\/(app|book|pricing|patient)(\/[^\s\]|]*)?(\?[^\s\]|]*)?$/;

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
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);

  // Support Ticket Escalation State
  const [ticketOpen, setTicketOpen] = useState(false);
  const [ticketEmail, setTicketEmail] = useState("");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [ticketPriority, setTicketPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{ success: boolean; message: string; ticketNumber?: string } | null>(null);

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
  }, [messages, busy]);

  async function ask(value = question) {
    const prompt = value.trim();
    if (prompt.length < 2 || busy) return;
    const previous = messages.slice(-6);
    setQuestion("");
    setError("");
    setBusy(true);
    setMessages((current) => [...current, { role: "user", text: prompt }, { role: "model", text: "" }]);

    try {
      const response = await fetch("/api/omni-relay-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: prompt, pathname, history: previous }),
      });
      if (!response.ok || !response.body) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error ?? "Synthycon Guide could not answer right now.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((current) => current.map((item, index) => index === current.length - 1 ? { ...item, text: item.text + chunk } : item));
      }
    } catch (caught) {
      setMessages((current) => current.slice(0, -1));
      setError(caught instanceof Error ? caught.message : "Synthycon Guide could not answer right now.");
    } finally {
      setBusy(false);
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
        <span className="text-xs font-bold tracking-tight">Guide</span>
      </button>

      {open && (
        <aside 
          className="fixed bottom-4 right-4 z-50 flex h-[min(580px,calc(100vh-2rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-xl" 
          aria-label="Synthycon Guide"
        >
          {/* Header */}
          <header className="relative flex shrink-0 flex-col gap-3 border-b border-slate-100 bg-white/60 p-4 backdrop-blur-md">
            <button 
              type="button" 
              className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer" 
              onClick={() => { setOpen(false); setTicketOpen(false); }} 
              aria-label="Close Synthycon Guide"
            >
              <X className="size-5" />
            </button>
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                <BookOpenCheck aria-hidden="true" className="size-5" />
              </span>
              <div className="pr-8">
                <span className="mb-0.5 block text-xs font-bold uppercase tracking-widest text-[#2E37A4]">
                  Synthycon Guide
                </span>
                <h2 className="text-base font-bold leading-tight text-slate-900">Practical help, in context.</h2>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              Verified product help for <b className="text-slate-700">{context.title}</b>. It never reads workspace or patient data.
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
                  onClick={() => { setTicketOpen(false); setTicketFeedback(null); }}
                  className="text-xs text-slate-500 hover:text-slate-700 font-semibold"
                >
                  ← Back to chat
                </button>
              </div>

              {ticketFeedback ? (
                <div className={`p-4 rounded-xl border text-xs space-y-2 ${ticketFeedback.success ? "bg-teal-50 border-teal-200 text-teal-900" : "bg-rose-50 border-rose-200 text-rose-900"}`}>
                  <div className="flex items-center gap-2 font-bold">
                    {ticketFeedback.success ? <CheckCircle2 className="size-4 text-teal-600" /> : <X className="size-4 text-rose-600" />}
                    <span>{ticketFeedback.success ? `Ticket #${ticketFeedback.ticketNumber} Raised` : "Submission Failed"}</span>
                  </div>
                  <p className="leading-relaxed">{ticketFeedback.message}</p>
                  {ticketFeedback.success && (
                    <button
                      type="button"
                      onClick={() => { setTicketOpen(false); setTicketFeedback(null); }}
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
            /* Thread (Chat history) */
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50" ref={threadRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="flex items-start gap-3 rounded-2xl bg-indigo-50 p-4 border border-indigo-100/50">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-indigo-500 text-white shadow-sm shadow-indigo-500/20">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <b className="mb-1 block text-sm font-bold text-indigo-900">Get unstuck quickly</b>
                    <p className="text-xs leading-relaxed text-indigo-700/80">
                      Ask what this page does, why it matters, or how any Synthycon function works.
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
                const priorUserPrompt = index > 0 && messages[index - 1]?.role === "user" ? messages[index - 1].text : "";

                return (
                  <article className="flex w-full justify-start" key={`model-${index}`}>
                    <div className="max-w-[90%] space-y-2.5 rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white px-4 py-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                      <div className="whitespace-pre-wrap">
                        {cleanText || (busy ? <span className="flex items-center gap-2 text-slate-400"><Loader2 className="size-3.5 animate-spin" /> Analyzing knowledge base…</span> : "")}
                      </div>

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
                  {context.suggestions.map((suggestion) => (
                    <button 
                      type="button" 
                      key={suggestion} 
                      disabled={busy} 
                      onClick={() => void ask(suggestion)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-[#2E37A4] hover:text-[#2E37A4] disabled:opacity-50 cursor-pointer"
                    >
                      <span className="truncate">{suggestion}</span>
                      <ArrowUpRight className="size-3 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
              
              <form 
                className="relative flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-[#2E37A4] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#2E37A4]/20 transition-all" 
                onSubmit={(event) => { event.preventDefault(); void ask(); }}
              >
                <textarea 
                  value={question} 
                  onChange={(event) => setQuestion(event.target.value)} 
                  placeholder={`Ask anything about ${context.title}…`} 
                  maxLength={800} 
                  rows={1}
                  className="w-full resize-none bg-transparent py-2.5 pl-3 pr-10 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void ask();
                    }
                  }}
                />
                <button 
                  type="submit" 
                  disabled={busy || question.trim().length < 2} 
                  aria-label="Ask Synthycon Guide"
                  className="absolute right-1.5 grid size-7 place-items-center rounded-lg bg-[#2E37A4] text-white transition-colors hover:bg-[#066d9c] disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer"
                >
                  <Send className="size-3.5 ml-0.5" />
                </button>
              </form>
              
              {error && <p className="text-xs font-medium text-rose-500" role="status">{error}</p>}
              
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
            Informational only · Do not enter patient, customer, payment or secret data.
          </footer>
        </aside>
      )}
    </>
  );
}

