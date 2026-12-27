"use client";

import { CheckCircle2, MessageSquare, ShieldCheck } from "lucide-react";
import { WhatsAppConnect } from "@/app/app/integrations/whatsapp-connect";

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

      {connected ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
            <CheckCircle2 className="size-5 text-emerald-600 shrink-0" />
            <span>WhatsApp Cloud Connected {displayAddress ? `(${displayAddress})` : ""}</span>
          </div>
          <p className="text-xs text-emerald-800">
            Meta templates, Day-1 Care Pass invites &amp; appointment concierge auto-map as soon as your suite activates.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          {metaAppId && metaConfigId ? (
            <WhatsAppConnect
              appId={metaAppId}
              configurationId={metaConfigId}
              connected={connected}
              connectionStatus={connectionStatus}
              displayAddress={displayAddress}
              phoneNumberId={phoneNumberId}
              lastError={lastError}
              onboardingMode="embedded"
              onConnected={onConnectedContinue}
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
              Zero manual tokens or webhook configuration needed—SynthyCon auto-binds your clinic&apos;s Phone Number ID and submits all 10 Meta templates on completion.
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
          {!connected && (
            <button
              type="button"
              onClick={onDefer}
              className="text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-800 cursor-pointer"
            >
              Don&apos;t have FB Business / SIM handy right now? Finish next visit
            </button>
          )}
        </div>

        {connected ? (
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
