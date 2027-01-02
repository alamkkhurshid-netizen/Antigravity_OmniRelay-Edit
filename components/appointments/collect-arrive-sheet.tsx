"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import type { OfflineCollectionMethod } from "@/lib/appointments/collect-arrive";

interface CollectArriveSheetProps {
  open: boolean;
  onClose: () => void;
  appointmentId: string;
  patientLabel: string;
  feePaise: number | null;
  paymentStatus: string;
  onCompleted: (result: {
    appointmentId: string;
    arrivalUpdated: boolean;
    paymentRecorded: boolean;
    message: string;
  }) => void;
}

function formatExactInr(paise: number): string {
  const hasPaise = paise % 100 !== 0;
  return `₹${(paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  })}`;
}

export function CollectArriveSheet({
  open,
  onClose,
  appointmentId,
  patientLabel,
  feePaise,
  paymentStatus,
  onCompleted,
}: CollectArriveSheetProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(false);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const activeIdRef = useRef(appointmentId);

  // Fail-closed defaults: never enable Cash/UPI or expose fee before server GET confirms access.
  const [method, setMethod] = useState<OfflineCollectionMethod>("none");
  const [utrRef, setUtrRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingFee, setLoadingFee] = useState(false);
  const [feeLoadError, setFeeLoadError] = useState("");
  const [resolvedFeePaise, setResolvedFeePaise] = useState<number | null>(null);
  const [resolvedPaymentStatus, setResolvedPaymentStatus] = useState<string>(paymentStatus);
  const [depositDue, setDepositDue] = useState(false);
  const [canCollect, setCanCollect] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "info"; text: string } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activeIdRef.current = appointmentId;
  }, [appointmentId]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // Separate open/appointment lifecycle so parent refreshes never wipe feedback or steal focus.
  useEffect(() => {
    if (!open) return;
    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError("");
    setFeedback(null);
    setUtrRef("");
    setFeeLoadError("");
    setResolvedFeePaise(null);
    setResolvedPaymentStatus(paymentStatus);
    setDepositDue(false);
    setCanCollect(false);
    setMethod("none");
    closeBtnRef.current?.focus();

    const controller = new AbortController();
    setLoadingFee(true);
    void fetch(`/api/appointments/collect-arrive?appointmentId=${encodeURIComponent(appointmentId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (controller.signal.aborted) return;
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          feePaise?: number | null;
          canCollect?: boolean;
          paymentStatus?: string | null;
          depositPaidBalanceDue?: boolean;
        } | null;
        if (controller.signal.aborted) return;
        if (!res.ok || !data?.ok) {
          setFeeLoadError("Fee check failed. Arrive Only is still available.");
          setCanCollect(false);
          setMethod("none");
          return;
        }
        const serverFee = typeof data.feePaise === "number" ? data.feePaise : null;
        const serverCanCollect = Boolean(data.canCollect);
        const serverDeposit = Boolean(data.depositPaidBalanceDue);
        const serverPayStatus = typeof data.paymentStatus === "string" ? data.paymentStatus : "";
        setResolvedFeePaise(serverFee);
        setCanCollect(serverCanCollect);
        setDepositDue(serverDeposit);
        setResolvedPaymentStatus(serverPayStatus);

        const canChargeOffline =
          serverCanCollect &&
          !serverDeposit &&
          serverPayStatus !== "paid" &&
          typeof serverFee === "number" &&
          serverFee > 0;
        setMethod(canChargeOffline ? "cash" : "none");
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError" || controller.signal.aborted) return;
        setFeeLoadError("Fee check failed. Arrive Only is still available.");
        setCanCollect(false);
        setMethod("none");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingFee(false);
      });

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        if (!busyRef.current) onCloseRef.current();
        return;
      }
      if (ev.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      controller.abort();
      window.removeEventListener("keydown", onKey);
      openerRef.current?.focus();
    };
    // Intentionally keyed only on [open, appointmentId] so parent refresh after save preserves feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointmentId]);

  if (!open) return null;

  const feeReadyForOffline =
    canCollect &&
    !feeLoadError &&
    !depositDue &&
    resolvedPaymentStatus !== "paid" &&
    typeof resolvedFeePaise === "number" &&
    resolvedFeePaise > 0;

  const displayFee = loadingFee
    ? "Checking..."
    : feeLoadError
      ? "Unavailable"
      : typeof resolvedFeePaise === "number" && resolvedFeePaise > 0
        ? formatExactInr(resolvedFeePaise)
        : resolvedFeePaise === 0
          ? "Complimentary (₹0)"
          : !canCollect
            ? "Handled by Reception"
            : "Not configured";

  const submitDisabled =
    busy ||
    loadingFee ||
    (method !== "none" && !feeReadyForOffline);

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (submittingRef.current || busyRef.current || loadingFee) return;
    if (method !== "none" && !feeReadyForOffline) return;

    const targetId = appointmentId;
    submittingRef.current = true;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setFeedback(null);
    try {
      const res = await fetch("/api/appointments/collect-arrive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: targetId,
          collectionMethod: method,
          utrRef: method === "upi" ? utrRef.trim() : "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        arrivalUpdated?: boolean;
        paymentRecorded?: boolean;
      };
      if (!mountedRef.current || activeIdRef.current !== targetId) return;

      const arrivalUpdated = Boolean(data.arrivalUpdated);
      const paymentRecorded = Boolean(data.paymentRecorded);

      if (!res.ok || !data.ok) {
        const errMsg = data.error || "Could not complete check-in. Please try again.";
        setError(errMsg);
        if (paymentRecorded || arrivalUpdated) {
          onCompleted({ appointmentId: targetId, arrivalUpdated, paymentRecorded, message: errMsg });
        }
        return;
      }

      const msg = data.message || "Check-in updated.";
      setFeedback({
        kind: arrivalUpdated || paymentRecorded ? "success" : "info",
        text: msg,
      });
      onCompleted({ appointmentId: targetId, arrivalUpdated, paymentRecorded, message: msg });
    } catch {
      if (mountedRef.current && activeIdRef.current === targetId) {
        setError("Network error while saving check-in. Please try again.");
      }
    } finally {
      submittingRef.current = false;
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(ev) => {
        // Stop bubbling so clicks inside this sheet never close the parent AppointmentDrawer backdrop.
        ev.stopPropagation();
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        data-state={open ? "open" : "closed"}
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(ev) => ev.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
      >
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <div>
            <h2 id={titleId} className="text-sm font-bold text-slate-900">
              Collect Fee &amp; Mark Arrived
            </h2>
            <p className="text-xs text-slate-600">{patientLabel}</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close collect and arrive sheet"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/25 cursor-pointer disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="font-medium text-slate-600">Visit Fee</span>
            <b className="font-bold text-slate-900 tabular-nums">{displayFee}</b>
          </div>

          {feeLoadError && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-medium text-amber-900">
              {feeLoadError}
            </div>
          )}

          {depositDue && (
            <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 font-medium text-amber-900">
              Online deposit already paid. Use Arrive Only and collect remaining balance separately.
            </div>
          )}

          <fieldset disabled={busy || loadingFee} className="space-y-2 disabled:opacity-60">
            <legend className="font-semibold text-slate-700">Collection method</legend>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["cash", "Cash"],
                ["upi", "UPI"],
                ["none", "Arrive Only"],
              ] as const).map(([val, label]) => {
                const blocked = val !== "none" && !feeReadyForOffline;
                return (
                  <button
                    key={val}
                    type="button"
                    disabled={blocked}
                    onClick={() => setMethod(val)}
                    aria-pressed={method === val}
                    className={`h-10 rounded-xl border px-3 font-semibold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
                      method === val
                        ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {method === "upi" && (
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">UPI Reference / UTR (optional)</span>
              <input
                type="text"
                disabled={busy}
                value={utrRef}
                onChange={(e) => setUtrRef(e.target.value)}
                maxLength={40}
                placeholder="e.g. 400212345678"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/25 disabled:opacity-60"
              />
            </label>
          )}

          <p className="text-xs leading-relaxed text-slate-600">
            Arrival and fee collection are saved as two separate records so neither masks a failure in the other.
          </p>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-800">
              {error}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-medium ${
                feedback.kind === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {feedback.kind === "success" ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitDisabled}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2E37A4] px-4 font-semibold text-white hover:bg-[#232a82] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              {method === "none" ? "Mark Arrived" : `Record ${method.toUpperCase()} & Arrive`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
