"use client";

import { Building2, MapPin, Phone, Stethoscope } from "lucide-react";
import { ONBOARDING_PLAN_CARDS, planSupportsGoogleReviewOrGeo } from "@/lib/onboarding/plan-steps";
import { type SubscriptionPlanId } from "@/lib/billing/subscription";

const CATEGORIES = [
  "Healthcare",
  "Coaching & education",
  "Beauty & wellness",
  "Professional services",
  "Other",
];

export function IdentityStep({
  planId,
  includeGeoAddon,
  clinicName,
  businessCategory,
  primaryPhone,
  clinicMode,
  branchCount,
  branchNames,
  googleReviewUrl,
  onChange,
  onSubmit,
  onBack,
  busy,
}: {
  planId: SubscriptionPlanId;
  includeGeoAddon: boolean;
  clinicName: string;
  businessCategory: string;
  primaryPhone: string;
  clinicMode: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
  branchCount: number;
  branchNames: string[];
  googleReviewUrl: string;
  onChange: (patch: {
    clinicName?: string;
    businessCategory?: string;
    primaryPhone?: string;
    clinicMode?: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
    branchCount?: number;
    branchNames?: string[];
    googleReviewUrl?: string;
  }) => void;
  onSubmit: () => void;
  onBack?: () => void;
  busy: boolean;
}) {
  const planCard = ONBOARDING_PLAN_CARDS.find((p) => p.id === planId);
  const maxBranches = Math.max(1, Math.min(10, planCard?.maxBranches ?? 1));
  const showGoogleReview = planSupportsGoogleReviewOrGeo(planId, includeGeoAddon);

  function handleBranchCountChange(nextCount: number) {
    const clamped = Math.max(1, Math.min(maxBranches, nextCount));
    const updatedNames = [...branchNames];
    while (updatedNames.length < clamped) {
      updatedNames.push(`Branch ${updatedNames.length + 1}`);
    }
    onChange({ branchCount: clamped, branchNames: updatedNames.slice(0, clamped) });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-4"
    >
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Clinic Identity
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Tell us about your clinic or hospital
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Everything—Maya&apos;s greeting, booking links &amp; invoices—uses these details automatically.
        </p>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-xs font-semibold text-slate-700">Clinic / Hospital Name *</span>
          <div className="relative mt-1">
            <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              required
              minLength={2}
              value={clinicName}
              onChange={(e) => onChange({ clinicName: e.target.value })}
              placeholder="e.g. Apex Heart & Multi-Specialty Clinic"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Primary Support Phone *</span>
          <div className="relative mt-1">
            <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="tel"
              required
              value={primaryPhone}
              onChange={(e) => onChange({ primaryPhone: e.target.value })}
              placeholder="+91 98300 00000"
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Category</span>
          <select
            value={businessCategory}
            onChange={(e) => onChange({ businessCategory: e.target.value })}
            className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "Healthcare" ? "Healthcare (Clinic / Hospital)" : cat}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Operating Model */}
      <div>
        <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Stethoscope className="size-3.5 text-[#0F766E]" /> Practice Structure
        </span>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {[
            { id: "solo_practitioner" as const, label: "Solo Doctor", sub: "1 practitioner" },
            { id: "multi_doctor_clinic" as const, label: "Multi-Doctor", sub: "2–50 OPD docs" },
            { id: "diagnostic_centre" as const, label: "Diagnostic / Lab", sub: "Scans + OPD" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ clinicMode: opt.id })}
              className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                clinicMode === opt.id
                  ? "border-[#2E37A4] bg-[#EEF0FA]/60 text-slate-900"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
            >
              <b className="block text-xs font-semibold">{opt.label}</b>
              <span className="text-[10px] text-slate-500">{opt.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Branch Picker (if plan allows > 1 branch) */}
      {maxBranches > 1 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <MapPin className="size-3.5 text-[#0F766E]" /> Active Branches / Chambers
            </span>
            <select
              value={branchCount}
              onChange={(e) => handleBranchCountChange(Number(e.target.value))}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
            >
              {Array.from({ length: maxBranches }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "Location" : "Locations"}
                </option>
              ))}
            </select>
          </div>
          {branchCount > 1 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {Array.from({ length: branchCount }, (_, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={branchNames[idx] ?? `Branch ${idx + 1}`}
                  onChange={(e) => {
                    const next = [...branchNames];
                    next[idx] = e.target.value;
                    onChange({ branchNames: next });
                  }}
                  placeholder={`Branch ${idx + 1} name`}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800"
                />
              ))}
            </div>
          )}
        </div>
      )}

      {showGoogleReview && (
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">
            Google Maps / Review Link <span className="font-normal text-slate-400">(optional · powers Day+1 5★ boost)</span>
          </span>
          <input
            type="url"
            value={googleReviewUrl}
            onChange={(e) => onChange({ googleReviewUrl: e.target.value })}
            placeholder="https://g.page/r/... or https://maps.google.com/..."
            className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          />
        </label>
      )}

      <div className="flex items-center justify-between pt-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            ← Change Plan
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
        >
          {busy ? "Creating Workspace…" : "Save & Continue →"}
        </button>
      </div>
    </form>
  );
}
