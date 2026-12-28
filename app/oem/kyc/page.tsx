"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, ShieldCheck, XCircle } from "lucide-react";

type KycItem = {
  organization_id: string;
  organizationName: string;
  clinicMode: string;
  email: string | null;
  primaryPhone: string | null;
  whatsappDisplayName: string | null;
  whatsappNumber: string | null;
  status: string;
  dpa_accepted_at: string | null;
  dpa_ip: string | null;
  due_at: string | null;
  rejection_reason: string | null;
  docs: Record<string, { fileName: string; signedUrl?: string | null; uploadedAt: string }>;
};

export default function OemKycQueuePage() {
  const [items, setItems] = useState<KycItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  async function loadQueue() {
    try {
      const res = await fetch("/api/oem/kyc", { cache: "no-store" });
      const json = (await res.json()) as { items?: KycItem[]; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to load KYC queue.");
      setItems(json.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load queue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/oem/kyc", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok) throw new Error(json?.error || "Failed to load KYC queue.");
        setItems((json?.items as KycItem[]) || []);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function decide(organizationId: string, decision: "approve" | "reject") {
    setError("");
    setBusyId(organizationId);
    try {
      const res = await fetch("/api/oem/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          decision,
          reason: decision === "reject" ? rejectReasons[organizationId] || "" : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Action failed.");
      await loadQueue();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-black uppercase tracking-widest text-[#1bc5a8]">
          DPDP · Meta WABA · Telecom Compliance
        </span>
        <h1 className="mt-1 text-2xl font-bold text-white">Clinic KYC &amp; Verification Queue</h1>
        <p className="mt-1 text-sm text-slate-400">
          Review uploaded PAN, Medical Council Registration, Clinical License &amp; Address Proof before unlocking bulk outreach.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-800 bg-rose-950/60 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-400">Loading KYC queue…</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          No clinic KYC records yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const docEntries = Object.entries(item.docs || {});
            return (
              <div key={item.organization_id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">{item.organizationName}</h2>
                    <p className="text-xs text-slate-400">
                      {item.clinicMode} · {item.email || "No email"} · {item.primaryPhone || "No phone"}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      WABA Name: <b className="text-slate-200">{item.whatsappDisplayName || "Not connected"}</b> ({item.whatsappNumber || "—"}) · DPA:{" "}
                      {item.dpa_accepted_at ? `Accepted (${item.dpa_ip || "logged"})` : "Pending"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                      item.status === "approved"
                        ? "bg-emerald-950 text-emerald-300 border border-emerald-700"
                        : item.status === "submitted"
                          ? "bg-blue-950 text-blue-300 border border-blue-700"
                          : item.status === "rejected"
                            ? "bg-rose-950 text-rose-300 border border-rose-700"
                            : "bg-amber-950 text-amber-300 border border-amber-700"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                {docEntries.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {docEntries.map(([docKey, doc]) => (
                      <a
                        key={docKey}
                        href={doc.signedUrl || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <ShieldCheck className="size-3.5 text-[#1bc5a8]" />
                        <span>{docKey}: {doc.fileName}</span>
                        <ExternalLink className="size-3 opacity-70" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No documents uploaded yet.</p>
                )}

                {item.status !== "approved" && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={busyId === item.organization_id}
                      onClick={() => void decide(item.organization_id, "approve")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-3.5" />
                      Approve KYC
                    </button>
                    <input
                      type="text"
                      value={rejectReasons[item.organization_id] || ""}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [item.organization_id]: e.target.value }))
                      }
                      placeholder="Rejection reason (e.g. Address proof blurry or mismatched)"
                      className="h-8 flex-1 min-w-[220px] rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busyId === item.organization_id}
                      onClick={() => void decide(item.organization_id, "reject")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-600 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="size-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
