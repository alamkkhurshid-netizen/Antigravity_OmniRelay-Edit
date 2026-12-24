"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  PackagePlus,
  Plus,
  QrCode,
  Search,
  Syringe,
  ThermometerSnowflake,
  Upload,
} from "lucide-react";

type LotRow = {
  id: string;
  vaccine_name: string;
  brand_name: string;
  batch_lot_number: string;
  doses_total: number;
  doses_remaining: number;
  expiry_date: string;
  storage_temp_c: number | null;
  alertLevel: "ok" | "low_stock" | "expiring_soon" | "expired" | "empty";
  alertLabel: string | null;
};

type DriveRow = {
  id: string;
  drive_code: string;
  title: string;
  drive_type: string;
  vaccine_name: string;
  location_name: string | null;
  drive_date: string;
  default_lot_id: string | null;
  capacity: number | null;
  status: string;
  registered_count: number;
  completed_count: number;
};

type QueueAttendee = {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  patient_age: number | null;
  vaccine_name: string;
  dose_label: string;
  status: string;
  administered_at: string | null;
  batch_lot_number: string | null;
  certificate_code: string | null;
};

type BookedVisitRow = {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  starts_at: string;
  status: string;
  immunization_record_ids?: string[] | null;
  resource?: { id: string; name: string } | Array<{ id: string; name: string }> | null;
};

type DueRecallRow = {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  vaccine_name: string;
  dose_label: string;
  due_date: string | null;
  status: string;
  recommended_by_doctor_name?: string | null;
  booking_appointment_id?: string | null;
  pre_screen_notes?: {
    fever_today?: boolean;
    known_allergy?: boolean;
    prior_reaction?: boolean;
  } | null;
};

