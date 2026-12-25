"use client";

import { ChangeEvent, FormEvent, RefObject, useEffect, useRef } from "react";
import { Info, Paperclip, Phone, PhoneCall, PhoneIncoming, PhoneOutgoing, SendHorizontal, Smile, Video, X } from "lucide-react";
import { Agent, AiSuggestion, Conversation, Message } from "@/app/app/conversations/types";
import { ActiveAttachment } from "@/app/app/conversations/use-conversation-workspace";
import { deliveryPresentation, messageOrigin, object, textFromContent, timeLabel } from "@/app/app/conversations/utils";
import { whatsappFailure } from "@/lib/whatsapp-delivery";

interface ThreadViewProps {
  mobilePanel: "list" | "thread";
  setMobilePanel: (val: "list" | "thread") => void;
  active: Conversation | null;
  activeName: string;
  agents: Agent[];
  updateConversation: (update: { assignedAgentId?: string | null; aiPaused?: boolean }) => void;
  thread: Message[];
  endRef: RefObject<HTMLDivElement | null>;
  send: (e: FormEvent) => void;
  error: string;
  suggesting: boolean;
  suggestReply: () => void;
  serviceWindowOpen: boolean;
  aiSuggestion: AiSuggestion | null;
  setAiSuggestion: (val: AiSuggestion | null) => void;
  draft: string;
  setDraft: (val: string) => void;
  sending: boolean;
  attachment?: ActiveAttachment | null;
  setAttachment?: (val: ActiveAttachment | null) => void;
  uploadingAttachment?: boolean;
  uploadAttachment?: (file: File) => void;
  serviceWindowEndsAt: number;
  openTemplateComposer: (useActiveContact: boolean) => void;
  onOpenInfo?: () => void;
}

