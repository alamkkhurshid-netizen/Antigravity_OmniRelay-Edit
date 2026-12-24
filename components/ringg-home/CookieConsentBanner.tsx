"use client";

import { useEffect, useState } from "react";
import { Cookie, X } from "lucide-react";

const COOKIE_STORAGE_KEY = "synthycon_cookie_consent_v1";

type CookiePrefs = {
  essential: true;
  analytics: boolean;
  experience: boolean;
};

function persistConsent(prefs: CookiePrefs) {
  try {
    window.localStorage.setItem(
      COOKIE_STORAGE_KEY,
      JSON.stringify({ ...prefs, decidedAt: new Date().toISOString() })
    );
    document.cookie = `synthycon_cookie_pref=${prefs.analytics ? "all" : "essential"}; path=/; max-age=15552000; SameSite=Lax`;
  } catch {
    // Ignore restricted storage mode
  }
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [experience, setExperience] = useState(true);

  useEffect(() => {
    const checkTimer = window.setTimeout(() => {
      try {
        if (!window.localStorage.getItem(COOKIE_STORAGE_KEY)) {
          setVisible(true);
        }
      } catch {
        setVisible(false);
      }
    }, 2400);
    return () => window.clearTimeout(checkTimer);
  }, []);

  if (!visible) return null;

  const handleOkay = () => {
    persistConsent({ essential: true, analytics: true, experience: true });
    setManageOpen(false);
    setVisible(false);
  };

  const handleSavePrefs = () => {
    persistConsent({ essential: true, analytics, experience });
    setManageOpen(false);
    setVisible(false);
  };

  return (
    <div className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[95] w-auto sm:w-full sm:max-w-2xl">
      {manageOpen && (
        <div className="mb-2.5 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 shadow-2xl space-y-3.5 text-left">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-950">Cookie Preferences</h3>
            <button
              type="button"
              onClick={() => setManageOpen(false)}
              aria-label="Close cookie preferences"
              className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5">
              <div>
                <div className="font-semibold text-gray-900">Essential Security &amp; Session</div>
                <div className="text-gray-500">Required for login, CSRF guard, and PWA navigation.</div>
              </div>
              <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 font-semibold text-[#0F766E]">
                Always On
              </span>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 cursor-pointer">
              <div>
                <div className="font-semibold text-gray-900">Analytics &amp; Performance</div>
                <div className="text-gray-500">Helps understand page performance and improve features.</div>
              </div>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-gray-200 px-3 py-2.5 cursor-pointer">
              <div>
                <div className="font-semibold text-gray-900">Demo &amp; Experience State</div>
                <div className="text-gray-500">Remembers simulator preferences and popup dismissal.</div>
              </div>
              <input
                type="checkbox"
                checked={experience}
                onChange={(e) => setExperience(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleSavePrefs}
              className="rounded-full bg-[#071426] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Save Preferences
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200/90 bg-white/95 backdrop-blur-md px-4 py-3 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-gray-700 leading-snug">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-700">
            <Cookie className="w-3.5 h-3.5" />
          </span>
          <span>
            We use cookies to improve your experience and understand how the platform is used.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setManageOpen((prev) => !prev)}
            className="rounded-full border border-gray-200 bg-white hover:bg-gray-50 px-3.5 py-1.5 text-xs font-medium text-gray-700 transition-colors cursor-pointer"
          >
            Manage
          </button>
          <button
            type="button"
            onClick={handleOkay}
            className="rounded-full bg-[#071426] hover:bg-slate-800 px-4 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Okay
          </button>
        </div>
      </div>
    </div>
  );
}
