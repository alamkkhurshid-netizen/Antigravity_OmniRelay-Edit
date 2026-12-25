"use client";

import Link from "next/link";
import { ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Brand } from "../brand";
import { NavGroup, NavItem } from "./nav-config";

export interface SidebarProps {
  pathname: string;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  groups: ReadonlyArray<NavGroup>;
  collapsedGroups: Record<string, boolean>;
  setCollapsedGroups: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  businessCategory?: string;
  workspaceName?: string;
  workspaceLogoUrl?: string | null;
  workspacePlanLabel?: string;
  isOperator: boolean;
  criticalCount: number;
  unreadCount: number;
  unreadConversationsCount?: number;
  sidebarCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({
  pathname,
  mobileNavOpen,
  setMobileNavOpen,
  groups,
  collapsedGroups,
  setCollapsedGroups,
  businessCategory,
  workspaceName = "Synthycon Workspace",
  workspaceLogoUrl = null,
  workspacePlanLabel = "Free Plan",
  isOperator,
  criticalCount,
  unreadCount,
  unreadConversationsCount = 0,
  sidebarCollapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const isRetail = businessCategory === "Retail & e-commerce" || pathname.startsWith("/app/retail");

  return (
    <aside
      id="workspace-navigation"
      className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200/90 bg-white px-4 py-4 shadow-xl transition-transform duration-200 lg:sticky lg:top-0 lg:z-40 lg:h-screen lg:shadow-none lg:transition-[width,padding] ${
        sidebarCollapsed ? "lg:w-20 lg:px-2.5" : "lg:w-64 lg:px-4"
      } ${
        mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
      }`}
      aria-label="Workspace navigation"
    >
      <div className="mb-3 flex justify-end lg:hidden">
        <button
          type="button"
          className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 cursor-pointer"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        >
          <X className="size-5" />
        </button>
      </div>

      <div className={`mb-5 flex items-center ${sidebarCollapsed ? "lg:justify-center" : "justify-between"}`}>
        {sidebarCollapsed ? (
          <div className="hidden lg:block">
            <Brand compact />
          </div>
        ) : null}
        <div className={sidebarCollapsed ? "block lg:hidden" : "block"}>
          <Brand className="h-9 w-40" />
        </div>
        {onToggleCollapse && !sidebarCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:grid size-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#2E37A4] cursor-pointer"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      {onToggleCollapse && sidebarCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden lg:mx-auto lg:mb-3 lg:grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-[#2E37A4] cursor-pointer"
          title="Expand sidebar"
          aria-label="Expand sidebar"
        >
          <PanelLeftOpen className="size-4" />
        </button>
      )}

      <Link
        href="/app/settings"
        title="Customize company logo & workspace profile"
        className={`flex items-center rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 transition hover:border-[#2E37A4]/30 hover:bg-[#EEF0FA]/40 ${
          sidebarCollapsed ? "lg:justify-center justify-start" : "justify-start"
        }`}
      >
        {workspaceLogoUrl ? (
          <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="size-full object-contain p-0.5" src={workspaceLogoUrl} alt={workspaceName} />
          </span>
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-xs font-bold text-white shadow-xs">
            {(workspaceName || "S").trim().charAt(0).toUpperCase()}
          </span>
        )}
        <b className={`min-w-0 flex-1 flex-col pl-2.5 text-sm text-slate-900 ${sidebarCollapsed ? "flex lg:hidden" : "flex"}`}>
          <span className="truncate font-semibold">{workspaceName}</span>
          <small className="mt-0.5 truncate text-xs font-medium text-slate-500">
            {isRetail ? `Retail · ${workspacePlanLabel}` : workspacePlanLabel}
          </small>
        </b>
        <ChevronDown className={`size-4 shrink-0 text-slate-400 ${sidebarCollapsed ? "block lg:hidden" : "block"}`} aria-hidden="true" />
      </Link>

      <nav className="mt-4 flex flex-col gap-1.5" aria-label="Workspace navigation">
        {groups.map((group) => {
          const containsCurrent = group.items.some(([, href]) => href === pathname);
          const open = sidebarCollapsed ? true : containsCurrent || !collapsedGroups[group.label];
          return (
            <section className="flex flex-col gap-0.5" key={group.label}>
              <button
                type="button"
                className={`flex min-h-9 items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-[#2E37A4] cursor-pointer ${
                  sidebarCollapsed ? "lg:hidden" : "flex"
                }`}
                aria-expanded={open}
                onClick={() => setCollapsedGroups((current) => ({ ...current, [group.label]: !open }))}
              >
                {group.label}
                {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
              </button>
              {open &&
                group.items.map(([label, href, Icon]: NavItem) => {
                  const active = pathname === href;
                  return (
                    <Link
                      data-tour={
                        href === "/app"
                          ? "overview"
                          : href === "/app/action-centre"
                          ? "action-centre"
                          : href === "/app/conversations"
                          ? "conversations"
                          : href === "/app/appointments"
                          ? "appointments"
                          : undefined
                      }
                      className={`relative flex min-h-10 items-center rounded-xl border text-sm font-medium transition-colors ${
                        sidebarCollapsed ? "gap-3 px-3 lg:justify-center lg:gap-0 lg:px-0" : "justify-start gap-3 px-3"
                      } ${
                        active
                          ? "border-[#2E37A4]/15 bg-[#EEF0FA] text-[#2E37A4] font-semibold shadow-[inset_3px_0_#2E37A4]"
                          : "border-transparent text-slate-600 hover:border-slate-200/70 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                      href={href}
                      prefetch={false}
                      key={label}
                      title={label}
                    >
                      <Icon className="size-[1.05rem] shrink-0" strokeWidth={1.9} />
                      <span className={sidebarCollapsed ? "inline lg:hidden" : "inline"}>
                        {label}
                      </span>
                      {href === "/app/action-centre" && criticalCount > 0 && (
                        <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#d74747] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                          {Math.min(criticalCount, 99)}
                        </em>
                      )}
                      {href === "/app/conversations" && unreadConversationsCount > 0 && (
                        <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#059669] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                          {Math.min(unreadConversationsCount, 99)}
                        </em>
                      )}
                      {href === "/app/team" && unreadCount > 0 && (
                        <em className={`ml-auto grid min-w-5 place-items-center rounded-full bg-[#2E37A4] px-1.5 py-0.5 text-xs not-italic text-white ${sidebarCollapsed ? "lg:absolute lg:right-1 lg:top-1" : ""}`}>
                          {Math.min(unreadCount, 99)}
                        </em>
                      )}
                    </Link>
                  );
                })}
            </section>
          );
        })}
      </nav>

      <div className={`mt-4 flex-col rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 ${sidebarCollapsed ? "flex lg:hidden" : "flex"}`}>
        <b className="text-sm font-semibold text-[#2E37A4]">7 days to explore</b>
        <span className="my-1.5 text-xs leading-5 text-slate-500">
          Connect a channel and launch your first workflow.
        </span>
        <Link className="text-xs font-bold text-[#0F766E] hover:underline" href="/app/billing">
          View plans →
        </Link>
      </div>

      {isOperator && (
        <Link
          className={`mt-3 px-2 text-xs font-bold text-[#2E37A4] hover:underline ${sidebarCollapsed ? "block lg:hidden" : "block"}`}
          href="/oem"
        >
          OEM operator panel
        </Link>
      )}
    </aside>
  );
}