export function ThreadView({
  mobilePanel, setMobilePanel, active, activeName, agents, updateConversation,
  thread, endRef, send, error, suggesting, suggestReply, serviceWindowOpen,
  aiSuggestion, setAiSuggestion, draft, setDraft, sending,
  attachment, setAttachment, uploadingAttachment, uploadAttachment,
  serviceWindowEndsAt, openTemplateComposer, onOpenInfo
}: ThreadViewProps) {
  const attachmentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [active?.id, thread.length, endRef]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && uploadAttachment) {
      uploadAttachment(file);
    }
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = "";
    }
  }

  if (!active) {
    return (
      <section className={`${mobilePanel === "list" ? "hidden" : "flex"} min-h-0 flex-col bg-background lg:flex`}>
        <div className="grid flex-1 place-items-center p-6 text-center">
          <div>
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-secondary text-secondary-foreground">
              <SendHorizontal className="h-5 w-5" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">Select a conversation</h2>
            <p className="mt-1 text-sm text-muted-foreground">Customer messages and booking context will appear here.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`${mobilePanel === "list" ? "hidden" : "flex"} min-h-0 flex-col bg-background lg:flex`}>
      <header className="flex shrink-0 items-center justify-between gap-2.5 border-b border-border bg-panel px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button className="rounded-md p-1 text-muted-foreground hover:bg-muted lg:hidden" type="button" onClick={() => setMobilePanel("list")} aria-label="Back to conversations">←</button>
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">{activeName.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0">
            <b className="block truncate text-xs sm:text-sm font-semibold">{activeName}</b>
            <small className="block truncate text-xs text-muted-foreground">{active.ai_paused ? "Human takeover active" : "AI assist ready"} · WhatsApp</small>
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" disabled className="rounded-md p-1.5 text-slate-400 opacity-50 cursor-not-allowed" aria-label="Call patient" title="Direct voice dialing from inbox is disabled"><Phone className="h-3.5 w-3.5" /></button>
          <button type="button" disabled className="rounded-md p-1.5 text-slate-400 opacity-50 cursor-not-allowed" aria-label="Video call" title="Video calling is not enabled"><Video className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={onOpenInfo} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Patient information" title="View patient details"><Info className="h-3.5 w-3.5" /></button>
          <select className="hidden rounded-md border border-input bg-panel px-2 py-1 text-xs outline-none sm:block" aria-label="Assign conversation" value={active.assigned_agent_id ?? ""} onChange={(event) => void updateConversation({ assignedAgentId: event.target.value || null })}>
            <option value="">Unassigned</option>
            {agents.filter((agent) => !agent.ai).map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}
          </select>
          <button type="button" className={`hidden rounded-md px-2 py-1 text-xs font-semibold sm:block ${active.ai_paused ? "bg-accent text-accent-foreground" : "bg-secondary text-secondary-foreground"}`} onClick={() => void updateConversation({ aiPaused: !active.ai_paused })}>{active.ai_paused ? "Takeover" : "AI assist"}</button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        <div className="mx-auto max-w-2xl">
          <p className="mb-3 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider">Conversation history</p>
          {thread.map((message) => {
            const delivery = deliveryPresentation(message.status);
            const failure = whatsappFailure(message.status);
            const outgoing = message.direction === "outgoing";
            const origin = messageOrigin(message);
            const showOriginTag = origin !== "Staff reply" && origin !== "Patient reply";

            const val = object(message.content);

            // Phase 1: Unified Voice Call Card in Conversation Feed
            if (val.kind === "voice_call") {
              const durationSec = typeof val.duration_seconds === "number" ? val.duration_seconds : 0;
              const mins = Math.floor(durationSec / 60);
              const secs = durationSec % 60;
              const durationLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
              const isOutbound = outgoing || val.direction === "outbound";
              const outcomeLabel = String(val.outcome || "completed").replace(/_/g, " ");
              const summaryText = typeof val.summary === "string" && val.summary ? val.summary : "Voice call interaction recorded.";

              return (
                <div key={message.id} className="my-3 mx-auto max-w-md rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 via-slate-50 to-emerald-50 p-3.5 shadow-xs text-slate-800">
                  <div className="flex items-center justify-between pb-2 border-b border-sky-200/50 dark:border-sky-800/50">
                    <div className="flex items-center gap-2">
                      <div className="size-7 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 flex items-center justify-center border border-sky-400/30">
                        {isOutbound ? <PhoneOutgoing className="size-3.5" /> : <PhoneIncoming className="size-3.5" />}
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {isOutbound ? "AI Outbound Call" : "Inbound Voice Call"}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block">Maya Voice AI</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200 font-semibold border border-sky-200 dark:border-sky-700">
                        {durationLabel}
                      </span>
                      <span className="text-xs uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 font-bold border border-emerald-200 dark:border-emerald-700">
                        {outcomeLabel}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-700 leading-relaxed font-medium">
                    {summaryText}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600 pt-1.5 border-t border-slate-200/80">
                    <span>Carrier: Exotel SIP Telephony</span>
                    <time>{timeLabel(message.timestamp)}</time>
                  </div>
                </div>
              );
            }

            const mediaUrl = typeof val.url === "string" ? val.url : null;
            const isImage = val.type === "image" || val.kind === "image";
            const isDoc = val.type === "document" || val.kind === "document";
            const fileName = typeof val.fileName === "string" ? val.fileName : "Document.pdf";
            const messageBody = textFromContent(message.content);

            return (
              <article className={`mb-2 flex ${outgoing ? "justify-end" : "justify-start"}`} key={message.id}>
                <div className={`max-w-[78%] rounded-xl px-3 py-2 text-xs sm:text-[13px] shadow-xs ${outgoing ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border border-border bg-panel text-foreground"}`}>
                  {showOriginTag && <span className={`mb-1 block text-xs font-bold ${outgoing ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{origin}</span>}
                  
                  {/* Photo attachment preview */}
                  {mediaUrl && isImage && (
                    <div className="mb-2 max-w-xs overflow-hidden rounded-lg bg-black/10">
                      <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className="block cursor-pointer">
                        <img src={mediaUrl} alt="Photo" className="max-h-60 w-auto rounded object-cover" />
                      </a>
                    </div>
                  )}

                  {/* Document / PDF attachment card */}
                  {mediaUrl && isDoc && (
                    <div className={`mb-2 flex items-center gap-2 rounded-lg p-2 text-xs ${outgoing ? "bg-black/20 text-white" : "bg-black/5 text-foreground"}`}>
                      <span className="text-lg">📑</span>
                      <a href={mediaUrl} target="_blank" rel="noopener noreferrer" className="truncate font-semibold underline">
                        {fileName}
                      </a>
                    </div>
                  )}

                  {messageBody && (!mediaUrl || messageBody !== "Photo" && messageBody !== "Document") && (
                    <p className="whitespace-pre-wrap leading-relaxed">{messageBody}</p>
                  )}

                  <footer className={`mt-0.5 flex items-center justify-end gap-1 text-xs ${outgoing ? "text-primary-foreground/75" : "text-muted-foreground"}`}>
                    <time>{timeLabel(message.timestamp)}</time>
                    {outgoing && <span title={delivery.label} aria-label={`Message ${delivery.label.toLowerCase()}`}>{delivery.icon} {delivery.label}</span>}
                  </footer>
                  {failure && (
                    <aside className="mt-2 rounded-md border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-950 shadow-xs">
                      <div className="flex items-center justify-between gap-2">
                        <b className="font-semibold text-rose-900">{failure.title}</b>
                        {failure.code && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-rose-800">
                            {failure.code}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-rose-900">{failure.action}</p>
                      {failure.detail && failure.detail !== failure.action && (
                        <p className="mt-1 break-words rounded bg-white/80 px-2 py-1 font-mono text-xs text-rose-800 border border-rose-200/80">
                          {failure.detail}
                        </p>
                      )}
                      <a className="mt-1.5 inline-block text-xs font-semibold text-rose-800 underline underline-offset-2 hover:text-rose-950" href="/app/operations">Review operations →</a>
                    </aside>
                  )}
                </div>
              </article>
            );
          })}
          <div ref={endRef} />
        </div>
      </div>
      <form className="shrink-0 border-t border-border bg-panel p-2.5 sm:p-3" onSubmit={send}>
        {active.ai_paused && <p className="mb-1.5 text-xs font-medium text-accent-foreground">AI is paused while your team handles this conversation.</p>}
        {error && <p className="mb-1.5 rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">{error}</p>}
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <button type="button" className="text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-50" disabled={suggesting || !serviceWindowOpen} onClick={() => void suggestReply()}>{suggesting ? "Checking approved knowledge…" : "Suggest reply"}</button>
          <span className="text-xs text-muted-foreground">Nothing sent automatically</span>
        </div>
        {aiSuggestion && (
          <aside className="mb-2 rounded-lg border border-border bg-muted p-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <b>{aiSuggestion.classification === "business_answer" ? "Grounded draft" : aiSuggestion.classification === "urgent" ? "Urgent escalation" : aiSuggestion.classification === "clinical_handoff" ? "Clinical handoff" : "Human handoff"}</b>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{aiSuggestion.answer}</p>
              </div>
              <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setAiSuggestion(null)} aria-label="Dismiss AI suggestion">×</button>
            </div>
            <button type="button" className="mt-1.5 text-xs font-semibold text-primary" onClick={() => { setDraft(aiSuggestion.answer); setAiSuggestion(null); }}>Use draft</button>
          </aside>
        )}
        {serviceWindowOpen ? (
          <>
            {/* Attachment preview pill if selected or uploading */}
            {(uploadingAttachment || attachment) && (
              <div className="mb-2 flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs text-teal-900 shadow-2xs">
                <div className="flex items-center gap-2 truncate">
                  <span>{attachment?.mediaType === "document" ? "📑" : "🖼️"}</span>
                  <span className="truncate font-medium">
                    {uploadingAttachment ? "Uploading attachment..." : attachment?.fileName}
                  </span>
                </div>
                {!uploadingAttachment && setAttachment && (
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="ml-2 font-bold text-rose-600 hover:text-rose-800"
                    title="Remove attachment"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-xl border border-input bg-background p-1 pl-2.5 shadow-2xs focus-within:ring-1 focus-within:ring-ring">
              {/* Hidden file input for Paperclip */}
              <input
                ref={attachmentInputRef}
                type="file"
                className="hidden"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => attachmentInputRef.current?.click()}
                disabled={uploadingAttachment || sending}
                className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors disabled:cursor-not-allowed"
                title="Attach image or PDF document"
                aria-label="Attach file"
              >
                <Paperclip className="h-3.5 w-3.5" />
              </button>

              <textarea
                className="max-h-24 min-h-6 flex-1 resize-none bg-transparent py-1 text-xs sm:text-[13px] leading-5 outline-none placeholder:text-muted-foreground"
                aria-label="Reply message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={attachment ? "Add a caption (optional)…" : "Write a WhatsApp reply…"}
                rows={1}
              />
              <button type="button" disabled className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground disabled:cursor-not-allowed opacity-50" title="Emoji reactions are not enabled" aria-label="Emoji reactions are not enabled"><Smile className="h-3.5 w-3.5" /></button>
              <button
                className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Send message"
                disabled={(!draft.trim() && !attachment) || sending || uploadingAttachment}
              >
                {sending ? "…" : <SendHorizontal className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">24h reply window active until {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(serviceWindowEndsAt))}.</p>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs">
            <span><b className="block">24-hour reply window closed</b><small className="text-muted-foreground">Use an approved template to contact this patient again.</small></span>
            <button type="button" className="shrink-0 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground" onClick={() => openTemplateComposer(true)}>Send template</button>
          </div>
        )}
      </form>
    </section>
  );
}
