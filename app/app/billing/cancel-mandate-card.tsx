"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, XCircle } from "lucide-react";

export function CancelMandateCard({
  status,
  mandateStatus,
  mandateGateway,
  cancelAtPeriodEnd,
  trialEndsAt,
  currentPeriodEnd,
}: {
  status: string;
  mandateStatus?: string | null;
  mandateGateway?: string | null;
  cancelAtPeriodEnd?: boolean;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isTrialing = status === "trialing";
  const hasActiveMandate = mandateStatus === "authorized" || (isTrialing && !cancelAtPeriodEnd);
  if (!hasActiveMandate && !cancelAtPeriodEnd) return null;

  const endIso = isTrialing ? trialEndsAt : currentPeriodEnd;
  const endLabel = endIso
    ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(endIso))
    : "end of current cycle";

  async function handleCancel() {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/subscription/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: isTrialing ? "trial_cancelled_by_owner" : "autopay_cancelled_by_owner" }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; was_trial?: boolean };
      if (!res.ok) {
        setFeedback(data.error || "Could not cancel auto-debit mandate. Please retry.");
        setBusy(false);
        return;
      }
      setConfirming(false);
      setFeedback(
        isTrialing
          ? `Trial auto-debit cancelled cleanly (₹0 billed). Your trial remains open until ${endLabel}.`
          : `Auto-debit cancelled. You keep access until ${endLabel} with no further charges.`
      );
      router.refresh();
    } catch {
      setFeedback("Network error cancelling subscription.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-3 text-xs">
      <div className="flex items-start gap-2.5 text-slate-700">
        <ShieldCheck className="size-4 text-[#0F766E] shrink-0 mt-0.5" />
        <div>
          {cancelAtPeriodEnd ? (
            <>
              <b className="text-slate-900">Auto-Debit Cancelled (₹0 Future Charges)</b>
              <span className="block text-slate-600">
                Access continues until {endLabel}. {feedback || ""}
              </span>
            </>
          ) : (
            <>
              <b className="text-slate-900">
                {isTrialing
                  ? `Free Trial Safeguard (${mandateGateway ? `${mandateGateway.toUpperCase()} AutoPay Ready` : "7-Day Trial"})`
                  : `Auto-Debit Active (${mandateGateway ? mandateGateway.toUpperCase() : "UPI / Card"})`}
              </b>
              <span className="block text-slate-600">
                {isTrialing
                  ? `₹0 billed until ${endLabel}. Cancel anytime in 1 click before Day 7 ends.`
                  : `Renews automatically at cycle end (${endLabel}). Cancel anytime cleanly.`}
              </span>
            </>
          )}
          {feedback && !cancelAtPeriodEnd && (
            <span className="mt-1 block font-medium text-rose-700">{feedback}</span>
          )}
        </div>
      </div>

      {!cancelAtPeriodEnd && !confirming && (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
        >
          <XCircle className="size-3.5" />
          {isTrialing ? "Cancel Trial Free (₹0 Charged)" : "Cancel Auto-Debit"}
        </button>
      )}

      {!cancelAtPeriodEnd && confirming && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCancel()}
            className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
          >
            {busy ? "Cancelling…" : "Confirm Free Cancel"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming(false)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 cursor-pointer"
          >
            Keep Plan
          </button>
        </div>
      )}
    </div>
  );
}
