"use client";

import { Upload } from "lucide-react";
import { categories } from "@/app/app/settings/types";
import { Required } from "@/app/app/settings/utils";
import { ClinicBuildingVector } from "@/components/icons/MedicalVectors";
import {
  SettingsCard,
  StatusPill,
  settingsHelpCls,
  settingsInputCls,
  settingsLabelCls,
  settingsSecondaryBtnCls,
} from "@/components/settings/settings-ui";

interface BusinessProfileEditorProps {
  name: string;
  setName: (val: string) => void;
  category: string;
  setCategory: (val: string) => void;
  description: string;
  setDescription: (val: string) => void;
  phone: string;
  setPhone: (val: string) => void;
  email: string;
  setEmail: (val: string) => void;
  website: string;
  setWebsite: (val: string) => void;
  logoUrl: string;
  setLogoUrl: (val: string) => void;
  businessPhoneError: boolean;
  websiteError: boolean;
}

export function BusinessProfileEditor({
  name,
  setName,
  category,
  setCategory,
  description,
  setDescription,
  phone,
  setPhone,
  email,
  setEmail,
  website,
  setWebsite,
  logoUrl,
  setLogoUrl,
  businessPhoneError,
  websiteError,
}: BusinessProfileEditorProps) {
  function handleLogoFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 128;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setLogoUrl(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  return (
    <SettingsCard
      eyebrow={category === "Healthcare" ? "CLINIC & COMPANY PROFILE" : "BUSINESS & COMPANY PROFILE"}
      title={category === "Healthcare" ? "Clinic brand and public identity" : "Tell Synthycon how your business operates"}
      subtitle={`Displayed on booking portals, WhatsApp greetings, digital prescriptions, and receipts (${category === "Healthcare" ? "Clinic Name, Helpline & Website" : "Company Name, Helpline & Website"}).`}
      icon={<ClinicBuildingVector className="h-5 w-5" />}
      status={<StatusPill tone="indigo">Patient-facing</StatusPill>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={settingsLabelCls}>
          {category === "Healthcare" ? "Clinic / Hospital name" : "Business name"}
          <Required />
          <input
            className={settingsInputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={category === "Healthcare" ? "Neoclinic Multispeciality" : "Business Name"}
            required
            minLength={2}
            aria-invalid={!name.trim()}
          />
          <span className={settingsHelpCls}>Main brand title on WhatsApp and the booking portal.</span>
        </label>

        <label className={settingsLabelCls}>
          Category
          <Required />
          <select
            className={settingsInputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>

        <label className={`${settingsLabelCls} sm:col-span-2`}>
          Description
          <textarea
            className={`${settingsInputCls} min-h-[84px]`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What do you offer and who do you serve?"
          />
        </label>

        <label className={settingsLabelCls}>
          Business phone
          <Required />
          <input
            className={settingsInputCls}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98315 82626"
            required
            aria-invalid={Boolean(businessPhoneError)}
          />
          {businessPhoneError && (
            <span className="mt-1 block text-[11px] font-semibold text-rose-600">
              Use 8–15 digits; you may include +, spaces, brackets or hyphens.
            </span>
          )}
        </label>

        <label className={settingsLabelCls}>
          Business email
          <Required />
          <input
            className={settingsInputCls}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="care@business.com"
            required
            aria-invalid={!email.trim()}
          />
        </label>

        <label className={`${settingsLabelCls} sm:col-span-2`}>
          Website
          <input
            className={settingsInputCls}
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://yourbusiness.com"
            aria-invalid={Boolean(websiteError)}
          />
          {websiteError && (
            <span className="mt-1 block text-[11px] font-semibold text-rose-600">
              Enter the full address, for example https://yourbusiness.com.
            </span>
          )}
        </label>

        <div id="company-logo" className="sm:col-span-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <span className="block text-xs font-bold text-slate-800 mb-2">
            Company Logo (White-Label Workspace Icon)
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt="Company logo"
                className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-1"
              />
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-base font-bold text-white">
                {(name || "S").trim().charAt(0).toUpperCase()}
              </span>
            )}
            <label className={settingsSecondaryBtnCls}>
              <Upload className="h-3.5 w-3.5" />
              Upload logo (PNG/JPG/SVG)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleLogoFile(e.target.files?.[0])}
              />
            </label>
            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl("")}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
          <span className={settingsHelpCls}>
            Shown in the sidebar workspace card so your team sees your own brand. Click Save business setup below after uploading.
          </span>
        </div>
      </div>
    </SettingsCard>
  );
}
