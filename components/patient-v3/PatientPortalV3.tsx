"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarPlus,
  Camera,
  Download,
  Loader2,
  Lock,
  MessageSquare,
  PhoneCall,
  Plus,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { expandIndianDose } from "@/lib/rx/indian-rx-helpers";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";

const ClinicalScanCropper = dynamic(
  () => import("@/components/ocr/clinical-scan-cropper").then((m) => m.ClinicalScanCropper),
  { ssr: false }
);
const RxConfirmSheet = dynamic(
  () => import("@/components/ocr/rx-confirm-sheet").then((m) => m.RxConfirmSheet),
  { ssr: false }
);
const PatientWorkspaceEnhanced = dynamic(
  () => import("@/components/patient/patient-workspace-enhanced").then((m) => m.PatientWorkspaceEnhanced),
  { ssr: false }
);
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
import { V2ModalSheet } from "@/components/patient-v2/AsklepiosShell";
import { AsklepiosVisits } from "@/components/patient-v2/AsklepiosVisits";
import { AsklepiosRecords } from "@/components/patient-v2/AsklepiosRecords";
import { AsklepiosMessagesScreen } from "@/components/patient-v2/AsklepiosMessagesAndHealth";
import {
  AiDialerModalSheet,
  EmergencySheet,
  GlobalSearchSheet,
  QuickVitalsSheet,
  RescheduleModalSheet,
  UploadReportSheet,
} from "@/components/patient-v2/AsklepiosDrawers";
import {
  dateKeyIst,
  formatInIst,
  type DoseItemV2,
  type FamilyMemberV2,
  type PortalAppointment,
  type PortalDataV2,
  type RecordFilterV2,
  type V2Tab,
  type VitalReadingV2,
} from "@/components/patient-v2/types";
import { NixtioShell } from "./NixtioShell";
import { NixtioHome, type VitalLogEntryV3 } from "./NixtioHome";
import {
  NixtioCompanionPrompt,
  type CompanionPromptItem,
} from "./NixtioCompanionPrompt";
import {
  AddFamilyMemberSheet,
  ManualVisitLoggerSheet,
  V3CompleteProfileSheet,
} from "./ClassicFeatureSheets";

type SlotItem = { starts_at: string; label: string };

const DEFAULT_DEMO_VITAL_HISTORY: VitalLogEntryV3[] = [
  { id: "v-1", bp: "120/78", sugar: "98", weight: "71", dateLabel: "23 Dec" },
  { id: "v-2", bp: "124/82", sugar: "106", weight: "71.5", dateLabel: "21 Dec" },
  { id: "v-3", bp: "130/84", sugar: "112", weight: "72.1", dateLabel: "18 Dec" },
];

function shortIstDayMonth(iso?: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(iso ? new Date(iso) : new Date());
  } catch {
    return "Today";
  }
}

