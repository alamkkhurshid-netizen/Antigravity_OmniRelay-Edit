"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

const SynthyconGuide = dynamic(
  () => import("../omni-relay-guide").then((m) => m.SynthyconGuide),
  { ssr: false }
);
import { createClient } from "@/lib/supabase/client";
import { normalizePlanId, type SubscriptionPlanId } from "@/lib/billing/subscription";
import {
  computeNextResumeStep,
  getOnboardingStepsForPlan,
  normalizeBranchDrafts,
  type OnboardingBillingChoice,
  type OnboardingBranchDraft,
  type OnboardingStatePayload,
  type OnboardingStepId,
} from "@/lib/onboarding/plan-steps";
import { LiveClinicSuiteCard } from "./LiveClinicSuiteCard";
import { PlanStep } from "./steps/PlanStep";
import { IdentityStep } from "./steps/IdentityStep";
import { DoctorsStep } from "./steps/DoctorsStep";
import { PaymentsStep } from "./steps/PaymentsStep";
import { VoiceStep } from "./steps/VoiceStep";
import { WhatsappStep } from "./steps/WhatsappStep";
import { ActivationStep } from "./steps/ActivationStep";

export interface FloatingOnboardingModalProps {
  mode: "standalone" | "resume_overlay";
  organizationId?: string | null;
  initialState?: OnboardingStatePayload | null;
  initialPlan?: string;
  initialBillingChoice?: OnboardingBillingChoice;
  initialGeo?: boolean;
  initialBranches?: number;
  planPreselected?: boolean;
  initialDoctorCount?: number;
  initialPaymentSummary?: string | null;
  initialWhatsappConnected?: boolean;
  initialWhatsappStatus?: string;
  initialWhatsappDisplayAddress?: string | null;
  initialWhatsappPhoneNumberId?: string | null;
  initialWhatsappLastError?: string | null;
  metaAppId?: string;
  metaConfigId?: string;
  assignedVirtualNumber?: string | null;
  docCode?: string;
  returnSubscriptionId?: string;
  onCloseOverlay?: () => void;
}

