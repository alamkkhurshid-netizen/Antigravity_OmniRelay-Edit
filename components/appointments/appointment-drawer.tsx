"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertDialog, DropdownMenu } from "radix-ui";
import {
  AlertCircle,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  Eye,
  FilePlus,
  FileText,
  FlaskConical,
  FolderArchive,
  IndianRupee,
  Loader2,
  MessageSquare,
  PhoneCall,
  PhoneOutgoing,
  Pill,
  RefreshCw,
  Send,
  Share2,
  Stethoscope,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import { CollectArriveSheet } from "@/components/appointments/collect-arrive-sheet";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import { formatDoctorName } from "@/lib/format-doctor-name";
import {
  formatClinicDateTimeIST,
  formatIndianPhoneDisplay,
  formatStatusLabel,
} from "@/lib/ui/format";
import { Appointment, Resource } from "@/app/app/appointments/types";
import { dateKey, longDate, timeLabel, activeStatuses, addDays } from "@/app/app/appointments/utils";

interface AppointmentDrawerProps {
  activeAppointment: Appointment;
  setActiveAppointment: (val: Appointment | null) => void;
  updateStatus: (id: string, status: string) => void;
  cancelAppointment: (id: string) => void;
  rescheduling: boolean;
  setRescheduling: (val: boolean) => void;
  substituteOpen: boolean;
  setSubstituteOpen: (val: boolean) => void;
  substituteResources: Resource[];
  setSubstituteResourceId: (val: string) => void;
  setSubstituteDate: (val: string) => void;
  setSubstituteSlot: (val: string) => void;
  today: string;
  rescheduleDate: string;
  setRescheduleDate: (val: string) => void;
  rescheduleSlot: string;
  setRescheduleSlot: (val: string) => void;
  rescheduleSlots: Array<{ iso: string; label: string; period: string }>;
  rescheduleAppointment: () => void;
  substituteResourceId: string;
  substituteDate: string;
  substituteSlot: string;
  substituteSlots: Array<{ iso: string; label: string; period: string }>;
  assignSubstitute: () => void;
  onStartConsultation?: (appointment: Appointment) => void;
  startingConsultation?: boolean;
  busy: boolean;
  message: string;
}

interface VaultDocument {
  id: string;
  title: string;
  document_type: string;
  file_url: string;
  mime_type: string;
  file_size_bytes?: number;
  uploaded_by_patient?: boolean;
  ocr_status?: string | null;
  parsed_summary?: ParsedDocumentSummary | null;
  abnormal_count?: number;
  critical_flag?: boolean;
  created_at: string;
}

interface ChatMessage {
  id: string;
  chatScope?: string;
  direction: "incoming" | "outgoing";
  text: string;
  senderLabel?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  timestamp: string;
  status?: string;
}

type DrawerTab = "details" | "vault" | "whatsapp";

function dedupeMessages(items: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  const out: ChatMessage[] = [];
  for (const item of items) {
    const key = item.id || `${item.direction}-${item.timestamp}-${item.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function statusPillClass(status: string): string {
  switch (status) {
    case "confirmed":
    case "completed":
    case "paid":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "arrived":
    case "in_consultation":
      return "border-teal-200 bg-teal-50 text-teal-800";
    case "pending":
    case "payment_pending":
    case "rescheduling_required":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "cancelled":
    case "no_show":
      return "border-rose-200 bg-rose-50 text-rose-800";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

export function AppointmentDrawer({
  activeAppointment, setActiveAppointment, updateStatus, cancelAppointment,
  rescheduling, setRescheduling,
  substituteOpen, setSubstituteOpen, substituteResources,
  setSubstituteResourceId, setSubstituteDate, setSubstituteSlot,
  today,
  rescheduleDate, setRescheduleDate, rescheduleSlot, setRescheduleSlot, rescheduleSlots, rescheduleAppointment,
  substituteResourceId, substituteDate, substituteSlot, substituteSlots, assignSubstitute,
  onStartConsultation, startingConsultation = false,
  busy, message
}: AppointmentDrawerProps) {
  const titleId = useId();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DrawerTab>("details");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [collectArriveOpen, setCollectArriveOpen] = useState(false);
  const lastAppointmentIdRef = useRef(activeAppointment.id);
  const drawerMountedRef = useRef(true);

  useEffect(() => {
    drawerMountedRef.current = true;
    return () => {
      drawerMountedRef.current = false;
    };
  }, []);

  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [voiceCallRole, setVoiceCallRole] = useState<"reminder" | "marketing">("reminder");
  const [voiceCallCalling, setVoiceCallCalling] = useState(false);
  const [voiceCallFeedback, setVoiceCallFeedback] = useState<{ success: boolean; text: string; callSid?: string } | null>(null);

  // Health Vault state
  const [vaultDocs, setVaultDocs] = useState<VaultDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadType, setUploadType] = useState<string>("prescription");
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadFeedback, setUploadFeedback] = useState<{ success: boolean; text: string } | null>(null);

  // Patient portal link dispatch
  const [sendingLink, setSendingLink] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<{ success: boolean; text: string; url?: string } | null>(null);

  // Doctor WhatsApp Clinical Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [replyScope, setReplyScope] = useState<"doctor_direct" | "clinic_desk">("doctor_direct");
  const [postVisitWindowOpen, setPostVisitWindowOpen] = useState(true);
  const [whatsappWindowOpen, setWhatsappWindowOpen] = useState(false);
  const [doctorReplyText, setDoctorReplyText] = useState("");
  const [sendingDoctorReply, setSendingDoctorReply] = useState(false);
  const [doctorChatFeedback, setDoctorChatFeedback] = useState<{ success: boolean; text: string } | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  // Request-generation guards + AbortControllers to eliminate cross-patient PHI races
  const docsAbortRef = useRef<AbortController | null>(null);
  const docsGenRef = useRef(0);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatGenRef = useRef(0);

  const doctorName = activeAppointment.resource?.name
    ? formatDoctorName(activeAppointment.resource.name)
    : "our doctor";
  const slotTime = timeLabel(new Date(activeAppointment.starts_at));
  const formattedPhone = formatIndianPhoneDisplay(activeAppointment.customer_phone, "");

  // Save opener & focus drawer heading on mount; restore focus on unmount
  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    drawerRef.current?.focus();
    return () => {
      openerRef.current?.focus();
    };
  }, []);

  // Coordinated Escape listener: only closes the drawer when it is the topmost open layer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (cancelDialogOpen || moreMenuOpen || collectArriveOpen) return;
      if (document.querySelector('[role="menu"][data-state="open"], [role="alertdialog"][data-state="open"], [role="dialog"][data-state="open"]:not([data-appointment-drawer="true"])')) {
        return;
      }
      if (showUploadModal) {
        e.preventDefault();
        setShowUploadModal(false);
        return;
      }
      if (voiceCallOpen) {
        e.preventDefault();
        setVoiceCallOpen(false);
        return;
      }
      e.preventDefault();
      setActiveAppointment(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setActiveAppointment, cancelDialogOpen, moreMenuOpen, collectArriveOpen, showUploadModal, voiceCallOpen]);

  // Reset per-patient state cleanly and abort any in-flight requests on appointment switch
  if (lastAppointmentIdRef.current !== activeAppointment.id) {
    lastAppointmentIdRef.current = activeAppointment.id;
    docsAbortRef.current?.abort();
    chatAbortRef.current?.abort();
    docsGenRef.current += 1;
    chatGenRef.current += 1;
    setVaultDocs([]);
    setVaultError(null);
    setChatMessages([]);
    setChatError(null);
    setLinkFeedback(null);
    setDoctorChatFeedback(null);
    setVoiceCallFeedback(null);
    setUploadFeedback(null);
    setShowUploadModal(false);
    setVoiceCallOpen(false);
    setDoctorReplyText("");
    setCancelDialogOpen(false);
    setMoreMenuOpen(false);
    setCollectArriveOpen(false);
  }

  // Load Vault Documents (abort-safe + generation-guarded)
  const fetchDocuments = useCallback(async () => {
    if (!activeAppointment.customer_phone && !activeAppointment.id) return;
    docsAbortRef.current?.abort();
    const controller = new AbortController();
    docsAbortRef.current = controller;
    const gen = ++docsGenRef.current;

    setLoadingDocs(true);
    setVaultError(null);
    try {
      const q = new URLSearchParams({
        appointmentId: activeAppointment.id,
        phone: activeAppointment.customer_phone || "",
      });
      const res = await fetch(`/api/patient/documents?${q.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (gen !== docsGenRef.current) return;
      if (!res.ok) {
        setVaultError(data?.error || "Could not load patient documents.");
        return;
      }
      setVaultDocs(Array.isArray(data?.documents) ? data.documents : []);
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "AbortError" || gen !== docsGenRef.current) return;
      setVaultError("Network error while loading patient documents.");
    } finally {
      if (gen === docsGenRef.current) {
        setLoadingDocs(false);
      }
    }
  }, [activeAppointment.id, activeAppointment.customer_phone]);

  // Load Clinical WhatsApp & Care Pass Messages (abort-safe + generation-guarded)
  const loadMessages = useCallback(async (silent: boolean) => {
    if (!activeAppointment.customer_phone) return;
    if (silent && typeof document !== "undefined" && document.hidden) return;
    if (!silent) {
      chatAbortRef.current?.abort();
    }
    const controller = new AbortController();
    if (!silent) chatAbortRef.current = controller;
    const gen = ++chatGenRef.current;

    if (!silent) {
      setLoadingChat(true);
      setChatError(null);
    }
    try {
      const q = new URLSearchParams({ phone: activeAppointment.customer_phone, scope: "all" });
      const res = await fetch(`/api/patient/doctor-chat?${q.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (gen !== chatGenRef.current) return;
      if (!res.ok) {
        if (!silent) setChatError(data?.error || "Could not load patient messages.");
        return;
      }
      const incoming = Array.isArray(data?.messages) ? data.messages : [];
      setChatMessages((prev) => dedupeMessages(silent && prev.length > incoming.length ? [...prev, ...incoming] : incoming));
      setPostVisitWindowOpen(Boolean(data?.postVisitWindowOpen));
      setWhatsappWindowOpen(Boolean(data?.whatsappWindowOpen));
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "AbortError" || gen !== chatGenRef.current) return;
      if (!silent) setChatError("Network error while loading conversation.");
    } finally {
      if (!silent && gen === chatGenRef.current) {
        setLoadingChat(false);
      }
    }
  }, [activeAppointment.customer_phone]);

  const fetchMessages = useCallback(() => loadMessages(false), [loadMessages]);

  useEffect(() => {
    if (activeTab === "vault") {
      void fetchDocuments();
      return () => {
        docsAbortRef.current?.abort();
      };
    }
    if (activeTab === "whatsapp") {
      void loadMessages(false);
      const timer = window.setInterval(() => {
        void loadMessages(true);
      }, 3000);
      return () => {
        chatAbortRef.current?.abort();
        window.clearInterval(timer);
      };
    }
    return undefined;
  }, [activeTab, activeAppointment.id, activeAppointment.customer_phone, fetchDocuments, loadMessages]);

  useEffect(() => {
    if (activeTab === "whatsapp" && chatScrollRef.current) {
      const el = chatScrollRef.current;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distanceFromBottom < 140 || sendingDoctorReply) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [chatMessages, activeTab, sendingDoctorReply]);

  // Handle staff/doctor document upload
  const handleDocUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;

    setUploadingDoc(true);
    setUploadFeedback(null);
    try {
      const preparedFile = await compressMedicalImageForUpload(uploadFile);
      const fd = new FormData();
      fd.append("file", preparedFile);
      fd.append("documentType", uploadType);
      fd.append("title", uploadTitle);
      fd.append("appointmentId", activeAppointment.id);
      fd.append("phone", activeAppointment.customer_phone || "");

      const res = await fetch("/api/patient/documents", {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setUploadFeedback({ success: false, text: data?.error || "Upload failed." });
      } else {
        if (data?.document?.id) {
          void fetch("/api/ocr/analyze-document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ documentId: data.document.id }),
          }).catch((ocrErr) => {
            console.warn("OCR analysis trigger failed:", ocrErr);
          });
        }
        setUploadFeedback({ success: true, text: "Record uploaded and linked to Patient Vault." });
        setUploadFile(null);
        setUploadTitle("");
        setShowUploadModal(false);
        void fetchDocuments();
      }
    } catch (err: unknown) {
      setUploadFeedback({
        success: false,
        text: err instanceof Error ? err.message : "Network error uploading file.",
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  // Send WhatsApp Vault Magic Link
  const handleSendVaultLink = async () => {
    if (!activeAppointment.customer_phone) return;
    setSendingLink(true);
    setLinkFeedback(null);
    try {
      const res = await fetch("/api/patient/portal/send-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentId: activeAppointment.id,
          phone: activeAppointment.customer_phone,
          patientName: activeAppointment.customer_name,
          doctorName: activeAppointment.resource?.name,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLinkFeedback({ success: false, text: data?.error || "Failed to dispatch link." });
      } else {
        setLinkFeedback({
          success: true,
          text: data?.deliveryStatus === "sent"
            ? "Health Vault magic link delivered to patient on WhatsApp."
            : "Vault link generated and queued for delivery.",
          url: data?.portalUrl,
        });
      }
    } catch (err: unknown) {
      setLinkFeedback({
        success: false,
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setSendingLink(false);
    }
  };

  // Send Doctor WhatsApp Clinical Reply
  const handleSendDoctorReply = async (textToSend?: string) => {
    const content = (textToSend || doctorReplyText).trim();
    if (!content || !activeAppointment.customer_phone) return;

    setSendingDoctorReply(true);
    setDoctorChatFeedback(null);
    try {
      const res = await fetch("/api/patient/doctor-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: activeAppointment.customer_phone,
          text: content,
          patientName: activeAppointment.customer_name,
          chatScope: replyScope,
          doctorName: activeAppointment.resource?.name || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setDoctorChatFeedback({ success: false, text: data?.error || "Failed to send message." });
      } else {
        if (!textToSend) setDoctorReplyText("");
        if (!data?.whatsappWindowOpen) {
          setDoctorChatFeedback({
            success: true,
            text: "Delivered to Patient Care App (WhatsApp 24h session closed; patient receives it in Care Pass).",
          });
        }
        if (data?.message) {
          setChatMessages((prev) => dedupeMessages([...prev, data.message]));
        } else {
          void fetchMessages();
        }
      }
    } catch (err: unknown) {
      setDoctorChatFeedback({
        success: false,
        text: err instanceof Error ? err.message : "Network error sending reply.",
      });
    } finally {
      setSendingDoctorReply(false);
    }
  };

  // Populate draft textarea with a preset instead of auto-sending live WhatsApp messages
  const applyPresetDraft = (draft: string) => {
    setDoctorReplyText(draft);
    chatInputRef.current?.focus();
  };

  // Panel toggle helpers so sibling sub-panels never stack simultaneously
  const toggleVoicePanel = () => {
    const next = !voiceCallOpen;
    setVoiceCallOpen(next);
    setVoiceCallFeedback(null);
    if (next) {
      setRescheduling(false);
      setSubstituteOpen(false);
    }
  };
  const toggleReschedulePanel = () => {
    const next = !rescheduling;
    setRescheduling(next);
    if (next) {
      setVoiceCallOpen(false);
      setSubstituteOpen(false);
    }
  };
  const toggleSubstitutePanel = () => {
    const next = !substituteOpen;
    setSubstituteOpen(next);
    if (next) {
      setVoiceCallOpen(false);
      setRescheduling(false);
      setSubstituteResourceId(substituteResources[0]?.id ?? "");
      setSubstituteDate(dateKey(new Date(activeAppointment.starts_at)));
      setSubstituteSlot("");
    }
  };

  const canManageLifecycle =
    activeStatuses.includes(activeAppointment.status) ||
    activeAppointment.status === "rescheduling_required" ||
    activeAppointment.status === "payment_pending";

  const status = activeAppointment.status;
  const primaryAction: {
    label: string;
    onClick: () => void;
    disabled: boolean;
  } | null =
    status === "pending" || status === "rescheduling_required"
      ? {
          label: "Confirm Visit",
          onClick: () => updateStatus(activeAppointment.id, "confirmed"),
          disabled: busy,
        }
      : status === "confirmed"
      ? {
          label: "Mark Arrived",
          onClick: () => updateStatus(activeAppointment.id, "arrived"),
          disabled: busy,
        }
      : status === "arrived" && onStartConsultation
      ? {
          label: startingConsultation ? "Opening…" : "Start Consultation",
          onClick: () => onStartConsultation(activeAppointment),
          disabled: busy || startingConsultation,
        }
      : status === "arrived"
      ? {
          label: "Complete Visit",
          onClick: () => updateStatus(activeAppointment.id, "completed"),
          disabled: busy,
        }
      : status === "in_consultation"
      ? {
          label: "Complete Visit",
          onClick: () => updateStatus(activeAppointment.id, "completed"),
          disabled: busy,
        }
      : null;

  const latestPayment = Array.isArray(activeAppointment.payment) ? activeAppointment.payment[0] : null;
  const paymentModeText = latestPayment
    ? latestPayment.settlement_mode
      ? `${formatStatusLabel(latestPayment.settlement_mode)}${latestPayment.provider && latestPayment.settlement_mode !== "direct_upi" ? ` (${formatStatusLabel(latestPayment.provider)})` : ""}`
      : latestPayment.provider
      ? formatStatusLabel(latestPayment.provider)
      : null
    : null;
  const showPaymentRow = Boolean(latestPayment || (activeAppointment.payment_status && activeAppointment.payment_status !== "unpaid"));

  const tabs: Array<{ id: DrawerTab; label: string; icon: React.ReactNode }> = [
    { id: "details", label: "Details", icon: <ClipboardList className="size-3.5" aria-hidden="true" /> },
    {
      id: "vault",
      label: vaultDocs.length > 0 ? `Health Vault (${vaultDocs.length})` : "Health Vault",
      icon: <FolderArchive className="size-3.5" aria-hidden="true" />,
    },
    { id: "whatsapp", label: "Doctor Chat", icon: <MessageSquare className="size-3.5" aria-hidden="true" /> },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveTab(tabs[(idx + 1) % tabs.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveTab(tabs[(idx - 1 + tabs.length) % tabs.length].id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-60 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      role="presentation"
      onClick={() => setActiveAppointment(null)}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-appointment-drawer="true"
        className="flex h-full w-full max-w-xl flex-col bg-white p-5 sm:p-6 shadow-2xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Patient Record
            </span>
            <h2 id={titleId} className="mt-1 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
              <span className="truncate">{activeAppointment.customer_name}</span>
              <span className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-semibold ${statusPillClass(status)}`}>
                {formatStatusLabel(status)}
              </span>
            </h2>
            {formattedPhone && (
              <p className="mt-1 font-mono text-xs text-slate-600">{formattedPhone}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveAppointment(null)}
            aria-label="Close patient record"
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        {/* Accessible Tab Bar */}
        <div
          role="tablist"
          aria-label="Patient record sections"
          className="my-3 flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
        >
          {tabs.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`appt-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`appt-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition cursor-pointer ${
                  selected
                    ? "border border-slate-200 bg-white text-[#2E37A4] shadow-2xs"
                    : "border border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Appointment Details & Actions */}
        {activeTab === "details" && (
          <div
            id="appt-panel-details"
            role="tabpanel"
            aria-labelledby="appt-tab-details"
            className="flex-1 overflow-y-auto pr-1 pb-24 space-y-4"
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <b className="block text-sm font-bold text-slate-900">
                {longDate(dateKey(new Date(activeAppointment.starts_at)))}
              </b>
              <span className="mt-1 block font-mono text-xs font-medium text-slate-600">
                {timeLabel(new Date(activeAppointment.starts_at))} – {timeLabel(new Date(activeAppointment.ends_at))} IST
              </span>
            </div>

            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-4">
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Status</dt>
                <dd className="font-semibold text-slate-900">{formatStatusLabel(status)}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Service</dt>
                <dd className="font-semibold text-slate-900">{activeAppointment.service?.name || "—"}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Provider</dt>
                <dd className="font-semibold text-slate-900">
                  {activeAppointment.resource?.name ? formatDoctorName(activeAppointment.resource.name) : "—"}
                </dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Location</dt>
                <dd className="font-semibold text-slate-900">{activeAppointment.location?.name || "—"}</dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Contact</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {formattedPhone || activeAppointment.customer_email || "—"}
                </dd>
              </div>
              <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                <dt className="font-medium text-slate-600">Source</dt>
                <dd className="font-semibold text-slate-900">{formatStatusLabel(activeAppointment.source)}</dd>
              </div>
              {showPaymentRow && (
                <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                  <dt className="font-medium text-slate-600">Payment</dt>
                  <dd className="space-y-0.5 font-semibold text-slate-900">
                    <div>
                      <span>{formatStatusLabel(activeAppointment.payment_status)}</span>
                      {latestPayment?.amount_paise ? ` · ₹${Math.round(latestPayment.amount_paise / 100)}` : ""}
                      {paymentModeText ? ` · ${paymentModeText}` : ""}
                    </div>
                    {latestPayment?.upi_utr && (
                      <div className="font-mono text-xs font-normal text-slate-600">UTR: {latestPayment.upi_utr}</div>
                    )}
                  </dd>
                </div>
              )}
              {activeAppointment.notes && (
                <div className="grid grid-cols-[110px_1fr] gap-2 py-3 text-xs">
                  <dt className="font-medium text-slate-600">Notes</dt>
                  <dd className="font-medium text-slate-700 leading-relaxed">{activeAppointment.notes}</dd>
                </div>
              )}
            </dl>

            {/* Primary + Max 2 Neutral Secondary Actions + Portaled More Actions Menu (UI-01 to UI-05) */}
            {canManageLifecycle && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {primaryAction && (
                  <button
                    type="button"
                    onClick={primaryAction.onClick}
                    disabled={primaryAction.disabled}
                    className="inline-flex h-10 flex-1 min-w-[140px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#2E37A4] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#232a82] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {primaryAction.label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab("vault")}
                  className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                >
                  <FolderArchive className="size-3.5" aria-hidden="true" />
                  <span>Health Vault</span>
                </button>

                {activeAppointment.customer_phone && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("whatsapp")}
                    className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                  >
                    <MessageSquare className="size-3.5" aria-hidden="true" />
                    <span>Message Patient</span>
                  </button>
                )}

                <DropdownMenu.Root open={moreMenuOpen} onOpenChange={setMoreMenuOpen}>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={moreMenuOpen}
                      className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                    >
                      <span>More Actions</span>
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={6}
                      className="z-[80] min-w-[210px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                    >
                      {status === "confirmed" && (
                        <DropdownMenu.Item
                          disabled={busy}
                          onSelect={() => setCollectArriveOpen(true)}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                        >
                          <IndianRupee className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>Collect Fee &amp; Arrive</span>
                        </DropdownMenu.Item>
                      )}
                      {status === "confirmed" && onStartConsultation && (
                        <DropdownMenu.Item
                          disabled={busy || startingConsultation}
                          onSelect={() => onStartConsultation(activeAppointment)}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                        >
                          <Stethoscope className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>Start Consultation</span>
                        </DropdownMenu.Item>
                      )}
                      {status === "confirmed" && (
                        <DropdownMenu.Item
                          disabled={busy}
                          onSelect={() => updateStatus(activeAppointment.id, "completed")}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>Complete Visit</span>
                        </DropdownMenu.Item>
                      )}
                      {activeAppointment.customer_phone && (
                        <DropdownMenu.Item
                          onSelect={() => toggleVoicePanel()}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 cursor-pointer"
                        >
                          <PhoneCall className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>{voiceCallOpen ? "Hide AI Call" : "AI Outbound Call"}</span>
                        </DropdownMenu.Item>
                      )}
                      <DropdownMenu.Item
                        disabled={busy}
                        onSelect={() => toggleReschedulePanel()}
                        className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                      >
                        <CalendarClock className="size-3.5 text-slate-500" aria-hidden="true" />
                        <span>{rescheduling ? "Keep Current Time" : "Reschedule"}</span>
                      </DropdownMenu.Item>
                      {substituteResources.length > 0 && (
                        <DropdownMenu.Item
                          disabled={busy}
                          onSelect={() => toggleSubstitutePanel()}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                        >
                          <UserCheck className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>Assign Substitute</span>
                        </DropdownMenu.Item>
                      )}
                      {status === "confirmed" && (
                        <DropdownMenu.Item
                          disabled={busy}
                          onSelect={() => updateStatus(activeAppointment.id, "no_show")}
                          className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-700 outline-none data-[highlighted]:bg-slate-100 data-[disabled]:opacity-50 cursor-pointer"
                        >
                          <UserX className="size-3.5 text-slate-500" aria-hidden="true" />
                          <span>Mark No-Show</span>
                        </DropdownMenu.Item>
                      )}
                      <DropdownMenu.Separator className="my-1 h-px bg-slate-200" />
                      <DropdownMenu.Item
                        disabled={busy}
                        onSelect={() => {
                          setMoreMenuOpen(false);
                          setCancelDialogOpen(true);
                        }}
                        className="flex min-h-[44px] lg:min-h-[36px] items-center gap-2 rounded-lg px-3 text-xs font-semibold text-rose-700 outline-none data-[highlighted]:bg-rose-50 data-[disabled]:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>Cancel Appointment</span>
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </div>
            )}

            {/* AI Outbound Voice Panel */}
            {voiceCallOpen && activeAppointment.customer_phone && (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <PhoneCall className="size-4 text-[#0F766E]" aria-hidden="true" />
                    <span>AI Outbound Call: {activeAppointment.customer_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoiceCallOpen(false)}
                    className="grid size-7 place-items-center rounded-lg text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
                    aria-label="Close voice panel"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>Recipient: <b className="font-mono text-slate-900">{formattedPhone}</b></span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    Workspace Caller ID
                  </span>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-bold uppercase tracking-wider text-slate-600">Call Purpose</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVoiceCallRole("reminder")}
                      className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition cursor-pointer ${
                        voiceCallRole === "reminder"
                          ? "border-[#2E37A4] bg-white text-slate-900 ring-1 ring-[#2E37A4]/30"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100/60"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <CalendarClock className="size-3.5 text-[#0F766E]" aria-hidden="true" />
                        <span>Pre-Visit Reminder</span>
                      </span>
                      <span className="text-xs text-slate-600">
                        Verifies attendance with {doctorName} for {slotTime}.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoiceCallRole("marketing")}
                      className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition cursor-pointer ${
                        voiceCallRole === "marketing"
                          ? "border-[#2E37A4] bg-white text-slate-900 ring-1 ring-[#2E37A4]/30"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100/60"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Stethoscope className="size-3.5 text-[#2E37A4]" aria-hidden="true" />
                        <span>Wellness Checkup</span>
                      </span>
                      <span className="text-xs text-slate-600">
                        Shares checkup packages with booking option.
                      </span>
                    </button>
                  </div>
                </div>

                {voiceCallFeedback && (
                  <div
                    role={voiceCallFeedback.success ? "status" : "alert"}
                    className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                      voiceCallFeedback.success
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {voiceCallFeedback.success ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
                    )}
                    <div className="flex-1">
                      <p>{voiceCallFeedback.text}</p>
                      {voiceCallFeedback.callSid && (
                        <span className="mt-1 block font-mono text-xs text-slate-600">
                          Call SID: {voiceCallFeedback.callSid}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                  <span className="text-xs text-slate-600">Uses your clinic&apos;s authorized DID</span>
                  <button
                    type="button"
                    disabled={voiceCallCalling || !activeAppointment.customer_phone}
                    onClick={async () => {
                      if (!activeAppointment.customer_phone) return;
                      setVoiceCallCalling(true);
                      setVoiceCallFeedback(null);
                      try {
                        const res = await fetch("/api/voice/dial", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            phone: activeAppointment.customer_phone,
                            patient_name: activeAppointment.customer_name,
                            doctor_name: doctorName,
                            appointment_time: slotTime,
                            appointment_id: activeAppointment.id,
                            campaign_type: voiceCallRole,
                            offer_name: voiceCallRole === "marketing" ? "Comprehensive Master Health Checkup" : undefined,
                          }),
                        });

                        const data = await res.json().catch(() => null);
                        if (!res.ok) {
                          setVoiceCallFeedback({
                            success: false,
                            text: data?.error || "Failed to start voice call.",
                          });
                        } else {
                          setVoiceCallFeedback({
                            success: true,
                            text: `Call initiated to ${formattedPhone || activeAppointment.customer_phone}.`,
                            callSid: data?.call_sid,
                          });
                        }
                      } catch {
                        setVoiceCallFeedback({
                          success: false,
                          text: "Network error connecting to Voice AI service.",
                        });
                      } finally {
                        setVoiceCallCalling(false);
                      }
                    }}
                    className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-sky-700 px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {voiceCallCalling ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                        <span>Dialing…</span>
                      </>
                    ) : (
                      <>
                        <PhoneOutgoing className="size-3.5" aria-hidden="true" />
                        <span>Start AI Call</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}

            {/* Reschedule sub-panel */}
            {rescheduling && (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <b className="block text-sm font-bold text-slate-900">Choose a new time</b>
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 14 }, (_, index) => addDays(today, index)).map((key) => {
                    const selected = rescheduleDate === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => { setRescheduleDate(key); setRescheduleSlot(""); }}
                        className={`flex h-14 flex-col items-center justify-center rounded-lg border text-xs transition cursor-pointer ${
                          selected
                            ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className={selected ? "text-indigo-100" : "text-slate-600"}>
                          {new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(new Date(`${key}T12:00:00+05:30`))}
                        </span>
                        <b className="mt-0.5 text-xs">
                          {new Date(`${key}T12:00:00+05:30`).getDate()}
                        </b>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-2">
                  {rescheduleSlots.length ? rescheduleSlots.map((slot) => (
                    <button
                      type="button"
                      key={slot.iso}
                      onClick={() => setRescheduleSlot(slot.iso)}
                      className={`h-9 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                        rescheduleSlot === slot.iso
                          ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {slot.label}
                    </button>
                  )) : <span className="text-xs text-slate-600">No available times on this date.</span>}
                </div>
                <button
                  type="button"
                  onClick={rescheduleAppointment}
                  disabled={!rescheduleSlot || busy}
                  className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#2E37A4] px-4 text-xs font-semibold text-white transition hover:bg-[#232a82] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {busy ? "Checking…" : "Confirm New Time"}
                </button>
              </section>
            )}

            {/* Substitute doctor sub-panel */}
            {substituteOpen && (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div>
                  <b className="block text-sm font-bold text-slate-900">Assign a colleague</b>
                  <p className="mt-0.5 text-xs text-slate-600">Only doctors sharing this booking&apos;s department are shown.</p>
                </div>
                <select
                  aria-label="Substitute doctor"
                  value={substituteResourceId}
                  onChange={(event) => { setSubstituteResourceId(event.target.value); setSubstituteSlot(""); }}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900"
                >
                  {substituteResources.map((item) => (
                    <option key={item.id} value={item.id}>{formatDoctorName(item.name)}</option>
                  ))}
                </select>
                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: 14 }, (_, index) => addDays(today, index)).map((key) => {
                    const selected = substituteDate === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => { setSubstituteDate(key); setSubstituteSlot(""); }}
                        className={`flex h-14 flex-col items-center justify-center rounded-lg border text-xs transition cursor-pointer ${
                          selected
                            ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className={selected ? "text-indigo-100" : "text-slate-600"}>
                          {new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(new Date(`${key}T12:00:00+05:30`))}
                        </span>
                        <b className="mt-0.5 text-xs">
                          {new Date(`${key}T12:00:00+05:30`).getDate()}
                        </b>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-2">
                  {substituteSlots.length ? substituteSlots.map((slot) => (
                    <button
                      type="button"
                      key={slot.iso}
                      onClick={() => setSubstituteSlot(slot.iso)}
                      className={`h-9 rounded-lg border px-3 text-xs font-semibold transition cursor-pointer ${
                        substituteSlot === slot.iso
                          ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {slot.label}
                    </button>
                  )) : <span className="text-xs text-slate-600">No suitable slots on this date.</span>}
                </div>
                <button
                  type="button"
                  onClick={assignSubstitute}
                  disabled={!substituteSlot || busy}
                  className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#2E37A4] px-4 text-xs font-semibold text-white transition hover:bg-[#232a82] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {busy ? "Checking…" : "Confirm Substitute"}
                </button>
              </section>
            )}
          </div>
        )}

        {/* Tab 2: Digital Patient Health Vault */}
        {activeTab === "vault" && (
          <div
            id="appt-panel-vault"
            role="tabpanel"
            aria-labelledby="appt-tab-vault"
            className="flex-1 overflow-y-auto pr-1 pb-24 space-y-4"
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#0F766E] text-white">
                    <FolderArchive className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">Digital Patient Health Vault</h3>
                    <p className="text-xs text-slate-600">Prescriptions, diagnostics, and patient uploads</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchDocuments()}
                  disabled={loadingDocs}
                  className="grid size-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Refresh vault"
                >
                  <RefreshCw className={`size-3.5 ${loadingDocs ? "animate-spin" : ""}`} aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setUploadFeedback(null);
                    setShowUploadModal(true);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2E37A4] px-4 text-xs font-semibold text-white transition hover:bg-[#232a82] cursor-pointer"
                >
                  <FilePlus className="size-3.5" aria-hidden="true" />
                  <span>Upload Record</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendVaultLink}
                  disabled={sendingLink || !activeAppointment.customer_phone}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {sendingLink ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Share2 className="size-3.5" aria-hidden="true" />}
                  <span>Send Link</span>
                </button>
              </div>

              {uploadFeedback && !showUploadModal && (
                <div
                  role={uploadFeedback.success ? "status" : "alert"}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-medium ${
                    uploadFeedback.success
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  {uploadFeedback.success ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0 text-rose-700" aria-hidden="true" />
                  )}
                  <span>{uploadFeedback.text}</span>
                </div>
              )}

              {linkFeedback && (
                <div
                  role={linkFeedback.success ? "status" : "alert"}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-medium ${
                    linkFeedback.success
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  {linkFeedback.success ? (
                    <CheckCircle2 className="size-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0 text-rose-700" aria-hidden="true" />
                  )}
                  <span className="flex-1">{linkFeedback.text}</span>
                  {linkFeedback.url && (
                    <a
                      href={linkFeedback.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#0F766E] hover:underline shrink-0"
                    >
                      <span>Preview</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {showUploadModal && (
              <form onSubmit={handleDocUpload} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Upload className="size-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>Upload Medical Document</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    aria-label="Close upload form"
                    className="grid size-7 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label htmlFor="vault-upload-type" className="mb-1 block text-xs font-semibold text-slate-700">Record Type</label>
                    <select
                      id="vault-upload-type"
                      value={uploadType}
                      onChange={(e) => setUploadType(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                    >
                      <option value="prescription">Prescription / Rx</option>
                      <option value="lab_report">Lab Diagnostic Report</option>
                      <option value="imaging">X-Ray / MRI / Imaging Scan</option>
                      <option value="discharge_summary">Discharge Summary</option>
                      <option value="other">Other Clinical Document</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="vault-upload-title" className="mb-1 block text-xs font-semibold text-slate-700">Custom Title (Optional)</label>
                    <input
                      id="vault-upload-title"
                      type="text"
                      placeholder="e.g. Complete Blood Count (CBC)"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="vault-upload-file" className="mb-1 block text-xs font-semibold text-slate-700">Select File (PDF, JPG, PNG)</label>
                  <input
                    id="vault-upload-file"
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                  />
                </div>

                {uploadFeedback && (
                  <div
                    role={uploadFeedback.success ? "status" : "alert"}
                    className={`rounded-xl border p-2.5 text-xs font-medium ${
                      uploadFeedback.success
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                        : "border-rose-200 bg-rose-50 text-rose-900"
                    }`}
                  >
                    {uploadFeedback.text}
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingDoc || !uploadFile}
                    className="inline-flex h-10 items-center rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingDoc ? "Uploading…" : "Save to Vault"}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Vault Documents ({vaultDocs.length})
              </span>

              {vaultError && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{vaultError}</span>
                </div>
              )}

              {loadingDocs ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-600">
                  <Loader2 className="size-4 animate-spin text-[#0F766E]" aria-hidden="true" />
                  <span>Loading patient health vault…</span>
                </div>
              ) : !vaultError && vaultDocs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
                  <FileText className="mx-auto mb-2 size-7 text-slate-500" aria-hidden="true" />
                  <p className="text-xs font-semibold text-slate-800">No medical documents yet</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Prescriptions, lab reports, and patient uploads appear here.
                  </p>
                </div>
              ) : (
                vaultDocs.map((doc) => {
                  const isPatientUpload = doc.uploaded_by_patient;
                  return (
                    <div
                      key={doc.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                            <FileText className="size-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-slate-900">
                                {doc.title || "Clinical Document"}
                              </span>
                              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                {formatStatusLabel(doc.document_type)}
                              </span>
                              <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                isPatientUpload
                                  ? "border-amber-200 bg-amber-50 text-amber-800"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                              }`}>
                                {isPatientUpload ? "Patient Uploaded" : "Doctor Issued"}
                              </span>
                            </div>
                            <span className="mt-0.5 block text-xs text-slate-600">
                              {formatClinicDateTimeIST(doc.created_at)}
                            </span>
                          </div>
                        </div>

                        {doc.file_url ? (
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            title="Open document"
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            <span>View</span>
                          </a>
                        ) : (
                          <span className="shrink-0 text-xs text-slate-600">Archived</span>
                        )}
                      </div>
                      <LabSummaryCard
                        documentId={doc.id}
                        ocrStatus={doc.ocr_status}
                        summary={doc.parsed_summary}
                        audience="clinician"
                        onAnalyzed={(sum) => {
                          setVaultDocs((prev) =>
                            prev.map((row) =>
                              row.id === doc.id
                                ? {
                                    ...row,
                                    ocr_status: "completed",
                                    parsed_summary: sum,
                                    abnormal_count: sum.lab?.abnormal_count ?? 0,
                                    critical_flag: sum.lab?.critical_flag ?? false,
                                  }
                                : row
                            )
                          );
                        }}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Doctor Clinical Chat */}
        {activeTab === "whatsapp" && (
          <div
            id="appt-panel-whatsapp"
            role="tabpanel"
            aria-labelledby="appt-tab-whatsapp"
            className="flex flex-1 flex-col min-h-[420px] pb-20 lg:pb-0 overflow-hidden rounded-xl border border-slate-200"
          >
            <div className="flex items-center justify-between gap-2 bg-[#075E54] px-4 py-2.5 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="grid size-8 shrink-0 place-items-center rounded-full border border-white/25 bg-emerald-800 text-xs font-bold text-white">
                  {activeAppointment.customer_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-bold leading-tight">{activeAppointment.customer_name}</h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className={`rounded px-1.5 py-0.5 font-semibold ${postVisitWindowOpen ? "bg-emerald-900/60 text-emerald-50" : "bg-amber-900/60 text-amber-50"}`}>
                      {postVisitWindowOpen ? "Post-Visit 24h Open" : "Post-Visit 24h Ended"}
                    </span>
                    <span className="rounded bg-white/15 px-1.5 py-0.5 font-semibold text-white">
                      {whatsappWindowOpen ? "WA 24h Open" : "Care App Only"}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void fetchMessages()}
                disabled={loadingChat}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-white hover:bg-white/15 transition cursor-pointer"
                aria-label="Refresh chat"
              >
                <RefreshCw className={`size-3.5 ${loadingChat ? "animate-spin" : ""}`} aria-hidden="true" />
              </button>
            </div>

            <div
              ref={chatScrollRef}
              className="flex-1 min-h-[260px] overflow-y-auto bg-[#EFEAE2] p-3 pb-6 space-y-2.5"
            >
              {chatError && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-900">
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  <span>{chatError}</span>
                </div>
              )}

              {loadingChat ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-700">
                  <Loader2 className="size-4 animate-spin text-[#075E54]" aria-hidden="true" />
                  <span>Loading conversation…</span>
                </div>
              ) : !chatError && chatMessages.length === 0 ? (
                <div className="mx-auto my-auto max-w-xs rounded-xl border border-slate-200 bg-white p-4 text-center shadow-2xs">
                  <MessageSquare className="mx-auto mb-1.5 size-6 text-[#075E54]" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-900">Direct Doctor-Patient Chat</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Send follow-ups or answer queries. Your personal mobile number stays private.
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isDoctor = msg.direction === "outgoing";
                  const timeStr = new Intl.DateTimeFormat("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true,
                  }).format(new Date(msg.timestamp));

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isDoctor ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${
                          isDoctor
                            ? "rounded-tr-none border border-emerald-200/60 bg-[#D9FDD3] text-slate-900"
                            : "rounded-tl-none border border-slate-200 bg-white text-slate-900"
                        }`}
                      >
                        {(msg.chatScope || msg.senderLabel) && (
                          <div className="mb-1 flex items-center gap-1 text-xs font-bold uppercase tracking-wide">
                            <span className={msg.chatScope === "emergency" ? "text-rose-700" : msg.chatScope === "doctor_direct" ? "text-[#2E37A4]" : "text-slate-600"}>
                              {msg.senderLabel || (msg.chatScope === "emergency" ? "Emergency" : msg.chatScope === "doctor_direct" ? "Doctor Direct" : "Clinic Desk")}
                            </span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

                        {msg.attachmentUrl && (
                          <div className="mt-1.5 border-t border-black/10 pt-1.5">
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline"
                            >
                              <FileText className="size-3" aria-hidden="true" />
                              <span>View Attached {formatStatusLabel(msg.attachmentType, "File")}</span>
                            </a>
                          </div>
                        )}

                        <div className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-600">
                          <span>{timeStr}</span>
                          {isDoctor && (
                            <CheckCheck className="size-3 text-sky-700" aria-hidden="true" />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Draft Presets (populates input instead of auto-sending live WhatsApp messages) */}
            <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-200 bg-slate-100 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => setReplyScope((prev) => (prev === "doctor_direct" ? "clinic_desk" : "doctor_direct"))}
                className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold cursor-pointer ${
                  replyScope === "doctor_direct"
                    ? "border-[#2E37A4] bg-[#2E37A4] text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {replyScope === "doctor_direct" ? "Doctor Direct" : "Clinic Reception"}
              </button>
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-600">Drafts:</span>
              <button
                type="button"
                disabled={sendingDoctorReply}
                onClick={() => applyPresetDraft(`Hello ${activeAppointment.customer_name}, ${doctorName} has issued your prescription. Please check your Digital Health Vault.`)}
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <Pill className="size-3" aria-hidden="true" />
                <span>Rx Issued</span>
              </button>
              <button
                type="button"
                disabled={sendingDoctorReply}
                onClick={() => applyPresetDraft(`Hello ${activeAppointment.customer_name}, please upload your latest diagnostic report or blood test into your Health Vault.`)}
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <FlaskConical className="size-3" aria-hidden="true" />
                <span>Lab Report</span>
              </button>
              <button
                type="button"
                disabled={sendingDoctorReply}
                onClick={() => applyPresetDraft(`Hello ${activeAppointment.customer_name}, please take the prescribed medicines with warm water after meals twice daily.`)}
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                <Stethoscope className="size-3" aria-hidden="true" />
                <span>Dosage Note</span>
              </button>
            </div>

            <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-100 p-2.5">
              <input
                ref={chatInputRef}
                type="text"
                aria-label="Clinical message to patient"
                placeholder="Type clinical instructions or reply…"
                value={doctorReplyText}
                onChange={(e) => setDoctorReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendDoctorReply();
                  }
                }}
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#2E37A4] focus:outline-none focus:ring-2 focus:ring-[#2E37A4]/20"
              />
              <button
                type="button"
                disabled={sendingDoctorReply || !doctorReplyText.trim()}
                onClick={() => void handleSendDoctorReply()}
                aria-label="Send WhatsApp message"
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#075E54] text-white shadow-xs transition hover:bg-[#054c44] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {sendingDoctorReply ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
              </button>
            </div>

            {doctorChatFeedback && (
              <div
                role={doctorChatFeedback.success ? "status" : "alert"}
                className={`border-t p-2.5 text-xs font-medium ${
                  doctorChatFeedback.success
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                {doctorChatFeedback.text}
              </div>
            )}
          </div>
        )}

        {message && (
          <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700" role="status">
            {message}
          </p>
        )}
      </aside>

      {/* Accessible Destructive Confirmation Dialog (UI-04) */}
      <AlertDialog.Root open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[85] bg-slate-950/60 backdrop-blur-[1px]" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[90] w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <AlertDialog.Title className="text-base font-bold text-slate-900">
              Cancel this appointment?
            </AlertDialog.Title>
            <AlertDialog.Description className="text-xs leading-relaxed text-slate-600">
              This will cancel <b className="text-slate-900">{activeAppointment.customer_name}</b>&apos;s visit with{" "}
              <b className="text-slate-900">{doctorName}</b> on{" "}
              <b className="text-slate-900">{longDate(dateKey(new Date(activeAppointment.starts_at)))} at {slotTime}</b>.
              Scheduled reminders will stop and the patient may receive a cancellation notification.
            </AlertDialog.Description>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Keep Appointment
                </button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCancelDialogOpen(false);
                    cancelAppointment(activeAppointment.id);
                  }}
                  className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-xl bg-rose-700 px-4 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? "Cancelling…" : "Yes, Cancel Appointment"}
                </button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <CollectArriveSheet
        open={collectArriveOpen}
        onClose={() => setCollectArriveOpen(false)}
        appointmentId={activeAppointment.id}
        patientLabel={activeAppointment.customer_name || "Patient"}
        feePaise={null}
        paymentStatus={activeAppointment.payment_status || ""}
        onCompleted={(res) => {
          if (!drawerMountedRef.current || lastAppointmentIdRef.current !== res.appointmentId) {
            return;
          }
          if (res.arrivalUpdated || res.paymentRecorded) {
            setActiveAppointment({
              ...activeAppointment,
              status: res.arrivalUpdated ? "arrived" : activeAppointment.status,
              payment_status: res.paymentRecorded ? "paid" : activeAppointment.payment_status,
            });
            router.refresh();
          }
        }}
      />
    </div>
  );
}
