"use client";

import { useState } from "react";
import { Banknote, Check, CheckCircle2, CreditCard, QrCode } from "lucide-react";

const UPI_VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;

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
  const isPayAtClinicOnlyExisting = alreadyConnectedLabel === "Pay at Clinic";
  const hasExistingOnline = Boolean(alreadyConnectedLabel && !isPayAtClinicOnlyExisting);
  const initialVpaMatch = alreadyConnectedLabel?.match(/\(([^)@]+@[^)]+)\)/);

  const [enableUpi, setEnableUpi] = useState(!alreadyConnectedLabel || Boolean(initialVpaMatch));
  const [enablePayAtClinic, setEnablePayAtClinic] = useState(true);
  const [enableGateway, setEnableGateway] = useState(
    Boolean(hasExistingOnline && /razorpay|cashfree/i.test(alreadyConnectedLabel || ""))
  );

  const [upiVpa, setUpiVpa] = useState(initialVpaMatch?.[1] || "");
  const [gatewayProvider, setGatewayProvider] = useState<"razorpay" | "cashfree">(
    /cashfree/i.test(alreadyConnectedLabel || "") ? "cashfree" : "razorpay"
  );
  const [cashfreeMode, setCashfreeMode] = useState<"live" | "test">("live");
  const [publicKeyId, setPublicKeyId] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const hasOnline = enableUpi || enableGateway;

  function toggleUpi() {
    setError("");
    setEnableUpi((prev) => {
      const next = !prev;
      if (next) setEnableGateway(false);
      if (!next && !enablePayAtClinic && !enableGateway) setEnablePayAtClinic(true);
      return next;
    });
  }

  function togglePayAtClinic() {
    setError("");
    setEnablePayAtClinic((prev) => {
      const next = !prev;
      if (!next && !enableUpi && !enableGateway) setEnableUpi(true);
      return next;
    });
  }

  function toggleGateway() {
    setError("");
    setEnableGateway((prev) => {
      const next = !prev;
      if (next) setEnableUpi(false);
      if (!next && !enableUpi && !enablePayAtClinic) setEnablePayAtClinic(true);
      return next;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!enablePayAtClinic && !hasOnline) {
      setError("Select at least one payment option for patients.");
      return;
    }

    if (enableUpi && !UPI_VPA_RE.test(upiVpa.trim()) && !hasExistingOnline) {
      setError("Enter a valid Clinic UPI ID (e.g. apolloclinic@okhdfcbank), or uncheck Direct Clinic UPI.");
      return;
    }

    if (enableGateway && (!publicKeyId.trim() || !secretKey.trim()) && !hasExistingOnline) {
      setError("Enter both Public Key ID and Secret Key for your gateway, or uncheck Razorpay / Cashfree.");
      return;
    }

    setBusy(true);
    try {
      const labels: string[] = [];

      // Case 1: Only Pay at Clinic selected
      if (!hasOnline && enablePayAtClinic) {
        const res = await fetch("/api/settings/payment-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            payAtClinicOnly: true,
            allowPayAtClinic: true,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(json.error || "Could not update clinic payment mode.");
          setBusy(false);
          return;
        }
        onSaved("Pay at Clinic");
        return;
      }

      // Case 2: Online option enabled (Direct UPI OR Razorpay/Cashfree), optionally combined with Pay at Clinic
      if (enableUpi && UPI_VPA_RE.test(upiVpa.trim())) {
        const resUpi = await fetch("/api/settings/payment-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "upi_direct",
            settlementMode: "direct_upi",
            upiVpa: upiVpa.trim(),
            upiMerchantName: clinicName || "SynthyCon Clinic",
            allowPayAtClinic: enablePayAtClinic,
          }),
        });
        const json = (await resUpi.json().catch(() => ({}))) as { error?: string };
        if (!resUpi.ok) {
          setError(json.error || "Could not verify Clinic UPI ID.");
          setBusy(false);
          return;
        }
        labels.push(`UPI (${upiVpa.trim()})`);
      } else if (enableGateway && publicKeyId.trim() && secretKey.trim()) {
        const gwMode = gatewayProvider === "cashfree" ? cashfreeMode : publicKeyId.trim().startsWith("rzp_test_") ? "test" : "live";
        const resGw = await fetch("/api/settings/payment-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: gatewayProvider,
            settlementMode: "direct_byo",
            publicKeyId: publicKeyId.trim(),
            secretKey: secretKey.trim(),
            mode: gwMode,
            allowPayAtClinic: enablePayAtClinic,
          }),
        });
        const json = (await resGw.json().catch(() => ({}))) as { error?: string };
        if (!resGw.ok) {
          setError(json.error || "Could not verify gateway API keys.");
          setBusy(false);
          return;
        }
        labels.push(gatewayProvider === "razorpay" ? "Razorpay" : "Cashfree");
      } else if (hasExistingOnline && alreadyConnectedLabel) {
        // Keep existing online connection, still explicitly update Pay at Clinic preference
        const resToggle = await fetch("/api/settings/payment-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            updatePayAtClinicOnly: true,
            allowPayAtClinic: enablePayAtClinic,
          }),
        });
        if (!resToggle.ok) {
          const json = (await resToggle.json().catch(() => ({}))) as { error?: string };
          setError(json.error || "Could not update Pay at Clinic option.");
          setBusy(false);
          return;
        }
        labels.push(alreadyConnectedLabel.replace(/\s*\+\s*Pay at Clinic$/i, "").trim());
      }

      if (enablePayAtClinic && !labels.some((l) => /Pay at Clinic/i.test(l))) {
        labels.push("Pay at Clinic");
      }

      onSaved(labels.join(" + ") || "Configured");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save payment settings.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Patient Collections · Multi-Select
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          How should patients pay your clinic?
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Select one or more options—most clinics enable both <b className="text-slate-700">Direct UPI</b> and <b className="text-slate-700">Pay at Clinic</b>.
        </p>
      </div>

      {alreadyConnectedLabel && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span>Active settlement: {alreadyConnectedLabel}</span>
        </div>
      )}

      {/* Multi-Select Option Cards */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={toggleUpi}
          aria-pressed={enableUpi}
          className={`relative flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            enableUpi ? "border-[#0F766E] bg-teal-50/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <span
            className={`absolute right-2.5 top-2.5 grid size-4 place-items-center rounded border ${
              enableUpi ? "border-[#0F766E] bg-[#0F766E] text-white" : "border-slate-300 bg-white"
            }`}
          >
            {enableUpi && <Check className="size-3 stroke-[3]" />}
          </span>
          <QrCode className="size-4 text-[#0F766E]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Direct Clinic UPI</b>
          <span className="mt-0.5 text-[11px] text-slate-500">0% fee · Instant QR &amp; intent</span>
        </button>

        <button
          type="button"
          onClick={togglePayAtClinic}
          aria-pressed={enablePayAtClinic}
          className={`relative flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            enablePayAtClinic ? "border-[#2E37A4] bg-[#EEF0FA]/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <span
            className={`absolute right-2.5 top-2.5 grid size-4 place-items-center rounded border ${
              enablePayAtClinic ? "border-[#2E37A4] bg-[#2E37A4] text-white" : "border-slate-300 bg-white"
            }`}
          >
            {enablePayAtClinic && <Check className="size-3 stroke-[3]" />}
          </span>
          <Banknote className="size-4 text-[#2E37A4]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Pay at Clinic Desk</b>
          <span className="mt-0.5 text-[11px] text-slate-500">Collect on OPD arrival</span>
        </button>

        <button
          type="button"
          onClick={toggleGateway}
          aria-pressed={enableGateway}
          className={`relative flex flex-col items-start rounded-xl border-2 p-3 text-left transition cursor-pointer ${
            enableGateway ? "border-[#2E37A4] bg-[#EEF0FA]/70" : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <span
            className={`absolute right-2.5 top-2.5 grid size-4 place-items-center rounded border ${
              enableGateway ? "border-[#2E37A4] bg-[#2E37A4] text-white" : "border-slate-300 bg-white"
            }`}
          >
            {enableGateway && <Check className="size-3 stroke-[3]" />}
          </span>
          <CreditCard className="size-4 text-[#2E37A4]" />
          <b className="mt-2 text-xs font-semibold text-slate-900">Razorpay / Cashfree</b>
          <span className="mt-0.5 text-[11px] text-slate-500">Cards &amp; NetBanking keys</span>
        </button>
      </div>

      {/* Inline Inputs for Checked Options */}
      {enableUpi && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 space-y-1.5">
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Clinic Business UPI ID (VPA) *</span>
            <input
              type="text"
              value={upiVpa}
              onChange={(e) => setUpiVpa(e.target.value)}
              placeholder="e.g. apolloclinic@oksbi or 9830000000@paytm"
              className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            />
          </label>
        </div>
      )}

      {enableGateway && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">Direct Gateway Credentials</span>
            <div className="flex items-center gap-1.5">
              {(["razorpay", "cashfree"] as const).map((gw) => (
                <button
                  key={gw}
                  type="button"
                  onClick={() => setGatewayProvider(gw)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                    gatewayProvider === gw ? "bg-[#2E37A4] text-white" : "bg-white border border-slate-300 text-slate-700"
                  }`}
                >
                  {gw}
                </button>
              ))}
              {gatewayProvider === "cashfree" && (
                <select
                  value={cashfreeMode}
                  onChange={(e) => setCashfreeMode(e.target.value as "live" | "test")}
                  className="h-7 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700"
                >
                  <option value="live">Live</option>
                  <option value="test">Sandbox</option>
                </select>
              )}
            </div>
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

      {/* Live Booking Rule Summary Based on Selected Checkboxes */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
        {hasOnline && enablePayAtClinic ? (
          <span>
            <b className="text-slate-900">Hybrid Flow Active:</b> Patients can choose <b className="text-slate-900">Pay Online</b> or <b className="text-slate-900">Pay at Clinic</b> on WhatsApp &amp; Voice AI. If online payment is skipped within 15 minutes, it safely confirms as Pay at Clinic.
          </span>
        ) : hasOnline ? (
          <span>
            <b className="text-slate-900">Prepaid Online Only:</b> Patients must pay online via your {enableGateway ? gatewayProvider.toUpperCase() : "Clinic UPI"} within 15 minutes or the slot automatically releases.
          </span>
        ) : (
          <span>
            <b className="text-slate-900">Pay at Clinic Only:</b> Every WhatsApp and Voice AI booking confirms immediately for in-clinic payment.
          </span>
        )}
      </div>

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
          {busy ? "Verifying & Saving…" : "Save Payment Options →"}
        </button>
      </div>
    </form>
  );
}
