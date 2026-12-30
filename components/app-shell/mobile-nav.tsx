"use client";

import Link from "next/link";
import { CalendarDays, CircleAlert, House, LineChart, Menu } from "lucide-react";

export interface MobileNavProps {
  pathname: string;
  criticalCount: number;
  onOpenSidebar: () => void;
}

export function MobileNav({ pathname, criticalCount, onOpenSidebar }: MobileNavProps) {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md shadow-[0_-4px_20px_rgba(15,23,42,0.06)] lg:hidden"
      aria-label="Mobile quick navigation"
    >
      <Link
        href="/app"
        prefetch={false}
        className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
          pathname === "/app" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"
        }`}
      >
        <House className="size-5" />
        <span className="mt-0.5">Overview</span>
      </Link>
      <Link
        href="/app/analytics"
        prefetch={false}
        className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
          pathname === "/app/analytics" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"
        }`}
      >
        <LineChart className="size-5" />
        <span className="mt-0.5">Analytics</span>
      </Link>
      <Link
        href="/app/appointments"
        prefetch={false}
        className={`flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
          pathname === "/app/appointments" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"
        }`}
      >
        <CalendarDays className="size-5" />
        <span className="mt-0.5">Visits</span>
      </Link>
      <Link
        href="/app/action-centre"
        prefetch={false}
        className={`relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold transition-colors ${
          pathname === "/app/action-centre" ? "text-[#2E37A4]" : "text-slate-600 hover:text-[#2E37A4]"
        }`}
      >
        <CircleAlert className="size-5" />
        <span className="mt-0.5">Alerts</span>
        {criticalCount > 0 && (
          <span className="absolute right-2 top-1 grid min-w-4 place-items-center rounded-full bg-[#d74747] px-1 text-xs font-bold text-white">
            {criticalCount}
          </span>
        )}
      </Link>
      <button
        type="button"
        onClick={onOpenSidebar}
        className="flex min-h-[44px] min-w-[56px] flex-col items-center justify-center rounded-xl px-2 py-1 text-xs font-semibold text-slate-600 hover:text-[#2E37A4] transition-colors cursor-pointer"
        aria-label="Open full workspace navigation"
      >
        <Menu className="size-5" />
        <span className="mt-0.5">Menu</span>
      </button>
    </nav>
  );
}
