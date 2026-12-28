"use client";

import { ReactNode, useState } from "react";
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
import { Department, Location, ProviderProfile, Resource, Service } from "./types";

export function WorkspaceForm({ organization, profile, initialTab = "profile", locations: initialLocations, services: initialServices, resources: initialResources, providerProfiles, assignments, assignmentServices, chamberRules, paymentGateway, departments: initialDepartments, providerDepartments, calendarConnections, channelsSlot }: {
  organization: { id: string; name: string; extra: Record<string, unknown> | null };
  profile: Record<string, unknown> | null;
  initialTab?: "profile" | "doctors" | "locations" | "channels" | "dispatch";
  locations: Location[];
  services: Service[];
  resources: Resource[];
  providerProfiles: ProviderProfile[];
  assignments: Array<{id:string;resource_id:string;location_id:string;active:boolean;effective_from:string;effective_to:string|null;booking_window_days:number}>;
  assignmentServices: Array<{assignment_id:string;service_id:string;active:boolean;duration_minutes:number|null;buffer_minutes:number|null;price_paise:number|null;payment_mode:"pay_at_location"|"full_online"|"deposit_online";allowed_payment_modes?:Array<"pay_at_location"|"full_online"|"deposit_online">;deposit_paise:number|null}>;
  chamberRules: Array<{id?:string;resource_id:string;location_id:string|null;weekday:number;start_time:string;end_time:string;slot_interval_minutes:number}>;
  paymentGateway: {provider:string;status:string;account_label:string|null;last_verified_at:string|null}|null;
  departments: Department[];
  providerDepartments: Array<{department_id:string;resource_id:string;primary_department:boolean}>;
  calendarConnections?: Array<{resource_id: string|null; expires_at: string}>;
  channelsSlot?: ReactNode;
}) {
  const [settingsTab, setSettingsTab] = useState<"profile" | "doctors" | "locations" | "channels" | "dispatch">(initialTab);
  const state = useWorkspaceSettings(
    organization, profile, initialLocations, initialServices,
    initialResources, providerProfiles, initialDepartments, providerDepartments
  );

  return (
    <form className="foundation-form mx-auto grid max-w-7xl gap-5 pb-12" onSubmit={state.save}>
      <WorkspaceHero
        tag="WORKSPACE SETTINGS"
        title="Business setup"
        subtitle="Configure your business profile, providers, locations, and services."
        action={
          state.category === "Healthcare" ? (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <DoctorRosterImportModal
                triggerClassName="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 transition-colors cursor-pointer"
                triggerLabel="Bulk Upload Doctor Roster & Chambers (Excel / CSV)"
                onSuccess={() => window.location.reload()}
              />
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1" role="tablist" aria-label="Business setup sections">
        {(
          [
            ["profile", "Profile & Departments"],
            ["doctors", `Doctors & Schedules (${state.resources.length})`],
            ["locations", `Chambers & Services (${state.locations.length})`],
            ["channels", "Safety & Network"],
            ["dispatch", "Roster & Email Sender"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={settingsTab === key}
            onClick={() => setSettingsTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              settingsTab === key
                ? "bg-white text-[#2E37A4] shadow-xs"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={settingsTab === "profile" ? "grid gap-5" : "hidden"}>
        <BusinessProfileEditor
          name={state.name} setName={state.setName}
          category={state.category} setCategory={state.setCategory}
          description={state.description} setDescription={state.setDescription}
          phone={state.phone} setPhone={state.setPhone}
          email={state.email} setEmail={state.setEmail}
          website={state.website} setWebsite={state.setWebsite}
          logoUrl={state.logoUrl} setLogoUrl={state.setLogoUrl}
          businessPhoneError={state.businessPhoneError} websiteError={state.websiteError}
        />

        <ClinicOperatingModel
          category={state.category} clinicMode={state.clinicMode} setClinicMode={state.setClinicMode}
          departments={state.departments} setDepartments={state.setDepartments}
          deleteDepartment={state.deleteDepartment}
        />

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">CLINIC LOCATIONS &amp; CHAMBERS</span>
              <h3 className="text-base font-bold text-slate-900">
                {state.locations.length} {state.locations.length === 1 ? "location" : "locations"} synced from onboarding
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSettingsTab("locations")}
              className="rounded-xl bg-[#2E37A4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#242c8a] cursor-pointer"
            >
              Manage Chambers &amp; Addresses →
            </button>
          </div>
          {state.locations.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {state.locations.map((loc, idx) => {
                const addrParts = [
                  loc.address?.line1,
                  loc.address?.city,
                  loc.address?.state,
                  loc.address?.postal_code,
                ].filter(Boolean);
                return (
                  <button
                    key={loc.id || idx}
                    type="button"
                    onClick={() => setSettingsTab("locations")}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left hover:border-[#2E37A4]/40 hover:bg-[#EEF0FA]/40 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <b className="text-sm font-semibold text-slate-900 truncate">{loc.name}</b>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 border border-slate-200">
                        {loc.location_type || "clinic"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                      {addrParts.length > 0 ? addrParts.join(", ") : "Tap to complete full street address & PIN"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className={settingsTab === "doctors" ? "grid gap-5" : "hidden"}>
        <ProviderIdentityEditor
          category={state.category} resources={state.resources} providerId={state.providerId}
          chooseProvider={state.chooseProvider} addDoctor={state.addDoctor} deleteDoctor={state.deleteDoctor}
          photoPreview={state.photoPreview} provider={state.provider} uploadProviderPhoto={state.uploadProviderPhoto}
          renameProvider={state.renameProvider} setProvider={state.setProvider} clinicMode={state.clinicMode}
          departments={state.departments} providerDepartmentMap={state.providerDepartmentMap} setProviderDepartmentMap={state.setProviderDepartmentMap}
          customBrochureUrl={state.customBrochureUrl} setCustomBrochureUrl={state.setCustomBrochureUrl}
          brochureUrlError={state.brochureUrlError} uploadClinicBrochure={state.uploadClinicBrochure} customBrochurePath={state.customBrochurePath}
        />

        <ChamberScheduleEditor organizationId={organization.id} category={state.category} resources={state.resources} locations={state.locations} services={state.services} assignments={assignments} assignmentServices={assignmentServices} chamberRules={chamberRules} paymentGateway={paymentGateway} calendarConnections={calendarConnections} />
      </div>

      <div className={settingsTab === "locations" ? "grid gap-5" : "hidden"}>
        <LocationsEditor
          category={state.category} locations={state.locations} setLocations={state.setLocations}
          changeLocation={state.changeLocation} changeAddress={state.changeAddress}
          deleteLocation={state.deleteLocation}
        />

        <ServicesEditor
          services={state.services} setServices={state.setServices} changeService={state.changeService}
        />
      </div>

      <div className={settingsTab === "channels" ? "grid gap-5" : "hidden"}>
        {channelsSlot}
        <IntegrationsPanel
          category={state.category} calendarConnections={calendarConnections} organizationId={state.organizationId}
        />
      </div>

      <div className={settingsTab === "dispatch" ? "grid gap-5" : "hidden"}>
        <RosterDispatchEditor
          category={state.category} dispatchEnabled={state.dispatchEnabled} setDispatchEnabled={state.setDispatchEnabled}
          dispatchTime={state.dispatchTime} setDispatchTime={state.setDispatchTime} dispatchClinicEmail={state.dispatchClinicEmail}
          setDispatchClinicEmail={state.setDispatchClinicEmail} email={state.email} sendToClinic={state.sendToClinic}
          setSendToClinic={state.setSendToClinic} sendToDoctors={state.sendToDoctors} setSendToDoctors={state.setSendToDoctors}
          dispatchingTest={state.dispatchingTest} testDispatch={state.testDispatch} dispatchNotice={state.dispatchNotice}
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

      <div className="save-bar">
        <div>
          <b>Workspace foundation</b>
          <span>Used by appointments, AI agents and automations</span>
        </div>
        <button className="primary-button" disabled={state.busy}>{state.busy ? "Saving…" : "Save business setup"}</button>
      </div>
      {state.message && <p className="form-message" role="status">{state.message}</p>}
    </form>
  );
}
