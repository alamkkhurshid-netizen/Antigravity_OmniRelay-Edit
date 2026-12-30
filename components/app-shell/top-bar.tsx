"use client";

import Link from "next/link";
import { Bell, BellRing, CreditCard, Menu, Search, Sparkles } from "lucide-react";
import { Brand } from "../brand";
import { QuickBookingCalendar } from "../quick-booking-calendar";
import { WhatsAppCostCalculator } from "../whatsapp-cost-calculator";
import { NotificationItem, WhatsAppRate, notificationHref, notificationTime } from "./nav-config";

export interface TopBarProps {
  title: string;
  email: string;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  browserAlertState: NotificationPermission | "unsupported";
  enableBrowserAlerts: () => void;
  whatsappRates: WhatsAppRate[];
  unread: number;
  critical: NotificationItem[];
  notifications: NotificationItem[];
  notificationsOpen: boolean;
  setNotificationsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  accountOpen: boolean;
  setAccountOpen: React.Dispatch<React.SetStateAction<boolean>>;
  signOut: () => void;
  signingOut: boolean;
}

export function TopBar({
  title,
  email,
  mobileNavOpen,
  setMobileNavOpen,
  browserAlertState,
  enableBrowserAlerts,
  whatsappRates,
  unread,
  critical,
  notifications,
  notificationsOpen,
  setNotificationsOpen,
  accountOpen,
  setAccountOpen,
  signOut,
  signingOut,
}: TopBarProps) {
  return (
      <header className="sticky top-0 z-20 -mx-4 mb-4 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 lg:hidden cursor-pointer"
          aria-label="Open navigation"
          aria-controls="workspace-navigation"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(true)}
        >
          <Menu className="size-5" />
        </button>
        <Brand compact className="lg:hidden shrink-0" />
        <div className="min-w-0">
          <small className="text-xs font-bold uppercase tracking-wider text-[#2E37A4]">WORKSPACE</small>
          <h1 className="truncate text-lg sm:text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {browserAlertState === "default" && (
          <button
            className="hidden min-h-11 items-center gap-2 rounded-xl border border-slate-200/60 bg-white/60 px-4 py-2 text-sm font-bold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:shadow-md hover:ring-1 hover:ring-slate-200 md:flex cursor-pointer"
            onClick={enableBrowserAlerts}
          >
            <BellRing className="size-4 text-teal-600" />
            Enable alerts
          </button>
        )}
        {browserAlertState === "denied" && (
          <span
            className="hidden text-sm text-[#8b3b3b] md:inline"
            title="Allow notifications for this site in your browser settings."
          >
            Alerts off
          </span>
        )}

        <QuickBookingCalendar />
        <WhatsAppCostCalculator rates={whatsappRates} variant="header" />

        <button
          className="hidden min-h-11 items-center gap-2 rounded-xl border border-slate-200/60 bg-white/60 px-4 py-2 text-sm font-bold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:shadow-md hover:ring-1 hover:ring-slate-200 sm:flex cursor-pointer"
          type="button"
          onClick={() => window.dispatchEvent(new Event("omnirelay:start-tour"))}
        >
          <Sparkles className="size-4 text-indigo-500" />
          Take a tour
        </button>

        <Link
          className="grid size-11 place-items-center rounded-xl border border-[#d7e3ec] bg-white text-[#30516b] shadow-[0_8px_20px_#0d4d7d0d]"
          aria-label="Search contacts"
          href="/app/contacts"
        >
          <Search className="size-[1.1rem]" />
        </Link>

        {/* Notifications Dropdown */}
        <div className="relative">
          <button
            type="button"
            className={`relative grid size-11 place-items-center rounded-xl border bg-white text-[#30516b] shadow-[0_8px_20px_#0d4d7d0d] cursor-pointer ${
              critical.length
                ? "border-[#e66464] bg-[#fff2f2] text-[#a72e2e]"
                : "border-[#d7e3ec]"
            }`}
            aria-label={`${unread} unread notifications`}
            aria-expanded={notificationsOpen}
            aria-haspopup="dialog"
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <Bell className="size-[1.1rem]" />
            {unread > 0 && (
              <i className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-[#ef5252] px-1.5 py-0.5 text-xs not-italic text-white">
                {Math.min(unread, 99)}
              </i>
            )}
          </button>
          {notificationsOpen && (
            <section
              className="fixed inset-x-4 top-20 z-50 overflow-hidden rounded-2xl border border-[#d7e3ec] bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
              role="dialog"
              aria-label="Notifications"
            >
              <header className="flex min-h-14 items-center justify-between border-b border-[#e8eef2] px-4 py-3">
                <div>
                  <b className="block text-base text-[#173047]">Notifications</b>
                  <span className="text-sm text-[#718397]">
                    {unread
                      ? `${unread} unread update${unread === 1 ? "" : "s"}`
                      : "You are up to date"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {unread > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ all: true }),
                        }).catch(() => null);
                      }}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[#177b73] hover:bg-[#e6f4f1] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  <Link
                    className="min-h-11 rounded-lg px-2 py-3 text-sm font-black text-[#177b73]"
                    href="/app/team"
                    onClick={() => setNotificationsOpen(false)}
                  >
                    View all
                  </Link>
                </div>
              </header>
              {notifications.length ? (
                <div className="max-h-[min(28rem,calc(100dvh-8rem))] overflow-y-auto">
                  {notifications.map((item) => (
                    <Link
                      key={item.id}
                      href={notificationHref(item.href)}
                      onClick={async () => {
                        setNotificationsOpen(false);
                        await fetch("/api/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: item.id }),
                        }).catch(() => null);
                      }}
                      className="group flex min-h-20 gap-3 border-b border-[#eef2f5] px-4 py-3 last:border-b-0 hover:bg-[#f4fbfa]"
                    >
                      <span
                        className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl text-sm font-black ${
                          item.priority === "urgent"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-sky-100 text-sky-700"
                        }`}
                      >
                        {item.priority === "urgent" ? "!" : "i"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block text-sm leading-5 text-[#173047] group-hover:text-[#177b73]">
                          {item.title}
                        </b>
                        {item.body && (
                          <span className="mt-0.5 block text-sm leading-5 text-[#637481]">
                            {item.body}
                          </span>
                        )}
                        <small className="mt-1 block text-xs font-medium text-[#84939c]">
                          {notificationTime(item.created_at)} ·{" "}
                          {item.priority === "urgent" ? "Needs action" : "Update"}
                        </small>
                      </span>
                      <span className="self-center text-sm font-black text-[#177b73]">Open</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-8 text-center">
                  <Bell className="mx-auto size-6 text-[#83a4b8]" />
                  <b className="mt-2 block text-base text-[#173047]">No unread notifications</b>
                  <span className="mt-1 block text-sm text-[#718397]">
                    New clinic updates will appear here.
                  </span>
                </div>
              )}
            </section>
          )}
        </div>

        {/* User Account Menu */}
        <div className="relative">
          <button
            className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#2E37A4] to-[#0F766E] text-sm font-bold text-white shadow-xs cursor-pointer"
            aria-label="Open account menu"
            aria-expanded={accountOpen}
            onClick={() => setAccountOpen(!accountOpen)}
          >
            {email.slice(0, 1).toUpperCase()}
          </button>
          {accountOpen && (
            <div className="absolute right-0 top-12 z-50 flex w-60 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-2xl">
              <span className="text-slate-500">Signed in as</span>
              <b className="truncate text-slate-900">{email}</b>
              <Link
                className="mt-1 min-h-10 rounded-lg px-2 py-2.5 font-semibold text-[#2E37A4] hover:bg-[#EEF0FA]"
                href="/app/settings"
                onClick={() => setAccountOpen(false)}
              >
                Business setup
              </Link>
              <Link
                className="flex min-h-10 items-center gap-2 rounded-lg px-2 py-2.5 font-semibold text-slate-700 hover:bg-slate-50"
                href="/app/billing"
                onClick={() => setAccountOpen(false)}
              >
                <CreditCard className="size-3.5 text-[#0F766E]" />
                Manage subscription
              </Link>
              <button
                className="min-h-10 rounded-lg px-2 py-2.5 text-left font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                onClick={signOut}
                disabled={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
