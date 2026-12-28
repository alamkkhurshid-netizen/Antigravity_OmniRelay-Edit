"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2 } from "lucide-react";

const INDIA_GST_STATES: ReadonlyArray<readonly [string, string]> = [
  ["01", "01 - Jammu & Kashmir"],
  ["02", "02 - Himachal Pradesh"],
  ["03", "03 - Punjab"],
  ["04", "04 - Chandigarh"],
  ["05", "05 - Uttarakhand"],
  ["06", "06 - Haryana"],
  ["07", "07 - Delhi"],
  ["08", "08 - Rajasthan"],
  ["09", "09 - Uttar Pradesh"],
  ["10", "10 - Bihar"],
  ["11", "11 - Sikkim"],
  ["12", "12 - Arunachal Pradesh"],
  ["13", "13 - Nagaland"],
  ["14", "14 - Manipur"],
  ["15", "15 - Mizoram"],
  ["16", "16 - Tripura"],
  ["17", "17 - Meghalaya"],
  ["18", "18 - Assam"],
  ["19", "19 - West Bengal (Intra-State CGST+SGST)"],
  ["20", "20 - Jharkhand"],
  ["21", "21 - Odisha"],
  ["22", "22 - Chhattisgarh"],
  ["23", "23 - Madhya Pradesh"],
  ["24", "24 - Gujarat"],
  ["26", "26 - Dadra & Nagar Haveli and Daman & Diu"],
  ["27", "27 - Maharashtra"],
  ["29", "29 - Karnataka"],
  ["30", "30 - Goa"],
  ["31", "31 - Lakshadweep"],
  ["32", "32 - Kerala"],
  ["33", "33 - Tamil Nadu"],
  ["34", "34 - Puducherry"],
  ["35", "35 - Andaman & Nicobar Islands"],
  ["36", "36 - Telangana"],
  ["37", "37 - Andhra Pradesh"],
  ["38", "38 - Ladakh"],
];

export function GstProfileCard({
  initialGstin = "",
  initialStateCode = "19",
  initialEmail = "",
  initialAddress = "",
  initialPhone = "",
}: {
  initialGstin?: string;
  initialStateCode?: string;
  initialEmail?: string;
  initialAddress?: string;
  initialPhone?: string;
}) {
  const router = useRouter();
  const [gstin, setGstin] = useState(initialGstin);
  const [stateCode, setStateCode] = useState(initialStateCode || "19");
  const [email, setEmail] = useState(initialEmail);
  const [address, setAddress] = useState(initialAddress);
  const [phone, setPhone] = useState(initialPhone);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  function handleGstinChange(val: string) {
    const clean = val.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
    setGstin(clean);
    if (clean.length >= 2 && /^(0[1-9]|[1-2][0-9]|3[0-8])$/.test(clean.slice(0, 2))) {
      setStateCode(clean.slice(0, 2));
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gstin, state_code: stateCode, email, address, phone }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFeedback({ text: json.error || "Could not save billing details.", isError: true });
        return;
      }
      setFeedback({ text: "Tax & GST profile saved. Future invoices will reflect these details.", isError: false });
      router.refresh();
    } catch {
      setFeedback({ text: "Network error saving billing profile.", isError: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={saveProfile} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2E37A4]">
            <FileCheck2 className="size-3.5" />
            GST &amp; Tax Invoice Profile
          </span>
          <h3 className="mt-1 text-base font-bold text-slate-900">Clinic Legal &amp; Place-of-Supply Details</h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Determines CGST+SGST vs IGST on GST tax invoices and prints your GSTIN for Input Tax Credit (ITC).
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-700">
          Clinic GSTIN (optional)
          <input
            type="text"
            value={gstin}
            onChange={(e) => handleGstinChange(e.target.value)}
            placeholder="e.g. 27ABCDE1234F1Z5"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          />
        </label>

        <label className="text-xs font-semibold text-slate-700">
          Place of Supply (State)
          <select
            value={stateCode}
            onChange={(e) => setStateCode(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          >
            {INDIA_GST_STATES.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs font-semibold text-slate-700">
          Accounts / Invoice Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="accounts@yourclinic.com"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          />
        </label>

        <label className="text-xs font-semibold text-slate-700">
          Billing Contact Phone
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98XXXXXXXX"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          />
        </label>

        <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
          Registered Facility Address
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, City, PIN Code"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E37A4] focus:outline-none"
          />
        </label>
      </div>

      {feedback && (
        <p className={`text-xs font-medium ${feedback.isError ? "text-rose-700" : "text-emerald-700"}`}>
          {feedback.text}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#2E37A4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#232a82] cursor-pointer disabled:opacity-60"
        >
          {busy ? "Saving…" : "Save GST & Billing Details"}
        </button>
      </div>
    </form>
  );
}
