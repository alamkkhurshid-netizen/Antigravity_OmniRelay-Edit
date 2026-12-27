"use client";

import React, { useState } from "react";
import { CheckCircle2, AlertOctagon } from "lucide-react";

export default function OemRolloutPage() {
  const [canaryPercentage, setCanaryPercentage] = useState<number>(25);
  const [haltOutbound, setHaltOutbound] = useState(false);
  const [pauseWorkers, setPauseWorkers] = useState(false);
  const [voiceKillSwitch, setVoiceKillSwitch] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function applyGlobalControl(controlKey: string, isEnabled: boolean, reason: string) {
    setSavingKey(controlKey);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/operator/runtime-controls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          controlKey,
          isEnabled,
          scope: "global",
          reason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to update ${controlKey}`);
      }
      setFeedback(`Persisted ${controlKey}=${String(isEnabled)} in runtime_controls.`);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to persist runtime control");
      return false;
    } finally {
      setSavingKey(null);
    }
  }

  async function handleSaveRollout() {
    setFeedback(`Canary rollout target set locally to ${canaryPercentage}%. Use global switches above to persist circuit breakers.`);
    setTimeout(() => setFeedback(null), 4000);
  }

  async function toggleHaltOutbound() {
    const nextHalt = !haltOutbound;
    if (nextHalt) {
      if (!confirm("⚠️ EMERGENCY: Are you sure you want to HALT ALL OUTBOUND MESSAGES? This writes WORKER_ENABLED=false globally.")) return;
    }
    const ok = await applyGlobalControl(
      "WORKER_ENABLED",
      !nextHalt,
      nextHalt ? "OEM emergency outbound halt engaged" : "OEM emergency outbound halt resumed"
    );
    if (ok) setHaltOutbound(nextHalt);
  }

  async function togglePauseWorkers() {
    const nextPause = !pauseWorkers;
    if (nextPause) {
      if (!confirm("⚠️ EMERGENCY: Pause appointment & campaign worker queues globally?")) return;
    }
    const ok1 = await applyGlobalControl(
      "APPOINTMENT_REMINDER_WORKER_ENABLED",
      !nextPause,
      nextPause ? "OEM paused appointment reminder queue" : "OEM resumed appointment reminder queue"
    );
    const ok2 = await applyGlobalControl(
      "CAMPAIGN_DISPATCH_WORKER_ENABLED",
      !nextPause,
      nextPause ? "OEM paused campaign dispatch queue" : "OEM resumed campaign dispatch queue"
    );
    if (ok1 && ok2) setPauseWorkers(nextPause);
  }

  async function toggleVoiceKillSwitch() {
    const nextKill = !voiceKillSwitch;
    const ok = await applyGlobalControl(
      "VOICE_PILOT_KILL_SWITCH",
      nextKill,
      nextKill ? "OEM emergency voice kill switch engaged" : "OEM voice kill switch cleared"
    );
    if (ok) setVoiceKillSwitch(nextKill);
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <header>
        <span className="text-[11px] font-bold tracking-widest text-blue-400 uppercase">
          CLUSTER CONFIGURATION
        </span>
        <h1 className="text-3xl font-black tracking-tight text-white mt-1">Rollout Controls & Circuit Breakers</h1>
        <p className="mt-1 text-sm text-slate-400">
          Emergency killswitches persisted to Postgres <code>system_runtime_controls</code>.
        </p>
      </header>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-bold text-rose-300">
          <AlertOctagon className="size-4" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-teal-500/20 bg-teal-500/10 px-4 py-3 text-xs font-bold text-teal-300">
          <CheckCircle2 className="size-4" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Emergency Circuit Breakers (S5-12) */}
      <section className="rounded-2xl border border-rose-900/60 bg-rose-950/20 p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-rose-900/40 text-rose-400">
            <AlertOctagon className="size-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Emergency Circuit Breakers</h2>
            <p className="text-xs text-rose-300/80">
              Instant platform-level killswitches. Use during upstream Meta outages or security lockdowns.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 pt-2">
          {/* Halt Outbound */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between">
            <div>
              <b className="text-sm font-bold text-white block">Halt Outbound Workers</b>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Writes <code>WORKER_ENABLED=false</code> to pause outbound Edge dispatchers globally.
              </p>
            </div>
            <button
              onClick={toggleHaltOutbound}
              disabled={savingKey !== null}
              className={`mt-4 w-full rounded-lg py-2 text-xs font-bold transition-all disabled:opacity-50 ${
                haltOutbound
                  ? "bg-rose-600 text-white shadow-lg shadow-rose-600/30"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              {savingKey === "WORKER_ENABLED" ? "Persisting..." : haltOutbound ? "HALT ACTIVE (Click to Resume)" : "Halt Outbound"}
            </button>
          </div>

          {/* Pause Workers */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between">
            <div>
              <b className="text-sm font-bold text-white block">Pause Queue Dispatchers</b>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Pauses reminder &amp; campaign dispatch queues safely in Postgres without dropping messages.
              </p>
            </div>
            <button
              onClick={togglePauseWorkers}
              disabled={savingKey !== null}
              className={`mt-4 w-full rounded-lg py-2 text-xs font-bold transition-all disabled:opacity-50 ${
                pauseWorkers
                  ? "bg-rose-600 text-white shadow-lg shadow-rose-600/30"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              {pauseWorkers ? "WORKERS PAUSED (Click to Resume)" : "Pause Workers"}
            </button>
          </div>

          {/* Voice Kill Switch */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between">
            <div>
              <b className="text-sm font-bold text-white block">Voice AI Kill Switch</b>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Persists <code>VOICE_PILOT_KILL_SWITCH</code> to route callers to human fallback.
              </p>
            </div>
            <button
              onClick={toggleVoiceKillSwitch}
              disabled={savingKey !== null}
              className={`mt-4 w-full rounded-lg py-2 text-xs font-bold transition-all disabled:opacity-50 ${
                voiceKillSwitch
                  ? "bg-amber-600 text-white shadow-lg shadow-amber-600/30"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              {savingKey === "VOICE_PILOT_KILL_SWITCH" ? "Persisting..." : voiceKillSwitch ? "VOICE HALTED" : "Engage Voice Halt"}
            </button>
          </div>
        </div>
      </section>

      {/* Canary Deployment Slider */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Canary Deployment Percentage</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Determines what percentage of tenant clinics receive new experimental agent prompt layers.
            </p>
          </div>
          <span className="text-xl font-black text-teal-400 font-mono">{canaryPercentage}%</span>
        </div>

        <div className="space-y-2">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={canaryPercentage}
            onChange={(e) => setCanaryPercentage(Number(e.target.value))}
            className="w-full accent-teal-400 bg-slate-800 h-2 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider">
            <span>0% (Stable Production)</span>
            <span>50% (Standard Canary)</span>
            <span>100% (Full Rollout)</span>
          </div>
        </div>

        <button
          onClick={handleSaveRollout}
          className="rounded-xl bg-teal-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-teal-400 transition-colors shadow-lg shadow-teal-500/10"
        >
          Save Rollout Configuration
        </button>
      </section>
    </div>
  );
}
