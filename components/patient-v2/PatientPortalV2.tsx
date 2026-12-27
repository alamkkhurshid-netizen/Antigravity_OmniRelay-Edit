"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, ShieldAlert, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { expandIndianDose } from "@/lib/rx/indian-rx-helpers";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";
import { ClinicalScanCropper } from "@/components/ocr/clinical-scan-cropper";
import { RxConfirmSheet } from "@/components/ocr/rx-confirm-sheet";
import {
  ClinicBookingSheet,
  Doctor360Sheet,
  DoctorsDirectoryModal,
  type DirectoryClinic,
  type DirectoryDoctor,
  type PortalApptSummary,
  type VaccineBookingContext,
} from "@/components/patient/medics-booking-sheets";
import type {
  PatientChatContext,
  PatientChatMessage,
  PatientChatScope,
} from "@/components/patient/patient-whatsapp-chat";
import type { PatientVaccineRecord } from "@/components/immunization/patient-vaccine-card";
import type { ParsedMedicineItem } from "@/lib/ocr/types";
import { AsklepiosShell } from "./AsklepiosShell";
import { AsklepiosHome } from "./AsklepiosHome";
import { AsklepiosVisits } from "./AsklepiosVisits";
import { AsklepiosRecords } from "./AsklepiosRecords";
import {
  AsklepiosHealthScreen,
  AsklepiosMessagesScreen,
} from "./AsklepiosMessagesAndHealth";
import {
  AiDialerModalSheet,
  EmergencySheet,
  GlobalSearchSheet,
  ProfilePrivacySheet,
  QuickVitalsSheet,
  RescheduleModalSheet,
  UploadReportSheet,
} from "./AsklepiosDrawers";
import {
  dateKeyIst,
  type DoseItemV2,
  type FamilyMemberV2,
  type PortalAppointment,
  type PortalDataV2,
  type RecordFilterV2,
  type V2Tab,
  type VitalReadingV2,
} from "./types";

type SlotItem = { starts_at: string; label: string };

