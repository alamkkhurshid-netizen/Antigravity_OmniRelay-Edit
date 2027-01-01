"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "synthycon_pwa_banner_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [visible, setVisible] = useState(false);
  const [manualHelpOpen, setManualHelpOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua);

    const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
    const recentlyDismissed = Boolean(dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!recentlyDismissed) {
        setVisible(true);
      }
    };

    const handleInstalled = () => {
      setStandalone(true);
      setVisible(false);
      setManualHelpOpen(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    const initId = window.setTimeout(() => {
      if (isStandalone) setStandalone(true);
      if (isIos) {
        setIosHint(true);
        if (!isStandalone && !recentlyDismissed) setVisible(true);
      }
    }, 0);

    return () => {
      window.clearTimeout(initId);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const openInstall = async () => {
      if (deferredPrompt) {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setVisible(false);
          setManualHelpOpen(false);
        }
        setDeferredPrompt(null);
        return;
      }
      setManualHelpOpen(true);
      setVisible(true);
    };

    window.addEventListener("synthycon:open-pwa-install", openInstall);
    return () => window.removeEventListener("synthycon:open-pwa-install", openInstall);
  }, [deferredPrompt]);

  function dismiss() {
    setVisible(false);
    setManualHelpOpen(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  }

  async function installApp() {
    if (!deferredPrompt) {
      setManualHelpOpen(true);
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setVisible(false);
      setManualHelpOpen(false);
    }
    setDeferredPrompt(null);
  }

  if (!visible && !manualHelpOpen) return null;

  return (
    <div className="fixed bottom-20 left-4 z-40 w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-700/80 bg-[#0b192c]/95 px-4 py-3 text-white shadow-lg backdrop-blur-md lg:bottom-4 lg:left-64">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-400/30 bg-emerald-500/20 text-emerald-400">
          {manualHelpOpen && !deferredPrompt ? <Smartphone className="size-5" /> : <Download className="size-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">
            {standalone ? "Synthycon App Installed" : "Install Synthycon Clinic App"}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
            {standalone
              ? "You are running the installed standalone app."
              : iosHint
                ? "In Safari, tap Share and choose 'Add to Home Screen'."
                : deferredPrompt
                  ? "One-tap desktop & mobile access · launch outside the browser."
                  : "In Chrome/Edge, click the install icon in the address bar or Menu (⋮) → Cast, save, and share → Install Synthycon."}
          </p>
        </div>
        {deferredPrompt && !standalone && (
          <button
            type="button"
            onClick={() => void installApp()}
            className="shrink-0 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            Install
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
