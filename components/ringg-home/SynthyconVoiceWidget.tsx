"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DEMO_LANGUAGES, type DemoLanguageId } from "@/lib/sandbox/cached-workflows";

type ConciergeMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  cachedLabel?: string;
  actionCard?: { label: string; href: string };
};

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const QUICK_PROMPTS = [
  "What does Synthycon offer?",
  "Show pricing plans",
  "How does 0% WhatsApp work?",
  "Book a demo call",
];

const ENGAGEMENT_KEY = "synthycon_engage_v1";

function bumpGlobalEngagement() {
  try {
    const raw = window.sessionStorage.getItem(ENGAGEMENT_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      token: string;
      issuedAt: number;
      minDwellSeconds: number;
      earlyDwellSeconds: number;
      earlyMinInteractions: number;
      interactions?: number;
    };
    parsed.interactions = (parsed.interactions || 0) + 1;
    window.sessionStorage.setItem(ENGAGEMENT_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage access errors
  }
}

export function SynthyconVoiceWidget() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<DemoLanguageId>("en-IN");
  const [soundOn, setSoundOn] = useState(true);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [messages, setMessages] = useState<ConciergeMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi, I'm Myna — Synthycon's own language model. Ask me about our 4 workflows, ₹399–₹7,499 pricing, 0% WhatsApp markup, or speak live!",
      cachedLabel: "Myna Ready",
    },
  ]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef(0);
  const nextMsgId = (prefix: string) => {
    msgSeqRef.current += 1;
    return `${prefix}_${msgSeqRef.current}`;
  };

  // Initialize tamper-proof dwell session on first public page load
  useEffect(() => {
    try {
      if (!window.sessionStorage.getItem(ENGAGEMENT_KEY)) {
        fetch("/api/sandbox/session", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (data: {
              token?: string;
              issuedAt?: number;
              minDwellSeconds?: number;
              earlyDwellSeconds?: number;
              earlyMinInteractions?: number;
            } | null) => {
              if (data?.token && data.issuedAt) {
                window.sessionStorage.setItem(
                  ENGAGEMENT_KEY,
                  JSON.stringify({
                    token: data.token,
                    issuedAt: data.issuedAt,
                    minDwellSeconds: data.minDwellSeconds ?? 180,
                    earlyDwellSeconds: data.earlyDwellSeconds ?? 90,
                    earlyMinInteractions: data.earlyMinInteractions ?? 2,
                    interactions: 0,
                  })
                );
              }
            }
          )
          .catch(() => {
            // Non-blocking
          });
      }
    } catch {
      // Ignore storage access
    }
  }, []);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, interimText, open]);

  function stopPlayback() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  function playReplyAudio(answer: string, audioDataUrl?: string | null) {
    if (!soundOn) return;
    stopPlayback();

    if (audioDataUrl) {
      const audio = new Audio(audioDataUrl);
      audioRef.current = audio;
      setSpeaking(true);
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      void audio.play().catch(() => setSpeaking(false));
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(answer);
      const found = DEMO_LANGUAGES.find((l) => l.id === language);
      u.lang = found?.sarvamCode || "en-IN";
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    }
  }

  async function submitQuestion(text: string, audioBlob?: Blob) {
    const clean = text.trim();
    if (!clean && !audioBlob) return;

    stopPlayback();
    bumpGlobalEngagement();
    const userMsgId = nextMsgId("u");
    if (clean) {
      setMessages((prev) => [...prev, { id: userMsgId, role: "user", text: clean }]);
    }
    setInputText("");
    setInterimText("");
    setThinking(true);

    try {
      let res: Response;
      const historyPayload = messages.slice(-4).map((m) => ({ role: m.role, text: m.text }));
      if (audioBlob) {
        const fd = new FormData();
        fd.append("audio", audioBlob, "voice.webm");
        fd.append("language", language);
        fd.append("wantAudio", soundOn ? "true" : "false");
        fd.append("history", JSON.stringify(historyPayload));
        res = await fetch("/api/public-voice-concierge", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/public-voice-concierge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: clean,
            language,
            wantAudio: soundOn,
            history: historyPayload,
          }),
        });
      }

      const json = (await res.json()) as {
        ok?: boolean;
        question?: string;
        answer?: string;
        error?: string;
        ragCached?: boolean;
        ttsCached?: boolean;
        audioDataUrl?: string | null;
        actionCard?: { label: string; href: string };
      };

      if (!res.ok || !json.ok || !json.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("e"),
            role: "assistant",
            text: json.error || "Could not reach Myna right now. Please try again.",
          },
        ]);
        return;
      }

      if (!clean && json.question) {
        setMessages((prev) => [
          ...prev,
          { id: userMsgId, role: "user", text: json.question || "" },
        ]);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("a"),
          role: "assistant",
          text: json.answer || "",
          cachedLabel: json.ragCached && json.ttsCached ? "Cached · ₹0" : "Myna RAG",
          actionCard: json.actionCard,
        },
      ]);

      playReplyAudio(json.answer, json.audioDataUrl);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("e"),
          role: "assistant",
          text: "Network hiccup connecting to Myna. Please try again.",
        },
      ]);
    } finally {
      setThinking(false);
    }
  }

  async function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setListening(false);
      return;
    }

    stopPlayback();
    const SpeechRec =
      typeof window !== "undefined"
        ? ((window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
            (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor }).webkitSpeechRecognition)
        : undefined;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        const found = DEMO_LANGUAGES.find((l) => l.id === language);
        rec.lang = found?.sarvamCode || "en-IN";
        rec.interimResults = true;
        rec.continuous = false;

        let finalTranscript = "";
        rec.onresult = (ev) => {
          let interim = "";
          for (let i = 0; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) finalTranscript += r[0].transcript + " ";
            else interim += r[0].transcript;
          }
          setInterimText((finalTranscript + interim).trim());
        };
        rec.onerror = () => setListening(false);
        rec.onend = () => {
          setListening(false);
          const spoken = finalTranscript.trim();
          if (spoken) {
            void submitQuestion(spoken);
          } else {
            setInterimText("");
          }
        };
        recognitionRef.current = rec;
        setListening(true);
        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    // Fallback: record short WebM audio clip for Groq Whisper transcription
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks: BlobPart[] = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        mr.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          setListening(false);
          if (chunks.length > 0) {
            const blob = new Blob(chunks, { type: "audio/webm" });
            void submitQuestion("", blob);
          }
        };
        mediaRecorderRef.current = mr;
        setListening(true);
        mr.start();
      } catch {
        setListening(false);
      }
    }
  }

  return (
    <div className="fixed bottom-4 right-4 z-[92] flex flex-col items-end">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Synthycon AI Support powered by Myna"
          className="group inline-flex items-center gap-2.5 rounded-full bg-[#071426] hover:bg-slate-900 border border-white/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-2xl shadow-slate-950/35 transition-all cursor-pointer"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
          </span>
          <Mic className="w-3.5 h-3.5 text-teal-300" />
          <span>Talk to Myna AI</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2rem)] sm:w-[370px] rounded-3xl border border-gray-200 bg-white shadow-2xl shadow-slate-950/25 overflow-hidden flex flex-col">
          {/* Header matching Synthycon dark-slate + Myna branding */}
          <div className="bg-[#071426] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                <Image
                  src="/brand/logos/synthycon-symbol-reverse.svg"
                  alt="Synthycon"
                  width={20}
                  height={20}
                  className="w-5 h-5"
                />
              </div>
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5 text-xs font-semibold truncate">
                  <span>Synthycon AI Support</span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                </div>
                <div className="text-[10.5px] text-teal-300 font-medium truncate">
                  Myna · Synthycon’s Own Language Model
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <select
                aria-label="Myna response language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as DemoLanguageId)}
                className="rounded-lg bg-white/10 border border-white/15 px-1.5 py-1 text-[10.5px] font-semibold text-white outline-none cursor-pointer"
              >
                {DEMO_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id} className="text-gray-900">
                    {l.shortLabel}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (soundOn) stopPlayback();
                  setSoundOn((s) => !s);
                }}
                aria-label={soundOn ? "Mute voice replies" : "Unmute voice replies"}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setOpen(false);
                }}
                aria-label="Close Synthycon AI concierge"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Transcript Thread */}
          <div className="h-[290px] overflow-y-auto px-4 py-3 space-y-3 bg-[#F8FAFC] text-left">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#4F46E5] text-white rounded-br-sm"
                      : "bg-white border border-gray-200/90 text-gray-800 rounded-bl-sm shadow-2xs"
                  }`}
                >
                  <p>{m.text}</p>
                  {m.actionCard && (
                    <Link
                      href={m.actionCard.href}
                      onClick={() => setOpen(false)}
                      className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-[10.5px] font-semibold text-[#4F46E5] hover:bg-indigo-100 transition-colors"
                    >
                      {m.actionCard.label}
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
                {m.cachedLabel && (
                  <span className="mt-1 text-[10px] font-medium text-gray-400 px-1">
                    {m.cachedLabel}
                  </span>
                )}
              </div>
            ))}

            {interimText && (
              <div className="flex justify-end">
                <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-indigo-100 text-indigo-900 px-3 py-2 text-xs italic">
                  {interimText}...
                </div>
              </div>
            )}

            {thinking && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-600">
                  <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] animate-spin" />
                  <span>Myna is thinking...</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Quick Prompt Chips (only early in thread) */}
          {messages.length <= 2 && (
            <div className="px-3 py-2 bg-white border-t border-gray-100 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="rounded-full border border-gray-200 bg-gray-50 hover:bg-indigo-50 hover:border-indigo-200 px-2.5 py-1 text-[10.5px] font-medium text-gray-700 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Voice + Text Controls Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(inputText);
            }}
            className="p-3 bg-white border-t border-gray-200 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type or tap mic to speak..."
                className="flex-1 min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || thinking}
                aria-label="Send message to Myna"
                className="w-8 h-8 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void toggleMic()}
                aria-label={listening ? "Stop microphone" : "Speak to Myna"}
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                  listening
                    ? "bg-[#4F46E5] border-[#4F46E5] text-white ring-4 ring-indigo-500/25 animate-pulse"
                    : "bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {(speaking || listening) && (
                <button
                  type="button"
                  onClick={() => {
                    if (listening) {
                      recognitionRef.current?.stop();
                      setListening(false);
                    }
                    stopPlayback();
                  }}
                  aria-label="Stop active voice call"
                  className="w-10 h-10 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
