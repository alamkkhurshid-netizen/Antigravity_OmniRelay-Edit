"use client";

import { Plus } from "lucide-react";
import { Service } from "@/app/app/settings/types";
import { Required } from "@/app/app/settings/utils";
import { PrescriptionRxVector } from "@/components/icons/MedicalVectors";
import {
  SettingsCard,
  StatusPill,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface ServicesEditorProps {
  services: Service[];
  setServices: (val: Service[]) => void;
  changeService: (index: number, patch: Partial<Service>) => void;
}

export function ServicesEditor({ services, setServices, changeService }: ServicesEditorProps) {
  return (
    <SettingsCard
      eyebrow="SERVICES"
      title="What customers can book"
      subtitle="Add at least one bookable consultation or procedure to start accepting appointments."
      icon={<PrescriptionRxVector className="h-5 w-5" />}
      status={<StatusPill tone="indigo">{services.length} active</StatusPill>}
      action={
        <button
          type="button"
          className={settingsSecondaryBtnCls}
          onClick={() =>
            setServices([
              ...services,
              {
                name: "New service",
                service_type: "appointment",
                duration_minutes: 30,
                buffer_minutes: 0,
                price_paise: null,
                booking_enabled: true,
              },
            ])
          }
        >
          <Plus className="h-3.5 w-3.5" />
          Add service
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {services.map((service, index) => (
          <article
            key={service.id ?? index}
            className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={`${settingsLabelCls} sm:col-span-2`}>
                Service name
                <Required />
                <input
                  className={settingsInputCls}
                  value={service.name}
                  onChange={(e) => changeService(index, { name: e.target.value })}
                  required
                />
              </label>

              <label className={settingsLabelCls}>
                Duration
                <Required />
                <select
                  className={settingsInputCls}
                  value={service.duration_minutes}
                  onChange={(e) => changeService(index, { duration_minutes: Number(e.target.value) })}
                  required
                >
                  {[15, 30, 45, 60, 90, 120].map((item) => (
                    <option key={item} value={item}>
                      {item} minutes
                    </option>
                  ))}
                </select>
              </label>

              <label className={settingsLabelCls}>
                Price (₹)
                <input
                  className={settingsInputCls}
                  type="number"
                  min="0"
                  value={service.price_paise == null ? "" : service.price_paise / 100}
                  onChange={(e) =>
                    changeService(index, {
                      price_paise: e.target.value ? Number(e.target.value) * 100 : null,
                    })
                  }
                />
              </label>

              <label className={settingsLabelCls}>
                Buffer
                <select
                  className={settingsInputCls}
                  value={service.buffer_minutes ?? 0}
                  onChange={(e) => changeService(index, { buffer_minutes: Number(e.target.value) })}
                >
                  {[0, 5, 10, 15, 30].map((item) => (
                    <option key={item} value={item}>
                      {item} minutes
                    </option>
                  ))}
                </select>
              </label>

              <label className={settingsLabelCls}>
                Description
                <input
                  className={settingsInputCls}
                  value={service.description ?? ""}
                  onChange={(e) => changeService(index, { description: e.target.value })}
                  placeholder="What is included?"
                />
              </label>
            </div>
          </article>
        ))}
      </div>
    </SettingsCard>
  );
}
