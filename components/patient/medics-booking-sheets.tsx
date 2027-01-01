"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  PhoneCall,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  UploadCloud,
  User,
  Users,
  X,
} from "lucide-react";
import { MedicalIcon, resolveSpecialtyIconName } from "@/components/icons/medical";

export type DirectoryClinic = {
  organization_id: string;
  cln_code?: string | null;
  name: string;
  slug: string;
  locality: string;
  pincode: string;
  phone: string;
  locations: Array<{ id: string; name: string; address?: Record<string, string>; phone?: string }>;
  services: Array<{ id: string; name: string; duration_minutes: number; price_paise?: number | null; payment_mode?: string }>;
  resources: Array<{ id: string; name: string; specialization?: string; doc_code?: string | null }>;
  assignments: Array<{ resource_id: string; location_id: string; services: Array<{ service_id: string; payment_mode?: string }> }>;
};

export type DirectoryChamber = {
  organization_id: string;
  clinic_name: string;
  clinic_slug: string;
  cln_code?: string | null;
  role: string;
  payment_mode: string;
  location_id: string | null;
  chamber_name: string;
  locality: string;
  pincode: string;
  phone: string;
  resource_id: string | null;
  services: Array<{ id: string; name: string; duration_minutes: number; price_paise?: number | null; payment_mode?: string }>;
};

export type DirectoryDoctor = {
  key: string;
  doctor_id?: string;
  doc_code?: string | null;
  full_name: string;
  specialty: string;
  phone_e164: string;
  chambers: DirectoryChamber[];
};

export type PortalApptSummary = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  service_id: string;
  location_id: string;
  resource_id: string;
  service: string;
  location: string;
  provider: string;
  slug: string;
};

export type PortalDocItem = {
  id: string;
  title: string;
  document_type: string;
  file_url: string | null;
  doctor_remark?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  doctor_name?: string | null;
  clinic_name?: string | null;
  organization_id?: string | null;
  created_at: string;
};

export type PortalDoctorMsg = {
  id: string;
  document_id?: string | null;
  document_title?: string | null;
  doctor_name: string;
  clinic_name?: string | null;
  message: string;
  created_at: string;
};

export type PortalRxItem = {
  id: string;
  prescription_number: string;
  issued_at: string;
  diagnosis: string | null;
  advice: string | null;
  items: Array<{ medicine_name: string; dosage: string; frequency: string; duration: string }>;
};

type SlotItem = { starts_at: string; label: string };

const formatDateTime = (iso: string, withTime = true) =>
  new Intl.DateTimeFormat(
    "en-IN",
    withTime
      ? { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }
      : { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }
  ).format(new Date(iso));

