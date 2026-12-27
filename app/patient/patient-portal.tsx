"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PatientWorkspaceEnhanced } from "@/components/patient/patient-workspace-enhanced";
import { PatientWhatsappChat } from "@/components/patient/patient-whatsapp-chat";
import {
  ClinicBookingSheet,
  Doctor360Sheet,
  DoctorsDirectoryModal,
  ReportsHubSheet,
  type DirectoryClinic,
  type DirectoryDoctor,
  type PortalApptSummary,
  type VaccineBookingContext,
} from "@/components/patient/medics-booking-sheets";
import { createClient } from "@/lib/supabase/client";
import { expandIndianDose, parseScheduleSlots } from "@/lib/rx/indian-rx-helpers";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import { PatientVaccineCard, type PatientVaccineRecord } from "@/components/immunization/patient-vaccine-card";
import { EncounterMomCard } from "@/components/encounters/encounter-mom-card";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import type { ConsultationMomSummary } from "@/lib/encounters/mom-types";
import {
  FileText,
  UploadCloud,
  Camera,
  MessageSquare,
  Calendar,
  Clock,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  Download,
  AlertCircle,
  Loader2,
  Plus,
  X,
  Smartphone,
  ExternalLink,
  Menu,
  Home,
  User,
  Bell,
  Search,
  Stethoscope,
  Pill,
  Star,
  LogOut,
  HeartPulse,
  Mail,
  Building2,
  LayoutGrid,
  Users,
  Check,
  Activity,
} from "lucide-react";

type Payment = {
  mode: "full_online" | "deposit_online";
  amount_paise: number;
  currency: string;
  status: string;
  paid_at: string | null;
};

type Appointment = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  payment_status: string;
  payment: Payment | null;
  service_id: string;
  location_id: string;
  resource_id: string;
  service: string;
  location: string;
  provider: string;
  slug: string;
};

type PrescriptionItem = {
  medicine_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
};

type Prescription = {
  id: string;
  prescription_number: string;
  issued_at: string;
  diagnosis: string | null;
  advice: string | null;
  tests_requested: string | null;
  follow_up_at: string | null;
  items: PrescriptionItem[];
};

type Visit = {
  id: string;
  occurred_at: string;
  encounter_type: string;
  follow_up_at: string | null;
  follow_up_status: string | null;
};

type CarePlan = {
  id: string;
  title: string;
  plan_type: string;
  status: string;
  starts_on: string;
  target_date: string | null;
  next_review_at: string | null;
  reminder_status: string | null;
  reminder_scheduled_for: string | null;
};

type DataRequest = {
  id: string;
  reference: string;
  request_type: string;
  status: string;
  created_at: string;
};

type VaultDocument = {
  id: string;
  title: string;
  document_type: string;
  storage_path: string;
  file_url: string | null;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by_patient: boolean;
  doctor_remark?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  doctor_name?: string | null;
  clinic_name?: string | null;
  organization_id?: string | null;
  ocr_status?: string | null;
  parsed_summary?: ParsedDocumentSummary | null;
  abnormal_count?: number;
  critical_flag?: boolean;
  created_at: string;
};

type DoctorMessage = {
  id: string;
  document_id?: string | null;
  document_title?: string | null;
  doctor_name: string;
  clinic_name?: string | null;
  message: string;
  is_read?: boolean;
  created_at: string;
};

type ChatMessage = {
  id: string;
  direction: "incoming" | "outgoing";
  text: string;
  senderLabel?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  timestamp: string;
  status?: string;
};

type ConsultationMomItem = {
  id: string;
  occurred_at: string;
  encounter_type: string;
  clinic_name?: string | null;
  doctor_name?: string | null;
  duration_sec?: number | null;
  mom_summary: ConsultationMomSummary;
};

type Portal = {
  scope: "bookings" | "records" | "all";
  expires_at: string;
  care_pass_stage?: "pre_visit" | "active_care_pass";
  pwa_installed_at?: string | null;
  booking_slug?: string | null;
  business: string;
  organization?: {
    id?: string;
    name?: string;
    slug?: string;
    locality?: string;
    pincode?: string;
  };
  primary_doctor?: string;
  patient: {
    id?: string;
    full_name: string;
    age: number | null;
    locality: string | null;
    pincode: string | null;
    phone?: string;
  };
  appointments: Appointment[];
  visits: Visit[];
  prescriptions: Prescription[];
  care_plans: CarePlan[];
  documents?: VaultDocument[];
  doctor_messages?: DoctorMessage[];
  consultation_moms?: ConsultationMomItem[];
  data_requests: DataRequest[];
};

type Slot = { starts_at: string; label: string };

const format = (value: string, withTime = true) =>
  new Intl.DateTimeFormat("en-IN", withTime
    ? { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }
  ).format(new Date(value));

