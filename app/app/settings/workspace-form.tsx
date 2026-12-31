"use client";

import { ReactNode, useState } from "react";
import { CheckCircle2, AlertCircle, ShieldCheck, Mail, Loader2, Save } from "lucide-react";
import { ChamberScheduleEditor } from "./chamber-schedule-editor";
import { WorkspaceHero } from "@/components/workspace-hero";
import { DoctorRosterImportModal } from "@/components/doctor-roster-import-modal";
import { useWorkspaceSettings } from "./use-workspace-settings";
import { BusinessProfileEditor } from "@/components/settings/business-profile-editor";
import { ClinicOperatingModel } from "@/components/settings/clinic-operating-model";
import { ProviderIdentityEditor } from "@/components/settings/provider-identity-editor";
import { LocationsEditor } from "@/components/settings/locations-editor";
import { ServicesEditor } from "@/components/settings/services-editor";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";
import { RosterDispatchEditor } from "@/components/settings/roster-dispatch-editor";
import { EmailSenderEditor } from "@/components/settings/email-sender-editor";
import {
  ClinicBuildingVector,
  DoctorStethoscopeVector,
  CalendarScheduleVector,
} from "@/components/icons/MedicalVectors";
import { settingsPrimaryBtnCls } from "@/components/settings/settings-ui";
import { Department, Location, ProviderProfile, Resource, Service } from "./types";

