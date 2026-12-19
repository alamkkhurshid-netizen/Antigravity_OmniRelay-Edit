"use client";

import { useCallback, useEffect, useState } from "react";
import { HeroStackLogoCluster } from "./HeroStackLogoCluster";

type BootPhase = "booting" | "exiting" | "done";

export function HeroBootSplash() {
  const [phase, setPhase] = useState<BootPhase>("booting");

  const startExit = useCallback(() => {
    setPhase((prev) => (prev === "booting" ? "exiting" : prev));
  }, []);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      const immediateTimer = window.setTimeout(() => setPhase("done"), 0);
      return () => window.clearTimeout(immediateTimer);
    }

    const exitTimer = window.setTimeout(startExit, 1200);
    const doneTimer = window.setTimeout(() => setPhase("done"), 1620);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        startExit();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [startExit]);

  if (phase === "done") return null;

  const isExiting = phase === "exiting";

  return (
    <div
      aria-hidden="true"
      onClick={startExit}
      className={`synthycon-boot-splash fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#071426] px-6 transition-all duration-400 ease-out cursor-pointer ${
        isExiting
          ? "opacity-0 scale-[1.03] pointer-events-none"
          : "opacity-100 scale-100 pointer-events-auto"
      }`}
    >
      {/* Ambient OS boot aura */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(15,118,110,0.22) 0%, rgba(79,70,229,0.12) 28%, rgba(7,20,38,0) 64%)",
        }}
      />

      <div className="relative z-10 flex w-full max-w-3xl flex-col items-center gap-6 text-center">
        <HeroStackLogoCluster theme="boot" />

        <div className="space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-teal-300">
            Synthycon OS
          </p>

          <div className="mx-auto h-1 w-44 overflow-hidden rounded-full bg-slate-800/90">
            <div className="synthycon-boot-progress h-full w-full rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400" />
          </div>

          <p className="text-xs text-slate-400">
            Initializing voice, WhatsApp &amp; clinic stack
          </p>
        </div>
      </div>

      <span className="absolute bottom-7 text-[11px] text-slate-500">
        Click anywhere to enter
      </span>
    </div>
  );
}
