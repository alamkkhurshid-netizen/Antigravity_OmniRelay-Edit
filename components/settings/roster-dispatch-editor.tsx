"use client";

import { Send } from "lucide-react";
import { CalendarScheduleVector } from "@/components/icons/MedicalVectors";
import {
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface RosterDispatchEditorProps {
  category: string;
  dispatchEnabled: boolean;
  setDispatchEnabled: (val: boolean) => void;
  dispatchTime: string;
  setDispatchTime: (val: string) => void;
  dispatchClinicEmail: string;
  setDispatchClinicEmail: (val: string) => void;
  email: string;
  sendToClinic: boolean;
  setSendToClinic: (val: boolean) => void;
  sendToDoctors: boolean;
  setSendToDoctors: (val: boolean) => void;
  dispatchingTest: boolean;
  testDispatch: () => void;
  dispatchNotice: string;
}

export function RosterDispatchEditor({
  category,
  dispatchEnabled,
  setDispatchEnabled,
  dispatchTime,
  setDispatchTime,
  dispatchClinicEmail,
  setDispatchClinicEmail,
  email,
  sendToClinic,
  setSendToClinic,
  sendToDoctors,
  setSendToDoctors,
  dispatchingTest,
  testDispatch,
  dispatchNotice,
}: RosterDispatchEditorProps) {
  if (category !== "Healthcare") return null;

  return (
    <SettingsCard
      id="roster-dispatch-settings"
      eyebrow="AUTOMATED OPERATIONS"
      title="Daily Patient Booking Roster & Email Dispatch"
      subtitle="Automatically email the daily booking sheet to clinic reception and personal schedules to each doctor before closing."
      icon={<CalendarScheduleVector className="h-5 w-5" />}
      status={
        <StatusPill tone={dispatchEnabled ? "success" : "neutral"}>
          {dispatchEnabled ? "Automated Dispatch Active" : "Dispatch Disabled"}
        </StatusPill>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
          <label className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
              checked={dispatchEnabled}
              onChange={(e) => setDispatchEnabled(e.target.checked)}
            />
            Enable automated daily booking email dispatch
          </label>
        </div>

        <label className={settingsLabelCls}>
          Preferred dispatch time (IST)
          <select
            className={settingsInputCls}
            value={dispatchTime}
            onChange={(e) => setDispatchTime(e.target.value)}
            disabled={!dispatchEnabled}
          >
            <option value="17:00">05:00 PM (Early Evening)</option>
            <option value="18:00">06:00 PM</option>
            <option value="19:00">07:00 PM (Clinic Closing)</option>
            <option value="20:00">08:00 PM (Standard EOD)</option>
            <option value="21:00">09:00 PM (Night Summary)</option>
            <option value="22:00">10:00 PM</option>
          </select>
          <span className={settingsHelpCls}>Cron checks hourly and dispatches matching organizations.</span>
        </label>

        <label className={settingsLabelCls}>
          Clinic recipient email
          <input
            className={settingsInputCls}
            type="email"
            value={dispatchClinicEmail}
            onChange={(e) => setDispatchClinicEmail(e.target.value)}
            placeholder={email || "reception@clinic.com"}
            disabled={!dispatchEnabled}
          />
          <span className={settingsHelpCls}>
            Leave empty to use primary clinic email ({email || "not configured"}).
          </span>
        </label>

        <div className="sm:col-span-2 space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4">
          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
              checked={sendToClinic}
              onChange={(e) => setSendToClinic(e.target.checked)}
              disabled={!dispatchEnabled}
            />
            Send master summary &amp; attached spreadsheet to Clinic Email
          </label>
          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
              checked={sendToDoctors}
              onChange={(e) => setSendToDoctors(e.target.checked)}
              disabled={!dispatchEnabled}
            />
            Send doctor-specific personal schedules to each doctor&apos;s registered email
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <button
          type="button"
          className={settingsSecondaryBtnCls}
          disabled={dispatchingTest}
          onClick={testDispatch}
        >
          <Send className="h-3.5 w-3.5" />
          {dispatchingTest ? "Testing Dispatch..." : "Send Test Dispatch Now"}
        </button>
        <span className="text-xs text-slate-500">
          Simulates the evening dispatch immediately for today&apos;s roster without waiting for cron.
        </span>
      </div>

      {dispatchNotice && (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
          role="status"
        >
          {dispatchNotice}
        </p>
      )}
    </SettingsCard>
  );
}