function toDateKey(d: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const g = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}`;
}

function buildDemoSlots(dayKey: string): SlotItem[] {
  const hours = ["10:00", "10:30", "11:30", "17:30", "18:15", "19:00"];
  return hours.map((hhmm) => {
    const iso = `${dayKey}T${hhmm}:00+05:30`;
    const label = new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
    return { starts_at: new Date(iso).toISOString(), label };
  });
}

function normalizeDrName(name: string) {
  return name.replace(/^Dr\.\s*/i, "").trim().toLowerCase();
}

export type VaccineBookingContext = {
  recordIds: string[];
  familyMemberId?: string | null;
  beneficiaryName?: string | null;
  vaccineName: string;
  doseLabel: string;
  preferredDoctorName?: string | null;
};

// ---------------------------------------------------------------------------
// SHARED BOOKING COMPOSER (For Me vs For Others -> Service -> Chamber/Doctor -> Date & Slot -> Confirm)
// ---------------------------------------------------------------------------
function LiveBookingComposer({
  mode,
  clinic,
  doctor,
  demoMode,
  selfName,
  selfPhone,
  vaccineContext,
  onBookingConfirmed,
}: {
  mode: "clinic" | "doctor";
  clinic?: DirectoryClinic | null;
  doctor?: DirectoryDoctor | null;
  demoMode: boolean;
  selfName: string;
  selfPhone: string;
  vaccineContext?: VaccineBookingContext | null;
  onBookingConfirmed: (newAppt: PortalApptSummary, bookingRef: string) => void;
}) {
  const chambers = useMemo(() => doctor?.chambers ?? [], [doctor]);
  const [selectedChamberIdx, setSelectedChamberIdx] = useState(0);
  const activeChamber = chambers[selectedChamberIdx] ?? chambers[0] ?? null;

  const activeSlug = mode === "clinic" ? clinic?.slug || "" : activeChamber?.clinic_slug || "";
  const activeClinicName = mode === "clinic" ? clinic?.name || "Clinic" : activeChamber?.clinic_name || "Clinic";
  const activeOrgId = mode === "clinic" ? clinic?.organization_id || "" : activeChamber?.organization_id || "";
  const activeLocationName =
    mode === "clinic" ? clinic?.locations?.[0]?.name || activeClinicName : activeChamber?.chamber_name || activeClinicName;
  const activeLocationId =
    mode === "clinic" ? clinic?.locations?.[0]?.id || "" : activeChamber?.location_id || "";

  const availableServices = useMemo(() => {
    if (mode === "clinic") return clinic?.services ?? [];
    return activeChamber?.services ?? [];
  }, [mode, clinic, activeChamber]);

  const availableProviders = useMemo(() => {
    if (mode === "clinic") return clinic?.resources ?? [];
    return activeChamber
      ? [{ id: activeChamber.resource_id || "doc-res", name: doctor?.full_name || "Doctor", specialization: doctor?.specialty }]
      : [];
  }, [mode, clinic, activeChamber, doctor]);

  const isChildBooking = Boolean(
    vaccineContext?.beneficiaryName &&
      vaccineContext.beneficiaryName.toLowerCase() !== selfName.trim().toLowerCase()
  );
  const [forWhom, setForWhom] = useState<"self" | "other">(isChildBooking ? "other" : "self");
  const [guestName, setGuestName] = useState(isChildBooking ? vaccineContext?.beneficiaryName || "" : "");
  const [guestPhone, setGuestPhone] = useState(isChildBooking ? selfPhone : "");
  const [guestRelation, setGuestRelation] = useState(isChildBooking ? "Child" : "Parent");
  const [otherConsent, setOtherConsent] = useState(isChildBooking);

  // Ultra-light 3-toggle Pre-Screening for Vaccination visits
  const [preScreenFever, setPreScreenFever] = useState(false);
  const [preScreenAllergy, setPreScreenAllergy] = useState(false);
  const [preScreenReaction, setPreScreenReaction] = useState(false);

  const preferredDocMatch = useMemo(() => {
    const target = vaccineContext?.preferredDoctorName?.trim();
    if (!target) return "";
    const normTarget = normalizeDrName(target);
    return (
      availableProviders.find(
        (p) =>
          normalizeDrName(p.name) === normTarget ||
          normalizeDrName(p.name).includes(normTarget)
      )?.id || ""
    );
  }, [availableProviders, vaccineContext]);

  const [serviceId, setServiceId] = useState("");
  const [resourceId, setResourceId] = useState(preferredDocMatch || availableProviders[0]?.id || "");
  const effectiveResourceId = availableProviders.some((p) => p.id === resourceId)
    ? resourceId
    : preferredDocMatch || availableProviders[0]?.id || "";

  const filteredServices = useMemo(() => {
    if (mode !== "clinic" || !clinic?.assignments?.length || !effectiveResourceId) {
      return availableServices;
    }
    const matching = clinic.assignments.filter(
      (a) =>
        a.resource_id === effectiveResourceId &&
        (!activeLocationId || !a.location_id || a.location_id === activeLocationId)
    );
    const assignedSvcIds = new Set(matching.flatMap((m) => (m.services || []).map((s) => s.service_id)));
    if (assignedSvcIds.size === 0) return availableServices;
    const subset = availableServices.filter((s) => assignedSvcIds.has(s.id));
    return subset.length > 0 ? subset : availableServices;
  }, [mode, clinic, availableServices, effectiveResourceId, activeLocationId]);

  const vaccinePreferredServiceId = useMemo(() => {
    if (!vaccineContext) return "";
    return (
      filteredServices.find((s) => /vaccin|immuniz/i.test(s.name))?.id || ""
    );
  }, [filteredServices, vaccineContext]);

  const effectiveServiceId = filteredServices.some((s) => s.id === serviceId)
    ? serviceId
    : vaccinePreferredServiceId || filteredServices[0]?.id || "";

  const dates = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() + i + 1);
        return d;
      }),
    []
  );
  const [date, setDate] = useState(toDateKey(dates[0]));
  const [remoteSlots, setRemoteSlots] = useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookMsg, setBookMsg] = useState("");
  const [bookErr, setBookErr] = useState("");

  useEffect(() => {
    if (demoMode || !activeSlug || !effectiveServiceId || !activeLocationId || !effectiveResourceId) {
      return;
    }
    let active = true;
    const initTimer = window.setTimeout(() => {
      if (active) setLoadingSlots(true);
    }, 0);
    createClient()
      .rpc("get_public_booking_slots", {
        p_slug: activeSlug,
        p_service_id: effectiveServiceId,
        p_location_id: activeLocationId,
        p_resource_id: effectiveResourceId,
        p_date: date,
      })
      .then(({ data, error }) => {
        if (!active) return;
        setRemoteSlots(error ? [] : ((data as SlotItem[]) ?? []));
        setLoadingSlots(false);
      });
    return () => {
      active = false;
      window.clearTimeout(initTimer);
    };
  }, [activeSlug, effectiveServiceId, activeLocationId, effectiveResourceId, date, demoMode]);

  const slots = useMemo(
    () => (demoMode ? buildDemoSlots(date) : remoteSlots),
    [demoMode, date, remoteSlots]
  );
  const effectiveSelectedSlot = slots.some((s) => s.starts_at === selectedSlot) ? selectedSlot : "";

  const pickedService = filteredServices.find((s) => s.id === effectiveServiceId);
  const pickedDoctorName =
    mode === "clinic"
      ? availableProviders.find((p) => p.id === effectiveResourceId)?.name || availableProviders[0]?.name || "Attending Doctor"
      : doctor?.full_name || "Attending Doctor";

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    setBookErr("");
    setBookMsg("");
    if (!effectiveSelectedSlot) {
      setBookErr("Please select an available time slot.");
      return;
    }
    if (forWhom === "other" && (!guestName.trim() || guestPhone.replace(/\D/g, "").length < 10)) {
      setBookErr("Enter family/guest name and valid 10-digit mobile number.");
      return;
    }
    if (forWhom === "other" && !otherConsent) {
      setBookErr("Please confirm the patient consented to receive booking & care updates.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/patient/booking-directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          demo: demoMode,
          slug: activeSlug,
          organization_id: activeOrgId,
          resource_id: effectiveResourceId,
          location_id: activeLocationId,
          service_id: effectiveServiceId,
          starts_at: effectiveSelectedSlot,
          for_whom: forWhom,
          care_communications_consent: forWhom === "self" ? true : otherConsent,
          patient_name: forWhom === "self" ? selfName : guestName.trim(),
          patient_phone: forWhom === "self" ? selfPhone : guestPhone.trim(),
          relation: forWhom === "self" ? "self" : guestRelation.toLowerCase(),
          contact_name: selfName,
          contact_phone: selfPhone,
          service_name: pickedService?.name || "Consultation",
          clinic_name: activeClinicName,
          doctor_name: pickedDoctorName,
          location_name: activeLocationName,
          ...(vaccineContext
            ? {
                family_member_id: vaccineContext.familyMemberId || null,
                immunization_record_ids: vaccineContext.recordIds,
                pre_screen: {
                  fever_today: preScreenFever,
                  known_allergy: preScreenAllergy,
                  prior_reaction: preScreenReaction,
                },
                notes: `Vaccination Visit: ${vaccineContext.vaccineName} (${vaccineContext.doseLabel})${
                  preScreenFever || preScreenAllergy || preScreenReaction
                    ? " · Pre-screen flagged"
                    : " · Pre-screen clear"
                }`,
              }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBookErr(json.error || "Unable to complete booking.");
        return;
      }

      const refCode = String(json.booking_reference || "CONFIRMED");
      const newAppt: PortalApptSummary = json.appointment || {
        id: `new-${Date.now()}`,
        starts_at: effectiveSelectedSlot,
        ends_at: new Date(Date.parse(effectiveSelectedSlot) + 30 * 60000).toISOString(),
        status: "confirmed",
        service_id: effectiveServiceId,
        location_id: activeLocationId,
        resource_id: effectiveResourceId,
        service: pickedService?.name || "Consultation",
        location: activeLocationName,
        provider: pickedDoctorName,
        slug: activeSlug,
      };
      onBookingConfirmed(newAppt, refCode);
      setBookMsg(
        `Confirmed (${refCode}) · ${forWhom === "self" ? selfName : `${guestName.trim()} (${guestRelation})`}`
      );
      setSelectedSlot("");
      if (forWhom === "other") {
        setGuestName("");
        setGuestPhone("");
        setOtherConsent(false);
      }
    } catch {
      setBookErr("Network error while confirming appointment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleConfirmBooking} className="space-y-4">
      {vaccineContext && (
        <div className="rounded-xl border border-[#199A8E]/30 bg-[#E8F3F1]/70 p-3 space-y-2">
          <div className="text-xs font-bold text-[#101623]">
            Vaccination Slot: {vaccineContext.vaccineName} ({vaccineContext.doseLabel})
          </div>
          <div className="text-[11px] font-medium text-[#5A6270]">
            Quick Pre-Screen Safety Check (optional):
          </div>
          <div className="grid grid-cols-1 gap-1.5 text-[11px] text-[#101623]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={preScreenFever} onChange={(e) => setPreScreenFever(e.target.checked)} className="accent-[#199A8E]" />
              <span>Fever above 100.4°F / active acute illness today</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={preScreenAllergy} onChange={(e) => setPreScreenAllergy(e.target.checked)} className="accent-[#199A8E]" />
              <span>Known severe allergy (eggs / antibiotics / vaccine component)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={preScreenReaction} onChange={(e) => setPreScreenReaction(e.target.checked)} className="accent-[#199A8E]" />
              <span>Prior reaction after any earlier vaccine dose</span>
            </label>
          </div>
          {(preScreenFever || preScreenAllergy || preScreenReaction) && (
            <p className="text-[10px] font-semibold text-amber-800">
              Note: Clinician will review your pre-screen note before giving the shot.
            </p>
          )}
        </div>
      )}
      {/* Step 1: Who is this booking for? */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[#101623]">1. Who is this visit for?</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setForWhom("self")}
            className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              forWhom === "self"
                ? "bg-[#199A8E] text-white border-[#199A8E]"
                : "bg-white text-[#101623] border-[#E8F3F1]"
            }`}
          >
            <User className="size-3.5" />
            <span>For Me</span>
          </button>
          <button
            type="button"
            onClick={() => setForWhom("other")}
            className={`h-10 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              forWhom === "other"
                ? "bg-[#199A8E] text-white border-[#199A8E]"
                : "bg-white text-[#101623] border-[#E8F3F1]"
            }`}
          >
            <Users className="size-3.5" />
            <span>For Someone Else</span>
          </button>
        </div>

        {forWhom === "other" && (
          <div className="rounded-xl bg-[#FBFBFB] border border-[#E8F3F1] p-3 grid grid-cols-2 gap-2 mt-2">
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Patient Full Name *"
              className="col-span-2 rounded-lg border border-[#E8F3F1] bg-white px-3 py-2 text-xs text-[#101623] focus:outline-none focus:border-[#199A8E]"
            />
            <input
              type="tel"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="Mobile Number *"
              className="rounded-lg border border-[#E8F3F1] bg-white px-3 py-2 text-xs text-[#101623] focus:outline-none focus:border-[#199A8E]"
            />
            <select
              value={guestRelation}
              onChange={(e) => setGuestRelation(e.target.value)}
              className="rounded-lg border border-[#E8F3F1] bg-white px-2.5 py-2 text-xs text-[#101623] focus:outline-none focus:border-[#199A8E]"
            >
              <option value="Parent">Parent</option>
              <option value="Spouse">Spouse</option>
              <option value="Child">Child</option>
              <option value="Family / Guest">Family / Guest</option>
            </select>
            <label className="col-span-2 flex items-start gap-2 pt-1 text-[11px] text-[#555555] cursor-pointer">
              <input
                type="checkbox"
                checked={otherConsent}
                onChange={(e) => setOtherConsent(e.target.checked)}
                className="mt-0.5 accent-[#199A8E]"
              />
              <span>Patient consented to receive WhatsApp booking &amp; Care Pass updates.</span>
            </label>
          </div>
        )}
      </div>

      {/* Step 2: Select Chamber (if doctor mode & multi-chamber) */}
      {mode === "doctor" && chambers.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#101623]">2. Choose Mapped Chamber</div>
          <div className="space-y-2">
            {chambers.map((ch, idx) => {
              const active = idx === selectedChamberIdx;
              return (
                <button
                  key={`${ch.organization_id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedChamberIdx(idx)}
                  className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                    active ? "bg-[#E8F3F1] border-[#199A8E]" : "bg-white border-[#E8F3F1] hover:border-[#199A8E]/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#101623]">{ch.clinic_name}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#199A8E] capitalize">
                      {ch.role === "visiting" ? "Visiting · Pay at Clinic" : "Primary Chamber"}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#555555] mt-0.5 flex items-center gap-1">
                    <MapPin className="size-3 shrink-0 text-[#199A8E]" />
                    <span className="truncate">
                      {ch.chamber_name} {ch.locality ? `· ${ch.locality}` : ""}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: Select Service */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[#101623]">
          {mode === "doctor" ? "3." : "2."} Select Service
        </div>
        {filteredServices.length === 0 ? (
          <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-3 rounded-xl border border-[#E8F3F1]">
            General consultation booking available at this chamber.
          </p>
        ) : (
          <div className="space-y-1.5">
            {filteredServices.map((svc) => {
              const active = svc.id === effectiveServiceId;
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setServiceId(svc.id)}
                  className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition cursor-pointer ${
                    active ? "bg-[#E8F3F1] border-[#199A8E]" : "bg-white border-[#E8F3F1] hover:border-[#199A8E]/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#101623] truncate">{svc.name}</div>
                    <div className="text-[11px] text-[#5A6270]">{svc.duration_minutes} min</div>
                  </div>
                  {svc.price_paise != null && (
                    <span className="text-xs font-semibold text-[#199A8E] shrink-0">
                      ₹{Math.round(svc.price_paise / 100)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 4 (Clinic mode): Select Doctor */}
      {mode === "clinic" && availableProviders.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#101623]">3. Select Doctor</div>
          <div className="grid grid-cols-1 gap-1.5">
            {availableProviders.map((prov) => {
              const active = prov.id === effectiveResourceId;
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setResourceId(prov.id)}
                  className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer ${
                    active ? "bg-[#E8F3F1] border-[#199A8E]" : "bg-white border-[#E8F3F1]"
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-[#101623]">{prov.name}</div>
                    {prov.specialization && <div className="text-[11px] text-[#5A6270]">{prov.specialization}</div>}
                  </div>
                  {active && <CheckCircle2 className="size-4 text-[#199A8E] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 5: Pick Date & Live Slot */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#101623]">
          {mode === "doctor" ? "4." : "4."} Pick Date &amp; Available Slot
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {dates.map((d) => {
            const key = toDateKey(d);
            const active = key === date;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setDate(key)}
                className={`px-3 py-1.5 rounded-xl border text-center shrink-0 transition cursor-pointer ${
                  active
                    ? "bg-[#199A8E] text-white border-[#199A8E] font-semibold"
                    : "bg-[#FBFBFB] text-[#101623] border-[#E8F3F1]"
                }`}
              >
                <span className="block text-[10px]">
                  {new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(d)}
                </span>
                <span className="text-xs font-semibold">{d.getDate()}</span>
              </button>
            );
          })}
        </div>

        {loadingSlots ? (
          <div className="text-xs text-[#5A6270] py-3 flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin text-[#199A8E]" /> Checking live slots...
          </div>
        ) : slots.length === 0 ? (
          <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-2.5 rounded-xl border border-[#E8F3F1]">
            No slots free on this date. Pick another day.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {slots.map((s) => (
              <button
                key={s.starts_at}
                type="button"
                onClick={() => setSelectedSlot(s.starts_at)}
                className={`py-2 px-2 rounded-xl border text-xs font-medium text-center transition cursor-pointer ${
                  effectiveSelectedSlot === s.starts_at
                    ? "bg-[#199A8E] text-white border-[#199A8E] font-semibold"
                    : "bg-white text-[#101623] border-[#E8F3F1] hover:border-[#199A8E]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {bookErr && <p className="text-xs text-rose-600 font-medium">{bookErr}</p>}
      {bookMsg && (
        <div className="rounded-xl bg-[#E8F3F1] border border-[#199A8E]/25 p-3 text-xs font-semibold text-[#101623] flex items-center gap-2">
          <CheckCircle2 className="size-4 text-[#199A8E] shrink-0" />
          <span>{bookMsg}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || !effectiveSelectedSlot}
        className="w-full h-11 rounded-full bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
      >
        {submitting ? <Loader2 className="size-4 animate-spin" /> : <Calendar className="size-4" />}
        <span>{submitting ? "Confirming..." : `Confirm Appointment (${forWhom === "self" ? "For Me" : "For Others"})`}</span>
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 1. CLINIC PROFILE & LIVE BOOKING WINDOW
// ---------------------------------------------------------------------------
export function ClinicBookingSheet({
  clinic,
  clinicsList,
  upcomingAtClinic,
  demoMode,
  selfName,
  selfPhone,
  vaccineContext,
  onClose,
  onSelectDoctor,
  onRescheduleAppt,
  onCancelAppt,
  onBookingConfirmed,
}: {
  clinic: DirectoryClinic;
  clinicsList: DirectoryClinic[];
  upcomingAtClinic: PortalApptSummary[];
  demoMode: boolean;
  selfName: string;
  selfPhone: string;
  vaccineContext?: VaccineBookingContext | null;
  onClose: () => void;
  onSelectDoctor: (doctorName: string) => void;
  onRescheduleAppt: (appt: PortalApptSummary) => void;
  onCancelAppt: (appt: PortalApptSummary) => void;
  onBookingConfirmed: (newAppt: PortalApptSummary, ref: string) => void;
}) {
  const [selectedClinicSlug, setSelectedClinicSlug] = useState(clinic.slug);
  const activeClinic = clinicsList.find((c) => c.slug === selectedClinicSlug) || clinic;
  const waDigits = String(activeClinic.phone || "").replace(/\D/g, "");

  return (
    <div className="fixed inset-0 z-50 bg-white flex justify-center">
      <div className="w-full max-w-md h-full bg-white flex flex-col border-x border-[#E8F3F1]">
        {/* Header */}
        <header className="px-4 py-3.5 border-b border-[#E8F3F1] flex items-center justify-between gap-2 bg-white sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] cursor-pointer"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="text-center min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-[#101623] truncate">{activeClinic.name}</h2>
            <p className="text-[11px] text-[#199A8E] font-medium">Clinic Profile &amp; Live Booking</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#5A6270] cursor-pointer"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Switch Clinic if patient is linked to multiple */}
          {clinicsList.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {clinicsList.map((c) => (
                <button
                  key={c.organization_id}
                  type="button"
                  onClick={() => setSelectedClinicSlug(c.slug)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer ${
                    c.slug === activeClinic.slug
                      ? "bg-[#199A8E] text-white"
                      : "bg-[#E8F3F1] text-[#101623]"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {/* Clinic Profile Card */}
          <div className="rounded-2xl bg-[#E8F3F1] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white text-[#199A8E] text-[10px] font-semibold">
                  <ShieldCheck className="size-3" /> Verified Clinic {activeClinic.cln_code ? `· ${activeClinic.cln_code}` : ""}
                </div>
                <h3 className="text-base font-semibold text-[#101623]">{activeClinic.name}</h3>
                <p className="text-xs text-[#555555] flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#199A8E] shrink-0" />
                  <span>
                    {[activeClinic.locality, activeClinic.pincode].filter(Boolean).join(" · ") || "Clinic Chamber"}
                  </span>
                </p>
              </div>
              <div className="size-11 rounded-2xl bg-white text-[#199A8E] grid place-items-center shrink-0">
                <Building2 className="size-5" />
              </div>
            </div>

            {activeClinic.phone && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <a
                  href={`tel:${activeClinic.phone}`}
                  className="h-9 rounded-full bg-white text-[#101623] text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <PhoneCall className="size-3.5 text-[#199A8E]" /> Call Desk
                </a>
                <a
                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi ${activeClinic.name}, connecting from my Care Pass.`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 rounded-full bg-[#199A8E] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="size-3.5" /> WhatsApp Desk
                </a>
              </div>
            )}
          </div>

          {/* Existing Bookings at this Clinic */}
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-[#101623]">
              Your Booked Appointments Here ({upcomingAtClinic.length})
            </h4>
            {upcomingAtClinic.length === 0 ? (
              <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-3 rounded-xl border border-[#E8F3F1]">
                No active upcoming bookings at {activeClinic.name}. Book below!
              </p>
            ) : (
              upcomingAtClinic.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#E8F3F1] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectDoctor(a.provider)}
                        className="text-xs font-semibold text-[#199A8E] hover:underline text-left cursor-pointer"
                      >
                        {a.provider} →
                      </button>
                      <div className="text-xs font-medium text-[#101623]">{a.service}</div>
                      <div className="text-[11px] text-[#5A6270]">{formatDateTime(a.starts_at)}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#E8F3F1] text-[#199A8E] text-[10px] font-semibold capitalize">
                      {a.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onCancelAppt(a)}
                      className="h-9 rounded-lg bg-[#E8F3F1] text-[#101623] text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => onRescheduleAppt(a)}
                      className="h-9 rounded-lg bg-[#199A8E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Reschedule
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Live Booking Section (Services + Doctors + For Me / Others) */}
          <div className="rounded-2xl border border-[#E8F3F1] bg-white p-4 space-y-3">
            <div className="border-b border-[#E8F3F1] pb-2">
              <h4 className="text-sm font-semibold text-[#101623]">Book a Clinic Service</h4>
              <p className="text-[11px] text-[#5A6270]">Select a service for yourself or a family member</p>
            </div>
            <LiveBookingComposer
              mode="clinic"
              clinic={activeClinic}
              demoMode={demoMode}
              selfName={selfName}
              selfPhone={selfPhone}
              vaccineContext={vaccineContext}
              onBookingConfirmed={onBookingConfirmed}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. DOCTOR 360° PROFILE (ALL MAPPED CHAMBERS + BOOKING + VISITS/RX/REPORTS)
// ---------------------------------------------------------------------------
export function Doctor360Sheet({
  doctor,
  allUpcoming,
  allPast,
  allPrescriptions,
  allDocuments,
  demoMode,
  selfName,
  selfPhone,
  onClose,
  onOpenClinic,
  onOpenChatWithDoctor,
  onOpenUploadForDoctor,
  onRescheduleAppt,
  onCancelAppt,
  onBookingConfirmed,
}: {
  doctor: DirectoryDoctor;
  allUpcoming: PortalApptSummary[];
  allPast: PortalApptSummary[];
  allPrescriptions: PortalRxItem[];
  allDocuments: PortalDocItem[];
  demoMode: boolean;
  selfName: string;
  selfPhone: string;
  onClose: () => void;
  onOpenClinic: (clinicSlug: string) => void;
  onOpenChatWithDoctor: () => void;
  onOpenUploadForDoctor: (doctorName: string, orgId?: string | null) => void;
  onRescheduleAppt: (appt: PortalApptSummary) => void;
  onCancelAppt: (appt: PortalApptSummary) => void;
  onBookingConfirmed: (newAppt: PortalApptSummary, ref: string) => void;
}) {
  const [subTab, setSubTab] = useState<"book" | "visits" | "rx" | "reports">("book");
  const drKey = normalizeDrName(doctor.full_name);

  const drUpcoming = allUpcoming.filter((a) => normalizeDrName(a.provider) === drKey);
  const drPast = allPast.filter((a) => normalizeDrName(a.provider) === drKey);
  const drDocs = allDocuments.filter(
    (d) =>
      normalizeDrName(d.doctor_name || "") === drKey ||
      normalizeDrName(d.reviewed_by || "") === drKey ||
      (d.clinic_name && doctor.chambers.some((ch) => ch.clinic_name === d.clinic_name))
  );

  return (
    <div className="fixed inset-0 z-50 bg-white flex justify-center">
      <div className="w-full max-w-md h-full bg-white flex flex-col border-x border-[#E8F3F1]">
        <header className="px-4 py-3.5 border-b border-[#E8F3F1] flex items-center justify-between gap-2 bg-white sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] cursor-pointer"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="text-center min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-[#101623] truncate">{doctor.full_name}</h2>
            <p className="text-[11px] text-[#199A8E] font-medium truncate">
              {doctor.specialty} {doctor.doc_code ? `· ${doctor.doc_code}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#5A6270] cursor-pointer"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Doctor Card + All Mapped Chambers */}
          <div className="rounded-2xl bg-[#E8F3F1] p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-14 rounded-full bg-white text-[#199A8E] grid place-items-center shrink-0">
                  <MedicalIcon name={resolveSpecialtyIconName(doctor.specialty)} size={24} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[#101623] truncate">{doctor.full_name}</h3>
                  <p className="text-xs text-[#555555] truncate">{doctor.specialty}</p>
                  {doctor.doc_code && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-white text-[#199A8E] text-[10px] font-semibold">
                      Verified {doctor.doc_code}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenChatWithDoctor}
                className="size-10 rounded-full bg-[#199A8E] text-white grid place-items-center shrink-0 cursor-pointer"
                title="Message Doctor"
              >
                <MessageSquare className="size-4" />
              </button>
            </div>

            {/* Mapped Chambers Summary */}
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-[#101623]">
                All Mapped Chambers ({doctor.chambers.length})
              </div>
              {doctor.chambers.map((ch, idx) => (
                <button
                  key={`${ch.organization_id}-${idx}`}
                  type="button"
                  onClick={() => ch.clinic_slug && onOpenClinic(ch.clinic_slug)}
                  className="w-full text-left rounded-xl bg-white px-3 py-2 flex items-center justify-between gap-2 hover:ring-1 hover:ring-[#199A8E] transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#101623] truncate">{ch.clinic_name}</div>
                    <div className="text-[11px] text-[#5A6270] truncate">
                      {ch.chamber_name} · {ch.locality || ch.pincode}
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-[#199A8E] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Active Bookings with Dr. X (Immediate Reschedule / Cancel) */}
          {drUpcoming.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-[#101623]">
                Upcoming Bookings with {doctor.full_name} ({drUpcoming.length})
              </h4>
              {drUpcoming.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#E8F3F1] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#101623]">{a.service}</div>
                      <div className="text-[11px] text-[#5A6270]">
                        {a.location} · {formatDateTime(a.starts_at)}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#E8F3F1] text-[#199A8E] text-[10px] font-semibold capitalize">
                      {a.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onCancelAppt(a)}
                      className="h-9 rounded-lg bg-[#E8F3F1] text-[#101623] text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => onRescheduleAppt(a)}
                      className="h-9 rounded-lg bg-[#199A8E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Reschedule
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4 Sub-Tabs under Dr. X: Book | Visits | Prescriptions | Reports */}
          <div className="grid grid-cols-4 bg-[#E8F3F1] rounded-[8px] p-1">
            {(
              [
                { id: "book", label: "Book" },
                { id: "visits", label: `Visits (${drUpcoming.length + drPast.length})` },
                { id: "rx", label: `Rx (${allPrescriptions.length})` },
                { id: "reports", label: `Labs (${drDocs.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-9 rounded-[6px] text-xs font-semibold transition cursor-pointer ${
                  subTab === t.id ? "bg-[#199A8E] text-white" : "text-[#101623]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === "book" && (
            <div className="rounded-2xl border border-[#E8F3F1] bg-white p-4 space-y-3">
              <div className="border-b border-[#E8F3F1] pb-2">
                <h4 className="text-sm font-semibold text-[#101623]">Book New Appointment</h4>
                <p className="text-[11px] text-[#5A6270]">Choose patient, chamber, service &amp; live slot</p>
              </div>
              <LiveBookingComposer
                mode="doctor"
                doctor={doctor}
                demoMode={demoMode}
                selfName={selfName}
                selfPhone={selfPhone}
                onBookingConfirmed={onBookingConfirmed}
              />
            </div>
          )}

          {subTab === "visits" && (
            <div className="space-y-2.5">
              {[...drUpcoming, ...drPast].length === 0 ? (
                <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-4 rounded-xl border border-[#E8F3F1] text-center">
                  No consultation history recorded with {doctor.full_name} yet.
                </p>
              ) : (
                [...drUpcoming, ...drPast].map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#E8F3F1] bg-white p-3.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#101623]">{a.service}</div>
                      <div className="text-[11px] text-[#5A6270]">
                        {a.location} · {formatDateTime(a.starts_at)}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#E8F3F1] text-[#199A8E] text-[10px] font-semibold capitalize">
                      {a.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === "rx" && (
            <div className="space-y-3">
              {allPrescriptions.length === 0 ? (
                <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-4 rounded-xl border border-[#E8F3F1] text-center">
                  No prescriptions recorded yet.
                </p>
              ) : (
                allPrescriptions.map((rx) => (
                  <div key={rx.id} className="rounded-xl border border-[#E8F3F1] bg-white p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono font-semibold text-[#199A8E] bg-[#E8F3F1] px-2 py-0.5 rounded-full">
                        Rx #{rx.prescription_number}
                      </span>
                      <span className="text-[11px] text-[#5A6270]">{formatDateTime(rx.issued_at, false)}</span>
                    </div>
                    {rx.diagnosis && <div className="text-xs font-semibold text-[#101623]">{rx.diagnosis}</div>}
                    <div className="space-y-1">
                      {rx.items.map((m, i) => (
                        <div key={i} className="text-xs text-[#555555] flex items-center gap-1.5">
                          <Pill className="size-3 text-[#199A8E] shrink-0" />
                          <span>
                            {m.medicine_name} · {m.frequency}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === "reports" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => onOpenUploadForDoctor(doctor.full_name, doctor.chambers[0]?.organization_id)}
                className="w-full h-10 rounded-full bg-[#199A8E] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UploadCloud className="size-4" /> Upload Lab Report for {doctor.full_name}
              </button>
              {drDocs.length === 0 ? (
                <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-4 rounded-xl border border-[#E8F3F1] text-center">
                  No lab reports uploaded for {doctor.full_name} yet.
                </p>
              ) : (
                drDocs.map((doc) => (
                  <div key={doc.id} className="rounded-xl border border-[#E8F3F1] bg-white p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#101623]">{doc.title}</div>
                        <div className="text-[11px] text-[#5A6270]">
                          {doc.clinic_name || "Clinic"} · {formatDateTime(doc.created_at, false)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {doc.file_url && (
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#199A8E]/30 text-[10px] font-semibold text-[#199A8E] hover:bg-[#E8F3F1]"
                          >
                            <span>View</span>
                            <ExternalLink className="size-2.5" />
                          </a>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            doc.doctor_remark ? "bg-[#E8F3F1] text-[#199A8E]" : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {doc.doctor_remark ? "Reviewed" : "Pending"}
                        </span>
                      </div>
                    </div>
                    {doc.doctor_remark && (
                      <p className="text-xs text-[#101623] bg-[#E8F3F1]/70 rounded-lg p-2">{doc.doctor_remark}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. VISITED & LINKED DOCTORS DIRECTORY
// ---------------------------------------------------------------------------
export function DoctorsDirectoryModal({
  doctors,
  appointments,
  onSelectDoctor,
  onClose,
}: {
  doctors: DirectoryDoctor[];
  appointments: PortalApptSummary[];
  onSelectDoctor: (doc: DirectoryDoctor) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const filtered = doctors.filter((d) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return (
      d.full_name.toLowerCase().includes(s) ||
      d.specialty.toLowerCase().includes(s) ||
      d.chambers.some((c) => c.clinic_name.toLowerCase().includes(s))
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-white flex justify-center">
      <div className="w-full max-w-md h-full bg-white flex flex-col border-x border-[#E8F3F1]">
        <header className="px-4 py-3.5 border-b border-[#E8F3F1] flex items-center justify-between gap-2 bg-white sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] cursor-pointer"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="text-center flex-1">
            <h2 className="text-sm font-semibold text-[#101623]">Your Doctors &amp; Chambers</h2>
            <p className="text-[11px] text-[#5A6270]">Tap any doctor for visits, Rx, labs &amp; booking</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#5A6270] cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="p-4 border-b border-[#F2F4F7]">
          <div className="flex items-center gap-2 h-10 rounded-[24px] bg-[#FBFBFB] border border-[#E8F3F1] px-4">
            <Search className="size-4 text-[#5A6270]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search doctor, specialty or clinic..."
              className="w-full bg-transparent text-xs text-[#101623] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.map((doc) => {
            const visitCount = appointments.filter(
              (a) => normalizeDrName(a.provider) === normalizeDrName(doc.full_name)
            ).length;
            return (
              <button
                key={doc.key}
                type="button"
                onClick={() => onSelectDoctor(doc)}
                className="w-full text-left rounded-2xl border border-[#E8F3F1] bg-white p-4 hover:border-[#199A8E] transition flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-12 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center shrink-0">
                    <MedicalIcon name={resolveSpecialtyIconName(doc.specialty)} size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#101623] truncate">{doc.full_name}</div>
                    <div className="text-xs text-[#5A6270] truncate">{doc.specialty}</div>
                    <div className="text-[11px] text-[#199A8E] font-medium mt-0.5 truncate">
                      {doc.chambers.length} {doc.chambers.length === 1 ? "chamber" : "chambers"} · {visitCount} visits
                    </div>
                  </div>
                </div>
                <ChevronRight className="size-4 text-[#5A6270] shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. DEDICATED TOP QUICK-ACCESS REPORTS & DOCTOR REMARKS HUB (Doctor-Wise Grouped)
// ---------------------------------------------------------------------------
export function ReportsHubSheet({
  documents,
  doctorMessages,
  defaultClinicName,
  onClose,
  onOpenUploadForDoctor,
  onSelectDoctorByName,
}: {
  documents: PortalDocItem[];
  doctorMessages: PortalDoctorMsg[];
  defaultClinicName: string;
  onClose: () => void;
  onOpenUploadForDoctor: (doctorName: string, orgId?: string | null) => void;
  onSelectDoctorByName: (doctorName: string) => void;
}) {
  // Group reports clearly under "Dr. X · Clinic Y"
  const groupedDocs = useMemo(() => {
    const groups = new Map<string, { doctorName: string; clinicName: string; orgId?: string | null; docs: PortalDocItem[] }>();
    for (const doc of documents) {
      const dr = doc.doctor_name || doc.reviewed_by || "Clinic Vault";
      const cln = doc.clinic_name || defaultClinicName;
      const key = `${dr}__${cln}`;
      if (!groups.has(key)) {
        groups.set(key, { doctorName: dr, clinicName: cln, orgId: doc.organization_id, docs: [] });
      }
      groups.get(key)!.docs.push(doc);
    }
    return Array.from(groups.values());
  }, [documents, defaultClinicName]);

  return (
    <div className="fixed inset-0 z-50 bg-white flex justify-center">
      <div className="w-full max-w-md h-full bg-white flex flex-col border-x border-[#E8F3F1]">
        <header className="px-4 py-3.5 border-b border-[#E8F3F1] flex items-center justify-between gap-2 bg-white sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] cursor-pointer"
          >
            <ChevronLeft className="size-5" />
          </button>
          <div className="text-center flex-1">
            <h2 className="text-sm font-semibold text-[#101623]">Reports &amp; Doctor Remarks</h2>
            <p className="text-[11px] text-[#5A6270]">Organized by Doctor &amp; Clinic</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenUploadForDoctor("", null)}
            className="px-3 py-1.5 rounded-full bg-[#199A8E] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="size-3.5" /> Upload
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* 1. Doctor Remarks & Post-Report Messages */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#101623]">
              Doctor Remarks &amp; Lab Notes ({doctorMessages.length})
            </h3>
            {doctorMessages.length === 0 ? (
              <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-3.5 rounded-xl border border-[#E8F3F1]">
                Doctor review remarks on your lab scans will appear here with ordering doctor details.
              </p>
            ) : (
              doctorMessages.map((msg) => (
                <div key={msg.id} className="rounded-2xl bg-[#E8F3F1] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDoctorByName(msg.doctor_name)}
                      className="text-xs font-semibold text-[#199A8E] hover:underline text-left cursor-pointer"
                    >
                      {msg.doctor_name}
                    </button>
                    <span className="text-[10px] text-[#5A6270]">{formatDateTime(msg.created_at, false)}</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#555555]">
                    {msg.clinic_name || defaultClinicName}
                    {msg.document_title ? ` · Re: ${msg.document_title}` : ""}
                  </div>
                  <p className="text-xs text-[#101623] leading-relaxed">{msg.message}</p>
                </div>
              ))
            )}
          </div>

          {/* 2. Lab Reports & Scans Grouped by Doctor & Clinic */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#101623]">
                Lab Reports by Doctor ({documents.length})
              </h3>
            </div>

            {groupedDocs.length === 0 ? (
              <div className="rounded-2xl p-6 border border-dashed border-[#199A8E]/30 bg-[#FBFBFB] text-center space-y-2">
                <FileText className="size-8 text-[#199A8E] mx-auto" />
                <p className="text-xs font-semibold text-[#101623]">No reports uploaded yet</p>
                <p className="text-[11px] text-[#5A6270]">
                  Select the doctor who ordered your blood test or scan so it syncs cleanly to their CRM &amp; clinic desk.
                </p>
              </div>
            ) : (
              groupedDocs.map((group) => (
                <section
                  key={`${group.doctorName}-${group.clinicName}`}
                  className="rounded-2xl border border-[#E8F3F1] bg-white overflow-hidden"
                >
                  <div className="bg-[#FBFBFB] border-b border-[#E8F3F1] px-4 py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDoctorByName(group.doctorName)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#101623] truncate flex items-center gap-1.5">
                        <Stethoscope className="size-3.5 text-[#199A8E] shrink-0" />
                        <span>{group.doctorName}</span>
                      </div>
                      <div className="text-[11px] text-[#5A6270] truncate">{group.clinicName}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenUploadForDoctor(group.doctorName, group.orgId)}
                      className="px-2.5 py-1 rounded-full bg-[#E8F3F1] text-[#199A8E] text-[11px] font-semibold hover:bg-[#199A8E] hover:text-white transition shrink-0 cursor-pointer"
                    >
                      + Upload
                    </button>
                  </div>

                  <div className="divide-y divide-[#F2F4F7]">
                    {group.docs.map((doc) => (
                      <div key={doc.id} className="p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-[#101623]">{doc.title}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  doc.doctor_remark
                                    ? "bg-[#E8F3F1] text-[#199A8E]"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                              >
                                {doc.doctor_remark ? `Reviewed by ${group.doctorName}` : "Pending Review"}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#5A6270] mt-0.5">
                              {doc.document_type.replace("_", " ").toUpperCase()} · {formatDateTime(doc.created_at, false)}
                            </div>
                          </div>
                          {doc.file_url && (
                            <a
                              href={doc.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E8F3F1] text-[11px] font-semibold text-[#199A8E] shrink-0"
                            >
                              Open <ExternalLink className="size-3" />
                            </a>
                          )}
                        </div>
                        {doc.doctor_remark && (
                          <div className="rounded-xl bg-[#E8F3F1]/70 p-2.5 text-xs text-[#101623]">
                            <div className="text-[10px] font-semibold text-[#199A8E] mb-0.5">
                              {doc.reviewed_by || group.doctorName}
                              {doc.reviewed_at ? ` · ${formatDateTime(doc.reviewed_at, true)}` : ""}
                            </div>
                            <p>{doc.doctor_remark}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