export function PatientPortalV2({ token }: { token: string }) {
  const isDemo = token === "demo-portal";
  const [data, setData] = useState<PortalDataV2 | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const [activeTab, setActiveTab] = useState<V2Tab>("home");
  const [recordFilter, setRecordFilter] = useState<RecordFilterV2>("all");

  // Family & Telemetry State
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberV2[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string>("self");
  const [doseListsByMember, setDoseListsByMember] = useState<Record<string, DoseItemV2[]>>({});
  const [vitalByMember, setVitalByMember] = useState<Record<string, VitalReadingV2>>((): Record<string, VitalReadingV2> =>
    isDemo ? { self: { bp: "120/78", sugar: "98", weight: "71.0" } } : {}
  );
  const [hydrationByMember, setHydrationByMember] = useState<Record<string, number>>((): Record<string, number> =>
    isDemo ? { self: 1250 } : {}
  );
  const [careCoins, setCareCoins] = useState<number>(() => (isDemo ? 120 : 0));
  const [language, setLanguage] = useState<"en" | "hi" | "bn">("en");
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  // Directory & Booking Sheets
  const [directoryClinics, setDirectoryClinics] = useState<DirectoryClinic[]>([]);
  const [directoryDoctors, setDirectoryDoctors] = useState<DirectoryDoctor[]>([]);
  const [activeClinicSheet, setActiveClinicSheet] = useState<DirectoryClinic | null>(null);
  const [activeDoctorSheet, setActiveDoctorSheet] = useState<DirectoryDoctor | null>(null);
  const [doctorsDirectoryOpen, setDoctorsDirectoryOpen] = useState(false);
  const [bookingVaccineCtx, setBookingVaccineCtx] = useState<VaccineBookingContext | null>(null);
  const [vaccineRefreshKey, setVaccineRefreshKey] = useState(0);

  // Reschedule modal
  const [movingAppt, setMovingAppt] = useState<PortalAppointment | null>(null);
  const [reschedDate, setReschedDate] = useState(dateKeyIst(new Date()));
  const [reschedSlots, setReschedSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");

  // Utility Sheets & Drawers
  const [searchOpen, setSearchOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [aiDialerOpen, setAiDialerOpen] = useState(false);
  const [quickVitalsOpen, setQuickVitalsOpen] = useState(false);
  const [qvBp, setQvBp] = useState("");
  const [qvSugar, setQvSugar] = useState("");
  const [qvWeight, setQvWeight] = useState("");
  const [qvSaving, setQvSaving] = useState(false);
  const [qvError, setQvError] = useState("");

  // Upload Report modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadType, setUploadType] = useState<"lab_report" | "prescription" | "imaging" | "other">("lab_report");
  const [uploadDoctorName, setUploadDoctorName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  // CamScanner Rx OCR Flow
  const rxInputRef = useRef<HTMLInputElement | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [scanningRx, setScanningRx] = useState(false);
  const [scannedRxItems, setScannedRxItems] = useState<ParsedMedicineItem[]>([]);
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanMeta, setScanMeta] = useState<{
    diagnosisContext?: string | null;
    advice?: string | null;
    providerUsed?: string | null;
    escalatedToPro?: boolean;
  }>({});
  const [rxConfirmOpen, setRxConfirmOpen] = useState(false);
  const [confirmingRx, setConfirmingRx] = useState(false);
  const [rxConfirmError, setRxConfirmError] = useState("");

  // Chat State
  const [chatScope, setChatScope] = useState<PatientChatScope>("doctor_direct");
  const [selectedChatOrgId, setSelectedChatOrgId] = useState<string>("");
  const [chatMessages, setChatMessages] = useState<PatientChatMessage[]>([]);
  const [chatContext, setChatContext] = useState<PatientChatContext | null>(null);
  const [chatDraft, setChatDraft] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? "" : cur)), 3200);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem("synthycon_patient_avatar");
        if (saved) setAvatarUrl(saved);
      } catch {
        // ignore storage errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const dates = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = new Date(`${dateKeyIst(new Date())}T00:00:00+05:30`);
        d.setDate(d.getDate() + i);
        return d;
      }),
    []
  );

  const loadPortal = useCallback(async () => {
    setBusy(true);
    try {
      const [portalRes, dirRes, wsRes] = await Promise.all([
        fetch(`/api/patient/portal?token=${encodeURIComponent(token)}`, {
          cache: "no-store",
          referrerPolicy: "no-referrer",
          credentials: "same-origin",
        }),
        fetch(`/api/patient/booking-directory?token=${encodeURIComponent(token)}`, {
          cache: "no-store",
          referrerPolicy: "no-referrer",
          credentials: "same-origin",
        }).catch(() => null),
        isDemo
          ? Promise.resolve(null)
          : fetch("/api/patient/workspace", { credentials: "include" }).catch(() => null),
      ]);

      const body = await portalRes.json().catch(() => ({}));
      if (!portalRes.ok) {
        setError(String(body.error || "Unable to load Care Pass."));
        setData(null);
      } else {
        setData(body as PortalDataV2);
        setError("");
        const rxItems = Array.isArray(body?.prescriptions?.[0]?.items)
          ? body.prescriptions[0].items
          : [];
        const selfRxDoses: DoseItemV2[] = rxItems.slice(0, 4).map(
          (item: { medicine_name: string; dosage: string; frequency: string; instructions?: string }, i: number) => ({
            id: `rx-dose-${i}`,
            name: `${item.medicine_name}${item.dosage ? ` · ${item.dosage}` : ""}`,
            timing: `${expandIndianDose(item.frequency)}${item.instructions ? ` · ${item.instructions}` : ""}`,
            taken: false,
          })
        );
        if (isDemo) {
          setFamilyMembers([{ id: "demo-mom", full_name: "Kamala Devi", relation: "Mother" }]);
          setDoseListsByMember((prev) =>
            Object.keys(prev).length > 0
              ? prev
              : {
                  self: selfRxDoses,
                  "demo-mom": [
                    { id: "mom-d1", name: "Tab. Amlodipine · 5mg", timing: "Morning · After breakfast", taken: false },
                    { id: "mom-d2", name: "Tab. Atorvastatin · 10mg", timing: "Bedtime · 10:30 PM", taken: false },
                  ],
                }
          );
          setVitalByMember((prev) => ({
            "demo-mom": prev["demo-mom"] || { bp: "134/84", sugar: "118", weight: "62.5" },
            ...prev,
          }));
        } else {
          setDoseListsByMember((prev) => (prev.self?.length ? prev : { ...prev, self: selfRxDoses }));
        }
      }

      if (dirRes && dirRes.ok) {
        const dirJson = await dirRes.json().catch(() => ({}));
        if (Array.isArray(dirJson.clinics)) setDirectoryClinics(dirJson.clinics);
        if (Array.isArray(dirJson.doctors)) setDirectoryDoctors(dirJson.doctors);
      }

      if (wsRes && wsRes.ok) {
        const wsJson = await wsRes.json().catch(() => ({}));
        if (Array.isArray(wsJson.family_members)) setFamilyMembers(wsJson.family_members);
        if (typeof wsJson.care_coins === "number") setCareCoins(wsJson.care_coins);
        const takenSet = new Set<string>(
          Array.isArray(wsJson.meds_taken_today) ? wsJson.meds_taken_today.map(String) : []
        );
        if (Array.isArray(wsJson.medicine_reminders) && wsJson.medicine_reminders.length > 0) {
          const grouped: Record<string, DoseItemV2[]> = {};
          for (const r of wsJson.medicine_reminders as Array<{
            id: string;
            family_member_id?: string | null;
            medicine_name: string;
            dosage: string;
            schedule_times?: string[];
          }>) {
            const key = r.family_member_id || "self";
            grouped[key] = grouped[key] || [];
            grouped[key].push({
              id: r.id,
              name: `${r.medicine_name}${r.dosage ? ` · ${r.dosage}` : ""}`,
              timing:
                Array.isArray(r.schedule_times) && r.schedule_times.length > 0
                  ? r.schedule_times.join(" · ")
                  : "Daily scheduled",
              taken: takenSet.has(r.id),
            });
          }
          setDoseListsByMember((prev) => ({ ...prev, ...grouped }));
        }
        if (Array.isArray(wsJson.vitals_logs) && wsJson.vitals_logs.length > 0) {
          const nextVitals: Record<string, VitalReadingV2> = {};
          for (const v of wsJson.vitals_logs as Array<{
            family_member_id?: string | null;
            bp_systolic?: number | null;
            bp_diastolic?: number | null;
            blood_sugar_mg_dl?: number | null;
            weight_kg?: number | null;
          }>) {
            const key = v.family_member_id || "self";
            if (!nextVitals[key]) {
              nextVitals[key] = {
                bp: v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic ?? 80}` : "120/78",
                sugar: v.blood_sugar_mg_dl != null ? String(v.blood_sugar_mg_dl) : "98",
                weight: v.weight_kg != null ? String(v.weight_kg) : "71.0",
              };
            }
          }
          setVitalByMember((prev) => ({ ...prev, ...nextVitals }));
        }
      }
    } catch {
      setError("Network error loading Care Pass.");
    } finally {
      setBusy(false);
    }
  }, [isDemo, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPortal();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPortal]);

  // Chat Loader
  const loadChat = useCallback(
    async (silent = false) => {
      if (isDemo) {
        setChatMessages((prev) =>
          prev.length > 0
            ? prev
            : [
                {
                  id: "demo-c1",
                  direction: "incoming",
                  senderLabel: "Dr. Aarav Sengupta (MD)",
                  text: "Hello! Your HbA1c looks better than last quarter. Please upload this week's fasting sugar before Friday.",
                  timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
                },
                {
                  id: "demo-c2",
                  direction: "outgoing",
                  text: "Sure doctor! I will upload the new lab report tonight.",
                  timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
                  status: "read",
                },
              ]
        );
        setChatContext({
          doctor_name: "Dr. Aarav Sengupta (MD)",
          doctor_code: "DOC-KOL-014",
          is_within_free_window: true,
          emergency_remaining: 2,
        });
        setChatLoading(false);
        return;
      }

      if (!silent) setChatLoading(true);
      try {
        const scopeParam = chatScope === "clinic_desk" ? "clinic_desk" : chatScope === "emergency" ? "emergency" : "doctor";
        const orgParam = selectedChatOrgId ? `&org_id=${encodeURIComponent(selectedChatOrgId)}` : "";
        const res = await fetch(`/api/patient/portal/chat?scope=${scopeParam}${orgParam}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (res.ok) {
          const body = await res.json();
          setChatMessages(body.messages || []);
          if (!selectedChatOrgId && body.activeOrgId) setSelectedChatOrgId(String(body.activeOrgId));
          if (body.chatContext) setChatContext(body.chatContext);
        }
      } catch {
        // non-blocking
      } finally {
        if (!silent) setChatLoading(false);
      }
    },
    [chatScope, isDemo, selectedChatOrgId]
  );

  useEffect(() => {
    if (activeTab !== "messages" || !data) return;
    const initTimer = window.setTimeout(() => {
      void loadChat(false);
    }, 0);
    if (isDemo) return () => window.clearTimeout(initTimer);
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void loadChat(true);
    }, 6000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, [activeTab, data, isDemo, loadChat]);

  useEffect(() => {
    if (activeTab === "messages") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, activeTab]);

  // Reschedule slot fetcher
  useEffect(() => {
    if (!movingAppt) return;
    const resetTimer = window.setTimeout(() => {
      setReschedSlots([]);
      setSelectedSlot("");
      if (isDemo) {
        setReschedSlots(
          ["10:30 AM", "11:15 AM", "12:00 PM", "04:30 PM", "05:15 PM", "06:00 PM"].map((label) => {
            const [hm, mer] = label.split(" ");
            const [hhStr, mmStr] = hm.split(":");
            let hh = Number(hhStr);
            if (mer === "PM" && hh < 12) hh += 12;
            return {
              starts_at: new Date(`${reschedDate}T${String(hh).padStart(2, "0")}:${mmStr}:00+05:30`).toISOString(),
              label,
            };
          })
        );
      }
    }, 0);
    if (isDemo) {
      return () => window.clearTimeout(resetTimer);
    }

    let active = true;
    createClient()
      .rpc("get_public_booking_slots", {
        p_slug: movingAppt.slug,
        p_service_id: movingAppt.service_id,
        p_location_id: movingAppt.location_id,
        p_resource_id: movingAppt.resource_id,
        p_date: reschedDate,
      })
      .then(({ data: rows }) => {
        if (active && Array.isArray(rows)) setReschedSlots(rows as SlotItem[]);
      });
    return () => { active = false; window.clearTimeout(resetTimer); };
  }, [isDemo, movingAppt, reschedDate]);

  async function submitChatText(rawText: string) {
    const text = rawText.trim();
    if (!text || chatSending) return;
    setChatDraft("");
    setChatError("");

    const optimistic: PatientChatMessage = {
      id: `local-${Date.now()}`,
      direction: "outgoing",
      text,
      timestamp: new Date().toISOString(),
      status: "sent",
    };
    setChatMessages((prev) => [...prev, optimistic]);

    if (isDemo) {
      window.setTimeout(() => {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `demo-rep-${Date.now()}`,
            direction: "incoming",
            senderLabel: chatScope === "clinic_desk" ? "Clinic Reception" : "Dr. Aarav Sengupta (MD)",
            text: "Noted! We have updated your record ahead of your upcoming consultation.",
            timestamp: new Date().toISOString(),
          },
        ]);
      }, 650);
      return;
    }

    setChatSending(true);
    try {
      const res = await fetch("/api/patient/portal/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          text,
          chatScope: chatScope,
          org_id: selectedChatOrgId || undefined,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setChatError(String(j.error || "Unable to send message."));
      } else {
        await loadChat(true);
      }
    } catch {
      setChatError("Network error sending message.");
    } finally {
      setChatSending(false);
    }
  }

  async function toggleDose(doseId: string, doseName: string) {
    const key = activeFamilyId || "self";
    const curTaken = Boolean((doseListsByMember[key] ?? []).find((d) => d.id === doseId)?.taken);
    setDoseListsByMember((prev) => ({
      ...prev,
      [key]: (prev[key] ?? []).map((d) => (d.id === doseId ? { ...d, taken: !d.taken } : d)),
    }));
    showToast(!curTaken ? `Marked ${doseName} as taken` : `Unmarked ${doseName}`);

    if (!isDemo && !curTaken) {
      await fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "mark_med_taken",
          reminder_id: doseId,
          family_member_id: activeFamilyId !== "self" ? activeFamilyId : null,
          label: doseName,
        }),
      }).catch(() => {});
    }
  }

  async function handleSaveVitals(e: React.FormEvent) {
    e.preventDefault();
    setQvError("");
    const bpMatch = qvBp.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (qvBp.trim() && !bpMatch) {
      setQvError("Enter BP as systolic/diastolic (e.g. 120/80).");
      return;
    }
    const bp_systolic = bpMatch ? Number(bpMatch[1]) : null;
    const bp_diastolic = bpMatch ? Number(bpMatch[2]) : null;
    const blood_sugar_mg_dl = qvSugar.trim() ? Number(qvSugar) : null;
    const weight_kg = qvWeight.trim() ? Number(qvWeight) : null;

    if (!bp_systolic && !blood_sugar_mg_dl && !weight_kg) {
      setQvError("Enter at least one reading.");
      return;
    }

    setQvSaving(true);
    try {
      if (!isDemo) {
        const res = await fetch("/api/patient/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "add_vitals_log",
            family_member_id: activeFamilyId !== "self" ? activeFamilyId : null,
            bp_systolic,
            bp_diastolic,
            blood_sugar_mg_dl,
            weight_kg,
          }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setQvError(String(j.error || "Unable to save vitals."));
          return;
        }
      }
      const key = activeFamilyId || "self";
      setVitalByMember((prev) => {
        const cur = prev[key] || { bp: "--/--", sugar: "--", weight: "--" };
        return {
          ...prev,
          [key]: {
            bp: bp_systolic ? `${bp_systolic}/${bp_diastolic ?? 80}` : cur.bp,
            sugar: blood_sugar_mg_dl != null ? String(blood_sugar_mg_dl) : cur.sugar,
            weight: weight_kg != null ? String(weight_kg) : cur.weight,
          },
        };
      });
      setQuickVitalsOpen(false);
      setQvBp("");
      setQvSugar("");
      setQvWeight("");
      showToast("Vitals logged & synced");
    } finally {
      setQvSaving(false);
    }
  }

  async function handleAppointmentAction(
    action: "reschedule" | "cancel",
    appt: PortalAppointment,
    startsAt?: string
  ) {
    if (isDemo) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              appointments: prev.appointments.map((a) =>
                a.id === appt.id
                  ? {
                      ...a,
                      starts_at: action === "reschedule" && startsAt ? startsAt : a.starts_at,
                      status: action === "cancel" ? "cancelled" : "confirmed",
                    }
                  : a
              ),
            }
          : prev
      );
      setMovingAppt(null);
      showToast(action === "cancel" ? "Visit cancelled" : "Visit time updated");
      return;
    }

    const res = await fetch("/api/patient/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action, appointmentId: appt.id, startsAt }),
    });
    if (res.ok) {
      setMovingAppt(null);
      showToast(action === "cancel" ? "Visit cancelled" : "Visit time updated");
      await loadPortal();
    } else {
      const errBody = await res.json().catch(() => ({})) as { error?: string };
      showToast(errBody.error || "Unable to update appointment");
    }
  }

  async function handleUploadReport(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError("Please select a report image or PDF.");
      return;
    }
    setUploading(true);
    setUploadError("");
    try {
      if (isDemo) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                documents: [
                  {
                    id: `demo-doc-${Date.now()}`,
                    title: uploadTitle.trim() || selectedFile.name,
                    document_type: uploadType,
                    storage_path: "",
                    file_url: null,
                    mime_type: selectedFile.type,
                    file_size_bytes: selectedFile.size,
                    uploaded_by_patient: true,
                    doctor_name: uploadDoctorName || data?.primary_doctor || "Dr. Aarav Sengupta (MD)",
                    created_at: new Date().toISOString(),
                  },
                  ...(prev.documents || []),
                ],
              }
            : prev
        );
        setUploadSuccess("Uploaded to Records!");
        window.setTimeout(() => {
          setUploadOpen(false);
          setSelectedFile(null);
          setUploadTitle("");
          setUploadSuccess("");
          setActiveTab("records");
        }, 700);
        return;
      }

      const prepared = await compressMedicalImageForUpload(selectedFile);
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("documentType", uploadType);
      fd.append("title", uploadTitle.trim() || prepared.name);
      if (uploadDoctorName.trim()) fd.append("doctorName", uploadDoctorName.trim());
      if (data?.organization?.id) fd.append("organizationId", data.organization.id);

      const res = await fetch("/api/patient/portal/upload", {
        method: "POST",
        body: fd,
        credentials: "same-origin",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(String(json.error || "Upload failed."));
      } else {
        if (json?.document?.id) {
          void fetch("/api/ocr/analyze-document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ documentId: json.document.id }),
            credentials: "same-origin",
          }).catch(() => {});
        }
        setUploadSuccess("Report uploaded & queued for AI summary!");
        window.setTimeout(() => {
          setUploadOpen(false);
          setSelectedFile(null);
          setUploadTitle("");
          setUploadSuccess("");
          setActiveTab("records");
          void loadPortal();
        }, 900);
      }
    } finally {
      setUploading(false);
    }
  }

  async function runVisionRxScan(params: {
    base64?: string;
    mimeType?: string;
    previewUrl?: string | null;
    demo?: boolean;
  }) {
    setScanningRx(true);
    try {
      const res = await fetch("/api/patient/scan-prescription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(
          params.demo ? { demo: true } : { image_base64: params.base64, mime_type: params.mimeType || "image/jpeg" }
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && !json.error) {
        setScanPreviewUrl(params.previewUrl ?? null);
        setScanMeta({
          diagnosisContext: json.diagnosis_context ?? null,
          advice: json.advice ?? null,
          providerUsed: json.provider_used ?? null,
          escalatedToPro: Boolean(json.escalated_to_pro),
        });
        setScannedRxItems(Array.isArray(json.items) ? json.items : []);
        setRxConfirmError("");
        setRxConfirmOpen(true);
      } else {
        showToast(String(json.error || "Could not read prescription"));
      }
    } finally {
      setScanningRx(false);
    }
  }

  async function handleConfirmScannedRx(items: ParsedMedicineItem[]) {
    setConfirmingRx(true);
    setRxConfirmError("");
    try {
      const res = await fetch("/api/patient/confirm-scanned-medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          demo: isDemo,
          family_member_id: activeFamilyId !== "self" ? activeFamilyId : null,
          items: items.map((it) => ({
            medicine_name: it.medicine_name,
            dosage: it.dosage,
            schedule_times: it.schedule_times,
            salt_composition: it.salt_composition,
            confirmed: true,
          })),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setRxConfirmError(String(j.error || "Unable to save medicines."));
        return;
      }
      const key = activeFamilyId || "self";
      const mapped: DoseItemV2[] = items.map((it, idx) => ({
        id: `scan-${Date.now()}-${idx}`,
        name: `${it.medicine_name}${it.dosage ? ` · ${it.dosage}` : ""}`,
        timing: it.schedule_times.join(" · ") || "Daily",
        taken: false,
      }));
      setDoseListsByMember((prev) => ({
        ...prev,
        [key]: [...mapped, ...(prev[key] ?? [])],
      }));
      setRxConfirmOpen(false);
      showToast(`${items.length} scanned medicines added to reminders`);
      setActiveTab("health");
    } finally {
      setConfirmingRx(false);
    }
  }

  function openPrimaryBookingSheet(vaccineCtx?: VaccineBookingContext | null) {
    const matched =
      directoryClinics[0] || {
        organization_id: data?.organization?.id || "primary-clinic",
        name: data?.organization?.name || data?.business || "Aurelia Medicity · Kolkata",
        slug: data?.organization?.slug || data?.appointments?.[0]?.slug || "aurelia-medicity",
        locality: data?.organization?.locality || data?.patient?.locality || "Salt Lake Sector V, Kolkata",
        pincode: data?.organization?.pincode || data?.patient?.pincode || "700091",
        phone: "+91 93304 83304",
        locations: [{ id: "loc-1", name: "Main Chamber" }],
        services: [{ id: "svc-1", name: "OPD Consultation", duration_minutes: 20, price_paise: 80000 }],
        resources: [{ id: "doc-1", name: data?.primary_doctor || "Dr. Aarav Sengupta (MD)" }],
        assignments: [],
      };
    setBookingVaccineCtx(vaccineCtx || null);
    setActiveClinicSheet(matched);
  }

  function exportPatientJson() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `synthycon-care-pass-${dateKeyIst(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded your Care Pass data JSON");
  }

  async function signOut() {
    if (!isDemo) {
      await fetch("/api/patient/portal", { method: "DELETE", credentials: "same-origin" });
    }
    setProfileOpen(false);
    setData(null);
    setError("Signed out cleanly. Open your WhatsApp Care Pass link anytime to sign back in.");
  }

  if (busy) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="size-8 animate-spin text-[#1B63F6]" />
        <p className="text-[13.5px] font-bold text-slate-600">Loading Asklepios Care Pass...</p>
      </div>
    );
  }

  if (!data || error) {
    return (
      <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[28px] bg-white border border-slate-200 p-6 text-center space-y-4 shadow-sm">
          <ShieldAlert className="size-10 text-amber-600 mx-auto" />
          <h1 className="text-[18px] font-extrabold text-[#0F172A]">Care Pass Link Needed</h1>
          <p className="text-[13px] text-slate-600">
            {error || "Please open your personal WhatsApp link from your clinic to access your records."}
          </p>
          <div className="flex flex-col gap-2">
            <Link
              href="/patient/v2?token=demo-portal"
              className="rounded-2xl bg-[#1B63F6] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="size-4" />
              Try Interactive Demo Portal
            </Link>
            <Link href="/patient" className="text-[12.5px] font-bold text-slate-500 hover:underline">
              Back to Classic Care Pass
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const upcomingAppts = data.appointments.filter((a) => new Date(a.starts_at) >= new Date() && a.status !== "cancelled");
  const pastAppts = data.appointments.filter((a) => new Date(a.starts_at) < new Date() || a.status === "cancelled");
  const currentDoses = doseListsByMember[activeFamilyId] ?? doseListsByMember.self ?? [];
  const currentVitals = vitalByMember[activeFamilyId] ?? (isDemo && activeFamilyId === "self" ? { bp: "120/78", sugar: "98", weight: "71.0" } : { bp: "--/--", sugar: "--", weight: "--" });
  const currentHydration = hydrationByMember[activeFamilyId] ?? (isDemo ? 1250 : 0);
  const clinicTitle = data.organization?.name || data.business || "Aurelia Medicity";
  const primaryDoctor = data.primary_doctor || upcomingAppts[0]?.provider || "Dr. Aarav Sengupta (MD)";
  const unreadCount = (data.doctor_messages || []).filter((m) => !m.is_read).length;

  const searchItems = [
    ...data.appointments.map((a) => ({
      id: `a-${a.id}`,
      label: `${a.provider} · ${a.service}`,
      category: "Visit",
      tab: "visits" as const,
    })),
    ...(data.documents || []).map((d) => ({
      id: `d-${d.id}`,
      label: d.title,
      category: "Report",
      tab: "records" as const,
    })),
    ...currentDoses.map((m) => ({
      id: `m-${m.id}`,
      label: m.name,
      category: "Medicine",
      tab: "health" as const,
    })),
    {
      id: "ai-calls",
      label: "AI 5 AM Wake-Up & Medicine Call Coach",
      category: "AI Call",
      tab: "health" as const,
    },
  ];

  const portalApptsSummary: PortalApptSummary[] = data.appointments.map((a) => ({
    id: a.id,
    starts_at: a.starts_at,
    ends_at: a.ends_at,
    status: a.status,
    service_id: a.service_id,
    location_id: a.location_id,
    resource_id: a.resource_id,
    service: a.service,
    location: a.location,
    provider: a.provider,
    slug: a.slug,
  }));

  return (
    <>
      <AsklepiosShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        patientName={data.patient.full_name}
        clinicName={clinicTitle}
        familyMembers={familyMembers}
        activeFamilyId={activeFamilyId}
        onSelectFamilyId={setActiveFamilyId}
        unreadMessagesCount={unreadCount}
        isDemo={isDemo}
        avatarUrl={avatarUrl}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenEmergency={() => setEmergencyOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenAiDialer={() => setAiDialerOpen(true)}
        classicHref={token ? `/patient?token=${encodeURIComponent(token)}` : "/patient"}
      >
        {activeTab === "home" && (
          <AsklepiosHome
            patientName={data.patient.full_name}
            primaryDoctor={primaryDoctor}
            clinicName={clinicTitle}
            upcomingAppointments={upcomingAppts}
            doses={currentDoses}
            vitals={currentVitals}
            hydrationMl={currentHydration}
            onAddHydration={() => {
              setHydrationByMember((prev) => ({
                ...prev,
                [activeFamilyId]: Math.min(3500, (prev[activeFamilyId] ?? (isDemo ? 1250 : 0)) + 250),
              }));
              showToast("+250 ml hydration logged");
            }}
            onToggleDose={(id, name) => void toggleDose(id, name)}
            onOpenUpload={() => setUploadOpen(true)}
            onOpenScanRx={() => {
              if (isDemo && !rxInputRef.current?.files?.length) {
                rxInputRef.current?.click();
              } else {
                rxInputRef.current?.click();
              }
            }}
            onOpenQuickVitals={() => setQuickVitalsOpen(true)}
            onOpenVisits={() => setActiveTab("visits")}
            onOpenRecords={() => setActiveTab("records")}
            onOpenMessages={() => setActiveTab("messages")}
            onOpenAiDialer={() => setAiDialerOpen(true)}
            onRescheduleAppt={(appt) => setMovingAppt(appt)}
            onBookNewVisit={() => openPrimaryBookingSheet(null)}
          />
        )}

        {activeTab === "visits" && (
          <AsklepiosVisits
            upcoming={upcomingAppts}
            past={pastAppts}
            onBookNew={() => openPrimaryBookingSheet(null)}
            onOpenDoctors={() => setDoctorsDirectoryOpen(true)}
            onReschedule={(appt) => setMovingAppt(appt)}
            onCancel={(appt) => void handleAppointmentAction("cancel", appt)}
            onOpenVaccines={() => {
              setRecordFilter("vaccines");
              setActiveTab("records");
            }}
          />
        )}

        {activeTab === "records" && (
          <AsklepiosRecords
            filter={recordFilter}
            onChangeFilter={setRecordFilter}
            documents={data.documents || []}
            prescriptions={data.prescriptions || []}
            consultationMoms={data.consultation_moms || []}
            isDemo={isDemo}
            vaccineRefreshKey={vaccineRefreshKey}
            onOpenUpload={() => setUploadOpen(true)}
            onOpenScanRx={() => rxInputRef.current?.click()}
            onBookVaccine={(rec: PatientVaccineRecord & { beneficiary_name?: string | null }) => {
              openPrimaryBookingSheet({
                recordIds: [rec.id],
                familyMemberId: rec.family_member_id,
                beneficiaryName: rec.beneficiary_name || undefined,
                vaccineName: rec.vaccine_name,
                doseLabel: rec.dose_label,
                preferredDoctorName: rec.recommended_by_doctor_name || undefined,
              });
            }}
            onAskDoctorAboutLab={(headline) => {
              setChatDraft(`Doctor, could you review my report note: ${headline}?`);
              setActiveTab("messages");
            }}
          />
        )}

        {activeTab === "messages" && (
          <AsklepiosMessagesScreen
            doctorName={primaryDoctor}
            clinicName={clinicTitle}
            chatScope={chatScope}
            onChangeScope={setChatScope}
            messages={chatMessages}
            chatContext={chatContext}
            chatDraft={chatDraft}
            onChatDraftChange={setChatDraft}
            onSendMessage={(e) => {
              e.preventDefault();
              void submitChatText(chatDraft);
            }}
            onQuickPrompt={(txt) => void submitChatText(txt)}
            chatLoading={chatLoading}
            chatSending={chatSending}
            chatError={chatError}
            vitals={currentVitals}
            onOpenUpload={() => setUploadOpen(true)}
            onOpenEmergency={() => setEmergencyOpen(true)}
            chatEndRef={chatEndRef}
          />
        )}

        {activeTab === "health" && (
          <AsklepiosHealthScreen
            vitals={currentVitals}
            doses={currentDoses}
            careCoins={careCoins}
            hydrationMl={currentHydration}
            isDemo={isDemo}
            onAddHydration={() =>
              setHydrationByMember((prev) => ({
                ...prev,
                [activeFamilyId]: Math.min(3500, (prev[activeFamilyId] ?? (isDemo ? 1250 : 0)) + 250),
              }))
            }
            onToggleDose={(id, name) => void toggleDose(id, name)}
            onOpenQuickVitals={() => setQuickVitalsOpen(true)}
            onOpenScanRx={() => rxInputRef.current?.click()}
            onOpenAiDialer={() => setAiDialerOpen(true)}
          />
        )}
      </AsklepiosShell>

      {/* Hidden File Input for CamScanner Rx OCR */}
      <input
        ref={rxInputRef}
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0] || null;
          e.target.value = "";
          if (f) setCropFile(f);
          else if (isDemo) void runVisionRxScan({ demo: true });
        }}
      />

      {/* Toast Pill */}
      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0F172A] text-white px-4 py-2 text-[12px] font-bold shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Drawers & Modals */}
      <EmergencySheet
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        onUrgentPingClinic={() => {
          setChatScope("emergency");
          setActiveTab("messages");
        }}
      />

      <ProfilePrivacySheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        patientName={data.patient.full_name}
        patientPhone={data.patient.phone || ""}
        language={language}
        onChangeLanguage={(lang) => {
          setLanguage(lang);
          showToast(`Language switched to ${lang.toUpperCase()}`);
        }}
        onExportJson={exportPatientJson}
        onSignOut={() => void signOut()}
      />

      <GlobalSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        items={searchItems}
        onPickAction={(tab) => setActiveTab(tab)}
      />

      <QuickVitalsSheet
        open={quickVitalsOpen}
        onClose={() => setQuickVitalsOpen(false)}
        bp={qvBp}
        sugar={qvSugar}
        weight={qvWeight}
        onChangeBp={setQvBp}
        onChangeSugar={setQvSugar}
        onChangeWeight={setQvWeight}
        saving={qvSaving}
        error={qvError}
        onSubmit={(e) => void handleSaveVitals(e)}
      />

      <UploadReportSheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={uploadTitle}
        onChangeTitle={setUploadTitle}
        docType={uploadType}
        onChangeDocType={setUploadType}
        doctorName={uploadDoctorName}
        onChangeDoctorName={setUploadDoctorName}
        selectedFile={selectedFile}
        onSelectFile={setSelectedFile}
        uploading={uploading}
        error={uploadError}
        success={uploadSuccess}
        onSubmit={(e) => void handleUploadReport(e)}
      />

      <RescheduleModalSheet
        appt={movingAppt}
        dates={dates}
        selectedDate={reschedDate}
        onSelectDate={setReschedDate}
        slots={reschedSlots}
        selectedSlot={selectedSlot}
        onSelectSlot={setSelectedSlot}
        onClose={() => setMovingAppt(null)}
        onConfirm={() => {
          if (movingAppt && selectedSlot) {
            void handleAppointmentAction("reschedule", movingAppt, selectedSlot);
          }
        }}
      />

      <AiDialerModalSheet
        open={aiDialerOpen}
        onClose={() => setAiDialerOpen(false)}
        patientName={data.patient.full_name}
      />

      {/* Reusable Clinic / Doctor Booking Sheets */}
      {activeClinicSheet && (
        <ClinicBookingSheet
          clinic={activeClinicSheet}
          clinicsList={directoryClinics.length > 0 ? directoryClinics : [activeClinicSheet]}
          upcomingAtClinic={portalApptsSummary.filter((a) => a.slug === activeClinicSheet.slug)}
          demoMode={isDemo}
          selfName={data.patient.full_name}
          selfPhone={data.patient.phone || ""}
          vaccineContext={bookingVaccineCtx}
          onClose={() => {
            setActiveClinicSheet(null);
            setBookingVaccineCtx(null);
          }}
          onSelectDoctor={(name) => {
            const doc = directoryDoctors.find((d) =>
              d.full_name.toLowerCase().includes(name.toLowerCase())
            );
            if (doc) {
              setActiveClinicSheet(null);
              setActiveDoctorSheet(doc);
            }
          }}
          onRescheduleAppt={(appt) => {
            const matched = data.appointments.find((x) => x.id === appt.id);
            if (matched) setMovingAppt(matched);
          }}
          onCancelAppt={(appt) => {
            const matched = data.appointments.find((x) => x.id === appt.id);
            if (matched) void handleAppointmentAction("cancel", matched);
          }}
          onBookingConfirmed={(newAppt, ref) => {
            setActiveClinicSheet(null);
            setBookingVaccineCtx(null);
            setVaccineRefreshKey((k) => k + 1);
            if (isDemo) {
              setData((prev) =>
                prev
                  ? {
                      ...prev,
                      appointments: [
                        {
                          ...newAppt,
                          payment_status: "unpaid",
                          payment: null,
                        },
                        ...prev.appointments,
                      ],
                    }
                  : prev
              );
            } else {
              void loadPortal();
            }
            showToast(`Appointment confirmed · Ref ${ref}`);
            setActiveTab("visits");
          }}
        />
      )}

      {doctorsDirectoryOpen && (
        <DoctorsDirectoryModal
          doctors={directoryDoctors}
          appointments={portalApptsSummary}
          onSelectDoctor={(doc) => {
            setDoctorsDirectoryOpen(false);
            setActiveDoctorSheet(doc);
          }}
          onClose={() => setDoctorsDirectoryOpen(false)}
        />
      )}

      {activeDoctorSheet && (
        <Doctor360Sheet
          doctor={activeDoctorSheet}
          allUpcoming={portalApptsSummary.filter((a) => new Date(a.starts_at) >= new Date())}
          allPast={portalApptsSummary.filter((a) => new Date(a.starts_at) < new Date())}
          allPrescriptions={data.prescriptions || []}
          allDocuments={data.documents || []}
          demoMode={isDemo}
          selfName={data.patient.full_name}
          selfPhone={data.patient.phone || ""}
          onClose={() => setActiveDoctorSheet(null)}
          onOpenClinic={(slug) => {
            const matched = directoryClinics.find((c) => c.slug === slug);
            if (matched) {
              setActiveDoctorSheet(null);
              setActiveClinicSheet(matched);
            }
          }}
          onOpenChatWithDoctor={() => {
            setActiveDoctorSheet(null);
            setChatScope("doctor_direct");
            setActiveTab("messages");
          }}
          onOpenUploadForDoctor={(name) => {
            setActiveDoctorSheet(null);
            setUploadDoctorName(name);
            setUploadOpen(true);
          }}
          onRescheduleAppt={(appt) => {
            const matched = data.appointments.find((x) => x.id === appt.id);
            if (matched) setMovingAppt(matched);
          }}
          onCancelAppt={(appt) => {
            const matched = data.appointments.find((x) => x.id === appt.id);
            if (matched) void handleAppointmentAction("cancel", matched);
          }}
          onBookingConfirmed={(_newAppt, ref) => {
            setActiveDoctorSheet(null);
            showToast(`Booked with doctor · Ref ${ref}`);
            void loadPortal();
          }}
        />
      )}

      {/* CamScanner Smart Cropper & Rx Confirmation Sheet */}
      {cropFile && (
        <ClinicalScanCropper
          file={cropFile}
          mode="rx"
          title="Scan Prescription · Auto-Crop"
          onCancel={() => setCropFile(null)}
          onReady={(res) => {
            setCropFile(null);
            void runVisionRxScan({
              base64: res.base64,
              mimeType: res.mimeType,
              previewUrl: res.previewUrl,
            });
          }}
        />
      )}

      {rxConfirmOpen && (
        <RxConfirmSheet
          mode="patient"
          items={scannedRxItems}
          diagnosisContext={scanMeta.diagnosisContext}
          advice={scanMeta.advice}
          previewUrl={scanPreviewUrl}
          providerUsed={scanMeta.providerUsed}
          escalatedToPro={scanMeta.escalatedToPro}
          saving={confirmingRx}
          error={rxConfirmError}
          onCancel={() => setRxConfirmOpen(false)}
          onConfirm={(items) => void handleConfirmScannedRx(items)}
        />
      )}

      {scanningRx && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-6">
          <div className="rounded-3xl bg-white p-6 text-center space-y-2 shadow-xl max-w-xs w-full">
            <Loader2 className="size-7 animate-spin text-[#1B63F6] mx-auto" />
            <p className="text-[14px] font-extrabold text-[#0F172A]">Reading prescription...</p>
            <p className="text-[12px] text-slate-500">Extracting medicine names, timings &amp; meal rules</p>
          </div>
        </div>
      )}
    </>
  );
}
