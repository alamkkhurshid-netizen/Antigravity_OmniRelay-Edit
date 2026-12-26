"use client";

import { FormEvent, useState, useEffect } from "react";
import { ArrowRight, Building2, CheckCircle2, Lock, MapPin, ShieldAlert, Sparkles, Stethoscope } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { TierSelectionStep } from "./tier-selection-step";

const categories = [
  ["Healthcare", "Doctors, clinics, polyclinics, diagnostics", true],
  ["Restaurants & hospitality", "Restaurants, cafés, hotels", false],
  ["Coaching & education", "Coaching, tuition, training", false],
  ["Beauty & wellness", "Salons, spas, fitness", false],
  ["Professional services", "Consulting, legal, finance", false],
  ["Real estate", "Brokers, builders, property teams", false],
  ["Automotive services", "Garages, dealers, service centres", false],
  ["Retail & e-commerce", "Stores, D2C and online retail", false],
  ["Home services", "Repairs, cleaning, field services", false],
  ["Other", "Custom business model", false],
] as const;

function getDraftField(field: "name" | "primaryDoctorName" | "locations" | "clinicMode", fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    const saved = localStorage.getItem("omnirelay_onboarding_draft");
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    return parsed[field] || fallback;
  } catch {
    return fallback;
  }
}

