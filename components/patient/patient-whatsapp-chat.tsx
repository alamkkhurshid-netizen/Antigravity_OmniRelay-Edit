"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Info,
  Loader2,
  MessageSquare,
  Paperclip,
  Search,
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
  onViewModeChange?: (mode: "list" | "thread") => void;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
};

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

function MedicsDoubleTick({ status, light = false }: { status?: string; light?: boolean }) {
  if (status === "sending") {
    return <Clock className={`size-3 inline-block shrink-0 ${light ? "text-white/80" : "text-[#5A6270]"}`} />;
  }
  if (status === "failed") {
    return <AlertTriangle className="size-3 text-rose-300 inline-block shrink-0" />;
  }
  const color = light ? "#FFFFFF" : status === "delivered" || status === "read" ? "#199A8E" : "#5A6270";
  return (
    <svg
      width="15"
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
  onViewModeChange,
  chatEndRef,
}: Props) {
  // Unified Medics Figma Message History (1:951) <-> Chat with Doctor (1:1060)
  const [viewMode, setViewMode] = useState<"list" | "thread">("list");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterChip, setFilterChip] = useState<"all" | "doctor" | "desk" | "emergency">("all");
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
              : "24h window ended · Switch to Reception",
        time:
          chatScope === "doctor_direct" && lastMsg
            ? formatMsgTime(lastMsg.timestamp)
            : freeWindowActive
              ? "Live"
              : "Archive",
        unread: freeWindowActive ? 1 : 0,
        avatarBg: freeWindowActive ? "bg-[#E8F3F1] text-[#199A8E]" : "bg-slate-100 text-slate-500",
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
        avatarBg: "bg-[#E8F3F1] text-[#199A8E]",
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
            : `Priority escalation directly to Dr. ${resolvedDoctorName}`,
        time: chatScope === "emergency" && lastMsg ? formatMsgTime(lastMsg.timestamp) : "Priority",
        unread: 0,
        avatarBg: "bg-rose-50 text-rose-600",
        icon: "emergency" as const,
        isPatientLast: chatScope === "emergency" && lastMsg?.direction === "incoming",
      },
    ];

    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (filterChip !== "all" && item.filterType !== filterChip) return false;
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
    onViewModeChange?.("thread");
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
      ? "Clinic reception · Always free"
      : chatScope === "emergency"
        ? `Priority (${emergencyRemaining}/3 free) · Call 108 for ER`
        : freeWindowActive
          ? "Online · 24h Free Window"
          : "24h Window Ended · Read-Only";

  const isDoctorWindowLocked = chatScope === "doctor_direct" && chatContext?.is_within_free_window === false;

  // --------------------------------------------------------------------------
  // VIEW 1: MEDICS "MESSAGE HISTORY" (Figma 1:951)
  // --------------------------------------------------------------------------
  if (viewMode === "list") {
    return (
      <div className="bg-white flex flex-col min-h-[560px] relative text-[#101623] px-5 pt-4 pb-6">
        {/* Top Row: Bold "Message" Title + Search Icon (matching 1:951) */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-[24px] leading-tight font-semibold text-[#101623]">Message</h2>
            <p className="text-xs text-[#5A6270] mt-0.5">
              {patientName.split(" ")[0]}&apos;s Care Inbox · {businessName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {availableClinics.length > 1 && (
              <select
                aria-label="Switch clinic"
                value={selectedChatOrgId}
                onChange={(e) => onSelectChatOrgId(e.target.value)}
                className="max-w-[130px] truncate rounded-full bg-[#E8F3F1] px-2.5 py-1.5 text-[11px] font-semibold text-[#199A8E] border border-[#199A8E]/20 focus:outline-none"
              >
                {availableClinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search messages"
              className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] transition cursor-pointer"
            >
              <Search className="size-5" />
            </button>
          </div>
        </div>

        {/* Expandable Medics Search Pill */}
        {searchOpen && (
          <div className="mb-3 flex items-center gap-2 rounded-[24px] bg-[#FBFBFB] border border-[#E8F3F1] px-3.5 h-10">
            <Search className="size-4 text-[#5A6270] shrink-0" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search doctors, clinic desk or topics..."
              className="w-full min-w-0 bg-transparent text-[16px] sm:text-xs text-[#101623] placeholder:text-[#5A6270] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-[#5A6270] hover:text-[#101623]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Medics Segmented Track (#E8F3F1 bar + #199A8E active pill) */}
        <div className="grid grid-cols-4 bg-[#E8F3F1] rounded-[8px] p-1 mb-5">
          {(
            [
              { id: "all", label: "All" },
              { id: "doctor", label: "Doctor" },
              { id: "desk", label: "Desk" },
              { id: "emergency", label: "Urgent" },
            ] as const
          ).map((chip) => {
            const active = filterChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterChip(chip.id)}
                className={`h-9 rounded-[6px] text-xs font-semibold transition cursor-pointer ${
                  active ? "bg-[#199A8E] text-white shadow-xs" : "text-[#101623] hover:text-[#199A8E]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Message List Rows (matching Figma 1:951) */}
        <div className="flex-1 space-y-4">
          {channels.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#5A6270]">
              No clinical messages match your filter.
            </div>
          ) : (
            channels.map((ch) => (
              <button
                key={ch.scope}
                type="button"
                onClick={() => openChannel(ch.scope)}
                className="w-full flex items-center gap-3.5 py-1.5 rounded-xl hover:bg-[#FBFBFB] transition text-left cursor-pointer"
              >
                <div className={`size-[50px] rounded-full grid place-items-center shrink-0 ${ch.avatarBg}`}>
                  {ch.icon === "doctor" && <Stethoscope className="size-5" />}
                  {ch.icon === "desk" && <Building2 className="size-5" />}
                  {ch.icon === "emergency" && <AlertTriangle className="size-5" />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[15.5px] font-semibold text-[#101623] truncate">
                        {ch.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E8F3F1] text-[#199A8E]">
                        {ch.badge}
                      </span>
                    </div>
                    <span className="text-[12px] text-[#555555] shrink-0 tabular-nums">
                      {ch.time}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1">
                    <p className="text-[12.5px] text-[#5A6270] truncate">
                      {ch.preview}
                    </p>
                    <div className="shrink-0">
                      {ch.unread > 0 ? (
                        <span className="size-[16px] rounded-full bg-[#199A8E] text-white text-[10px] font-semibold grid place-items-center">
                          {ch.unread}
                        </span>
                      ) : ch.isPatientLast ? (
                        <MedicsDoubleTick status={lastMsg?.status || "read"} />
                      ) : null}
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Bottom DPDP Privacy Bar + Medics Floating Teal Chat FAB */}
        <div className="pt-6 flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#5A6270] flex items-center gap-1">
            <ShieldCheck className="size-3.5 text-[#199A8E]" />
            <span>DPDP encrypted clinical messaging</span>
          </span>
          <button
            type="button"
            onClick={() => openChannel(freeWindowActive ? "doctor_direct" : "clinic_desk")}
            aria-label="Open active chat"
            className="size-[52px] rounded-full bg-[#199A8E] hover:bg-[#148278] text-white grid place-items-center shadow-lg shadow-[#199A8E]/25 transition cursor-pointer shrink-0"
          >
            <MessageSquare className="size-5 fill-white/15" />
          </button>
        </div>
      </div>
    );
  }

  // --------------------------------------------------------------------------
  // VIEW 2: MEDICS "CHAT WITH DOCTOR" THREAD (Full-Screen 100dvh Messenger)
  // --------------------------------------------------------------------------
  return (
    <div className="flex flex-col h-[100dvh] w-full max-w-full overflow-hidden bg-white text-[#101623]">
      {/* Clean White Medics Thread Header */}
      <div className="px-3 py-3 border-b border-[#F2F4F7] flex items-center justify-between gap-2 bg-white shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              (document.activeElement as HTMLElement | null)?.blur?.();
              setViewMode("list");
              onViewModeChange?.("list");
            }}
            aria-label="Back to Message list"
            className="size-9 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] shrink-0 cursor-pointer"
          >
            <ChevronLeft className="size-5" />
          </button>

          <button
            type="button"
            onClick={() => setContactInfoOpen((v) => !v)}
            className="min-w-0 flex-1 text-left rounded-lg px-1 py-0.5 hover:bg-[#FBFBFB] cursor-pointer"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[16px] font-semibold text-[#101623] truncate">
                {activeThreadTitle}
              </span>
              <ShieldCheck className="size-4 text-[#199A8E] shrink-0" />
            </div>
            <p className="text-[11px] text-[#5A6270] truncate">{activeThreadSubtitle}</p>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {availableClinics.length > 1 && (
            <select
              aria-label="Switch Clinic"
              value={selectedChatOrgId}
              onChange={(e) => onSelectChatOrgId(e.target.value)}
              className="max-w-[100px] truncate rounded-full bg-[#E8F3F1] text-[11px] font-semibold text-[#199A8E] px-2.5 py-1 focus:outline-none"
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
            aria-label="Channel details"
            className="size-8 rounded-full hover:bg-[#E8F3F1] grid place-items-center text-[#101623] cursor-pointer"
          >
            <Info className="size-4" />
          </button>
        </div>
      </div>

      {/* Expandable Clinical Channel Details Drawer */}
      {contactInfoOpen && (
        <div className="bg-[#FBFBFB] border-b border-[#E8F3F1] px-4 py-3 text-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#101623]">Clinical Channel Details</span>
            <button
              type="button"
              onClick={() => setContactInfoOpen(false)}
              className="p-1 text-[#5A6270] hover:text-[#101623] cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-white p-2.5 border border-[#E8F3F1]">
              <div className="text-[10px] uppercase tracking-wider text-[#5A6270]">Clinic</div>
              <div className="font-semibold text-[#101623] truncate mt-0.5">{businessName}</div>
            </div>
            <div className="rounded-xl bg-white p-2.5 border border-[#E8F3F1]">
              <div className="text-[10px] uppercase tracking-wider text-[#5A6270]">24h Window</div>
              <div className="font-semibold text-[#199A8E] mt-0.5">
                {freeWindowActive ? "Active · Free" : "Window Ended"}
              </div>
            </div>
          </div>
          {onOpenBookingsTab && (
            <button
              type="button"
              onClick={onOpenBookingsTab}
              className="w-full py-2 px-3 rounded-xl bg-[#E8F3F1] text-[#199A8E] font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Manage Schedule &amp; Digital Rx</span>
              <ChevronRight className="size-3.5" />
            </button>
          )}
        </div>
      )}

      {/* White Medics Chat Feed */}
      <div className="flex-1 px-4 py-4 space-y-4 overflow-y-auto min-h-[360px]">
        {/* Medics "Consultation Start" Highlight Card */}
        <div className="rounded-[11px] border border-[#E8F3F1] bg-white px-4 py-3 text-center">
          <div className="text-[15px] font-semibold text-[#199A8E]">
            {chatScope === "clinic_desk"
              ? "Clinic Support Desk"
              : chatScope === "emergency"
                ? "Priority Clinical Escalation"
                : "Consultation Start"}
          </div>
          <p className="text-[12px] text-[#5A6270] mt-0.5">
            Messages sync directly with {businessName} care team.
          </p>
        </div>

        {chatLoading && messages.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <Loader2 className="size-5 animate-spin text-[#199A8E] mx-auto" />
            <p className="text-xs text-[#5A6270]">Loading conversation history…</p>
          </div>
        ) : (
          groupedMessages.map((group) => (
            <div key={group.dateLabel} className="space-y-3">
              <div className="flex justify-center">
                <span className="bg-[#E8F3F1] text-[#199A8E] rounded-full px-3 py-0.5 text-[11px] font-semibold">
                  {group.dateLabel}
                </span>
              </div>

              {group.items.map((msg) => {
                const isPatient = msg.direction === "incoming";

                if (isPatient) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-l-[10px] rounded-br-[10px] bg-[#199A8E] text-white px-3.5 py-2.5 shadow-xs">
                        {msg.attachmentUrl && (
                          <div className="mb-1.5 rounded-lg overflow-hidden border border-white/20">
                            {msg.attachmentType === "image" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={msg.attachmentUrl} alt="Attachment" className="max-h-44 w-full object-cover" />
                            ) : (
                              <a
                                href={msg.attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 p-2 bg-white/15 text-xs font-semibold text-white hover:underline"
                              >
                                <FileText className="size-4 shrink-0" />
                                <span>View Clinical Document</span>
                              </a>
                            )}
                          </div>
                        )}
                        <p className="text-[13.5px] leading-[19px] whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                        <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] text-white/80 tabular-nums">
                          <span>{formatMsgTime(msg.timestamp)}</span>
                          <MedicsDoubleTick status={msg.status} light />
                        </div>
                      </div>
                    </div>
                  );
                }

                // Doctor / Clinic Incoming Message (matching 25_Chat: avatar + sender header + #E8F3F1 bubble)
                return (
                  <div key={msg.id} className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`size-9 rounded-full grid place-items-center shrink-0 ${
                          chatScope === "clinic_desk"
                            ? "bg-[#E8F3F1] text-[#199A8E]"
                            : chatScope === "emergency"
                              ? "bg-rose-50 text-rose-600"
                              : "bg-[#E8F3F1] text-[#199A8E]"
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
                      <div>
                        <div className="text-[13.5px] font-semibold text-[#101623] leading-tight">
                          {msg.senderLabel || `Dr. ${resolvedDoctorName}`}
                        </div>
                        <div className="text-[10.5px] text-[#5A6270] tabular-nums">
                          {formatMsgTime(msg.timestamp)}
                        </div>
                      </div>
                    </div>

                    <div className="max-w-[84%] rounded-r-[10px] rounded-bl-[10px] bg-[#E8F3F1] text-[#3B424D] px-3.5 py-2.5">
                      {msg.attachmentUrl && (
                        <div className="mb-1.5 rounded-lg overflow-hidden border border-[#199A8E]/20 bg-white">
                          {msg.attachmentType === "image" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={msg.attachmentUrl} alt="Attachment" className="max-h-44 w-full object-cover" />
                          ) : (
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2 p-2 text-xs font-semibold text-[#199A8E] hover:underline"
                            >
                              <FileText className="size-4 shrink-0" />
                              <span>View Clinical Document</span>
                            </a>
                          )}
                        </div>
                      )}
                      <p className="text-[13.5px] leading-[19px] whitespace-pre-wrap break-words">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Scope Bar + Quick Prompts */}
      <div className="bg-white border-t border-[#F2F4F7] px-3 py-2 space-y-1.5 shrink-0 w-full overflow-hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
          <button
            type="button"
            disabled={chatContext?.is_within_free_window === false}
            onClick={() => onChangeScope("doctor_direct")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
              chatScope === "doctor_direct"
                ? "bg-[#199A8E] text-white"
                : "bg-[#E8F3F1] text-[#101623] disabled:opacity-45 disabled:cursor-not-allowed"
            }`}
          >
            Dr. {resolvedDoctorName} {chatContext?.is_within_free_window === false ? "(Ended)" : "(24h Free)"}
          </button>

          <button
            type="button"
            onClick={() => onChangeScope("clinic_desk")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
              chatScope === "clinic_desk"
                ? "bg-[#199A8E] text-white"
                : "bg-[#E8F3F1] text-[#101623]"
            }`}
          >
            Clinic Reception (Free)
          </button>

          <button
            type="button"
            onClick={() => onChangeScope("emergency")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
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
          <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1 flex items-center justify-between gap-2">
            <span>24h post-visit doctor chat ended.</span>
            <button
              type="button"
              onClick={() => onChangeScope("clinic_desk")}
              className="font-bold text-[#199A8E] underline shrink-0 cursor-pointer"
            >
              Switch to Reception
            </button>
          </div>
        )}

        {chatError && (
          <div className="text-[11px] text-rose-700 font-semibold">{chatError}</div>
        )}

        {!chatDraft && !isDoctorWindowLocked && onQuickSendText && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onQuickSendText(prompt)}
                className="px-2.5 py-1 rounded-full bg-[#FBFBFB] hover:bg-[#E8F3F1] border border-[#E8F3F1] text-[11px] text-[#5A6270] hover:text-[#199A8E] whitespace-nowrap transition cursor-pointer"
              >
                + {prompt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Medics Bottom Input Bar: Rounded Pill Input (16px prevents iOS Safari zoom) + Safe Bottom Padding */}
      <form
        onSubmit={onSendMessage}
        className="bg-white px-3 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] flex items-center gap-2 border-t border-[#F2F4F7] shrink-0 w-full"
      >
        <div className="flex-1 min-w-0 flex items-center gap-2 h-[46px] rounded-[30px] bg-[#FBFBFB] border border-[#E8F3F1] px-3.5">
          <input
            type="text"
            value={chatDraft}
            onChange={(e) => onChatDraftChange(e.target.value)}
            disabled={isDoctorWindowLocked}
            placeholder={
              isDoctorWindowLocked
                ? "Switch to Reception to reply…"
                : "Type message ..."
            }
            className="w-full min-w-0 bg-transparent text-[16px] sm:text-[14px] text-[#101623] placeholder:text-[#5A6270] focus:outline-none disabled:opacity-50"
          />
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="text-[#5A6270] hover:text-[#199A8E] transition shrink-0 cursor-pointer p-1"
            title="Attach lab report or scan"
          >
            <Paperclip className="size-4" />
          </button>
        </div>

        <button
          type="submit"
          disabled={chatSending || isDoctorWindowLocked || !chatDraft.trim()}
          className="h-[46px] px-4 rounded-[30px] bg-[#199A8E] hover:bg-[#148278] text-white text-[14px] font-semibold flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-45 shrink-0 cursor-pointer"
        >
          {chatSending ? <Loader2 className="size-4 animate-spin" /> : "Send"}
        </button>
      </form>
    </div>
  );
}
