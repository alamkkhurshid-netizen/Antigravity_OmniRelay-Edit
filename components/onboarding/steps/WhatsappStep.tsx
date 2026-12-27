"use client";

import { useState } from "react";
import { CheckCircle2, MessageSquare, ShieldCheck } from "lucide-react";
import { WhatsAppConnect } from "@/app/app/integrations/whatsapp-connect";
import { MetaBillingStatusCard } from "@/components/whatsapp/MetaBillingStatusCard";

export function WhatsappStep({
  metaAppId,
  metaConfigId,
  connected,
  connectionStatus,
  displayAddress,
  phoneNumberId,
  lastError,
  onConnectedContinue,
  onDefer,
  onBack,
  isLastStep,
}: {
  metaAppId: string;
  metaConfigId?: string;
  connected: boolean;
  connectionStatus?: string;
  displayAddress?: string | null;
  phoneNumberId?: string | null;
  lastError?: string | null;
  onConnectedContinue: () => void;
  onDefer: () => void;
  onBack?: () => void;
  isLastStep?: boolean;
}) {
  const [liveStatus, setLiveStatus] = useState<string | undefined>(connectionStatus);
  const [liveAddress, setLiveAddress] = useState<string | null | undefined>(displayAddress);
  const [livePhoneId, setLivePhoneId] = useState<string | null | undefined>(phoneNumberId);
  const effectiveStatus = liveStatus ?? connectionStatus;
  const effectiveAddress = liveAddress ?? displayAddress;
  const effectivePhoneId = livePhoneId ?? phoneNumberId;
  const effectiveConnected =
    connected && effectiveStatus !== "pending_registration";
  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Official WhatsApp Cloud
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Connect your clinic&apos;s WhatsApp number
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Auto-captures your Phone ID &amp; WABA, activates booking confirmations, Care Pass &amp; 0% markup templates automatically.
        </p>
      </div>

      {effectiveConnected ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
              <span>WhatsApp Cloud Connected {effectiveAddress ? `(${effectiveAddress})` : ""}</span>
            </div>
            <p className="text-xs text-emerald-800">
              Meta templates, Day-1 Care Pass invites &amp; appointment concierge auto-map as soon as your suite activates.
            </p>
          </div>
          <MetaBillingStatusCard compact />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          {metaAppId && metaConfigId ? (
            <WhatsAppConnect
              appId={metaAppId}
              configurationId={metaConfigId}
              connected={effectiveConnected}
              connectionStatus={effectiveStatus}
              displayAddress={effectiveAddress}
              phoneNumberId={effectivePhoneId}
              lastError={lastError}
              onboardingMode="embedded"
              onConnected={(info) => {
                if (info?.phoneNumber) setLiveAddress(info.phoneNumber);
                if (info?.phoneNumberId) setLivePhoneId(info.phoneNumberId);
                if (info?.status) setLiveStatus(info.status);
                // Fresh numbers enter pending_registration first so the owner enters
                // their 6-digit Cloud API PIN right here before advancing to Step 7.
                if (info?.status === "pending_registration") {
                  return;
                }
                onConnectedContinue();
              }}
            />
          ) : (
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <MessageSquare className="size-4 text-[#0F766E] shrink-0 mt-0.5" />
              <div>
                <b className="text-slate-900 block">Meta Embedded Signup Setup</b>
                <span>Your clinic can complete Facebook Business verification inside Integrations right after activation.</span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-slate-500 border-t border-slate-200/80 pt-2.5">
            <ShieldCheck className="size-3.5 text-[#0F766E] shrink-0 mt-0.5" />
            <span>
              Zero manual tokens or webhook configuration needed—SynthyCon auto-binds your clinic&apos;s Phone Number ID and submits your standard Meta utility templates on completion.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-4">
          {onBack && (
            <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
              ← Back
            </button>
          )}
          {!effectiveConnected && (
            <button
              type="button"
              onClick={onDefer}
              className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-800 cursor-pointer"
            >
              Don&apos;t have FB Business / SIM handy right now? Finish next visit
            </button>
          )}
        </div>

        {effectiveConnected ? (
          <button
            type="button"
            onClick={onConnectedContinue}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer"
          >
            {isLastStep ? "Complete Setup & Enter CRM →" : "Continue to Final Activation →"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
