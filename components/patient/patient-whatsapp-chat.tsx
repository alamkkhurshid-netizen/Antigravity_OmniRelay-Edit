"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Info,
  Loader2,
  Lock,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";

export type PatientChatMessage = {
  id: string;
  direction: "incoming" | "outgoing";
  text: string;
  senderLabel?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  timestamp: string;
  status?: string;
};

export type PatientChatContext = {
  appointment_id?: string | null;
  network_doctor_id?: string | null;
  doctor_name?: string;
  doctor_code?: string | null;
  is_within_free_window?: boolean;
  free_window_expires_at?: string | null;
  emergency_remaining?: number;
};

export type PatientChatScope = "doctor_direct" | "clinic_desk" | "emergency";

type Props = {
  doctorName: string;
  businessName: string;
  patientName: string;
  messages: PatientChatMessage[];
  chatDraft: string;
  onChatDraftChange: (val: string) => void;
  onSendMessage: (e: React.FormEvent) => void;
  onQuickSendText?: (text: string) => void;
  chatSending: boolean;
  chatLoading: boolean;
  chatScope: PatientChatScope;
  onChangeScope: (scope: PatientChatScope) => void;
  selectedChatOrgId: string;
  onSelectChatOrgId: (orgId: string) => void;
  availableClinics: Array<{ id: string; name: string }>;
  chatError: string;
  chatContext: PatientChatContext | null;
  onOpenUploadModal: () => void;
  onOpenBookingsTab?: () => void;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
};

