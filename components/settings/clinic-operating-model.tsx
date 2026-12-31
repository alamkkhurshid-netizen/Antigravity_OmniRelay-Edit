"use client";

import { Plus } from "lucide-react";
import { Department } from "@/app/app/settings/types";
import { DoctorRosterImportModal } from "@/components/doctor-roster-import-modal";
import { VitalsPulseVector } from "@/components/icons/MedicalVectors";
import {
  InlineConfirmDelete,
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface ClinicOperatingModelProps {
  category: string;
  clinicMode: string;
  setClinicMode: (val: string) => void;
  departments: Department[];
  setDepartments: (val: Department[]) => void;
  deleteDepartment?: (index: number) => Promise<void> | void;
}

export function ClinicOperatingModel({
  category,
  clinicMode,
  setClinicMode,
  departments,
  setDepartments,
  deleteDepartment,
}: ClinicOperatingModelProps) {
  if (category !== "Healthcare") return null;

  const handleDeleteDepartment = async (index: number) => {
    if (deleteDepartment) {
      await deleteDepartment(index);
    } else {
      setDepartments(departments.filter((_, i) => i !== index));
    }
  };

  return (
    <SettingsCard
      eyebrow="CLINIC OPERATING MODEL"
      title="Solo or multi-doctor booking"
      subtitle="Control whether patients book directly with one practitioner or choose a department and specialist first."
      icon={<VitalsPulseVector className="h-5 w-5" />}
      status={<StatusPill tone="indigo">Workflow routing</StatusPill>}
    >
      <div className="max-w-md">
        <label className={settingsLabelCls}>
          Clinic type
          <select
            className={settingsInputCls}
            value={clinicMode}
            onChange={(e) => setClinicMode(e.target.value)}
          >
            <option value="solo_practitioner">Solo practitioner</option>
            <option value="multi_doctor_clinic">Multi-doctor clinic / polyclinic</option>
            <option value="diagnostic_centre">Diagnostic centre</option>
          </select>
          <span className={settingsHelpCls}>
            Solo mode bypasses department and doctor selection. Multi-doctor mode enables department-based routing.
          </span>
        </label>
      </div>

      {clinicMode === "multi_doctor_clinic" && (
        <div className="space-y-4 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Departments and specialties</h3>
              <p className="text-xs text-slate-500">Patients choose a department before seeing eligible doctors.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DoctorRosterImportModal
                triggerClassName="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition cursor-pointer"
                triggerLabel="Import Excel / CSV"
                onSuccess={() => window.location.reload()}
              />
              <button
                type="button"
                className={settingsSecondaryBtnCls}
                onClick={() =>
                  setDepartments([
                    ...departments,
                    {
                      id: crypto.randomUUID(),
                      name: `Department ${departments.length + 1}`,
                      code: null,
                      description: null,
                      active: true,
                      sort_order: departments.length,
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add department
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {departments.map((item, index) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2.5">
                  <span className="text-xs font-bold text-slate-900">
                    Department #{index + 1}: {item.name || "Untitled"}
                  </span>
                  <InlineConfirmDelete
                    label="Delete"
                    onConfirm={() => handleDeleteDepartment(index)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className={settingsLabelCls}>
                    Department name
                    <input
                      className={settingsInputCls}
                      value={item.name}
                      onChange={(e) =>
                        setDepartments(
                          departments.map((row, i) => (i === index ? { ...row, name: e.target.value } : row))
                        )
                      }
                      placeholder="Cardiology"
                      required
                    />
                  </label>
                  <label className={settingsLabelCls}>
                    Short code
                    <input
                      className={settingsInputCls}
                      value={item.code ?? ""}
                      onChange={(e) =>
                        setDepartments(
                          departments.map((row, i) =>
                            i === index
                              ? { ...row, code: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") || null }
                              : row
                          )
                        )
                      }
                      placeholder="cardiology"
                    />
                  </label>
                  <label className={`${settingsLabelCls} sm:col-span-2`}>
                    Description
                    <input
                      className={settingsInputCls}
                      value={item.description ?? ""}
                      onChange={(e) =>
                        setDepartments(
                          departments.map((row, i) =>
                            i === index ? { ...row, description: e.target.value || null } : row
                          )
                        )
                      }
                      placeholder="Optional patient-facing description"
                    />
                  </label>
                  <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
                      checked={item.active}
                      onChange={(e) =>
                        setDepartments(
                          departments.map((row, i) => (i === index ? { ...row, active: e.target.checked } : row))
                        )
                      }
                    />
                    Active for booking
                  </label>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </SettingsCard>
  );
}
