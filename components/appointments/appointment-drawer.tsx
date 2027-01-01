"use client";

import { useState, useEffect, useRef } from "react";
import { compressMedicalImageForUpload } from "@/lib/patient/compress-image";
import { LabSummaryCard } from "@/components/ocr/lab-summary-card";
import type { ParsedDocumentSummary } from "@/lib/ocr/types";
import {
  MessageSquare,
  Send,
  CheckCircle2,
  Loader2,
  ExternalLink,
  PhoneCall,
  PhoneOutgoing,
  FolderArchive,
  FileText,
  Upload,
  RefreshCw,
  CheckCheck,
  FilePlus,
  Share2,
  Eye
} from "lucide-react";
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
  const [activeTab, setActiveTab] = useState<"details" | "vault" | "whatsapp">("details");

  // Quick preset chat & voice AI panels in Overview
  const [, setQuickChatOpen] = useState(false);
  const [, setChatFeedback] = useState<{ success: boolean; text: string; mode?: string } | null>(null);

  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [voiceCallRole, setVoiceCallRole] = useState<"reminder" | "marketing">("reminder");
  const [voiceCallCalling, setVoiceCallCalling] = useState(false);
  const [voiceCallFeedback, setVoiceCallFeedback] = useState<{ success: boolean; text: string; callSid?: string } | null>(null);

  // Health Vault state
  const [vaultDocs, setVaultDocs] = useState<VaultDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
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
  const [replyScope, setReplyScope] = useState<"doctor_direct" | "clinic_desk">("doctor_direct");
  const [postVisitWindowOpen, setPostVisitWindowOpen] = useState(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveAppointment(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setActiveAppointment]);
  const [whatsappWindowOpen, setWhatsappWindowOpen] = useState(false);
  const [doctorReplyText, setDoctorReplyText] = useState("");
  const [sendingDoctorReply, setSendingDoctorReply] = useState(false);
  const [doctorChatFeedback, setDoctorChatFeedback] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  const rawResourceDoc = (activeAppointment.resource?.name || "").trim();
  const doctorName = rawResourceDoc
    ? (rawResourceDoc.startsWith("Dr.") ? rawResourceDoc : `Dr. ${rawResourceDoc}`)
    : "our doctor";
  const slotTime = timeLabel(new Date(activeAppointment.starts_at));

  // Load Vault Documents
  const fetchDocuments = async () => {
    if (!activeAppointment.customer_phone && !activeAppointment.id) return;
    setLoadingDocs(true);
    try {
      const q = new URLSearchParams({
        appointmentId: activeAppointment.id,
        phone: activeAppointment.customer_phone || "",
      });
      const res = await fetch(`/api/patient/documents?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setVaultDocs(data.documents || []);
      }
    } catch (e) {
      console.warn("Failed to load patient documents:", e);
    } finally {
      setLoadingDocs(false);
    }
  };

  // Load Clinical WhatsApp & Care Pass Messages (all scopes: doctor_direct, emergency, clinic_desk)
  const loadMessages = async (silent: boolean) => {
    if (!activeAppointment.customer_phone) return;
    if (!silent) setLoadingChat(true);
    try {
      const q = new URLSearchParams({ phone: activeAppointment.customer_phone, scope: "all" });
      const res = await fetch(`/api/patient/doctor-chat?${q.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages || []);
        setPostVisitWindowOpen(Boolean(data.postVisitWindowOpen));
        setWhatsappWindowOpen(Boolean(data.whatsappWindowOpen));
      }
    } catch (e) {
      console.warn("Failed to load doctor clinical chat:", e);
    } finally {
      if (!silent) setLoadingChat(false);
    }
  };
  const fetchMessages = () => loadMessages(false);

  useEffect(() => {
    const resetTimer = window.setTimeout(() => {
      setVaultDocs([]);
      setChatMessages([]);
      setChatFeedback(null);
      setLinkFeedback(null);
      setDoctorChatFeedback(null);
      setVoiceCallFeedback(null);
      setUploadFeedback(null);
      setDoctorReplyText("");
    }, 0);
    return () => window.clearTimeout(resetTimer);
  }, [activeAppointment.id]);

  useEffect(() => {
    if (activeTab === "vault") {
      const initTimer = window.setTimeout(() => {
        void fetchDocuments();
      }, 0);
      return () => window.clearTimeout(initTimer);
    } else if (activeTab === "whatsapp") {
      const initTimer = window.setTimeout(() => {
        void loadMessages(false);
      }, 0);
      const timer = window.setInterval(() => {
        void loadMessages(true);
      }, 3000);
      return () => {
        window.clearTimeout(initTimer);
        window.clearInterval(timer);
      };
    }
  }, [activeTab, activeAppointment.id]);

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
      const data = await res.json();
      if (!res.ok) {
        setUploadFeedback({ success: false, text: data.error || "Upload failed." });
      } else {
        if (data?.document?.id) {
          void fetch("/api/ocr/analyze-document", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ documentId: data.document.id }),
          }).catch(() => {});
        }
        setUploadFeedback({ success: true, text: "Record uploaded and linked to Patient Vault." });
        setUploadFile(null);
        setUploadTitle("");
        setShowUploadModal(false);
        fetchDocuments();
      }
    } catch (err: any) {
      setUploadFeedback({ success: false, text: err?.message || "Network error uploading file." });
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
      const data = await res.json();
      if (!res.ok) {
        setLinkFeedback({ success: false, text: data.error || "Failed to dispatch link." });
      } else {
        setLinkFeedback({
          success: true,
          text: data.deliveryStatus === "sent"
            ? "Health Vault magic link delivered to patient on WhatsApp!"
            : "Vault link generated and queued for delivery.",
          url: data.portalUrl,
        });
      }
    } catch (err: any) {
      setLinkFeedback({ success: false, text: err?.message || "Network error." });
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
      const data = await res.json();
      if (!res.ok) {
        setDoctorChatFeedback(data.error || "Failed to send message.");
      } else {
        if (!textToSend) setDoctorReplyText("");
        if (!data.whatsappWindowOpen) {
          setDoctorChatFeedback("Delivered live to Patient Care App (WhatsApp 24h session closed; patient gets it in Care Pass).");
        }
        if (data.message) {
          setChatMessages((prev) => [...prev, data.message]);
        } else {
          fetchMessages();
        }
      }
    } catch (err: any) {
      setDoctorChatFeedback(err?.message || "Network error sending reply.");
    } finally {
      setSendingDoctorReply(false);
    }
  };

  return (
    <div className="appointment-drawer-backdrop" role="presentation" onClick={() => setActiveAppointment(null)}>
      <aside className="appointment-drawer !max-w-xl flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Top Header */}
        <header className="border-b border-slate-100 pb-3">
          <div>
            <span className="app-eyebrow">PATIENT RECORD</span>
            <h3 className="flex items-center gap-2">
              <span>{activeAppointment.customer_name}</span>
              {activeAppointment.customer_phone && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                  {activeAppointment.customer_phone}
                </span>
              )}
            </h3>
          </div>
          <button onClick={() => setActiveAppointment(null)} aria-label="Close details">×</button>
        </header>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl my-2 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "details"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>📋 Details</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("vault")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "vault"
                ? "bg-white text-emerald-800 shadow-xs border border-emerald-200/50"
                : "text-slate-600 hover:text-emerald-700"
            }`}
          >
            <FolderArchive className="size-3.5 text-emerald-600" />
            <span>Health Vault</span>
            {vaultDocs.length > 0 && (
              <span className="size-4 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center font-bold">
                {vaultDocs.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("whatsapp")}
            className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === "whatsapp"
                ? "bg-[#075E54] text-white shadow-xs"
                : "text-slate-600 hover:text-[#075E54]"
            }`}
          >
            <MessageSquare className="size-3.5" />
            <span>Doctor Chat</span>
          </button>
        </div>

        {/* Tab 1: Appointment Details & Actions */}
        {activeTab === "details" && (
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="appointment-detail-time">
              <b>{longDate(dateKey(new Date(activeAppointment.starts_at)))}</b>
              <span>{timeLabel(new Date(activeAppointment.starts_at))}–{timeLabel(new Date(activeAppointment.ends_at))}</span>
            </div>
            <dl>
              <div><dt>Status</dt><dd>{activeAppointment.status.replaceAll("_", " ")}</dd></div>
              <div><dt>Service</dt><dd>{activeAppointment.service?.name}</dd></div>
              <div><dt>Provider</dt><dd>{activeAppointment.resource?.name}</dd></div>
              <div><dt>Location</dt><dd>{activeAppointment.location?.name}</dd></div>
              <div>
                <dt>Contact</dt>
                <dd className="flex items-center justify-between gap-2">
                  <span>{activeAppointment.customer_phone || activeAppointment.customer_email || "Not supplied"}</span>
                  {activeAppointment.customer_phone && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceCallOpen(true);
                          setVoiceCallFeedback(null);
                          setQuickChatOpen(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 font-bold text-xs transition-colors cursor-pointer border border-sky-300"
                        title="Initiate AI Voice Call"
                      >
                        <PhoneOutgoing className="size-3 text-sky-600" />
                        <span>AI Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("whatsapp")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#075e54] font-bold text-xs transition-colors cursor-pointer border border-[#25D366]/30"
                        title="Open WhatsApp Clinical Chat"
                      >
                        <MessageSquare className="size-3" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  )}
                </dd>
              </div>
              <div><dt>Source</dt><dd>{activeAppointment.source}</dd></div>
              {(() => {
                const latestPayment = Array.isArray(activeAppointment.payment) ? activeAppointment.payment[0] : null;
                const modeLabel =
                  latestPayment?.settlement_mode === "direct_upi"
                    ? "Direct Clinic UPI"
                    : latestPayment?.settlement_mode === "direct_byo"
                      ? `Direct Clinic (${latestPayment.provider ?? "Gateway"})`
                      : latestPayment?.settlement_mode === "platform_split"
                        ? `Synthycon Split (${latestPayment.provider ?? "Gateway"})`
                        : latestPayment?.provider ?? activeAppointment.payment_status;
                if (!latestPayment && activeAppointment.payment_status === "unpaid") return null;
                return (
                  <div>
                    <dt>Payment</dt>
                    <dd className="space-y-0.5">
                      <div>
                        <span className="font-semibold capitalize">{activeAppointment.payment_status}</span>
                        {latestPayment?.amount_paise ? ` · ₹${Math.round(latestPayment.amount_paise / 100)}` : ""}
                        {modeLabel ? ` · ${modeLabel}` : ""}
                      </div>
                      {latestPayment?.upi_utr && (
                        <div className="font-mono text-xs text-slate-600">UTR: {latestPayment.upi_utr}</div>
                      )}
                    </dd>
                  </div>
                );
              })()}
              {activeAppointment.notes && <div><dt>Notes</dt><dd>{activeAppointment.notes}</dd></div>}
            </dl>

            {(activeStatuses.includes(activeAppointment.status) || activeAppointment.status === "rescheduling_required") && (
              <>
                <div className="lifecycle-actions">
                  {activeAppointment.status === "pending" && <button onClick={() => updateStatus(activeAppointment.id, "confirmed")} disabled={busy}>Confirm</button>}
                  {activeAppointment.status === "confirmed" && <button onClick={() => updateStatus(activeAppointment.id, "arrived")} disabled={busy}>Mark arrived</button>}
                  {["confirmed", "arrived", "in_consultation"].includes(activeAppointment.status) && onStartConsultation && (
                    <button
                      type="button"
                      onClick={() => onStartConsultation(activeAppointment)}
                      disabled={busy || startingConsultation}
                      className="!bg-[#2E37A4] !text-white !border-[#2E37A4] hover:!bg-[#232a82]"
                    >
                      {startingConsultation ? "Opening Consultation…" : "Start Consultation"}
                    </button>
                  )}
                  {["confirmed", "arrived", "in_consultation"].includes(activeAppointment.status) && <button onClick={() => updateStatus(activeAppointment.id, "completed")} disabled={busy}>Complete & document</button>}
                  {["confirmed"].includes(activeAppointment.status) && <button onClick={() => updateStatus(activeAppointment.id, "no_show")} disabled={busy}>Mark no-show</button>}
                </div>
                <div className="drawer-actions !grid !grid-cols-2 !gap-2 !overflow-visible !pb-16">
                  {activeAppointment.customer_phone && (
                    <>
                      <button
                        type="button"
                        className="secondary-button !w-full !border-sky-500/50 !bg-sky-50 !text-sky-800 hover:!bg-sky-100 flex items-center justify-center gap-1.5 font-bold !whitespace-normal !text-center"
                        onClick={() => {
                          setVoiceCallOpen(!voiceCallOpen);
                          setVoiceCallFeedback(null);
                        }}
                      >
                        <PhoneCall className="size-3.5 shrink-0 text-sky-600" />
                        <span>AI Outbound Call</span>
                      </button>
                      <button
                        type="button"
                        className="secondary-button !w-full !border-emerald-500/50 !bg-emerald-50 !text-emerald-800 hover:!bg-emerald-100 flex items-center justify-center gap-1.5 font-bold !whitespace-normal !text-center"
                        onClick={() => setActiveTab("vault")}
                      >
                        <FolderArchive className="size-3.5 shrink-0 text-emerald-600" />
                        <span>View Health Vault</span>
                      </button>
                    </>
                  )}
                  <button className="secondary-button !w-full !whitespace-normal !text-center" onClick={() => setRescheduling(!rescheduling)}>{rescheduling ? "Keep current time" : "Reschedule"}</button>
                  {substituteResources.length > 0 && <button className="secondary-button !w-full !whitespace-normal !text-center" onClick={() => { setSubstituteOpen(!substituteOpen); setSubstituteResourceId(substituteResources[0]?.id ?? ""); setSubstituteDate(dateKey(new Date(activeAppointment.starts_at))); setSubstituteSlot("") }}>Offer substitute doctor</button>}
                  <button className="danger-button !w-full !col-span-2 !whitespace-normal !text-center" onClick={() => cancelAppointment(activeAppointment.id)} disabled={busy}>Cancel appointment</button>
                </div>
              </>
            )}

            {/* AI Outbound Voice Panel */}
            {voiceCallOpen && activeAppointment.customer_phone && (
              <section className="mt-4 rounded-2xl border border-sky-300 bg-[linear-gradient(180deg,#f0f9ff,#ffffff)] p-4 shadow-sm">
                <div className="flex items-center justify-between pb-2 border-b border-sky-100">
                  <div className="flex items-center gap-2 text-sky-950 font-bold text-xs">
                    <PhoneCall className="size-4 text-sky-600" />
                    <span>AI Outbound Telephony: {activeAppointment.customer_name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoiceCallOpen(false)}
                    className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
                    aria-label="Close voice panel"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-2.5 text-xs text-slate-600 flex items-center justify-between">
                  <span>Recipient: <b>{activeAppointment.customer_phone}</b></span>
                  <span className="text-xs text-sky-700 bg-sky-100/60 px-2 py-0.5 rounded-full border border-sky-200">
                    Caller DID: 08047283676
                  </span>
                </div>

                <div className="mt-3 space-y-1.5">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Call Campaign & Persona:</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVoiceCallRole("reminder")}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-0.5 ${voiceCallRole === "reminder" ? "border-sky-500 bg-white ring-2 ring-sky-500/20 text-sky-950 shadow-sm" : "border-slate-200 bg-white/70 text-slate-600 hover:bg-white"}`}
                    >
                      <span className="text-xs font-bold flex items-center gap-1">
                        <span>⏰ Pre-Visit Reminder</span>
                      </span>
                      <span className="text-xs text-slate-500 line-clamp-2">
                        Maya AI verifies attendance with {doctorName} for {slotTime}. Confirms or frees slot.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoiceCallRole("marketing")}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col gap-0.5 ${voiceCallRole === "marketing" ? "border-sky-500 bg-white ring-2 ring-sky-500/20 text-sky-950 shadow-sm" : "border-slate-200 bg-white/70 text-slate-600 hover:bg-white"}`}
                    >
                      <span className="text-xs font-bold flex items-center gap-1">
                        <span>🌟 Health Wellness Promo</span>
                      </span>
                      <span className="text-xs text-slate-500 line-clamp-2">
                        Maya AI pitches checkup packages & wellness tests with instant booking.
                      </span>
                    </button>
                  </div>
                </div>

                {voiceCallFeedback && (
                  <div className={`mt-3 p-2.5 rounded-xl text-xs font-medium flex items-start gap-2 ${voiceCallFeedback.success ? "bg-emerald-50 border border-emerald-200 text-emerald-900" : "bg-amber-50 border border-amber-200 text-amber-900"}`}>
                    {voiceCallFeedback.success ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
                    ) : (
                      <span className="text-amber-600 font-bold shrink-0">ℹ️</span>
                    )}
                    <div className="flex-1">
                      <p>{voiceCallFeedback.text}</p>
                      {voiceCallFeedback.callSid && (
                        <span className="text-xs font-mono text-slate-500 block mt-1">
                          Call SID: {voiceCallFeedback.callSid}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-3.5 flex items-center justify-between gap-2 pt-2 border-t border-sky-100">
                  <span className="text-xs text-slate-400">
                    PSTN/SIP Telecom • Ultra-low latency (&lt;500ms)
                  </span>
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
                            caller_id: "08047283676",
                          }),
                        });

                        const data = await res.json();
                        if (!res.ok) {
                          setVoiceCallFeedback({
                            success: false,
                            text: data.error || "Failed to trigger voice call.",
                          });
                        } else {
                          setVoiceCallFeedback({
                            success: true,
                            text: `Call initiated! Maya AI is dialing ${activeAppointment.customer_phone}.`,
                            callSid: data.call_sid,
                          });
                        }
                      } catch {
                        setVoiceCallFeedback({
                          success: false,
                          text: "Network error connecting to Voice AI cluster.",
                        });
                      } finally {
                        setVoiceCallCalling(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    {voiceCallCalling ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" />
                        <span>Dialing Carrier...</span>
                      </>
                    ) : (
                      <>
                        <PhoneOutgoing className="size-3.5" />
                        <span>Dial Patient with Maya AI</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}

            {/* Reschedule and substitute sub-panels */}
            {rescheduling && (
              <section className="reschedule-panel">
                <b>Choose a new time</b>
                <div className="reschedule-dates">
                  {Array.from({ length: 14 }, (_, index) => addDays(today, index)).map((key) => (
                    <button className={rescheduleDate === key ? "selected" : ""} onClick={() => { setRescheduleDate(key); setRescheduleSlot(""); }} key={key}>
                      <span>{new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(new Date(`${key}T00:00:00+05:30`))}</span>
                      <b>{new Date(`${key}T00:00:00+05:30`).getDate()}</b>
                    </button>
                  ))}
                </div>
                <div className="reschedule-slots">
                  {rescheduleSlots.length ? rescheduleSlots.map((slot) => (
                    <button className={rescheduleSlot === slot.iso ? "selected" : ""} onClick={() => setRescheduleSlot(slot.iso)} key={slot.iso}>{slot.label}</button>
                  )) : <span>No available times on this date.</span>}
                </div>
                <button className="primary-button" onClick={rescheduleAppointment} disabled={!rescheduleSlot || busy}>{busy ? "Checking…" : "Confirm new time"}</button>
              </section>
            )}

            {substituteOpen && (
              <section className="reschedule-panel">
                <b>Offer a suitable colleague</b>
                <p>Only doctors sharing this booking&apos;s department are shown.</p>
                <select value={substituteResourceId} onChange={event => { setSubstituteResourceId(event.target.value); setSubstituteSlot("") }}>
                  {substituteResources.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <div className="reschedule-dates">
                  {Array.from({ length: 14 }, (_, index) => addDays(today, index)).map((key) => (
                    <button className={substituteDate === key ? "selected" : ""} onClick={() => { setSubstituteDate(key); setSubstituteSlot(""); }} key={key}>
                      <span>{new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(new Date(`${key}T00:00:00+05:30`))}</span>
                      <b>{new Date(`${key}T00:00:00+05:30`).getDate()}</b>
                    </button>
                  ))}
                </div>
                <div className="reschedule-slots">
                  {substituteSlots.length ? substituteSlots.map((slot) => (
                    <button className={substituteSlot === slot.iso ? "selected" : ""} onClick={() => setSubstituteSlot(slot.iso)} key={slot.iso}>{slot.label}</button>
                  )) : <span>No suitable slots on this date.</span>}
                </div>
                <button className="primary-button" onClick={assignSubstitute} disabled={!substituteSlot || busy}>{busy ? "Checking…" : "Confirm substitute doctor"}</button>
              </section>
            )}
          </div>
        )}

        {/* Tab 2: Digital Patient Health Vault (Records, Scans, Uploads) */}
        {activeTab === "vault" && (
          <div className="flex-1 overflow-y-auto pr-1 space-y-4">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200/80 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <FolderArchive className="size-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-emerald-950">Digital Patient Health Vault</h4>
                    <p className="text-xs text-emerald-800">Unified prescriptions, diagnostics, and patient-uploaded records</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fetchDocuments}
                  disabled={loadingDocs}
                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition-colors"
                  title="Refresh vault"
                >
                  <RefreshCw className={`size-3.5 ${loadingDocs ? "animate-spin" : ""}`} />
                </button>
              </div>

              {/* Action Bar */}
              <div className="mt-3 flex items-center gap-2 pt-2 border-t border-emerald-200/50">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <FilePlus className="size-3.5" />
                  <span>Upload Record</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendVaultLink}
                  disabled={sendingLink || !activeAppointment.customer_phone}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {sendingLink ? <Loader2 className="size-3.5 animate-spin" /> : <Share2 className="size-3.5 text-emerald-600" />}
                  <span>Send Link on WhatsApp</span>
                </button>
              </div>

              {linkFeedback && (
                <div className={`mt-2 p-2 rounded-xl text-xs font-medium flex items-center gap-2 ${linkFeedback.success ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>
                  <CheckCircle2 className="size-3.5 shrink-0" />
                  <span className="flex-1">{linkFeedback.text}</span>
                  {linkFeedback.url && (
                    <a
                      href={linkFeedback.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-bold hover:underline flex items-center gap-0.5 shrink-0"
                    >
                      <span>Preview</span>
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Document Upload Form Modal/Drawer */}
            {showUploadModal && (
              <form onSubmit={handleDocUpload} className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Upload className="size-3.5 text-emerald-600" />
                    <span>Upload Medical Document to Patient Vault</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Record Type</label>
                    <select
                      value={uploadType}
                      onChange={(e) => setUploadType(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 bg-white text-xs"
                    >
                      <option value="prescription">Prescription / Rx</option>
                      <option value="lab_report">Lab Diagnostic Report</option>
                      <option value="imaging">X-Ray / MRI / Imaging Scan</option>
                      <option value="discharge_summary">Discharge Summary</option>
                      <option value="other">Other Clinical Document</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Custom Title (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Complete Blood Count (CBC)"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      className="w-full p-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">Select File (PDF, JPG, PNG)</label>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100"
                  />
                </div>

                {uploadFeedback && (
                  <div className={`p-2 rounded-xl text-xs font-medium ${uploadFeedback.success ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
                    {uploadFeedback.text}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowUploadModal(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-600 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingDoc || !uploadFile}
                    className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    {uploadingDoc ? "Uploading..." : "Save to Vault"}
                  </button>
                </div>
              </form>
            )}

            {/* Document Listing */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Vault Documents ({vaultDocs.length})
              </span>

              {loadingDocs ? (
                <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <Loader2 className="size-4 animate-spin text-emerald-600" />
                  <span>Loading patient health vault...</span>
                </div>
              ) : vaultDocs.length === 0 ? (
                <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                  <FileText className="size-8 mx-auto text-slate-300 mb-1.5" />
                  <p className="text-xs font-semibold text-slate-700">No medical documents yet</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    When the patient uploads lab reports via their PWA or WhatsApp, or when you attach prescriptions, they will be safely stored here.
                  </p>
                </div>
              ) : (
                vaultDocs.map((doc) => {
                  const isPatientUpload = doc.uploaded_by_patient;
                  const typeLabel = doc.document_type.replace(/_/g, " ");

                  return (
                    <div
                      key={doc.id}
                      className="p-3 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-emerald-300 transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`size-9 rounded-xl flex items-center justify-center shrink-0 ${
                            doc.document_type === "prescription"
                              ? "bg-emerald-50 text-emerald-700"
                              : doc.document_type === "lab_report"
                              ? "bg-sky-50 text-sky-700"
                              : "bg-purple-50 text-purple-700"
                          }`}>
                            <FileText className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {doc.title || "Clinical Document"}
                              </span>
                              <span className="text-xs uppercase px-1.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700">
                                {typeLabel}
                              </span>
                              {isPatientUpload ? (
                                <span className="text-xs px-1.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Patient Uploaded
                                </span>
                              ) : (
                                <span className="text-xs px-1.5 py-0.5 rounded-full font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Doctor Issued
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-400 block mt-0.5">
                              {new Date(doc.created_at).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                        </div>

                        {doc.file_url ? (
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1 shrink-0"
                            title="Open document"
                          >
                            <Eye className="size-3.5" />
                            <span>View</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400 shrink-0">Archived</span>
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

        {/* Tab 3: Authentic Doctor WhatsApp Clinical Chat */}
        {activeTab === "whatsapp" && (
          <div className="flex-1 flex flex-col min-h-[480px] rounded-2xl overflow-hidden border border-[#075E54]/30 shadow-sm">
            {/* WhatsApp Top Green Bar */}
            <div className="bg-[#075E54] px-4 py-2.5 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-full bg-emerald-700 text-white font-bold text-xs flex items-center justify-center border border-white/20 shrink-0">
                  {activeAppointment.customer_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold leading-tight truncate">{activeAppointment.customer_name}</h4>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${postVisitWindowOpen ? "bg-emerald-400/20 text-emerald-100" : "bg-amber-400/20 text-amber-100"}`}>
                      {postVisitWindowOpen ? "Post-Visit 24h Open" : "Post-Visit 24h Ended"}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${whatsappWindowOpen ? "bg-sky-400/20 text-sky-100" : "bg-white/10 text-white/80"}`}>
                      {whatsappWindowOpen ? "WA 24h Open" : "Care App Only"}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchMessages}
                disabled={loadingChat}
                className="p-1 rounded-lg hover:bg-white/10 text-white/90 transition-colors shrink-0"
                title="Refresh chat"
              >
                <RefreshCw className={`size-3.5 ${loadingChat ? "animate-spin" : ""}`} />
              </button>
            </div>

            {/* WhatsApp Doodle Wallpaper Chat Area */}
            <div
              ref={chatScrollRef}
              className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-[#EFEAE2] min-h-[300px]"
            >
              {loadingChat ? (
                <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="size-4 animate-spin text-[#075E54]" />
                  <span>Loading WhatsApp conversation...</span>
                </div>
              ) : chatMessages.length === 0 ? (
                <div className="p-4 my-auto text-center rounded-2xl bg-white/70 max-w-xs mx-auto border border-emerald-100 shadow-2xs">
                  <MessageSquare className="size-6 mx-auto text-[#075E54] mb-1.5" />
                  <p className="text-xs font-bold text-slate-800">Direct Doctor-Patient Chat</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Send an urgent follow-up, answer patient queries, or give clinical instructions. Your personal mobile number stays 100% private.
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isDoctor = msg.direction === "outgoing";
                  const timeStr = new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isDoctor ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${
                          isDoctor
                            ? "bg-[#D9FDD3] text-slate-900 rounded-tr-none border border-emerald-200/40"
                            : "bg-white text-slate-900 rounded-tl-none border border-slate-200/50"
                        }`}
                      >
                        {(msg.chatScope || msg.senderLabel) && (
                          <div className="mb-1 flex items-center gap-1 text-xs font-bold uppercase tracking-wide">
                            <span className={msg.chatScope === "emergency" ? "text-rose-700" : msg.chatScope === "doctor_direct" ? "text-[#2E37A4]" : "text-slate-500"}>
                              {msg.senderLabel || (msg.chatScope === "emergency" ? "🚨 Emergency" : msg.chatScope === "doctor_direct" ? "Doctor Direct" : "Clinic Desk")}
                            </span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

                        {msg.attachmentUrl && (
                          <div className="mt-1.5 pt-1.5 border-t border-black/10">
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-800 hover:underline flex items-center gap-1 font-bold text-xs"
                            >
                              <FileText className="size-3" />
                              <span>View Attached {msg.attachmentType || "File"}</span>
                            </a>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-1 mt-1 text-xs text-slate-500">
                          <span>{timeStr}</span>
                          {isDoctor && (
                            <CheckCheck className="size-3 text-sky-500" />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Clinical Presets + Scope Toggle */}
            <div className="px-3 py-1.5 bg-[#F0F2F5] border-t border-slate-200/80 flex items-center gap-1.5 overflow-x-auto text-xs">
              <button
                type="button"
                onClick={() => setReplyScope((prev) => (prev === "doctor_direct" ? "clinic_desk" : "doctor_direct"))}
                className={`px-2 py-0.5 rounded-full font-bold whitespace-nowrap cursor-pointer border text-xs shrink-0 ${
                  replyScope === "doctor_direct"
                    ? "bg-[#2E37A4] text-white border-[#2E37A4]"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
                title="Switch which channel receives your reply"
              >
                {replyScope === "doctor_direct" ? "Sending as: Doctor Direct" : "Sending as: Clinic Reception"}
              </button>
              <span className="text-xs font-bold text-slate-500 shrink-0 uppercase tracking-wider">Presets:</span>
              <button
                type="button"
                onClick={() => handleSendDoctorReply(`Hello ${activeAppointment.customer_name}, ${doctorName} has issued your prescription. Please check your Digital Health Vault.`)}
                className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap cursor-pointer transition text-xs"
              >
                💊 Prescription Issued
              </button>
              <button
                type="button"
                onClick={() => handleSendDoctorReply(`Hello ${activeAppointment.customer_name}, please upload your latest diagnostic report or blood test into your Health Vault.`)}
                className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap cursor-pointer transition text-xs"
              >
                🧪 Request Lab Report
              </button>
              <button
                type="button"
                onClick={() => handleSendDoctorReply(`Hello ${activeAppointment.customer_name}, please take the prescribed medicines with warm water after meals twice daily.`)}
                className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 whitespace-nowrap cursor-pointer transition text-xs"
              >
                🩺 Dosage Instructions
              </button>
            </div>

            {/* Input & Send Bar */}
            <div className="p-2.5 bg-[#F0F2F5] border-t border-slate-200 flex items-center gap-2">
              <input
                type="text"
                placeholder="Type clinical instructions or reply..."
                value={doctorReplyText}
                onChange={(e) => setDoctorReplyText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendDoctorReply();
                  }
                }}
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="button"
                disabled={sendingDoctorReply || !doctorReplyText.trim()}
                onClick={() => handleSendDoctorReply()}
                className="size-9 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                title="Send WhatsApp message"
              >
                {sendingDoctorReply ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </button>
            </div>

            {doctorChatFeedback && (
              <div className="p-2 bg-rose-50 text-rose-800 text-xs font-medium border-t border-rose-200">
                {doctorChatFeedback}
              </div>
            )}
          </div>
        )}

        {message && <p className="form-message mt-2" role="status">{message}</p>}
      </aside>
    </div>
  );
}
