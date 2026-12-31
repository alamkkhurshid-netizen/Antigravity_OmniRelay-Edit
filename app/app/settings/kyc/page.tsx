"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, FileCheck2, ShieldCheck, UploadCloud, AlertCircle } from "lucide-react";

type KycDocInfo = {
  fileName: string;
  uploadedAt: string;
  signedUrl?: string | null;
};

type KycPayload = {
  clinicMode: string;
  businessName: string;
  kyc: {
    status: "not_submitted" | "submitted" | "approved" | "rejected";
    docs: Record<string, KycDocInfo>;
    dpa_accepted_at?: string | null;
    due_at?: string | null;
    rejection_reason?: string | null;
  };
};

const DOC_SLOTS = [
  {
    key: "pan",
    label: "PAN Card",
    hint: "Business PAN (Pvt Ltd/LLP) or Proprietor's Personal PAN",
    soloRequired: true,
    clinicRequired: true,
  },
  {
    key: "medical_reg",
    label: "Medical Council Registration",
    hint: "Required for solo doctors (NMC/WBMC/State Medical Council). Optional for multi-doctor clinics & diagnostic centres owned by non-doctors.",
    soloRequired: true,
    clinicRequired: false,
  },
  {
    key: "establishment_or_trade_license",
    label: "Clinical Establishment / Municipal Trade License",
    hint: "Required for multi-doctor clinics, diagnostic centres & hospitals permitting OPD services",
    soloRequired: false,
    clinicRequired: true,
  },
  {
    key: "address_proof",
    label: "Official Clinic Address Proof",
    hint: "Electricity/broadband/water bill or bank statement matching your clinic's legal name",
    soloRequired: true,
    clinicRequired: true,
  },
  {
    key: "gst_optional",
    label: "GST Registration Certificate (Optional)",
    hint: "Recommended if GST-registered; optional for smaller clinics below GST threshold",
    soloRequired: false,
    clinicRequired: false,
  },
];

export default function ClinicKycPage() {
  const [data, setData] = useState<KycPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadKyc() {
    try {
      const res = await fetch("/api/kyc", { cache: "no-store" });
      const json = (await res.json()) as KycPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load verification status.");
      setData(json);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load KYC status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/kyc", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) throw new Error(json?.error || "Could not load verification status.");
        setData(json as KycPayload);
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : "Failed to load KYC status.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleUpload(docType: string, file: File | null) {
    if (!file) return;
    setErr("");
    setMsg("");
    setUploadingKey(docType);
    try {
      const fd = new FormData();
      fd.append("docType", docType);
      fd.append("file", file);
      const res = await fetch("/api/kyc", { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      setMsg("Document uploaded securely.");
      await loadKyc();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleSubmitForReview() {
    setErr("");
    setMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit_for_review" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not submit verification.");
      setMsg("Verification documents submitted! Our compliance team reviews within 24 hours.");
      await loadKyc();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Loading Clinic Verification…</div>;
  }

  const kyc = data?.kyc;
  const isSolo = data?.clinicMode === "solo_practitioner";
  const status = kyc?.status || "not_submitted";

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
              Meta WABA, Telecom &amp; DPDP Compliance
            </span>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              Clinic Verification ({data?.businessName || "Workspace"})
            </h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
              status === "approved"
                ? "bg-emerald-100 text-emerald-800"
                : status === "submitted"
                  ? "bg-blue-100 text-blue-800"
                  : status === "rejected"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-100 text-amber-800"
            }`}
          >
            {status.replace("_", " ")}
          </span>
        </div>

        <p className="text-xs text-slate-600">
          Your inbound AI Voice and WhatsApp booking concierge are active immediately. Submitting these documents within 7 days keeps your clinic Meta/TRAI compliant and unlocks Bulk WhatsApp Campaigns &amp; Outbound Voice sweeps.
        </p>

        {kyc?.dpa_accepted_at && (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
            <span>B2B Data Processing Agreement (DPDP Act) accepted on {new Date(kyc.dpa_accepted_at).toLocaleDateString("en-IN")}.</span>
          </div>
        )}

        {status === "rejected" && kyc?.rejection_reason && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <div>
              <b>Action Needed:</b> {kyc.rejection_reason}
            </div>
          </div>
        )}
      </div>

      {msg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">{err}</div>}

      <div className="space-y-3">
        {DOC_SLOTS.map((slot) => {
          const required = isSolo ? slot.soloRequired : slot.clinicRequired;
          const uploaded = kyc?.docs?.[slot.key];
          const isBusy = uploadingKey === slot.key;
          return (
            <div key={slot.key} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-lg">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{slot.label}</span>
                  {required ? (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">Required</span>
                  ) : (
                    <span className="rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Optional</span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{slot.hint}</p>
                {uploaded && (
                  <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                    <CheckCircle2 className="size-3.5" />
                    <span>{uploaded.fileName}</span>
                    {uploaded.signedUrl && (
                      <a href={uploaded.signedUrl} target="_blank" rel="noreferrer" className="underline text-[#2E37A4]">
                        Preview
                      </a>
                    )}
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer">
                <UploadCloud className="size-4 text-[#2E37A4]" />
                <span>{isBusy ? "Uploading…" : uploaded ? "Replace File" : "Upload PDF / Image"}</span>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  disabled={isBusy || status === "approved"}
                  onChange={(e) => void handleUpload(slot.key, e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
            </div>
          );
        })}
      </div>

      {status !== "approved" && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmitForReview()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
          >
            <FileCheck2 className="size-4" />
            {submitting ? "Submitting…" : status === "submitted" ? "Re-Submit Updated Documents" : "Submit Documents for Verification"}
          </button>
        </div>
      )}
    </div>
  );
}
