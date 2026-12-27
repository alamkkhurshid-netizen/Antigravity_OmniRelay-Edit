"use client";

import { useState } from "react";
import { Banknote, CheckCircle2, CreditCard, QrCode } from "lucide-react";

export function PaymentsStep({
  clinicName,
  alreadyConnectedLabel,
  onSaved,
  onBack,
}: {
  clinicName: string;
  alreadyConnectedLabel?: string | null;
  onSaved: (summaryLabel: string) => void;
  onBack?: () => void;
}) {
  const [choice, setChoice] = useState<"upi" | "pay_at_clinic" | "gateway">(
    alreadyConnectedLabel ? "upi" : "upi"
  );
  const [upiVpa, setUpiVpa] = useState("");
  const [gatewayProvider, setGatewayProvider] = useState<"razorpay" | "cashfree">("razorpay");
  const [publicKeyId, setPublicKeyId] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (choice === "pay_at_clinic") {
      onSaved("Pay at Clinic Only");
      return;
    }

    if (choice === "upi" && !upiVpa.includes("@")) {
      if (alreadyConnectedLabel) {
        onSaved(alreadyConnectedLabel);
        return;
      }
      setError("Enter a valid Clinic UPI ID (e.g. apexclinic@okhdfcbank), or select Pay at Clinic.");
      return;
    }

    if (choice === "gateway" && (!publicKeyId.trim() || !secretKey.trim())) {
      setError("Enter both Public Key ID and Secret Key to verify direct settlement.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/settings/payment-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          choice === "upi"
            ? {
                provider: "upi_direct",
                settlementMode: "direct_upi",
                upiVpa: upiVpa.trim(),
                upiMerchantName: clinicName || "SynthyCon Clinic",
              }
            : {
                provider: gatewayProvider,
                settlementMode: "direct_byo",
                publicKeyId: publicKeyId.trim(),
                secretKey: secretKey.trim(),
                mode: "live",
              }
        ),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Could not verify payment account.");
        setBusy(false);
        return;
      }
      onSaved(choice === "upi" ? `Direct UPI (${upiVpa.trim()})` : `Own ${gatewayProvider.toUpperCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save payment settlement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Patient Collections
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          How should patients pay your clinic?
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Takes 10 seconds—fees go straight to your clinic with zero platform middleman.
        </p>
      </div>

      {alreadyConnectedLabel && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span>Active settlement: {alreadyConnectedLabel}</span>
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => { setChoice("upi"); setError(""); }}
          className={`flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            choice === "upi" ? "border-[#0F766E] bg-teal-50/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <QrCode className="size-4 text-[#0F766E]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Direct Clinic UPI</b>
          <span className="mt-0.5 text-[11px] text-slate-500">0% fee · Instant QR &amp; intent</span>
        </button>

        <button
          type="button"
          onClick={() => { setChoice("pay_at_clinic"); setError(""); }}
          className={`flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            choice === "pay_at_clinic" ? "border-[#2E37A4] bg-[#EEF0FA]/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <Banknote className="size-4 text-[#2E37A4]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Pay at Clinic Desk</b>
          <span className="mt-0.5 text-[11px] text-slate-500">Zero setup · Collect in OPD</span>
        </button>

        <button
          type="button"
          onClick={() => { setChoice("gateway"); setError(""); }}
          className={`flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            choice === "gateway" ? "border-[#2E37A4] bg-[#EEF0FA]/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <CreditCard className="size-4 text-[#2E37A4]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Razorpay / Cashfree</b>
          <span className="mt-0.5 text-[11px] text-slate-500">Cards &amp; NetBanking keys</span>
        </button>
      </div>

      {choice === "upi" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Clinic Business UPI ID (VPA) *</span>
            <input
              type="text"
              value={upiVpa}
              onChange={(e) => setUpiVpa(e.target.value)}
              placeholder="e.g. apexclinic@oksbi or 9830000000@paytm"
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            />
          </label>
          <p className="text-[11px] text-slate-500">
            Patients also see Pay-at-Clinic automatically unless paid online within 15 minutes.
          </p>
        </div>
      )}

      {choice === "pay_at_clinic" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 leading-relaxed">
          Every WhatsApp and Voice AI booking confirms immediately as <b className="text-slate-900">Pay at Clinic</b>. You can plug in a UPI ID or Razorpay anytime later if needed.
        </div>
      )}

      {choice === "gateway" && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex gap-2">
            {(["razorpay", "cashfree"] as const).map((gw) => (
              <button
                key={gw}
                type="button"
                onClick={() => setGatewayProvider(gw)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  gatewayProvider === gw ? "bg-[#2E37A4] text-white" : "bg-white border border-slate-300 text-slate-700"
                }`}
              >
                {gw}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={publicKeyId}
              onChange={(e) => setPublicKeyId(e.target.value)}
              placeholder={gatewayProvider === "razorpay" ? "rzp_live_..." : "Cashfree App ID"}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
            />
            <input
              type="password"
              value={secretKey}
              onChange={(e) => setSecretKey(e.target.value)}
              placeholder="Secret Key (Vault encrypted)"
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
            />
          </div>
        </div>
      )}

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}

      <div className="flex items-center justify-between pt-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
        >
          {busy ? "Verifying Account…" : "Save Payment Option →"}
        </button>
      </div>
    </form>
  );
}
