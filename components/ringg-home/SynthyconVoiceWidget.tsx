"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Loader2,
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
  audioUrl?: string | null;
  audioDataUrl?: string | null;
};

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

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

const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function dataUrlToBlobUrl(src: string): { url: string; revoke: boolean } {
  if (!src.startsWith("data:") || typeof window === "undefined") {
    return { url: src, revoke: false };
  }
  try {
    const commaIdx = src.indexOf(",");
    if (commaIdx === -1) return { url: src, revoke: false };
    const header = src.slice(5, commaIdx);
    const base64 = src.slice(commaIdx + 1);
    const mime = header.split(";")[0] || "audio/mpeg";
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return { url: URL.createObjectURL(blob), revoke: true };
  } catch {
    return { url: src, revoke: false };
  }
}

export function SynthyconVoiceWidget() {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<DemoLanguageId>("en-IN");
  const [soundOn, setSoundOn] = useState(true);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [voiceActive, setVoiceActive] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConciergeMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi, I'm Maya on Synthycon's Myna Voice Engine. Tap the mic to start hands-free voice chat, or ask me about pricing, workflows, WhatsApp, or integrations.",
      cachedLabel: "Maya · Myna Engine",
    },
  ]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const audioUnlockedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  // Refs prevent stale closures inside Web Speech callbacks & keep mic alive continuously!
  const voiceSessionActiveRef = useRef(false);
  const botBusyRef = useRef(false);
  const languageRef = useRef<DemoLanguageId>(language);
  const soundOnRef = useRef(soundOn);
  const messagesRef = useRef<ConciergeMessage[]>(messages);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    languageRef.current = language;
    soundOnRef.current = soundOn;
    messagesRef.current = messages;
  }, [language, soundOn, messages]);

  const nextMsgId = (prefix: string) => {
    msgSeqRef.current += 1;
    return `${prefix}_${msgSeqRef.current}`;
  };

  // Initialize tamper-proof dwell session lazily when widget is opened (avoids eager API hit on every page view)
  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, interimText, open]);

  const revokeCurrentObjectUrl = useCallback(() => {
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    revokeCurrentObjectUrl();
    setSpeaking(false);
  }, [revokeCurrentObjectUrl]);

  const unlockAudioElement = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!audioUnlockedRef.current && soundOnRef.current) {
      try {
        const el = new Audio(SILENT_WAV_DATA_URI);
        el.volume = 0.01;
        void el
          .play()
          .then(() => {
            el.pause();
            audioUnlockedRef.current = true;
          })
          .catch(() => {
            // Browser will still allow explicit Play voice clicks
          });
      } catch {
        // Ignore unlock restrictions
      }
    }
  }, []);

  const stopRecognitionHardware = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
  }, []);

  const endVoiceSession = useCallback(() => {
    voiceSessionActiveRef.current = false;
    botBusyRef.current = false;
    setVoiceActive(false);
    setInterimText("");
    stopRecognitionHardware();
    stopPlayback();
  }, [stopPlayback, stopRecognitionHardware]);

  useEffect(() => {
    return () => {
      endVoiceSession();
    };
  }, [endVoiceSession]);

  const startSpeechCycleRef = useRef<() => void>(() => {});

  const resumeListeningIfActive = useCallback(() => {
    botBusyRef.current = false;
    setSpeaking(false);
    if (voiceSessionActiveRef.current) {
      window.setTimeout(() => {
        if (voiceSessionActiveRef.current && !botBusyRef.current) {
          startSpeechCycleRef.current();
        }
      }, 220);
    }
  }, []);

  const playWarmAudio = useCallback(
    (audioUrl?: string | null, audioDataUrl?: string | null) => {
      const rawSrc = audioDataUrl || audioUrl;
      if (!soundOnRef.current || !rawSrc) {
        resumeListeningIfActive();
        return;
      }

      stopPlayback();
      botBusyRef.current = true;
      setSpeaking(true);

      const { url, revoke } = dataUrlToBlobUrl(rawSrc);
      if (revoke) {
        audioObjectUrlRef.current = url;
      }

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        audioRef.current = null;
        revokeCurrentObjectUrl();
        resumeListeningIfActive();
      };
      audio.onerror = () => {
        audioRef.current = null;
        revokeCurrentObjectUrl();
        setMicHint("Audio blocked or unavailable. Tap 'Play voice' below to listen.");
        resumeListeningIfActive();
      };
      void audio.play().catch(() => {
        audioRef.current = null;
        revokeCurrentObjectUrl();
        setMicHint("Tap 'Play voice' on the reply below to hear Myna speak.");
        resumeListeningIfActive();
      });
    },
    [resumeListeningIfActive, revokeCurrentObjectUrl, stopPlayback]
  );

  const submitQuestion = useCallback(
    async (text: string, audioBlob?: Blob) => {
      const clean = text.trim();
      if (!clean && !audioBlob) {
        resumeListeningIfActive();
        return;
      }

      stopPlayback();
      unlockAudioElement();
      stopRecognitionHardware();
      botBusyRef.current = true;
      bumpGlobalEngagement();

      const userMsgId = nextMsgId("u");
      if (clean) {
        setMessages((prev) => [...prev, { id: userMsgId, role: "user", text: clean }]);
      }
      setInputText("");
      setInterimText("");
      setMicHint(null);
      setThinking(true);

      try {
        let res: Response;
        const historyPayload = messagesRef.current
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text }));

        if (audioBlob) {
          const fd = new FormData();
          fd.append("audio", audioBlob, "voice.webm");
          fd.append("language", languageRef.current);
          fd.append("wantAudio", soundOnRef.current ? "true" : "false");
          fd.append("history", JSON.stringify(historyPayload));
          res = await fetch("/api/public-voice-concierge", { method: "POST", body: fd });
        } else {
          res = await fetch("/api/public-voice-concierge", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              question: clean,
              language: languageRef.current,
              wantAudio: soundOnRef.current,
              history: historyPayload,
            }),
          });
        }

        const json = (await res.json()) as {
          ok?: boolean;
          question?: string;
          answer?: string;
          error?: string;
          answerSource?: string;
          ttsCached?: boolean;
          audioUrl?: string | null;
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
          resumeListeningIfActive();
          return;
        }

        if (!clean && json.question) {
          setMessages((prev) => [
            ...prev,
            { id: userMsgId, role: "user", text: json.question || "" },
          ]);
        }

        const badge =
          json.audioUrl || json.ttsCached
            ? "Myna Cached · ₹0"
            : json.answerSource === "groq"
            ? "Myna Groq Live"
            : json.answerSource === "gemini"
            ? "Myna Gemini Live"
            : "Myna RAG";

        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("a"),
            role: "assistant",
            text: json.answer || "",
            cachedLabel: badge,
            actionCard: json.actionCard,
            audioUrl: json.audioUrl,
            audioDataUrl: json.audioDataUrl,
          },
        ]);

        playWarmAudio(json.audioUrl, json.audioDataUrl);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("e"),
            role: "assistant",
            text: "Network hiccup connecting to Myna. Please try again.",
          },
        ]);
        resumeListeningIfActive();
      } finally {
        setThinking(false);
      }
    },
    [playWarmAudio, resumeListeningIfActive, stopPlayback, stopRecognitionHardware, unlockAudioElement]
  );

  const startSpeechCycle = useCallback(() => {
    if (!voiceSessionActiveRef.current || botBusyRef.current) return;

    const SpeechRec =
      typeof window !== "undefined"
        ? ((window as unknown as {
            SpeechRecognition?: SpeechRecognitionCtor;
            webkitSpeechRecognition?: SpeechRecognitionCtor;
          }).SpeechRecognition ||
            (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
              .webkitSpeechRecognition)
        : undefined;

    if (SpeechRec) {
      try {
        stopRecognitionHardware();
        const rec = new SpeechRec();
        const found = DEMO_LANGUAGES.find((l) => l.id === languageRef.current);
        rec.lang = found?.sarvamCode || "en-IN";
        rec.interimResults = true;
        rec.continuous = true;

        let accumulatedFinal = "";
        let silenceSubmitTimer: number | null = null;
        let submittedThisTurn = false;

        const flushTranscript = () => {
          if (silenceSubmitTimer !== null) {
            window.clearTimeout(silenceSubmitTimer);
            silenceSubmitTimer = null;
          }
          const spoken = accumulatedFinal.trim();
          if (spoken && !submittedThisTurn) {
            submittedThisTurn = true;
            void submitQuestion(spoken);
          }
        };

        rec.onresult = (ev) => {
          let interim = "";
          let finals = "";
          for (let i = 0; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) finals += r[0].transcript + " ";
            else interim += r[0].transcript;
          }
          accumulatedFinal = finals;
          setInterimText((finals + interim).trim());

          // Submit naturally 1.1s after user pauses finishing a phrase
          if (silenceSubmitTimer !== null) window.clearTimeout(silenceSubmitTimer);
          if (finals.trim()) {
            silenceSubmitTimer = window.setTimeout(flushTranscript, 1100);
          }
        };

        rec.onerror = (ev) => {
          if (silenceSubmitTimer !== null) window.clearTimeout(silenceSubmitTimer);
          const errCode = ev?.error || "";
          if (errCode === "not-allowed" || errCode === "service-not-allowed") {
            setMicHint("Microphone permission denied. Allow mic access in browser bar or type below.");
            endVoiceSession();
            return;
          }
          // Ignore transient "no-speech" / "aborted" so voice stays active continuously
        };

        rec.onend = () => {
          if (silenceSubmitTimer !== null) window.clearTimeout(silenceSubmitTimer);
          const spoken = accumulatedFinal.trim();
          if (spoken && !submittedThisTurn) {
            submittedThisTurn = true;
            void submitQuestion(spoken);
            return;
          }
          // Keep voice session alive seamlessly across browser auto-timeouts!
          if (voiceSessionActiveRef.current && !botBusyRef.current) {
            window.setTimeout(() => {
              if (voiceSessionActiveRef.current && !botBusyRef.current) {
                startSpeechCycleRef.current();
              }
            }, 250);
          }
        };

        recognitionRef.current = rec;
        rec.start();
        return;
      } catch {
        setMicHint("Switch to typing below or allow microphone permissions.");
        endVoiceSession();
        return;
      }
    }

    // Fallback: record short audio clip for Groq Whisper STT
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (!voiceSessionActiveRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          const chunks: BlobPart[] = [];
          const mr = new MediaRecorder(stream);
          mr.ondataavailable = (e) => {
            if (e.data.size > 0) chunks.push(e.data);
          };
          mr.onstop = () => {
            stream.getTracks().forEach((t) => t.stop());
            if (chunks.length > 0 && voiceSessionActiveRef.current) {
              const blob = new Blob(chunks, { type: "audio/webm" });
              void submitQuestion("", blob);
            }
          };
          mediaRecorderRef.current = mr;
          mr.start();
        })
        .catch(() => {
          setMicHint("Microphone permission needed, or type your question below.");
          endVoiceSession();
        });
    } else {
      setMicHint("Live browser microphone not available here. Please type below.");
      endVoiceSession();
    }
  }, [endVoiceSession, stopRecognitionHardware, submitQuestion]);

  useEffect(() => {
    startSpeechCycleRef.current = startSpeechCycle;
  }, [startSpeechCycle]);

  function handleLanguageChange(nextLang: DemoLanguageId) {
    setLanguage(nextLang);
    languageRef.current = nextLang;
    setInterimText("");
    stopPlayback();

    const found = DEMO_LANGUAGES.find((l) => l.id === nextLang);
    if (found) {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("lang"),
          role: "assistant",
          text: `Language switched to ${found.label} (${found.nativeLabel}). Ask your next question by voice or text.`,
          cachedLabel: found.shortLabel,
        },
      ]);
    }

    if (voiceSessionActiveRef.current && !botBusyRef.current) {
      stopRecognitionHardware();
      window.setTimeout(() => {
        if (voiceSessionActiveRef.current && !botBusyRef.current) {
          startSpeechCycleRef.current();
        }
      }, 150);
    }
  }

  function toggleVoiceSession() {
    if (voiceActive) {
      // In MediaRecorder fallback, tapping while recording sends the buffered voice clip immediately
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
        return;
      }
      endVoiceSession();
      return;
    }

    stopPlayback();
    unlockAudioElement();
    setMicHint(null);
    voiceSessionActiveRef.current = true;
    botBusyRef.current = false;
    setVoiceActive(true);
    startSpeechCycle();
  }

  return (
    <div className="fixed bottom-4 right-4 z-[92] flex flex-col items-end">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            unlockAudioElement();
            setOpen(true);
          }}
          aria-label="Talk to Myna AI: Open Synthycon AI Support"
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
        <div className="w-[calc(100vw-2rem)] sm:w-[375px] rounded-3xl border border-gray-200 bg-white shadow-2xl shadow-slate-950/25 overflow-hidden flex flex-col">
          {/* Header */}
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
                <div className="text-xs text-teal-300 font-medium truncate">
                  Maya · Myna Voice Engine (EN · HI · BN)
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <select
                aria-label="Myna response language"
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as DemoLanguageId)}
                className="rounded-lg bg-white/10 border border-white/15 px-1.5 py-1 text-xs font-semibold text-white outline-none cursor-pointer"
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
                  endVoiceSession();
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
                      className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-semibold text-[#4F46E5] hover:bg-indigo-100 transition-colors"
                    >
                      {m.actionCard.label}
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 px-1">
                  {m.cachedLabel && (
                    <span className="text-xs font-medium text-gray-400">
                      {m.cachedLabel}
                    </span>
                  )}
                  {m.role === "assistant" && (m.audioDataUrl || m.audioUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudioElement();
                        setMicHint(null);
                        playWarmAudio(m.audioUrl, m.audioDataUrl);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-[#4F46E5] cursor-pointer"
                    >
                      <Volume2 className="w-2.5 h-2.5" />
                      Play voice
                    </button>
                  )}
                </div>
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
                  <Loader2 className="w-3.5 h-3.5 text-[#4F46E5] animate-spin" />
                  <span>Myna is thinking...</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Quick Prompt Chips */}
          {messages.length <= 2 && (
            <div className="px-3 py-2 bg-white border-t border-gray-100 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="rounded-full border border-gray-200 bg-gray-50 hover:bg-indigo-50 hover:border-indigo-200 px-2.5 py-1 text-xs font-medium text-gray-700 transition-colors cursor-pointer"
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
            {micHint && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-900 text-left">
                {micHint}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type or keep mic active to talk..."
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
                onClick={toggleVoiceSession}
                aria-label={voiceActive ? "Turn off continuous microphone" : "Turn on hands-free microphone"}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-full border text-xs font-semibold transition-all cursor-pointer ${
                  voiceActive
                    ? "bg-[#4F46E5] border-[#4F46E5] text-white ring-4 ring-indigo-500/20"
                    : "bg-gray-100 border-gray-200 text-gray-800 hover:bg-gray-200"
                }`}
              >
                {voiceActive ? (
                  <>
                    <Mic className="w-4 h-4 animate-pulse" />
                    <span>{speaking ? "Myna Speaking..." : "Listening · Tap to Pause"}</span>
                  </>
                ) : (
                  <>
                    <MicOff className="w-4 h-4 text-gray-500" />
                    <span>Hands-Free Mic</span>
                  </>
                )}
              </button>

              {(voiceActive || speaking) && (
                <button
                  type="button"
                  onClick={endVoiceSession}
                  aria-label="End voice session"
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
