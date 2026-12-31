"use client";

import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { Location } from "@/app/app/settings/types";
import { Required, validPhone, validPostalCode } from "@/app/app/settings/utils";
import { DoctorRosterImportModal } from "@/components/doctor-roster-import-modal";
import { ClinicBuildingVector } from "@/components/icons/MedicalVectors";
import {
  InlineConfirmDelete,
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface LocationsEditorProps {
  category: string;
  locations: Location[];
  setLocations: (val: Location[]) => void;
  changeLocation: (index: number, patch: Partial<Location>) => void;
  changeAddress: (index: number, patch: Partial<Location["address"]>) => void;
  deleteLocation?: (index: number) => Promise<void> | void;
}

export function LocationsEditor({
  category,
  locations,
  setLocations,
  changeLocation,
  changeAddress,
  deleteLocation,
}: LocationsEditorProps) {
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);

  const handleDelete = async (index: number) => {
    if (deleteLocation) {
      setDeletingIndex(index);
      try {
        await deleteLocation(index);
      } finally {
        setDeletingIndex(null);
      }
    } else {
      setLocations(locations.filter((_, i) => i !== index));
    }
  };

  const copyAddressFromPrimary = (index: number) => {
    const primary = locations[0];
    if (!primary) return;
    if (primary.phone) changeLocation(index, { phone: primary.phone });
    changeAddress(index, {
      line1: primary.address?.line1 || "",
      city: primary.address?.city || "",
      state: primary.address?.state || "",
      postal_code: primary.address?.postal_code || "",
    });
  };

  return (
    <SettingsCard
      eyebrow="LOCATIONS & CHAMBERS"
      title={category === "Healthcare" ? "Chambers, branches and service points" : "Branches and service points"}
      subtitle="Required for each physical or virtual location that accepts bookings."
      icon={<ClinicBuildingVector className="h-5 w-5" />}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {category === "Healthcare" && (
            <DoctorRosterImportModal
              triggerClassName="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition cursor-pointer"
              triggerLabel="Bulk Import Chambers (Excel / CSV)"
              onSuccess={() => window.location.reload()}
            />
          )}
          <button
            type="button"
            className={settingsSecondaryBtnCls}
            onClick={() =>
              setLocations([
                ...locations,
                {
                  name: `${category === "Healthcare" ? "Chamber" : "Location"} ${locations.length + 1}`,
                  location_type: category === "Healthcare" ? "chamber" : "branch",
                  phone: locations[0]?.phone || "",
                  timezone: "Asia/Kolkata",
                  address: locations[0]?.address?.city ? { ...locations[0].address } : {},
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add {category === "Healthcare" ? "chamber" : "location"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {locations.map((location, index) => (
          <article
            key={location.id ?? index}
            className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/70 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <ClinicBuildingVector className="h-4 w-4 text-[#0F766E]" />
                <span className="text-sm font-bold text-slate-900">
                  {category === "Healthcare" ? `Chamber #${index + 1}` : `Location #${index + 1}`}
                  {location.name ? `: ${location.name}` : ""}
                </span>
                {location.id ? (
                  <StatusPill tone="success">Active</StatusPill>
                ) : (
                  <StatusPill tone="amber">Unsaved</StatusPill>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {index > 0 && locations[0]?.address?.city && (
                  <button
                    type="button"
                    onClick={() => copyAddressFromPrimary(index)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                    title="Fill address from primary chamber"
                  >
                    <Copy className="h-3 w-3" />
                    Same address as Chamber 1
                  </button>
                )}
                <InlineConfirmDelete
                  label={`Delete ${category === "Healthcare" ? "Chamber" : "Location"}`}
                  busy={deletingIndex === index}
                  onConfirm={() => handleDelete(index)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className={settingsLabelCls}>
                Location name
                <Required />
                <input
                  className={settingsInputCls}
                  value={location.name}
                  onChange={(e) => changeLocation(index, { name: e.target.value })}
                  required
                  minLength={2}
                  aria-invalid={!location.name.trim()}
                />
              </label>

              <label className={settingsLabelCls}>
                Type
                <Required />
                <select
                  className={settingsInputCls}
                  value={location.location_type}
                  onChange={(e) => changeLocation(index, { location_type: e.target.value })}
                  required
                >
                  {["chamber", "clinic", "branch", "restaurant", "virtual"].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label className={`${settingsLabelCls} sm:col-span-2`}>
                Address
                <Required />
                <input
                  className={settingsInputCls}
                  value={location.address?.line1 ?? ""}
                  onChange={(e) => changeAddress(index, { line1: e.target.value })}
                  placeholder="Street, building, landmark"
                  required
                />
              </label>

              <label className={settingsLabelCls}>
                City
                <Required />
                <input
                  className={settingsInputCls}
                  value={location.address?.city ?? ""}
                  onChange={(e) => changeAddress(index, { city: e.target.value })}
                  required
                />
              </label>

              <label className={settingsLabelCls}>
                State
                <Required />
                <input
                  className={settingsInputCls}
                  value={location.address?.state ?? ""}
                  onChange={(e) => changeAddress(index, { state: e.target.value })}
                  required
                />
              </label>

              <label className={settingsLabelCls}>
                Postal code
                <Required />
                <input
                  className={settingsInputCls}
                  inputMode="numeric"
                  maxLength={6}
                  value={location.address?.postal_code ?? ""}
                  onChange={(e) =>
                    changeAddress(index, { postal_code: e.target.value.replace(/\D/g, "").slice(0, 6) })
                  }
                  placeholder="700066"
                  required
                  aria-invalid={Boolean(
                    !location.address?.postal_code || !validPostalCode(location.address.postal_code)
                  )}
                />
                {location.address?.postal_code && !validPostalCode(location.address.postal_code) && (
                  <span className="mt-1 block text-[11px] font-semibold text-rose-600">
                    Enter a 6-digit postal code.
                  </span>
                )}
              </label>

              <label className={settingsLabelCls}>
                Location phone
                <Required />
                <input
                  className={settingsInputCls}
                  type="tel"
                  inputMode="tel"
                  value={location.phone ?? ""}
                  onChange={(e) => changeLocation(index, { phone: e.target.value })}
                  placeholder="+91 98315 82626"
                  required
                  aria-invalid={Boolean(!location.phone || !validPhone(location.phone))}
                />
                {location.phone && !validPhone(location.phone) && (
                  <span className="mt-1 block text-[11px] font-semibold text-rose-600">
                    Enter an 8–15 digit phone number.
                  </span>
                )}
              </label>

              <label className={`${settingsLabelCls} sm:col-span-2`}>
                Google Maps share link
                <input
                  className={settingsInputCls}
                  type="url"
                  value={location.google_maps_url ?? ""}
                  onChange={(e) => changeLocation(index, { google_maps_url: e.target.value })}
                  placeholder="https://share.google/..."
                />
                <span className={settingsHelpCls}>
                  Shown in WhatsApp clinic timings and the public directory as a tappable map link.
                </span>
              </label>

              <label className={settingsLabelCls}>
                Google Place ID (optional)
                <input
                  className={settingsInputCls}
                  value={location.google_place_id ?? ""}
                  onChange={(e) => changeLocation(index, { google_place_id: e.target.value })}
                  placeholder="ChIJ..."
                />
                <span className={settingsHelpCls}>Auto-generates the direct Google Review link.</span>
              </label>

              <label className={settingsLabelCls}>
                Direct Google Review URL (optional)
                <input
                  className={settingsInputCls}
                  type="url"
                  value={location.google_review_url ?? ""}
                  onChange={(e) => changeLocation(index, { google_review_url: e.target.value })}
                  placeholder="https://g.page/r/.../review"
                />
                <span className={settingsHelpCls}>Overrides Place ID / Maps link for review invites.</span>
              </label>

              <div className="sm:col-span-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-[#2E37A4]"
                    checked={Boolean(location.review_automation_enabled)}
                    onChange={(e) =>
                      changeLocation(index, { review_automation_enabled: e.target.checked })
                    }
                  />
                  Auto-send Google Review invite after visit completes
                </label>
                <span className={settingsHelpCls}>
                  Sends a WhatsApp + email review link {location.review_delay_minutes ?? 120} min after visit (90-day cooldown per customer).
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </SettingsCard>
  );
}
