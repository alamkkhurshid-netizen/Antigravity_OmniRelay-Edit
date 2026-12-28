"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, CreditCard, ExternalLink, RefreshCw } from "lucide-react";

interface BillingCheckState {
  connected?: boolean;
  wabaId?: string | null;
  hasCreditLine?: boolean;
  confirmedByOwner?: boolean;
  has131042?: boolean;
  billingReady?: boolean;
  billingHubUrl?: string;
  waManagerBillingUrl?: string;
  last131042At?: string | null;
}

export function MetaBillingStatusCard({
  wabaId,
  initialHas131042 = false,
  initialBillingConfirmed = false,
  compact = false,
}: {
  wabaId?: string | null;
  initialHas131042?: boolean;
  initialBillingConfirmed?: boolean;
  compact?: boolean;
}) {
  const defaultHubUrl = wabaId
    ? `https://business.facebook.com/billing_hub/payment_settings?asset_id=${encodeURIComponent(wabaId)}`
    : "https://business.facebook.com/billing_hub/payment_settings";

  const [state, setState] = useState<BillingCheckState>({
    connected: true,
    wabaId: wabaId ?? null,
    has131042: initialHas131042,
    confirmedByOwner: initialBillingConfirmed,
    billingReady: !initialHas131042 && initialBillingConfirmed,
    billingHubUrl: defaultHubUrl,
  });
  const [checking, setChecking] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch("/api/whatsapp/billing-check", { method: "POST" });
      if (res.ok) {
        const json = (await res.json()) as BillingCheckState;
        setState(json);
      }
    } catch {
      // Non-fatal check
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/whatsapp/billing-check", { method: "POST" })
      .then((res) => (res.ok ? (res.json() as Promise<BillingCheckState>) : null))
      .then((json) => {
        if (active && json) setState(json);
      })
      .catch(() => {
        // Non-fatal check
      });
    return () => {
      active = false;
    };
  }, []);

  async function markConfirmed() {
    setConfirming(true);
    try {
      await fetch("/api/whatsapp/billing-check", { method: "PATCH" });
      await runCheck();
    } finally {
      setConfirming(false);
    }
  }

  const hubUrl = state.billingHubUrl || defaultHubUrl;

  if (state.has131042) {
    return (
      <div
        role="alert"
        className={`rounded-2xl border border-rose-300 bg-rose-50 ${compact ? "p-3.5" : "p-4"} space-y-2.5`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-xs sm:text-sm font-bold text-rose-950">
                Action Required: Add Payment Card in Meta Business Billing (Error 131042)
              </h4>
              <p className="mt-0.5 text-xs text-rose-800 leading-relaxed">
                Meta rejected an outbound template because this WhatsApp Business Account has no active payment method on file. SynthyCon charges <strong>0% markup</strong> — Meta bills your card directly at official Meta rates.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={hubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition"
          >
            <CreditCard className="size-3.5" />
            Add Card in Meta Business Billing
            <ExternalLink className="size-3" />
          </a>
          <button
            type="button"
            onClick={() => void runCheck()}
            disabled={checking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100/60 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Checking..." : "Re-Verify Status"}
          </button>
        </div>
      </div>
    );
  }

  if (state.billingReady) {
    return (
      <div className={`rounded-2xl border border-teal-200 bg-teal-50/70 ${compact ? "p-3" : "p-3.5"} flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex items-center gap-2 text-xs text-teal-900">
          <CheckCircle2 className="size-4 text-[#0F766E] shrink-0" />
          <span>
            <strong>Meta Direct Pay Confirmed (0% Markup):</strong>{" "}
            {state.hasCreditLine
              ? "Extended credit line active on your WABA."
              : "Direct clinic billing card confirmed on Meta Business Manager."}
          </span>
        </div>
        <a
          href={hubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline"
        >
          Manage Meta Card
          <ExternalLink className="size-3" />
        </a>
      </div>
    );
  }

  return (
    <div className={`rounded-2xl border border-amber-200 bg-amber-50/80 ${compact ? "p-3.5" : "p-4"} space-y-2.5`}>
      <div className="flex items-start gap-2.5">
        <CreditCard className="size-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <h4 className="text-xs sm:text-sm font-semibold text-amber-950">
            Final Meta Check: Add Clinic Card in Meta Billing (0% SynthyCon Markup)
          </h4>
          <p className="mt-0.5 text-xs text-amber-900/90 leading-relaxed">
            SynthyCon never adds markup on Meta WhatsApp conversations. Ensure a Visa/Mastercard or UPI-enabled business card is added inside Meta Business Billing so appointment reminders &amp; Care Pass messages never hit a <code>131042</code> payment pause.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={hubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E37A4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#242c8a] transition"
        >
          <CreditCard className="size-3.5" />
          Open Meta Business Billing
          <ExternalLink className="size-3" />
        </a>
        <button
          type="button"
          onClick={() => void markConfirmed()}
          disabled={confirming || checking}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 transition cursor-pointer disabled:opacity-60"
        >
          <CheckCircle2 className="size-3.5 text-emerald-600" />
          {confirming ? "Saving..." : "I've Added Card · Verify"}
        </button>
      </div>
    </div>
  );
}