export function WorkspaceForm({
  organization,
  profile,
  initialTab = "profile",
  locations: initialLocations,
  services: initialServices,
  resources: initialResources,
  providerProfiles,
  assignments,
  assignmentServices,
  chamberRules,
  paymentGateway,
  departments: initialDepartments,
  providerDepartments,
  calendarConnections,
  channelsSlot,
}: {
  organization: { id: string; name: string; extra: Record<string, unknown> | null };
  profile: Record<string, unknown> | null;
  initialTab?: "profile" | "doctors" | "locations" | "channels" | "dispatch";
  locations: Location[];
  services: Service[];
  resources: Resource[];
  providerProfiles: ProviderProfile[];
  assignments: Array<{
    id: string;
    resource_id: string;
    location_id: string;
    active: boolean;
    effective_from: string;
    effective_to: string | null;
    booking_window_days: number;
  }>;
  assignmentServices: Array<{
    assignment_id: string;
    service_id: string;
    active: boolean;
    duration_minutes: number | null;
    buffer_minutes: number | null;
    price_paise: number | null;
    payment_mode: "pay_at_location" | "full_online" | "deposit_online";
    allowed_payment_modes?: Array<"pay_at_location" | "full_online" | "deposit_online">;
    deposit_paise: number | null;
  }>;
  chamberRules: Array<{
    id?: string;
    resource_id: string;
    location_id: string | null;
    weekday: number;
    start_time: string;
    end_time: string;
    slot_interval_minutes: number;
  }>;
  paymentGateway: {
    provider: string;
    status: string;
    account_label: string | null;
    last_verified_at: string | null;
  } | null;
  departments: Department[];
  providerDepartments: Array<{ department_id: string; resource_id: string; primary_department: boolean }>;
  calendarConnections?: Array<{ resource_id: string | null; expires_at: string }>;
  channelsSlot?: ReactNode;
}) {
  const [settingsTab, setSettingsTab] = useState<"profile" | "doctors" | "locations" | "channels" | "dispatch">(
    initialTab
  );
  const state = useWorkspaceSettings(
    organization,
    profile,
    initialLocations,
    initialServices,
    initialResources,
    providerProfiles,
    initialDepartments,
    providerDepartments
  );

  const profileComplete = Boolean(state.name.trim() && state.phone.trim() && state.email.trim() && !state.businessPhoneError);
  const hasCalendar = Boolean(calendarConnections?.some((c) => c.resource_id === null));
  const hasPayment = Boolean(paymentGateway && (paymentGateway.status === "live" || paymentGateway.status === "test"));

  const tabs = [
    { key: "profile" as const, label: "Clinic Profile", icon: ClinicBuildingVector },
    { key: "locations" as const, label: `Chambers & Services (${state.locations.length})`, icon: CalendarScheduleVector },
    { key: "doctors" as const, label: `Doctors & Schedules (${state.resources.length})`, icon: DoctorStethoscopeVector },
    { key: "channels" as const, label: "Channels & Safety", icon: ShieldCheck },
    { key: "dispatch" as const, label: "Dispatch & Email", icon: Mail },
  ];

  return (
    <form className="mx-auto grid max-w-7xl gap-5 pb-20" onSubmit={state.save}>
      <WorkspaceHero
        tag="WORKSPACE SETTINGS"
        title="Business setup"
        subtitle="Configure your clinic identity, chambers, doctor schedules, payments, and automated dispatch."
        action={
          state.category === "Healthcare" ? (
            <DoctorRosterImportModal
              triggerClassName="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#0d645d] transition-colors cursor-pointer"
              triggerLabel="Bulk Import Roster (Excel / CSV)"
              onSuccess={() => window.location.reload()}
            />
          ) : undefined
        }
      />

      {/* Setup Readiness Strip */}
      <section
        aria-label="Workspace readiness summary"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
      >
        <button
          type="button"
          onClick={() => setSettingsTab("profile")}
          className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left shadow-2xs transition hover:border-[#2E37A4]/30 cursor-pointer"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Profile</span>
            <strong className="text-xs font-bold text-slate-900">
              {profileComplete ? "Complete" : "Needs Details"}
            </strong>
          </div>
          {profileComplete ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsTab("locations")}
          className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left shadow-2xs transition hover:border-[#2E37A4]/30 cursor-pointer"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Chambers</span>
            <strong className="text-xs font-bold text-slate-900">
              {state.locations.length} {state.locations.length === 1 ? "Location" : "Locations"}
            </strong>
          </div>
          {state.locations.length > 0 ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsTab("doctors")}
          className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left shadow-2xs transition hover:border-[#2E37A4]/30 cursor-pointer"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Doctors</span>
            <strong className="text-xs font-bold text-slate-900">
              {state.resources.length} {state.resources.length === 1 ? "Provider" : "Providers"}
            </strong>
          </div>
          {state.resources.length > 0 ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsTab("channels")}
          className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left shadow-2xs transition hover:border-[#2E37A4]/30 cursor-pointer"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Payments</span>
            <strong className="text-xs font-bold text-slate-900">
              {hasPayment ? `${paymentGateway?.status === "live" ? "Live" : "Test"} Active` : "Not Linked"}
            </strong>
          </div>
          {hasPayment ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsTab("channels")}
          className="col-span-2 sm:col-span-1 flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left shadow-2xs transition hover:border-[#2E37A4]/30 cursor-pointer"
        >
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Calendar</span>
            <strong className="text-xs font-bold text-slate-900">
              {hasCalendar ? "Connected" : "Optional"}
            </strong>
          </div>
          {hasCalendar ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-slate-400" />
          )}
        </button>
      </section>

      {/* Segmented Navigation Bar */}
      <div
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/90 bg-slate-100/80 p-1.5"
        role="tablist"
        aria-label="Business setup sections"
      >
        {tabs.map(({ key, label, icon: Icon }) => {
          const active = settingsTab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSettingsTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? "bg-white text-[#2E37A4] shadow-xs"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? "text-[#2E37A4]" : "text-slate-400"}`} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Clinic Profile */}
      <div className={settingsTab === "profile" ? "grid gap-5" : "hidden"}>
        <BusinessProfileEditor
          name={state.name}
          setName={state.setName}
          category={state.category}
          setCategory={state.setCategory}
          description={state.description}
          setDescription={state.setDescription}
          phone={state.phone}
          setPhone={state.setPhone}
          email={state.email}
          setEmail={state.setEmail}
          website={state.website}
          setWebsite={state.setWebsite}
          logoUrl={state.logoUrl}
          setLogoUrl={state.setLogoUrl}
          businessPhoneError={state.businessPhoneError}
          websiteError={state.websiteError}
        />

        <ClinicOperatingModel
          category={state.category}
          clinicMode={state.clinicMode}
          setClinicMode={state.setClinicMode}
          departments={state.departments}
          setDepartments={state.setDepartments}
          deleteDepartment={state.deleteDepartment}
        />
      </div>

      {/* Tab 2: Chambers & Services */}
      <div className={settingsTab === "locations" ? "grid gap-5" : "hidden"}>
        <LocationsEditor
          category={state.category}
          locations={state.locations}
          setLocations={state.setLocations}
          changeLocation={state.changeLocation}
          changeAddress={state.changeAddress}
          deleteLocation={state.deleteLocation}
        />

        <ServicesEditor
          services={state.services}
          setServices={state.setServices}
          changeService={state.changeService}
        />
      </div>

      {/* Tab 3: Doctors & Schedules */}
      <div className={settingsTab === "doctors" ? "grid gap-5" : "hidden"}>
        <ProviderIdentityEditor
          category={state.category}
          resources={state.resources}
          providerId={state.providerId}
          chooseProvider={state.chooseProvider}
          addDoctor={state.addDoctor}
          deleteDoctor={state.deleteDoctor}
          photoPreview={state.photoPreview}
          provider={state.provider}
          uploadProviderPhoto={state.uploadProviderPhoto}
          renameProvider={state.renameProvider}
          setProvider={state.setProvider}
          clinicMode={state.clinicMode}
          departments={state.departments}
          providerDepartmentMap={state.providerDepartmentMap}
          setProviderDepartmentMap={state.setProviderDepartmentMap}
          customBrochureUrl={state.customBrochureUrl}
          setCustomBrochureUrl={state.setCustomBrochureUrl}
          brochureUrlError={state.brochureUrlError}
          uploadClinicBrochure={state.uploadClinicBrochure}
          customBrochurePath={state.customBrochurePath}
        />

        <ChamberScheduleEditor
          organizationId={organization.id}
          category={state.category}
          resources={state.resources}
          locations={state.locations}
          services={state.services}
          assignments={assignments}
          assignmentServices={assignmentServices}
          chamberRules={chamberRules}
          paymentGateway={paymentGateway}
          calendarConnections={calendarConnections}
        />
      </div>

      {/* Tab 4: Channels & Safety */}
      <div className={settingsTab === "channels" ? "grid gap-5" : "hidden"}>
        {channelsSlot}
        <IntegrationsPanel
          category={state.category}
          calendarConnections={calendarConnections}
          organizationId={state.organizationId}
        />
      </div>

      {/* Tab 5: Dispatch & Email */}
      <div className={settingsTab === "dispatch" ? "grid gap-5" : "hidden"}>
        <RosterDispatchEditor
          category={state.category}
          dispatchEnabled={state.dispatchEnabled}
          setDispatchEnabled={state.setDispatchEnabled}
          dispatchTime={state.dispatchTime}
          setDispatchTime={state.setDispatchTime}
          dispatchClinicEmail={state.dispatchClinicEmail}
          setDispatchClinicEmail={state.setDispatchClinicEmail}
          email={state.email}
          sendToClinic={state.sendToClinic}
          setSendToClinic={state.setSendToClinic}
          sendToDoctors={state.sendToDoctors}
          setSendToDoctors={state.setSendToDoctors}
          dispatchingTest={state.dispatchingTest}
          testDispatch={state.testDispatch}
          dispatchNotice={state.dispatchNotice}
        />

        <EmailSenderEditor
          orgName={state.name}
          primaryEmail={state.email}
          emailSenderMode={state.emailSenderMode}
          setEmailSenderMode={state.setEmailSenderMode}
          emailSenderName={state.emailSenderName}
          setEmailSenderName={state.setEmailSenderName}
          emailReplyTo={state.emailReplyTo}
          setEmailReplyTo={state.setEmailReplyTo}
          emailCustomFrom={state.emailCustomFrom}
          setEmailCustomFrom={state.setEmailCustomFrom}
          emailCustomVerified={state.emailCustomVerified}
          setEmailCustomVerified={state.setEmailCustomVerified}
        />
      </div>

      {/* Sticky Bottom Save Bar */}
      <div className="sticky bottom-4 z-30 flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF0FA] text-[#2E37A4] sm:flex">
            <Save className="h-4 w-4" />
          </div>
          <div>
            <b className="block text-xs sm:text-sm font-bold text-slate-900">Workspace foundation</b>
            <span className="block text-[11px] text-slate-500">
              {state.message ? (
                <span className="font-semibold text-[#0F766E]" role="status">
                  {state.message}
                </span>
              ) : (
                "Synced across appointments, WhatsApp concierge, voice agents & Care Pass."
              )}
            </span>
          </div>
        </div>
        <button type="submit" className={settingsPrimaryBtnCls} disabled={state.busy}>
          {state.busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {state.busy ? "Saving changes…" : "Save business setup"}
        </button>
      </div>
    </form>
  );
}
