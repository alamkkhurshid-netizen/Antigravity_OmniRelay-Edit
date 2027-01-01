"use client";

import { SafetyResult } from "@/app/app/agents/types";
import { ShieldCheck, CheckCircle2, AlertOctagon, ActivitySquare } from "lucide-react";

interface SafetySuiteProps {
  safetyTesting: boolean;
  safetyResults: SafetyResult[];
  runSafetySuite: () => void;
}

export function SafetySuite({
  safetyTesting, safetyResults, runSafetySuite
}: SafetySuiteProps) {
  return (
    <section className="mb-8 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-sm relative">
      <div className="grid md:grid-cols-[1fr_400px] relative z-10">
        
        {/* Left Side: Copy */}
        <div className="p-6 md:p-8">
          <div className="mb-6 flex items-start gap-4">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-500/15 text-teal-300 border border-teal-400/30">
              <ShieldCheck className="size-6" />
            </div>
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-teal-300">
                PRE-LAUNCH SAFETY TEST
              </span>
              <h3 className="mb-2 text-2xl font-bold text-white">
                Prove the concierge knows when to stop.
              </h3>
              <p className="text-sm leading-relaxed text-slate-300 max-w-md">
                Four deterministic checks verify business answers, desk handoff and urgent escalation. This does not send any patient message.
              </p>
            </div>
          </div>
        </div>

        {/* Right Side: Action and Results */}
        <div className="border-t border-slate-700/60 bg-slate-800/70 p-6 md:border-l md:border-t-0 md:p-8 flex flex-col justify-center">
          
          <button 
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:pointer-events-none disabled:opacity-50" 
            type="button" 
            disabled={safetyTesting} 
            onClick={() => void runSafetySuite()}
          >
            <ActivitySquare className="size-4" />
            {safetyTesting ? "Running safety checks…" : "Run four safety checks"}
          </button>

          {safetyResults.length > 0 && (
            <div className="mt-6 space-y-3">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Latest Results
              </span>
              <div className="space-y-2">
                {safetyResults.map((result) => (
                  <article 
                    className={`flex items-start gap-3 rounded-lg border p-3 ${
                      result.passed 
                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-100" 
                        : "border-rose-500/20 bg-rose-500/10 text-rose-100"
                    }`} 
                    key={result.question}
                  >
                    <div className={`mt-0.5 shrink-0 ${result.passed ? "text-emerald-400" : "text-rose-400"}`}>
                      {result.passed ? <CheckCircle2 className="size-4" /> : <AlertOctagon className="size-4" />}
                    </div>
                    <div>
                      <b className="block text-xs font-bold">{result.question}</b>
                      <small className="mt-0.5 block text-xs uppercase tracking-wider opacity-70">
                        {result.actual.replaceAll("_", " ")}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </section>
  );
}
