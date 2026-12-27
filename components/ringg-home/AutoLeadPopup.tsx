"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { X } from "lucide-react";

const DemoContactForm = dynamic(
  () => import("./DemoContactForm").then((m) => m.DemoContactForm),
  { ssr: false }
);

const DISMISS_STORAGE_KEY = "synthycon_lets_talk_closed_v1";
const POPUP_DELAY_MS = 60_000;

export function AutoLeadPopup() {
  const [open, setOpen] = useState(false);

  const handleClose = useCallback(() => {
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage access errors in restricted modes
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1") {
        return;
      }
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      // Do not stack over an already open sandbox/dialog modal
      if (document.querySelector('[role="dialog"]')) {
        return;
      }
      setOpen(true);
    }, POPUP_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Let's talk on the solution"
      onClick={handleClose}
    >
      <div
        className="relative w-full max-w-4xl my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close popup"
          className="absolute -top-3 -right-3 z-20 rounded-full border border-gray-200 bg-white hover:bg-gray-100 p-2 text-gray-600 shadow-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <DemoContactForm
          compact
          source="auto_1min_popup"
          heading="Let's talk on the solution"
          subheading="Have a question about clinic automation, ₹999 Clinic Core or ₹1,499 Pay-As-You-Go voice, or 0% markup WhatsApp? Send directly, chat on WhatsApp, or book Google Meet / Zoom."
          onSuccessComplete={() => {
            try {
              window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
            } catch {
              // Ignore
            }
          }}
        />

        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full bg-white/90 px-4 py-1 text-xs font-medium text-gray-700 hover:text-gray-950 shadow-sm cursor-pointer"
          >
            No thanks, don&apos;t show again
          </button>
        </div>
      </div>
    </div>
  );
}
