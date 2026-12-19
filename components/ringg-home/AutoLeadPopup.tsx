"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { DemoContactForm } from "./DemoContactForm";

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
        className="relative w-full max-w-xl my-8 rounded-3xl border border-gray-200 bg-white p-6 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close popup"
          className="absolute top-4 right-4 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 p-2 text-gray-600 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <DemoContactForm
          compact
          source="auto_1min_popup"
          heading="Let's talk on the solution"
          subheading="Have a question about clinic automation, Pay-As-You-Go voice, or 0% markup WhatsApp? Connect directly, ping us on WhatsApp, or schedule Google Meet / Zoom."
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
            className="text-xs text-gray-500 hover:text-gray-800 underline underline-offset-2 cursor-pointer"
          >
            No thanks, don&apos;t show again
          </button>
        </div>
      </div>
    </div>
  );
}
