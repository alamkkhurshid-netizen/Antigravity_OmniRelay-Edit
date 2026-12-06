"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { PatientWorkspaceEnhanced } from "@/components/patient/patient-workspace-enhanced";
import { createClient } from "@/lib/supabase/client";
import {
  FileText,
  UploadCloud,
  Camera,
  MessageSquare,
  Calendar,
  Clock,
  ShieldCheck,
  CheckCheck,
  Send,
  Paperclip,
  ChevronRight,
  Download,
  AlertCircle,
  Loader2,
  Plus,
  X,
  Smartphone,
  Share2,
  Lock,
  User,
  ArrowLeft,
  ExternalLink,
  Activity,
  CheckCircle2,
  Menu,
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
  created_at: string;
};

type DoctorMessage = {
  id: string;
  document_id?: string | null;
  doctor_name: string;
  message: string;
  is_read?: boolean;
  created_at: string;
};

type ChatMessage = {
  id: string;
  direction: "incoming" | "outgoing";
  text: string;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  timestamp: string;
  status?: string;
};

type Portal = {
  scope: "bookings" | "records" | "all";
  expires_at: string;
  business: string;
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

export function PatientPortal({
  token,
  initialDemo = false,
  allowDemo = false,
}: {
  token: string;
  initialDemo?: boolean;
  allowDemo?: boolean;
}) {
  const [data, setData] = useState<Portal | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [isDemo, setIsDemo] = useState(allowDemo && initialDemo);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string>("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("synthycon_patient_avatar");
      if (saved) setAvatarUrl(saved);
    } catch {
      // ignore storage errors
    }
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
          // ignore quota errors
        }
      }
    };
    reader.readAsDataURL(file);
  }

  // App Navigation Tabs: "vault" | "reports" | "chat" | "bookings"
  const [activeTab, setActiveTab] = useState<"vault" | "reports" | "chat" | "bookings">("vault");

  // PWA Install Prompt State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosPrompt, setShowIosPrompt] = useState(false);

  // Reschedule & Data rights modal states
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [date, setDate] = useState(dateKey(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestType, setRequestType] = useState("access_export");
  const [requestSummary, setRequestSummary] = useState("");
  const [requestMessage, setRequestMessage] = useState("");

  // Document Upload State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadType, setUploadType] = useState<"lab_report" | "prescription" | "imaging" | "other">("lab_report");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // WhatsApp Clinical Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const dates = useMemo(
    () => Array.from({ length: 14 }, (_, i) => {
      const d = new Date(`${dateKey(new Date())}T00:00:00+05:30`);
      d.setDate(d.getDate() + i);
      return d;
    }),
    []
  );

  const activateDemoPortal = useCallback(() => {
    setIsDemo(true);
    setError("");
    setBusy(false);
    setData({
      patient: { id: "demo-pat", full_name: "Khursheed Alam", preferred_language: "en" },
      organization: {
        id: "demo-org",
        name: "Synthycon Care Clinic",
        slug: "demo-clinic",
        locality: "Salt Lake, Kolkata",
        pincode: "700001",
      },
      appointments: [
        {
          id: "demo-appt-1",
          starts_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          ends_at: new Date(Date.now() + 24 * 3600 * 1000 + 1800 * 1000).toISOString(),
          status: "confirmed",
          payment_status: "paid",
          payment: null,
          service_id: "srv-1",
          location_id: "loc-1",
          resource_id: "res-1",
          service: "General Medicine OPD",
          location: "Main Clinic",
          provider: "Dr. Ishita Sen",
          slug: "demo-clinic",
        },
      ],
      visits: [],
      prescriptions: [
        {
          id: "rx-1",
          prescription_number: "RX-2026-104",
          issued_at: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString(),
          diagnosis: "Seasonal Viral & Vitamin D Deficiency",
          advice: "Hydrate well, take medicines after meals.",
          tests_requested: "CBC, Fasting Blood Sugar",
          follow_up_at: new Date(Date.now() + 21 * 24 * 3600 * 1000).toISOString(),
          items: [
            {
              medicine_name: "Paracetamol 650mg",
              dosage: "1 tab",
              frequency: "SOS for fever",
              duration: "3 days",
              instructions: "After food",
            },
          ],
        },
      ],
      care_plans: [],
      documents: [
        {
          id: "doc-demo-1",
          title: "Fasting Blood Sugar & HbA1c Report",
          document_type: "lab_report",
          storage_path: "demo/hba1c.pdf",
          file_url: null,
          mime_type: "application/pdf",
          file_size_bytes: 245000,
          uploaded_by_patient: true,
          doctor_remark: "HbA1c is 6.1% — good control! Continue Metformin 500mg after dinner and 20-min evening walk.",
          reviewed_by: "Dr. Ishita Sen",
          reviewed_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
          created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
        },
        {
          id: "doc-demo-2",
          title: "Chest X-Ray Scan (PA View)",
          document_type: "imaging",
          storage_path: "demo/xray.jpg",
          file_url: null,
          mime_type: "image/jpeg",
          file_size_bytes: 410000,
          uploaded_by_patient: true,
          doctor_remark: null,
          reviewed_by: null,
          reviewed_at: null,
          created_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
        },
      ],
      doctor_messages: [
        {
          id: "dmsg-1",
          doctor_name: "Dr. Ishita Sen",
          message: "Reviewed your Fasting Blood Sugar & HbA1c report. Readings look stable — please repeat fasting lipid profile before next visit.",
          created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        },
      ],
      data_requests: [],
    });
  }, []);

  // 1. Initial Load & Session Fetch
  const load = useCallback(async () => {
    if (
      allowDemo &&
      (isDemo || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "1"))
    ) {
      activateDemoPortal();
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/patient/portal?token=${encodeURIComponent(token)}`, {
        cache: "no-store",
        referrerPolicy: "no-referrer",
        credentials: "same-origin",
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error);
        setData(null);
      } else {
        setData(body);
        setError("");
        window.history.replaceState({}, "", "/patient");
      }
    } catch {
      setError("Network error connecting to your Health Vault.");
    } finally {
      setBusy(false);
    }
  }, [token]);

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
  }, [load, token]);

  // 2. PWA Detection & Installation Event Listener
  useEffect(() => {
    if (typeof window !== "undefined") {
      const isRunningStandalone = window.matchMedia("(display-mode: standalone)").matches || (window.navigator as any).standalone;
      setIsStandalone(Boolean(isRunningStandalone));

      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      if (isIos && !isRunningStandalone) {
        setShowIosPrompt(true);
      }

      const handleBeforeInstallPrompt = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(e);
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    }
  }, []);

  async function handleInstallPwa() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  // 3. Clinical Chat Messages Fetch
  const loadChat = useCallback(async () => {
    setChatLoading(true);
    try {
      const res = await fetch("/api/patient/portal/chat", {
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
      });
      if (res.ok) {
        const body = await res.json();
        setChatMessages(body.messages || []);
      }
    } catch {
      // Non-blocking
    } finally {
      setChatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "chat" && data) {
      void loadChat();
    }
  }, [activeTab, data, loadChat]);

  useEffect(() => {
    if (activeTab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, activeTab]);

  // 4. Handle Chat Message Submission (Patient to Doctor)
  async function handleSendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!chatDraft.trim() || chatSending) return;

    const text = chatDraft.trim();
    setChatDraft("");
    setChatSending(true);

    const tempMsg: ChatMessage = {
      id: `temp_${Date.now()}`,
      direction: "incoming",
      text,
      timestamp: new Date().toISOString(),
      status: "sending",
    };
    setChatMessages((prev) => [...prev, tempMsg]);

    try {
      const res = await fetch("/api/patient/portal/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        credentials: "same-origin",
      });
      const body = await res.json();
      if (res.ok && body.message) {
        setChatMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? body.message : m)));
      }
    } catch {
      setChatMessages((prev) => prev.map((m) => (m.id === tempMsg.id ? { ...m, status: "failed" } : m)));
    } finally {
      setChatSending(false);
    }
  }

  // 5. Handle Document Upload Submission
  async function handleDocumentUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile || uploading) return;

    setUploading(true);
    setUploadSuccess("");

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("documentType", uploadType);
    formData.append("title", uploadTitle || selectedFile.name);

    try {
      const res = await fetch("/api/patient/portal/upload", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      const body = await res.json();

      if (!res.ok) {
        alert(body.error || "Upload failed.");
      } else {
        setUploadSuccess("Document uploaded securely to your Health Vault!");
        setSelectedFile(null);
        setUploadTitle("");
        setTimeout(() => {
          setUploadModalOpen(false);
          setUploadSuccess("");
          void load();
        }, 1200);
      }
    } catch (err: any) {
      alert("Network error uploading file.");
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
  }, [moving, date]);

  async function act(action: "cancel" | "reschedule", appointment: Appointment, startsAt?: string) {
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

  const upcoming = (data?.appointments ?? [])
    .filter((a) => new Date(a.starts_at) > new Date() && !["cancelled", "completed", "no_show"].includes(a.status))
    .sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));

  const past = (data?.appointments ?? [])
    .filter((a) => new Date(a.starts_at) <= new Date() || ["cancelled", "completed", "no_show"].includes(a.status))
    .slice(0, 12);

  const doctorName = data?.primary_doctor ? `Dr. ${data.primary_doctor}` : "Attending Doctor";

  return (
    <div className="min-h-screen bg-slate-900 flex justify-center selection:bg-emerald-500 selection:text-white">
      {/* Mobile-First Application Container Frame */}
      <main className="w-full max-w-md min-h-screen bg-[#F8FAFC] flex flex-col shadow-2xl relative border-x border-slate-200/80">
        
        {/* Left-Hand Portfolio & Profile Sidebar Drawer */}
        {portfolioOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setPortfolioOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[82vw] bg-[#071426] text-white h-full flex flex-col justify-between p-5 shadow-2xl border-r border-white/10">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="size-7 rounded-lg bg-gradient-to-br from-[#087fb9] to-[#18bfc5] p-1 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/brand/logos/synthycon-symbol-reverse.png"
                        alt="Synthycon"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="text-xs font-extrabold tracking-wide">Synthycon Care Pass</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPortfolioOpen(false)}
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {/* Click-to-upload Patient Photo */}
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex items-center gap-3">
                  <label className="relative cursor-pointer group shrink-0" title="Click to upload your photo">
                    <div className="size-14 rounded-full overflow-hidden bg-gradient-to-br from-[#087fb9] to-[#18bfc5] grid place-items-center text-white font-bold text-lg border-2 border-white/25">
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatarUrl} alt="Patient" className="w-full h-full object-cover" />
                      ) : (
                        <span>{(data?.patient?.full_name || "P").slice(0, 1)}</span>
                      )}
                    </div>
                    <span className="absolute -bottom-1 -right-1 size-6 rounded-full bg-[#F97316] text-white grid place-items-center shadow">
                      <Camera className="size-3" />
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                    />
                  </label>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">
                      {data?.patient?.full_name || "Patient"}
                    </div>
                    <div className="text-[11px] text-[#18bfc5] truncate">
                      {data?.organization?.name || "Synthycon Clinic"}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">Tap photo to update</div>
                  </div>
                </div>

                {/* Quick Portfolio Navigation */}
                <nav className="space-y-1.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("vault");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition ${
                      activeTab === "vault" ? "bg-[#087fb9] text-white" : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    Care Pass, Meds &amp; Alarms
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("bookings");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition ${
                      activeTab === "bookings" ? "bg-[#087fb9] text-white" : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    Bookings &amp; Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("chat");
                      setPortfolioOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition ${
                      activeTab === "chat" ? "bg-[#087fb9] text-white" : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    Clinic WhatsApp Chat
                  </button>
                </nav>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-2">
                {deferredPrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleInstallPwa();
                      setPortfolioOpen(false);
                    }}
                    className="w-full h-9 rounded-xl bg-[#F97316] text-white text-xs font-bold"
                  >
                    Install App on Home Screen
                  </button>
                )}
                {data && (
                  <button
                    type="button"
                    onClick={() => {
                      setPortfolioOpen(false);
                      void signOut();
                    }}
                    className="w-full h-9 rounded-xl border border-white/15 text-slate-300 hover:text-white text-xs font-semibold"
                  >
                    Sign Out
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* Top App Header */}
        <header className="bg-[#071426] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-40 shadow-sm border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPortfolioOpen(true)}
              aria-label="Open portfolio sidebar"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 transition"
            >
              <Menu className="size-4" />
            </button>
            <div className="size-8 rounded-xl bg-gradient-to-br from-[#087fb9] to-[#18bfc5] p-1.5 flex items-center justify-center shadow-md shadow-[#087fb9]/25">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logos/synthycon-symbol-reverse.png"
                alt="Synthycon Care"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-xs font-bold tracking-tight text-white flex items-center gap-1.5">
                <span>{data?.organization?.name || "Synthycon Care Pass"}</span>
                <span className="text-[10px] bg-[#18bfc5]/20 text-[#18bfc5] px-1.5 py-0.5 rounded-full font-medium border border-[#18bfc5]/30">
                  Verified
                </span>
              </h1>
              <p className="text-[10px] text-slate-400">Care Pass · Bookings, Rx &amp; Alarms</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPortfolioOpen(true)}
              className="size-7 rounded-full overflow-hidden bg-white/15 border border-white/25 grid place-items-center text-[11px] font-bold text-white"
              title="Open Portfolio"
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span>{(data?.patient?.full_name || "P").slice(0, 1)}</span>
              )}
            </button>
          </div>
        </header>

        {/* PWA Smart "Save as App" Banner */}
        {!isStandalone && deferredPrompt && (
          <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-3.5 py-2.5 flex items-center justify-between shadow-md text-xs">
            <div className="flex items-center gap-2">
              <Smartphone className="size-4 shrink-0 text-emerald-200" />
              <span>Install Vault on your home screen for 1-tap access.</span>
            </div>
            <button
              onClick={handleInstallPwa}
              className="bg-white text-emerald-900 font-bold px-2.5 py-1 rounded-lg text-xs hover:bg-emerald-50 transition shadow-sm shrink-0"
            >
              Install App
            </button>
          </div>
        )}

        {/* iOS Add to Home Screen Hint */}
        {showIosPrompt && (
          <div className="bg-slate-800 text-slate-200 px-3 py-2 text-[11px] flex items-center justify-between border-b border-slate-700">
            <span>Tap Share <span className="font-bold">⎋</span> and select <span className="font-bold text-white">&quot;Add to Home Screen&quot;</span></span>
            <button onClick={() => setShowIosPrompt(false)} className="text-slate-400 hover:text-white ml-2">✕</button>
          </div>
        )}

        {/* Loading / Error State Screens */}
        {busy && !data ? (
          <div className="flex-1 grid place-items-center p-8 text-center">
            <div className="space-y-3">
              <Loader2 className="size-8 animate-spin text-emerald-600 mx-auto" />
              <h2 className="text-sm font-semibold text-slate-700">Accessing verified patient vault…</h2>
              <p className="text-xs text-slate-400">Secured via WhatsApp authorization</p>
            </div>
          </div>
        ) : error && !data ? (
          <div className="flex-1 grid place-items-center p-8 text-center">
            <div className="space-y-3 max-w-xs">
              <div className="size-12 rounded-full bg-rose-100 text-rose-600 grid place-items-center mx-auto text-xl">
                🔒
              </div>
              <h2 className="text-sm font-bold text-slate-800">Exclusive Care Pass</h2>
              <p className="text-xs text-slate-500">{error}</p>
              <p className="text-[11px] text-slate-400">
                This Care Pass is private and non-shareable. Please open it using the personal link
                sent to you by your clinic on WhatsApp.
              </p>
              {allowDemo && (
                <button
                  type="button"
                  onClick={activateDemoPortal}
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                >
                  Preview Interactive Care Pass Demo
                </button>
              )}
            </div>
          </div>
        ) : data && (
          <>
            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto pb-20">
              
              {/* TAB 1: HEALTH VAULT (Prescriptions + Document Scans + Care Plan) */}
              {activeTab === "vault" && (
                <div className="p-4 space-y-4">
                  {/* Patient Greeting & Quick Stats */}
                  <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                          Verified Patient
                        </span>
                        <h2 className="text-base font-bold text-slate-900 mt-1">{data.patient.full_name}</h2>
                        <p className="text-xs text-slate-500">Care Physician: <b>{doctorName}</b></p>
                      </div>
                      <div className="size-10 rounded-full bg-emerald-100 text-emerald-700 grid place-items-center font-bold text-sm">
                        {data.patient.full_name.slice(0, 1)}
                      </div>
                    </div>
                  </div>

                  <PatientWorkspaceEnhanced
                    defaultName={data.patient.full_name}
                    defaultPhone={data.patient.phone}
                    clinicSlug={data.organization.slug}
                    doctorName={doctorName}
                    latestPrescriptionMedicines={data.prescriptions?.[0]?.items ?? []}
                    onOpenScheduleTab={() => setActiveTab("bookings")}
                    demoMode={isDemo}
                  />

                  {/* Upload Medical Document Action Card */}
                  <div className="bg-gradient-to-r from-teal-50 to-emerald-50 rounded-2xl p-4 border border-emerald-200/60 shadow-sm flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <UploadCloud className="size-4 text-emerald-600" />
                        <span>Upload Reports or Scans</span>
                      </h3>
                      <p className="text-[11px] text-slate-600 mt-0.5">Sync blood tests or prescriptions with {doctorName}.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3 py-2 rounded-xl transition shadow-sm shrink-0 flex items-center gap-1.5"
                    >
                      <Plus className="size-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>

                  {/* Scanned & Uploaded Reports Section */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        My Uploaded Reports ({data.documents?.length || 0})
                      </h3>
                    </div>

                    {!data.documents || data.documents.length === 0 ? (
                      <div className="bg-white rounded-xl p-4 border border-dashed border-slate-200 text-center space-y-1">
                        <FileText className="size-6 text-slate-300 mx-auto" />
                        <p className="text-xs font-medium text-slate-600">No medical documents uploaded yet.</p>
                        <p className="text-[11px] text-slate-400">Upload lab reports, scans, or physical prescription photos here.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {data.documents.map((doc) => (
                          <div key={doc.id} className="bg-white rounded-xl p-3 border border-slate-200 space-y-2 shadow-xs">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="size-8 rounded-lg bg-teal-50 text-teal-700 grid place-items-center shrink-0">
                                  <FileText className="size-4" />
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-xs font-bold text-slate-900 truncate">{doc.title}</h4>
                                  <p className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <span className="capitalize">{doc.document_type.replace("_", " ")}</span>
                                    <span>•</span>
                                    <span>{format(doc.created_at, true)}</span>
                                  </p>
                                </div>
                              </div>

                              {doc.file_url ? (
                                <a
                                  href={doc.file_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition shrink-0"
                                  title="View/Download"
                                >
                                  <ExternalLink className="size-4" />
                                </a>
                              ) : null}
                            </div>
                            {doc.doctor_remark && (
                              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[11px] text-emerald-900">
                                <strong className="text-emerald-700">{doc.reviewed_by || "Doctor"} Remark:</strong>{" "}
                                {doc.doctor_remark}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Issued Prescriptions Section */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Prescriptions ({data.prescriptions.length})
                    </h3>

                    {data.prescriptions.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-white p-3 rounded-xl border border-slate-200">
                        No digital prescriptions issued yet.
                      </p>
                    ) : (
                      data.prescriptions.map((rx) => (
                        <article key={rx.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3">
                          <div className="flex items-start justify-between border-b border-slate-100 pb-2">
                            <div>
                              <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                Rx #{rx.prescription_number || "FINAL"}
                              </span>
                              <p className="text-xs font-bold text-slate-900 mt-1">{format(rx.issued_at, false)}</p>
                            </div>
                            <span className="text-[10px] text-slate-400">Signed by {doctorName}</span>
                          </div>

                          {rx.diagnosis && (
                            <div className="text-xs">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block">Diagnosis:</span>
                              <p className="font-semibold text-slate-800">{rx.diagnosis}</p>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Prescribed Medicines:</span>
                            <div className="space-y-1">
                              {rx.items.map((item, i) => (
                                <div key={i} className="text-xs bg-slate-50 p-2 rounded-lg border border-slate-100">
                                  <div className="font-bold text-slate-900 flex items-center justify-between">
                                    <span>{item.medicine_name}</span>
                                    <span className="text-[11px] text-emerald-700">{item.dosage}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5 flex gap-2">
                                    <span>Frequency: {item.frequency}</span>
                                    {item.duration && <span>• Duration: {item.duration}</span>}
                                  </div>
                                  {item.instructions && (
                                    <p className="text-[10px] text-amber-700 mt-1 bg-amber-50 px-1.5 py-0.5 rounded">
                                      {item.instructions}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>

                          {rx.advice && (
                            <div className="text-xs bg-emerald-50/50 p-2.5 rounded-xl border border-emerald-100">
                              <span className="text-[10px] uppercase font-bold text-emerald-800 block">Doctor Advice:</span>
                              <p className="text-slate-700 text-[11px] mt-0.5">{rx.advice}</p>
                            </div>
                          )}
                        </article>
                      ))
                    )}
                  </div>

                  {/* Care Plans & Follow-ups */}
                  {data.care_plans.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Active Care Plans
                      </h3>
                      {data.care_plans.map((plan) => (
                        <div key={plan.id} className="bg-white p-3.5 rounded-xl border border-slate-200 text-xs">
                          <div className="flex items-center justify-between font-bold text-slate-900">
                            <span>{plan.title}</span>
                            <span className="text-[10px] uppercase bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                              {plan.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            Next Clinical Review: <b>{plan.next_review_at ? format(plan.next_review_at) : "Pending"}</b>
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 1B: ALL UPLOADED REPORTS & DOCTOR REMARKS (DATE/TIME SORTED) */}
              {activeTab === "reports" && (
                <div className="p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">All Uploaded Reports &amp; Doctor Notes</h2>
                      <p className="text-[11px] text-slate-500">
                        Chronological history of your lab reports, scans &amp; doctor remarks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                    >
                      <UploadCloud className="size-3.5" /> Upload
                    </button>
                  </div>

                  {/* Doctor Pushed Messages */}
                  {(data.doctor_messages?.length ?? 0) > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#087fb9]">
                        Messages from Your Doctor ({data.doctor_messages?.length})
                      </div>
                      {data.doctor_messages!.map((msg) => (
                        <div key={msg.id} className="rounded-2xl bg-gradient-to-r from-[#071426] to-[#0B2A4A] text-white p-3.5 space-y-1 shadow-sm">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-extrabold text-[#18bfc5]">{msg.doctor_name}</span>
                            <span className="text-slate-300">{format(msg.created_at, true)}</span>
                          </div>
                          <p className="text-xs text-slate-100 leading-relaxed">{msg.message}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Chronological Reports List */}
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Uploaded Reports ({data.documents?.length ?? 0})
                    </div>
                    {!data.documents || data.documents.length === 0 ? (
                      <div className="bg-white rounded-2xl p-6 border border-dashed border-slate-200 text-center space-y-2">
                        <FileText className="size-8 text-slate-300 mx-auto" />
                        <p className="text-xs font-semibold text-slate-600">No reports uploaded yet</p>
                        <p className="text-[11px] text-slate-400">
                          Upload blood test reports or scans here so your doctor can review them in the CRM and send remarks.
                        </p>
                      </div>
                    ) : (
                      data.documents.map((doc) => (
                        <div key={doc.id} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-slate-900">{doc.title}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                    doc.doctor_remark
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {doc.doctor_remark ? "Doctor Reviewed" : "Pending Review"}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {doc.document_type.replace("_", " ").toUpperCase()} • {format(doc.created_at, true)}
                              </div>
                            </div>
                            {doc.file_url && (
                              <a
                                href={doc.file_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-[11px] font-bold text-[#087fb9] shrink-0"
                              >
                                Open <ExternalLink className="size-3" />
                              </a>
                            )}
                          </div>
                          {doc.doctor_remark && (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">
                              <div className="text-[10px] font-extrabold text-emerald-700 mb-0.5">
                                Remark by {doc.reviewed_by || "Doctor"}
                                {doc.reviewed_at ? ` • ${format(doc.reviewed_at, true)}` : ""}
                              </div>
                              <p>{doc.doctor_remark}</p>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: WHATSAPP-STYLED URGENT CARE CHAT INTERFACE */}
              {activeTab === "chat" && (
                <div className="flex flex-col h-full min-h-[500px]">
                  {/* WhatsApp-Style Emerald Top Banner */}
                  <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center justify-between shadow-md">
                    <div className="flex items-center gap-2.5">
                      <div className="size-9 rounded-full bg-white text-emerald-800 font-bold grid place-items-center text-xs shadow-xs">
                        👨‍⚕️
                      </div>
                      <div>
                        <h2 className="text-xs font-bold text-white flex items-center gap-1">
                          <span>{doctorName}</span>
                          <CheckCircle2 className="size-3 text-emerald-300 fill-emerald-300" />
                        </h2>
                        <p className="text-[10px] text-emerald-100/90 flex items-center gap-1">
                          <span className="size-1.5 rounded-full bg-emerald-300 animate-pulse"></span>
                          <span>Verified Urgent Care Follow-up</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-[10px] text-emerald-200 bg-emerald-900/40 px-2 py-1 rounded-full border border-emerald-400/20">
                      Encrypted
                    </div>
                  </div>

                  {/* WhatsApp-Style Wallpaper & Message Thread Area */}
                  <div className="flex-1 bg-[#EFEAE2] p-3 space-y-2.5 min-h-[420px] overflow-y-auto">
                    <div className="text-center my-1">
                      <span className="bg-[#ffffff]/80 text-[#54656f] text-[10px] px-2.5 py-1 rounded-lg shadow-2xs font-medium">
                        Messages are shared directly with {doctorName} and clinical staff.
                      </span>
                    </div>

                    {chatLoading && chatMessages.length === 0 ? (
                      <div className="text-center py-8">
                        <Loader2 className="size-5 animate-spin text-slate-400 mx-auto" />
                        <span className="text-[11px] text-slate-500">Loading conversation history…</span>
                      </div>
                    ) : (
                      chatMessages.map((msg) => {
                        const isPatient = msg.direction === "incoming";
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isPatient ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-xs text-xs relative ${
                                isPatient
                                  ? "bg-[#D9FDD3] text-slate-900 rounded-tr-xs"
                                  : "bg-white text-slate-900 rounded-tl-xs"
                              }`}
                            >
                              {msg.attachmentUrl && (
                                <div className="mb-1.5 rounded-lg overflow-hidden border border-black/10 bg-black/5">
                                  {msg.attachmentType === "image" ? (
                                    <img src={msg.attachmentUrl} alt="Clinical attachment" className="max-h-48 w-full object-cover" />
                                  ) : (
                                    <a
                                      href={msg.attachmentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-2 flex items-center gap-2 text-emerald-800 text-xs font-semibold"
                                    >
                                      <FileText className="size-4" />
                                      <span>View Attached Medical Report</span>
                                    </a>
                                  )}
                                </div>
                              )}
                              <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                              <div className="flex items-center justify-end gap-1 mt-1 text-[9px] text-slate-400">
                                <span>
                                  {new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date(msg.timestamp))}
                                </span>
                                {isPatient && <CheckCheck className="size-3 text-sky-500" />}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* WhatsApp-Style Bottom Chat Input Bar */}
                  <form onSubmit={handleSendChatMessage} className="bg-[#F0F2F5] p-2 flex items-center gap-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setUploadModalOpen(true)}
                      className="p-2 text-slate-500 hover:text-emerald-700 transition"
                      title="Attach report"
                    >
                      <Paperclip className="size-5" />
                    </button>
                    <input
                      type="text"
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      placeholder={`Message ${doctorName}…`}
                      className="flex-1 bg-white rounded-full px-4 py-2 text-xs border-none focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-2xs text-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={chatSending || !chatDraft.trim()}
                      className="size-9 rounded-full bg-[#00A884] hover:bg-[#075E54] text-white grid place-items-center transition shadow-xs disabled:opacity-50"
                      title="Send message"
                    >
                      {chatSending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 3: BOOKINGS & APPOINTMENT MANAGEMENT */}
              {activeTab === "bookings" && (
                <div className="p-4 space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Upcoming Consultations ({upcoming.length})
                    </h3>

                    {upcoming.length === 0 ? (
                      <div className="bg-white p-4 rounded-xl border border-slate-200 text-center">
                        <Calendar className="size-6 text-slate-300 mx-auto" />
                        <p className="text-xs font-medium text-slate-600 mt-1">No upcoming appointments scheduled.</p>
                      </div>
                    ) : (
                      upcoming.map((a) => (
                        <div key={a.id} className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-2">
                          <div className="flex items-start justify-between">
                            <div>
                              <b className="text-xs text-slate-900 block">{a.service}</b>
                              <span className="text-[11px] text-slate-500">{a.provider} • {a.location}</span>
                            </div>
                            <span className="text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">
                              {a.status}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-slate-700 bg-slate-50 p-2 rounded-lg">
                            🕒 {format(a.starts_at)}
                          </div>

                          <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                            <button
                              onClick={() => {
                                setMoving(a);
                                setDate(dateKey(new Date()));
                              }}
                              className="text-xs text-emerald-700 font-bold hover:underline flex-1 text-center"
                            >
                              Reschedule
                            </button>
                            <span className="text-slate-200">|</span>
                            <button
                              onClick={() => confirm("Cancel this appointment?") && act("cancel", a)}
                              className="text-xs text-rose-600 font-bold hover:underline flex-1 text-center"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Reschedule Drawer Panel */}
                  {moving && (
                    <div className="bg-white p-4 rounded-xl border border-emerald-300 shadow-md space-y-3">
                      <div className="flex items-center justify-between border-b pb-2">
                        <h4 className="text-xs font-bold text-slate-800">Select New Time for {moving.service}</h4>
                        <button onClick={() => setMoving(null)} className="text-slate-400 font-bold">✕</button>
                      </div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1">
                        {dates.map((d) => {
                          const key = dateKey(d);
                          return (
                            <button
                              key={key}
                              onClick={() => setDate(key)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs shrink-0 border transition ${
                                key === date ? "bg-emerald-600 text-white border-emerald-600 font-bold" : "bg-slate-50 text-slate-700 border-slate-200"
                              }`}
                            >
                              <span className="block text-[10px]">{new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(d)}</span>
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
                            className={`p-1.5 rounded-md text-xs border text-center transition ${
                              selected === s.starts_at ? "bg-emerald-100 border-emerald-500 font-bold text-emerald-900" : "bg-white border-slate-200 text-slate-700"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                      <button
                        disabled={!selected || busy}
                        onClick={() => act("reschedule", moving, selected)}
                        className="w-full bg-emerald-600 text-white font-bold py-2 rounded-xl text-xs hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Confirm Reschedule
                      </button>
                    </div>
                  )}

                  {/* Past Consultations History */}
                  {past.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Past Consultations
                      </h3>
                      {past.map((a) => (
                        <div key={a.id} className="bg-white p-3 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                          <div>
                            <b className="text-slate-800 block">{a.service}</b>
                            <span className="text-[11px] text-slate-400">{format(a.starts_at, false)} • {a.location}</span>
                          </div>
                          <span className="text-[10px] text-slate-500 capitalize">{a.status.replace("_", " ")}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Document Upload Modal */}
            {uploadModalOpen && (
              <div className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-3">
                <div className="bg-white w-full max-w-sm rounded-3xl p-4 space-y-3.5 shadow-2xl animate-in fade-in zoom-in duration-200">
                  <div className="flex items-center justify-between border-b pb-2">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <UploadCloud className="size-4 text-emerald-600" />
                      <span>Upload Medical Document</span>
                    </h3>
                    <button onClick={() => setUploadModalOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                  </div>

                  <form onSubmit={handleDocumentUpload} className="space-y-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">Document Category</label>
                      <select
                        value={uploadType}
                        onChange={(e) => setUploadType(e.target.value as any)}
                        className="w-full text-xs p-2 rounded-xl border border-slate-200 bg-white"
                      >
                        <option value="lab_report">🔬 Diagnostic Lab Report (Blood, Urine)</option>
                        <option value="prescription">📋 Prescription Scan</option>
                        <option value="imaging">🩻 Imaging / X-Ray / Scan</option>
                        <option value="other">📄 Other Clinical Record</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">Title (Optional)</label>
                      <input
                        type="text"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="e.g. Lipid Profile Oct 2026"
                        className="w-full text-xs p-2 rounded-xl border border-slate-200"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">Select File or Photo</label>
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*,application/pdf"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="w-full text-xs p-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">Supports PDF, JPG, PNG up to 15MB.</p>
                    </div>

                    {uploadSuccess && (
                      <p className="text-xs text-emerald-700 font-semibold bg-emerald-50 p-2 rounded-lg text-center">
                        ✓ {uploadSuccess}
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setUploadModalOpen(false)}
                        className="flex-1 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={uploading || !selectedFile}
                        className="flex-1 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                      >
                        {uploading ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />}
                        <span>{uploading ? "Uploading…" : "Upload Now"}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* Sticky Native App Bottom Navigation Bar */}
            <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-slate-200/80 px-3 py-2 flex items-center justify-around z-40 shadow-lg">
              <button
                type="button"
                onClick={() => setActiveTab("vault")}
                className={`flex flex-col items-center gap-1 transition ${
                  activeTab === "vault" ? "text-emerald-700 font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <div className={`p-1 rounded-xl ${activeTab === "vault" ? "bg-emerald-50" : ""}`}>
                  <FileText className="size-5" />
                </div>
                <span className="text-[10px]">Vault</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("reports")}
                className={`flex flex-col items-center gap-1 transition relative ${
                  activeTab === "reports" ? "text-emerald-700 font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <div className={`p-1 rounded-xl ${activeTab === "reports" ? "bg-emerald-50" : ""}`}>
                  <UploadCloud className="size-5" />
                </div>
                {(data.doctor_messages?.length ?? 0) > 0 && (
                  <span className="absolute top-0 right-0 size-2 rounded-full bg-rose-500" />
                )}
                <span className="text-[10px]">Reports</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("chat")}
                className={`flex flex-col items-center gap-1 transition relative ${
                  activeTab === "chat" ? "text-emerald-700 font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <div className={`p-1 rounded-xl ${activeTab === "chat" ? "bg-emerald-50" : ""}`}>
                  <MessageSquare className="size-5 text-[#25D366]" />
                </div>
                <span className="text-[10px]">Urgent Chat</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("bookings")}
                className={`flex flex-col items-center gap-1 transition ${
                  activeTab === "bookings" ? "text-emerald-700 font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <div className={`p-1 rounded-xl ${activeTab === "bookings" ? "bg-emerald-50" : ""}`}>
                  <Calendar className="size-5" />
                </div>
                <span className="text-[10px]">Bookings</span>
              </button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