export function OnboardingForm({
  initialDocCode = "",
  initialPlan = "",
  initialGeo = "",
  initialBranches = "",
  initialTrial = "",
}: {
  initialDocCode?: string;
  initialPlan?: string;
  initialGeo?: string;
  initialBranches?: string;
  initialTrial?: string;
}) {
  const [mode, setMode] = useState<"clinic" | "claim_doc">(initialDocCode ? "claim_doc" : "clinic");
  const [step, setStep] = useState(1);
  const [tier, setTier] = useState<"standard" | "premium">("standard");

  const [category, setCategory] = useState("Healthcare");
  const [name, setName] = useState(() => getDraftField("name", ""));
  const [locations, setLocations] = useState(() => getDraftField("locations", "1"));
  const [clinicMode, setClinicMode] = useState(() => getDraftField("clinicMode", "solo_practitioner"));
  const [primaryDoctorName, setPrimaryDoctorName] = useState(() => getDraftField("primaryDoctorName", ""));
  const [isPracticingDoctor, setIsPracticingDoctor] = useState(true);
  const [doctorSpecialty, setDoctorSpecialty] = useState("General Medicine");
  const [doctorPhone, setDoctorPhone] = useState("");

  // Claim DOC-ID states
  const [claimDocCode, setClaimDocCode] = useState(initialDocCode);
  const [claimLookup, setClaimLookup] = useState<{
    doctor: { doc_code: string; full_name: string; specialty?: string; claim_status?: string; masked_phone?: string | null; masked_email?: string | null; direct_match?: boolean; requires_phone_confirm?: boolean; already_yours?: boolean };
    linked_clinics: Array<{ link_id: string; organization_id: string; clinic_name: string; cln_code?: string | null; role: string; status: string }>;
  } | null>(null);
  const [claimConfirmPhone, setClaimConfirmPhone] = useState("");
  const [claimOtp, setClaimOtp] = useState("");
  const [claimSuccess, setClaimSuccess] = useState<{ doc_code: string; full_name: string; linked_clinics: Array<{ clinic_name: string; cln_code?: string | null }> } | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  
  // Double-confirmation gate states
  const [confirmHealthcare, setConfirmHealthcare] = useState(false);
  const [confirmSingleProfile, setConfirmSingleProfile] = useState(false);

  const [waitlistNotice, setWaitlistNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("omnirelay_onboarding_draft", JSON.stringify({
        name,
        primaryDoctorName,
        locations,
        clinicMode,
      }));
    } catch {
      // Ignore localStorage errors
    }
  }, [name, primaryDoctorName, locations, clinicMode]);

  function handleCategoryClick(catName: string, isAvailable: boolean) {
    if (!isAvailable) {
      setWaitlistNotice(`"${catName}" is currently in private waitlist.`);
      return;
    }
    setWaitlistNotice("");
    setCategory(catName);
  }

  function handleNext(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (category !== "Healthcare") {
      setError("Only Clinic & Healthcare practices are permitted.");
      return;
    }

    if (!confirmHealthcare || !confirmSingleProfile) {
      setError("Please confirm both required safeguards below to verify your clinic practice.");
      return;
    }

    if (primaryDoctorName.trim().length < 2) {
      setError("Enter the first doctor’s full name. Patients will see this name when they book.");
      return;
    }

    setStep(2);
  }

  async function finalizeOnboarding(selectedTier: "standard" | "premium") {
    setTier(selectedTier);
    setBusy(true);
    setError("");

    const supabase = createClient();
    const locationCount = locations === "5+" ? 5 : Number(locations);
    const { error: insertError } = await supabase.rpc("complete_workspace_onboarding", {
      p_business_name: name.trim(),
      p_business_category: "Healthcare",
      p_location_count: locationCount,
      p_timezone: "Asia/Kolkata",
      p_clinic_mode: clinicMode,
      p_primary_provider_name: primaryDoctorName.trim(),
      p_subscription_tier: selectedTier,
      p_is_practicing_doctor: isPracticingDoctor,
      p_doctor_specialty: doctorSpecialty.trim() || "General Medicine",
      p_doctor_phone: doctorPhone.trim() || null,
    });

    if (insertError) {
      setError(insertError.message);
      setBusy(false);
      setStep(1); // Go back if it fails
      return;
    }

    const chosenPlan = initialPlan.trim();
    const targetTrialPlan = chosenPlan || (selectedTier === "premium" ? "pro_growth" : "starter");
    await fetch("/api/onboarding/trial-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ planId: targetTrialPlan }),
    }).catch(() => {});

    try {
      localStorage.removeItem("omnirelay_onboarding_draft");
    } catch {}

    if (chosenPlan && chosenPlan !== "free" && initialTrial !== "7d") {
      const billingParams = new URLSearchParams({ plan: chosenPlan });
      if (initialGeo) billingParams.set("geo", initialGeo);
      if (initialBranches) billingParams.set("branches", initialBranches);
      window.location.assign(`/app/billing?${billingParams.toString()}`);
      return;
    }

    window.location.assign("/app");
  }

  const isFormReady = Boolean(
    name.trim().length >= 2 &&
    (category !== "Healthcare" || (primaryDoctorName.trim().length >= 2 && confirmHealthcare && confirmSingleProfile))
  );

  async function startSandbox(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInAnonymously();
    if (authError) {
      setError("Failed to initialize sandbox session.");
      setBusy(false);
      return;
    }

    const res = await fetch("/api/sandbox/provision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category })
    });

    if (!res.ok) {
      setError("Failed to provision sandbox data.");
      setBusy(false);
      return;
    }

    window.location.assign("/app/action-centre");
  }

  if (step === 2) {
    return (
      <TierSelectionStep
        busy={busy}
        tier={tier}
        error={error}
        onSelectTier={finalizeOnboarding}
        onBack={() => setStep(1)}
      />
    );
  }

  return (
    <form className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10 relative overflow-hidden" onSubmit={handleNext}>
      {/* Subtle top accent */}
      <div className="absolute top-0 inset-x-0 h-1 bg-[#18bfc5]" />
      
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <span className="text-[10px] font-bold tracking-widest text-[#087fb9] uppercase">WORKSPACE FOUNDATION</span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode("clinic")}
            className={`px-3 py-1.5 rounded-lg transition ${
              mode === "clinic" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create Clinic (CLN-ID)
          </button>
          <button
            type="button"
            onClick={() => setMode("claim_doc")}
            className={`px-3 py-1.5 rounded-lg transition ${
              mode === "claim_doc" ? "bg-[#071426] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            I have a Doctor ID
          </button>
        </div>
      </div>

      {mode === "claim_doc" ? (
        <div className="space-y-5">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Claim your Synthycon Doctor ID
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Enter your <code className="font-mono font-bold text-[#087fb9]">DOC-XXXXXX</code> ID to link all clinics &amp; hospitals that already added your OPD schedule.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={claimDocCode}
              onChange={(e) => {
                setClaimDocCode(e.target.value.toUpperCase());
                setClaimLookup(null);
              }}
              placeholder="DOC-XXXXXX"
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-mono uppercase outline-none focus:border-[#18bfc5]"
            />
            <button
              type="button"
              disabled={claimBusy || !claimDocCode.trim()}
              onClick={async () => {
                setClaimBusy(true);
                setError("");
                try {
                  const res = await fetch("/api/network/claim", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "lookup", doc_code: claimDocCode.trim() }),
                  });
                  const json = await res.json();
                  if (!res.ok) setError(json.error || "Doctor ID not found.");
                  else setClaimLookup(json);
                } finally {
                  setClaimBusy(false);
                }
              }}
              className="px-5 rounded-xl bg-[#071426] hover:bg-[#0B2A4A] text-white text-xs font-bold disabled:opacity-50"
            >
              {claimBusy ? "Checking…" : "Find My Clinics"}
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {claimLookup && !claimSuccess && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-slate-900">{claimLookup.doctor.full_name}</div>
                  <div className="text-xs text-slate-500">
                    {claimLookup.doctor.specialty || "Consultant"} · <span className="font-mono">{claimLookup.doctor.doc_code}</span>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                  {claimLookup.linked_clinics.length} linked clinic{claimLookup.linked_clinics.length === 1 ? "" : "s"}
                </span>
              </div>

              {claimLookup.linked_clinics.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Clinics &amp; Hospitals Waiting for You</div>
                  {claimLookup.linked_clinics.map((c) => (
                    <div key={c.link_id} className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{c.clinic_name}</span>
                      <span className="font-mono text-[11px] text-slate-500">{c.cln_code || c.role}</span>
                    </div>
                  ))}
                </div>
              )}

              {claimLookup.doctor.requires_phone_confirm && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Confirm registered phone ({claimLookup.doctor.masked_phone || "10 digits"})
                  </label>
                  <input
                    type="tel"
                    value={claimConfirmPhone}
                    onChange={(e) => setClaimConfirmPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                  />
                </div>
              )}

              {claimLookup.doctor.masked_email && !claimLookup.doctor.direct_match && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={claimOtp}
                    onChange={(e) => setClaimOtp(e.target.value)}
                    placeholder="Optional 6-digit email OTP"
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/network/claim", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "request_otp", doc_code: claimLookup.doctor.doc_code }),
                      });
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-slate-700"
                  >
                    Email OTP
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={claimBusy}
                onClick={async () => {
                  setClaimBusy(true);
                  setError("");
                  try {
                    const res = await fetch("/api/network/claim", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "claim",
                        doc_code: claimLookup.doctor.doc_code,
                        confirm_phone: claimConfirmPhone,
                        otp_code: claimOtp,
                      }),
                    });
                    const json = await res.json();
                    if (!res.ok) setError(json.error || "Unable to verify Doctor ID.");
                    else setClaimSuccess({ doc_code: json.doctor.doc_code, full_name: json.doctor.full_name, linked_clinics: json.linked_clinics ?? [] });
                  } finally {
                    setClaimBusy(false);
                  }
                }}
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {claimBusy ? "Activating…" : `Claim ${claimLookup.doctor.doc_code} & Sync Clinics`}
              </button>
            </div>
          )}

          {claimSuccess && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-4">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <CheckCircle2 className="size-5" /> {claimSuccess.doc_code} Claimed &amp; Synced!
              </div>
              <p className="text-xs text-emerald-900">
                Welcome, Dr. {claimSuccess.full_name}. Your {claimSuccess.linked_clinics.length} linked clinic(s) are now active on your account.
              </p>
              <div className="flex flex-wrap gap-2">
                {claimSuccess.linked_clinics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      window.location.href = "/app/my-chambers";
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#071426] text-white text-xs font-bold"
                  >
                    Enter My Chambers
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPrimaryDoctorName(claimSuccess.full_name);
                    setMode("clinic");
                  }}
                  className="px-4 py-2.5 rounded-xl border border-emerald-600 bg-white text-emerald-800 text-xs font-bold"
                >
                  + Also Create My Own Clinic (CLN-ID)
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
      <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <span className="text-[10px] font-bold tracking-widest text-[#087fb9] uppercase">NEW CLINIC SETUP</span>
        {category === "Healthcare" && (
        <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold tracking-wider text-emerald-700 border border-emerald-200 shadow-sm">
          <Stethoscope className="size-3.5" /> CLINIC & HEALTHCARE ONLY
        </span>
        )}
        {category === "Retail & e-commerce" && (
        <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-bold tracking-wider text-indigo-700 border border-indigo-200 shadow-sm">
          <Sparkles className="size-3.5" /> RETAIL MODULE UNLOCKED
        </span>
        )}
      </div>
      
      <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
        {category === "Healthcare" ? "Register your clinic practice" : "Set up your retail business"}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-slate-500">
        {category === "Healthcare" 
          ? "This CRM is purpose-built for medical clinics, doctor OPDs, and healthcare practices. Your account will be permanently configured for clinical operations."
          : "Your account will be configured with retail-focused automation, inventory tracking, and meta commerce integrations."}
      </p>

      {/* Business Name */}
      <label className="mt-8 grid gap-2 text-sm font-semibold text-slate-700">
        {category === "Healthcare" ? "Clinic or hospital name" : "Store or business name"}
        <span className="relative mt-1">
          <Building2 className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <input
            className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm outline-none transition-all focus:border-[#18bfc5] focus:ring-4 focus:ring-[#18bfc5]/10 text-slate-900 placeholder:text-slate-400"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Dr. Sen Polyclinic & Diagnostics"
            required
          />
        </span>
      </label>

      {/* Business Category Selection with Healthcare Lock */}
      <fieldset className="mt-8">
        <div className="flex items-center justify-between mb-3">
          <legend className="text-sm font-semibold text-slate-700">Operating vertical</legend>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#087fb9]">Active Module</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {categories.map(([catName, desc, isAvailable]) => (
            <button
              type="button"
              className={`group rounded-xl border p-4 text-left transition-all relative overflow-hidden ${
                category === catName
                  ? "border-[#18bfc5] bg-[#18bfc5]/5 shadow-[inset_4px_0_0_0_#18bfc5]"
                  : "border-slate-200 bg-white hover:border-[#18bfc5]/50 hover:bg-slate-50"
              }`}
              onClick={() => handleCategoryClick(catName, isAvailable)}
              key={catName}
            >
              <div className="flex items-center justify-between mb-1">
                <b className={`block text-sm font-semibold transition-colors ${category === catName ? "text-[#087fb9]" : "text-slate-700 group-hover:text-slate-900"}`}>{catName}</b>
                {!isAvailable && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded shadow-sm">
                    Waitlist
                  </span>
                )}
                {isAvailable && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded shadow-sm">
                    Active CRM
                  </span>
                )}
              </div>
              <span className={`block text-xs leading-relaxed transition-colors ${category === catName ? "text-[#087fb9]/80" : "text-slate-500"}`}>{desc}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {waitlistNotice && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 flex items-start gap-3 shadow-sm">
          <ShieldAlert className="size-5 shrink-0 text-amber-600" />
          <span className="leading-relaxed font-medium">{waitlistNotice}</span>
        </div>
      )}

      {/* Chambers & Locations */}
      <label className="mt-8 grid gap-2 text-sm font-semibold text-slate-700">
        {category === "Healthcare" ? "Consultation chambers or locations" : "Retail stores or warehouses"}
        <span className="relative mt-1">
          <MapPin className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400" />
          <select
            className="min-h-[52px] w-full appearance-none rounded-xl border border-slate-200 bg-white py-3 pl-12 pr-4 text-sm outline-none transition-all focus:border-[#18bfc5] focus:ring-4 focus:ring-[#18bfc5]/10 text-slate-900"
            value={locations}
            onChange={(e) => setLocations(e.target.value)}
            required
          >
            {["1", "2", "3", "4", "5+"].map((x) => (
              <option key={x} value={x}>
                {x} {x === "1" ? "Chamber" : "Chambers"}
              </option>
            ))}
          </select>
          {/* Custom dropdown arrow */}
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-500">
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
          </div>
        </span>
      </label>

      {/* Doctor Setup */}
      {category === "Healthcare" && (
      <fieldset className="mt-8 grid gap-5 rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
        <legend className="px-2 text-sm font-bold tracking-wider text-[#087fb9] uppercase flex items-center gap-2 -ml-2">
          <Sparkles className="size-4 text-[#18bfc5]" /> Doctor & OPD Setup
        </legend>
        <div className="grid gap-5 sm:grid-cols-2 mt-2">
          <label className="grid gap-2 text-sm font-semibold text-slate-700">
            Clinic operating model
            <select
              className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none transition-all focus:border-[#18bfc5] focus:ring-4 focus:ring-[#18bfc5]/10 text-slate-900"
              value={clinicMode}
              onChange={(e) => setClinicMode(e.target.value)}
            >
              <option value="solo_practitioner">Single-doctor clinic</option>
              <option value="multi_doctor_clinic">Multi-doctor clinic / polyclinic</option>
              <option value="diagnostic_centre">Diagnostic centre</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold text-slate-700">
            {clinicMode === "multi_doctor_clinic" ? "Lead physician / First doctor" : "Doctor’s full name"}
            <input
              className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none transition-all focus:border-[#18bfc5] focus:ring-4 focus:ring-[#18bfc5]/10 text-slate-900 placeholder:text-slate-400"
              value={primaryDoctorName}
              onChange={(e) => setPrimaryDoctorName(e.target.value)}
              placeholder="e.g. Dr. Khurshid Alam"
              required={category === "Healthcare"}
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 pt-2">
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Primary specialty
            <input
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
              value={doctorSpecialty}
              onChange={(e) => setDoctorSpecialty(e.target.value)}
              placeholder="e.g. General Medicine, Dental"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Doctor WhatsApp / Mobile (for DOC-ID sync)
            <input
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
              value={doctorPhone}
              onChange={(e) => setDoctorPhone(e.target.value)}
              placeholder="+91..."
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={isPracticingDoctor}
            onChange={(e) => setIsPracticingDoctor(e.target.checked)}
            className="size-4 accent-[#087fb9]"
          />
          I am this practicing doctor (auto-assign &amp; link my personal DOC-ID with my CLN-ID)
        </label>
        <p className="text-xs leading-relaxed text-slate-500 border-t border-slate-200 pt-4 mt-2">
          This is the patient-facing medical booking identity. You can add additional doctors, visiting consultants, and OPD timings once inside.
        </p>
      </fieldset>
      )}

      {category === "Retail & e-commerce" && (
      <fieldset className="mt-8 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm">
        <legend className="px-2 text-sm font-bold tracking-wider text-[#087fb9] uppercase flex items-center gap-2 -ml-2">
          <Sparkles className="size-4 text-[#18bfc5]" /> Retail & E-commerce Setup
        </legend>
        <p className="text-xs leading-relaxed text-slate-500 mt-2">
          This is the customer-facing business identity. You can configure your Meta Commerce Catalog and product tiers directly in the dashboard after completing onboarding.
        </p>
      </fieldset>
      )}

      {/* MANDATORY DOUBLE-CONFIRMATION GATE */}
      {category === "Healthcare" && (
      <div className="mt-8 rounded-2xl border border-[#18bfc5]/30 bg-[#18bfc5]/5 p-6 shadow-sm">
        <div className="flex items-center gap-2 text-[10px] font-bold tracking-widest text-[#087fb9] uppercase">
          <Lock className="size-4 text-[#18bfc5]" />
          <span>DOUBLE-CONFIRMATION & PERMANENT PROFILE LOCK</span>
        </div>
        <p className="mt-3 text-xs text-slate-600 leading-relaxed font-medium">
          To maintain medical record integrity and regulatory compliance, every account on this platform is strictly bound to a single clinical organization.
        </p>

        <div className="mt-5 space-y-4">
          <label className="flex items-start gap-4 cursor-pointer select-none group">
            <div className="relative flex items-center justify-center mt-0.5">
              <input
                type="checkbox"
                className="peer size-5 cursor-pointer appearance-none rounded border-2 border-slate-300 bg-white transition-all checked:border-[#18bfc5] checked:bg-[#18bfc5]"
                checked={confirmHealthcare}
                onChange={(e) => setConfirmHealthcare(e.target.checked)}
              />
              <CheckCircle2 className="pointer-events-none absolute size-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100" strokeWidth={4} />
            </div>
            <span className="text-sm font-medium text-slate-700 leading-relaxed group-hover:text-slate-900 transition-colors">
              I confirm this workspace is exclusively for a licensed clinic, hospital, doctor practice, or diagnostic centre.
            </span>
          </label>

          <label className="flex items-start gap-4 cursor-pointer select-none group">
            <div className="relative flex items-center justify-center mt-0.5">
              <input
                type="checkbox"
                className="peer size-5 cursor-pointer appearance-none rounded border-2 border-slate-300 bg-white transition-all checked:border-[#18bfc5] checked:bg-[#18bfc5]"
                checked={confirmSingleProfile}
                onChange={(e) => setConfirmSingleProfile(e.target.checked)}
              />
              <CheckCircle2 className="pointer-events-none absolute size-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100" strokeWidth={4} />
            </div>
            <span className="text-sm font-medium text-slate-700 leading-relaxed group-hover:text-slate-900 transition-colors">
              I understand that my login email is permanently locked to this single clinic profile and cannot create or switch to other business profiles.
            </span>
          </label>
        </div>
      </div>
      )}

      <div className="mt-10 flex flex-col gap-4 sm:flex-row border-t border-slate-100 pt-8">
        <button
          type="submit"
          className={`inline-flex min-h-[52px] flex-1 items-center justify-center gap-3 rounded-xl px-6 text-sm font-semibold text-white transition-all shadow-[0_4px_14px_rgba(8,127,185,0.2)] ${
            isFormReady && !busy
              ? "bg-gradient-to-r from-[#087fb9] to-[#18bfc5] hover:opacity-90 hover:shadow-[0_6px_20px_rgba(8,127,185,0.3)] hover:-translate-y-0.5 cursor-pointer"
              : "bg-slate-300 cursor-not-allowed opacity-70 shadow-none"
          }`}
          disabled={!isFormReady || busy}
        >
          {category === "Healthcare" ? "Next: Choose Plan" : "Next: Choose Plan"} <ArrowRight className="size-4" />
        </button>

        <button
          type="button"
          onClick={startSandbox}
          className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
        >
          <Sparkles className="size-4 text-[#18bfc5]" />
          Experience the Sandbox (Demo)
        </button>
      </div>

      {error && (
        <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm font-medium text-red-800 border border-red-100" role="status">
          {error}
        </p>
      )}
      </>
      )}
    </form>
  );
}
