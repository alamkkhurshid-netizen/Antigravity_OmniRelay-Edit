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
  onCompleted: (result: { arrivalUpdated: boolean; paymentRecorded: boolean; message: string }) => void;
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

  const [method, setMethod] = useState<OfflineCollectionMethod>("cash");
  const [utrRef, setUtrRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ kind: "success" | "info"; text: string } | null>(null);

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
    setMethod(paymentStatus === "paid" || feePaise === 0 ? "none" : "cash");
    closeBtnRef.current?.focus();

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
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
      window.removeEventListener("keydown", onKey);
      openerRef.current?.focus();
    };
    // Intentionally keyed only on [open, appointmentId] so parent refresh after save preserves feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, appointmentId]);

  if (!open) return null;

  const displayFee =
    typeof feePaise === "number" && feePaise > 0
      ? formatExactInr(feePaise)
      : feePaise === 0
        ? "Complimentary (₹0)"
        : "Not configured";

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (submittingRef.current || busyRef.current) return;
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
          appointmentId,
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
      const arrivalUpdated = Boolean(data.arrivalUpdated);
      const paymentRecorded = Boolean(data.paymentRecorded);

      if (!res.ok || !data.ok) {
        const errMsg = data.error || "Could not complete check-in. Please try again.";
        setError(errMsg);
        // Notify parent on partial write (e.g. payment saved before arrival error) so UI refreshes.
        if (paymentRecorded || arrivalUpdated) {
          onCompleted({ arrivalUpdated, paymentRecorded, message: errMsg });
        }
        return;
      }

      const msg = data.message || "Check-in updated.";
      setFeedback({
        kind: arrivalUpdated || paymentRecorded ? "success" : "info",
        text: msg,
      });
      onCompleted({ arrivalUpdated, paymentRecorded, message: msg });
    } catch {
      setError("Network error while saving check-in. Please try again.");
    } finally {
      submittingRef.current = false;
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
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

          <fieldset disabled={busy} className="space-y-2 disabled:opacity-60">
            <legend className="font-semibold text-slate-700">Collection method</legend>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["cash", "Cash"],
                ["upi", "UPI"],
                ["none", "Arrive Only"],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMethod(val)}
                  aria-pressed={method === val}
                  className={`h-10 rounded-xl border px-3 font-semibold transition cursor-pointer ${
                    method === val
                      ? "border-[#2E37A4] bg-[#EEF0FA] text-[#2E37A4]"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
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
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2E37A4] px-4 font-semibold text-white hover:bg-[#232a82] disabled:opacity-50 cursor-pointer"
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
