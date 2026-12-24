"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellRing, ChevronRight, Sparkles, X } from "lucide-react";
import {
  firePatientLocalNotification,
  getPatientNotificationPermission,
  requestPatientNotificationPermission,
  type PatientNotificationStatus,
} from "@/lib/patient/browser-notifications";

export type CompanionPromptAction =
  | { kind: "ai_preset"; templateId: string; scheduleTime?: string }
  | { kind: "scan_rx" }
  | { kind: "upload_report" }
  | { kind: "daily_checkin" };

export interface CompanionPromptItem {
  id: string;
  badge: string;
  message: string;
  ctaLabel: string;
  notifTitle: string;
  notifBody: string;
  action: CompanionPromptAction;
}

export const COMPANION_PROMPT_QUEUE: CompanionPromptItem[] = [
  {
    id: "wakeup",
    badge: "Morning Routine",
    message: "Want me to set your 5:30 AM Morning Wake-Up AI Call?",
    ctaLabel: "Set 5:30 AM Call",
    notifTitle: "Synthycon AI Coach",
    notifBody: "Want to set a 5:30 AM Morning Wake-Up AI Call? ₹20 free credit included.",
    action: { kind: "ai_preset", templateId: "wakeup_beast", scheduleTime: "05:30" },
  },
  {
    id: "workout",
    badge: "Fitness Coach",
    message: "Ready for a daily Gym or Morning Walk motivational call?",
    ctaLabel: "Set Gym Call",
    notifTitle: "Gym & Walk Reminder",
    notifBody: "Set an energetic 6:15 AM workout voice call so you never skip a morning.",
    action: { kind: "ai_preset", templateId: "workout_push", scheduleTime: "06:15" },
  },
  {
    id: "medicine",
    badge: "Dose Shield",
    message: "Shall I call to confirm your 8:30 AM breakfast medicines?",
    ctaLabel: "Set Dose Call",
    notifTitle: "Medicine Dose Shield",
    notifBody: "Schedule a calm caregiver voice check for your breakfast prescription.",
    action: { kind: "ai_preset", templateId: "medicine_shield", scheduleTime: "08:30" },
  },
  {
    id: "scan_rx",
    badge: "Smart Scanner",
    message: "Got a paper prescription? Scan it and I will auto-set reminders.",
    ctaLabel: "Scan Rx",
    notifTitle: "Auto-Fill Med Alarms",
    notifBody: "Snap any doctor prescription photo to turn doses into daily alarms.",
    action: { kind: "scan_rx" },
  },
  {
    id: "upload_report",
    badge: "Pre-Visit Prep",
    message: "Upload a lab report so AI flags out-of-range values before your visit.",
    ctaLabel: "Upload Report",
    notifTitle: "AI Lab Reader Ready",
    notifBody: "Upload your blood or scan PDF to summarize abnormal parameters clearly.",
    action: { kind: "upload_report" },
  },
  {
    id: "checkin",
    badge: "Care Coins",
    message: "Tap to claim today's +10 Care Coins wellness check-in!",
    ctaLabel: "Claim +10 Coins",
    notifTitle: "Daily Care Streak",
    notifBody: "Claim +10 Care Coins today and keep your wellness streak going.",
    action: { kind: "daily_checkin" },
  },
];

