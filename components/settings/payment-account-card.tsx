"use client";

import { useEffect, useState } from "react";
import { Building2, CheckCircle2, CreditCard, Landmark, QrCode, ShieldCheck, Split } from "lucide-react";

type ConnectionInfo = {
  provider: "razorpay" | "cashfree" | "upi_direct";
  settlement_mode: "direct_byo" | "platform_split" | "direct_upi";
  status: string;
  account_label: string | null;
  public_key_id: string | null;
  split_account_id: string | null;
  platform_fee_bps: number;
  upi_vpa: string | null;
  upi_merchant_name: string | null;
  settlement_bank_last4: string | null;
  settlement_ifsc: string | null;
  has_secret_stored: boolean;
};

export function PaymentAccountCard({ onConnected }: { onConnected?: () => void }) {
  const [active, setActive] = useState<ConnectionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const [settlementMode, setSettlementMode] = useState<"direct_byo" | "direct_upi" | "platform_split">("direct_byo");
  const [provider, setProvider] = useState<"razorpay" | "cashfree" | "upi_direct">("razorpay");
  const [publicKeyId, setPublicKeyId] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [splitAccountId, setSplitAccountId] = useState("");
  const [upiVpa, setUpiVpa] = useState("");
  const [upiMerchantName, setUpiMerchantName] = useState("");
  const [bankLast4, setBankLast4] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [mode, setMode] = useState<"live" | "test">("live");

  async function loadStatus() {
    setLoading(true);
    try {
      const res = await fetch("/api/settings/payment-account", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { active: ConnectionInfo | null };
      setActive(json.active);
      if (json.active) {
        setSettlementMode(json.active.settlement_mode);
        setProvider(json.active.provider);
        setPublicKeyId(json.active.public_key_id || "");
        setSplitAccountId(json.active.split_account_id || "");
        setUpiVpa(json.active.upi_vpa || "");
        setUpiMerchantName(json.active.upi_merchant_name || "");
        setBankLast4(json.active.settlement_bank_last4 || "");
        setIfsc(json.active.settlement_ifsc || "");
        setMode(json.active.status === "test" ? "test" : "live");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let activeFlag = true;
    fetch("/api/settings/payment-account", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { active?: ConnectionInfo | null } | null) => {
        if (!activeFlag || !json) return;
        const conn = json.active ?? null;
        setActive(conn);
        if (conn) {
          setSettlementMode(conn.settlement_mode);
          setProvider(conn.provider);
          setPublicKeyId(conn.public_key_id || "");
          setSplitAccountId(conn.split_account_id || "");
          setUpiVpa(conn.upi_vpa || "");
          setUpiMerchantName(conn.upi_merchant_name || "");
          setBankLast4(conn.settlement_bank_last4 || "");
          setIfsc(conn.settlement_ifsc || "");
          setMode(conn.status === "test" ? "test" : "live");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (activeFlag) setLoading(false);
      });
    return () => {
      activeFlag = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const effectiveProvider = settlementMode === "direct_upi" ? "upi_direct" : provider === "upi_direct" ? "razorpay" : provider;
    try {
      const res = await fetch("/api/settings/payment-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: effectiveProvider,
          settlementMode,
          publicKeyId,
          secretKey,
          splitAccountId,
          upiVpa,
          upiMerchantName,
          bankLast4,
          ifsc,
          mode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ text: json.error || "Could not verify or save payment account.", isError: true });
        return;
      }
      setSecretKey("");
      setMessage({
        text: "Patient payment settlement account verified and connected! You can now enable Full Online & Online Deposit per doctor/service.",
        isError: false,
      });
      await loadStatus();
      onConnected?.();
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/settings/payment-account", { method: "DELETE" });
      if (res.ok) {
        setActive(null);
        setMessage({ text: "Online payment settlement disconnected. Pay at Clinic remains active.", isError: false });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      id="hospital-payment-settlement"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-teal-800 border border-teal-200">
            <Landmark className="size-3.5" /> Direct Hospital &amp; Clinic Settlements
          </span>
          <h3 className="mt-2 text-lg font-bold text-slate-900">
            Receive Patient Consultation Payments Directly
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
            Connect your hospital&apos;s own Razorpay / Cashfree merchant keys, Clinic UPI ID (0% fee), or Razorpay Route / Cashfree Split account so patient consultation fees settle directly into your clinic&apos;s bank account.
          </p>
        </div>
        {active && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
            <span>{active.account_label || "Connected"} ({active.status.toUpperCase()})</span>
          </div>
        )}
      </div>

      {/* Mode Selector: All 3 direct settlement paths */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setSettlementMode("direct_byo");
            if (provider === "upi_direct") setProvider("razorpay");
          }}
          className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
            settlementMode === "direct_byo" ? "border-[#2E37A4] bg-[#EEF0FA]/50" : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <CreditCard className="size-4 text-[#2E37A4]" />
          <b className="mt-2 text-sm text-slate-900">Own Razorpay / Cashfree</b>
          <span className="mt-0.5 text-xs text-slate-600">100% direct to your merchant bank (Vault encrypted)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettlementMode("direct_upi");
            setProvider("upi_direct");
          }}
          className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
            settlementMode === "direct_upi" ? "border-[#0F766E] bg-teal-50/60" : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <QrCode className="size-4 text-[#0F766E]" />
          <b className="mt-2 text-sm text-slate-900">Direct Clinic UPI ID</b>
          <span className="mt-0.5 text-xs text-slate-600">0% TDR fees · Dynamic QR + GPay/PhonePe intent + UTR</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettlementMode("platform_split");
            if (provider === "upi_direct") setProvider("razorpay");
          }}
          className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition cursor-pointer ${
            settlementMode === "platform_split" ? "border-indigo-600 bg-indigo-50/50" : "border-slate-200 hover:border-slate-300"
          }`}
        >
          <Split className="size-4 text-indigo-700" />
          <b className="mt-2 text-sm text-slate-900">Route / Easy Split Account</b>
          <span className="mt-0.5 text-xs text-slate-600">Auto-transfer via Razorpay Route (`acc_...`) or Cashfree Vendor</span>
        </button>
      </div>

      {!loading && (
        <form onSubmit={handleSave} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          {settlementMode !== "direct_upi" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Payment Gateway</label>
                <select
                  value={provider === "upi_direct" ? "razorpay" : provider}
                  onChange={(e) => setProvider(e.target.value as "razorpay" | "cashfree")}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="razorpay">Razorpay</option>
                  <option value="cashfree">Cashfree Payments</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Environment</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "live" | "test")}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="live">Live Production</option>
                  <option value="test">Test / Sandbox</option>
                </select>
              </div>
            </div>
          )}

          {settlementMode === "direct_byo" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {provider === "cashfree" ? "Cashfree App ID *" : "Razorpay Key ID *"}
                </label>
                <input
                  type="text"
                  required
                  value={publicKeyId}
                  onChange={(e) => setPublicKeyId(e.target.value)}
                  placeholder={provider === "cashfree" ? "TEST... or production App ID" : "rzp_live_... or rzp_test_..."}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {provider === "cashfree" ? "Cashfree Secret Key" : "Razorpay Key Secret"}{active?.has_secret_stored ? " (Saved in Vault)" : " *"}
                </label>
                <input
                  type="password"
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder={active?.has_secret_stored ? "Leave blank to keep stored secret" : "Enter API Secret Key"}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          {settlementMode === "platform_split" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {provider === "cashfree" ? "Cashfree Easy Split Vendor ID *" : "Razorpay Route Linked Account ID (`acc_...`) *"}
              </label>
              <input
                type="text"
                required
                value={splitAccountId}
                onChange={(e) => setSplitAccountId(e.target.value)}
                placeholder={provider === "cashfree" ? "vendor_clinic_001" : "acc_XXXXXXXXXXXXXX"}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>
          )}

          {settlementMode === "direct_upi" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Clinic / Hospital UPI ID (VPA) *</label>
                <input
                  type="text"
                  required
                  value={upiVpa}
                  onChange={(e) => setUpiVpa(e.target.value)}
                  placeholder="hospitalname@icici"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Account Display Name *</label>
                <input
                  type="text"
                  required
                  value={upiMerchantName}
                  onChange={(e) => setUpiMerchantName(e.target.value)}
                  placeholder="e.g. Neoclinic Healthcare LLP"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Settlement Bank Last 4 Digits (Optional)</label>
              <input
                type="text"
                maxLength={4}
                value={bankLast4}
                onChange={(e) => setBankLast4(e.target.value.replace(/\D/g, ""))}
                placeholder="e.g. 4821"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Bank IFSC (Optional Reference)</label>
              <input
                type="text"
                maxLength={11}
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                placeholder="e.g. HDFC0001234"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Secrets encrypted in Supabase Vault · Patient money settles directly to your hospital account
            </span>
            <div className="flex items-center gap-2">
              {active && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDisconnect}
                  className="rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  Disconnect
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E37A4] px-4 py-2 text-xs font-bold text-white hover:bg-[#232a82] disabled:opacity-60 cursor-pointer"
              >
                <Building2 className="size-3.5" />
                {saving ? "Verifying & Saving…" : "Verify & Save Payment Account"}
              </button>
            </div>
          </div>

          {message && (
            <p className={`text-xs font-semibold ${message.isError ? "text-rose-700" : "text-emerald-700"}`} role="status">
              {message.text}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