const DOODLE_WALLPAPER_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180" fill="none" stroke="#8C7E6A" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity="0.16">
    <path d="M24 30c0-6 5-11 11-11s11 5 11 11-11 17-11 17-11-11-11-17z"/>
    <circle cx="35" cy="29" r="3"/>
    <rect x="92" y="18" width="28" height="22" rx="7"/>
    <path d="M98 40l-4 7 9-4"/>
    <path d="M148 34h16M156 26v16"/>
    <circle cx="42" cy="96" r="11"/>
    <path d="M36 96l4 4 8-8"/>
    <path d="M104 86c5-5 14-5 19 0 4 4 4 11 0 15l-9.5 9.5L104 101c-4-4-4-11 0-15z"/>
    <rect x="20" y="142" width="26" height="18" rx="6"/>
    <path d="M25 149h16M25 154h10"/>
    <circle cx="96" cy="146" r="10"/>
    <path d="M96 141v5l3 3"/>
    <path d="M144 134l14 14m-14 0l14-14" opacity="0.65"/>
  </svg>`
);

function formatMsgTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function formatDayLabel(iso: string) {
  try {
    const d = new Date(iso);
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
    const todayKey = fmt.format(new Date());
    const yestKey = fmt.format(new Date(Date.now() - 86400 * 1000));
    const msgKey = fmt.format(d);
    if (msgKey === todayKey) return "Today";
    if (msgKey === yestKey) return "Yesterday";
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    }).format(d);
  } catch {
    return "Today";
  }
}

function WhatsAppDoubleTick({ status }: { status?: string }) {
  if (status === "sending") {
    return <Clock className="size-3 text-[#00000066] inline-block shrink-0" />;
  }
  if (status === "failed") {
    return <AlertTriangle className="size-3 text-rose-600 inline-block shrink-0" />;
  }
  const color = status === "delivered" || status === "read" ? "#34B7F1" : "#667781";
  return (
    <svg
      width="16"
      height="11"
      viewBox="0 0 16 11"
      fill="none"
      aria-label={status || "read"}
      className="inline-block shrink-0"
    >
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273zm3.621 0a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.2-1.134-.635.784 1.491 1.492a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.337-.273z"
        fill={color}
      />
    </svg>
  );
}

function BubbleTail({ side }: { side: "right" | "left" }) {
  if (side === "right") {
    return (
      <svg
        width="10"
        height="16"
        viewBox="0 0 10 16"
        className="absolute -right-[7px] bottom-0 pointer-events-none"
        aria-hidden="true"
      >
        <path d="M0 0 C1 8 4 12 10 15 L0 15 Z" fill="#D0FECF" />
      </svg>
    );
  }
  return (
    <svg
      width="10"
      height="16"
      viewBox="0 0 10 16"
      className="absolute -left-[7px] bottom-0 pointer-events-none"
      aria-hidden="true"
    >
      <path d="M10 0 C9 8 6 12 0 15 L10 15 Z" fill="#FFFFFF" />
    </svg>
  );
}

const QUICK_PROMPTS = [
  "Share dose timing question",
  "Attached my lab report",
  "Request follow-up slot",
];

export function PatientWhatsappChat({
  doctorName,
  businessName,
  patientName,
  messages,
  chatDraft,
  onChatDraftChange,
  onSendMessage,
  onQuickSendText,
  chatSending,
  chatLoading,
  chatScope,
  onChangeScope,
  selectedChatOrgId,
  onSelectChatOrgId,
  availableClinics,
  chatError,
  chatContext,
  onOpenUploadModal,
  onOpenBookingsTab,
  chatEndRef,
}: Props) {
  // Two-screen WhatsApp Flow matching Figma 1:5590 (Chats list) <-> 1:5745 (Messages thread)
  const [viewMode, setViewMode] = useState<"list" | "thread">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterChip, setFilterChip] = useState<"all" | "unread" | "doctor" | "desk" | "emergency">("all");
  const [contactInfoOpen, setContactInfoOpen] = useState(false);

  const resolvedDoctorName = (chatContext?.doctor_name || doctorName || "Attending Doctor").replace(/^Dr\.\s*/i, "");
  const freeWindowActive = chatContext?.is_within_free_window !== false;
  const emergencyRemaining = chatContext?.emergency_remaining ?? 3;
  const lastMsg = messages[messages.length - 1] ?? null;

  const groupedMessages = useMemo(() => {
    const groups: Array<{ dateLabel: string; items: PatientChatMessage[] }> = [];
    for (const msg of messages) {
      const label = formatDayLabel(msg.timestamp);
      const prev = groups[groups.length - 1];
      if (!prev || prev.dateLabel !== label) {
        groups.push({ dateLabel: label, items: [msg] });
      } else {
        prev.items.push(msg);
      }
    }
    return groups;
  }, [messages]);

  // Channels shown in the Figma Chat List screen (node 1:5590)
  const channels = useMemo(() => {
    const list = [
      {
        scope: "doctor_direct" as PatientChatScope,
        filterType: "doctor" as const,
        title: `Dr. ${resolvedDoctorName}`,
        badge: chatContext?.doctor_code || (freeWindowActive ? "24h Free" : "Ended"),
        preview:
          chatScope === "doctor_direct" && lastMsg
            ? lastMsg.text
            : freeWindowActive
              ? "24h free post-visit consultation active"
              : "24h window ended · Switch to Clinic Desk",
        time:
          chatScope === "doctor_direct" && lastMsg
            ? formatMsgTime(lastMsg.timestamp)
            : freeWindowActive
              ? "Live"
              : "Archive",
        unread: freeWindowActive ? 1 : 0,
        pinned: true,
        ringColor: freeWindowActive ? "#1DAB61" : "#94A3B8",
        avatarBg: "bg-[#E7F8EE] text-[#15603E]",
        icon: "doctor" as const,
        isPatientLast: chatScope === "doctor_direct" && lastMsg?.direction === "incoming",
      },
      {
        scope: "clinic_desk" as PatientChatScope,
        filterType: "desk" as const,
        title: `${businessName} · Reception`,
        badge: "Always Free",
        preview:
          chatScope === "clinic_desk" && lastMsg
            ? lastMsg.text
            : "Appointments, billing receipts & lab coordination",
        time: chatScope === "clinic_desk" && lastMsg ? formatMsgTime(lastMsg.timestamp) : "24×7",
        unread: 0,
        pinned: false,
        ringColor: "#087FB9",
        avatarBg: "bg-[#E6F4FA] text-[#087FB9]",
        icon: "desk" as const,
        isPatientLast: chatScope === "clinic_desk" && lastMsg?.direction === "incoming",
      },
      {
        scope: "emergency" as PatientChatScope,
        filterType: "emergency" as const,
        title: "Urgent / Emergency Care",
        badge: `${emergencyRemaining}/3 Free`,
        preview:
          chatScope === "emergency" && lastMsg
            ? lastMsg.text
            : `Priority clinical escalation to Dr. ${resolvedDoctorName}`,
        time: chatScope === "emergency" && lastMsg ? formatMsgTime(lastMsg.timestamp) : "Priority",
        unread: 0,
        pinned: false,
        ringColor: "#E11D48",
        avatarBg: "bg-rose-50 text-rose-700",
        icon: "emergency" as const,
        isPatientLast: chatScope === "emergency" && lastMsg?.direction === "incoming",
      },
    ];

    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (filterChip === "unread" && item.unread === 0) return false;
      if (filterChip === "doctor" && item.filterType !== "doctor") return false;
      if (filterChip === "desk" && item.filterType !== "desk") return false;
      if (filterChip === "emergency" && item.filterType !== "emergency") return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.preview.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q)
      );
    });
  }, [
    resolvedDoctorName,
    chatContext?.doctor_code,
    freeWindowActive,
    chatScope,
    lastMsg,
    businessName,
    emergencyRemaining,
    searchQuery,
    filterChip,
  ]);

  function openChannel(scope: PatientChatScope) {
    onChangeScope(scope);
    setViewMode("thread");
    setContactInfoOpen(false);
  }

  const activeThreadTitle =
    chatScope === "clinic_desk"
      ? `${businessName} Desk`
      : chatScope === "emergency"
        ? `Urgent · Dr. ${resolvedDoctorName}`
        : `Dr. ${resolvedDoctorName}`;

  const activeThreadSubtitle =
    chatScope === "clinic_desk"
      ? "Clinic reception · Always free · tap for info"
      : chatScope === "emergency"
        ? `Priority escalation (${emergencyRemaining}/3 free) · Call 108 for ER`
        : freeWindowActive
          ? "24h Free Post-Visit Window Active · tap for info"
          : "24h window ended · Switch to Reception or Emergency";

  const isDoctorWindowLocked = chatScope === "doctor_direct" && chatContext?.is_within_free_window === false;

  // --------------------------------------------------------------------------
  // VIEW 1: FIGMA "CHAT LIST" (node 1:5590 + 1:5655 Search + 1:1807 Filters)
  // --------------------------------------------------------------------------
  if (viewMode === "list") {
    return (
      <div className="bg-white flex flex-col min-h-[540px] relative text-[#0A0A0A]">
        {/* Top Action Chrome (matching Figma 1:1748 Header) */}
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <div className="flex items-center gap-2 min-w-0">
            {availableClinics.length > 1 ? (
              <select
                aria-label="Switch clinic"
                value={selectedChatOrgId}
                onChange={(e) => onSelectChatOrgId(e.target.value)}
                className="max-w-[205px] truncate rounded-full bg-[#0A0A0A]/[0.05] px-3 py-1.5 text-xs font-semibold text-[#0A0A0A] border border-black/5 focus:outline-none"
              >
                {availableClinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A]/[0.05] px-3 py-1 text-xs font-semibold text-[#0A0A0A]">
                <ShieldCheck className="size-3.5 text-[#1DAB61]" />
                <span className="truncate max-w-[180px]">{businessName}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenUploadModal}
              title="Attach lab report or Rx"
              className="size-7 rounded-full bg-[#0A0A0A]/[0.05] hover:bg-[#0A0A0A]/[0.1] grid place-items-center text-[#0A0A0A] transition cursor-pointer"
            >
              <Camera className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => openChannel(freeWindowActive ? "doctor_direct" : "clinic_desk")}
              title="Open active chat"
              className="size-7 rounded-full bg-[#1DAB61] hover:bg-[#169954] grid place-items-center text-white transition shadow-xs cursor-pointer"
            >
              <Plus className="size-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Bold Title + Search + Filters (matching Figma 1:1803) */}
        <div className="px-4 pt-1 pb-2 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[30px] leading-tight font-bold tracking-[-0.03em] text-[#0A0A0A]">
              Chats
            </h2>
            <span className="text-[11px] font-medium text-[#767779]">
              {patientName.split(" ")[0]}&apos;s Care Inbox
            </span>
          </div>

          {/* Search Input (matching Figma 1:1806) */}
          <div className="flex items-center gap-2 rounded-[10px] bg-[#0A0A0A]/[0.05] px-2.5 h-9">
            <Search className="size-4 text-[#767779] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search doctors, clinic desk or topics"
              className="w-full bg-transparent text-sm text-[#0A0A0A] placeholder:text-[#767779] focus:outline-none"
            />
          </div>

          {/* Filter Pills (matching Figma 1:1807: #D0FECF + #15603E active / #F4F4F4 default) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "doctor", label: "Doctor (24h)" },
                { id: "desk", label: "Clinic Desk" },
                { id: "emergency", label: "Emergency" },
              ] as const
            ).map((chip) => {
              const active = filterChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilterChip(chip.id)}
                  className={`h-[32px] px-3.5 rounded-[19px] text-[13px] font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-[#D0FECF] text-[#15603E]"
                      : "bg-[#F4F4F4] text-[#767779] hover:text-[#0A0A0A]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Channel Rows (matching Figma 1:5596-1:5605) */}
        <div className="flex-1 divide-y divide-black/[0.08] border-t border-black/[0.08]">
          {channels.length === 0 ? (
            <div className="py-12 px-6 text-center text-xs text-[#767779]">
              No care conversations match your filter.
            </div>
          ) : (
            channels.map((ch) => (
              <button
                key={ch.scope}
                type="button"
                onClick={() => openChannel(ch.scope)}
                className="w-full flex items-center gap-3.5 px-4 py-3 text-left hover:bg-[#F7F8FA] transition cursor-pointer"
              >
                {/* 56px Avatar with Figma Updates Ring */}
                <div
                  className="relative size-[54px] rounded-full p-[2px] shrink-0"
                  style={{ border: `2px solid ${ch.ringColor}` }}
                >
                  <div className={`size-full rounded-full grid place-items-center ${ch.avatarBg}`}>
                    {ch.icon === "doctor" && <Stethoscope className="size-6" />}
                    {ch.icon === "desk" && <Building2 className="size-6" />}
                    {ch.icon === "emergency" && <AlertTriangle className="size-5" />}
                  </div>
                </div>

                {/* Title + Preview */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[15px] font-semibold text-[#0A0A0A] truncate">
                        {ch.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/[0.05] text-[#54656F]">
                        {ch.badge}
                      </span>
                    </div>
                    <span
                      className={`text-xs shrink-0 ${
                        ch.unread > 0 ? "text-[#1DAB61] font-semibold" : "text-[#767779]"
                      }`}
                    >
                      {ch.time}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-[13.5px] leading-[18px] text-[#767779] truncate flex items-center gap-1">
                      {ch.isPatientLast && <WhatsAppDoubleTick status={lastMsg?.status || "read"} />}
                      <span className="truncate">{ch.preview}</span>
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ch.pinned && <Pin className="size-3.5 text-[#767779] rotate-45" />}
                      {ch.unread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#1DAB61] text-white text-[11px] font-semibold grid place-items-center">
                          {ch.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Bottom End-to-End Encrypted Notice (matching Figma 1:2177) */}
        <div className="py-5 px-4 flex items-center justify-center gap-1.5 text-[11px] text-[#767779]">
          <Lock className="size-3 text-[#767779] shrink-0" />
          <span>
            Your clinical messages are{" "}
            <span className="text-[#1DAB61] font-medium">DPDP protected &amp; encrypted</span>
          </span>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // VIEW 2: FIGMA "MESSAGES" THREAD (node 1:5745)
  // --------------------------------------------------------------------------
  return (
    <div className="flex flex-col h-full min-h-[540px] relative bg-[#F5F2EB]">
      {/* Frosted Top Contact Bar (matching Figma 1:5773 Top contact) */}
      <div className="bg-[#F5F2EB]/95 backdrop-blur-xl border-b border-black/10 px-2.5 py-2 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className="flex items-center gap-0.5 py-1 pr-1.5 rounded-lg hover:bg-black/[0.05] text-[#0A0A0A] transition shrink-0 cursor-pointer"
            title="All care chats"
          >
            <ChevronLeft className="size-5 stroke-[2.2]" />
            <span className="text-[13px] font-semibold tabular-nums">
              {channels.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setContactInfoOpen((v) => !v)}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1 rounded-xl p-1 hover:bg-black/[0.04] transition cursor-pointer"
          >
            <div
              className={`size-9 rounded-full grid place-items-center shrink-0 border border-black/10 ${
                chatScope === "emergency"
                  ? "bg-rose-100 text-rose-700"
                  : chatScope === "clinic_desk"
                    ? "bg-[#E6F4FA] text-[#087FB9]"
                    : "bg-[#D0FECF] text-[#15603E]"
              }`}
            >
              {chatScope === "clinic_desk" ? (
                <Building2 className="size-4" />
              ) : chatScope === "emergency" ? (
                <AlertTriangle className="size-4" />
              ) : (
                <Stethoscope className="size-4" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[14.5px] font-semibold text-[#0A0A0A] truncate">
                  {activeThreadTitle}
                </span>
                <ShieldCheck className="size-3.5 text-[#1DAB61] shrink-0" />
                {chatContext?.doctor_code && chatScope !== "clinic_desk" && (
                  <span className="font-mono text-[10px] bg-black/[0.06] text-[#54656F] px-1.5 py-0.5 rounded shrink-0">
                    {chatContext.doctor_code}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#00000080] truncate">{activeThreadSubtitle}</p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {availableClinics.length > 1 && (
            <select
              aria-label="Switch Clinic"
              value={selectedChatOrgId}
              onChange={(e) => onSelectChatOrgId(e.target.value)}
              className="max-w-[105px] truncate rounded-full bg-white/85 text-[11px] font-semibold text-[#0A0A0A] border border-black/10 px-2 py-1 focus:outline-none"
            >
              {availableClinics.map((clinic) => (
                <option key={clinic.id} value={clinic.id}>
                  {clinic.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setContactInfoOpen((v) => !v)}
            aria-label="Contact info"
            className="size-8 rounded-full hover:bg-black/[0.06] grid place-items-center text-[#0A0A0A] transition cursor-pointer"
          >
            <Info className="size-4" />
          </button>
        </div>
      </div>

      {/* Expandable Clinical Contact Info Card (inspired by Figma 1:6095 Contact info) */}
      {contactInfoOpen && (
        <div className="bg-white border-b border-black/10 px-4 py-3 text-xs space-y-2 shadow-xs z-10">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#0A0A0A]">Clinical Channel Details</span>
            <button
              type="button"
              onClick={() => setContactInfoOpen(false)}
              className="p-1 text-[#767779] hover:text-[#0A0A0A] cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#54656F]">
            <div className="rounded-lg bg-[#F7F8FA] p-2 border border-black/5">
              <div className="text-[10px] uppercase tracking-wider text-[#767779]">Clinic</div>
              <div className="font-semibold text-[#0A0A0A] truncate">{businessName}</div>
            </div>
            <div className="rounded-lg bg-[#F7F8FA] p-2 border border-black/5">
              <div className="text-[10px] uppercase tracking-wider text-[#767779]">Doctor Window</div>
              <div className="font-semibold text-[#15603E]">
                {freeWindowActive ? "24h Free Active" : "Window Ended"}
              </div>
            </div>
          </div>
          {onOpenBookingsTab && (
            <button
              type="button"
              onClick={onOpenBookingsTab}
              className="w-full py-1.5 px-3 rounded-lg bg-[#D0FECF] text-[#15603E] font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Manage Bookings &amp; Digital Rx</span>
              <ChevronRight className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Subtle Warm WhatsApp Wallpaper + Thread Messages (matching Figma 1:5745) */}
      <div
        className="flex-1 px-3.5 py-3 space-y-3 overflow-y-auto min-h-[380px] relative"
        style={{
          backgroundColor: "#F5F2EB",
          backgroundImage: `url("data:image/svg+xml,${DOODLE_WALLPAPER_SVG}")`,
          backgroundSize: "180px 180px",
        }}
      >
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-1 bg-white/90 border border-black/[0.06] text-[#54656F] text-[11px] px-3 py-1 rounded-[8px] shadow-2xs font-medium">
            <Lock className="size-3 text-[#1DAB61]" />
            <span>Messages sync directly with {businessName} care team.</span>
          </span>
        </div>

        {chatLoading && messages.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <Loader2 className="size-5 animate-spin text-[#1DAB61] mx-auto" />
            <p className="text-xs text-[#54656F]">Loading conversation history…</p>
          </div>
        ) : (
          groupedMessages.map((group) => (
            <div key={group.dateLabel} className="space-y-2">
              {/* Centered Date Balloon (matching Figma 1:3890 Date) */}
              <div className="flex justify-center pt-1 pb-0.5">
                <span className="bg-white border border-black/[0.07] rounded-[8px] px-3.5 py-0.5 text-[11.5px] font-semibold text-[#0A0A0A] shadow-2xs">
                  {group.dateLabel}
                </span>
              </div>

              {group.items.map((msg, idx) => {
                const isPatient = msg.direction === "incoming";
                const nextMsg = group.items[idx + 1];
                const isLastInRun = !nextMsg || nextMsg.direction !== msg.direction;

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isPatient ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`relative max-w-[84%] min-w-[92px] rounded-[12px] border border-black/[0.07] px-2.5 pt-1.5 pb-1.5 shadow-[0_1px_0.66px_rgba(0,0,0,0.06)] ${
                        isPatient
                          ? "bg-[#D0FECF] text-[#0A0A0A]"
                          : "bg-white text-[#0A0A0A]"
                      }`}
                    >
                      {isLastInRun && <BubbleTail side={isPatient ? "right" : "left"} />}

                      {!isPatient && msg.senderLabel && (
                        <div className="text-[11px] font-semibold text-[#15603E] mb-0.5 leading-tight">
                          {msg.senderLabel}
                        </div>
                      )}

                      {msg.attachmentUrl && (
                        <div className="mb-1.5 rounded-[8px] overflow-hidden border border-black/10 bg-black/5">
                          {msg.attachmentType === "image" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={msg.attachmentUrl}
                              alt="Clinical attachment"
                              className="max-h-48 w-full object-cover"
                            />
                          ) : (
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 p-2.5 bg-[#F7F8FA] text-xs font-semibold text-[#087FB9] hover:underline"
                            >
                              <FileText className="size-4 shrink-0" />
                              <span>View Clinical Document</span>
                            </a>
                          )}
                        </div>
                      )}

                      <div className="text-[14.5px] leading-[20px] whitespace-pre-wrap break-words">
                        <span>{msg.text}</span>
                        {/* Inline spacer so timestamp + tick align cleanly bottom-right */}
                        <span className="inline-block w-[62px] h-[1px] align-baseline" aria-hidden="true" />
                      </div>

                      <div className="flex items-center justify-end gap-1 -mt-3.5 text-[10.5px] text-[#00000080] tabular-nums">
                        <span>{formatMsgTime(msg.timestamp)}</span>
                        {isPatient && <WhatsAppDoubleTick status={msg.status} />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Scope Switcher + Quick Prompts Bar */}
      <div className="bg-white/95 border-t border-black/10 px-3 py-2 space-y-1.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            disabled={chatContext?.is_within_free_window === false}
            onClick={() => onChangeScope("doctor_direct")}
            className={`px-3 py-1 rounded-[19px] text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
              chatScope === "doctor_direct"
                ? "bg-[#D0FECF] text-[#15603E]"
                : "bg-[#F4F4F4] text-[#767779] disabled:opacity-45 disabled:cursor-not-allowed"
            }`}
          >
            Dr. {resolvedDoctorName} {chatContext?.is_within_free_window === false ? "(24h Ended)" : "(24h Free)"}
          </button>

          <button
            type="button"
            onClick={() => onChangeScope("clinic_desk")}
            className={`px-3 py-1 rounded-[19px] text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
              chatScope === "clinic_desk"
                ? "bg-[#D0FECF] text-[#15603E]"
                : "bg-[#F4F4F4] text-[#767779]"
            }`}
          >
            Clinic Reception (Free)
          </button>

          <button
            type="button"
            onClick={() => onChangeScope("emergency")}
            className={`px-3 py-1 rounded-[19px] text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
              chatScope === "emergency"
                ? "bg-rose-600 text-white"
                : "bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            Emergency (Free)
          </button>
        </div>

        {chatScope === "emergency" && (
          <div className="text-[11px] text-rose-700 font-medium leading-snug">
            Routes directly to Dr. {resolvedDoctorName}. For life-threatening emergencies, call 108 or visit the nearest ER.
          </div>
        )}

        {isDoctorWindowLocked && (
          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 flex items-center justify-between gap-2">
            <span>24h post-visit doctor chat ended.</span>
            <button
              type="button"
              onClick={() => onChangeScope("clinic_desk")}
              className="font-bold text-[#15603E] underline shrink-0 cursor-pointer"
            >
              Switch to Reception
            </button>
          </div>
        )}

        {chatError && (
          <div className="text-[11px] text-rose-700 font-semibold">{chatError}</div>
        )}

        {/* Quick 1-tap patient chips when composer is empty */}
        {!chatDraft && !isDoctorWindowLocked && onQuickSendText && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onQuickSendText(prompt)}
                className="px-2.5 py-0.5 rounded-full bg-[#F7F8FA] hover:bg-[#D0FECF]/60 border border-black/10 text-[11px] text-[#54656F] hover:text-[#15603E] whitespace-nowrap transition cursor-pointer"
              >
                + {prompt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Frosted Bottom Input Bar (matching Figma 1:5772 Input bar) */}
      <form
        onSubmit={onSendMessage}
        className="bg-[#F5F2EB]/95 backdrop-blur-xl px-2.5 py-2 flex items-center gap-2 border-t border-black/10"
      >
        <button
          type="button"
          onClick={onOpenUploadModal}
          className="size-8 rounded-full hover:bg-black/[0.06] text-[#0A0A0A] grid place-items-center transition shrink-0 cursor-pointer"
          title="Attach lab report or scan"
        >
          <Plus className="size-5 stroke-[2]" />
        </button>

        <div className="flex-1 flex items-center bg-white border border-[#B2B2B2]/70 rounded-[18px] px-3.5 py-1.5 shadow-2xs">
          <input
            type="text"
            value={chatDraft}
            onChange={(e) => onChatDraftChange(e.target.value)}
            disabled={isDoctorWindowLocked}
            placeholder={
              isDoctorWindowLocked
                ? "Switch to Clinic Reception to message…"
                : `Message ${activeThreadTitle}…`
            }
            className="w-full bg-transparent text-[14.5px] text-[#0A0A0A] placeholder:text-[#767779] focus:outline-none disabled:opacity-50"
          />
        </div>

        {chatDraft.trim() ? (
          <button
            type="submit"
            disabled={chatSending || isDoctorWindowLocked}
            className="size-9 rounded-full bg-[#1DAB61] hover:bg-[#169954] text-white grid place-items-center transition shadow-xs disabled:opacity-50 shrink-0 cursor-pointer"
            title="Send message"
          >
            {chatSending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="size-9 rounded-full hover:bg-black/[0.06] text-[#0A0A0A] grid place-items-center transition shrink-0 cursor-pointer"
            title="Upload scan or Rx photo"
          >
            <Camera className="size-5" />
          </button>
        )}
      </form>
    </div>
  );
}
