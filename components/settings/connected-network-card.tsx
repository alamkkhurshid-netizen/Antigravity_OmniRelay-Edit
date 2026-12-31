"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Building2, CalendarOff, Check, Link2, Loader2, Stethoscope, X } from "lucide-react";

type NetworkLink = {
  id: string;
  doctor_id: string;
  organization_id: string;
  resource_id?: string | null;
  role: "owner" | "visiting";
  status: "pending" | "active" | "revoked";
  payment_mode: "online_and_offline" | "pay_at_clinic";
  travel_buffer_mins: number;
  doctor?: { doc_code: string; full_name: string; specialty?: string; personal_bot_active?: boolean };
  org?: { name: string; cln_code: string };
};

export function ConnectedNetworkCard() {
  const [loading, setLoading] = useState(true);
  const [orgInfo, setOrgInfo] = useState<{ id: string; name: string; cln_code: string | null } | null>(null);
  const [myDoctor, setMyDoctor] = useState<{ id: string; doc_code: string; full_name: string; specialty?: string; personal_bot_active?: boolean } | null>(null);
  const [clinicLinks, setClinicLinks] = useState<NetworkLink[]>([]);
  const [myDoctorLinks, setMyDoctorLinks] = useState<NetworkLink[]>([]);
  const [clinicResources, setClinicResources] = useState<Array<{ id: string; name: string; resource_type: string }>>([]);

  // Forms
  const [docCodeInput, setDocCodeInput] = useState("");
  const [lookedUpDoc, setLookedUpDoc] = useState<{ doc_code: string; full_name: string; specialty?: string; claim_status?: string } | null>(null);
  const [inviteRole, setInviteRole] = useState<"visiting" | "owner">("visiting");
  const [inviteResourceId, setInviteResourceId] = useState("");
  const [travelBuffer, setTravelBuffer] = useState("30");
  const [clnCodeInput, setClnCodeInput] = useState("");
  const [bufferWarningOpen, setBufferWarningOpen] = useState(false);

  // Reg-based Doctor Claim state
  const [regClaimInput, setRegClaimInput] = useState("");
  const [regChallenge, setRegChallenge] = useState<{ token: string; maskedPhone: string; docCode: string } | null>(null);
  const [regOtp, setRegOtp] = useState("");

  // New / CSV doctor auto-provisioning state
  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocPhone, setNewDocPhone] = useState("");
  const [newDocEmail, setNewDocEmail] = useState("");
  const [newDocSpecialty, setNewDocSpecialty] = useState("General Medicine");
  const [newDocStart, setNewDocStart] = useState("10:00");
  const [newDocEnd, setNewDocEnd] = useState("18:00");

  // Holiday Cascade state
  const [holidayScope, setHolidayScope] = useState<"all" | "selected">("all");
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);
  const [holidayStart, setHolidayStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [holidayEnd, setHolidayEnd] = useState(() => new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 16));
  const [holidayImpact, setHolidayImpact] = useState<{ total_affected: number; clinic_breakdown: Array<{ organization_id: string; clinic_name: string; count: number }> } | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const loadNetwork = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/network", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setOrgInfo(json.organization ?? null);
      setMyDoctor(json.my_doctor ?? null);
      setClinicLinks(Array.isArray(json.clinic_links) ? json.clinic_links : []);
      setMyDoctorLinks(Array.isArray(json.my_doctor_links) ? json.my_doctor_links : []);
      setClinicResources(Array.isArray(json.clinic_resources) ? json.clinic_resources : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void loadNetwork(), 0);
    return () => window.clearTimeout(id);
  }, [loadNetwork]);

  async function postNetwork(payload: Record<string, unknown>) {
    setBusy(true);
    setStatusMsg("");
    try {
      const res = await fetch("/api/network", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg(String(json.error || "Action failed."));
        return null;
      }
      await loadNetwork();
      return json;
    } finally {
      setBusy(false);
    }
  }

  async function handleInviteDoctor(skipBufferCheck = false) {
    if (!docCodeInput.trim()) return;
    if (!skipBufferCheck && Number(travelBuffer) < 30) {
      setBufferWarningOpen(true);
      return;
    }
    setBufferWarningOpen(false);
    const res = await postNetwork({
      action: "invite_doc_by_code",
      doc_code: docCodeInput.trim().toUpperCase(),
      role: inviteRole,
      resource_id: inviteResourceId || null,
      travel_buffer_mins: Number(travelBuffer),
    });
    if (res?.ok) {
      setDocCodeInput("");
      setStatusMsg("Invitation sent! Waiting for doctor approval on their DOC-ID.");
    }
  }

  if (loading) {
    return (
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Loading Synthycon Network IDs...
      </div>
    );
  }

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-xl bg-[#2E37A4]/10 text-[#2E37A4] grid place-items-center">
            <Link2 className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Connected Healthcare Network (CLN-ID · DOC-ID)
            </h2>
            <p className="text-xs text-slate-500">
              Link visiting or owned doctors by portable ID with automatic slot locking &amp; Pay-at-Clinic rules.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {orgInfo?.cln_code && (
            <span className="px-3 py-1 rounded-lg bg-[#071426] text-[#5eead4] text-xs font-mono font-extrabold">
              {orgInfo.cln_code}
            </span>
          )}
          {myDoctor?.doc_code ? (
            <div className="flex items-center gap-1.5">
              <span className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-extrabold">
                {myDoctor.doc_code} ({myDoctor.personal_bot_active ? "₹999+ Core" : "₹0 Visiting"})
              </span>
              <a
                href="/app/my-chambers"
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                All Chambers Today
              </a>
              <a
                href={`/doc/${myDoctor.doc_code}`}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-[#2E37A4] text-white text-xs font-bold hover:bg-[#076da0]"
              >
                My Chamber Link
              </a>
            </div>
          ) : regChallenge ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5">
              <span className="text-[11px] font-semibold text-emerald-900">
                OTP sent to {regChallenge.maskedPhone} ({regChallenge.docCode})
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={regOtp}
                onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="6-digit OTP"
                className="w-24 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-mono"
              />
              <button
                type="button"
                disabled={busy || regOtp.length !== 6}
                onClick={async () => {
                  const res = await fetch("/api/network", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "claim_by_reg_verify_otp",
                      challenge_token: regChallenge.token,
                      otp: regOtp,
                    }),
                  });
                  const json = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    setStatusMsg(String(json.error || "Invalid OTP."));
                  } else {
                    setRegChallenge(null);
                    setRegOtp("");
                    setStatusMsg(`Doctor ID ${regChallenge.docCode} claimed & linked to your clinics!`);
                    await loadNetwork();
                  }
                }}
                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-50"
              >
                Verify &amp; Claim
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={regClaimInput}
                onChange={(e) => setRegClaimInput(e.target.value.toUpperCase())}
                placeholder="Reg No. (e.g. WBMC-58412)"
                className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const trimmed = regClaimInput.trim();
                  if (!trimmed) {
                    await postNetwork({ action: "register_doctor_profile" });
                    return;
                  }
                  setBusy(true);
                  setStatusMsg("");
                  try {
                    const res = await fetch("/api/network", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "claim_by_reg_request_otp", registration_number: trimmed }),
                    });
                    const json = await res.json().catch(() => ({}));
                    if (res.status === 404) {
                      await postNetwork({ action: "register_doctor_profile", registration_number: trimmed });
                    } else if (!res.ok) {
                      setStatusMsg(String(json.error || "Could not verify registration number."));
                    } else {
                      setRegChallenge({
                        token: String(json.challenge_token),
                        maskedPhone: String(json.masked_phone),
                        docCode: String(json.doc_code),
                      });
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#2E37A4] text-white text-xs font-bold hover:bg-[#242c8a] cursor-pointer"
              >
                {regClaimInput.trim() ? "Claim by Reg No." : "+ Generate My DOC-ID"}
              </button>
            </div>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-900">
          {statusMsg}
        </div>
      )}

      {/* 30-Minute Chamber Gap Warning Modal */}
      {bufferWarningOpen && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
            <AlertTriangle className="size-4 text-amber-600" />
            Chamber Gap Under 30 Minutes — Confirmation Required
          </div>
          <p className="text-xs text-amber-800">
            You set a {travelBuffer}-minute buffer between chambers (under 30 mins). This may leave minimal travel time between clinics. Are you sure you want to proceed?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleInviteDoctor(true)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold"
            >
              Yes, Proceed
            </button>
            <button
              type="button"
              onClick={() => setBufferWarningOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold text-amber-900"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Clinic Side: Invite Doctor by DOC-ID */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Building2 className="size-3.5 text-[#2E37A4]" /> Link a Doctor to {orgInfo?.name}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="col-span-2 flex gap-1.5">
              <input
                value={docCodeInput}
                onChange={(e) => {
                  setDocCodeInput(e.target.value);
                  setLookedUpDoc(null);
                }}
                placeholder="DOC-XXXXXX"
                className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono uppercase"
              />
              <button
                type="button"
                disabled={busy || !docCodeInput.trim()}
                onClick={async () => {
                  const res = await postNetwork({ action: "lookup_doc_by_code", doc_code: docCodeInput.trim().toUpperCase() });
                  if (res?.doctor) setLookedUpDoc(res.doctor);
                }}
                className="px-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold disabled:opacity-50"
              >
                Fetch
              </button>
            </div>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as "visiting" | "owner")}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
            >
              <option value="visiting">Visiting (Pay at Clinic)</option>
              <option value="owner">Owner (Online + Offline)</option>
            </select>
            <input
              type="number"
              min={0}
              max={180}
              value={travelBuffer}
              onChange={(e) => setTravelBuffer(e.target.value)}
              placeholder="Buffer mins"
              title="Travel buffer between chambers (mins)"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          {lookedUpDoc && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs text-emerald-900 flex items-center justify-between">
              <span>
                <strong>{lookedUpDoc.full_name}</strong> · {lookedUpDoc.specialty || "Consultant"}
              </span>
              <span className="font-mono text-xs uppercase">{lookedUpDoc.claim_status || "claimed"}</span>
            </div>
          )}
          {clinicResources.length > 0 && (
            <select
              value={inviteResourceId}
              onChange={(e) => setInviteResourceId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Map to local chamber / doctor calendar (optional)…</option>
              {clinicResources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.resource_type})
                </option>
              ))}
            </select>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !docCodeInput.trim()}
              onClick={() => void handleInviteDoctor(false)}
              className="flex-1 h-8 rounded-lg bg-[#071426] hover:bg-[#0B2A4A] text-white text-xs font-bold disabled:opacity-50"
            >
              Send Doctor Link Invite
            </button>
            <button
              type="button"
              onClick={() => setShowAddDoctor((v) => !v)}
              className="px-3 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold"
            >
              {showAddDoctor ? "Hide New/CSV" : "+ New / CSV"}
            </button>
          </div>

          {showAddDoctor && (
            <div className="rounded-lg border border-sky-200 bg-white p-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">
                Auto-Assign DOC-ID for New Doctors (Manual or CSV)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  placeholder="Dr. Full Name"
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
                <input
                  value={newDocPhone}
                  onChange={(e) => setNewDocPhone(e.target.value)}
                  placeholder="Phone (+91...)"
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
                <input
                  value={newDocEmail}
                  onChange={(e) => setNewDocEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
                <input
                  value={newDocSpecialty}
                  onChange={(e) => setNewDocSpecialty(e.target.value)}
                  placeholder="Specialty"
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
                <input
                  type="time"
                  value={newDocStart}
                  onChange={(e) => setNewDocStart(e.target.value)}
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
                <input
                  type="time"
                  value={newDocEnd}
                  onChange={(e) => setNewDocEnd(e.target.value)}
                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy || !newDocName.trim()}
                  onClick={async () => {
                    const res = await postNetwork({
                      action: "bulk_provision_doctors",
                      doctors: [
                        {
                          full_name: newDocName.trim(),
                          phone_e164: newDocPhone.trim(),
                          email: newDocEmail.trim(),
                          specialty: newDocSpecialty.trim(),
                          start_time: newDocStart,
                          end_time: newDocEnd,
                          role: "visiting",
                        },
                      ],
                    });
                    if (res?.ok && Array.isArray(res.provisioned) && res.provisioned[0]) {
                      setStatusMsg(`Auto-assigned ${res.provisioned[0].doc_code} to ${res.provisioned[0].full_name}!`);
                      setNewDocName("");
                      setNewDocPhone("");
                      setNewDocEmail("");
                    }
                  }}
                  className="px-3 py-1.5 rounded bg-[#2E37A4] text-white text-xs font-bold disabled:opacity-50"
                >
                  Add &amp; Auto-Assign DOC-ID
                </button>
                <label className="cursor-pointer px-2.5 py-1.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700">
                  Upload CSV (name,phone,email,specialty,start,end)
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const text = await file.text();
                      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                      const rows = lines.slice(lines[0]?.toLowerCase().includes("name") ? 1 : 0).map((line) => {
                        const [full_name, phone_e164, email, specialty, start_time, end_time] = line.split(",").map((c) => c.trim());
                        return { full_name, phone_e164, email, specialty, start_time, end_time, role: "visiting" };
                      });
                      const res = await postNetwork({ action: "bulk_provision_doctors", doctors: rows });
                      if (res?.ok && Array.isArray(res.provisioned)) {
                        setStatusMsg(`Imported ${res.provisioned.length} doctor(s) with auto-assigned DOC-IDs.`);
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {clinicLinks.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {clinicLinks.map((lnk) => (
                <div
                  key={lnk.id}
                  className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-slate-900">{lnk.doctor?.full_name || "Doctor"}</strong>{" "}
                      <span className="font-mono text-slate-400">{lnk.doctor?.doc_code}</span>
                      <div className="text-xs text-slate-500">
                        {lnk.role === "owner" ? "Owner · Online+Offline" : "Visiting · Pay at Clinic"} · {lnk.travel_buffer_mins}m buffer
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
                        lnk.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : lnk.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {lnk.status}
                    </span>
                  </div>
                  {clinicResources.length > 0 && (
                    <select
                      value={lnk.resource_id ?? ""}
                      disabled={busy}
                      onChange={(e) =>
                        void postNetwork({
                          action: "map_resource",
                          link_id: lnk.id,
                          resource_id: e.target.value || null,
                        })
                      }
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                    >
                      <option value="">Unmapped — select local calendar to enable auto-sync</option>
                      {clinicResources.map((r) => (
                        <option key={r.id} value={r.id}>
                          Calendar: {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Doctor Side: Join Clinic by CLN-ID + Pending Handshakes + Holiday Cascade */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Stethoscope className="size-3.5 text-emerald-700" /> My Linked Chambers &amp; Leave Cascade
          </div>
          <div className="flex gap-2">
            <input
              value={clnCodeInput}
              onChange={(e) => setClnCodeInput(e.target.value)}
              placeholder="Enter CLN-XXXXXX"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono uppercase"
            />
            <button
              type="button"
              disabled={busy || !clnCodeInput.trim()}
              onClick={() => {
                void postNetwork({ action: "link_clinic_by_code", cln_code: clnCodeInput.trim() });
                setClnCodeInput("");
              }}
              className="px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              Link Chamber
            </button>
          </div>

          {myDoctorLinks.length > 0 && (
            <div className="space-y-1.5">
              {myDoctorLinks.map((lnk) => (
                <div
                  key={lnk.id}
                  className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <strong className="text-slate-900 truncate block">{lnk.org?.name || "Clinic"}</strong>
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-bold uppercase shrink-0 ${
                          lnk.role === "owner" ? "bg-indigo-100 text-indigo-800" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {lnk.role === "owner" ? "My Clinic" : "Visiting"}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 font-mono">{lnk.org?.cln_code}</span>
                  </div>
                  {lnk.status === "pending" ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void postNetwork({ action: "respond_link", link_id: lnk.id, status: "active" })}
                        className="px-2 py-1 rounded bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-0.5"
                      >
                        <Check className="size-3" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void postNetwork({ action: "respond_link", link_id: lnk.id, status: "revoked" })}
                        className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-0.5"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {lnk.status === "active" && lnk.organization_id !== orgInfo?.id && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            const res = await postNetwork({ action: "switch_clinic", organization_id: lnk.organization_id });
                            if (res?.ok) window.location.reload();
                          }}
                          className="px-2 py-0.5 rounded bg-[#071426] hover:bg-[#0B2A4A] text-white text-xs font-bold"
                        >
                          Switch
                        </button>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase">
                        {lnk.organization_id === orgInfo?.id ? "current" : lnk.status}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Holiday Cascade Tool */}
          {myDoctor && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <CalendarOff className="size-3.5 text-rose-600" /> Mark Doctor Holiday / Leave
                </span>
                <select
                  value={holidayScope}
                  onChange={(e) => setHolidayScope(e.target.value as "all" | "selected")}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs"
                >
                  <option value="all">All Chambers</option>
                  <option value="selected">Selected Chambers</option>
                </select>
              </div>
              {holidayScope === "selected" && myDoctorLinks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {myDoctorLinks.map((lnk) => {
                    const oid = lnk.organization_id;
                    const checked = selectedOrgIds.includes(oid);
                    return (
                      <button
                        key={oid}
                        type="button"
                        onClick={() =>
                          setSelectedOrgIds((prev) =>
                            checked ? prev.filter((id) => id !== oid) : [...prev, oid]
                          )
                        }
                        className={`px-2 py-0.5 rounded text-xs font-bold border ${
                          checked
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {lnk.org?.name || oid}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="datetime-local"
                  value={holidayStart}
                  onChange={(e) => setHolidayStart(e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                />
                <input
                  type="datetime-local"
                  value={holidayEnd}
                  onChange={(e) => setHolidayEnd(e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await postNetwork({
                      action: "preview_holiday_impact",
                      start_iso: new Date(holidayStart).toISOString(),
                      end_iso: new Date(holidayEnd).toISOString(),
                      organization_ids: holidayScope === "selected" ? selectedOrgIds : [],
                    });
                    if (res) setHolidayImpact(res);
                  }}
                  className="flex-1 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Preview Impact
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const res = await postNetwork({
                      action: "apply_holiday_cascade",
                      start_iso: new Date(holidayStart).toISOString(),
                      end_iso: new Date(holidayEnd).toISOString(),
                      organization_ids: holidayScope === "selected" ? selectedOrgIds : [],
                    });
                    if (res) {
                      setHolidayImpact(res);
                      setStatusMsg(
                        `Leave applied! ${res.total_affected} patient booking(s) flagged for Reschedule-First WhatsApp.`
                      );
                    }
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                >
                  Confirm Leave
                </button>
              </div>
              {holidayImpact && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 text-xs text-rose-900">
                  Affects <strong>{holidayImpact.total_affected}</strong> booking(s) across{" "}
                  {holidayImpact.clinic_breakdown.length} clinic(s).
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
