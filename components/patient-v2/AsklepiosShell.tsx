"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Calendar,
  ChevronDown,
  FileText,
  Home,
  MessageSquare,
  PhoneCall,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { FamilyMemberV2, V2Tab } from "./types";

export function AsklepiosShell({
  activeTab,
  onSelectTab,
  patientName,
  clinicName,
  familyMembers,
  activeFamilyId,
  onSelectFamilyId,
  unreadMessagesCount,
  isDemo,
  avatarUrl,
  onOpenSearch,
  onOpenEmergency,
  onOpenProfile,
  onOpenAiDialer,
  classicHref,
  children,
}: {
  activeTab: V2Tab;
  onSelectTab: (tab: V2Tab) => void;
  patientName: string;
  clinicName: string;
  familyMembers: FamilyMemberV2[];
  activeFamilyId: string;
  onSelectFamilyId: (id: string) => void;
  unreadMessagesCount: number;
  isDemo: boolean;
  avatarUrl?: string;
  onOpenSearch: () => void;
  onOpenEmergency: () => void;
  onOpenProfile: () => void;
  onOpenAiDialer: () => void;
  classicHref: string;
  children: React.ReactNode;
}) {
  const [familyMenuOpen, setFamilyMenuOpen] = useState(false);

  const activeMember = familyMembers.find((m) => m.id === activeFamilyId) || null;
  const activeDisplayName = activeMember ? activeMember.full_name : patientName || "Patient";
  const initials = activeDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const navItems: Array<{
    id: V2Tab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "visits", label: "Visits", icon: Calendar },
    { id: "records", label: "Records", icon: FileText },
    { id: "messages", label: "Messages", icon: MessageSquare, badge: unreadMessagesCount },
    { id: "health", label: "My Health", icon: Activity },
  ];

  return (
    <div className="min-h-dvh bg-[#E9EEF7] text-[#0F172A] flex justify-center sm:py-5 sm:px-4">
      <div className="relative w-full max-w-[440px] min-h-dvh sm:min-h-[860px] sm:max-h-[920px] sm:rounded-[34px] bg-[#F3F6FB] sm:border sm:border-slate-200/80 sm:shadow-[0_28px_70px_-20px_rgba(15,23,42,0.2)] flex flex-col overflow-hidden">
        {/* Top Clinical Light Header */}
        <header className="sticky top-0 z-30 bg-[#F3F6FB]/95 backdrop-blur-md border-b border-slate-200/70 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-2.5">
          {isDemo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
              <span>Preview mode · Sample patient care workspace</span>
              <Link
                href={classicHref}
                className="shrink-0 font-bold text-[#1B63F6] hover:underline"
              >
                Classic UI
              </Link>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {/* Family Member Switcher Pill */}
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setFamilyMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200/90 pl-2 pr-3 py-1.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] hover:border-[#1B63F6]/40 transition cursor-pointer max-w-[220px]"
              >
                <span className="size-7 rounded-full bg-[#1B63F6]/10 text-[#1B63F6] flex items-center justify-center shrink-0">
                  <Users className="size-3.5" />
                </span>
                <span className="truncate text-[13px] font-bold text-[#0F172A]">
                  {activeMember ? `${activeMember.full_name} (${activeMember.relation})` : `${patientName.split(" ")[0]} · Myself`}
                </span>
                <ChevronDown className="size-3.5 text-slate-400 shrink-0" />
              </button>

              {familyMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFamilyId("self");
                      setFamilyMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold flex items-center justify-between cursor-pointer ${
                      activeFamilyId === "self"
                        ? "bg-[#EFF5FF] text-[#1B63F6]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span className="truncate">{patientName} (Myself)</span>
                    {activeFamilyId === "self" && (
                      <span className="text-[10px] font-bold uppercase tracking-wider">Active</span>
                    )}
                  </button>
                  {familyMembers.map((fm) => (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => {
                        onSelectFamilyId(fm.id);
                        setFamilyMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-[13px] font-semibold flex items-center justify-between cursor-pointer ${
                        activeFamilyId === fm.id
                          ? "bg-[#EFF5FF] text-[#1B63F6]"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate">
                        {fm.full_name} · {fm.relation}
                      </span>
                      {activeFamilyId === fm.id && (
                        <span className="text-[10px] font-bold uppercase tracking-wider">Active</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Header Utility Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search records, doctors, medicines"
                className="size-9 rounded-full bg-white border border-slate-200/90 text-slate-600 hover:text-[#1B63F6] flex items-center justify-center shadow-[0_2px_6px_rgba(15,23,42,0.03)] cursor-pointer"
              >
                <Search className="size-4" />
              </button>

              <button
                type="button"
                onClick={onOpenEmergency}
                aria-label="Emergency help 112"
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[12px] font-extrabold hover:bg-rose-100 cursor-pointer"
              >
                <AlertTriangle className="size-3.5" />
                <span>112</span>
              </button>

              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="Profile & privacy settings"
                className="size-9 rounded-full bg-[#1B63F6] text-white text-[12px] font-extrabold flex items-center justify-center overflow-hidden shadow-sm ring-2 ring-white cursor-pointer"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={activeDisplayName} className="size-full object-cover" />
                ) : (
                  initials || "PT"
                )}
              </button>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span className="truncate font-medium">{clinicName} · Care Pass</span>
            {!isDemo && (
              <Link href={classicHref} className="font-semibold text-[#1B63F6] hover:underline shrink-0">
                Classic view
              </Link>
            )}
          </div>

          {activeMember && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-[12px] text-amber-950">
              <span className="font-semibold truncate">
                Viewing {activeMember.full_name} ({activeMember.relation})
              </span>
              <button
                type="button"
                onClick={() => onSelectFamilyId("self")}
                className="font-extrabold text-[#1B63F6] shrink-0 cursor-pointer"
              >
                Switch back
              </button>
            </div>
          )}
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 overflow-y-auto px-4 pt-3.5 pb-28 space-y-4">
          {children}
        </main>

        {/* Floating Cobalt AI Reminder Call Dialer */}
        <button
          type="button"
          onClick={onOpenAiDialer}
          aria-label="Open AI Voice Reminder Calls & Wallet"
          className="absolute right-4 bottom-[84px] z-30 inline-flex items-center gap-2 rounded-full bg-[#1B63F6] hover:bg-[#1552D1] text-white pl-3.5 pr-4 py-2.5 shadow-[0_12px_28px_-6px_rgba(27,99,246,0.55)] ring-4 ring-[#F3F6FB] transition active:scale-95 cursor-pointer"
        >
          <span className="relative flex size-5 items-center justify-center">
            <PhoneCall className="size-4" />
            <Sparkles className="size-2.5 absolute -top-1 -right-1 text-sky-200" />
          </span>
          <span className="text-[12px] font-extrabold tracking-tight">AI Call · ₹20</span>
        </button>

        {/* Asklepios Clinical Light Bottom Navigation Bar */}
        <nav
          aria-label="Main navigation"
          className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition cursor-pointer ${
                    active
                      ? "bg-[#EFF5FF] text-[#1B63F6]"
                      : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="relative">
                    <Icon className="size-[19px]" />
                    {Boolean(item.badge && item.badge > 0) && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                        {item.badge! > 9 ? "9+" : item.badge}
                      </span>
                    )}
                  </div>
                  <span className={`mt-1 text-[10.5px] leading-none ${active ? "font-extrabold" : "font-semibold"}`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Optional lightweight helper backdrop export placeholder */}
      </div>
    </div>
  );
}

export function V2ModalSheet({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-[440px] max-h-[90dvh] bg-white rounded-t-[28px] sm:rounded-[28px] border border-slate-200/80 shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-[16px] font-extrabold text-[#0F172A] tracking-tight">{title}</h3>
            {subtitle && <p className="text-[12px] text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="size-8 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5 space-y-4">{children}</div>
      </div>
    </div>
  );
}