function dateKey(value: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function PatientPortal({ token }: { token: string }) {
  const isDemoPortal = token === "demo-portal";
  const [data, setData] = useState<Portal | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [otpChallenge, setOtpChallenge] = useState<{
    maskedPhone: string;
    clinicName: string;
    bookingSlug: string | null;
  } | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpFeedback, setOtpFeedback] = useState("");
  const [directPhone, setDirectPhone] = useState("");
  const [directChallengeId, setDirectChallengeId] = useState("");
  const [directMaskedPhone, setDirectMaskedPhone] = useState("");
  const [directOtp, setDirectOtp] = useState("");
  const [directBusy, setDirectBusy] = useState(false);
  const [directFeedback, setDirectFeedback] = useState("");
  const [referralCopied, setReferralCopied] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem("synthycon_patient_avatar");
        if (saved) setAvatarUrl(saved);
      } catch {
        // Ignore storage restrictions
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
          // Ignore quota restrictions
        }
      }
    };
    reader.readAsDataURL(file);
  }

  // Medics 5-Tab Bottom Navigation: "home" | "care_hub" | "chat" | "schedule" | "profile"
  const [activeTab, setActiveTab] = useState<"home" | "care_hub" | "chat" | "schedule" | "profile">("home");
  const [careHubInitialTab, setCareHubInitialTab] = useState<"all" | "vitals" | "meds_habits" | "ai_clinic">("all");
  const [scheduleSubTab, setScheduleSubTab] = useState<"upcoming" | "completed" | "reports">("upcoming");
  const [homeSearch, setHomeSearch] = useState("");
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  // Calm Home Live Snapshot State (Family Switcher, Today's Doses & Quick Vitals Modal)
  const [familyMembers, setFamilyMembers] = useState<Array<{ id: string; full_name: string; relation: string }>>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string>("self");
  const [familyMenuOpen, setFamilyMenuOpen] = useState(false);
  const [doseListsByMember, setDoseListsByMember] = useState<Record<string, Array<{ id: string; name: string; timing: string; taken: boolean }>>>({});
  const [vitalByMember, setVitalByMember] = useState<Record<string, { bp: string; sugar: string; weight: string }>>({
    self: { bp: "120/78", sugar: "98", weight: "71.0" },
  });
  const [quickVitalsOpen, setQuickVitalsOpen] = useState(false);
  const [qvBp, setQvBp] = useState("");
  const [qvSugar, setQvSugar] = useState("");
  const [qvWeight, setQvWeight] = useState("");
  const [qvSaving, setQvSaving] = useState(false);
  const [qvError, setQvError] = useState("");
  const [uploadError, setUploadError] = useState("");

  // PWA Install Prompt State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosPrompt, setShowIosPrompt] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [isIosInAppWebview, setIsIosInAppWebview] = useState(false);
  const [iosLinkCopied, setIosLinkCopied] = useState(false);
  const [chatViewMode, setChatViewMode] = useState<"list" | "thread">("list");

  // Reschedule modal states
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [date, setDate] = useState(dateKey(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState("");

  // Document Upload State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadType, setUploadType] = useState<"lab_report" | "prescription" | "imaging" | "other">("lab_report");
  const [uploadDoctorName, setUploadDoctorName] = useState("");
  const [uploadOrganizationId, setUploadOrganizationId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Interactive Booking & Clinical Hub Modals/Sheets
  const [directoryClinics, setDirectoryClinics] = useState<DirectoryClinic[]>([]);
  const [directoryDoctors, setDirectoryDoctors] = useState<DirectoryDoctor[]>([]);
  const [activeClinicSheet, setActiveClinicSheet] = useState<DirectoryClinic | null>(null);
  const [activeDoctorSheet, setActiveDoctorSheet] = useState<DirectoryDoctor | null>(null);
  const [doctorsDirectoryOpen, setDoctorsDirectoryOpen] = useState(false);
  const [reportsHubOpen, setReportsHubOpen] = useState(false);
  const [bookingBanner, setBookingBanner] = useState("");
  const [bookingVaccineCtx, setBookingVaccineCtx] = useState<VaccineBookingContext | null>(null);
  const [vaccineRefreshKey, setVaccineRefreshKey] = useState(0);

  // Clinical Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatScope, setChatScope] = useState<"doctor_direct" | "clinic_desk" | "emergency">("doctor_direct");
  const [selectedChatOrgId, setSelectedChatOrgId] = useState<string>("");
  const [availableChatClinics, setAvailableChatClinics] = useState<Array<{ id: string; name: string }>>([]);
  const [chatError, setChatError] = useState("");
  const [chatContext, setChatContext] = useState<{
    doctor_name?: string;
    doctor_code?: string | null;
    is_within_free_window?: boolean;
    free_window_expires_at?: string | null;
    emergency_remaining?: number;
  } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const dates = useMemo(
    () => Array.from({ length: 14 }, (_, i) => {
      const d = new Date(`${dateKey(new Date())}T00:00:00+05:30`);
      d.setDate(d.getDate() + i);
      return d;
    }),
    []
  );

  // 1. Initial Load & Session Fetch
  const load = useCallback(async () => {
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
        isDemoPortal
          ? Promise.resolve(null)
          : fetch("/api/patient/workspace", { credentials: "include" }).catch(() => null),
      ]);
      const body = await portalRes.json();
      if (!portalRes.ok) {
        if (portalRes.status === 401 && body?.requiresDeviceOtp) {
          setOtpChallenge({
            maskedPhone: String(body.maskedPhone || ""),
            clinicName: String(body.clinicName || "Clinic"),
            bookingSlug: body.bookingSlug ? String(body.bookingSlug) : null,
          });
        }
        setError(body.error);
        setData(null);
      } else {
        setOtpChallenge(null);
        setData(body);
        setError("");
        const rxItems = Array.isArray(body?.prescriptions?.[0]?.items) ? body.prescriptions[0].items : [];
        const selfRxDoses = rxItems.slice(0, 4).map((item: PrescriptionItem, i: number) => ({
          id: `rx-dose-${i}`,
          name: `${item.medicine_name}${item.dosage ? ` · ${item.dosage}` : ""}`,
          timing: `${expandIndianDose(item.frequency)}${item.instructions ? ` · ${item.instructions}` : ""}`,
          taken: false,
        }));
        if (isDemoPortal) {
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
          window.history.replaceState({}, "", "/patient");
        }
      }
      if (dirRes && dirRes.ok) {
        const dirBody = await dirRes.json();
        if (Array.isArray(dirBody.clinics)) setDirectoryClinics(dirBody.clinics);
        if (Array.isArray(dirBody.doctors)) setDirectoryDoctors(dirBody.doctors);
      }
      if (wsRes && wsRes.ok) {
        const wsJson = await wsRes.json();
        if (Array.isArray(wsJson.family_members)) {
          setFamilyMembers(wsJson.family_members);
        }
        const takenSet = new Set<string>(
          Array.isArray(wsJson.meds_taken_today) ? wsJson.meds_taken_today.map(String) : []
        );
        if (Array.isArray(wsJson.medicine_reminders) && wsJson.medicine_reminders.length > 0) {
          const grouped: Record<string, Array<{ id: string; name: string; timing: string; taken: boolean }>> = {};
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
              timing: Array.isArray(r.schedule_times) && r.schedule_times.length > 0 ? r.schedule_times.join(" · ") : "Daily scheduled",
              taken: takenSet.has(r.id),
            });
          }
          setDoseListsByMember((prev) => ({ ...prev, ...grouped }));
        }
        if (Array.isArray(wsJson.vitals_logs) && wsJson.vitals_logs.length > 0) {
          const nextVitals: Record<string, { bp: string; sugar: string; weight: string }> = {};
          for (const v of wsJson.vitals_logs as Array<{
            family_member_id?: string | null;
            bp_systolic?: number | null;
            bp_diastolic?: number | null;
            blood_sugar_mg_dl?: number | null;
            weight_kg?: number | null;
          }>) {
            const key = v.family_member_id || "self";
            const cur = nextVitals[key] || { bp: "—", sugar: "—", weight: "—" };
            if (cur.bp === "—" && v.bp_systolic) {
              cur.bp = `${v.bp_systolic}/${v.bp_diastolic ?? 80}`;
            }
            if (cur.sugar === "—" && v.blood_sugar_mg_dl != null) {
              cur.sugar = String(v.blood_sugar_mg_dl);
            }
            if (cur.weight === "—" && v.weight_kg != null) {
              cur.weight = String(v.weight_kg);
            }
            nextVitals[key] = cur;
          }
          setVitalByMember((prev) => ({ ...prev, ...nextVitals }));
        }
      }
    } catch {
      setError("Network error connecting to your Health Vault.");
    } finally {
      setBusy(false);
    }
  }, [isDemoPortal, token]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (token) {
        void load();
        return;
      }
      setError("This secure link is incomplete.");
      setBusy(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDemoPortal, load, token]);

  // 2. PWA Detection & Installation Event Listener
  useEffect(() => {
    if (typeof window !== "undefined") {
      const pwaTimer = window.setTimeout(() => {
        const isRunningStandalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone;
        setIsStandalone(Boolean(isRunningStandalone));

        const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
        const inAppWebview = /WhatsApp|FBAN|FBAV|Instagram|Line|MicroMessenger/i.test(navigator.userAgent);
        if (isIos && !isRunningStandalone) {
          setShowIosPrompt(true);
          setIsIosInAppWebview(inAppWebview);
        }
        if (isRunningStandalone && !isDemoPortal) {
          void fetch("/api/patient/portal", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "mark_pwa_installed" }),
            credentials: "same-origin",
          }).catch(() => null);
        }
      }, 0);

      const handleBeforeInstallPrompt = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(e);
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      return () => {
        window.clearTimeout(pwaTimer);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      };
    }
  }, [isDemoPortal]);

  async function handleInstallPwa() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      if (!isDemoPortal) {
        void fetch("/api/patient/portal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "mark_pwa_installed" }),
          credentials: "same-origin",
        }).catch(() => null);
      }
    }
  }

  async function handleSendDeviceOtp() {
    setOtpBusy(true);
    setOtpFeedback("");
    try {
      const res = await fetch("/api/patient/portal/device-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp", token }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Could not send WhatsApp OTP.");
      setOtpRequested(true);
      setOtpFeedback("6-digit verification OTP sent to your registered WhatsApp number.");
    } catch (e: any) {
      setOtpFeedback(e?.message || "Failed to send OTP.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleVerifyDeviceOtp() {
    setOtpBusy(true);
    setOtpFeedback("");
    try {
      const res = await fetch("/api/patient/portal/device-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify_otp", token, otp: otpCode.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Incorrect OTP.");
      setOtpChallenge(null);
      await load();
    } catch (e: any) {
      setOtpFeedback(e?.message || "OTP verification failed.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleRequestDirectOtp() {
    setDirectBusy(true);
    setDirectFeedback("");
    try {
      const res = await fetch("/api/patient/portal/direct-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_otp", phone: directPhone.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.challengeId) throw new Error(json?.error || "Could not send WhatsApp OTP.");
      setDirectChallengeId(String(json.challengeId));
      setDirectMaskedPhone(String(json.maskedPhone || directPhone));
      setDirectOtp("");
      setDirectFeedback("6-digit WhatsApp OTP sent. Enter it below to unlock Care Pass.");
    } catch (e: any) {
      setDirectFeedback(e?.message || "Unable to send WhatsApp OTP.");
    } finally {
      setDirectBusy(false);
    }
  }

  async function handleVerifyDirectOtp() {
    setDirectBusy(true);
    setDirectFeedback("");
    try {
      const res = await fetch("/api/patient/portal/direct-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_otp",
          phone: directPhone.trim(),
          challengeId: directChallengeId,
          otp: directOtp.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.token) throw new Error(json?.error || "Incorrect OTP.");
      window.location.replace(`/patient?token=${encodeURIComponent(String(json.token))}`);
    } catch (e: any) {
      setDirectFeedback(e?.message || "OTP verification failed.");
    } finally {
      setDirectBusy(false);
    }
  }

  async function handleShareReferralLink() {
    const slug = data?.booking_slug || data?.organization?.slug || "";
    if (!slug || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/book/${encodeURIComponent(slug)}?ref=carepass`;
    const shareText = `Book your consultation at ${data?.business || "this clinic"} here: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${data?.business || "Clinic"} — Book Appointment`, text: shareText, url: shareUrl });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setReferralCopied(true);
      window.setTimeout(() => setReferralCopied(false), 3000);
    } catch {}
  }

  // 3. Clinical Chat Messages Fetch
  const loadChat = useCallback(async (silent = false) => {
    if (isDemoPortal) {
      setChatMessages((prev) =>
        prev.length > 0
          ? prev
          : [
              {
                id: "demo-c1",
                direction: "outgoing",
                senderLabel: "Dr. Aarav Sengupta (MD)",
                text: "Hello Aarav — your Care Vault & free 48-hour post-visit chat window is active. Share your fasting lab report or symptoms here anytime.",
                timestamp: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
                status: "read",
              },
              {
                id: "demo-c2",
                direction: "incoming",
                senderLabel: "You",
                text: "Thank you doctor! Acidity is much better after taking Pan-D before breakfast.",
                timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
                status: "read",
              },
            ]
      );
      setChatContext({
        doctor_name: "Dr. Aarav Sengupta (MD)",
        doctor_code: "DOC-KOL-014",
        is_within_free_window: true,
        free_window_expires_at: new Date(Date.now() + 36 * 3600 * 1000).toISOString(),
        emergency_remaining: 2,
      });
      setChatLoading(false);
      return;
    }
    if (!silent) setChatLoading(true);
    try {
      const scopeParam = chatScope === "clinic_desk" ? "clinic_desk" : "doctor";
      const orgParam = selectedChatOrgId ? `&org_id=${encodeURIComponent(selectedChatOrgId)}` : "";
      const res = await fetch(`/api/patient/portal/chat?scope=${scopeParam}${orgParam}`, {
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.ok) {
        const body = await res.json();
        setChatMessages(body.messages || []);
        if (Array.isArray(body.availableClinics)) {
          setAvailableChatClinics(body.availableClinics);
        }
        if (!selectedChatOrgId && typeof body.activeOrgId === "string" && body.activeOrgId) {
          setSelectedChatOrgId(body.activeOrgId);
        }
        if (body.chatContext) {
          setChatContext(body.chatContext);
          if (!silent && body.chatContext.is_within_free_window === false) {
            setChatScope((prev) => (prev === "doctor_direct" ? "clinic_desk" : prev));
          }
        }
      }
    } catch {
      // Non-blocking
    } finally {
      if (!silent) setChatLoading(false);
    }
  }, [chatScope, isDemoPortal, selectedChatOrgId]);

  useEffect(() => {
    if (activeTab !== "chat" || !data) return;
    const initTimer = window.setTimeout(() => {
      void loadChat(false);
    }, 0);
    if (isDemoPortal) {
      return () => window.clearTimeout(initTimer);
    }
    const timer = window.setInterval(() => {
      void loadChat(true);
    }, 3000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(timer);
    };
  }, [activeTab, data, isDemoPortal, loadChat]);

  useEffect(() => {
    if (activeTab !== "chat") return;
    const endEl = chatEndRef.current;
    const container = endEl?.parentElement;
    if (!container || chatSending) {
      endEl?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (distanceFromBottom < 140) {
      endEl?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, activeTab, chatSending]);

  // 4. Handle Chat Message Submission (Patient to Doctor)
  async function submitChatText(rawText: string) {
    const text = rawText.trim();
    if (!text || chatSending) return;

    setChatDraft("");
    setChatError("");
    setChatSending(true);

    const tempMsg: ChatMessage = {
      id: `temp_${Date.now()}`,
      direction: "incoming",
      text,
      timestamp: new Date().toISOString(),
      status: isDemoPortal ? "delivered" : "sending",
    };
    setChatMessages((prev) => [...prev, tempMsg]);

    if (isDemoPortal) {
      setTimeout(() => {
        setChatMessages((prev) => [
          ...prev,
          {
            id: `demo_reply_${Date.now()}`,
            direction: "outgoing",
            senderLabel: "Synthycon Clinic Concierge (Preview)",
            text: "Preview message received. In live clinics, this delivers directly to the attending doctor's CRM inbox & WhatsApp care thread.",
            timestamp: new Date().toISOString(),
            status: "read",
          },
        ]);
        setChatSending(false);
      }, 350);
      return;
    }

    try {
      const res = await fetch("/api/patient/portal/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, chatScope, org_id: selectedChatOrgId || undefined }),
        credentials: "same-origin",
      });
      const body = await res.json();
      if (res.ok && body.message) {
        setChatMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? body.message : m)));
        if (typeof body.emergency_remaining === "number") {
          setChatContext((prev) => ({ ...(prev ?? {}), emergency_remaining: body.emergency_remaining }));
        }
      } else {
        setChatMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
        setChatError(body.error || "Unable to send message.");
      }
    } catch {
      setChatMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? { ...m, status: "failed" } : m)));
    } finally {
      setChatSending(false);
    }
  }

  function handleSendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    void submitChatText(chatDraft);
  }

  // 5. Handle Document Upload Submission
  async function handleDocumentUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile || uploading) return;

    setUploading(true);
    setUploadSuccess("");
    setUploadError("");

    const chosenDoctorName = uploadDoctorName || doctorName;
    const matchedDoc = directoryDoctors.find(
      (d) =>
        d.full_name.replace(/^Dr\.\s*/i, "").trim().toLowerCase() ===
        chosenDoctorName.replace(/^Dr\.\s*/i, "").trim().toLowerCase()
    );
    const chosenChamber = matchedDoc?.chambers.find(
      (ch) => !uploadOrganizationId || ch.organization_id === uploadOrganizationId
    ) || matchedDoc?.chambers[0];
    const resolvedOrgId = uploadOrganizationId || chosenChamber?.organization_id || data?.organization?.id || "";
    const resolvedClinicName = chosenChamber?.clinic_name || data?.organization?.name || data?.business || "Primary Clinic";

    if (isDemoPortal) {
      const demoNewDoc: VaultDocument = {
        id: `demo-doc-${crypto.randomUUID()}`,
        title: uploadTitle || selectedFile.name,
        document_type: uploadType,
        storage_path: "",
        file_url: null,
        mime_type: selectedFile.type || "application/pdf",
        file_size_bytes: selectedFile.size,
        uploaded_by_patient: true,
        doctor_name: chosenDoctorName,
        clinic_name: resolvedClinicName,
        organization_id: resolvedOrgId || null,
        doctor_remark: null,
        created_at: new Date().toISOString(),
      };
      setData((prev) =>
        prev ? { ...prev, documents: [demoNewDoc, ...(prev.documents ?? [])] } : prev
      );
      setUploadSuccess(`Shared with ${chosenDoctorName} & ${resolvedClinicName} CRM Desk!`);
      setSelectedFile(null);
      setUploadTitle("");
      setUploading(false);
      setTimeout(() => {
        setUploadModalOpen(false);
        setUploadSuccess("");
      }, 1100);
      return;
    }

    const preparedFile = await compressMedicalImageForUpload(selectedFile);
    const formData = new FormData();
    formData.append("file", preparedFile);
    formData.append("documentType", uploadType);
    formData.append("title", uploadTitle || preparedFile.name);
    if (chosenDoctorName) formData.append("doctorName", chosenDoctorName);
    if (resolvedOrgId) formData.append("organizationId", resolvedOrgId);
    if (chosenChamber?.resource_id) formData.append("resourceId", chosenChamber.resource_id);
    if (matchedDoc?.doctor_id) formData.append("networkDoctorId", matchedDoc.doctor_id);

    try {
      const res = await fetch("/api/patient/portal/upload", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      const body = await res.json();

      if (!res.ok) {
        setUploadError(body.error || "Upload failed.");
      } else {
        if (body?.document?.id) {
          void fetch("/api/ocr/analyze-document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ documentId: body.document.id }),
            credentials: "same-origin",
          }).catch(() => {});
        }
        setUploadSuccess(`Uploaded & shared with ${chosenDoctorName} and clinic desk!`);
        setSelectedFile(null);
        setUploadTitle("");
        setTimeout(() => {
          setUploadModalOpen(false);
          setUploadSuccess("");
          setUploadError("");
          void load();
        }, 1200);
      }
    } catch {
      setUploadError("Network error uploading file.");
    } finally {
      setUploading(false);
    }
  }

  // Reschedule slots loader
  useEffect(() => {
    if (!moving) return;
    const timer = window.setTimeout(() => {
      setSlots([]);
      setSelected("");
    }, 0);
    if (isDemoPortal) {
      const demoTimer = window.setTimeout(() => {
        setSlots(
          ["10:30 AM", "11:15 AM", "12:00 PM", "04:30 PM", "05:15 PM", "06:00 PM"].map((label, idx) => {
            const [hm, mer] = label.split(" ");
            const [hhStr, mmStr] = hm.split(":");
            let hh = Number(hhStr);
            if (mer === "PM" && hh < 12) hh += 12;
            const iso = new Date(`${date}T${String(hh).padStart(2, "0")}:${mmStr}:00+05:30`).toISOString();
            return { slot_id: `demo-resched-${idx}`, starts_at: iso, label };
          })
        );
      }, 60);
      return () => {
        window.clearTimeout(timer);
        window.clearTimeout(demoTimer);
      };
    }
    createClient()
      .rpc("get_public_booking_slots", {
        p_slug: moving.slug,
        p_service_id: moving.service_id,
        p_location_id: moving.location_id,
        p_resource_id: moving.resource_id,
        p_date: date,
      })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setSlots((data as Slot[]) ?? []);
      });
    return () => window.clearTimeout(timer);
  }, [moving, date, isDemoPortal]);

  async function act(action: "cancel" | "reschedule", appointment: Appointment, startsAt?: string) {
    if (isDemoPortal) {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          appointments: prev.appointments.map((a) =>
            a.id === appointment.id
              ? {
                  ...a,
                  status: action === "cancel" ? "cancelled" : "confirmed",
                  starts_at: startsAt || a.starts_at,
                  ends_at: startsAt
                    ? new Date(Date.parse(startsAt) + 30 * 60000).toISOString()
                    : a.ends_at,
                }
              : a
          ),
        };
      });
      setBookingBanner(
        action === "cancel"
          ? `Appointment with ${appointment.provider} cancelled.`
          : `Appointment with ${appointment.provider} rescheduled.`
      );
      setMoving(null);
      return;
    }
    setBusy(true);
    setError("");
    const response = await fetch("/api/patient/portal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, appointmentId: appointment.id, startsAt }),
      referrerPolicy: "no-referrer",
      credentials: "same-origin",
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error);
      setBusy(false);
      return;
    }
    setMoving(null);
    await load();
  }

  async function signOut() {
    setBusy(true);
    await fetch("/api/patient/portal", { method: "DELETE", credentials: "same-origin", referrerPolicy: "no-referrer" });
    setData(null);
    setError("You have signed out. Request a fresh secure link in WhatsApp whenever you need access.");
    setBusy(false);
  }

  function openClinicBySlugOrName(slugOrName?: string) {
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
        resources: [{ id: "doc-1", name: data?.primary_doctor ? (data.primary_doctor.trim().startsWith("Dr.") ? data.primary_doctor.trim() : `Dr. ${data.primary_doctor.trim()}`) : "Dr. Aarav Sengupta (MD)" }],
        assignments: [],
      };
    setActiveDoctorSheet(null);
    setDoctorsDirectoryOpen(false);
    setActiveClinicSheet(matched);
  }

  function openDoctorByName(name: string) {
    const needle = name.replace(/^Dr\.\s*/i, "").trim().toLowerCase();
    const matched =
      directoryDoctors.find(
        (d) =>
          d.full_name.replace(/^Dr\.\s*/i, "").trim().toLowerCase() === needle ||
          d.full_name.toLowerCase().includes(needle)
      ) ||
      directoryDoctors[0] || {
        key: needle || "primary-doc",
        full_name: name.startsWith("Dr.") ? name : `Dr. ${name}`,
        specialty: "Attending Specialist",
        phone_e164: "+91 93304 83304",
        chambers: [
          {
            organization_id: data?.organization?.id || "primary-clinic",
            clinic_name: data?.organization?.name || data?.business || "Aurelia Medicity · Kolkata",
            clinic_slug: data?.organization?.slug || "aurelia-medicity",
            role: "Primary Consultant",
            payment_mode: "pay_at_location",
            location_id: data?.appointments?.[0]?.location_id || null,
            chamber_name: data?.appointments?.[0]?.location || "Main Chamber",
            locality: data?.organization?.locality || "Salt Lake Sector V, Kolkata",
            pincode: data?.organization?.pincode || "700091",
            phone: "+91 93304 83304",
            resource_id: data?.appointments?.[0]?.resource_id || null,
            services: [{ id: "svc-1", name: "OPD Consultation", duration_minutes: 20, price_paise: 80000 }],
          },
        ],
      };
    setActiveClinicSheet(null);
    setDoctorsDirectoryOpen(false);
    setReportsHubOpen(false);
    setActiveDoctorSheet(matched);
  }

  function openUploadForDoctor(targetDoctorName?: string, targetOrgId?: string | null) {
    const resolvedDoc = targetDoctorName || doctorName;
    const matchedDoc = directoryDoctors.find(
      (d) => d.full_name.replace(/^Dr\.\s*/i, "").trim().toLowerCase() === resolvedDoc.replace(/^Dr\.\s*/i, "").trim().toLowerCase()
    );
    const resolvedOrg =
      targetOrgId ||
      matchedDoc?.chambers[0]?.organization_id ||
      directoryDoctors[0]?.chambers[0]?.organization_id ||
      data?.organization?.id ||
      "";
    setUploadDoctorName(matchedDoc?.full_name || resolvedDoc);
    setUploadOrganizationId(resolvedOrg);
    setUploadModalOpen(true);
  }

  function handleBookingConfirmed(newAppt: PortalApptSummary, bookingRef: string) {
    const apptRecord: Appointment = {
      id: newAppt.id,
      starts_at: newAppt.starts_at,
      ends_at: newAppt.ends_at,
      status: newAppt.status,
      payment_status: "pay_at_clinic",
      payment: null,
      service_id: newAppt.service_id,
      location_id: newAppt.location_id,
      resource_id: newAppt.resource_id,
      service: newAppt.service,
      location: newAppt.location,
      provider: newAppt.provider,
      slug: newAppt.slug,
    };
    setData((prev) =>
      prev ? { ...prev, appointments: [apptRecord, ...prev.appointments] } : prev
    );
    setBookingBanner(`Booking confirmed (${bookingRef}) · ${newAppt.provider}`);
    setBookingVaccineCtx(null);
    setVaccineRefreshKey((k) => k + 1);
    if (!isDemoPortal) {
      void load();
    }
  }

  function handleBookVaccine(rec: PatientVaccineRecord & { beneficiary_name?: string | null }) {
    const matchedClinic =
      (rec.organization_id
        ? directoryClinics.find((c) => c.organization_id === rec.organization_id)
        : null) ||
      directoryClinics[0] ||
      (data?.organization?.id
        ? {
            organization_id: data.organization.id,
            name: data.organization.name || data.business,
            slug: data.organization.slug || "",
            locality: data.organization.locality || "",
            pincode: data.organization.pincode || "",
            phone: "",
            locations: [],
            services: [],
            resources: [],
            assignments: [],
          }
        : null);

    if (!matchedClinic) {
      setBookingBanner("No clinic booking page available yet for this vaccine.");
      return;
    }

    setBookingVaccineCtx({
      recordIds: [rec.id],
      familyMemberId: rec.family_member_id || null,
      beneficiaryName: rec.beneficiary_name || null,
      vaccineName: rec.vaccine_name,
      doseLabel: rec.dose_label,
      preferredDoctorName: rec.recommended_by_doctor_name || null,
    });
    setActiveClinicSheet(matchedClinic);
  }

  function switchTab(nextTab: "home" | "care_hub" | "chat" | "schedule" | "profile") {
    if (typeof document !== "undefined") {
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    if (nextTab !== "chat") {
      setChatViewMode("list");
    }
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0 });
    }
  }

  function openCareHubTab(subTab: "all" | "vitals" | "meds_habits" | "ai_clinic" = "all") {
    setCareHubInitialTab(subTab);
    switchTab("care_hub");
  }

  async function toggleHomeDose(doseId: string, doseName: string) {
    const memberKey = activeFamilyId || "self";
    const wasTaken = Boolean((doseListsByMember[memberKey] ?? []).find((d) => d.id === doseId)?.taken);
    setDoseListsByMember((prev) => ({
      ...prev,
      [memberKey]: (prev[memberKey] ?? []).map((d) => (d.id === doseId ? { ...d, taken: !d.taken } : d)),
    }));
    if (!isDemoPortal && !wasTaken) {
      try {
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
        });
      } catch {
        // Ignore silent sync fallback
      }
    }
  }

  async function saveQuickHomeVital(e: React.FormEvent) {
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
    if (bp_systolic !== null && (bp_systolic < 50 || bp_systolic > 260)) {
      setQvError("Systolic BP must be between 50 and 260.");
      return;
    }
    if (bp_diastolic !== null && (bp_diastolic < 30 || bp_diastolic > 160)) {
      setQvError("Diastolic BP must be between 30 and 160.");
      return;
    }
    if (blood_sugar_mg_dl !== null && (blood_sugar_mg_dl < 20 || blood_sugar_mg_dl > 800)) {
      setQvError("Sugar must be between 20 and 800 mg/dL.");
      return;
    }
    if (weight_kg !== null && (weight_kg < 2 || weight_kg > 350)) {
      setQvError("Weight must be between 2 and 350 kg.");
      return;
    }

    setQvSaving(true);
    try {
      if (!isDemoPortal) {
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
          const errJson = await res.json().catch(() => ({}));
          setQvError(String(errJson.error || "Unable to save vitals."));
          return;
        }
      }
      const memberKey = activeFamilyId || "self";
      setVitalByMember((prev) => {
        const cur = prev[memberKey] || { bp: "—", sugar: "—", weight: "—" };
        return {
          ...prev,
          [memberKey]: {
            bp: bp_systolic ? `${bp_systolic}/${bp_diastolic ?? 80}` : cur.bp,
            sugar: blood_sugar_mg_dl != null ? String(blood_sugar_mg_dl) : cur.sugar,
            weight: weight_kg != null ? String(weight_kg) : cur.weight,
          },
        };
      });
      setQvBp("");
      setQvSugar("");
      setQvWeight("");
      setQuickVitalsOpen(false);
      setBookingBanner("Vitals saved & synced with your doctor.");
    } finally {
      setQvSaving(false);
    }
  }

  const upcoming = (data?.appointments ?? [])
    .filter((a) => new Date(a.starts_at) > new Date() && !["cancelled", "completed", "no_show"].includes(a.status))
    .sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));

  const past = (data?.appointments ?? [])
    .filter((a) => new Date(a.starts_at) <= new Date() || ["cancelled", "completed", "no_show"].includes(a.status))
    .slice(0, 12);

  const rawPrimaryDoc = (data?.primary_doctor || "").trim();
  const doctorName = rawPrimaryDoc
    ? (rawPrimaryDoc.startsWith("Dr.") ? rawPrimaryDoc : `Dr. ${rawPrimaryDoc}`)
    : "Attending Doctor";
  const resolvedPrimaryDoctor = (rawPrimaryDoc || "Aarav Sengupta (MD)").replace(/^Dr\.\s*/i, "");
  const unreadReportsCount = data?.doctor_messages?.length ?? 0;
  const selfDisplayName = (data?.patient?.full_name || "Patient").split(" (")[0];
  const selectedFamilyMember = familyMembers.find((f) => f.id === activeFamilyId);
  const activePatientFirst = (selectedFamilyMember?.full_name || selfDisplayName).split(" ")[0];
  const todayDoses = doseListsByMember[activeFamilyId] ?? doseListsByMember.self ?? [];
  const latestVital = vitalByMember[activeFamilyId] ?? vitalByMember.self ?? { bp: "—", sugar: "—", weight: "—" };
  const pendingDosesCount = todayDoses.filter((d) => !d.taken).length;

  const isImmersiveChatThread = activeTab === "chat" && chatViewMode === "thread";

  return (
    <div
      style={{ colorScheme: "light" }}
      className="care-pass-root min-h-[100dvh] bg-[#F2F6F5] flex justify-center selection:bg-[#199A8E] selection:text-white"
    >
      {/* Mobile-First Application Container Frame */}
      <main
        className={`w-full max-w-md bg-white flex flex-col shadow-xl relative border-x border-[#E8F3F1] overflow-x-hidden ${
          isImmersiveChatThread ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
        }`}
      >
        {/* Left-Hand Quick Care Drawer (accessible from Profile menu) */}
        {portfolioOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-[#101623]/50 backdrop-blur-xs"
              onClick={() => setPortfolioOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[82vw] bg-white text-[#101623] h-full flex flex-col justify-between p-5 shadow-2xl border-r border-[#E8F3F1]">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-gradient-to-br from-[#52D1C6] to-[#199A8E] p-1.5 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/brand/logos/synthycon-symbol-reverse.png"
                        alt="Synthycon"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="text-xs font-bold tracking-tight text-[#101623]">Synthycon Care Pass</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPortfolioOpen(false)}
                    aria-label="Close sidebar"
                    className="p-1.5 rounded-full hover:bg-[#E8F3F1] text-[#5A6270] hover:text-[#101623] cursor-pointer"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="rounded-2xl bg-[#E8F3F1] p-4 flex items-center gap-3">
                  <label className="relative cursor-pointer group shrink-0" title="Click to upload your photo">
                    <div className="size-12 rounded-full overflow-hidden bg-gradient-to-br from-[#52D1C6] to-[#199A8E] grid place-items-center text-white font-bold text-base border-2 border-white">
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatarUrl} alt="Patient" className="w-full h-full object-cover" />
                      ) : (
                        <span>{(data?.patient?.full_name || "P").slice(0, 1)}</span>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                    />
                  </label>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#101623] truncate">
                      {data?.patient?.full_name || "Patient Profile"}
                    </div>
                    <div className="text-[11px] font-medium text-[#199A8E] truncate">
                      {data?.organization?.name || data?.business || "Synthycon Clinic"}
                    </div>
                  </div>
                </div>

                <nav className="space-y-1.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("home");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "home" ? "bg-[#199A8E] text-white" : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Home (Clinical Today)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openCareHubTab("all");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "care_hub" ? "bg-[#199A8E] text-white" : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Care Hub (Vitals, Alarms &amp; AI)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("chat");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "chat" ? "bg-[#199A8E] text-white" : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Doctor &amp; Clinic Messages
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleSubTab("upcoming");
                      setActiveTab("schedule");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "schedule" && scheduleSubTab !== "reports"
                        ? "bg-[#199A8E] text-white"
                        : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Schedule &amp; Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleSubTab("reports");
                      setActiveTab("schedule");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "schedule" && scheduleSubTab === "reports"
                        ? "bg-[#199A8E] text-white"
                        : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Lab Reports &amp; Digital Rx
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("profile");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                      activeTab === "profile" ? "bg-[#199A8E] text-white" : "text-[#101623] hover:bg-[#E8F3F1]"
                    }`}
                  >
                    Profile &amp; DPDP Settings
                  </button>
                </nav>
              </div>

              <div className="pt-4 border-t border-[#E8F3F1] space-y-2">
                {deferredPrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleInstallPwa();
                      setPortfolioOpen(false);
                    }}
                    className="w-full h-10 rounded-full bg-[#199A8E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Install App on Home Screen
                  </button>
                )}
                {data && (
                  <button
                    type="button"
                    onClick={() => {
                      setPortfolioOpen(false);
                      setLogoutModalOpen(true);
                    }}
                    className="w-full h-10 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* PWA Smart "Save as App" Banner */}
        {!isStandalone && deferredPrompt && (
          <div className="bg-gradient-to-r from-[#199A8E] to-[#52D1C6] text-white px-4 py-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Smartphone className="size-4 shrink-0" />
              <span>Install Care Pass on your home screen.</span>
            </div>
            <button
              onClick={handleInstallPwa}
              className="bg-white text-[#199A8E] font-bold px-3 py-1 rounded-full text-xs hover:bg-[#E8F3F1] transition shrink-0"
            >
              Install App
            </button>
          </div>
        )}

        {/* iOS Add to Home Screen Interactive Banner */}
        {showIosPrompt && !isImmersiveChatThread && (
          <div className="bg-[#E8F3F1] text-[#101623] px-4 py-2 text-xs flex items-center justify-between gap-2 border-b border-[#199A8E]/15">
            <button
              type="button"
              onClick={() => setIosGuideOpen(true)}
              className="flex-1 text-left flex items-center gap-2 cursor-pointer"
            >
              <Smartphone className="size-4 text-[#199A8E] shrink-0" />
              <span className="truncate">
                <span className="font-semibold text-[#199A8E]">Save Care Pass on iPhone</span>
                <span className="text-[#5A6270]"> · Tap for steps</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setIosGuideOpen(true)}
              className="px-2.5 py-1 rounded-full bg-[#199A8E] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Install
            </button>
            <button
              type="button"
              onClick={() => setShowIosPrompt(false)}
              aria-label="Dismiss iPhone install hint"
              className="text-[#5A6270] hover:text-[#101623] px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Booking Confirmation Toast Banner */}
        {bookingBanner && (
          <div className="bg-[#E8F3F1] border-b border-[#199A8E]/20 px-4 py-2 flex items-center justify-between gap-2 text-xs text-[#101623]">
            <span className="font-medium text-[#199A8E]">{bookingBanner}</span>
            <button
              type="button"
              onClick={() => setBookingBanner("")}
              className="text-[#5A6270] hover:text-[#101623] px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Loading / Error State Screens */}
        {busy && !data ? (
          <div className="flex-1 grid place-items-center p-8 text-center bg-white">
            <div className="space-y-3">
              <Loader2 className="size-8 animate-spin text-[#199A8E] mx-auto" />
              <h2 className="text-sm font-semibold text-[#101623]">Accessing verified patient vault…</h2>
              <p className="text-xs text-[#555555]">Secured via WhatsApp authorization</p>
            </div>
          </div>
        ) : otpChallenge && !data ? (
          <div className="flex-1 grid place-items-center p-6 text-center bg-white">
            <div className="w-full max-w-sm space-y-4 rounded-2xl border border-[#E8F3F1] bg-[#FBFBFB] p-6">
              <div className="size-12 rounded-2xl bg-[#E8F3F1] text-[#199A8E] grid place-items-center mx-auto">
                <HeartPulse className="size-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#101623]">Verify New Device</h2>
                <p className="text-xs text-[#555555]">
                  This Care Pass belongs to patient mobile {otpChallenge.maskedPhone || "registered with clinic"} at{" "}
                  <strong>{otpChallenge.clinicName}</strong>.
                </p>
              </div>
              {!otpRequested ? (
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={handleSendDeviceOtp}
                  className="w-full h-11 rounded-full bg-[#199A8E] text-white text-xs font-semibold cursor-pointer"
                >
                  {otpBusy ? "Sending OTP…" : "Send 6-Digit WhatsApp OTP"}
                </button>
              ) : (
                <div className="space-y-2">
                  <input
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    inputMode="numeric"
                    className="w-full h-11 rounded-xl border border-slate-300 bg-white text-center text-base font-bold tracking-widest"
                  />
                  <button
                    type="button"
                    disabled={otpBusy || otpCode.length !== 6}
                    onClick={handleVerifyDeviceOtp}
                    className="w-full h-11 rounded-full bg-[#199A8E] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {otpBusy ? "Verifying…" : "Unlock Care Pass"}
                  </button>
                </div>
              )}
              {otpFeedback && <p className="text-[11px] font-medium text-[#199A8E]">{otpFeedback}</p>}
              {otpChallenge.bookingSlug && (
                <div className="pt-3 border-t border-[#E8F3F1] space-y-2">
                  <p className="text-[11px] text-[#5A6270]">Referred by a friend or family member?</p>
                  <a
                    href={`/book/${encodeURIComponent(otpChallenge.bookingSlug)}?ref=carepass`}
                    className="w-full inline-flex items-center justify-center h-10 rounded-full border border-[#199A8E] text-[#199A8E] text-xs font-semibold"
                  >
                    Book an Appointment for Yourself →
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : error && !data ? (
          <div className="flex-1 grid place-items-center p-8 text-center bg-white">
            <div className="space-y-4 max-w-xs">
              <div className="size-14 rounded-2xl bg-[#E8F3F1] text-[#199A8E] grid place-items-center mx-auto">
                <HeartPulse className="size-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-bold text-[#101623]">
                  {token ? "Secure link expired" : "Synthycon Care Pass"}
                </h2>
                <p className="text-xs text-[#555555]">
                  {token
                    ? error
                    : "For DPDP patient privacy, live health vaults open via a clinic-issued WhatsApp link (?token=...)."}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E8F3F1] bg-[#FBFBFB] p-4 space-y-2.5 text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#199A8E]">
                  Unlock Care Pass via WhatsApp OTP
                </p>
                {!directChallengeId ? (
                  <>
                    <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <span className="flex items-center border-r border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="tel"
                        value={directPhone}
                        onChange={(e) => setDirectPhone(e.target.value)}
                        placeholder="10-digit WhatsApp mobile"
                        className="w-full h-10 px-3 text-xs outline-none text-[#101623]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleRequestDirectOtp}
                      disabled={directBusy || directPhone.replace(/\D/g, "").length < 10}
                      className="w-full h-10 rounded-xl bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
                    >
                      {directBusy ? "Sending OTP…" : "Send 6-Digit WhatsApp OTP"}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] text-[#555555]">
                      Code sent to <strong>{directMaskedPhone}</strong>
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={directOtp}
                      onChange={(e) => setDirectOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-center text-sm font-bold tracking-[0.2em] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyDirectOtp}
                      disabled={directBusy || directOtp.trim().length !== 6}
                      className="w-full h-10 rounded-xl bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold disabled:opacity-50 transition cursor-pointer"
                    >
                      {directBusy ? "Verifying…" : "Verify OTP & Open Care Pass"}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setDirectChallengeId(""); setDirectOtp(""); setDirectFeedback(""); }}
                      className="w-full text-[11px] font-medium text-[#5A6270] hover:underline cursor-pointer"
                    >
                      Change WhatsApp number
                    </button>
                  </>
                )}
                {directFeedback && (
                  <p className="text-[11px] text-[#101623] font-medium">{directFeedback}</p>
                )}
              </div>

              <div className="space-y-2 pt-1">
                <a
                  href="/patient?demo=portal"
                  className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-full bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold shadow-sm transition"
                >
                  Open Interactive Patient Portal Preview →
                </a>
                <a
                  href="/patient?demo=1"
                  className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-full border border-[#E8F3F1] bg-white hover:bg-[#FBFBFB] text-[#101623] text-xs font-semibold transition"
                >
                  Quick Care Pass Summary Card
                </a>
              </div>
              <p className="text-[11px] text-[#5A6270]">
                Registered patients: send any message on your clinic’s WhatsApp to receive a fresh 1-tap vault link.
              </p>
            </div>
          </div>
        ) : data && (
          <>
            {data.care_pass_stage === "pre_visit" && (
              <div className="bg-[#E8F3F1] border-b border-[#199A8E]/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#101623]">
                <div>
                  <strong className="text-[#199A8E]">Pre-Visit Booking Mode:</strong> Your booking &amp; chamber info are active below. Digital Rx, medicine alarms &amp; visit vault unlock automatically after your consultation.
                </div>
                {(data.booking_slug || data.organization?.slug) && (
                  <button
                    type="button"
                    onClick={handleShareReferralLink}
                    className="px-3 py-1 rounded-full bg-white border border-[#199A8E]/30 text-[#199A8E] font-semibold text-[11px] cursor-pointer"
                  >
                    {referralCopied ? "✓ Referral Link Copied" : "Refer Doctor / Clinic"}
                  </button>
                )}
              </div>
            )}
            {data.care_pass_stage !== "pre_visit" && (data.booking_slug || data.organization?.slug) && (
              <div className="bg-white border-b border-[#E8F3F1] px-4 py-1.5 flex items-center justify-between text-[11px] text-[#5A6270]">
                <span>Want to refer {data.primary_doctor ? `Dr. ${data.primary_doctor.replace(/^Dr\.?\s*/i, "")}` : data.business} to family or friends?</span>
                <button
                  type="button"
                  onClick={handleShareReferralLink}
                  className="font-semibold text-[#199A8E] hover:underline cursor-pointer"
                >
                  {referralCopied ? "✓ Public Booking Link Copied" : "Share Booking Link →"}
                </button>
              </div>
            )}
            {/* Scrollable Content Body (#F6F9F8 quiet canvas so white cards lift cleanly) */}
            <div
              className={
                isImmersiveChatThread
                  ? "flex-1 flex flex-col overflow-hidden bg-white"
                  : "flex-1 overflow-y-auto pb-24 bg-[#F6F9F8]"
              }
            >
              {error && data && (
                <div className="mx-5 mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button type="button" onClick={() => setError("")} className="font-bold cursor-pointer">✕</button>
                </div>
              )}

              {/* TAB 1: CALM CLINICAL "HOME" (5 Focused Blocks, Zero Store Clutter) */}
              {activeTab === "home" && (
                <div className="px-5 pt-4 pb-5 space-y-5">
                  {/* Top Bar: Clinic Switcher + Family Switcher + Notification Bell */}
                  <div className="flex items-center justify-between gap-2 relative">
                    <button
                      type="button"
                      onClick={() => openClinicBySlugOrName(data.organization?.slug || data.appointments?.[0]?.slug || data.business)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F3F1] hover:bg-[#d8ebe8] text-[12px] font-semibold text-[#199A8E] transition max-w-[52%] cursor-pointer"
                    >
                      <ShieldCheck className="size-3.5 shrink-0" />
                      <span className="truncate">{data.organization?.name || data.business || "Aurelia Medicity · Kolkata"}</span>
                      <ChevronDown className="size-3.5 shrink-0" />
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setFamilyMenuOpen((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#199A8E]/30 bg-white hover:bg-[#E8F3F1] text-[12px] font-semibold text-[#101623] transition cursor-pointer"
                          title="Switch active family member"
                        >
                          <Users className="size-3.5 text-[#199A8E]" />
                          <span>For: {activePatientFirst}</span>
                          <ChevronDown className="size-3 text-[#5A6270]" />
                        </button>

                        {familyMenuOpen && (
                          <div className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-white border border-[#E8F3F1] shadow-xl p-1.5 z-30 space-y-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveFamilyId("self");
                                setFamilyMenuOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                activeFamilyId === "self" ? "bg-[#E8F3F1] text-[#199A8E]" : "text-[#101623] hover:bg-[#FBFBFB]"
                              }`}
                            >
                              <span>{selfDisplayName} (Self)</span>
                              {activeFamilyId === "self" && <Check className="size-3.5" />}
                            </button>
                            {familyMembers.map((fm) => (
                              <button
                                key={fm.id}
                                type="button"
                                onClick={() => {
                                  setActiveFamilyId(fm.id);
                                  setFamilyMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                  activeFamilyId === fm.id ? "bg-[#E8F3F1] text-[#199A8E]" : "text-[#101623] hover:bg-[#FBFBFB]"
                                }`}
                              >
                                <span className="truncate">{fm.full_name} ({fm.relation})</span>
                                {activeFamilyId === fm.id && <Check className="size-3.5" />}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setFamilyMenuOpen(false);
                                openCareHubTab("vitals");
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#199A8E] hover:bg-[#E8F3F1]/60 border-t border-[#F2F4F7] cursor-pointer"
                            >
                              + Manage Family (PAT-ID)
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setReportsHubOpen(true)}
                        aria-label="Open doctor messages & lab reports"
                        className="relative size-9 rounded-full bg-[#FBFBFB] border border-[#E8F3F1] hover:bg-[#E8F3F1] grid place-items-center text-[#101623] transition cursor-pointer"
                      >
                        <Bell className="size-4" />
                        {unreadReportsCount > 0 && (
                          <span className="absolute top-1.5 right-2 size-2 rounded-full bg-[#199A8E]" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Personal Reassurance Greeting */}
                  <div>
                    <h1 className="text-[22px] leading-[28px] font-semibold text-[#101623] tracking-tight">
                      Hello, {activePatientFirst}
                    </h1>
                    <p className="text-xs text-[#5A6270] mt-0.5">
                      {upcoming.length > 0
                        ? `Next visit ${format(upcoming[0].starts_at, false)}`
                        : "No pending visits"}
                      {pendingDosesCount > 0 ? ` · ${pendingDosesCount} tablet waiting today` : ""}
                      {unreadReportsCount > 0 ? ` · ${unreadReportsCount} doctor note` : ""}
                    </p>
                  </div>

                  {/* Unified Clinical Search Bar */}
                  <div className="flex items-center gap-2.5 h-10 rounded-[24px] bg-[#FBFBFB] border border-[#E8F3F1] px-4">
                    <Search className="size-4 text-[#5A6270] shrink-0" />
                    <input
                      type="search"
                      value={homeSearch}
                      onChange={(e) => setHomeSearch(e.target.value)}
                      placeholder="Search clinic, doctor, medicines, lab reports..."
                      className="w-full bg-transparent text-xs text-[#101623] placeholder:text-[#5A6270] focus:outline-none"
                    />
                  </div>

                  {homeSearch.trim() && (
                    <div className="rounded-2xl border border-[#E8F3F1] bg-[#FBFBFB] p-3 space-y-2 text-xs">
                      <div className="font-semibold text-[#101623]">Quick Matches</div>
                      <button
                        type="button"
                        onClick={() => openClinicBySlugOrName(data.organization?.slug || data.business)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#E8F3F1] hover:border-[#199A8E] flex items-center justify-between cursor-pointer"
                      >
                        <span>{data.organization?.name || data.business} · Clinic Booking</span>
                        <ChevronRight className="size-4 text-[#199A8E]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDoctorsDirectoryOpen(true)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#E8F3F1] hover:border-[#199A8E] flex items-center justify-between cursor-pointer"
                      >
                        <span>Visited Doctors ({directoryDoctors.length || 1}) &amp; Chambers</span>
                        <ChevronRight className="size-4 text-[#199A8E]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportsHubOpen(true)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#E8F3F1] hover:border-[#199A8E] flex items-center justify-between cursor-pointer"
                      >
                        <span>Reports ({data.documents?.length ?? 0}) &amp; Doctor Remarks ({data.doctor_messages?.length ?? 0})</span>
                        <ChevronRight className="size-4 text-[#199A8E]" />
                      </button>
                    </div>
                  )}

                  {/* Block 1: Top Upcoming Bookings Carousel */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-[16px] font-semibold text-[#101623]">Upcoming Bookings</h2>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openClinicBySlugOrName(data.organization?.slug || data.business)}
                          className="text-xs font-semibold text-[#199A8E] hover:underline cursor-pointer"
                        >
                          + Book New
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScheduleSubTab("upcoming");
                            setActiveTab("schedule");
                          }}
                          className="text-xs font-medium text-[#5A6270] hover:text-[#101623] cursor-pointer"
                        >
                          See all
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1">
                      {upcoming.length === 0 ? (
                        <div className="min-w-full snap-center rounded-[16px] bg-gradient-to-br from-[#199A8E] to-[#148278] text-white p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full">
                              Care Pass Active
                            </span>
                            <span className="text-[11px] text-white/80">Instant Booking</span>
                          </div>
                          <div>
                            <div className="text-[15px] font-semibold">No upcoming clinic visits</div>
                            <p className="text-xs text-white/85 mt-0.5">
                              Book a visit for yourself or family members in seconds.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openClinicBySlugOrName(data.organization?.slug || data.business)}
                            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white text-[#199A8E] text-xs font-semibold cursor-pointer"
                          >
                            <Calendar className="size-3.5" />
                            <span>Book Visit Now</span>
                          </button>
                        </div>
                      ) : (
                        upcoming.map((a, idx) => {
                          const clinicTitle = a.location || data.organization?.name || data.business || "Clinic Visit";
                          const isPrimary = idx === 0;
                          return (
                            <div
                              key={a.id}
                              className={`min-w-[88%] snap-center rounded-[16px] p-4 space-y-3 border transition ${
                                isPrimary
                                  ? "bg-[#199A8E] border-[#199A8E] text-white shadow-[0_12px_28px_-10px_rgba(25,154,142,0.45)]"
                                  : "bg-white border-[#E8F3F1] text-[#101623]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => openClinicBySlugOrName(a.slug || clinicTitle)}
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full truncate max-w-[70%] cursor-pointer ${
                                    isPrimary
                                      ? "bg-white/20 text-white hover:bg-white/30"
                                      : "bg-[#E8F3F1] text-[#199A8E] hover:bg-[#d8ebe8]"
                                  }`}
                                >
                                  <Building2 className="size-3 shrink-0" />
                                  <span className="truncate">{clinicTitle}</span>
                                  <ChevronRight className="size-3 shrink-0" />
                                </button>
                                <span
                                  className={`text-[11px] font-semibold uppercase tracking-wide ${
                                    isPrimary ? "text-white/90" : "text-[#199A8E]"
                                  }`}
                                >
                                  {a.status}
                                </span>
                              </div>

                              <div>
                                <button
                                  type="button"
                                  onClick={() => openDoctorByName(a.provider)}
                                  className={`text-left text-[16px] font-semibold hover:underline flex items-center gap-1.5 cursor-pointer ${
                                    isPrimary ? "text-white" : "text-[#101623]"
                                  }`}
                                >
                                  <span>{a.provider}</span>
                                  <ChevronRight className="size-4 shrink-0" />
                                </button>
                                <p
                                  className={`text-xs mt-0.5 truncate ${
                                    isPrimary ? "text-white/85" : "text-[#5A6270]"
                                  }`}
                                >
                                  {a.service}
                                </p>
                              </div>

                              <div
                                className={`flex items-center gap-2 text-xs ${
                                  isPrimary ? "text-white/95" : "text-[#555555]"
                                }`}
                              >
                                <Calendar className="size-3.5 shrink-0" />
                                <span>{format(a.starts_at, true)}</span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMoving(a);
                                    setDate(dateKey(new Date()));
                                    setScheduleSubTab("upcoming");
                                    setActiveTab("schedule");
                                  }}
                                  className={`h-8 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                                    isPrimary
                                      ? "bg-white text-[#199A8E] hover:bg-[#E8F3F1]"
                                      : "bg-[#199A8E] text-white hover:bg-[#148278]"
                                  }`}
                                >
                                  Reschedule
                                </button>
                                <button
                                  type="button"
                                  onClick={() => confirm(`Cancel visit with ${a.provider}?`) && act("cancel", a)}
                                  className={`h-8 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                                    isPrimary
                                      ? "bg-white/15 text-white hover:bg-white/25"
                                      : "bg-rose-50 text-rose-600 hover:bg-rose-100"
                                  }`}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDoctorByName(a.provider)}
                                  className={`h-8 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                                    isPrimary
                                      ? "bg-white/15 text-white hover:bg-white/25"
                                      : "bg-[#E8F3F1] text-[#199A8E] hover:bg-[#d8ebe8]"
                                  }`}
                                >
                                  Book Again
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Block 2: Doctor's Note / Action Requested (Warm Sand Highlight) */}
                  {data.doctor_messages && data.doctor_messages[0] && (
                    <div className="rounded-[16px] bg-[#FFFBEB] border border-[#FDE68A] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openDoctorByName(data.doctor_messages![0].doctor_name)}
                          className="font-semibold text-[#B45309] hover:underline truncate text-left cursor-pointer"
                        >
                          Doctor&apos;s Note · {data.doctor_messages[0].doctor_name}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openUploadForDoctor(
                              data.doctor_messages![0].doctor_name,
                              (data.doctor_messages![0] as { organization_id?: string | null }).organization_id ??
                                data.organization?.id
                            )
                          }
                          className="font-semibold text-[#92400E] bg-[#FEF3C7] hover:bg-[#FDE68A] px-2.5 py-0.5 rounded-full shrink-0 cursor-pointer transition"
                        >
                          Upload Report →
                        </button>
                      </div>
                      {data.doctor_messages[0].document_title && (
                        <div className="text-[11px] font-semibold text-[#101623]">
                          Re: {data.doctor_messages[0].document_title}
                        </div>
                      )}
                      <p className="text-xs text-[#101623] leading-relaxed">
                        {data.doctor_messages[0].message}
                      </p>
                    </div>
                  )}

                  {/* Block 3: Today's Medicines (1-Tap Check-In) */}
                  {todayDoses.length > 0 && (
                    <div className="rounded-[16px] border border-[#E8F3F1] bg-white p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-[14px] font-semibold text-[#101623]">Today&apos;s Medicines</h2>
                        <button
                          type="button"
                          onClick={() => openCareHubTab("meds_habits")}
                          className="text-xs font-semibold text-[#199A8E] hover:underline cursor-pointer"
                        >
                          Alarms &amp; Rx Scan →
                        </button>
                      </div>
                      <div className="space-y-2">
                        {todayDoses.slice(0, 3).map((dose) => (
                          <button
                            key={dose.id}
                            type="button"
                            onClick={() => void toggleHomeDose(dose.id, dose.name)}
                            className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition cursor-pointer ${
                              dose.taken
                                ? "bg-[#E8F3F1]/55 border-[#199A8E]/25"
                                : "bg-white border-[#FDE68A] hover:border-[#D97706]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-semibold truncate ${
                                  dose.taken ? "line-through text-[#5A6270]" : "text-[#101623]"
                                }`}
                              >
                                {dose.name}
                              </div>
                              <div className="text-[11px] text-[#5A6270] truncate">{dose.timing}</div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                                dose.taken
                                  ? "bg-[#199A8E] text-white"
                                  : "bg-[#FFFBEB] border border-[#D97706] text-[#B45309]"
                              }`}
                            >
                              {dose.taken ? "Taken ✓" : "Mark Done"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Block 4: 4 Clinical Quick Tiles */}
                  <div className="grid grid-cols-4 gap-3 text-center">
                    <button
                      type="button"
                      onClick={() => setDoctorsDirectoryOpen(true)}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full h-14 rounded-[16px] bg-white border border-[#E8F3F1] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.06)] group-hover:border-[#199A8E]/40 grid place-items-center text-[#199A8E] transition">
                        <Stethoscope className="size-6" />
                      </div>
                      <span className="text-xs text-[#5A6270] font-medium">Doctors</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportsHubOpen(true)}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full h-14 rounded-[16px] bg-white border border-[#E8F3F1] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.06)] group-hover:border-[#199A8E]/40 grid place-items-center text-[#199A8E] transition">
                        <FileText className="size-6" />
                      </div>
                      <span className="text-xs text-[#5A6270] font-medium">Reports</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuickVitalsOpen(true)}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full h-14 rounded-[16px] bg-white border border-[#E8F3F1] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.06)] group-hover:border-[#199A8E]/40 grid place-items-center text-[#199A8E] transition">
                        <Activity className="size-6" />
                      </div>
                      <span className="text-xs text-[#5A6270] font-medium">Log Vitals</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("chat")}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full h-14 rounded-[16px] bg-[#FFF1F2] border border-[#FECDD3] shadow-[0_10px_28px_-8px_rgba(225,29,72,0.12)] group-hover:border-[#E11D48] grid place-items-center text-[#E11D48] transition">
                        <AlertCircle className="size-6" />
                      </div>
                      <span className="text-xs text-[#E11D48] font-semibold">Urgent</span>
                    </button>
                  </div>

                  {/* Block 5: Your Care Team + Quiet Vitals Snapshot & Care Hub Shortcuts */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[16px] font-semibold text-[#101623]">Your Care Team</h2>
                      <button
                        type="button"
                        onClick={() => setDoctorsDirectoryOpen(true)}
                        className="text-xs font-medium text-[#199A8E] hover:underline cursor-pointer"
                      >
                        See all doctors
                      </button>
                    </div>

                    <div className="flex gap-3 overflow-x-auto pb-1">
                      {(directoryDoctors.length > 0
                        ? directoryDoctors
                        : [
                            {
                              key: "primary",
                              full_name: `Dr. ${resolvedPrimaryDoctor}`,
                              specialty: "Attending Consultant",
                              phone_e164: "+91 93304 83304",
                              chambers: [
                                {
                                  organization_id: data.organization?.id || "primary",
                                  clinic_name: data.organization?.name || data.business,
                                  clinic_slug: data.organization?.slug || "aurelia-medicity",
                                  role: "Primary",
                                  payment_mode: "pay_at_location",
                                  location_id: null,
                                  chamber_name: "Main Chamber",
                                  locality: data.organization?.locality || "Salt Lake",
                                  pincode: data.organization?.pincode || "700091",
                                  phone: "+91 93304 83304",
                                  resource_id: null,
                                  services: [],
                                },
                              ],
                            },
                          ]
                      ).map((doc) => (
                        <button
                          key={doc.key}
                          type="button"
                          onClick={() => openDoctorByName(doc.full_name)}
                          className="min-w-[162px] rounded-[12px] border border-[#E8F3F1] bg-white p-3 text-left hover:border-[#199A8E] transition space-y-2 shrink-0 cursor-pointer"
                        >
                          <div className="size-12 rounded-full bg-[#E8F3F1] text-[#199A8E] mx-auto grid place-items-center">
                            <Stethoscope className="size-5" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-[#101623] truncate">
                              {doc.full_name}
                            </div>
                            <div className="text-[11px] text-[#5A6270] truncate">
                              {doc.specialty}
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#E8F3F1] text-[#199A8E] font-semibold">
                              <Star className="size-2.5 fill-[#199A8E]" /> {doc.chambers.length} {doc.chambers.length === 1 ? "clinic" : "clinics"}
                            </span>
                            <span className="text-[#199A8E] font-semibold">Open →</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quiet Vitals Snapshot + 1-Tap Care Hub Strip */}
                  <div className="rounded-[16px] border border-[#E8F3F1] bg-white p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-[#101623]">
                        Latest Vitals · BP {latestVital.bp} · Sugar {latestVital.sugar} mg/dL
                      </div>
                      <button
                        type="button"
                        onClick={() => openCareHubTab("vitals")}
                        className="text-xs font-semibold text-[#199A8E] hover:underline shrink-0 cursor-pointer"
                      >
                        Care Hub →
                      </button>
                    </div>
                    <div className="pt-2 border-t border-[#E8F3F1] flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCareHubTab("vitals")}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#E8F3F1] hover:border-[#199A8E] text-[11px] font-medium text-[#101623] cursor-pointer"
                      >
                        Vitals &amp; Family
                      </button>
                      <button
                        type="button"
                        onClick={() => openCareHubTab("meds_habits")}
                        className="px-2.5 py-1 rounded-full bg-[#E8F3F1] border border-[#199A8E]/30 hover:border-[#199A8E] text-[11px] font-semibold text-[#199A8E] cursor-pointer"
                      >
                        AI 5 AM Call Coach · ₹20 Free
                      </button>
                      <button
                        type="button"
                        onClick={() => openCareHubTab("meds_habits")}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#E8F3F1] hover:border-[#199A8E] text-[11px] font-medium text-[#101623] cursor-pointer"
                      >
                        Alarms &amp; Habits
                      </button>
                      <button
                        type="button"
                        onClick={() => openCareHubTab("ai_clinic")}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#E8F3F1] hover:border-[#199A8E] text-[11px] font-medium text-[#101623] cursor-pointer"
                      >
                        MedGemma AI &amp; ER
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: MEDICS "CARE HUB" (100% of Existing Vitals, Family, Alarms, Habits, AI & Discovery Tools) */}
              {activeTab === "care_hub" && (
                <div className="px-4 pt-4 pb-6 space-y-4">
                  <div className="flex items-start justify-between gap-2 px-1">
                    <div>
                      <h1 className="text-[22px] leading-[28px] font-semibold text-[#101623] tracking-tight">
                        Care Hub
                      </h1>
                      <p className="text-xs text-[#5A6270] mt-0.5">
                        Daily vitals, family check-ins, alarms, habits &amp; clinical AI for {activePatientFirst}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("profile")}
                      className="px-2.5 py-1 rounded-full bg-[#E8F3F1] text-[11px] font-semibold text-[#199A8E] shrink-0 cursor-pointer"
                    >
                      Perks &amp; Store →
                    </button>
                  </div>

                  <PatientWorkspaceEnhanced
                    key={careHubInitialTab}
                    defaultName={data.patient.full_name}
                    defaultPhone={data.patient.phone}
                    clinicSlug={data.organization?.slug || data.appointments?.[0]?.slug || "aurelia-medicity"}
                    doctorName={doctorName}
                    latestPrescriptionMedicines={data.prescriptions?.[0]?.items ?? []}
                    onOpenScheduleTab={() => {
                      setScheduleSubTab("upcoming");
                      setActiveTab("schedule");
                    }}
                    hideBookingsCarousel={true}
                    sectionFilter="care_hub"
                    initialCareTab={careHubInitialTab}
                    hideWelcomePopups={true}
                    demoMode={isDemoPortal}
                  />
                </div>
              )}

              {/* TAB 2: MEDICS "MESSAGE" & "CHAT WITH DOCTOR" */}
              {activeTab === "chat" && (
                <PatientWhatsappChat
                  doctorName={doctorName}
                  businessName={data.organization?.name || data.business || "Clinic"}
                  patientName={data.patient.full_name}
                  messages={chatMessages}
                  chatDraft={chatDraft}
                  onChatDraftChange={setChatDraft}
                  onSendMessage={handleSendChatMessage}
                  onQuickSendText={(text) => {
                    void submitChatText(text);
                  }}
                  chatSending={chatSending}
                  chatLoading={chatLoading}
                  chatScope={chatScope}
                  onChangeScope={(scope) => {
                    setChatScope(scope);
                    setChatError("");
                  }}
                  selectedChatOrgId={selectedChatOrgId}
                  onSelectChatOrgId={(orgId) => {
                    setSelectedChatOrgId(orgId);
                    setChatError("");
                  }}
                  availableClinics={availableChatClinics}
                  chatError={chatError}
                  chatContext={chatContext}
                  onOpenUploadModal={() => setUploadModalOpen(true)}
                  onOpenBookingsTab={() => {
                    setScheduleSubTab("upcoming");
                    switchTab("schedule");
                  }}
                  onViewModeChange={(mode) => setChatViewMode(mode)}
                  chatEndRef={chatEndRef}
                />
              )}

              {/* TAB 3: MEDICS "SCHEDULE" (Upcoming · Past · Reports & Digital Rx) */}
              {activeTab === "schedule" && (
                <div className="px-5 pt-4 pb-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[24px] font-semibold text-[#101623]">Schedule</h2>
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8F3F1] text-[#199A8E] text-xs font-semibold hover:bg-[#199A8E] hover:text-white transition cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                      <span>Upload Report</span>
                    </button>
                  </div>

                  {/* Medics 28_Schedule Segmented Control */}
                  <div className="grid grid-cols-3 bg-[#E8F3F1] rounded-[8px] p-1">
                    {(
                      [
                        { id: "upcoming", label: `Upcoming (${upcoming.length})` },
                        { id: "completed", label: `Past (${past.length})` },
                        { id: "reports", label: "Reports & Rx" },
                      ] as const
                    ).map((seg) => {
                      const active = scheduleSubTab === seg.id;
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={() => setScheduleSubTab(seg.id)}
                          className={`h-10 rounded-[6px] text-xs font-semibold transition cursor-pointer ${
                            active ? "bg-[#199A8E] text-white shadow-xs" : "text-[#101623]"
                          }`}
                        >
                          {seg.label}
                        </button>
                      );
                    })}
                  </div>

                  {scheduleSubTab === "upcoming" && (
                    <div className="space-y-4">
                      {upcoming.length === 0 ? (
                        <div className="rounded-[12px] border border-[#E8F3F1] bg-white p-6 text-center space-y-2">
                          <Calendar className="size-7 text-[#199A8E] mx-auto" />
                          <p className="text-xs font-semibold text-[#101623]">No upcoming consultations</p>
                          <p className="text-[11px] text-[#5A6270]">Your booked clinic visits will appear here.</p>
                        </div>
                      ) : (
                        upcoming.map((a) => (
                          <div key={a.id} className="rounded-[12px] border border-[#E8F3F1] bg-white p-4 space-y-3.5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openDoctorByName(a.provider)}
                                  className="text-[15px] font-semibold text-[#101623] hover:text-[#199A8E] truncate text-left block cursor-pointer"
                                >
                                  {a.provider}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openClinicBySlugOrName(a.slug || a.location)}
                                  className="text-xs text-[#5A6270] hover:text-[#199A8E] truncate text-left block cursor-pointer"
                                >
                                  {a.service} · {a.location}
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => openDoctorByName(a.provider)}
                                aria-label={`Open ${a.provider} profile`}
                                className="size-11 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center shrink-0 cursor-pointer"
                              >
                                <Stethoscope className="size-5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#555555]">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="size-3.5 text-[#555555]" />
                                {format(a.starts_at, false)}
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="size-3.5 text-[#555555]" />
                                {new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(a.starts_at))}
                              </span>
                              <span className="inline-flex items-center gap-1.5 capitalize">
                                <span className="size-2 rounded-full bg-[#199A8E]" />
                                {a.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => confirm("Cancel this appointment?") && act("cancel", a)}
                                className="h-11 rounded-[8px] bg-[#E8F3F1] hover:bg-[#d7ece8] text-[#101623] text-xs font-semibold transition cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setMoving(a);
                                  setDate(dateKey(new Date()));
                                }}
                                className="h-11 rounded-[8px] bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold transition cursor-pointer"
                              >
                                Reschedule
                              </button>
                            </div>
                          </div>
                        ))
                      )}

                      {moving && (
                        <div className="bg-white p-4 rounded-[12px] border-2 border-[#199A8E] shadow-md space-y-3">
                          <div className="flex items-center justify-between border-b border-[#E8F3F1] pb-2">
                            <h4 className="text-xs font-semibold text-[#101623]">Select New Time · {moving.service}</h4>
                            <button onClick={() => setMoving(null)} className="text-[#5A6270] hover:text-[#101623] font-bold">✕</button>
                          </div>
                          <div className="flex gap-1.5 overflow-x-auto pb-1">
                            {dates.map((d) => {
                              const key = dateKey(d);
                              return (
                                <button
                                  key={key}
                                  onClick={() => setDate(key)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs shrink-0 border transition ${
                                    key === date
                                      ? "bg-[#199A8E] text-white border-[#199A8E] font-semibold"
                                      : "bg-[#FBFBFB] text-[#101623] border-[#E8F3F1]"
                                  }`}
                                >
                                  <span className="block text-[10px]">
                                    {new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(d)}
                                  </span>
                                  <b>{d.getDate()}</b>
                                </button>
                              );
                            })}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto">
                            {slots.map((s) => (
                              <button
                                key={s.starts_at}
                                onClick={() => setSelected(s.starts_at)}
                                className={`p-1.5 rounded-lg text-xs border text-center transition ${
                                  selected === s.starts_at
                                    ? "bg-[#E8F3F1] border-[#199A8E] font-semibold text-[#199A8E]"
                                    : "bg-white border-[#E8F3F1] text-[#101623]"
                                }`}
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>
                          <button
                            disabled={!selected || busy}
                            onClick={() => act("reschedule", moving, selected)}
                            className="w-full bg-[#199A8E] text-white font-semibold py-2.5 rounded-[8px] text-xs hover:bg-[#148278] disabled:opacity-50"
                          >
                            Confirm Reschedule
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {scheduleSubTab === "completed" && (
                    <div className="space-y-3">
                      {past.length === 0 ? (
                        <div className="rounded-[12px] border border-[#E8F3F1] bg-white p-6 text-center text-xs text-[#5A6270]">
                          No completed or canceled consultations yet.
                        </div>
                      ) : (
                        past.map((a) => (
                          <div key={a.id} className="rounded-[12px] border border-[#E8F3F1] bg-white p-4 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openDoctorByName(a.provider)}
                                  className="text-[15px] font-semibold text-[#101623] hover:text-[#199A8E] truncate text-left block cursor-pointer"
                                >
                                  {a.provider}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openClinicBySlugOrName(a.slug || a.location)}
                                  className="text-xs text-[#5A6270] hover:text-[#199A8E] truncate text-left block cursor-pointer"
                                >
                                  {a.service} · {a.location}
                                </button>
                              </div>
                              <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#E8F3F1] text-[#199A8E] capitalize shrink-0">
                                {a.status.replace("_", " ")}
                              </span>
                            </div>
                            <div className="text-xs text-[#555555] flex items-center gap-2">
                              <Calendar className="size-3.5" />
                              <span>{format(a.starts_at)}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {scheduleSubTab === "reports" && (
                    <div className="space-y-5">
                      {(data.doctor_messages?.length ?? 0) > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-[#101623]">
                            Doctor Messages on Your Reports ({data.doctor_messages?.length})
                          </div>
                          {data.doctor_messages!.map((msg) => (
                            <div key={msg.id} className="rounded-[12px] bg-[#E8F3F1] border border-[#199A8E]/20 p-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => openDoctorByName(msg.doctor_name)}
                                  className="font-semibold text-[#199A8E] hover:underline cursor-pointer text-left truncate"
                                >
                                  {msg.doctor_name}
                                  {msg.clinic_name ? ` · ${msg.clinic_name}` : ""}
                                </button>
                                <span className="text-[#5A6270] shrink-0">{format(msg.created_at, true)}</span>
                              </div>
                              {msg.document_title && (
                                <div className="text-[11px] font-semibold text-[#101623]">
                                  Re: {msg.document_title}
                                </div>
                              )}
                              <p className="text-xs text-[#101623] leading-relaxed">{msg.message}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-[#101623]">
                            Lab Reports &amp; Scans by Doctor ({data.documents?.length ?? 0})
                          </h3>
                          <button
                            type="button"
                            onClick={() => openUploadForDoctor(doctorName, data.organization?.id)}
                            className="text-xs font-semibold text-[#199A8E] hover:underline cursor-pointer"
                          >
                            + Add Document
                          </button>
                        </div>

                        {!data.documents || data.documents.length === 0 ? (
                          <div className="rounded-[12px] p-5 border border-dashed border-[#199A8E]/30 bg-[#FBFBFB] text-center space-y-1.5">
                            <FileText className="size-7 text-[#199A8E] mx-auto" />
                            <p className="text-xs font-semibold text-[#101623]">No reports uploaded yet</p>
                            <p className="text-[11px] text-[#5A6270]">
                              Upload blood tests or imaging scans under a doctor so both doctor &amp; clinic CRM desk can review.
                            </p>
                          </div>
                        ) : (
                          (() => {
                            const groups = new Map<string, { dr: string; cln: string; orgId?: string | null; docs: VaultDocument[] }>();
                            for (const d of data.documents) {
                              const dr = d.doctor_name || d.reviewed_by || doctorName;
                              const cln = d.clinic_name || data.organization?.name || data.business;
                              const k = `${dr}__${cln}`;
                              if (!groups.has(k)) {
                                groups.set(k, { dr, cln, orgId: d.organization_id, docs: [] });
                              }
                              groups.get(k)!.docs.push(d);
                            }
                            return Array.from(groups.values()).map((grp) => (
                              <div key={`${grp.dr}-${grp.cln}`} className="rounded-[14px] border border-[#E8F3F1] bg-[#FBFBFB] p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#E8F3F1]">
                                  <button
                                    type="button"
                                    onClick={() => openDoctorByName(grp.dr)}
                                    className="text-left min-w-0 cursor-pointer"
                                  >
                                    <div className="text-xs font-semibold text-[#101623] hover:text-[#199A8E] truncate">
                                      {grp.dr}
                                    </div>
                                    <div className="text-[11px] text-[#5A6270] truncate">{grp.cln}</div>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openUploadForDoctor(grp.dr, grp.orgId)}
                                    className="px-2.5 py-1 rounded-full bg-[#E8F3F1] text-[11px] font-semibold text-[#199A8E] shrink-0 cursor-pointer"
                                  >
                                    + Upload
                                  </button>
                                </div>

                                {grp.docs.map((doc) => (
                                  <div key={doc.id} className="rounded-[12px] border border-[#E8F3F1] bg-white p-3 space-y-2">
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
                                            {doc.doctor_remark ? "Doctor Reviewed" : "Sent to Doctor & Desk"}
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-[#5A6270] mt-0.5">
                                          {doc.document_type.replace("_", " ").toUpperCase()} · {format(doc.created_at, true)}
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
                                          {doc.reviewed_by || grp.dr}
                                          {doc.reviewed_at ? ` · ${format(doc.reviewed_at, true)}` : ""}
                                        </div>
                                        <p>{doc.doctor_remark}</p>
                                      </div>
                                    )}
                                    <LabSummaryCard
                                      documentId={doc.id}
                                      ocrStatus={doc.ocr_status}
                                      summary={doc.parsed_summary}
                                      audience="patient"
                                      onAnalyzed={(sum) => {
                                        setData((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                documents: (prev.documents ?? []).map((row) =>
                                                  row.id === doc.id
                                                    ? {
                                                        ...row,
                                                        ocr_status: "completed",
                                                        parsed_summary: sum,
                                                        abnormal_count: sum.lab?.abnormal_count ?? 0,
                                                        critical_flag: sum.lab?.critical_flag ?? false,
                                                      }
                                                    : row
                                                ),
                                              }
                                            : prev
                                        );
                                      }}
                                      onAskClinic={(digest) => {
                                        setChatScope("clinic_desk");
                                        setChatViewMode("thread");
                                        setChatDraft(`Hi clinic team, regarding my report "${doc.title}": ${digest}. Please advise next steps.`);
                                        setActiveTab("chat");
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                            ));
                          })()
                        )}
                      </div>

                      {data.consultation_moms && data.consultation_moms.length > 0 && (
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-semibold text-[#101623]">
                            Consultation Notes &amp; Doctor Advice ({data.consultation_moms.length})
                          </h3>
                          <div className="space-y-2">
                            {data.consultation_moms.map((item) => (
                              <EncounterMomCard
                                key={item.id}
                                mom={item.mom_summary}
                                durationSec={item.duration_sec}
                                doctorName={item.doctor_name}
                                clinicName={item.clinic_name}
                                occurredAt={item.occurred_at}
                                audience="patient"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-xs font-semibold text-[#101623]">
                            Digital Prescriptions ({data.prescriptions.length})
                          </h3>
                          {data.prescriptions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => window.print()}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E8F3F1] bg-white px-3 py-1 text-[11px] font-semibold text-[#199A8E] hover:bg-[#E8F3F1] print:hidden cursor-pointer"
                            >
                              <Download className="size-3" /> Print / Save Schedule
                            </button>
                          )}
                        </div>
                        {data.prescriptions.length === 0 ? (
                          <p className="text-xs text-[#5A6270] bg-[#FBFBFB] p-3 rounded-xl border border-[#E8F3F1]">
                            No digital prescriptions issued yet.
                          </p>
                        ) : (
                          data.prescriptions.map((rx) => {
                            const clinicalTag = rx.diagnosis?.match(/\[Clinical:\s*([^\]]+)\]/i)?.[1]?.trim() || null;
                            const rxSigner = rx.diagnosis?.match(/\[RxBy:\s*([^\]]+)\]/i)?.[1]?.trim() || doctorName;
                            const cleanDiag = rx.diagnosis?.replace(/\s*\[(?:Clinical|RxBy):[^\]]+\]/gi, "").trim() || null;
                            return (
                              <article key={rx.id} className="bg-white rounded-[12px] p-4 border border-[#E8F3F1] space-y-3">
                                <div className="flex items-start justify-between border-b border-[#F2F4F7] pb-2">
                                  <div>
                                    <span className="text-[10px] font-mono font-semibold text-[#199A8E] bg-[#E8F3F1] px-2 py-0.5 rounded-full">
                                      Rx #{rx.prescription_number || "FINAL"}
                                    </span>
                                    <p className="text-xs font-semibold text-[#101623] mt-1">{format(rx.issued_at, false)}</p>
                                  </div>
                                  <span className="text-[10px] text-[#5A6270]">Signed by {rxSigner}</span>
                                </div>

                                {(cleanDiag || clinicalTag) && (
                                  <div className="text-xs space-y-1">
                                    {cleanDiag && (
                                      <div>
                                        <span className="text-[10px] uppercase font-semibold text-[#5A6270] block">Diagnosis</span>
                                        <p className="font-semibold text-[#101623]">{cleanDiag}</p>
                                      </div>
                                    )}
                                    {clinicalTag && (
                                      <p className="text-[11px] font-medium text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg">
                                        Allergies / Vitals: {clinicalTag}
                                      </p>
                                    )}
                                  </div>
                                )}

                                <div className="space-y-2">
                                  {rx.items.map((item, i) => {
                                    const slots = parseScheduleSlots(item.frequency, item.dosage, item.instructions);
                                    return (
                                      <div key={i} className="text-xs bg-[#FBFBFB] p-3 rounded-xl border border-[#E8F3F1] space-y-1.5">
                                        <div className="font-semibold text-[#101623] flex items-center justify-between gap-2">
                                          <span>{item.medicine_name}</span>
                                          <span className="text-[11px] text-[#199A8E] shrink-0">{item.dosage}</span>
                                        </div>
                                        <div className="text-[11px] text-[#555555]">
                                          {expandIndianDose(item.frequency)} {item.duration ? `· ${item.duration}` : ""}
                                        </div>
                                        {slots.dailyCount > 0 && (
                                          <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                                            <div className={`rounded px-1 py-1 border ${slots.morning ? "bg-[#E8F3F1] border-[#199A8E]/30 text-[#199A8E] font-semibold" : "bg-white border-[#F2F4F7] text-[#5A6270]"}`}>
                                              <span className="block text-[9px] uppercase">Morning</span>
                                              {slots.morning || "—"}
                                            </div>
                                            <div className={`rounded px-1 py-1 border ${slots.noon ? "bg-[#E8F3F1] border-[#199A8E]/30 text-[#199A8E] font-semibold" : "bg-white border-[#F2F4F7] text-[#5A6270]"}`}>
                                              <span className="block text-[9px] uppercase">Noon</span>
                                              {slots.noon || "—"}
                                            </div>
                                            <div className={`rounded px-1 py-1 border ${slots.evening ? "bg-[#E8F3F1] border-[#199A8E]/30 text-[#199A8E] font-semibold" : "bg-white border-[#F2F4F7] text-[#5A6270]"}`}>
                                              <span className="block text-[9px] uppercase">Evening</span>
                                              {slots.evening || "—"}
                                            </div>
                                            <div className={`rounded px-1 py-1 border ${slots.bedtime ? "bg-[#E8F3F1] border-[#199A8E]/30 text-[#199A8E] font-semibold" : "bg-white border-[#F2F4F7] text-[#5A6270]"}`}>
                                              <span className="block text-[9px] uppercase">Bedtime</span>
                                              {slots.bedtime || "—"}
                                            </div>
                                          </div>
                                        )}
                                        {item.instructions && (
                                          <p className="text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                                            {item.instructions}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>

                                {rx.advice && (
                                  <div className="text-xs bg-[#E8F3F1]/60 p-2.5 rounded-xl">
                                    <span className="text-[10px] uppercase font-semibold text-[#199A8E] block">Doctor Advice</span>
                                    <p className="text-[#101623] text-[11px] mt-0.5">{rx.advice}</p>
                                  </div>
                                )}
                              </article>
                            );
                          })
                        )}
                      </div>

                      <PatientVaccineCard
                        demoMode={isDemoPortal}
                        refreshKey={vaccineRefreshKey}
                        onBookVaccine={handleBookVaccine}
                      />

                      {data.care_plans.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-xs font-semibold text-[#101623]">Active Care Plans</h3>
                          {data.care_plans.map((plan) => (
                            <div key={plan.id} className="bg-white p-3.5 rounded-[12px] border border-[#E8F3F1] text-xs">
                              <div className="flex items-center justify-between font-semibold text-[#101623]">
                                <span>{plan.title}</span>
                                <span className="text-[10px] uppercase bg-[#E8F3F1] text-[#199A8E] px-2 py-0.5 rounded-full">
                                  {plan.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#5A6270] mt-1">
                                Next Clinical Review: <b>{plan.next_review_at ? format(plan.next_review_at) : "Pending"}</b>
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: MEDICS "PROFILE" (Figma 1:1113 Gradient Header + White Sheet) */}
              {activeTab === "profile" && (
                <div className="flex flex-col min-h-full bg-white">
                  <div className="bg-gradient-to-b from-[#52D1C6] to-[#199A8E] text-white px-5 pt-5 pb-12 relative overflow-hidden">
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-semibold bg-white/20 px-2.5 py-1 rounded-full">
                        Care Pass Profile
                      </span>
                      <button
                        type="button"
                        onClick={() => setPortfolioOpen(true)}
                        aria-label="Open quick navigation menu"
                        className="size-8 rounded-full bg-white/15 hover:bg-white/25 grid place-items-center text-white cursor-pointer"
                      >
                        <Menu className="size-4" />
                      </button>
                    </div>

                    <div className="flex flex-col items-center text-center space-y-2.5">
                      <label className="relative cursor-pointer group" title="Upload profile photo">
                        <div className="size-20 rounded-full overflow-hidden bg-white/20 border-2 border-white grid place-items-center text-2xl font-bold text-white shadow-md">
                          {avatarUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={avatarUrl} alt={data.patient.full_name} className="w-full h-full object-cover" />
                          ) : (
                            <span>{data.patient.full_name.slice(0, 1)}</span>
                          )}
                        </div>
                        <span className="absolute bottom-0 right-0 size-6 rounded-full bg-white text-[#199A8E] grid place-items-center shadow-sm">
                          <Camera className="size-3.5" />
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                        />
                      </label>

                      <div>
                        <h2 className="text-[18px] font-semibold text-white">{data.patient.full_name}</h2>
                        <p className="text-xs text-white/85">
                          {data.organization?.name || data.business} · {doctorName}
                        </p>
                      </div>

                      <div className="w-full grid grid-cols-3 pt-3 divide-x divide-white/25 text-center">
                        <div>
                          <div className="text-[11px] text-white/80">Consultations</div>
                          <div className="text-base font-bold text-white">{data.appointments.length}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-white/80">Active Rx</div>
                          <div className="text-base font-bold text-white">{data.prescriptions.length}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-white/80">Lab Reports</div>
                          <div className="text-base font-bold text-white">{data.documents?.length ?? 0}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-t-[30px] -mt-6 px-5 pt-6 pb-8 flex-1 space-y-5">
                    <div className="divide-y divide-[#E8F3F1]">
                      <button
                        type="button"
                        onClick={() => openCareHubTab("all")}
                        className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FBFBFB] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <span className="size-10 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center">
                            <HeartPulse className="size-5" />
                          </span>
                          <span className="text-[15px] font-semibold text-[#101623]">Care Hub (Vitals, Family &amp; AI)</span>
                        </span>
                        <ChevronRight className="size-4 text-[#5A6270]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setScheduleSubTab("upcoming");
                          setActiveTab("schedule");
                        }}
                        className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FBFBFB] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <span className="size-10 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center">
                            <Calendar className="size-5" />
                          </span>
                          <span className="text-[15px] font-semibold text-[#101623]">Appointments</span>
                        </span>
                        <ChevronRight className="size-4 text-[#5A6270]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setReportsHubOpen(true)}
                        className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FBFBFB] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <span className="size-10 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center">
                            <FileText className="size-5" />
                          </span>
                          <span className="text-[15px] font-semibold text-[#101623]">Lab Reports &amp; Digital Rx</span>
                        </span>
                        <ChevronRight className="size-4 text-[#5A6270]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab("chat")}
                        className="w-full py-3.5 flex items-center justify-between text-left hover:bg-[#FBFBFB] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <span className="size-10 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center">
                            <MessageSquare className="size-5" />
                          </span>
                          <span className="text-[15px] font-semibold text-[#101623]">Doctor &amp; Clinic Chat</span>
                        </span>
                        <ChevronRight className="size-4 text-[#5A6270]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setLogoutModalOpen(true)}
                        className="w-full py-3.5 flex items-center justify-between text-left hover:bg-rose-50/40 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <span className="size-10 rounded-full bg-rose-50 text-rose-500 grid place-items-center">
                            <LogOut className="size-5" />
                          </span>
                          <span className="text-[15px] font-semibold text-rose-500">Logout</span>
                        </span>
                        <ChevronRight className="size-4 text-[#5A6270]" />
                      </button>
                    </div>

                    {/* Commercial & Rewards Zone (Separated cleanly from Clinical Home) */}
                    <div className="pt-2 border-t border-[#E8F3F1] space-y-3">
                      <div className="text-xs font-semibold text-[#101623]">
                        Clinic Perks, Coins &amp; Wellness Store
                      </div>
                      <PatientWorkspaceEnhanced
                        defaultName={data.patient.full_name}
                        defaultPhone={data.patient.phone}
                        clinicSlug={data.organization?.slug || data.appointments?.[0]?.slug || "aurelia-medicity"}
                        doctorName={doctorName}
                        latestPrescriptionMedicines={data.prescriptions?.[0]?.items ?? []}
                        hideBookingsCarousel={true}
                        sectionFilter="perks_only"
                        hideWelcomePopups={true}
                        demoMode={isDemoPortal}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Medics Log Out Confirmation Modal (Figma 37_Log Out - 21:2622) */}
            {logoutModalOpen && (
              <div className="fixed inset-0 bg-[#101623]/55 z-50 flex items-center justify-center p-5">
                <div className="bg-white w-full max-w-xs rounded-[24px] p-6 text-center space-y-5 shadow-2xl">
                  <div className="size-20 rounded-full bg-[#E8F3F1] text-[#199A8E] grid place-items-center mx-auto">
                    <LogOut className="size-8" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-[18px] font-bold text-[#101623]">
                      Are you sure to log out of your Care Pass?
                    </h3>
                    <p className="text-xs text-[#5A6270]">
                      Your DPDP vault remains saved cleanly for your next clinic visit.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLogoutModalOpen(false);
                        void signOut();
                      }}
                      className="w-full h-12 rounded-full bg-[#199A8E] hover:bg-[#148278] text-white text-sm font-semibold transition cursor-pointer"
                    >
                      Log Out
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoutModalOpen(false)}
                      className="w-full h-10 text-sm font-semibold text-[#199A8E] hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Document Upload Modal (With Doctor & Clinic CRM Routing) */}
            {uploadModalOpen && (
              <div className="fixed inset-0 bg-[#101623]/55 z-[60] flex items-end sm:items-center justify-center p-3">
                <div className="bg-white w-full max-w-sm rounded-3xl p-5 space-y-3.5 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-[#E8F3F1] pb-2.5">
                    <h3 className="text-xs font-semibold text-[#101623] flex items-center gap-1.5">
                      <UploadCloud className="size-4 text-[#199A8E]" />
                      <span>Upload Report to Doctor &amp; Clinic</span>
                    </h3>
                    <button onClick={() => setUploadModalOpen(false)} className="text-[#5A6270] hover:text-[#101623] font-semibold cursor-pointer">✕</button>
                  </div>

                  <form onSubmit={handleDocumentUpload} className="space-y-3">
                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">
                        Ordered By / Send To Doctor
                      </label>
                      <select
                        value={`${uploadDoctorName || doctorName}::${uploadOrganizationId}`}
                        onChange={(e) => {
                          const [drName, orgId] = e.target.value.split("::");
                          setUploadDoctorName(drName || doctorName);
                          setUploadOrganizationId(orgId || "");
                        }}
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB] text-[#101623]"
                      >
                        {(directoryDoctors.length > 0
                          ? directoryDoctors.flatMap((doc) =>
                              doc.chambers.map((ch) => ({
                                key: `${doc.full_name}::${ch.organization_id}`,
                                label: `${doc.full_name} · ${ch.clinic_name}`,
                              }))
                            )
                          : [
                              {
                                key: `${doctorName}::${data.organization?.id || ""}`,
                                label: `${doctorName} · ${data.organization?.name || data.business}`,
                              },
                            ]
                        ).map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-[#199A8E] mt-1">
                        Visible immediately to the selected doctor &amp; clinic CRM desk for remarks.
                      </p>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">Document Category</label>
                      <select
                        value={uploadType}
                        onChange={(e) => setUploadType(e.target.value as any)}
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB]"
                      >
                        <option value="lab_report">Diagnostic Lab Report (Blood, Urine)</option>
                        <option value="prescription">Prescription Scan</option>
                        <option value="imaging">Imaging / X-Ray / Scan</option>
                        <option value="other">Other Clinical Record</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">Title (Optional)</label>
                      <input
                        type="text"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="e.g. Lipid Profile Oct 2026"
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB]"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">Select File or Photo</label>
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*,application/pdf"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="w-full text-xs p-2 rounded-xl border border-dashed border-[#199A8E]/40 bg-[#E8F3F1]/40 file:mr-2 file:py-1 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-[#199A8E] file:text-white"
                      />
                      <p className="text-[10px] text-[#5A6270] mt-1">Supports PDF, JPG, PNG up to 10MB.</p>
                    </div>

                    {uploadError && (
                      <p className="text-xs text-rose-600 font-semibold bg-rose-50 border border-rose-200 p-2 rounded-xl text-center">
                        {uploadError}
                      </p>
                    )}

                    {uploadSuccess && (
                      <p className="text-xs text-[#199A8E] font-semibold bg-[#E8F3F1] p-2 rounded-xl text-center">
                        ✓ {uploadSuccess}
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setUploadModalOpen(false)}
                        className="flex-1 py-2.5 rounded-full text-xs font-semibold text-[#101623] bg-[#E8F3F1] hover:bg-[#d7ece8] transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={uploading || !selectedFile}
                        className="flex-1 py-2.5 rounded-full text-xs font-semibold text-white bg-[#199A8E] hover:bg-[#148278] transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
                        <span>{uploading ? "Uploading…" : "Upload Now"}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Quick 10-Second Vitals Modal from Home */}
            {quickVitalsOpen && (
              <div className="fixed inset-0 bg-[#101623]/55 z-[60] flex items-end sm:items-center justify-center p-3">
                <form
                  onSubmit={(e) => void saveQuickHomeVital(e)}
                  className="bg-white w-full max-w-sm rounded-3xl p-5 space-y-3.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-[#E8F3F1] pb-2.5">
                    <h3 className="text-xs font-semibold text-[#101623] flex items-center gap-1.5">
                      <Activity className="size-4 text-[#199A8E]" />
                      <span>Quick Vitals Log · For {activePatientFirst}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setQuickVitalsOpen(false)}
                      className="text-[#5A6270] hover:text-[#101623] font-semibold cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">BP</label>
                      <input
                        value={qvBp}
                        onChange={(e) => setQvBp(e.target.value)}
                        placeholder="120/80"
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">Sugar</label>
                      <input
                        type="number"
                        value={qvSugar}
                        onChange={(e) => setQvSugar(e.target.value)}
                        placeholder="98"
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#101623] block mb-1">Weight (kg)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={qvWeight}
                        onChange={(e) => setQvWeight(e.target.value)}
                        placeholder="71.0"
                        className="w-full text-xs p-2.5 rounded-xl border border-[#E8F3F1] bg-[#FBFBFB]"
                      />
                    </div>
                  </div>
                  {qvError && (
                    <p className="text-xs text-rose-600 font-semibold bg-rose-50 border border-rose-200 p-2 rounded-xl">
                      {qvError}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#5A6270]">Latest: BP {latestVital.bp} · Sugar {latestVital.sugar}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickVitalsOpen(false);
                        openCareHubTab("vitals");
                      }}
                      className="text-[#199A8E] font-semibold hover:underline cursor-pointer"
                    >
                      View Trends →
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={qvSaving || (!qvBp.trim() && !qvSugar.trim() && !qvWeight.trim())}
                    className="w-full h-11 rounded-full bg-[#199A8E] hover:bg-[#148278] text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                  >
                    {qvSaving ? "Saving..." : "Save Vitals"}
                  </button>
                </form>
              </div>
            )}

            {/* Apple iPhone Add to Home Screen Step-by-Step Guide Sheet */}
            {iosGuideOpen && (
              <div className="fixed inset-0 bg-[#101623]/55 z-[60] flex items-end sm:items-center justify-center p-3">
                <div className="bg-white w-full max-w-sm rounded-3xl p-5 space-y-4 shadow-2xl text-[#101623]">
                  <div className="flex items-center justify-between border-b border-[#E8F3F1] pb-2.5">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Smartphone className="size-4 text-[#199A8E]" />
                      <span>Save Care Pass on iPhone</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIosGuideOpen(false)}
                      className="text-[#5A6270] hover:text-[#101623] font-semibold px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {isIosInAppWebview && (
                      <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 text-[#92400E] leading-relaxed">
                        <strong>Opened inside WhatsApp?</strong> Apple iPhone hides &ldquo;Add to Home Screen&rdquo; inside WhatsApp&apos;s preview. First tap the <strong>Safari compass / ⋯ menu</strong> at the bottom and pick <strong>&ldquo;Open in Safari&rdquo;</strong>.
                      </div>
                    )}

                    <div className="rounded-xl bg-[#FBFBFB] border border-[#E8F3F1] p-3 space-y-1.5">
                      <div className="font-semibold text-[#101623]">1. Tap the Share / Menu icon in Safari</div>
                      <p className="text-[#5A6270]">Look at Safari&apos;s bottom bar for the square with an up-arrow (□↑) or <strong>≡ / ⋯</strong> button.</p>
                    </div>

                    <div className="rounded-xl bg-[#FBFBFB] border border-[#E8F3F1] p-3 space-y-1.5">
                      <div className="font-semibold text-[#101623]">2. Tap &ldquo;Add to Home Screen&rdquo;</div>
                      <p className="text-[#5A6270]">Scroll down the menu, tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong> at the top-right.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (navigator.share) {
                            await navigator.share({
                              title: "Synthycon Care Pass",
                              url: window.location.href,
                            });
                            return;
                          }
                        } catch {
                          // User cancelled or share unsupported
                        }
                        try {
                          await navigator.clipboard.writeText(window.location.href);
                          setIosLinkCopied(true);
                          setTimeout(() => setIosLinkCopied(false), 2000);
                        } catch {
                          // ignore
                        }
                      }}
                      className="h-10 rounded-full bg-[#199A8E] text-white text-xs font-semibold cursor-pointer"
                    >
                      Open iOS Share / Copy
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(window.location.href);
                          setIosLinkCopied(true);
                          setTimeout(() => setIosLinkCopied(false), 2000);
                        } catch {
                          // ignore
                        }
                      }}
                      className="h-10 rounded-full border border-[#E8F3F1] bg-[#FBFBFB] text-[#101623] text-xs font-semibold cursor-pointer"
                    >
                      {iosLinkCopied ? "Copied ✓" : "Copy Link"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Medics 5-Tab Bottom Navigation Bar (Auto-hides inside active Messenger thread) */}
            {!isImmersiveChatThread && (
            <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-[#F2F4F7] px-2 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] grid grid-cols-5 z-40">
              <button
                type="button"
                onClick={() => switchTab("home")}
                aria-label="Home"
                className={`flex flex-col items-center gap-1 transition cursor-pointer ${
                  activeTab === "home" ? "text-[#199A8E] font-semibold" : "text-[#5A6270] hover:text-[#101623]"
                }`}
              >
                <Home className={`size-5 ${activeTab === "home" ? "fill-[#199A8E]/15" : ""}`} />
                <span className="text-[11px]">Home</span>
              </button>

              <button
                type="button"
                onClick={() => openCareHubTab("all")}
                aria-label="Care Hub"
                className={`flex flex-col items-center gap-1 transition cursor-pointer ${
                  activeTab === "care_hub" ? "text-[#199A8E] font-semibold" : "text-[#5A6270] hover:text-[#101623]"
                }`}
              >
                <LayoutGrid className={`size-5 ${activeTab === "care_hub" ? "fill-[#199A8E]/15" : ""}`} />
                <span className="text-[11px]">Care Hub</span>
              </button>

              <button
                type="button"
                onClick={() => switchTab("chat")}
                aria-label="Message"
                className={`flex flex-col items-center gap-1 transition relative cursor-pointer ${
                  activeTab === "chat" ? "text-[#199A8E] font-semibold" : "text-[#5A6270] hover:text-[#101623]"
                }`}
              >
                <Mail className={`size-5 ${activeTab === "chat" ? "fill-[#199A8E]/15" : ""}`} />
                <span className="text-[11px]">Message</span>
              </button>

              <button
                type="button"
                onClick={() => switchTab("schedule")}
                aria-label="Schedule"
                className={`flex flex-col items-center gap-1 transition relative cursor-pointer ${
                  activeTab === "schedule" ? "text-[#199A8E] font-semibold" : "text-[#5A6270] hover:text-[#101623]"
                }`}
              >
                <Calendar className={`size-5 ${activeTab === "schedule" ? "fill-[#199A8E]/15" : ""}`} />
                {unreadReportsCount > 0 && (
                  <span className="absolute -top-0.5 right-3 size-2 rounded-full bg-[#199A8E]" />
                )}
                <span className="text-[11px]">Schedule</span>
              </button>

              <button
                type="button"
                onClick={() => switchTab("profile")}
                aria-label="Profile"
                className={`flex flex-col items-center gap-1 transition cursor-pointer ${
                  activeTab === "profile" ? "text-[#199A8E] font-semibold" : "text-[#5A6270] hover:text-[#101623]"
                }`}
              >
                <User className={`size-5 ${activeTab === "profile" ? "fill-[#199A8E]/15" : ""}`} />
                <span className="text-[11px]">Profile</span>
              </button>
            </nav>
            )}

            {/* Interactive Sheets & Directories */}
            {activeClinicSheet && (
              <ClinicBookingSheet
                clinic={activeClinicSheet}
                clinicsList={directoryClinics.length > 0 ? directoryClinics : [activeClinicSheet]}
                upcomingAtClinic={upcoming.filter(
                  (a) =>
                    a.slug === activeClinicSheet.slug ||
                    a.location.toLowerCase().includes(activeClinicSheet.name.split("·")[0].trim().toLowerCase())
                )}
                demoMode={isDemoPortal}
                selfName={data.patient.full_name}
                selfPhone={data.patient.phone || "+91 98300 00000"}
                vaccineContext={bookingVaccineCtx}
                onClose={() => {
                  setActiveClinicSheet(null);
                  setBookingVaccineCtx(null);
                }}
                onSelectDoctor={(name) => openDoctorByName(name)}
                onRescheduleAppt={(appt) => {
                  const found = upcoming.find((u) => u.id === appt.id);
                  setActiveClinicSheet(null);
                  if (found) {
                    setMoving(found);
                    setDate(dateKey(new Date()));
                    setScheduleSubTab("upcoming");
                    setActiveTab("schedule");
                  }
                }}
                onCancelAppt={(appt) => {
                  const found = upcoming.find((u) => u.id === appt.id);
                  if (found && confirm(`Cancel booking with ${found.provider}?`)) {
                    void act("cancel", found);
                  }
                }}
                onBookingConfirmed={handleBookingConfirmed}
              />
            )}

            {activeDoctorSheet && (
              <Doctor360Sheet
                doctor={activeDoctorSheet}
                allUpcoming={upcoming}
                allPast={past}
                allPrescriptions={data.prescriptions}
                allDocuments={data.documents ?? []}
                demoMode={isDemoPortal}
                selfName={data.patient.full_name}
                selfPhone={data.patient.phone || "+91 98300 00000"}
                onClose={() => setActiveDoctorSheet(null)}
                onOpenClinic={(slug) => openClinicBySlugOrName(slug)}
                onOpenChatWithDoctor={() => {
                  setActiveDoctorSheet(null);
                  setActiveTab("chat");
                }}
                onOpenUploadForDoctor={(drName, orgId) => openUploadForDoctor(drName, orgId)}
                onRescheduleAppt={(appt) => {
                  const found = upcoming.find((u) => u.id === appt.id);
                  setActiveDoctorSheet(null);
                  if (found) {
                    setMoving(found);
                    setDate(dateKey(new Date()));
                    setScheduleSubTab("upcoming");
                    setActiveTab("schedule");
                  }
                }}
                onCancelAppt={(appt) => {
                  const found = upcoming.find((u) => u.id === appt.id);
                  if (found && confirm(`Cancel visit with ${found.provider}?`)) {
                    void act("cancel", found);
                  }
                }}
                onBookingConfirmed={handleBookingConfirmed}
              />
            )}

            {doctorsDirectoryOpen && (
              <DoctorsDirectoryModal
                doctors={directoryDoctors}
                appointments={[...upcoming, ...past]}
                onSelectDoctor={(doc) => {
                  setDoctorsDirectoryOpen(false);
                  setActiveDoctorSheet(doc);
                }}
                onClose={() => setDoctorsDirectoryOpen(false)}
              />
            )}

            {reportsHubOpen && (
              <ReportsHubSheet
                documents={data.documents ?? []}
                doctorMessages={data.doctor_messages ?? []}
                defaultClinicName={data.organization?.name || data.business || "Clinic"}
                onClose={() => setReportsHubOpen(false)}
                onOpenUploadForDoctor={(drName, orgId) => openUploadForDoctor(drName, orgId)}
                onSelectDoctorByName={(drName) => openDoctorByName(drName)}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
