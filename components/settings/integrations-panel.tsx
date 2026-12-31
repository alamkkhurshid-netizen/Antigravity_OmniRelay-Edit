"use client";

import { CalendarScheduleVector } from "@/components/icons/MedicalVectors";
import { SettingsCard, StatusPill, settingsSecondaryBtnCls } from "@/components/settings/settings-ui";

interface IntegrationsPanelProps {
  category: string;
  calendarConnections?: Array<{ resource_id: string | null; expires_at: string }>;
  organizationId: string;
}

export function IntegrationsPanel({
  category,
  calendarConnections,
  organizationId,
}: IntegrationsPanelProps) {
  const isConnected = Boolean(calendarConnections?.some((c) => c.resource_id === null));

  return (
    <SettingsCard
      eyebrow="INTEGRATIONS"
      title={category === "Healthcare" ? "Clinic-wide Connections" : "Workspace Integrations"}
      subtitle="Connect external calendars to keep OPD schedules synchronized in real time."
      icon={<CalendarScheduleVector className="h-5 w-5" />}
    >
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#2E37A4]">
            <CalendarScheduleVector className="h-5 w-5" />
          </div>
          <div>
            <b className="block text-sm font-bold text-slate-900">
              {category === "Healthcare" ? "Google Calendar (Shared Clinic)" : "Google Calendar (Team Calendar)"}
            </b>
            <span className="block text-xs text-slate-500">
              {category === "Healthcare"
                ? "Sync all clinic appointments to a central calendar."
                : "Sync appointments to a central calendar."}
            </span>
          </div>
        </div>
        {isConnected ? (
          <StatusPill tone="success">Connected</StatusPill>
        ) : (
          <a
            href={`/api/auth/google-calendar?organizationId=${organizationId}`}
            className={settingsSecondaryBtnCls}
          >
            Connect Google Calendar
          </a>
        )}
      </div>
    </SettingsCard>
  );
}