export function FloatingOnboardingModal({
  mode,
  organizationId: initialOrgId = null,
  initialState,
  initialPlan,
  initialBillingChoice = "trial_7d",
  initialGeo = false,
  initialBranches = 1,
  planPreselected = false,
  initialDoctorCount = 0,
  initialPaymentSummary = null,
  initialWhatsappConnected = false,
  initialWhatsappStatus,
  initialWhatsappDisplayAddress = null,
  initialWhatsappPhoneNumberId = null,
  initialWhatsappLastError = null,
  metaAppId = "",
  metaConfigId = "",
  assignedVirtualNumber = null,
  docCode = "",
  returnSubscriptionId = "",
  onCloseOverlay,
}: FloatingOnboardingModalProps) {
  const router = useRouter();
  const [orgId, setOrgId] = useState<string | null>(initialOrgId);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>(
    normalizePlanId(initialState?.selected_plan || initialPlan || "pro_growth")
  );
  const [billingChoice, setBillingChoice] = useState<OnboardingBillingChoice>(
    initialState?.billing_mode || initialBillingChoice
  );
  const [includeGeoAddon, setIncludeGeoAddon] = useState<boolean>(
    Boolean(initialState?.include_geo_addon ?? initialGeo)
  );
  const [branchCount, setBranchCount] = useState<number>(
    Math.max(1, Number(initialState?.branch_count ?? initialBranches ?? 1))
  );
  const [planWasPreselected] = useState<boolean>(
    Boolean(initialState?.plan_preselected ?? planPreselected)
  );

  // Draft data synced to LiveClinicSuiteCard & Postgres
  const [clinicName, setClinicName] = useState(initialState?.draft_clinic?.clinicName || "");
  const [businessCategory, setBusinessCategory] = useState(
    initialState?.draft_clinic?.businessCategory || "Healthcare"
  );
  const [primaryPhone, setPrimaryPhone] = useState(initialState?.draft_clinic?.primaryPhone || "");
  const [clinicEmail, setClinicEmail] = useState(initialState?.draft_clinic?.clinicEmail || "");
  const [clinicMode, setClinicMode] = useState<"solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre">(
    initialState?.draft_clinic?.clinicMode || "multi_doctor_clinic"
  );
  const [branches, setBranches] = useState<OnboardingBranchDraft[]>(() =>
    normalizeBranchDrafts({
      count: Math.max(1, Number(initialState?.branch_count ?? initialBranches ?? 1)),
      branches: initialState?.draft_clinic?.branches,
      branchNames: initialState?.draft_clinic?.branchNames,
      fallbackGoogleReviewUrl: initialState?.draft_clinic?.googleReviewUrl,
    })
  );
  const branchNames = useMemo(() => branches.map((b) => b.name), [branches]);
  const googleReviewUrl = branches[0]?.googleReviewUrl || "";

  const [doctorCount, setDoctorCount] = useState<number>(initialDoctorCount);
  const [paymentSummary, setPaymentSummary] = useState<string>(initialPaymentSummary || "");
  const [whatsappConnected, setWhatsappConnected] = useState<boolean>(initialWhatsappConnected);
  const [whatsappSkipped, setWhatsappSkipped] = useState<boolean>(
    Boolean(initialState?.skipped_steps?.includes("whatsapp"))
  );
  const [draftVoice, setDraftVoice] = useState(initialState?.draft_voice);
  const [voiceReady, setVoiceReady] = useState<boolean>(
    Boolean(initialState?.completed_steps?.includes("voice"))
  );

  const [completedSteps, setCompletedSteps] = useState<OnboardingStepId[]>(
    initialState?.completed_steps || []
  );
  const [skippedSteps, setSkippedSteps] = useState<OnboardingStepId[]>(
    initialState?.skipped_steps || []
  );

  const steps = useMemo(
    () => getOnboardingStepsForPlan({ planId: selectedPlan, hasPreselectedPlan: planWasPreselected }),
    [selectedPlan, planWasPreselected]
  );

  const [currentStep, setCurrentStep] = useState<OnboardingStepId>(() =>
    computeNextResumeStep({
      state: initialState,
      steps: getOnboardingStepsForPlan({ planId: initialPlan || initialState?.selected_plan || "pro_growth", hasPreselectedPlan: planWasPreselected }),
      paymentConnected: Boolean(initialPaymentSummary),
      whatsappConnected: initialWhatsappConnected,
      doctorCount: initialDoctorCount,
    })
  );

  const [busy, setBusy] = useState(false);
  const [globalError, setGlobalError] = useState("");
  const [verifyingReturn, setVerifyingReturn] = useState(Boolean(returnSubscriptionId));

  // Persist & recover local browser draft seamlessly across session timeouts/re-logins
  const draftStorageKey = `synthycon_onboarding_draft_${orgId || "anon"}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(draftStorageKey);
        if (!raw) return;
        const saved = JSON.parse(raw) as OnboardingStatePayload;
        if (saved.status === "completed") return;
        if (saved.selected_plan && !initialState?.selected_plan && !planWasPreselected) setSelectedPlan(saved.selected_plan);
        if (saved.billing_mode && !initialState?.billing_mode) setBillingChoice(saved.billing_mode);
        if (saved.draft_clinic?.clinicName && !clinicName) setClinicName(saved.draft_clinic.clinicName);
        if (saved.draft_clinic?.primaryPhone && !primaryPhone) setPrimaryPhone(saved.draft_clinic.primaryPhone);
        if (saved.draft_clinic?.clinicEmail && !clinicEmail) setClinicEmail(saved.draft_clinic.clinicEmail);
        if (saved.draft_clinic?.branches?.length && (!initialState?.draft_clinic?.branches || initialState.draft_clinic.branches.length === 0)) {
          setBranches(saved.draft_clinic.branches);
          setBranchCount(saved.draft_clinic.branches.length);
        }
        if (saved.completed_steps?.length && (!initialState?.completed_steps || initialState.completed_steps.length === 0)) {
          setCompletedSteps(saved.completed_steps);
          const resumed = computeNextResumeStep({
            state: saved,
            steps: getOnboardingStepsForPlan({
              planId: saved.selected_plan || selectedPlan,
              hasPreselectedPlan: planWasPreselected,
            }),
            paymentConnected: Boolean(paymentSummary),
            whatsappConnected,
            doctorCount,
          });
          setCurrentStep(resumed);
        }
      } catch {
        // ignore localStorage restrictions
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftStorageKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          selected_plan: selectedPlan,
          billing_mode: billingChoice,
          include_geo_addon: includeGeoAddon,
          branch_count: branchCount,
          completed_steps: completedSteps,
          skipped_steps: skippedSteps,
          current_step: currentStep,
          draft_clinic: {
            clinicName,
            businessCategory,
            primaryPhone,
            clinicEmail,
            clinicMode,
            branchNames,
            branches,
            googleReviewUrl,
          },
          draft_voice: draftVoice,
        } satisfies OnboardingStatePayload)
      );
    } catch {
      // ignore localStorage restrictions
    }
  }, [
    draftStorageKey,
    selectedPlan,
    billingChoice,
    includeGeoAddon,
    branchCount,
    completedSteps,
    skippedSteps,
    currentStep,
    clinicName,
    businessCategory,
    primaryPhone,
    clinicEmail,
    clinicMode,
    branchNames,
    branches,
    googleReviewUrl,
    draftVoice,
  ]);

  // Visiting Doctor fast-track join
  const [docClaimPhone, setDocClaimPhone] = useState("");

  // Handle Cashfree subscription auth_link redirect return (?mandate_return=1&subscription_id=...)
  useEffect(() => {
    if (!returnSubscriptionId) return;
    let cancelled = false;
    (async () => {
      try {
        let verifiedJson: { error?: string } = {};
        let verifiedOk = false;
        for (let attempt = 0; attempt < 4; attempt++) {
          const res = await fetch("/api/billing/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ subscription_id: returnSubscriptionId }),
          });
          verifiedJson = (await res.json().catch(() => ({}))) as { error?: string };
          if (cancelled) return;
          if (res.ok) {
            verifiedOk = true;
            break;
          }
          if (res.status === 409 && attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, 2500));
            continue;
          }
          break;
        }
        if (!verifiedOk) {
          setGlobalError(verifiedJson.error || "Could not verify AutoPay mandate from gateway.");
          setVerifyingReturn(false);
          return;
        }
        const trialRes = await fetch("/api/onboarding/trial-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId: selectedPlan,
            branchCount,
            includeGeoAddon,
            draftVoice,
          }),
        });
        if (!trialRes.ok) {
          const tErr = (await trialRes.json().catch(() => ({}))) as { error?: string };
          if (!cancelled) {
            setGlobalError(tErr.error || "Mandate verified, but plan activation had an issue. Please retry.");
            setVerifyingReturn(false);
          }
          return;
        }
        const savedOk = await persistProgress({
          completedPatch: ["activation"],
          status: whatsappSkipped ? "deferred_integrations" : "completed",
          pendingActivation: false,
          mandateVerified: true,
          mandateSubscriptionId: returnSubscriptionId,
        });
        if (!savedOk) {
          if (!cancelled) setVerifyingReturn(false);
          return;
        }
        try {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem("synthycon_onboarding_draft_anon");
        } catch { /* ignore */ }
        window.location.assign("/app");
      } catch (err) {
        if (!cancelled) {
          setGlobalError(err instanceof Error ? err.message : "Mandate verification error.");
          setVerifyingReturn(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnSubscriptionId]);

  async function persistProgress(opts: {
    nextStep?: OnboardingStepId;
    completedPatch?: OnboardingStepId[];
    skippedPatch?: OnboardingStepId[];
    status?: OnboardingStatePayload["status"];
    pendingActivation?: boolean;
    mandateVerified?: boolean;
    mandateSubscriptionId?: string | null;
    overridePlan?: SubscriptionPlanId;
    overrideDraftVoice?: OnboardingStatePayload["draft_voice"];
    dismissedUntil?: string | null;
  }) {
    const mergedCompleted = Array.from(new Set([...completedSteps, ...(opts.completedPatch ?? [])]));
    const skippedSet = new Set([...skippedSteps, ...(opts.skippedPatch ?? [])]);
    for (const c of mergedCompleted) skippedSet.delete(c);
    const mergedSkipped = Array.from(skippedSet);

    setCompletedSteps(mergedCompleted);
    setSkippedSteps(mergedSkipped);

    const payload: OnboardingStatePayload = {
      selected_plan: opts.overridePlan ?? selectedPlan,
      billing_mode: billingChoice,
      include_geo_addon: includeGeoAddon,
      branch_count: branchCount,
      plan_preselected: planWasPreselected,
      pending_activation: opts.pendingActivation ?? (selectedPlan !== "free" && !(initialState?.mandate_verified)),
      mandate_verified: opts.mandateVerified ?? initialState?.mandate_verified ?? false,
      mandate_subscription_id: opts.mandateSubscriptionId ?? initialState?.mandate_subscription_id ?? null,
      completed_steps: mergedCompleted,
      skipped_steps: mergedSkipped,
      current_step: opts.nextStep ?? currentStep,
      status: opts.status ?? "in_progress",
      dismissed_until: opts.dismissedUntil ?? null,
      draft_clinic: {
        clinicName,
        businessCategory,
        primaryPhone,
        clinicEmail,
        clinicMode,
        branchNames,
        branches,
        googleReviewUrl,
      },
      draft_voice: opts.overrideDraftVoice ?? draftVoice,
    };

    if (!orgId) return true;

    const res = await fetch("/api/onboarding/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        state: payload,
        clinicName: clinicName.trim() || undefined,
        businessCategory,
        primaryPhone: primaryPhone.trim() || undefined,
        clinicEmail: clinicEmail.trim() || undefined,
        clinicMode,
        branchNames: branchNames.slice(0, branchCount),
        branches: branches.slice(0, branchCount),
      }),
    });
    if (res.status === 401) {
      setGlobalError("Your sign-in session expired. Redirecting to Sign In…");
      window.setTimeout(() => {
        window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      }, 900);
      return false;
    }
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      setGlobalError(errJson.error || "Could not save onboarding progress. Please retry.");
      return false;
    }
    return true;
  }

  function advanceFrom(stepId: OnboardingStepId) {
    const idx = steps.indexOf(stepId);
    if (idx >= 0 && idx + 1 < steps.length) {
      setCurrentStep(steps[idx + 1]);
    }
  }

  function stepBackFrom(stepId: OnboardingStepId) {
    const idx = steps.indexOf(stepId);
    if (idx > 0) {
      setCurrentStep(steps[idx - 1]);
    }
  }

  async function handleIdentitySubmit() {
    setGlobalError("");
    if (clinicName.trim().length < 2) {
      setGlobalError("Enter your clinic or hospital name (at least 2 characters).");
      return;
    }
    setBusy(true);
    try {
      let activeOrgId = orgId;
      if (!activeOrgId) {
        const supabase = createClient();
        const { data: createdOrgId, error: rpcErr } = await supabase.rpc("complete_workspace_onboarding", {
          p_business_name: clinicName.trim(),
          p_business_category: businessCategory,
          p_location_count: 1,
          p_timezone: "Asia/Kolkata",
          p_clinic_mode: businessCategory === "Healthcare" ? clinicMode : null,
          p_primary_provider_name: "Primary provider",
          p_is_practicing_doctor: false,
        });
        if (rpcErr || !createdOrgId) {
          setGlobalError(rpcErr?.message || "Could not create your clinic workspace.");
          setBusy(false);
          return;
        }
        activeOrgId = String(createdOrgId);
        setOrgId(activeOrgId);
        try {
          window.localStorage.removeItem("synthycon_onboarding_draft_anon");
        } catch { /* ignore */ }
      }

      const nextIdx = steps.indexOf("identity") + 1;
      const nextStep = steps[nextIdx] || "activation";

      // Direct write to progress API cleanly using newly provisioned orgId
      const progRes = await fetch("/api/onboarding/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: {
            selected_plan: selectedPlan,
            billing_mode: billingChoice,
            include_geo_addon: includeGeoAddon,
            branch_count: branchCount,
            plan_preselected: planWasPreselected,
            pending_activation: selectedPlan !== "free",
            completed_steps: Array.from(new Set([...completedSteps, "plan", "identity"])),
            skipped_steps: skippedSteps,
            current_step: nextStep,
            status: selectedPlan === "free" && nextStep === "identity" ? "completed" : "in_progress",
            draft_clinic: {
              clinicName: clinicName.trim(),
              businessCategory,
              primaryPhone: primaryPhone.trim(),
              clinicEmail: clinicEmail.trim(),
              clinicMode,
              branchNames: branchNames.slice(0, branchCount),
              branches: branches.slice(0, branchCount),
              googleReviewUrl: googleReviewUrl.trim(),
            },
          },
          clinicName: clinicName.trim(),
          businessCategory,
          primaryPhone: primaryPhone.trim(),
          clinicEmail: clinicEmail.trim() || undefined,
          clinicMode,
          branchNames: branchNames.slice(0, branchCount),
          branches: branches.slice(0, branchCount),
        }),
      });
      if (progRes.status === 401) {
        setGlobalError("Your sign-in session expired. Redirecting to Sign In so your setup saves cleanly…");
        window.setTimeout(() => {
          window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        }, 1000);
        setBusy(false);
        return;
      }
      if (!progRes.ok) {
        const errJson = (await progRes.json().catch(() => ({}))) as { error?: string };
        setGlobalError(errJson.error || "Could not save clinic details. Please verify and retry.");
        setBusy(false);
        return;
      }

      // Sync pre-filled free tier immediately if free was selected and this is the last step
      if (selectedPlan === "free" && steps.indexOf("identity") === steps.length - 1) {
        const freeRes = await fetch("/api/onboarding/trial-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId: "free" }),
        });
        if (!freeRes.ok) {
          const fErr = (await freeRes.json().catch(() => ({}))) as { error?: string };
          setGlobalError(fErr.error || "Could not activate Free tier. Please retry.");
          setBusy(false);
          return;
        }
        try {
          window.localStorage.removeItem(draftStorageKey);
          window.localStorage.removeItem("synthycon_onboarding_draft_anon");
        } catch { /* ignore */ }
        window.location.assign("/app");
        return;
      }

      setCompletedSteps((prev) => Array.from(new Set([...prev, "plan", "identity"])));
      setCurrentStep(nextStep);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Could not save clinic profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDocClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError("");
    if (docClaimPhone.replace(/\D/g, "").length < 10) {
      setGlobalError("Enter your valid 10-digit WhatsApp mobile number.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("claim_visiting_doctor_invitation", {
        p_doc_code: docCode,
        p_phone: docClaimPhone.trim(),
      });
      if (error) {
        setGlobalError(error.message);
        setBusy(false);
        return;
      }
      window.location.assign("/app/my-chambers");
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Could not link visiting doctor pass.");
      setBusy(false);
    }
  }

  // Visiting Doctor Claim Fast-Track Card
  if (docCode) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071426]/65 p-4 backdrop-blur-md">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-2xl space-y-5">
          <div>
            <span className="rounded-full bg-[#EEF0FA] px-3 py-1 text-[11px] font-bold text-[#2E37A4]">
              VISITING DOCTOR PASS · {docCode}
            </span>
            <h2 className="mt-3 text-2xl font-semibold text-slate-900">Claim your OPD schedule pass</h2>
            <p className="mt-1 text-xs text-slate-500">
              Confirm your WhatsApp number to access your hospital shift roster and queue status with zero billing needed.
            </p>
          </div>
          <form onSubmit={handleDocClaimSubmit} className="space-y-4">
            <input
              type="tel"
              required
              value={docClaimPhone}
              onChange={(e) => setDocClaimPhone(e.target.value)}
              placeholder="+91 98300 00000"
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
            {globalError && <p className="text-xs font-medium text-rose-600">{globalError}</p>}
            <button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-xl bg-[#2E37A4] text-sm font-semibold text-white hover:bg-[#242c8a] cursor-pointer"
            >
              {busy ? "Linking Doctor Pass…" : "Activate Visiting Doctor Portal →"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeIdx = Math.max(0, steps.indexOf(currentStep));

  return (
    <div
      className={
        mode === "resume_overlay"
          ? "fixed inset-0 z-50 flex items-start lg:items-center justify-center overflow-y-auto bg-[#071426]/65 p-3 sm:p-6 backdrop-blur-md"
          : "min-h-screen flex items-start lg:items-center justify-center bg-gradient-to-br from-[#F5F7FA] via-white to-[#EEF0FA]/60 p-3 sm:p-6"
      }
    >
      <div className="my-auto relative w-full max-w-[1020px] overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-[#071426]/15 lg:grid lg:grid-cols-[355px_1fr] lg:max-h-[min(92dvh,800px)]">
        {/* Left: Figma-Inspired Live Clinic Suite Card on SynthyCon Deep Ink */}
        <LiveClinicSuiteCard
          planId={selectedPlan}
          billingChoice={billingChoice}
          includeGeoAddon={includeGeoAddon}
          branchCount={branchCount}
          clinicName={clinicName}
          category={businessCategory}
          doctorCount={doctorCount}
          paymentSummary={paymentSummary}
          whatsappConnected={whatsappConnected}
          whatsappSkipped={whatsappSkipped}
          voiceBotName={draftVoice?.bot_name || "Maya"}
          voiceReady={voiceReady}
          currentStep={currentStep}
        />

        {/* Right: Clean Single-Decision Action Canvas */}
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:min-h-[600px] lg:max-h-[min(92dvh,800px)]">
          {/* Quiet Header Bar */}
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 shrink-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {mode === "resume_overlay" ? "Resuming Clinic Setup" : "Clinic Setup"} · Step {activeIdx + 1} of {steps.length}
            </span>
            {mode === "resume_overlay" && onCloseOverlay && (
              <button
                type="button"
                onClick={async () => {
                  const dismissedUntil = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
                  await persistProgress({
                    dismissedUntil,
                    status: "deferred_integrations",
                    pendingActivation: false,
                  });
                  onCloseOverlay();
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                Finish later <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Scrollable Step Body */}
          <div className="flex-1 overflow-y-auto py-4 pr-1">
            {verifyingReturn ? (
              <div className="py-12 text-center space-y-2">
                <div className="mx-auto size-8 animate-spin rounded-full border-4 border-[#2E37A4] border-t-transparent" />
                <p className="text-sm font-semibold text-slate-900">Verifying your Card / UPI AutoPay Mandate…</p>
                <p className="text-xs text-slate-500">Activating your clinic workspace cleanly.</p>
              </div>
            ) : (
              <>
                {globalError && (
                  <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {globalError}
                  </p>
                )}

                {currentStep === "plan" && (
                  <PlanStep
                    selectedPlan={selectedPlan}
                    billingChoice={billingChoice}
                    includeGeoAddon={includeGeoAddon}
                    onSelectPlan={(p) => {
                      setSelectedPlan(p);
                      if (p === "free") setIncludeGeoAddon(false);
                    }}
                    onChangeBillingChoice={setBillingChoice}
                    onToggleGeoAddon={setIncludeGeoAddon}
                    busy={busy}
                    onContinue={() => {
                      const nextSteps = getOnboardingStepsForPlan({
                        planId: selectedPlan,
                        hasPreselectedPlan: planWasPreselected,
                      });
                      const identityStep = nextSteps.find((s) => s !== "plan") || "identity";
                      setCompletedSteps((prev) => Array.from(new Set([...prev, "plan"])));
                      setCurrentStep(identityStep);
                    }}
                  />
                )}

                {currentStep === "identity" && (
                  <IdentityStep
                    planId={selectedPlan}
                    includeGeoAddon={includeGeoAddon}
                    clinicName={clinicName}
                    businessCategory={businessCategory}
                    primaryPhone={primaryPhone}
                    clinicEmail={clinicEmail}
                    clinicMode={clinicMode}
                    branchCount={branchCount}
                    branches={branches}
                    busy={busy}
                    onChange={(patch) => {
                      if (patch.clinicName !== undefined) setClinicName(patch.clinicName);
                      if (patch.businessCategory !== undefined) setBusinessCategory(patch.businessCategory);
                      if (patch.primaryPhone !== undefined) setPrimaryPhone(patch.primaryPhone);
                      if (patch.clinicEmail !== undefined) setClinicEmail(patch.clinicEmail);
                      if (patch.clinicMode !== undefined) setClinicMode(patch.clinicMode);
                      if (patch.branchCount !== undefined) setBranchCount(patch.branchCount);
                      if (patch.branches !== undefined) setBranches(patch.branches);
                    }}
                    onBack={!planWasPreselected ? () => stepBackFrom("identity") : undefined}
                    onSubmit={() => void handleIdentitySubmit()}
                  />
                )}

                {currentStep === "doctors" && (
                  <DoctorsStep
                    clinicMode={clinicMode}
                    primaryChamber={branchNames[0] || "Clinic 1"}
                    branchOptions={branchNames}
                    existingDoctorCount={doctorCount}
                    selectedPlan={selectedPlan}
                    branchCount={branchCount}
                    onBack={() => stepBackFrom("doctors")}
                    onImported={async (totalDocs) => {
                      setDoctorCount(totalDocs);
                      const idx = steps.indexOf("doctors");
                      const next = steps[idx + 1] || "activation";
                      if (selectedPlan === "free" && idx === steps.length - 1) {
                        const freeRes = await fetch("/api/onboarding/trial-plan", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ planId: "free" }),
                        });
                        if (!freeRes.ok) {
                          const errJson = (await freeRes.json().catch(() => ({}))) as { error?: string };
                          setGlobalError(errJson.error || "Could not activate Free workspace. Please retry.");
                          return;
                        }
                        const savedFree = await persistProgress({ completedPatch: ["doctors"], status: "completed", pendingActivation: false });
                        if (!savedFree) return;
                        window.location.assign("/app");
                        return;
                      }
                      const savedDoc = await persistProgress({ completedPatch: ["doctors"], nextStep: next });
                      if (!savedDoc) return;
                      advanceFrom("doctors");
                    }}
                  />
                )}

                {currentStep === "payments" && (
                  <PaymentsStep
                    clinicName={clinicName}
                    alreadyConnectedLabel={paymentSummary || null}
                    onBack={() => stepBackFrom("payments")}
                    onSaved={async (summaryLabel) => {
                      setPaymentSummary(summaryLabel);
                      const idx = steps.indexOf("payments");
                      const next = steps[idx + 1] || "activation";
                      const savedPay = await persistProgress({ completedPatch: ["payments"], nextStep: next });
                      if (!savedPay) return;
                      advanceFrom("payments");
                    }}
                  />
                )}

                {currentStep === "voice" && (
                  <VoiceStep
                    clinicName={clinicName}
                    primaryPhone={primaryPhone}
                    assignedVirtualNumber={assignedVirtualNumber}
                    initialVoice={draftVoice}
                    onBack={() => stepBackFrom("voice")}
                    onSave={async (voiceDraft) => {
                      setDraftVoice(voiceDraft);
                      setVoiceReady(true);
                      const idx = steps.indexOf("voice");
                      const next = steps[idx + 1] || "activation";
                      const savedVoice = await persistProgress({
                        completedPatch: ["voice"],
                        nextStep: next,
                        overrideDraftVoice: voiceDraft,
                      });
                      if (!savedVoice) return;
                      advanceFrom("voice");
                    }}
                  />
                )}

                {currentStep === "whatsapp" && (
                  <WhatsappStep
                    metaAppId={metaAppId}
                    metaConfigId={metaConfigId}
                    connected={whatsappConnected}
                    connectionStatus={initialWhatsappStatus}
                    displayAddress={initialWhatsappDisplayAddress}
                    phoneNumberId={initialWhatsappPhoneNumberId}
                    lastError={initialWhatsappLastError}
                    branches={branches}
                    isLastStep={mode === "resume_overlay" || steps.indexOf("whatsapp") === steps.length - 1}
                    onBack={mode === "standalone" ? () => stepBackFrom("whatsapp") : undefined}
                    onConnectedContinue={async () => {
                      setWhatsappConnected(true);
                      setWhatsappSkipped(false);
                      if (mode === "resume_overlay") {
                        const savedWa = await persistProgress({
                          completedPatch: ["whatsapp"],
                          status: "completed",
                          pendingActivation: false,
                        });
                        if (!savedWa) return;
                        try { window.localStorage.removeItem(draftStorageKey); } catch { /* ignore */ }
                        onCloseOverlay?.();
                        router.refresh();
                        return;
                      }
                      const idx = steps.indexOf("whatsapp");
                      const next = steps[idx + 1] || "activation";
                      const savedWa = await persistProgress({ completedPatch: ["whatsapp"], nextStep: next });
                      if (!savedWa) return;
                      advanceFrom("whatsapp");
                    }}
                    onDefer={async () => {
                      setWhatsappSkipped(true);
                      if (mode === "resume_overlay") {
                        const dismissedUntil = new Date(Date.now() + 12 * 3600 * 1000).toISOString();
                        const savedDefer = await persistProgress({
                          dismissedUntil,
                          status: "deferred_integrations",
                          pendingActivation: false,
                        });
                        if (!savedDefer) return;
                        onCloseOverlay?.();
                        return;
                      }
                      const idx = steps.indexOf("whatsapp");
                      const next = steps[idx + 1] || "activation";
                      const savedDefer = await persistProgress({
                        skippedPatch: ["whatsapp"],
                        nextStep: next,
                        status: "deferred_integrations",
                      });
                      if (!savedDefer) return;
                      advanceFrom("whatsapp");
                    }}
                  />
                )}

                {currentStep === "activation" && (
                  <ActivationStep
                    planId={selectedPlan}
                    billingChoice={billingChoice}
                    includeGeoAddon={includeGeoAddon}
                    branchCount={branchCount}
                    clinicName={clinicName}
                    doctorCount={doctorCount}
                    paymentSummary={paymentSummary}
                    whatsappConnected={whatsappConnected}
                    whatsappSkipped={whatsappSkipped}
                    voiceReady={voiceReady}
                    draftVoice={draftVoice as Record<string, unknown> | undefined}
                    onChangeBillingChoice={setBillingChoice}
                    onBack={() => stepBackFrom("activation")}
                    onActivated={async ({ subscriptionId }) => {
                      const savedFinal = await persistProgress({
                        completedPatch: ["activation"],
                        status: whatsappSkipped ? "deferred_integrations" : "completed",
                        pendingActivation: false,
                        mandateVerified: true,
                        mandateSubscriptionId: subscriptionId ?? null,
                      });
                      if (!savedFinal) return;
                      try { window.localStorage.removeItem(draftStorageKey); } catch { /* ignore */ }
                      if (mode === "resume_overlay") {
                        onCloseOverlay?.();
                        router.refresh();
                      } else {
                        window.location.assign("/app");
                      }
                    }}
                  />
                )}
              </>
            )}
          </div>

          {/* Flowbase-Inspired Quiet Step Dots */}
          <div className="flex items-center justify-center gap-2 pt-3 border-t border-slate-100">
            {steps.map((s) => {
              const isActive = s === currentStep;
              const isDone = completedSteps.includes(s);
              return (
                <span
                  key={s}
                  aria-label={s}
                  className={`h-2 rounded-full transition-all ${
                    isActive
                      ? "w-6 bg-[#2E37A4]"
                      : isDone
                        ? "w-2 bg-[#0F766E]"
                        : "w-2 bg-slate-200"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
      {mode === "standalone" && <SynthyconGuide copilotAllowed={false} guideOnly={true} />}
    </div>
  );
}