export function VaccineHubClient({
  organizationName,
  siteBase,
}: {
  organizationName: string;
  siteBase: string;
}) {
  const [drives, setDrives] = useState<DriveRow[]>([]);
  const [lots, setLots] = useState<LotRow[]>([]);
  const [queue, setQueue] = useState<QueueAttendee[]>([]);
  const [bookedVisits, setBookedVisits] = useState<BookedVisitRow[]>([]);
  const [dueRecall, setDueRecall] = useState<DueRecallRow[]>([]);
  const [selectedDriveId, setSelectedDriveId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [queueFilter, setQueueFilter] = useState<"pending" | "completed" | "all">("pending");
  const [sendWhatsappOnGive, setSendWhatsappOnGive] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create drive form
  const [showNewDrive, setShowNewDrive] = useState(false);
  const [driveTitle, setDriveTitle] = useState("");
  const [driveType, setDriveType] = useState("clinic_camp");
  const [driveVaccine, setDriveVaccine] = useState("Influenza (Quadrivalent Flu)");
  const [driveLocation, setDriveLocation] = useState("");
  const [driveDate, setDriveDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())
  );
  const [driveLotId, setDriveLotId] = useState("");
  const [driveCapacity, setDriveCapacity] = useState("100");

  // Add batch lot form
  const [showNewLot, setShowNewLot] = useState(false);
  const [lotVaccine, setLotVaccine] = useState("");
  const [lotBrand, setLotBrand] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [lotExpiry, setLotExpiry] = useState("");
  const [lotDoses, setLotDoses] = useState("20");
  const [lotTemp, setLotTemp] = useState("4.0");

  const loadHub = useCallback(async (driveIdOverride?: string) => {
    setLoading(true);
    try {
      const targetId = driveIdOverride ?? selectedDriveId;
      const qs = targetId ? `?driveId=${encodeURIComponent(targetId)}` : "";
      const [res, queueRes] = await Promise.all([
        fetch(`/api/immunization/camps${qs}`, { cache: "no-store" }),
        fetch(`/api/immunization?includeQueue=true`, { cache: "no-store" }),
      ]);
      if (res.ok) {
        const json = await res.json();
        setDrives(Array.isArray(json.drives) ? json.drives : []);
        setLots(Array.isArray(json.lots) ? json.lots : []);
        setQueue(Array.isArray(json.queue) ? json.queue : []);
        if (json.selectedDriveId && !targetId) {
          setSelectedDriveId(String(json.selectedDriveId));
        }
      }
      if (queueRes.ok) {
        const qJson = await queueRes.json();
        setBookedVisits(Array.isArray(qJson.bookedVisits) ? qJson.bookedVisits : []);
        setDueRecall(Array.isArray(qJson.dueRecall) ? qJson.dueRecall : []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDriveId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadHub();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadHub]);

  const activeDrive = useMemo(
    () => drives.find((d) => d.id === selectedDriveId) ?? drives[0] ?? null,
    [drives, selectedDriveId]
  );

  const alertLots = useMemo(
    () => lots.filter((l) => l.alertLevel !== "ok"),
    [lots]
  );

  const filteredQueue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return queue.filter((row) => {
      if (queueFilter === "pending" && row.status === "completed") return false;
      if (queueFilter === "completed" && row.status !== "completed") return false;
      if (!q) return true;
      return (
        row.patient_name.toLowerCase().includes(q) ||
        row.patient_phone.toLowerCase().includes(q)
      );
    });
  }, [query, queue, queueFilter]);

  async function handleCreateDrive(e: React.FormEvent) {
    e.preventDefault();
    if (!driveTitle.trim() || !driveVaccine.trim() || busyId) return;
    setBusyId("create-drive");
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization/camps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_drive",
          title: driveTitle.trim(),
          driveType,
          vaccineName: driveVaccine.trim(),
          locationName: driveLocation.trim(),
          driveDate,
          defaultLotId: driveLotId || null,
          capacity: driveCapacity ? Number(driveCapacity) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.drive) {
        setError(String(json.error || "Could not create vaccination drive."));
      } else {
        setShowNewDrive(false);
        setDriveTitle("");
        setSelectedDriveId(String(json.drive.id));
        setBanner(`Camp "${json.drive.title}" created (${json.drive.drive_code}). Share QR registration link below.`);
        await loadHub(String(json.drive.id));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddLot(e: React.FormEvent) {
    e.preventDefault();
    if (!lotVaccine.trim() || !lotNumber.trim() || !lotExpiry || busyId) return;
    setBusyId("add-lot");
    setError("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_lot",
          vaccineName: lotVaccine.trim(),
          brandName: lotBrand.trim(),
          batchLotNumber: lotNumber.trim(),
          expiryDate: lotExpiry,
          dosesTotal: Number(lotDoses || 20),
          storageTempC: lotTemp ? Number(lotTemp) : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not register batch lot."));
      } else {
        setShowNewLot(false);
        setLotVaccine("");
        setLotBrand("");
        setLotNumber("");
        setBanner(`Cold-chain batch ${lotNumber.trim()} added.`);
        await loadHub();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleRosterUpload(file: File | undefined) {
    if (!file || !activeDrive || busyId) return;
    setBusyId("upload-roster");
    setError("");
    setBanner("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("driveId", activeDrive.id);
      const res = await fetch("/api/immunization/camps", {
        method: "POST",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not import roster file."));
      } else {
        setBanner(
          `Imported ${json.added_count} attendee(s) into "${activeDrive.title}" (${json.skipped_duplicates} duplicate(s) skipped).`
        );
        await loadHub(activeDrive.id);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleAdministerCampShot(row: QueueAttendee) {
    if (busyId) return;
    setBusyId(row.id);
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization/camps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "administer_camp_dose",
          recordId: row.id,
          lotId: activeDrive?.default_lot_id || null,
          sendWhatsapp: sendWhatsappOnGive,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not record camp dose."));
      } else {
        const cert = json.record?.certificate_code || "";
        const waInfo = json.whatsappStatus ? ` · WhatsApp ${json.whatsappStatus}` : "";
        setBanner(`✓ Vaccinated ${row.patient_name} · QR ${cert}${waInfo}`);
        await loadHub(activeDrive?.id);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendRecallWhatsapp(row: DueRecallRow) {
    if (busyId) return;
    setBusyId(`recall-${row.id}`);
    setError("");
    setBanner("");
    try {
      const res = await fetch("/api/immunization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_recall_whatsapp",
          patientId: row.patient_id,
          recordId: row.id,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Could not send WhatsApp vaccine recall."));
      } else {
        setBanner(`WhatsApp booking reminder (${json.deliveryStatus || "sent"}) dispatched to ${row.patient_name}.`);
      }
    } finally {
      setBusyId(null);
    }
  }

  function copyCampLink(driveCode: string) {
    const url = `${siteBase}/camp/${driveCode}`;
    navigator.clipboard.writeText(url);
    setCopiedCode(driveCode);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#199A8E]">
            <Syringe className="size-3.5" /> HOSPITAL, CLINIC &amp; SOLO IMMUNIZATION HUB
          </span>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Vaccines, Cold-Chain Stock &amp; Mass Camp Desk
          </h1>
          <p className="text-xs text-slate-500">
            Manage fridge lots &amp; expiry safety for {organizationName}, run school/corporate drives, and issue QR certificates on WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowNewLot((v) => !v);
              setShowNewDrive(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <PackagePlus className="size-4 text-[#087fb9]" /> Add Batch Lot
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewDrive((v) => !v);
              setShowNewLot(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#071426] px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="size-4" /> New Vaccine Camp / Drive
          </button>
        </div>
      </header>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {banner}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Closed-Loop Reception Queue: Upcoming Booked Vaccine Visits + Due/Overdue Recall */}
      {(bookedVisits.length > 0 || dueRecall.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-teal-900">
                Booked Vaccine Appointments ({bookedVisits.length})
              </h2>
            </div>
            {bookedVisits.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming vaccine appointments linked yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {bookedVisits.map((v) => {
                  const resObj = Array.isArray(v.resource) ? v.resource[0] : v.resource;
                  return (
                    <div key={v.id} className="rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-slate-900 block truncate">{v.customer_name}</strong>
                        <span className="text-[11px] text-slate-500">
                          {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(v.starts_at))}
                          {resObj?.name ? ` · ${resObj.name}` : ""}
                        </span>
                      </div>
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-800 shrink-0">
                        {v.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Due &amp; Overdue Patient Recall (Next 7d · {dueRecall.length})
              </h2>
            </div>
            {dueRecall.length === 0 ? (
              <p className="text-xs text-slate-500">No due or overdue patients awaiting recall.</p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {dueRecall.slice(0, 20).map((r) => {
                  const flagged = Boolean(
                    r.pre_screen_notes?.fever_today ||
                      r.pre_screen_notes?.known_allergy ||
                      r.pre_screen_notes?.prior_reaction
                  );
                  return (
                    <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <strong className="text-slate-900 truncate">{r.patient_name}</strong>
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            r.status === "overdue" ? "bg-rose-100 text-rose-800" : r.booking_appointment_id ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-900"
                          }`}>
                            {r.booking_appointment_id ? "BOOKED" : r.status}
                          </span>
                          {flagged && (
                            <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[9px] font-bold text-amber-950">
                              Pre-Screen Flag
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {r.vaccine_name} · {r.dose_label}{r.due_date ? ` · Due ${r.due_date}` : ""}
                        </span>
                      </div>
                      {!r.booking_appointment_id && r.patient_phone && (
                        <button
                          type="button"
                          disabled={busyId === `recall-${r.id}`}
                          onClick={() => void handleSendRecallWhatsapp(r)}
                          className="rounded-lg bg-[#071426] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {busyId === `recall-${r.id}` ? "Sending..." : "WhatsApp Book Link"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Cold-Chain Expiry & Low-Stock Alert Strip */}
      {alertLots.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
            <AlertTriangle className="size-4 text-amber-600" /> Cold-Chain Stock &amp; Expiry Alerts ({alertLots.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {alertLots.map((l) => (
              <span
                key={l.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  l.alertLevel === "expired" || l.alertLevel === "empty"
                    ? "border-rose-300 bg-rose-100 text-rose-900"
                    : "border-amber-300 bg-white text-amber-900"
                }`}
              >
                {l.vaccine_name} · Lot {l.batch_lot_number}: {l.alertLabel}
              </span>
            ))}
          </div>
        </div>
      )}

      {showNewLot && (
        <form onSubmit={handleAddLot} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <ThermometerSnowflake className="size-4 text-[#087fb9]" /> Register Fridge Batch / Lot
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={lotVaccine} onChange={(e) => setLotVaccine(e.target.value)} placeholder="Vaccine (e.g. FluQuadri)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input value={lotBrand} onChange={(e) => setLotBrand(e.target.value)} placeholder="Manufacturer / Brand" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input required value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Batch / Lot #" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input required type="date" value={lotExpiry} onChange={(e) => setLotExpiry(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input required type="number" min={1} value={lotDoses} onChange={(e) => setLotDoses(e.target.value)} placeholder="Doses in batch" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input type="number" step="0.1" value={lotTemp} onChange={(e) => setLotTemp(e.target.value)} placeholder="Fridge °C (e.g. 4.0)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewLot(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" disabled={busyId === "add-lot"} className="rounded-xl bg-[#087fb9] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
              {busyId === "add-lot" ? "Saving..." : "Save Cold-Chain Batch"}
            </button>
          </div>
        </form>
      )}

      {showNewDrive && (
        <form onSubmit={handleCreateDrive} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Building2 className="size-4 text-[#199A8E]" /> Launch Vaccination Camp / Drive
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={driveTitle} onChange={(e) => setDriveTitle(e.target.value)} placeholder="Title (e.g. Sector V Tech Park Flu Drive)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <select value={driveType} onChange={(e) => setDriveType(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
              <option value="clinic_camp">Clinic Vaccination Camp</option>
              <option value="corporate">Corporate Drive</option>
              <option value="school">School Immunization Drive</option>
              <option value="hospital_outreach">Hospital Outreach Camp</option>
            </select>
            <input required value={driveVaccine} onChange={(e) => setDriveVaccine(e.target.value)} placeholder="Target Vaccine" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input value={driveLocation} onChange={(e) => setDriveLocation(e.target.value)} placeholder="Venue / Location" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input required type="date" value={driveDate} onChange={(e) => setDriveDate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <select value={driveLotId} onChange={(e) => setDriveLotId(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
              <option value="">Default Fridge Batch (Optional)</option>
              {lots.filter((l) => l.alertLevel !== "expired" && l.alertLevel !== "empty").map((l) => (
                <option key={l.id} value={l.id}>
                  {l.vaccine_name} · Lot {l.batch_lot_number} ({l.doses_remaining} doses)
                </option>
              ))}
            </select>
            <input type="number" min={1} value={driveCapacity} onChange={(e) => setDriveCapacity(e.target.value)} placeholder="Max Capacity (optional)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewDrive(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer">Cancel</button>
            <button type="submit" disabled={busyId === "create-drive"} className="rounded-xl bg-[#071426] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50">
              {busyId === "create-drive" ? "Launching..." : "Create Drive & QR Link"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Loading drives &amp; cold-chain lots...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Drives & Cold-Chain Shelf */}
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Active Camps &amp; Drives ({drives.length})
              </h2>
              {drives.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No camps created yet. Click <strong>New Vaccine Camp</strong> to generate a QR poster link &amp; bulk roster desk.
                </p>
              ) : (
                <div className="space-y-2">
                  {drives.map((d) => {
                    const isActive = activeDrive?.id === d.id;
                    return (
                      <div
                        key={d.id}
                        onClick={() => {
                          setSelectedDriveId(d.id);
                          void loadHub(d.id);
                        }}
                        className={`rounded-xl border p-3 text-xs cursor-pointer transition space-y-1.5 ${
                          isActive
                            ? "border-[#199A8E] bg-teal-50/50 ring-1 ring-[#199A8E]/20"
                            : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-slate-900 truncate">{d.title}</strong>
                          <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                            {d.completed_count}/{d.registered_count}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {d.vaccine_name} · {d.drive_date}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono text-[10px] font-bold text-[#087fb9]">{d.drive_code}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyCampLink(d.drive_code);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              <Copy className="size-2.5" /> {copiedCode === d.drive_code ? "Copied!" : "QR Link"}
                            </button>
                            <a
                              href={`/camp/${d.drive_code}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#199A8E]"
                            >
                              Open <ExternalLink className="size-2.5" />
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Cold-Chain Shelf ({lots.length} Lots)
              </h2>
              {lots.length === 0 ? (
                <p className="text-xs text-slate-500">No batch lots registered yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {lots.map((l) => (
                    <div key={l.id} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-slate-900 block truncate">{l.vaccine_name}</strong>
                        <span className="text-slate-500">
                          Lot {l.batch_lot_number} · Exp {l.expiry_date}
                          {l.storage_temp_c != null ? ` · ${l.storage_temp_c}°C` : ""}
                        </span>
                      </div>
                      <span className="font-bold text-slate-800 shrink-0">{l.doses_remaining}/{l.doses_total}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right: Walk-In Nurse Administration Desk & Bulk Excel Intake */}
          <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            {!activeDrive ? (
              <div className="py-16 text-center text-xs text-slate-500 space-y-2">
                <Syringe className="mx-auto size-8 text-slate-300" />
                <p>Select or create a Vaccination Camp / Drive to manage its walk-in nurse queue and Excel/CSV roster.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-slate-900">{activeDrive.title}</h2>
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                        {activeDrive.completed_count} / {activeDrive.registered_count} Vaccinated
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeDrive.vaccine_name} · {activeDrive.drive_date}
                      {activeDrive.location_name ? ` · ${activeDrive.location_name}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer">
                      {busyId === "upload-roster" ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Upload className="size-3.5 text-[#087fb9]" />
                      )}
                      <span>Import CSV / Excel Roster</span>
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          void handleRosterUpload(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search attendee by name or phone..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendWhatsappOnGive}
                        onChange={(e) => setSendWhatsappOnGive(e.target.checked)}
                        className="size-3.5 accent-[#199A8E]"
                      />
                      Auto-WhatsApp QR Cert
                    </label>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                      {(["pending", "completed", "all"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setQueueFilter(tab)}
                          className={`rounded-md px-2.5 py-1 capitalize cursor-pointer ${
                            queueFilter === tab ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                          }`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredQueue.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 space-y-1.5">
                    <FileSpreadsheet className="mx-auto size-6 text-slate-300" />
                    <p>No attendees in this view. Upload a CSV/Excel file (`Name`, `Phone`) or share your Camp QR link `/camp/{activeDrive.drive_code}`.</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
                    {filteredQueue.map((row) => (
                      <div
                        key={row.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                          row.status === "completed"
                            ? "border-emerald-200 bg-emerald-50/40"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong className="text-slate-900">{row.patient_name}</strong>
                            <span className="text-[11px] text-slate-500">{row.patient_phone}</span>
                            {row.patient_age != null && (
                              <span className="text-[10px] text-slate-400">· {row.patient_age}y</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {row.vaccine_name}
                            {row.batch_lot_number ? ` · Lot ${row.batch_lot_number}` : ""}
                          </div>
                        </div>

                        {row.status === "completed" && row.certificate_code ? (
                          <a
                            href={`/verify/vaccine/${row.certificate_code}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                          >
                            <QrCode className="size-3" /> {row.certificate_code}
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => void handleAdministerCampShot(row)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#199A8E] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#137c72] disabled:opacity-50 cursor-pointer"
                          >
                            {busyId === row.id ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="size-3" />
                            )}
                            Give Dose &amp; Issue QR
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