export function PatientPortalV3({ token }: { token: string }) {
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
  const [vitalHistoryByMember, setVitalHistoryByMember] = useState<Record<string, VitalLogEntryV3[]>>((): Record<string, VitalLogEntryV3[]> =>
    isDemo ? { self: DEFAULT_DEMO_VITAL_HISTORY } : {}
  );
  const [hydrationByMember, setHydrationByMember] = useState<Record<string, number>>((): Record<string, number> =>
    isDemo ? { self: 1250 } : {}
  );
  const [careCoins, setCareCoins] = useState<number>(() => (isDemo ? 120 : 0));
  const [checkedInToday, setCheckedInToday] = useState(false);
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

  // Drawers & Modals
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [addFamilyOpen, setAddFamilyOpen] = useState(false);
  const [manualVisitOpen, setManualVisitOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [aiDialerOpen, setAiDialerOpen] = useState(false);
  const [aiPresetRequest, setAiPresetRequest] = useState<{
    templateId: string;
    scheduleTime?: string;
    nonce: number;
  } | null>(null);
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

  // Legal T&C acceptance gate + PWA Install + Classic View Toggler
  const [tcReady, setTcReady] = useState(false);
  const [tcAccepted, setTcAccepted] = useState(false);
  const [tcChecked, setTcChecked] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [iosInstallHelpOpen, setIosInstallHelpOpen] = useState(false);

  const tcStorageKey = `synthycon_patient_tc_v1_${token ? token.slice(0, 12) : "default"}`;

  useEffect(() => {
    try {
      const savedTc = window.localStorage.getItem(tcStorageKey);
      if (savedTc === "accepted") {
        setTcAccepted(true);
      }
    } catch {
      // ignore storage failure
    } finally {
      setTcReady(true);
    }

    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalonePwa(Boolean(standalone));
    setIsIosSafari(/iphone|ipad|ipod/i.test(window.navigator.userAgent || ""));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, [tcStorageKey]);

  async function handlePwaInstallClick() {
    if (deferredInstallPrompt && typeof deferredInstallPrompt.prompt === "function") {
      try {
        await deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice?.catch(() => null);
        setDeferredInstallPrompt(null);
        return;
      } catch {
        // fallback to instructions
      }
    }
    setIosInstallHelpOpen(true);
  }

  function acceptTermsAndContinue() {
    if (!tcChecked) return;
    try {
      window.localStorage.setItem(tcStorageKey, "accepted");
      window.localStorage.setItem(`${tcStorageKey}_at`, new Date().toISOString());
    } catch {
      // ignore storage failure
    }
    setTcAccepted(true);
  }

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
        // ignore storage restrictions
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function handleAvatarUpload(file?: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      if (result) {
        setAvatarUrl(result);
        try {
          window.localStorage.setItem("synthycon_patient_avatar", result);
        } catch {
          // ignore storage quota errors
        }
        showToast("Profile photo updated");
      }
    };
    reader.readAsDataURL(file);
  }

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
          setFamilyMembers((prev) =>
            prev.length > 0 ? prev : [{ id: "demo-mom", full_name: "Kamala Devi", relation: "Mother" }]
          );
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
        if (wsJson.checked_in_today) setCheckedInToday(true);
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
          const nextHistory: Record<string, VitalLogEntryV3[]> = {};
          for (const v of wsJson.vitals_logs as Array<{
            id?: string;
            family_member_id?: string | null;
            bp_systolic?: number | null;
            bp_diastolic?: number | null;
            blood_sugar_mg_dl?: number | null;
            weight_kg?: number | null;
            recorded_at?: string | null;
          }>) {
            const key = v.family_member_id || "self";
            const bpStr = v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic ?? 80}` : null;
            const sugStr = v.blood_sugar_mg_dl != null ? String(v.blood_sugar_mg_dl) : null;
            const wtStr = v.weight_kg != null ? String(v.weight_kg) : null;

            nextHistory[key] = nextHistory[key] || [];
            nextHistory[key].push({
              id: v.id || `v-${nextHistory[key].length}`,
              bp: bpStr,
              sugar: sugStr,
              weight: wtStr,
              dateLabel: shortIstDayMonth(v.recorded_at),
            });

            if (!nextVitals[key]) {
              nextVitals[key] = {
                bp: bpStr || "120/78",
                sugar: sugStr || "98",
                weight: wtStr || "71.0",
              };
            }
          }
          setVitalByMember((prev) => ({ ...prev, ...nextVitals }));
          setVitalHistoryByMember((prev) => ({ ...prev, ...nextHistory }));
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
    if (isDemo) return () => window.clearTimeout(resetTimer);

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

  async function handleDailyCheckin() {
    if (checkedInToday) return;
    setCheckedInToday(true);
    setCareCoins((c) => c + 10);
    showToast("+10 Care Coins earned for today's check-in!");
    if (!isDemo) {
      await fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "daily_checkin" }),
      }).catch(() => {});
    }
  }

  function handleCompanionPromptAction(item: CompanionPromptItem) {
    const act = item.action;
    if (act.kind === "ai_preset") {
      setAiPresetRequest({
        templateId: act.templateId,
        scheduleTime: act.scheduleTime,
        nonce: Date.now(),
      });
      setAiDialerOpen(true);
    } else if (act.kind === "scan_rx") {
      rxInputRef.current?.click();
    } else if (act.kind === "upload_report") {
      setUploadOpen(true);
    } else if (act.kind === "daily_checkin") {
      void handleDailyCheckin();
    }
  }

  async function submitVitalReading(payload: {
    bp: string;
    sugar: string;
    weight: string;
  }): Promise<string | null> {
    const bpMatch = payload.bp.trim().match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
    if (payload.bp.trim() && !bpMatch) {
      return "Enter BP as systolic/diastolic (e.g. 120/80).";
    }
    const bp_systolic = bpMatch ? Number(bpMatch[1]) : null;
    const bp_diastolic = bpMatch ? Number(bpMatch[2]) : null;
    const blood_sugar_mg_dl = payload.sugar.trim() ? Number(payload.sugar) : null;
    const weight_kg = payload.weight.trim() ? Number(payload.weight) : null;

    if (!bp_systolic && !blood_sugar_mg_dl && !weight_kg) {
      return "Enter at least one reading (BP, Sugar, or Kg).";
    }
    if (bp_systolic !== null && (bp_systolic < 50 || bp_systolic > 260)) {
      return "Systolic BP must be between 50 and 260.";
    }
    if (bp_diastolic !== null && (bp_diastolic < 30 || bp_diastolic > 160)) {
      return "Diastolic BP must be between 30 and 160.";
    }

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
        return String(j.error || "Unable to save vitals.");
      }
    }

    const key = activeFamilyId || "self";
    const bpStr = bp_systolic ? `${bp_systolic}/${bp_diastolic ?? 80}` : null;
    const sugStr = blood_sugar_mg_dl != null ? String(blood_sugar_mg_dl) : null;
    const wtStr = weight_kg != null ? String(weight_kg) : null;

    setVitalByMember((prev) => {
      const cur = prev[key] || { bp: "--/--", sugar: "--", weight: "--" };
      return {
        ...prev,
        [key]: {
          bp: bpStr || cur.bp,
          sugar: sugStr || cur.sugar,
          weight: wtStr || cur.weight,
        },
      };
    });

    setVitalHistoryByMember((prev) => ({
      ...prev,
      [key]: [
        {
          id: `v-${Date.now()}`,
          bp: bpStr,
          sugar: sugStr,
          weight: wtStr,
          dateLabel: shortIstDayMonth(null),
        },
        ...(prev[key] || (isDemo && key === "self" ? DEFAULT_DEMO_VITAL_HISTORY : [])),
      ],
    }));

    showToast("Vitals logged & ready to share at OPD visit");
    return null;
  }

  async function handleSaveVitals(e: React.FormEvent) {
    e.preventDefault();
    setQvError("");
    setQvSaving(true);
    try {
      const err = await submitVitalReading({ bp: qvBp, sugar: qvSugar, weight: qvWeight });
      if (err) {
        setQvError(err);
        return;
      }
      setQuickVitalsOpen(false);
      setQvBp("");
      setQvSugar("");
      setQvWeight("");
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
        if (uploadType === "prescription") {
          const buf = await prepared.arrayBuffer();
          let bin = "";
          const bytes = new Uint8Array(buf);
          for (let i = 0; i < bytes.length; i += 0x8000) {
            bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          }
          void runVisionRxScan({
            base64: btoa(bin),
            mimeType: prepared.type || "image/jpeg",
          });
        }
        setUploadSuccess(
          uploadType === "prescription"
            ? "Prescription uploaded! Extracting medicines..."
            : "Report uploaded & queued for AI summary!"
        );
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

  function openPrimaryBookingSheet(vaccineCtx?: VaccineBookingContext | null, slugOrName?: string) {
    const q = (slugOrName || "").trim().toLowerCase();
    const matched =
      directoryClinics.find((c) => c.slug.toLowerCase() === q || c.name.toLowerCase() === q) ||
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

  function openDoctorProfile(doctorName: string) {
    const norm = doctorName.replace(/^Dr\.\s*/i, "").trim().toLowerCase();
    const matched = directoryDoctors.find((d) =>
      d.full_name.toLowerCase().includes(norm)
    );
    if (matched) {
      setActiveDoctorSheet(matched);
      return;
    }

    const fallbackClinic = directoryClinics[0];
    const clinicNm = data?.organization?.name || data?.business || fallbackClinic?.name || "Aurelia Medicity";
    const clinicSlugVal = data?.organization?.slug || data?.appointments?.[0]?.slug || fallbackClinic?.slug || "aurelia-medicity";
    const syntheticDoc: DirectoryDoctor = {
      key: `doc-${norm}`,
      full_name: doctorName,
      specialty: data?.appointments?.[0]?.service || "Specialist Consultation",
      phone_e164: fallbackClinic?.phone || "+91 93304 83304",
      chambers: [
        {
          organization_id: data?.organization?.id || fallbackClinic?.organization_id || "primary-clinic",
          clinic_name: clinicNm,
          clinic_slug: clinicSlugVal,
          role: "Senior Consultant",
          payment_mode: "pay_at_clinic",
          location_id: data?.appointments?.[0]?.location_id || fallbackClinic?.locations?.[0]?.id || "loc-1",
          chamber_name: data?.appointments?.[0]?.location || fallbackClinic?.locations?.[0]?.name || "Main Chamber",
          locality: data?.organization?.locality || fallbackClinic?.locality || "Salt Lake Sector V, Kolkata",
          pincode: data?.organization?.pincode || fallbackClinic?.pincode || "700091",
          phone: fallbackClinic?.phone || "+91 93304 83304",
          resource_id: data?.appointments?.[0]?.resource_id || fallbackClinic?.resources?.[0]?.id || "doc-1",
          services: fallbackClinic?.services || [
            { id: "svc-1", name: data?.appointments?.[0]?.service || "OPD Consultation", duration_minutes: 20, price_paise: 80000 },
          ],
        },
      ],
    };
    setActiveDoctorSheet(syntheticDoc);
  }

  function handleShareReferral() {
    if (!isDemo) {
      void fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "log_clinic_referral" }),
      }).catch(() => {});
    }
    setCareCoins((c) => c + 50);
    const shareText = encodeURIComponent(
      "Try Synthycon Care Pass — scan prescriptions into reminders, book zero-fee clinic slots, and get AI morning & medicine calls (with ₹20 free credit): https://care.synthycon.com/patient/v3?token=demo-portal"
    );
    window.open(`https://wa.me/?text=${shareText}`, "_blank", "noopener,noreferrer");
    showToast("+50 Care Coins credited for sharing Care Pass!");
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
      <div className="min-h-dvh bg-[#EAEBF6] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="size-8 animate-spin text-[#4442C9]" />
        <p className="text-[13.5px] font-bold text-slate-600">Loading Care Pass 3D...</p>
      </div>
    );
  }

  if (!data || error) {
    return (
      <div className="min-h-dvh bg-[#EAEBF6] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[28px] bg-white border border-slate-200 p-6 text-center space-y-4 shadow-sm">
          <ShieldAlert className="size-10 text-amber-600 mx-auto" />
          <h1 className="text-[18px] font-extrabold text-[#0F172A]">Care Pass Link Needed</h1>
          <p className="text-[13px] text-slate-600">
            {error || "Please open your personal WhatsApp link from your clinic to access your records."}
          </p>
          <div className="flex flex-col gap-2">
            <Link
              href="/patient/v3?token=demo-portal"
              className="rounded-2xl bg-[#4442C9] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="size-4" />
              Try Interactive 3D Demo Portal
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
  const currentVitalHistory = vitalHistoryByMember[activeFamilyId] ?? (isDemo && activeFamilyId === "self" ? DEFAULT_DEMO_VITAL_HISTORY : []);
  const currentHydration = hydrationByMember[activeFamilyId] ?? (isDemo ? 1250 : 0);
  const clinicTitle = data.organization?.name || data.business || "Aurelia Medicity";
  const clinicSlug = data.organization?.slug || upcomingAppts[0]?.slug || "aurelia-medicity";
  const primaryDoctor = data.primary_doctor || upcomingAppts[0]?.provider || "Dr. Aarav Sengupta (MD)";
  const unreadCount = (data.doctor_messages || []).filter((m) => !m.is_read).length;
  const isPreVisitLocked = !isDemo && data.care_pass_stage === "pre_visit";

  const latestRxMedicines = (data.prescriptions || [])
    .flatMap((rx) => rx.items || [])
    .slice(0, 8)
    .map((m) => ({ medicine_name: m.medicine_name, dosage: m.dosage || "" }));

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

  const classicViewHref = token
    ? `/patient?token=${encodeURIComponent(token)}&view=classic`
    : "/patient?view=classic";

  if (tcReady && !tcAccepted) {
    return (
      <div className="nixtio-v3-theme min-h-dvh bg-slate-950/95 text-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#4442C9]">
              Synthycon Care Pass · Patient Consent
            </span>
            <h1 className="text-xl font-extrabold text-slate-900">Terms &amp; Health Data Consent</h1>
            <p className="text-xs text-slate-500">
              Please review and accept before opening your digital prescriptions, reports, and appointment pass.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <p>
              <strong>1. Not for Medical Emergencies:</strong> Synthycon Care Pass is a digital companion for appointments, prescriptions, and reports. For urgent or life-threatening symptoms, call <strong>108 / 112</strong> or visit the nearest emergency room immediately.
            </p>
            <p>
              <strong>2. Digital Health &amp; Privacy Consent (DPDP Act):</strong> You consent to Synthycon securely displaying your clinic prescriptions, lab reports, vitals logs, and visit reminders from your treating clinic.
            </p>
            <p>
              <strong>3. Assistive AI &amp; WhatsApp Updates:</strong> AI voice/chat summaries and pill reminders are assistive only and do not replace your doctor&apos;s clinical advice.
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-800 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={tcChecked}
              onChange={(e) => setTcChecked(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[#4442C9]"
            />
            <span>
              I have read and accept the <strong>Terms &amp; Conditions</strong>, <strong>Privacy Policy</strong>, and digital health record consent.
            </span>
          </label>

          <button
            type="button"
            disabled={!tcChecked}
            onClick={acceptTermsAndContinue}
            className="w-full h-11 rounded-2xl bg-[#4442C9] text-sm font-bold text-white shadow-sm hover:bg-[#3836b0] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
          >
            Accept &amp; Open Care Pass →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="nixtio-v3-theme">
      <div className="sticky top-0 z-40 flex items-center justify-between gap-2 border-b border-indigo-100 bg-white/95 backdrop-blur px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {!isStandalonePwa && (
            <button
              type="button"
              onClick={handlePwaInstallClick}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#4442C9] px-3 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-[#3836b0] transition cursor-pointer"
            >
              <Download className="size-3" />
              <span>Install App</span>
            </button>
          )}
          <span className="hidden sm:inline text-[11px] font-semibold text-slate-500 truncate">
            3D Care Pass
          </span>
        </div>
        <Link
          href={classicViewHref}
          className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition"
        >
          Classic View
        </Link>
      </div>

      {iosInstallHelpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setIosInstallHelpOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">Install Synthycon Care Pass</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isIosSafari
                ? "On iPhone/iPad Safari: tap the Share button (square with arrow) at the bottom, then tap 'Add to Home Screen'."
                : "In your browser menu (⋮), tap 'Install App' or 'Add to Home screen' to keep your prescriptions and pill alarms one tap away."}
            </p>
            <button
              type="button"
              onClick={() => setIosInstallHelpOpen(false)}
              className="w-full h-10 rounded-xl bg-slate-900 text-xs font-bold text-white cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <NixtioShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        patientName={data.patient.full_name}
        clinicName={clinicTitle}
        familyMembers={familyMembers}
        activeFamilyId={activeFamilyId}
        onSelectFamilyId={setActiveFamilyId}
        onOpenAddFamily={() => setAddFamilyOpen(true)}
        onOpenClinic={() => openPrimaryBookingSheet(null, clinicSlug)}
        unreadMessagesCount={unreadCount}
        isDemo={isDemo}
        isPreVisitLocked={isPreVisitLocked}
        onOpenSearch={() => {
          if (isPreVisitLocked) {
            showToast("Other features will unlock automatically after your clinic visit.");
            return;
          }
          setSearchOpen(true);
        }}
        onOpenEmergency={() => setEmergencyOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenQuickMenu={() => {
          if (isPreVisitLocked) {
            showToast("Other features will unlock automatically after your clinic visit.");
            return;
          }
          setQuickMenuOpen(true);
        }}
      >
        {isPreVisitLocked && activeTab !== "home" ? (
          <div className="pt-8 px-1">
            <div className="rounded-[28px] bg-white border border-slate-200/90 p-6 text-center space-y-4 shadow-sm">
              <div className="size-14 rounded-2xl bg-[#EEF0FF] text-[#4442C9] flex items-center justify-center mx-auto">
                <Lock className="size-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-[17px] font-extrabold text-[#0F172A]">
                  Unlocks Post Clinic Visit
                </h2>
                <p className="text-[13px] leading-relaxed text-slate-600">
                  Your booking is confirmed on the Home screen. Other features — Digital Prescriptions, Reports, Doctor Chat &amp; Health Hub — will unlock automatically after your clinic visit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className="w-full rounded-2xl bg-[#4442C9] hover:bg-[#3735B0] text-white py-3 text-[13px] font-extrabold transition cursor-pointer"
              >
                Back to Home &amp; Booking Card
              </button>
            </div>
          </div>
        ) : (
        <>
        {activeTab === "home" && (
          <>
            {isPreVisitLocked && (
              <div className="mt-2 mb-1 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md px-3.5 py-2.5 text-[11.5px] text-white flex items-center gap-2">
                <Lock className="size-3.5 shrink-0 text-amber-300" />
                <span>
                  <strong>Booking Confirmed:</strong> Other Care Pass features will unlock automatically post visit.
                </span>
              </div>
            )}
            <NixtioHome
            patientName={data.patient.full_name}
            clinicName={clinicTitle}
            isDemo={isDemo}
            isPreVisitLocked={isPreVisitLocked}
            upcomingAppointments={upcomingAppts}
            documents={data.documents || []}
            doses={currentDoses}
            vitalHistory={currentVitalHistory}
            hydrationMl={currentHydration}
            careCoins={careCoins}
            checkedInToday={checkedInToday}
            onTriggerPromptAction={handleCompanionPromptAction}
            onNotifyBanner={showToast}
            onAddHydration={() => {
              setHydrationByMember((prev) => ({
                ...prev,
                [activeFamilyId]: Math.min(3500, (prev[activeFamilyId] ?? (isDemo ? 1250 : 0)) + 250),
              }));
              showToast("+250 ml hydration logged");
            }}
            onDailyCheckin={() => void handleDailyCheckin()}
            onLogQuickVital={(payload) => submitVitalReading(payload)}
            onShareVitalsToDoctor={(summary) => {
              setChatDraft(`Doctor, here is my latest reading before my OPD visit: ${summary}.`);
              setActiveTab("messages");
            }}
            onOpenAiDialer={() => {
              setAiPresetRequest({ templateId: "wakeup_beast", scheduleTime: "05:30", nonce: Date.now() });
              setAiDialerOpen(true);
            }}
            onOpenDoctor={(name) => {
              if (isPreVisitLocked) {
                showToast("Only Reschedule and Cancel are available before your visit. Full doctor profile unlocks post visit.");
                return;
              }
              openDoctorProfile(name);
            }}
            onOpenClinic={(slugOrNm) => {
              if (isPreVisitLocked) {
                showToast("Other clinic tools unlock automatically after your clinic visit.");
                return;
              }
              openPrimaryBookingSheet(null, slugOrNm);
            }}
            onOpenVisits={() => setActiveTab("visits")}
            onOpenRecords={() => {
              setRecordFilter("reports");
              setActiveTab("records");
            }}
            onOpenScanRx={() => rxInputRef.current?.click()}
            onOpenHealth={() => setActiveTab("health")}
            onToggleDose={(id, name) => void toggleDose(id, name)}
            onRescheduleAppt={(appt) => setMovingAppt(appt)}
            onCancelAppt={(appt) => void handleAppointmentAction("cancel", appt)}
            onBookNewVisit={() => openPrimaryBookingSheet(null)}
          />
          </>
        )}

        {activeTab === "visits" && (
          <div className="pt-3 space-y-3">
            <NixtioCompanionPrompt
              mode="strip"
              patientName={data.patient.full_name}
              onTriggerAction={handleCompanionPromptAction}
              onNotifyStatusChange={showToast}
            />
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
            <button
              type="button"
              onClick={() => setManualVisitOpen(true)}
              className="w-full rounded-2xl bg-white border border-dashed border-slate-300 py-3 px-4 text-[12.5px] font-bold text-[#4442C9] flex items-center justify-center gap-2 hover:bg-indigo-50/40 cursor-pointer"
            >
              <Plus className="size-4" />
              Log External Clinic or Hospital Visit
            </button>
          </div>
        )}

        {activeTab === "records" && (
          <div className="pt-3 space-y-3">
            <NixtioCompanionPrompt
              mode="strip"
              patientName={data.patient.full_name}
              onTriggerAction={handleCompanionPromptAction}
              onNotifyStatusChange={showToast}
            />

            {(data.doctor_messages || []).length > 0 && (
              <section className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 space-y-2">
                <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-[#4442C9] flex items-center gap-1.5">
                  <MessageSquare className="size-3.5" />
                  Doctor Remarks ({data.doctor_messages!.length})
                </h2>
                {data.doctor_messages!.slice(0, 3).map((dm) => (
                  <div key={dm.id} className="rounded-xl bg-[#F4F6FB] p-2.5 text-[12px]">
                    <p className="font-bold text-[#0F172A]">
                      {dm.doctor_name} · {formatInIst(dm.created_at, true)}
                    </p>
                    <p className="text-slate-600 mt-0.5">{dm.message}</p>
                  </div>
                ))}
              </section>
            )}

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
              onDeleteDocument={async (docId) => {
                const res = await fetch(`/api/patient/portal/upload?id=${encodeURIComponent(docId)}`, {
                  method: "DELETE",
                  credentials: "same-origin",
                });
                if (res.ok) {
                  setData((prev) =>
                    prev ? { ...prev, documents: (prev.documents || []).filter((d) => d.id !== docId) } : prev
                  );
                  showToast("Report deleted.");
                } else {
                  showToast("Could not delete report.");
                }
              }}
              onDeleteAllDocuments={async () => {
                const res = await fetch("/api/patient/portal/upload?all=true", {
                  method: "DELETE",
                  credentials: "same-origin",
                });
                if (res.ok) {
                  setData((prev) => (prev ? { ...prev, documents: [] } : prev));
                  showToast("All reports deleted.");
                } else {
                  showToast("Could not delete all reports.");
                }
              }}
            />

            {(data.prescriptions || []).length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full rounded-2xl bg-white border border-slate-200 py-2.5 px-4 text-[12.5px] font-bold text-[#0F172A] flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer print:hidden"
              >
                <Download className="size-4 text-[#4442C9]" />
                Print / Save Medicine Schedule PDF
              </button>
            )}
          </div>
        )}

        {activeTab === "messages" && (
          <div className="pt-3 space-y-2">
            <NixtioCompanionPrompt
              mode="strip"
              patientName={data.patient.full_name}
              onTriggerAction={handleCompanionPromptAction}
              onNotifyStatusChange={showToast}
            />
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
          </div>
        )}

        {activeTab === "health" && (
          <div className="pt-3 space-y-3">
            <NixtioCompanionPrompt
              mode="strip"
              patientName={data.patient.full_name}
              onTriggerAction={handleCompanionPromptAction}
              onNotifyStatusChange={showToast}
            />

            <button
              type="button"
              onClick={() => {
                setAiPresetRequest({ templateId: "wakeup_beast", scheduleTime: "05:30", nonce: Date.now() });
                setAiDialerOpen(true);
              }}
              className="w-full rounded-[22px] bg-gradient-to-r from-[#4442C9] to-[#6459EC] text-white p-3.5 flex items-center justify-between gap-3 shadow-md cursor-pointer"
            >
              <div className="text-left min-w-0">
                <p className="text-[13.5px] font-extrabold">AI Morning &amp; Medicine Call Coach</p>
                <p className="text-[11px] text-indigo-100 truncate">
                  Configure Wake-Up, Gym &amp; Med Calls · ₹20 free credit
                </p>
              </div>
              <span className="size-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <PhoneCall className="size-4" />
              </span>
            </button>

            <PatientWorkspaceEnhanced
              defaultName={data.patient.full_name}
              defaultPhone={data.patient.phone || ""}
              clinicSlug={clinicSlug}
              doctorName={primaryDoctor}
              latestPrescriptionMedicines={latestRxMedicines}
              onOpenScheduleTab={() => setActiveTab("visits")}
              hideBookingsCarousel={true}
              sectionFilter="all"
              initialCareTab="all"
              hideWelcomePopups={true}
              demoMode={isDemo}
            />
          </div>
        )}
        </>
        )}
      </NixtioShell>

      {/* Detached + Quick Actions Drawer */}
      <V2ModalSheet
        open={quickMenuOpen}
        title="Quick Actions"
        subtitle="Everything 1 tap away"
        onClose={() => setQuickMenuOpen(false)}
      >
        <div className="grid grid-cols-1 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              setAiPresetRequest({ templateId: "wakeup_beast", scheduleTime: "05:30", nonce: Date.now() });
              setAiDialerOpen(true);
            }}
            className="w-full rounded-2xl bg-gradient-to-r from-[#4442C9] to-[#6459EC] text-white p-3.5 flex items-center gap-3 text-left cursor-pointer"
          >
            <PhoneCall className="size-5 shrink-0" />
            <div>
              <p className="text-[13.5px] font-extrabold">AI Morning &amp; Medicine Call Coach</p>
              <p className="text-[11px] text-indigo-100">₹20 free trial credit · English, Hindi, Bengali</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              rxInputRef.current?.click();
            }}
            className="w-full rounded-2xl bg-[#F4F6FB] border border-slate-200 p-3.5 flex items-center gap-3 text-left cursor-pointer"
          >
            <Camera className="size-5 text-[#4442C9] shrink-0" />
            <div>
              <p className="text-[13.5px] font-extrabold text-[#0F172A]">Scan Prescription (CamScanner OCR)</p>
              <p className="text-[11px] text-slate-500">Auto-detect medicines &amp; set daily reminders</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              setUploadOpen(true);
            }}
            className="w-full rounded-2xl bg-[#F4F6FB] border border-slate-200 p-3.5 flex items-center gap-3 text-left cursor-pointer"
          >
            <UploadCloud className="size-5 text-[#4442C9] shrink-0" />
            <div>
              <p className="text-[13.5px] font-extrabold text-[#0F172A]">Upload Blood / Lab Report</p>
              <p className="text-[11px] text-slate-500">AI flags out-of-range parameters cleanly</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              setQuickVitalsOpen(true);
            }}
            className="w-full rounded-2xl bg-[#F4F6FB] border border-slate-200 p-3.5 flex items-center gap-3 text-left cursor-pointer"
          >
            <Activity className="size-5 text-[#7C3AED] shrink-0" />
            <div>
              <p className="text-[13.5px] font-extrabold text-[#0F172A]">Log Blood Pressure &amp; Sugar</p>
              <p className="text-[11px] text-slate-500">Syncs straight to your doctor dashboard</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickMenuOpen(false);
              openPrimaryBookingSheet(null);
            }}
            className="w-full rounded-2xl bg-[#F4F6FB] border border-slate-200 p-3.5 flex items-center gap-3 text-left cursor-pointer"
          >
            <CalendarPlus className="size-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-[13.5px] font-extrabold text-[#0F172A]">Book Doctor Visit</p>
              <p className="text-[11px] text-slate-500">Instant clinic slots · Pay at clinic ₹0</p>
            </div>
          </button>
        </div>
      </V2ModalSheet>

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

      {toastMsg && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0F172A] text-white px-4 py-2 text-[12px] font-bold shadow-lg max-w-[90vw] truncate">
          {toastMsg}
        </div>
      )}

      <AddFamilyMemberSheet
        open={addFamilyOpen}
        onClose={() => setAddFamilyOpen(false)}
        onAdded={(member) => {
          setFamilyMembers((prev) => [...prev, member]);
          setActiveFamilyId(member.id);
          showToast(`Added ${member.full_name} (${member.relation})`);
        }}
      />

      <ManualVisitLoggerSheet
        open={manualVisitOpen}
        onClose={() => setManualVisitOpen(false)}
        onSaved={(summary) => {
          showToast(`Logged external visit: ${summary}`);
        }}
      />

      <EmergencySheet
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        onUrgentPingClinic={() => {
          setChatScope("emergency");
          setActiveTab("messages");
        }}
      />

      <V3CompleteProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        patientName={data.patient.full_name}
        patientPhone={data.patient.phone || ""}
        language={language}
        onChangeLanguage={(lang) => {
          setLanguage(lang);
          showToast(`Language switched to ${lang.toUpperCase()}`);
        }}
        avatarUrl={avatarUrl}
        onUploadAvatar={handleAvatarUpload}
        onOpenAddFamily={() => setAddFamilyOpen(true)}
        onReferralShared={handleShareReferral}
        onExportJson={exportPatientJson}
        onSignOut={() => void signOut()}
        onNotifyBanner={showToast}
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
        presetRequest={aiPresetRequest}
      />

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
            setActiveClinicSheet(null);
            openDoctorProfile(name);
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
                        { ...newAppt, payment_status: "unpaid", payment: null },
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
            <Loader2 className="size-7 animate-spin text-[#4442C9] mx-auto" />
            <p className="text-[14px] font-extrabold text-[#0F172A]">Reading prescription...</p>
            <p className="text-[12px] text-slate-500">Extracting medicine names &amp; meal rules</p>
          </div>
        </div>
      )}
    </div>
  );
}
