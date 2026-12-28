"use client";

import { useState } from "react";
import { Building2, CheckCircle2, Mail, MapPin, Phone, Stethoscope } from "lucide-react";
import {
  ONBOARDING_PLAN_CARDS,
  planSupportsGoogleReviewOrGeo,
  sanitizeHttpsLocationUrl,
  type OnboardingBranchDraft,
} from "@/lib/onboarding/plan-steps";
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
  clinicEmail = "",
  clinicMode,
  branchCount,
  branches,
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
  clinicEmail?: string;
  clinicMode: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
  branchCount: number;
  branches: OnboardingBranchDraft[];
  onChange: (patch: {
    clinicName?: string;
    businessCategory?: string;
    primaryPhone?: string;
    clinicEmail?: string;
    clinicMode?: "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre";
    branchCount?: number;
    branches?: OnboardingBranchDraft[];
  }) => void;
  onSubmit: () => void;
  onBack?: () => void;
  busy: boolean;
}) {
  const planCard = ONBOARDING_PLAN_CARDS.find((p) => p.id === planId);
  const maxBranches = Math.max(1, Math.min(25, planCard?.maxBranches ?? 1));
  const showGoogleReview = planSupportsGoogleReviewOrGeo(planId, includeGeoAddon);

  const [activeBranchIdx, setActiveBranchIdx] = useState(0);
  const [validationError, setValidationError] = useState("");

  const visibleBranches: OnboardingBranchDraft[] = Array.from({ length: branchCount }, (_, idx) => {
    const existing = branches[idx];
    const defaultName = idx === 0 ? "Clinic 1" : `Branch ${idx + 1}`;
    return {
      name: existing?.name ?? defaultName,
      addressLine1: existing?.addressLine1 ?? "",
      city: existing?.city ?? "",
      state: existing?.state ?? "",
      postalCode: existing?.postalCode ?? "",
      phone: existing?.phone ?? "",
      deskEmail: existing?.deskEmail ?? "",
      googleReviewUrl: existing?.googleReviewUrl ?? "",
    };
  });

  const safeIdx = Math.min(activeBranchIdx, Math.max(0, visibleBranches.length - 1));
  const activeBranch = visibleBranches[safeIdx];
  const activeLabel = (activeBranch.name || "").trim() || (safeIdx === 0 ? "Branch 1" : `Branch ${safeIdx + 1}`);

  function handleBranchCountChange(nextCount: number) {
    const clamped = Math.max(1, Math.min(maxBranches, nextCount));
    const updated = [...visibleBranches];
    while (updated.length < clamped) {
      updated.push({
        name: `Branch ${updated.length + 1}`,
        addressLine1: "",
        city: "",
        state: "",
        postalCode: "",
        phone: "",
        deskEmail: "",
        googleReviewUrl: "",
      });
    }
    const sliced = updated.slice(0, clamped);
    if (safeIdx >= sliced.length) setActiveBranchIdx(Math.max(0, sliced.length - 1));
    setValidationError("");
    onChange({ branchCount: clamped, branches: sliced });
  }

  function updateBranch(idx: number, patch: Partial<OnboardingBranchDraft>) {
    setValidationError("");
    const next = visibleBranches.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    onChange({ branches: next });
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setValidationError("");

    const seenNames = new Set<string>();
    for (let idx = 0; idx < visibleBranches.length; idx++) {
      const b = visibleBranches[idx];
      const bName = b.name.trim();
      const bLabel = bName || `Branch ${idx + 1}`;

      if (bName.length < 2) {
        setActiveBranchIdx(idx);
        setValidationError(`Enter a branch / chamber name for Branch ${idx + 1}.`);
        return;
      }
      if (seenNames.has(bName.toLowerCase())) {
        setActiveBranchIdx(idx);
        setValidationError(`Each branch under ${clinicName || "your clinic"} needs a unique branch label (e.g. "Salt Lake", "Ranikuthi").`);
        return;
      }
      seenNames.add(bName.toLowerCase());

      if (b.addressLine1.trim().length < 2 || b.city.trim().length < 2) {
        setActiveBranchIdx(idx);
        setValidationError(`Enter street address and city for ${bLabel} so patient confirmations and Google reviews route accurately.`);
        return;
      }

      if (visibleBranches.length > 1) {
        const branchPhoneDigits = String(b.phone || "").replace(/\D/g, "");
        if (branchPhoneDigits.length < 10) {
          setActiveBranchIdx(idx);
          setValidationError(`Enter a valid 10-digit branch phone / voice forwarding number for ${bLabel}.`);
          return;
        }
        const branchEmail = String(b.deskEmail || "").trim();
        if (!branchEmail.includes("@") || !branchEmail.includes(".")) {
          setActiveBranchIdx(idx);
          setValidationError(`Enter a dedicated desk email ID for ${bLabel} so booking alerts are clearly separated per branch.`);
          return;
        }
      }

      const rawUrl = (b.googleReviewUrl || "").trim();
      if (rawUrl && !sanitizeHttpsLocationUrl(rawUrl)) {
        setActiveBranchIdx(idx);
        setValidationError(`Google Maps / Review Link for ${bLabel} must start with https:// (e.g. https://g.page/r/... or leave blank).`);
        return;
      }
    }

    onSubmit();
  }

  const configuredCount = visibleBranches.filter(
    (b) => b.name.trim().length >= 2 && b.addressLine1.trim().length >= 2 && b.city.trim().length >= 2
  ).length;

  return (
    <form onSubmit={handleFormSubmit} className="space-y-3.5">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Clinic Identity
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Tell us about your clinic or hospital
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Everything—Maya&apos;s greeting, branch addresses, booking links &amp; Google reviews—uses these details automatically.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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
              placeholder="e.g. Hope Clinic"
              className="h-9 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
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
              className="h-9 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
            />
          </div>
        </label>

        <label className="block sm:col-span-2">
          <span className="text-xs font-semibold text-slate-700">Clinic / Accounts Notification Email *</span>
          <div className="relative mt-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              value={clinicEmail}
              onChange={(e) => onChange({ clinicEmail: e.target.value })}
              placeholder="desk@yourclinic.com (booking & payment alerts)"
              className="h-9 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Category</span>
          <select
            value={businessCategory}
            onChange={(e) => onChange({ businessCategory: e.target.value })}
            className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/15"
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
              className={`rounded-xl border p-2 text-left transition cursor-pointer ${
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

      {/* Multi-Branch Picker + Per-Branch Address & Scoped Google Location */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <MapPin className="size-3.5 text-[#0F766E]" />
            {maxBranches > 1 ? "Branches, Addresses & Google Locations" : "Clinic Address & Google Location"}
          </span>
          {maxBranches > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold text-slate-500">
                {configuredCount}/{visibleBranches.length} ready
              </span>
              <select
                value={branchCount}
                onChange={(e) => handleBranchCountChange(Number(e.target.value))}
                className="h-7 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
              >
                {Array.from({ length: maxBranches }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "Location" : "Locations"}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Clickable Branch Selector Tabs */}
        {visibleBranches.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {visibleBranches.map((b, idx) => {
              const isSelected = idx === safeIdx;
              const isMulti = visibleBranches.length > 1;
              const phoneDigits = String(b.phone || "").replace(/\D/g, "");
              const emailVal = String(b.deskEmail || "").trim();
              const isFilled =
                b.addressLine1.trim().length >= 2 &&
                b.city.trim().length >= 2 &&
                (!isMulti || (phoneDigits.length >= 10 && emailVal.includes("@") && emailVal.includes(".")));
              const label = b.name.trim() || `Branch ${idx + 1}`;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActiveBranchIdx(idx);
                    setValidationError("");
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? "border-[#2E37A4] bg-[#2E37A4] text-white shadow-xs"
                      : isFilled
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
                  }`}
                >
                  <span>Branch {idx + 1}: {label}</span>
                  {isFilled && <CheckCircle2 className={`size-3 ${isSelected ? "text-emerald-300" : "text-emerald-600"}`} />}
                </button>
              );
            })}
          </div>
        )}

        {/* Active Branch Fields (Branch Name + Address for Branch N + Scoped Google Maps/Review URL) */}
        <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-700">
                Branch {safeIdx + 1} Label *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={activeBranch.name}
                onChange={(e) => updateBranch(safeIdx, { name: e.target.value })}
                placeholder={`e.g. ${safeIdx === 0 ? "Salt Lake / Chamber 1" : `Branch ${safeIdx + 1}`}`}
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-700">
                Address for {activeLabel} *
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={activeBranch.addressLine1}
                onChange={(e) => updateBranch(safeIdx, { addressLine1: e.target.value })}
                placeholder={`Street, building, landmark for ${activeLabel}`}
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </label>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-700">City *</span>
              <input
                type="text"
                required
                minLength={2}
                value={activeBranch.city}
                onChange={(e) => updateBranch(safeIdx, { city: e.target.value })}
                placeholder="e.g. Kolkata"
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">State</span>
              <input
                type="text"
                value={activeBranch.state || ""}
                onChange={(e) => updateBranch(safeIdx, { state: e.target.value })}
                placeholder="e.g. West Bengal"
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-600">PIN Code</span>
              <input
                type="text"
                value={activeBranch.postalCode || ""}
                onChange={(e) => updateBranch(safeIdx, { postalCode: e.target.value })}
                placeholder="e.g. 700091"
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
              />
            </label>
          </div>

          {(maxBranches > 1 || visibleBranches.length > 1) && (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">
                  {activeLabel} Phone / Voice Forwarding {visibleBranches.length > 1 ? "*" : <span className="font-normal text-slate-400">(optional)</span>}
                </span>
                <input
                  type="tel"
                  required={visibleBranches.length > 1}
                  value={activeBranch.phone || ""}
                  onChange={(e) => updateBranch(safeIdx, { phone: e.target.value })}
                  placeholder={`e.g. 9830012345 (routes AI calls to ${activeLabel})`}
                  className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-700">
                  {activeLabel} Desk Email {visibleBranches.length > 1 ? "*" : <span className="font-normal text-slate-400">(optional)</span>}
                </span>
                <input
                  type="email"
                  required={visibleBranches.length > 1}
                  value={activeBranch.deskEmail || ""}
                  onChange={(e) => updateBranch(safeIdx, { deskEmail: e.target.value })}
                  placeholder={`e.g. ${activeLabel.toLowerCase().replace(/[^a-z0-9]+/g, "")}@yourhospital.com`}
                  className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                />
              </label>
            </div>
          )}

          {showGoogleReview && (
            <label className="block pt-0.5">
              <span className="text-[11px] font-semibold text-[#0F766E]">
                Google Maps / Review Link for {activeLabel}{" "}
                <span className="font-normal text-slate-400">(optional · activates 5★ reviews for this branch)</span>
              </span>
              <input
                type="text"
                value={activeBranch.googleReviewUrl || ""}
                onChange={(e) => updateBranch(safeIdx, { googleReviewUrl: e.target.value })}
                placeholder={`https://g.page/r/... or https://maps.google.com/... for ${activeLabel}`}
                className="mt-0.5 h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-[#2E37A4] focus:outline-none"
              />
            </label>
          )}
        </div>
      </div>

      {validationError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {validationError}
        </p>
      )}

      <div className="flex items-center justify-between pt-1">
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
