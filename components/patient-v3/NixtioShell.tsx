"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  ChevronDown,
  FileText,
  Home,
  Lock,
  MessageSquare,
  Plus,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import type { FamilyMemberV2, V2Tab } from "@/components/patient-v2/types";

export function NixtioShell({
  activeTab,
  onSelectTab,
  patientName,
  clinicName,
  familyMembers,
  activeFamilyId,
  onSelectFamilyId,
  onOpenAddFamily,
  onOpenClinic,
  unreadMessagesCount,
  isDemo,
  isPreVisitLocked = false,
  onOpenSearch,
  onOpenEmergency,
  onOpenProfile,
  onOpenQuickMenu,
  children,
}: {
  activeTab: V2Tab;
  onSelectTab: (tab: V2Tab) => void;
  patientName: string;
  clinicName: string;
  familyMembers: FamilyMemberV2[];
  activeFamilyId: string;
  onSelectFamilyId: (id: string) => void;
  onOpenAddFamily: () => void;
  onOpenClinic: () => void;
  unreadMessagesCount: number;
  isDemo: boolean;
  isPreVisitLocked?: boolean;
  onOpenSearch: () => void;
  onOpenEmergency: () => void;
  onOpenProfile: () => void;
  onOpenQuickMenu: () => void;
  children: React.ReactNode;
}) {
  const [familyMenuOpen, setFamilyMenuOpen] = useState(false);

  const activeMember = familyMembers.find((m) => m.id === activeFamilyId) || null;
  const displayName = activeMember
    ? `${activeMember.full_name} (${activeMember.relation})`
    : patientName.split(" ")[0] || "Myself";
  const isHome = activeTab === "home";

  const navItems: Array<{
    id: V2Tab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "home", label: "Home", icon: Home },
    { id: "visits", label: "Visits", icon: Calendar },
    { id: "records", label: "Records", icon: FileText },
    { id: "messages", label: "Chat", icon: MessageSquare, badge: unreadMessagesCount },
    { id: "health", label: "Health", icon: Activity },
  ];

  return (
    <div className="min-h-dvh bg-[#EAEBF6] text-[#0F172A] flex justify-center sm:py-5 sm:px-4">
      <div
        className={`relative w-full max-w-[430px] min-h-dvh sm:min-h-[852px] sm:max-h-[910px] sm:rounded-[44px] sm:ring-[8px] sm:ring-white sm:shadow-[0_32px_72px_-22px_rgba(40,36,128,0.34)] flex flex-col overflow-hidden ${
          isHome
            ? "bg-gradient-to-b from-[#4442C9] via-[#7A6CF0] via-[44%] to-[#F4F6FB] to-[62%]"
            : "bg-[#F4F6FB]"
        }`}
      >
        {/* Top Utility Header */}
        <header
          className={`sticky top-0 z-30 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-2 transition-colors ${
            isHome
              ? "bg-transparent text-white"
              : "bg-[#F4F6FB]/95 backdrop-blur-md border-b border-slate-200/70 text-[#0F172A]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            {/* Brand + Family Switcher Pill */}
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setFamilyMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 h-11 rounded-full bg-[#0F172A]/90 text-white pl-2 pr-3.5 shadow-[0_8px_20px_rgba(15,23,42,0.22)] hover:bg-[#0F172A] cursor-pointer max-w-[210px]"
              >
                <span className="size-7 rounded-full bg-white text-[#0F172A] font-black text-[13px] flex items-center justify-center shrink-0">
                  S
                </span>
                <span className="truncate text-[12.5px] font-bold">{displayName}</span>
                <ChevronDown className="size-3.5 text-slate-300 shrink-0" />
              </button>

              {familyMenuOpen && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl bg-white text-[#0F172A] border border-slate-200 shadow-2xl p-1.5 z-50 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFamilyId("self");
                      setFamilyMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between cursor-pointer ${
                      activeFamilyId === "self"
                        ? "bg-[#EEF0FF] text-[#4442C9]"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Users className="size-3.5" />
                      {patientName} (Myself)
                    </span>
                  </button>
                  {familyMembers.map((fm) => (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => {
                        onSelectFamilyId(fm.id);
                        setFamilyMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl text-[13px] font-semibold flex items-center justify-between cursor-pointer ${
                        activeFamilyId === fm.id
                          ? "bg-[#EEF0FF] text-[#4442C9]"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate">
                        {fm.full_name} ({fm.relation})
                      </span>
                    </button>
                  ))}
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setFamilyMenuOpen(false);
                        onOpenAddFamily();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-[12.5px] font-extrabold text-[#4442C9] hover:bg-[#EEF0FF] flex items-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="size-3.5" />
                      Add Family Member
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search Care Pass"
                className={`size-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                  isHome
                    ? "bg-white/15 border border-white/25 text-white backdrop-blur-md hover:bg-white/25"
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                <Search className="size-4" />
              </button>

              <button
                type="button"
                onClick={onOpenEmergency}
                aria-label="Emergency 112"
                className="relative h-11 px-3 rounded-full bg-rose-500/95 text-white text-[12px] font-extrabold inline-flex items-center gap-1 shadow-sm hover:bg-rose-600 cursor-pointer"
              >
                <AlertTriangle className="size-3.5" />
                <span>112</span>
              </button>

              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="Notifications and Settings"
                className={`relative size-11 rounded-full flex items-center justify-center transition cursor-pointer ${
                  isHome
                    ? "bg-white/15 border border-white/25 text-white backdrop-blur-md hover:bg-white/25"
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                <Bell className="size-4" />
                <span className="absolute top-2.5 right-2.5 size-1.5 rounded-full bg-rose-400" />
              </button>
            </div>
          </div>

          {/* Clearly Visible Clinic Name Row + Optional Demo Switch */}
          <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
            <button
              type="button"
              onClick={onOpenClinic}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold transition cursor-pointer truncate max-w-[270px] ${
                isHome
                  ? "bg-white/16 border border-white/25 text-white hover:bg-white/25"
                  : "bg-[#EEF0FF] text-[#4442C9] border border-indigo-200/70"
              }`}
            >
              <Building2 className="size-3.5 shrink-0" />
              <span className="truncate">{clinicName}</span>
            </button>

            {isDemo && (
              <Link
                href="/patient"
                className={`text-[11px] font-bold underline shrink-0 ${
                  isHome ? "text-white/90" : "text-[#4442C9]"
                }`}
              >
                Classic App
              </Link>
            )}
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto px-5 pb-28">{children}</main>

        {/* Locked Light Frosted Capsule + Floating Action Orb */}
        <div className="pointer-events-none sticky bottom-0 z-30 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <nav
            aria-label="Main navigation"
            className="pointer-events-auto flex-1 h-[62px] rounded-full bg-white/95 backdrop-blur-xl border border-white/80 shadow-[0_18px_38px_-14px_rgba(24,20,96,0.34)] grid grid-cols-5 items-center px-1.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const locked = isPreVisitLocked && item.id !== "home";
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center justify-center h-12 rounded-full transition cursor-pointer ${
                    active
                      ? "text-[#4442C9] bg-[#EEF0FF]"
                      : locked
                        ? "text-slate-300 hover:text-slate-500"
                        : "text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <div className="relative">
                    <Icon className="size-[18px]" />
                    {locked ? (
                      <Lock className="size-2.5 text-amber-500 absolute -top-1 -right-2" />
                    ) : (
                      Boolean(item.badge && item.badge > 0) && (
                        <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                          {item.badge! > 9 ? "9+" : item.badge}
                        </span>
                      )
                    )}
                  </div>
                  <span className="mt-0.5 text-[10px] font-bold leading-none">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenQuickMenu}
            aria-label="Quick Actions: Scan Rx, AI 5 AM Call, Upload Report"
            className="pointer-events-auto size-[62px] rounded-full bg-[#0B0D14] text-white flex items-center justify-center shadow-[0_18px_34px_-8px_rgba(11,13,20,0.52)] hover:scale-105 active:scale-95 transition shrink-0 cursor-pointer"
          >
            <Plus className="size-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