export function NixtioCompanionPrompt({
  mode,
  patientName,
  onTriggerAction,
  onNotifyStatusChange,
}: {
  mode: "hero" | "strip";
  patientName: string;
  onTriggerAction: (item: CompanionPromptItem) => void;
  onNotifyStatusChange?: (msg: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [permStatus, setPermStatus] = useState<PatientNotificationStatus>("default");

  const current = COMPANION_PROMPT_QUEUE[idx % COMPANION_PROMPT_QUEUE.length];

  useEffect(() => {
    const t = window.setTimeout(() => {
      const p = getPatientNotificationPermission();
      setPermStatus(p);
      if (p === "granted") {
        void firePatientLocalNotification({
          title: COMPANION_PROMPT_QUEUE[0].notifTitle,
          body: `Hi ${patientName.split(/\s+/)[0] || "there"} — ${COMPANION_PROMPT_QUEUE[0].notifBody}`,
          tag: "synthycon-welcome",
        });
      }
    }, 800);
    return () => window.clearTimeout(t);
  }, [patientName]);

  // Gently advance ONE prompt at a time every 18s while app is open
  useEffect(() => {
    if (dismissed) return;
    const id = window.setInterval(() => {
      setIdx((cur) => {
        const nextIdx = (cur + 1) % COMPANION_PROMPT_QUEUE.length;
        const nextItem = COMPANION_PROMPT_QUEUE[nextIdx];
        if (getPatientNotificationPermission() === "granted") {
          void firePatientLocalNotification({
            title: nextItem.notifTitle,
            body: nextItem.notifBody,
            tag: `synthycon-tip-${nextItem.id}`,
          });
        }
        return nextIdx;
      });
    }, 18000);
    return () => window.clearInterval(id);
  }, [dismissed]);

  async function handleEnableNotifications() {
    const res = await requestPatientNotificationPermission();
    setPermStatus(res);
    if (res === "granted") {
      await firePatientLocalNotification({
        title: current.notifTitle,
        body: current.notifBody,
        tag: `synthycon-optin-${current.id}`,
      });
      onNotifyStatusChange?.("Mobile reminder notifications enabled!");
    } else if (res === "denied") {
      onNotifyStatusChange?.("Notifications blocked in browser settings — showing in-app cues.");
    } else {
      onNotifyStatusChange?.("Showing live reminder cues right inside your app.");
    }
  }

  function nextTip() {
    setIdx((cur) => (cur + 1) % COMPANION_PROMPT_QUEUE.length);
  }

  if (dismissed) {
    return null;
  }

  if (mode === "strip") {
    return (
      <div className="mb-3 rounded-2xl bg-white/95 border border-indigo-100 px-3 py-2.5 shadow-[0_8px_22px_-12px_rgba(68,66,201,0.22)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="size-7 rounded-full bg-gradient-to-br from-[#4442C9] to-[#7A6CF0] text-white flex items-center justify-center shrink-0">
            <Sparkles className="size-3.5" />
          </span>
          <p className="text-[12px] font-semibold text-[#0F172A] truncate">{current.message}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onTriggerAction(current)}
            className="rounded-full bg-[#4442C9] text-white px-2.5 py-1 text-[11px] font-bold hover:bg-[#3836B0] cursor-pointer"
          >
            {current.ctaLabel}
          </button>
          <button
            type="button"
            onClick={nextTip}
            aria-label="Next companion suggestion"
            className="size-7 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 mb-3.5 rounded-[22px] bg-white/18 backdrop-blur-xl border border-white/30 px-3.5 py-3 text-white shadow-[0_14px_30px_-14px_rgba(16,12,68,0.45)]">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
              <Sparkles className="size-2.5 text-cyan-200" />
              {current.badge}
            </span>
            <span className="text-[10px] font-semibold text-white/75">
              1 of {COMPANION_PROMPT_QUEUE.length}
            </span>
          </div>
          <p className="text-[13px] font-bold leading-snug text-white">{current.message}</p>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss tip"
          className="size-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTriggerAction(current)}
            className="rounded-full bg-white text-[#3533B5] px-3 py-1.5 text-[11.5px] font-extrabold shadow-sm hover:bg-indigo-50 cursor-pointer"
          >
            {current.ctaLabel}
          </button>
          <button
            type="button"
            onClick={nextTip}
            className="rounded-full bg-white/15 border border-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            Next
          </button>
        </div>

        {permStatus !== "granted" && permStatus !== "unsupported" ? (
          <button
            type="button"
            onClick={() => void handleEnableNotifications()}
            className="inline-flex items-center gap-1 rounded-full bg-[#0F172A]/75 px-2.5 py-1.5 text-[10.5px] font-bold text-cyan-200 hover:bg-[#0F172A] cursor-pointer"
          >
            <Bell className="size-3" />
            Mobile Alerts
          </button>
        ) : permStatus === "granted" ? (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-200">
            <BellRing className="size-3" />
            Alerts On
          </span>
        ) : null}
      </div>
    </div>
  );
}
