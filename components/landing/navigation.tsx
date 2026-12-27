"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "./shared";

export function Navigation() {
  const [menu, setMenu] = useState(false);

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-white/85 backdrop-blur-xl border-b border-slate-200/70">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        <Logo />

        <nav
          className={`fixed inset-x-0 top-16 bg-white/98 backdrop-blur-xl border-b border-slate-200 z-40 p-6 lg:static lg:p-0 lg:bg-transparent lg:border-0 lg:flex lg:items-center lg:gap-7 ${
            menu ? "flex flex-col gap-3 shadow-xl" : "hidden"
          }`}
        >
          <Link
            href="/solutions/ai-voice-receptionist"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-600 hover:text-[#071426] transition-colors py-1.5 lg:py-0"
          >
            Platform
          </Link>
          <Link
            href="/clinics"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-600 hover:text-[#071426] transition-colors py-1.5 lg:py-0"
          >
            For Clinics
          </Link>
          <Link
            href="/pricing"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-600 hover:text-[#071426] transition-colors py-1.5 lg:py-0"
          >
            Pricing
          </Link>
          <Link
            href="/solutions/whatsapp-clinic-booking"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-600 hover:text-[#071426] transition-colors py-1.5 lg:py-0"
          >
            Solutions
          </Link>
          <Link
            href="/about"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-600 hover:text-[#071426] transition-colors py-1.5 lg:py-0"
          >
            About
          </Link>
          <Link
            href="/login"
            onClick={() => setMenu(false)}
            className="lg:hidden text-sm font-semibold text-slate-700 py-1.5"
          >
            Sign in
          </Link>
          <Link
            href="/login?mode=signup"
            onClick={() => setMenu(false)}
            className="lg:hidden mt-1 inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#F97316] text-white text-sm font-bold shadow-sm"
          >
            Start Free →
          </Link>
        </nav>

        <div className="flex items-center gap-3 z-50">
          <Link
            href="/login"
            className="hidden lg:inline-flex items-center px-3 py-1.5 text-sm font-semibold text-slate-600 hover:text-[#071426] transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/login?mode=signup"
            className="hidden lg:inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-[#071426] hover:bg-[#0B1F3A] text-white text-sm font-semibold transition-all shadow-sm"
          >
            <span className="h-2 w-2 rounded-full bg-[#F97316]" />
            <span>Start Custom Workflow</span>
          </Link>
          <button
            type="button"
            className="lg:hidden p-2 -mr-2 text-slate-700"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-label="Toggle menu"
          >
            <div className="w-5 h-0.5 bg-current mb-1.5" />
            <div className="w-5 h-0.5 bg-current" />
          </button>
        </div>
      </div>
    </header>
  );
}
