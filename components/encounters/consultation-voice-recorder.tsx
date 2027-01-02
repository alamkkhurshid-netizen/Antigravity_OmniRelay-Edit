"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Loader2, Mic, Pause, Play, Square, Volume2 } from "lucide-react";
import {
  appendChunkTranscript,
  CHUNK_SLICE_SECONDS,
  formatDurationLabel,
  INDIA_METRO_CONSULTATION_LANGUAGES,
  MAX_CONSULTATION_DURATION_SEC,
  type ConsultationLanguageOption,
  type ConsultationMomSummary,
} from "@/lib/encounters/mom-types";

type RecorderProps = {
  patientName?: string;
  visitType?: string;
  diagnosisHint?: string;
  transcript: string;
  durationSec: number;
  momSummary: ConsultationMomSummary | null;
  shareWithPatient: boolean;
  onTranscriptChange: (next: string) => void;
  onDurationChange: (sec: number) => void;
  onShareWithPatientChange: (share: boolean) => void;
  onMomGenerated: (mom: ConsultationMomSummary) => void;
  /** When true (default), stopping recording automatically summarizes the transcript as a reviewable draft. */
  autoGenerateMomOnStop?: boolean;
  /** Changes when the active patient/encounter switches, invalidating stale in-flight MOM responses. */
  encounterScopeKey?: string;
};

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function ConsultationVoiceRecorder({
  patientName,
  visitType,
  diagnosisHint,
  transcript,
  durationSec,
  momSummary,
  shareWithPatient,
  onTranscriptChange,
  onDurationChange,
  onShareWithPatientChange,
  onMomGenerated,
  autoGenerateMomOnStop = true,
  encounterScopeKey,
}: RecorderProps) {
  const [status, setStatus] = useState<"idle" | "recording" | "paused">("idle");
  const [transcribingCount, setTranscribingCount] = useState(0);
  const [summarizing, setSummarizing] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [language, setLanguage] = useState<ConsultationLanguageOption["code"]>("");
  const [err, setErr] = useState("");
  const [sliceCount, setSliceCount] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStopPromiseRef = useRef<Promise<void> | null>(null);
  const mimeTypeRef = useRef<string>("");
  const transcriptRef = useRef(transcript);
  const elapsedRef = useRef(durationSec);
  const sliceActiveSecRef = useRef(0);
  const statusRef = useRef<"idle" | "recording" | "paused">("idle");
  const tickTimerRef = useRef<number | null>(null);
  const pendingUploadsRef = useRef<Set<Promise<void>>>(new Set());
  const uploadAbortSetRef = useRef<Set<AbortController>>(new Set());
  const sliceGenRef = useRef(0);
  const momRequestGenRef = useRef(0);
  const scopeKeyRef = useRef(encounterScopeKey);
  const consentConfirmedRef = useRef(consentConfirmed);
  const mountedRef = useRef(true);

  useEffect(() => {
    consentConfirmedRef.current = consentConfirmed;
  }, [consentConfirmed]);

  const stopTimers = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  }, []);

  const abortAndDetachRecorder = useCallback(() => {
    sliceGenRef.current += 1;
    momRequestGenRef.current += 1;
    stopTimers();
    for (const ctrl of uploadAbortSetRef.current) {
      ctrl.abort();
    }
    uploadAbortSetRef.current.clear();
    pendingUploadsRef.current.clear();
    statusRef.current = "idle";
    const rec = recorderRef.current;
    recorderRef.current = null;
    recorderStopPromiseRef.current = null;
    if (rec) {
      // Detach handlers BEFORE stopping so stale Patient A audio cannot upload into Patient B.
      rec.ondataavailable = null;
      rec.onstop = null;
      try {
        if (rec.state !== "inactive") rec.stop();
      } catch {
        // Ignore stop cleanup race
      }
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [stopTimers]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortAndDetachRecorder();
    };
  }, [abortAndDetachRecorder]);

  useEffect(() => {
    // Switching patients/encounters invalidates in-flight audio slices & MOM summaries and resets consent.
    if (scopeKeyRef.current !== encounterScopeKey) {
      scopeKeyRef.current = encounterScopeKey;
      abortAndDetachRecorder();
      transcriptRef.current = "";
      consentConfirmedRef.current = false;
      setConsentConfirmed(false);
      setSummarizing(false);
      setTranscribingCount(0);
      setSliceCount(0);
      setErr("");
      setStatus("idle");
    }
  }, [encounterScopeKey, abortAndDetachRecorder]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    elapsedRef.current = durationSec;
  }, [durationSec]);

  const uploadAudioSlice = useCallback(
    (blob: Blob, startSec: number) => {
      if (blob.size < 800 || !consentConfirmedRef.current) return;
      const capturedGen = sliceGenRef.current;
      const capturedScope = scopeKeyRef.current;
      const controller = new AbortController();
      uploadAbortSetRef.current.add(controller);

      const isCurrent = () =>
        mountedRef.current &&
        capturedGen === sliceGenRef.current &&
        capturedScope === scopeKeyRef.current;

      const task = (async () => {
        if (isCurrent()) setTranscribingCount((c) => c + 1);
        try {
          const fd = new FormData();
          fd.append("audio", blob, blob.type.includes("mp4") ? "slice.mp4" : "slice.webm");
          fd.append("consentConfirmed", "true");
          if (language) fd.append("language", language);

          const res = await fetch("/api/encounters/transcribe-chunk", {
            method: "POST",
            body: fd,
            signal: controller.signal,
          });
          if (!isCurrent()) return;
          const payload = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!isCurrent()) return;
          if (!res.ok) {
            setErr(payload.error || "Voice slice could not be transcribed.");
            return;
          }
          if (payload.text) {
            const updated = appendChunkTranscript(transcriptRef.current, payload.text, startSec);
            transcriptRef.current = updated;
            onTranscriptChange(updated);
            setSliceCount((c) => c + 1);
          }
        } catch (err) {
          if ((err as { name?: string })?.name === "AbortError" || !isCurrent()) return;
          setErr("Network interruption during chunk transcription. You can still type or edit below.");
        } finally {
          uploadAbortSetRef.current.delete(controller);
          if (isCurrent()) setTranscribingCount((c) => Math.max(0, c - 1));
        }
      })();
      pendingUploadsRef.current.add(task);
      void task.finally(() => {
        pendingUploadsRef.current.delete(task);
      });
    },
    [language, onTranscriptChange],
  );

  const launchFreshRecorder = useCallback(
    (stream: MediaStream) => {
      const mime = mimeTypeRef.current;
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);

      // Local slice buffer prevents 90s rotation from mixing/dropping audio across slice boundaries.
      const sliceChunks: Blob[] = [];
      const sliceStart = elapsedRef.current;
      sliceActiveSecRef.current = 0;

      let resolveStop!: () => void;
      const stopPromise = new Promise<void>((res) => {
        resolveStop = res;
      });
      recorderStopPromiseRef.current = stopPromise;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          sliceChunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(sliceChunks, { type: mime || recorder.mimeType || "audio/webm" });
        uploadAudioSlice(blob, sliceStart);
        resolveStop();
      };

      recorderRef.current = recorder;
      recorder.start();
    },
    [uploadAudioSlice],
  );

  const stopAll = useCallback(async () => {
    stopTimers();
    statusRef.current = "idle";
    setStatus("idle");

    const rec = recorderRef.current;
    const stopPromise = recorderStopPromiseRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
        if (stopPromise) {
          // Wait for browser's async ondataavailable -> onstop before awaiting pending uploads
          await Promise.race([
            stopPromise,
            new Promise<void>((res) => window.setTimeout(res, 2500)),
          ]);
        }
      } catch {
        // Ignore stopped state race
      }
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (pendingUploadsRef.current.size > 0) {
      await Promise.allSettled(Array.from(pendingUploadsRef.current));
    }
  }, [stopTimers]);

  useEffect(() => {
    return () => {
      abortAndDetachRecorder();
    };
  }, [abortAndDetachRecorder]);

  async function startRecording() {
    setErr("");
    if (!consentConfirmedRef.current) {
      setErr("Confirm patient verbal consent before starting voice recording, or type notes directly below.");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErr("Live microphone recording is not supported in this browser. You can paste or type consultation notes below.");
      return;
    }
    const capturedScope = scopeKeyRef.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      // Re-verify mount, scope, and consent after the async permission prompt.
      if (!mountedRef.current || scopeKeyRef.current !== capturedScope || !consentConfirmedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      mimeTypeRef.current = pickAudioMimeType();
      statusRef.current = "recording";
      setStatus("recording");
      launchFreshRecorder(stream);

      tickTimerRef.current = window.setInterval(() => {
        if (statusRef.current !== "recording") return;
        const next = elapsedRef.current + 1;
        elapsedRef.current = next;
        sliceActiveSecRef.current += 1;
        onDurationChange(next);

        if (next >= MAX_CONSULTATION_DURATION_SEC) {
          void stopAll();
          return;
        }

        // Rotate recorder cleanly every 90 active speech seconds so every slice has valid container headers (< 400 KB)
        if (sliceActiveSecRef.current >= CHUNK_SLICE_SECONDS && streamRef.current) {
          const currentRec = recorderRef.current;
          if (currentRec && currentRec.state === "recording") {
            currentRec.stop();
            launchFreshRecorder(streamRef.current);
          }
        }
      }, 1000);
    } catch {
      setErr("Microphone permission denied or unavailable. Please allow mic access in browser settings.");
    }
  }

  function togglePause() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (status === "recording" && rec.state === "recording") {
      rec.pause();
      statusRef.current = "paused";
      setStatus("paused");
    } else if (status === "paused" && rec.state === "paused") {
      rec.resume();
      statusRef.current = "recording";
      setStatus("recording");
    }
  }

  async function handleGenerateMom(fromAutoStop = false) {
    if (statusRef.current !== "idle") {
      await stopAll();
    }
    const cleanText = transcriptRef.current.trim();
    if (cleanText.length < 10) {
      setErr(
        fromAutoStop
          ? "Recording stopped. Speech was too short to summarize automatically; add notes below before generating MOM."
          : "Record or enter at least a short consultation conversation first."
      );
      return;
    }
    const requestGen = ++momRequestGenRef.current;
    const capturedScope = scopeKeyRef.current;
    setErr("");
    setSummarizing(true);
    try {
      const res = await fetch("/api/encounters/summarize-mom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: cleanText,
          diagnosisHint,
          visitType,
          patientName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { mom?: ConsultationMomSummary; error?: string };
      // Discard stale responses if component unmounted, encounter switched, or a newer summary started.
      if (!mountedRef.current || requestGen !== momRequestGenRef.current || capturedScope !== scopeKeyRef.current) {
        return;
      }
      if (!res.ok || !data.mom) {
        setErr(data.error || "Could not summarize consultation MOM.");
      } else {
        onMomGenerated(data.mom);
      }
    } catch {
      if (mountedRef.current && requestGen === momRequestGenRef.current && capturedScope === scopeKeyRef.current) {
        setErr("Unable to summarize right now. Transcript is still preserved below.");
      }
    } finally {
      if (mountedRef.current && requestGen === momRequestGenRef.current) {
        setSummarizing(false);
      }
    }
  }

  async function handleStopAndSummarize() {
    const capturedGen = sliceGenRef.current;
    const capturedScope = scopeKeyRef.current;
    await stopAll();
    if (
      autoGenerateMomOnStop &&
      mountedRef.current &&
      capturedGen === sliceGenRef.current &&
      capturedScope === scopeKeyRef.current
    ) {
      await handleGenerateMom(true);
    }
  }

  return (
    <div className="rounded-xl border border-[#2E37A4]/25 bg-sky-50/40 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`size-8 rounded-lg flex items-center justify-center ${
              status === "recording"
                ? "bg-rose-100 text-rose-600 animate-pulse"
                : status === "paused"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-[#2E37A4]/10 text-[#2E37A4]"
            }`}
          >
            {status === "recording" ? <Volume2 className="size-4" /> : <Mic className="size-4" />}
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#2E37A4] block">
              AI Consultation Voice Scribe · Zero Audio Bloat
            </span>
            <p className="text-xs font-bold text-slate-900">
              {status === "recording"
                ? `Listening (${formatDurationLabel(durationSec)} / 15:00)`
                : status === "paused"
                  ? `Paused at ${formatDurationLabel(durationSec)}`
                  : durationSec > 0
                    ? `Captured ${formatDurationLabel(durationSec)}${sliceCount ? ` · ${sliceCount} slice${sliceCount === 1 ? "" : "s"}` : ""}`
                    : "Record 2 to 15 min discussion for a reviewable MOM draft + transcript"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <select
            value={language}
            disabled={status !== "idle"}
            onChange={(e) => setLanguage(e.target.value as ConsultationLanguageOption["code"])}
            className="h-8 max-w-[190px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 disabled:opacity-60"
            title="Consultation spoken language (Indian metros & regional languages)"
          >
            {INDIA_METRO_CONSULTATION_LANGUAGES.map((opt) => (
              <option key={opt.code || "auto"} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>

          {status === "idle" ? (
            <button
              type="button"
              disabled={!consentConfirmed}
              onClick={startRecording}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#2E37A4] px-3 text-xs font-bold text-white hover:bg-[#232a82] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <Mic className="size-3.5" aria-hidden="true" /> {durationSec > 0 ? "Record More" : "Start Mic"}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-800 cursor-pointer"
              >
                {status === "paused" ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
                {status === "paused" ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                onClick={() => void handleStopAndSummarize()}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                <Square className="size-3" aria-hidden="true" /> {autoGenerateMomOnStop ? "Stop & Draft MOM" : "Stop"}
              </button>
            </>
          )}
        </div>
      </div>

      {status === "idle" && (
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={consentConfirmed}
            onChange={(e) => {
              setConsentConfirmed(e.target.checked);
              if (e.target.checked) setErr("");
            }}
            className="mt-0.5 size-3.5 accent-[#2E37A4]"
          />
          <span>
            Patient informed and verbally consented to temporary voice transcription. Audio is discarded after text extraction; typed notes below are always available without recording.
          </span>
        </label>
      )}

      {transcribingCount > 0 && (
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#2E37A4]">
          <Loader2 className="size-3.5 animate-spin" /> Transcribing speech slice (audio is discarded immediately after text extraction)…
        </div>
      )}

      {err && (
        <p className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
          {err}
        </p>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600">Verbatim Timestamped Discussion (editable)</span>
          <button
            type="button"
            disabled={summarizing || transcribingCount > 0 || !transcript.trim()}
            onClick={() => void handleGenerateMom()}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {summarizing ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : <FileText className="size-3 text-slate-200" aria-hidden="true" />}
            {momSummary ? "Re-generate MOM Draft" : "Generate MOM Draft"}
          </button>
        </div>
        <textarea
          rows={3}
          value={transcript}
          onChange={(e) => onTranscriptChange(e.target.value)}
          placeholder="Spoken conversation appears here every 90s (or instantly on Stop). You may also type or dictate key discussion points."
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#2E37A4] focus:outline-none"
        />
      </div>

      {momSummary && (
        <div className="rounded-lg border border-teal-200 bg-white p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
              Crisp MOM Ready · Auto-filled into Visit Form
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={shareWithPatient}
              onClick={() => onShareWithPatientChange(!shareWithPatient)}
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                shareWithPatient
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>Show MOM in Patient Portal</span>
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  shareWithPatient ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block size-3 transform rounded-full bg-white shadow-xs transition-transform ${
                    shareWithPatient ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
              <span className={shareWithPatient ? "text-emerald-700" : "text-slate-500"}>
                {shareWithPatient ? "ON" : "OFF"}
              </span>
            </button>
          </div>
          <p className="text-slate-900 font-semibold">{momSummary.chief_complaint}</p>
          <p className="text-xs text-slate-600">{momSummary.clinical_reasoning}</p>
          {momSummary.verbal_advice_lifestyle.length > 0 && (
            <ul className="list-disc pl-4 text-xs text-slate-700 space-y-0.5">
              {momSummary.verbal_advice_lifestyle.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-slate-400">
            Note: Full verbatim transcript stays private inside Clinic CRM; turning this toggle ON shares only the crisp advice summary to Patient Portal.
          </p>
        </div>
      )}
    </div>
  );
}
