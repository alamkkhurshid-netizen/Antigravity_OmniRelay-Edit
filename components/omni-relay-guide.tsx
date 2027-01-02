"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpenCheck,
  CheckCircle2,
  LifeBuoy,
  Loader2,
  MessageSquare,
  Mic,
  PhoneCall,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { guideContextForPath, guideSupport } from "@/lib/omni-relay-guide";
import {
  ASK_COPILOT_EVENT,
  buildAskCopilotPrompt,
  guideFallbackQueryForAlert,
  type AskCopilotPayload,
} from "@/lib/copilot/ask-copilot-event";

interface PendingProposal {
  id: string;
  actionType: string;
  title: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  proposalToken: string;
  preview: {
    scopeSummary: string;
    totalAffected: number;
    whatsappReady: number;
    sessionFreeCount: number;
    templateRequiredCount: number;
    callbackNeededCount: number;
    callbacks?: Array<{ name: string; phone: string | null; timeLabel: string; reason: string }>;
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
  needsEscalation?: boolean;
  proposals?: PendingProposal[];
  executedMap?: Record<string, ExecutedProposalSummary>;
  dismissedMap?: Record<string, boolean>;
};

const AARAV_FLIGHT_GREETING =
  "Welcome aboard Synthycon! I'm Aarav, your Onboarding Manager. Over the next few minutes, I'll guide you through setting up your clinic branches, doctor roster, WhatsApp Cloud, and Maya AI Voice. Ask me anything about onboarding anytime.";

function AaravBubbleMark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className={className}>
      <path
        d="M18 3C9.716 3 3 9.716 3 18C3 26.284 9.716 33 18 33H31C32.105 33 33 32.105 33 31V18C33 9.716 26.284 3 18 3Z"
        fill="#5438FF"
      />
      <path
        d="M22.2 13.4C20.9 12.2 19.1 11.7 17.2 12C14.7 12.4 13 14.3 13 16.5C13 18.8 14.9 20 17.7 20.5C19.8 20.9 20.8 21.5 20.8 22.6C20.8 23.8 19.5 24.6 17.7 24.6C15.9 24.6 14.4 23.9 13.4 22.8L11.5 25C12.9 26.5 15.1 27.3 17.6 27.3C21.3 27.3 23.8 25.4 23.8 22.4C23.8 19.7 21.8 18.3 18.6 17.7C16.7 17.3 15.9 16.9 15.9 15.9C15.9 14.9 16.8 14.3 18.2 14.3C19.5 14.3 20.6 14.8 21.4 15.6L22.2 13.4Z"
        fill="white"
      />
    </svg>
  );
}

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
  withoutTags = withoutTags.replace(/\[\[GO:[^\]]*$/, "").trim();
  return { cleanText: withoutTags, actions: actions.slice(0, 2) };
}

