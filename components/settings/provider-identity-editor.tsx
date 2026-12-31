"use client";

import { Plus, Upload, FileText } from "lucide-react";
import { Department, ProviderProfile, Resource } from "@/app/app/settings/types";
import { Required } from "@/app/app/settings/utils";
import { DoctorStethoscopeVector } from "@/components/icons/MedicalVectors";
import {
  InlineConfirmDelete,
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface ProviderIdentityEditorProps {
  category: string;
  resources: Resource[];
  providerId: string;
  chooseProvider: (val: string) => void;
  addDoctor: () => void;
  deleteDoctor?: (id: string) => void;
  photoPreview: string;
  provider: ProviderProfile;
  uploadProviderPhoto: (file: File) => void;
  renameProvider: (name: string) => void;
  setProvider: (val: ProviderProfile) => void;
  clinicMode: string;
  departments: Department[];
  providerDepartmentMap: Record<string, string[]>;
  setProviderDepartmentMap: (val: Record<string, string[]>) => void;
  customBrochureUrl: string;
  setCustomBrochureUrl: (val: string) => void;
  brochureUrlError: boolean;
  uploadClinicBrochure: (file: File) => void;
  customBrochurePath: string;
}

export function ProviderIdentityEditor({
  category,
  resources,
  providerId,
  chooseProvider,
  addDoctor,
  deleteDoctor,
  photoPreview,
  provider,
  uploadProviderPhoto,
  renameProvider,
  setProvider,
  clinicMode,
  departments,
  providerDepartmentMap,
  setProviderDepartmentMap,
  customBrochureUrl,
  setCustomBrochureUrl,
  brochureUrlError,
  uploadClinicBrochure,
  customBrochurePath,
}: ProviderIdentityEditorProps) {
  return (
    <SettingsCard
      eyebrow={
        clinicMode === "multi_doctor_clinic"
          ? "DOCTOR & CLINICIAN DIRECTORY"
          : category === "Healthcare"
          ? "DOCTOR & STAFF PROFILE"
          : "STAFF & PROVIDER PROFILE"
      }
      title={
        clinicMode === "multi_doctor_clinic"
          ? "Doctor credentials, photos & specialties"
          : "Build the public provider identity"
      }
      subtitle={
        clinicMode === "multi_doctor_clinic"
          ? "Manage each doctor's individual photo, qualifications, registration, and department tags."
          : "Used across patient bookings, digital prescriptions, and appointment reminders."
      }
      icon={<DoctorStethoscopeVector className="h-5 w-5" />}
      status={<StatusPill tone="indigo">{clinicMode === "multi_doctor_clinic" ? "Doctor Roster" : "Patient-facing"}</StatusPill>}
    >
      {resources.length ? (
        <div className="space-y-6">
          {/* Provider Switcher Toolbar */}
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
            <label className={`${settingsLabelCls} min-w-[220px] flex-1 max-w-sm`}>
              Select {category === "Healthcare" ? "Doctor" : "Provider"}
              <select
                className={settingsInputCls}
                value={providerId}
                onChange={(e) => chooseProvider(e.target.value)}
              >
                {resources.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name.trim() || (category === "Healthcare" ? "New doctor" : "New provider")}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {category === "Healthcare" && (
                <button type="button" className={settingsSecondaryBtnCls} onClick={addDoctor}>
                  <Plus className="h-3.5 w-3.5" />
                  Add doctor
                </button>
              )}
              {category === "Healthcare" && resources.length > 1 && (
                <InlineConfirmDelete
                  label="Delete doctor"
                  onConfirm={() => deleteDoctor?.(providerId)}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_1fr]">
            {/* Photo Column */}
            <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-center">
              <div className="h-28 w-28 overflow-hidden rounded-2xl border border-slate-200 bg-white grid place-items-center shadow-2xs">
                {photoPreview ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={photoPreview} alt="New provider preview" className="h-full w-full object-cover" />
                ) : provider.photo_path ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/provider-photos/${provider.photo_path}`}
                    alt="Provider"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-[#2E37A4]">
                    {resources.find((item) => item.id === providerId)?.name.slice(0, 1) ?? "P"}
                  </span>
                )}
              </div>
              <label className={settingsSecondaryBtnCls}>
                <Upload className="h-3.5 w-3.5" />
                Upload photo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadProviderPhoto(file);
                  }}
                />
              </label>
              <span className="text-[11px] text-slate-500">JPG, PNG or WebP · max 5 MB</span>
            </div>

            {/* Fields Column */}
            <div className="space-y-5">
              <div className="rounded-xl border border-[#2E37A4]/15 bg-[#EEF0FA]/50 px-4 py-3 text-xs text-slate-700">
                <b className="font-semibold text-[#2E37A4]">Provider-specific settings: </b>
                {category === "Healthcare"
                  ? "Each doctor keeps an independent registration, WhatsApp number, and notification consent."
                  : "Each provider keeps an independent registration, WhatsApp number, and notification consent."}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className={`${settingsLabelCls} sm:col-span-2`}>
                  {category === "Healthcare" ? "Doctor’s full name" : "Provider name"}
                  <Required />
                  <input
                    className={settingsInputCls}
                    value={resources.find((item) => item.id === providerId)?.name ?? ""}
                    onChange={(e) => renameProvider(e.target.value)}
                    placeholder={category === "Healthcare" ? "Dr Khurshid Alam" : "Full name"}
                    required
                  />
                  <span className={settingsHelpCls}>
                    Appears in patient bookings, prescriptions, reminders, and emergency notices.
                  </span>
                </label>

                <label className={settingsLabelCls}>
                  Specialisation
                  <input
                    className={settingsInputCls}
                    value={provider.specialization ?? ""}
                    onChange={(e) => setProvider({ ...provider, specialization: e.target.value })}
                    placeholder="Cardiologist"
                  />
                </label>

                <label className={settingsLabelCls}>
                  Qualifications
                  <input
                    className={settingsInputCls}
                    value={provider.qualifications ?? ""}
                    onChange={(e) => setProvider({ ...provider, qualifications: e.target.value })}
                    placeholder="MBBS, MD"
                  />
                </label>

                {clinicMode === "multi_doctor_clinic" && (
                  <fieldset className="sm:col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5">
                    <legend className="px-1 text-xs font-semibold text-slate-700">Departments</legend>
                    <div className="flex flex-wrap gap-3 pt-1">
                      {departments
                        .filter((item) => item.active)
                        .map((item) => {
                          const checked = (providerDepartmentMap[providerId] ?? []).includes(item.id);
                          return (
                            <label
                              key={item.id}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
                                checked={checked}
                                onChange={(e) =>
                                  setProviderDepartmentMap({
                                    ...providerDepartmentMap,
                                    [providerId]: e.target.checked
                                      ? [...(providerDepartmentMap[providerId] ?? []), item.id]
                                      : (providerDepartmentMap[providerId] ?? []).filter(
                                          (id) => id !== item.id
                                        ),
                                  })
                                }
                              />
                              {item.name}
                            </label>
                          );
                        })}
                    </div>
                    <span className={settingsHelpCls}>
                      Select every department where this doctor accepts bookings. First selected is Primary.
                    </span>
                  </fieldset>
                )}

                <label className={settingsLabelCls}>
                  Medical registration number
                  <input
                    className={settingsInputCls}
                    value={provider.registration_number ?? ""}
                    onChange={(e) => setProvider({ ...provider, registration_number: e.target.value })}
                    placeholder="Medical council registration"
                  />
                  <span className={settingsHelpCls}>Do not enter a phone number here.</span>
                </label>

                <label className={settingsLabelCls}>
                  Years of experience
                  <input
                    className={settingsInputCls}
                    type="number"
                    min="0"
                    max="80"
                    value={provider.experience_years ?? ""}
                    onChange={(e) =>
                      setProvider({
                        ...provider,
                        experience_years: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </label>

                <label className={settingsLabelCls}>
                  {category === "Healthcare" ? "Doctor WhatsApp number" : "Provider WhatsApp number"}
                  <input
                    className={settingsInputCls}
                    type="tel"
                    inputMode="tel"
                    value={provider.contact_phone ?? ""}
                    onChange={(e) => setProvider({ ...provider, contact_phone: e.target.value })}
                    placeholder="+919831582626"
                  />
                  <span className={settingsHelpCls}>
                    Used only after queue-notification consent is recorded.
                  </span>
                </label>

                <label className={settingsLabelCls}>
                  Provider email
                  <input
                    className={settingsInputCls}
                    type="email"
                    value={provider.contact_email ?? ""}
                    onChange={(e) => setProvider({ ...provider, contact_email: e.target.value })}
                    placeholder="doctor@clinic.com"
                  />
                </label>

                <label className={`${settingsLabelCls} sm:col-span-2`}>
                  Languages
                  <input
                    className={settingsInputCls}
                    value={(provider.languages || []).join(", ")}
                    onChange={(e) =>
                      setProvider({
                        ...provider,
                        languages: e.target.value
                          .split(",")
                          .map((item) => item.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="English, Bengali, Hindi"
                  />
                </label>

                <label className={`${settingsLabelCls} sm:col-span-2`}>
                  Public biography
                  <textarea
                    className={`${settingsInputCls} min-h-[84px]`}
                    value={provider.biography ?? ""}
                    onChange={(e) => setProvider({ ...provider, biography: e.target.value })}
                    placeholder="A short patient-friendly introduction."
                  />
                </label>
              </div>

              {/* Directory & Brochure */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
                <div>
                  <b className="block text-xs font-bold text-slate-900">
                    {category === "Healthcare" ? "Doctor directory & brochure" : "Provider directory & brochure"}
                  </b>
                  <span className="block text-[11px] text-slate-500">
                    Patients receive this custom PDF when set; otherwise Synthycon generates a live directory PDF.
                  </span>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className={`${settingsLabelCls} flex-1`}>
                    Custom brochure link (optional)
                    <input
                      className={settingsInputCls}
                      type="url"
                      value={customBrochureUrl}
                      onChange={(e) => setCustomBrochureUrl(e.target.value)}
                      placeholder="https://your-clinic.com/doctor-directory.pdf"
                      aria-invalid={brochureUrlError}
                    />
                  </label>
                  <label className={settingsSecondaryBtnCls}>
                    <FileText className="h-3.5 w-3.5" />
                    Upload PDF brochure
                    <input
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadClinicBrochure(file);
                      }}
                    />
                  </label>
                  {customBrochurePath && <StatusPill tone="success">Custom PDF ready</StatusPill>}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          A bookable provider will appear here after the initial workspace setup.
        </p>
      )}
    </SettingsCard>
  );
}