export function SynthyconGuide({
  copilotAllowed = true,
  guideOnly = false,
}: {
  copilotAllowed?: boolean;
  guideOnly?: boolean;
}) {
  const pathname = usePathname();
  const isOnboardingPage = Boolean(pathname?.startsWith("/onboarding"));
  const context = guideContextForPath(pathname);
  const supportHref = `mailto:${guideSupport.email}?subject=${encodeURIComponent(
    isOnboardingPage ? "Synthycon Onboarding Help (Aarav Escalation)" : `Synthycon Guide support: ${context.title}`
  )}`;

  const [open, setOpen] = useState(false);
  const [aiHomeActive, setAiHomeActive] = useState(false);
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      setAiHomeActive(Boolean(detail?.active));
    };
    window.addEventListener("synthycon:ai-home-state", handler);
    setAiHomeActive(document.documentElement.dataset.aiHomeActive === "true");
    return () => window.removeEventListener("synthycon:ai-home-state", handler);
  }, []);
  const hideFloatingPill = aiHomeActive && pathname === "/app";
  const [mode, setMode] = useState<"copilot" | "guide">(!guideOnly && copilotAllowed ? "copilot" : "guide");
  const [voiceSpeak, setVoiceSpeak] = useState(isOnboardingPage);
  const [voiceLang, setVoiceLang] = useState<"English" | "Hindi">("English");
  const voiceLangRef = useRef<"English" | "Hindi">("English");
  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const [question, setQuestion] = useState("");
  const [copilotMessages, setCopilotMessages] = useState<Message[]>([]);
  const [guideMessages, setGuideMessages] = useState<Message[]>(() =>
    isOnboardingPage ? [{ role: "model", text: AARAV_FLIGHT_GREETING }] : []
  );
  const [nudgeBubble, setNudgeBubble] = useState<string>("");
  const [nudgeCount, setNudgeCount] = useState(0);
  const greetedRef = useRef(false);
  const reportedTurnsRef = useRef(0);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const handsFreeRef = useRef(false);
  const vadTimerRef = useRef<number | null>(null);
  const vadAudioCtxRef = useRef<AudioContext | null>(null);

  function flushAaravReport(msgs: Message[]) {
    if (!isOnboardingPage) return;
    const userCount = msgs.filter((m) => m.role === "user").length;
    if (userCount === 0 || userCount <= reportedTurnsRef.current) return;
    reportedTurnsRef.current = userCount;
    const payload = JSON.stringify({
      pathname,
      messages: msgs.map((m) => ({ role: m.role, text: m.text })),
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/onboarding/aarav-report", new Blob([payload], { type: "application/json" }));
    } else {
      void fetch("/api/onboarding/aarav-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => null);
    }
  }
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);
  const unmountedRef = useRef(false);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recordingRef = useRef(false);
  const transcribingRef = useRef(false);
  useEffect(() => {
    recordingRef.current = recording;
  }, [recording]);
  useEffect(() => {
    transcribingRef.current = transcribing;
  }, [transcribing]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const autoStopTimerRef = useRef<number | null>(null);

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

  const messages = mode === "copilot" ? copilotMessages : guideMessages;

  // Reset only Read-Only Product Guide thread on subsequent route changes (preserve initial Aarav greeting on mount)
  const prevPathnameRef = useRef(pathname);
  useEffect(() => {
    if (prevPathnameRef.current === pathname) return;
    prevPathnameRef.current = pathname;
    const reset = window.setTimeout(() => {
      setGuideMessages([]);
      setError("");
    }, 0);
    return () => window.clearTimeout(reset);
  }, [pathname]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [copilotMessages, guideMessages, mode, busy, transcribing]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      handsFreeRef.current = false;
      if (vadTimerRef.current) {
        window.clearInterval(vadTimerRef.current);
        vadTimerRef.current = null;
      }
      if (vadAudioCtxRef.current) {
        vadAudioCtxRef.current.close().catch(() => {});
        vadAudioCtxRef.current = null;
      }
      if (autoStopTimerRef.current) window.clearTimeout(autoStopTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors on teardown
        }
      }
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
      if (ttsAbortRef.current) {
        ttsAbortRef.current.abort();
      }
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
        ttsAudioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function clearVadMonitor() {
    if (vadTimerRef.current) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (vadAudioCtxRef.current) {
      void vadAudioCtxRef.current.close().catch(() => null);
      vadAudioCtxRef.current = null;
    }
  }

  function stopVoicePlayback() {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakFallbackBrowser(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 800));
    utter.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
    utter.rate = 0.92;
    utter.onend = () => {
      if (handsFreeRef.current && !unmountedRef.current) {
        void startMicListening();
      }
    };
    window.speechSynthesis.speak(utter);
  }

  async function speakText(text: string) {
    const clean = text
      .replace(/\[\[ESCALATE_GAP\]\]/g, "")
      .replace(/\[\[GO:[^\]]+\]\]/g, "")
      .trim()
      .slice(0, 780);
    if (clean.length < 4) return;
    stopVoicePlayback();

    const preset = isOnboardingPage ? "aarav_male" : "maya_female";
    const language =
      voiceLangRef.current === "Hindi" || /[\u0900-\u097F]/.test(clean) ? "Hindi" : "English";
    const cacheKey = `${preset}:${language}:${clean}`;

    const playAudioUrl = async (url: string) => {
      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      audio.onended = () => {
        if (ttsAudioRef.current === audio) ttsAudioRef.current = null;
        if (handsFreeRef.current && !unmountedRef.current) {
          void startMicListening();
        }
      };
      await audio.play().catch(() => speakFallbackBrowser(clean));
    };

    const cachedUrl = ttsCacheRef.current.get(cacheKey);
    if (cachedUrl) {
      await playAudioUrl(cachedUrl);
      return;
    }

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    try {
      const res = await fetch("/api/onboarding/voice-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ text: clean, language, preset }),
      });
      if (!res.ok) {
        speakFallbackBrowser(clean);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { audioDataUrl?: string | null };
      if (controller.signal.aborted) return;
      if (data.audioDataUrl) {
        if (ttsCacheRef.current.size >= 40) {
          const first = ttsCacheRef.current.keys().next().value;
          if (first) ttsCacheRef.current.delete(first);
        }
        ttsCacheRef.current.set(cacheKey, data.audioDataUrl);
        await playAudioUrl(data.audioDataUrl);
        return;
      }
    } catch {
      if (controller.signal.aborted) return;
    }
    speakFallbackBrowser(clean);
  }

  async function ask(
    value = question,
    spokenReply = voiceSpeak,
    targetMode = mode,
    options?: { explainAlert?: boolean; alertErrorCode?: string; alertSource?: string }
  ): Promise<boolean> {
    const prompt = value.trim();
    if (prompt.length < 2 || busy) return false;

    const currentList = targetMode === "copilot" ? copilotMessages : guideMessages;
    const previous = currentList.slice(-6).map((m) => ({ role: m.role, text: m.text }));
    const setList = targetMode === "copilot" ? setCopilotMessages : setGuideMessages;

    setQuestion("");
    setError("");
    setBusy(true);

    if (targetMode === "copilot") {
      setList((current) => [...current, { role: "user", text: prompt }, { role: "model", text: "" }]);
      try {
        const response = await fetch("/api/clinic-copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "chat",
            question: prompt,
            history: previous,
            pathname,
            explainAlert: options?.explainAlert === true,
            alertErrorCode: options?.alertErrorCode,
            alertSource: options?.alertSource,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          replyText?: string;
          pendingProposals?: PendingProposal[];
          pendingProposal?: PendingProposal | null;
        };
        if (unmountedRef.current) return false;
        if (!response.ok) {
          throw new Error(data.error ?? "Clinic Copilot could not process that request.");
        }
        const reply = data.replyText || "Done.";
        const proposals =
          Array.isArray(data.pendingProposals) && data.pendingProposals.length > 0
            ? data.pendingProposals
            : data.pendingProposal
              ? [data.pendingProposal]
              : [];
        setList((current) =>
          current.map((item, idx) =>
            idx === current.length - 1 ? { role: "model", text: reply, proposals } : item
          )
        );
        if (spokenReply) speakText(reply);
        return true;
      } catch (caught) {
        if (unmountedRef.current) return false;
        setList((current) => current.slice(0, -1));
        setError(caught instanceof Error ? caught.message : "Clinic Copilot could not respond right now.");
        return false;
      } finally {
        if (!unmountedRef.current) setBusy(false);
      }
    }

    // Read-Only Product Guide SSE Stream
    setList((current) => [...current, { role: "user", text: prompt }, { role: "model", text: "" }]);
    try {
      const response = await fetch("/api/omni-relay-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: prompt,
          pathname,
          preferredLanguage: voiceLangRef.current,
          history: previous,
        }),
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
        if (done || unmountedRef.current) break;
        const chunk = decoder.decode(chunkBytes, { stream: true });
        fullReply += chunk;
        const hasGap = fullReply.includes("[[ESCALATE_GAP]]");
        const cleanChunkText = fullReply.replace(/\[\[ESCALATE_GAP\]\]/g, "").trim();
        setList((current) =>
          current.map((item, index) =>
            index === current.length - 1 ? { ...item, text: cleanChunkText, needsEscalation: hasGap } : item
          )
        );
      }
      if (!unmountedRef.current && spokenReply) {
        speakText(fullReply.replace(/\[\[ESCALATE_GAP\]\]/g, "").replace(/\[\[GO:[^\]]+\]\]/g, ""));
      }
      return true;
    } catch (caught) {
      if (unmountedRef.current) return false;
      setList((current) => current.slice(0, -1));
      setError(caught instanceof Error ? caught.message : "Synthycon Guide could not answer right now.");
      return false;
    } finally {
      if (!unmountedRef.current) setBusy(false);
    }
  }

  const askRef = useRef(ask);
  const modeRef = useRef(mode);
  const lastAlertAskRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });
  useEffect(() => {
    askRef.current = ask;
    modeRef.current = mode;
  });

  // Global listener allowing any screen's <AskCopilotButton /> to pop open Copilot
  // (or Product Guide on Clinic Core plans) with a Zero-PHI alert explanation request.
  useEffect(() => {
    function handleAskCopilotEvent(ev: Event) {
      const detail = (ev as CustomEvent<AskCopilotPayload>).detail;
      if (!detail) return;
      const safeTitle = String(detail.title ?? "").trim();
      const safeMessage = String(detail.message ?? "").trim();
      if (!safeTitle && !safeMessage) return;

      const targetMode: "copilot" | "guide" = !guideOnly && copilotAllowed ? "copilot" : "guide";
      setMode(targetMode);
      setOpen(true);
      setTicketOpen(false);
      setNudgeBubble("");

      if (busyRef.current) {
        setError("Copilot is still answering the previous alert. Please try again in a moment.");
        return;
      }

      const dedupeKey = `${detail.sourcePage ?? ""}|${detail.alertCode ?? ""}|${safeTitle}|${safeMessage}`;
      const now = Date.now();
      if (lastAlertAskRef.current.key === dedupeKey && now - lastAlertAskRef.current.at < 10_000) {
        return;
      }
      lastAlertAskRef.current = { key: dedupeKey, at: now };
      setError("");

      const prompt =
        targetMode === "copilot"
          ? buildAskCopilotPrompt({ ...detail, title: safeTitle, message: safeMessage })
          : guideFallbackQueryForAlert({ ...detail, title: safeTitle, message: safeMessage });

      void askRef
        .current(prompt, false, targetMode, {
          explainAlert: targetMode === "copilot",
          alertErrorCode: detail.errorCode,
          alertSource: detail.eventSource,
        })
        .then((ok) => {
        if (!ok && lastAlertAskRef.current.key === dedupeKey) {
          lastAlertAskRef.current = { key: "", at: 0 };
        }
      });
    }

    window.addEventListener(ASK_COPILOT_EVENT, handleAskCopilotEvent);
    return () => window.removeEventListener(ASK_COPILOT_EVENT, handleAskCopilotEvent);
  }, [guideOnly, copilotAllowed]);

  // Flight-attendant auto-greeting & 60-second inactivity nudge strictly on /onboarding
  useEffect(() => {
    if (!isOnboardingPage) return;
    if (!greetedRef.current) {
      greetedRef.current = true;
      setNudgeBubble("Welcome to Synthycon! I'm Aarav, your Onboarding Manager.");
      if (voiceSpeak) {
        speakText(AARAV_FLIGHT_GREETING);
      }
    }

    let timerId: number | null = null;
    const resetTimer = () => {
      if (timerId) window.clearTimeout(timerId);
      if (nudgeCount >= 2 || busy || recording) return;
      timerId = window.setTimeout(() => {
        if (unmountedRef.current || busy || recording) return;
        setNudgeCount((c) => c + 1);
        const nudgeText =
          "Need a hand with this onboarding step? Ask Aarav anytime. I can explain fields, CSV columns, or WhatsApp & Voice setup.";
        setNudgeBubble(nudgeText);
        if (voiceSpeak) speakText(nudgeText);
      }, 60_000);
    };

    resetTimer();
    const events = ["pointerdown", "keydown", "input", "focus"];
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    const handleUnload = () => flushAaravReport(guideMessages);
    window.addEventListener("pagehide", handleUnload);
    return () => {
      if (timerId) window.clearTimeout(timerId);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
      window.removeEventListener("pagehide", handleUnload);
    };
  }, [isOnboardingPage, nudgeCount, busy, recording, voiceSpeak, guideMessages]);

  async function handleConfirmProposal(msgIndex: number, proposal: PendingProposal) {
    if (confirmingId) return;
    setConfirmingId(proposal.id);
    setError("");
    try {
      const res = await fetch("/api/clinic-copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_execute",
          proposalToken: proposal.proposalToken,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        result?: ExecutedProposalSummary;
      };
      if (!res.ok || json.ok === false || !json.result) {
        throw new Error(json.error ?? "Failed to apply confirmed action.");
      }
      setCopilotMessages((current) =>
        current.map((item, idx) =>
          idx === msgIndex
            ? {
                ...item,
                executedMap: { ...(item.executedMap ?? {}), [proposal.id]: json.result! },
              }
            : item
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

  function handleDismissProposal(msgIndex: number, proposalId: string) {
    setCopilotMessages((current) =>
      current.map((item, idx) =>
        idx === msgIndex
          ? {
              ...item,
              dismissedMap: { ...(item.dismissedMap ?? {}), [proposalId]: true },
            }
          : item
      )
    );
  }

  async function startMicListening() {
    if (recordingRef.current || transcribingRef.current || busyRef.current) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Voice recording requires browser microphone permission.");
      return;
    }

    stopVoicePlayback();
    setError("");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorderOptions: MediaRecorderOptions = { audioBitsPerSecond: 32000 };
      const recorder = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? new MediaRecorder(stream, { ...recorderOptions, mimeType: "audio/webm;codecs=opus" })
        : new MediaRecorder(stream, recorderOptions);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        clearVadMonitor();
        if (autoStopTimerRef.current) {
          window.clearTimeout(autoStopTimerRef.current);
          autoStopTimerRef.current = null;
        }
        if (streamRef.current) {
          for (const t of streamRef.current.getTracks()) t.stop();
          streamRef.current = null;
        }
        if (unmountedRef.current) return;
        setRecording(false);

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 400) {
          handsFreeRef.current = false;
          return;
        }

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("audio", blob, "voice-command.webm");
          form.append("language", voiceLangRef.current === "Hindi" ? "hi" : "en");
          const res = await fetch("/api/onboarding/voice-transcribe", {
            method: "POST",
            body: form,
          });
          const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (unmountedRef.current) return;
          const text = String(data.text || "").trim();
          if (!res.ok || !text) {
            throw new Error(data.error || "Could not transcribe audio command cleanly.");
          }
          await askRef.current(text, true, modeRef.current);
        } catch (err) {
          handsFreeRef.current = false;
          if (!unmountedRef.current) {
            setError(err instanceof Error ? err.message : "Voice transcription failed.");
          }
        } finally {
          if (!unmountedRef.current) setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
      handsFreeRef.current = true;

      // Smart silence auto-stop (VAD): auto-submits 1.4s after user pauses speaking
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          vadAudioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.frequencyBinCount);
          let heardSpeech = false;
          let lastSpeechAt = Date.now();
          vadTimerRef.current = window.setInterval(() => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== "recording") return;
            analyser.getByteTimeDomainData(samples);
            let sumSq = 0;
            for (let i = 0; i < samples.length; i += 1) {
              const v = (samples[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / samples.length);
            const now = Date.now();
            if (rms > 0.014) {
              heardSpeech = true;
              lastSpeechAt = now;
            } else if (heardSpeech && now - lastSpeechAt > 1300) {
              mediaRecorderRef.current.stop();
            }
          }, 150);
        }
      } catch {
        // Fallback to manual stop or 60s timeout if WebAudio VAD unavailable
      }

      autoStopTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          mediaRecorderRef.current.stop();
        }
      }, 60_000);
    } catch {
      clearVadMonitor();
      if (stream) {
        for (const t of stream.getTracks()) t.stop();
      }
      handsFreeRef.current = false;
      streamRef.current = null;
      setRecording(false);
      setError("Microphone access denied or unsupported. Allow mic access or type below.");
    }
  }

  async function toggleMicRecording() {
    if (recording) {
      handsFreeRef.current = false;
      clearVadMonitor();
      if (autoStopTimerRef.current) {
        window.clearTimeout(autoStopTimerRef.current);
        autoStopTimerRef.current = null;
      }
      mediaRecorderRef.current?.stop();
      return;
    }
    await startMicListening();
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

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="alertdialog"][data-state="open"], [data-patient-drawer="true"], [data-appointment-drawer="true"]')) {
        return;
      }
      e.preventDefault();
      flushAaravReport(guideMessages);
      setOpen(false);
      setTicketOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, guideMessages]);

  const activeSuggestions = mode === "copilot" ? COPILOT_STARTER_PROMPTS : context.suggestions;

  return (
    <>
      {isOnboardingPage && !open && nudgeBubble && (
        <div className="fixed bottom-[calc(7.5rem+env(safe-area-inset-bottom))] right-4 lg:bottom-16 z-40 max-w-[270px] rounded-2xl border border-[#2E37A4]/30 bg-white px-3.5 py-2.5 text-xs text-slate-800 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-[#2E37A4]">Aarav · Onboarding Manager</span>
            <button
              type="button"
              onClick={() => setNudgeBubble("")}
              className="grid size-6 place-items-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Dismiss greeting"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1 text-xs leading-snug text-slate-600">{nudgeBubble}</p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setVoiceSpeak(true);
                speakText(AARAV_FLIGHT_GREETING);
                setOpen(true);
                setNudgeBubble("");
              }}
              className="rounded-lg bg-[#2E37A4] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#232a82] cursor-pointer"
            >
              Hear Welcome &amp; Chat
            </button>
          </div>
        </div>
      )}

      {!hideFloatingPill && (
      <button
        type="button"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-4 flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-900/95 px-3.5 py-2 text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-xl cursor-pointer backdrop-blur-sm"
        onClick={() => {
          setOpen(true);
          setNudgeBubble("");
        }}
        aria-label={isOnboardingPage ? "Open Aarav Onboarding Manager" : "AI Copilot & Guide: Open Synthycon Guide"}
      >
        {isOnboardingPage ? (
          <AaravBubbleMark className="size-6 shrink-0" />
        ) : (
          <div className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#2E37A4] to-[#0F766E]">
            <MessageSquare aria-hidden="true" className="size-3.5 text-white" />
          </div>
        )}
        <span className="text-xs font-bold tracking-tight">
          {isOnboardingPage
            ? "Aarav · Onboarding Manager"
            : guideOnly
              ? "Need Help? Ask AI Guide"
              : "AI Copilot & Guide"}
        </span>
      </button>
      )}

      {open && (
        <aside
          className="fixed bottom-4 right-4 z-[70] flex h-[min(640px,calc(100dvh-2rem))] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border border-slate-200/80 bg-white/98 text-slate-900 shadow-2xl backdrop-blur-xl"
          aria-label="Synthycon Guide"
        >
          {/* Header */}
          <header className="relative flex shrink-0 flex-col gap-2.5 border-b border-slate-100 bg-white/80 p-4 backdrop-blur-md">
            <div className="absolute right-3 top-3 flex items-center gap-1">
              {isOnboardingPage && (
                <button
                  type="button"
                  onClick={() => {
                    const next = voiceLang === "English" ? "Hindi" : "English";
                    setVoiceLang(next);
                  }}
                  title="Switch Aarav language (English / Hindi)"
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 transition-colors hover:border-[#5438FF]/40 hover:text-[#5438FF] cursor-pointer"
                  aria-label="Switch language between English and Hindi"
                >
                  {voiceLang === "English" ? "EN" : "HI"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !voiceSpeak;
                  setVoiceSpeak(next);
                  if (!next) {
                    handsFreeRef.current = false;
                    stopVoicePlayback();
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
                className="grid size-8 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                onClick={() => {
                  flushAaravReport(guideMessages);
                  setOpen(false);
                  setTicketOpen(false);
                }}
                aria-label="Close Synthycon Guide"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              {isOnboardingPage ? (
                <AaravBubbleMark className="size-10 shrink-0" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
                  {mode === "copilot" ? (
                    <MessageSquare aria-hidden="true" className="size-5 text-[#0F766E]" />
                  ) : (
                    <BookOpenCheck aria-hidden="true" className="size-5" />
                  )}
                </span>
              )}
              <div className="pr-14">
                <span className="mb-0.5 block text-xs font-bold uppercase tracking-wider text-[#2E37A4]">
                  {isOnboardingPage
                    ? "Aarav · Onboarding Manager"
                    : mode === "copilot"
                      ? "Clinic AI Copilot (Voice + Text)"
                      : "Synthycon Guide"}
                </span>
                <h2 className="text-base font-bold leading-tight text-slate-900">
                  {isOnboardingPage
                    ? "Live voice & step-by-step onboarding help."
                    : mode === "copilot"
                      ? "Ask clinic data, balances or run actions."
                      : "Practical help, in context."}
                </h2>
              </div>
            </div>

            {/* Dual Mode Switch (hidden on pre-workspace / Clinic Core pages so Support Guide works cleanly) */}
            {!guideOnly && copilotAllowed && (
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("copilot");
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
            )}

            <p className="text-xs leading-relaxed text-slate-500">
              {mode === "copilot" ? (
                <>Reads your clinic metrics, balances &amp; RAG docs. Signed previews protect every action.</>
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
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#2E37A4] text-white shadow-sm">
                    <MessageSquare className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <b className="mb-1 block text-sm font-bold text-indigo-900">
                      {mode === "copilot" ? "Your live Clinic/Hospital Gemini" : "Get unstuck quickly"}
                    </b>
                    <p className="text-xs leading-relaxed text-indigo-700/80">
                      {mode === "copilot"
                        ? "Ask live patient counts per doctor, wallet/voice balances, monthly WhatsApp cost, analytics tips, vaccines, or speak/type commands."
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
                const proposals = message.proposals ?? [];

                return (
                  <article className="flex w-full justify-start" key={`model-${index}`}>
                    <div className="max-w-[92%] space-y-2.5 rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white px-4 py-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                      <div className="whitespace-pre-wrap">
                        {cleanText ||
                          (busy ? (
                            <span className="flex items-center gap-2 text-slate-400">
                              <Loader2 className="size-3.5 animate-spin" />
                              {mode === "copilot" ? "Checking live clinic records…" : "Analyzing knowledge base…"}
                            </span>
                          ) : (
                            ""
                          ))}
                      </div>

                      {/* Render ALL Signed Confirmation Cards cleanly */}
                      {proposals.map((proposal) => {
                        const executed = message.executedMap?.[proposal.id];
                        const dismissed = message.dismissedMap?.[proposal.id];

                        if (executed) {
                          return (
                            <div
                              key={proposal.id}
                              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950"
                            >
                              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                                <CheckCircle2 className="size-4 shrink-0" />
                                <span>Action Executed</span>
                              </div>
                              <p className="mt-1">{executed.summaryText}</p>
                            </div>
                          );
                        }

                        if (dismissed) {
                          return (
                            <p key={proposal.id} className="italic text-slate-500">
                              Cancelled: {proposal.title}
                            </p>
                          );
                        }

                        return (
                          <div
                            key={proposal.id}
                            className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2 font-bold text-amber-950">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                                <span>{proposal.title}</span>
                              </div>
                              <span className="shrink-0 rounded-full border border-amber-200 bg-white px-2 py-0.5 text-slate-700 font-semibold">
                                {proposal.preview.estimatedCostLabel}
                              </span>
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
                              <div className="space-y-1 text-amber-800">
                                {proposal.preview.warnings.map((w, wIdx) => (
                                  <p key={wIdx}>• {w}</p>
                                ))}
                              </div>
                            )}

                            {proposal.preview.callbacks && proposal.preview.callbacks.length > 0 && (
                              <div className="max-h-24 space-y-1 overflow-y-auto rounded-lg border border-amber-200 bg-white p-2">
                                <div className="flex items-center gap-1 font-semibold text-slate-700">
                                  <PhoneCall className="size-3 text-amber-600" />
                                  <span>Manual Callback List:</span>
                                </div>
                                {proposal.preview.callbacks.slice(0, 8).map((cb, cIdx) => (
                                  <div key={cIdx} className="flex justify-between gap-2 text-slate-600">
                                    <span className="truncate">{cb.name}</span>
                                    <span className="font-semibold text-[#2E37A4]">{cb.phone || "No phone"}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={confirmingId !== null}
                                onClick={() => void handleConfirmProposal(index, proposal)}
                                className="flex-1 rounded-lg bg-[#2E37A4] py-1.5 font-semibold text-white hover:bg-[#232b85] disabled:opacity-50 cursor-pointer"
                              >
                                {confirmingId === proposal.id ? "Applying…" : "Confirm & Execute"}
                              </button>
                              <button
                                type="button"
                                disabled={confirmingId !== null}
                                onClick={() => handleDismissProposal(index, proposal.id)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        );
                      })}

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
                              setTicketSubject(`Guide coverage request: ${context.title}`);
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
                      ? "Ask clinic status, billing or speak a command…"
                      : `Ask anything about ${context.title}…`
                  }
                  maxLength={800}
                  rows={1}
                  className="w-full resize-none bg-transparent py-2.5 pl-3 pr-24 text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none"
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
                    className={`grid min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:size-8 place-items-center rounded-lg transition-colors cursor-pointer ${
                      recording
                        ? "bg-rose-700 text-white animate-pulse"
                        : "bg-slate-200/80 text-slate-700 hover:bg-teal-700 hover:text-white"
                    } disabled:opacity-50`}
                  >
                    {recording ? <Square className="size-3" /> : <Mic className="size-3.5" />}
                  </button>
                  <button
                    type="submit"
                    disabled={busy || transcribing || question.trim().length < 2}
                    aria-label="Ask Synthycon Guide"
                    className="grid min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 lg:size-8 place-items-center rounded-lg bg-[#2E37A4] text-white transition-colors hover:bg-[#232a82] disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                  >
                    <Send className="size-3.5 ml-0.5" />
                  </button>
                </div>
              </form>

              {error && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-rose-700" role="alert">
                  <span>{error}</span>
                  {/upgrade|voice starter|pro growth/i.test(error) && (
                    <Link
                      href="/app/billing?plan=voice_starter"
                      onClick={() => setOpen(false)}
                      className="inline-flex min-h-6 items-center rounded-md bg-[#2E37A4] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#232a82]"
                    >
                      Upgrade Plan
                    </Link>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {isOnboardingPage ? (
                  <div className="flex flex-wrap items-center gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={() => {
                        setTicketSubject(`Callback Request (+91 93304 83304): Onboarding`);
                        setTicketOpen(true);
                      }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#2E37A4] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#232a82] cursor-pointer"
                    >
                      <PhoneCall className="size-3" aria-hidden="true" />
                      <span>Call Me (Default)</span>
                    </button>
                    <a
                      href={`https://wa.me/919330483304?text=${encodeURIComponent(
                        `Hi Synthycon Team, I need help with clinic onboarding (${question.trim() || "Setup assistance"}).`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={supportHref}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>Email support@synthycon.com</span>
                    </a>
                  </div>
                ) : (
                  <>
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

                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <ShieldCheck className="size-3.5 text-slate-600" aria-hidden="true" />
                      <a href={supportHref} className="font-semibold text-slate-700 hover:text-[#2E37A4] hover:underline">
                        Email support
                      </a>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          <footer className="shrink-0 border-t border-slate-100 bg-slate-50 px-3 py-2 text-center text-xs font-medium uppercase tracking-wider text-slate-600">
            {mode === "copilot"
              ? "Signed Clinic Copilot · Mutations require preview confirmation."
              : "Informational only · Do not enter patient, payment or secret data."}
          </footer>
        </aside>
      )}
    </>
  );
}
