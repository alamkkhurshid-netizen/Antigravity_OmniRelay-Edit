"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronDown, Menu, X } from "lucide-react";

const PLATFORM_ITEMS = [
  { label: "Synthycon Voice (Maya)", desc: "24/7 multilingual inbound & outbound calls", href: "/solutions/ai-voice-receptionist" },
  { label: "Synthycon Flow & WhatsApp", desc: "Official Cloud API with 0% markup", href: "/solutions/whatsapp-clinic-booking" },
  { label: "Clinics & Hospitals OS", desc: "OPD queue, Digital Rx & Care Pass", href: "/clinics" },
  { label: "5★ Review Guard", desc: "Automated Google review growth", href: "/clinics#reviews" },
];

const SOLUTION_ITEMS = [
  { label: "Healthcare & Clinics", desc: "Multilingual front desk & follow-ups", href: "/clinics" },
  { label: "Synthycon vs Wati", desc: "Compare WhatsApp + Voice platforms", href: "/alternatives/wati" },
  { label: "Synthycon vs Gallabox", desc: "Compare full-stack clinic automation", href: "/alternatives/gallabox" },
  { label: "All Comparisons", desc: "See how Synthycon stacks up", href: "/alternatives" },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<"platform" | "solutions" | null>(null);

  return (
    <header className="sticky top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200/80">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <Image
            src="/brand/logos/synthycon-logo.svg"
            alt="Synthycon"
            width={136}
            height={28}
            priority
            className="h-7 w-auto"
          />
        </Link>

        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown("platform")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              onClick={() => setOpenDropdown(openDropdown === "platform" ? null : "platform")}
              className="inline-flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-950 py-2 transition-colors cursor-pointer"
            >
              Platform
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            </button>
            {openDropdown === "platform" && (
              <div className="absolute left-0 top-full pt-1 w-72">
                <div className="rounded-2xl bg-white border border-gray-200 shadow-lg p-2 space-y-1">
                  {PLATFORM_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setOpenDropdown(null)}
                      className="block rounded-xl px-3 py-2.5 hover:bg-gray-50 transition-colors"
                    >
                      <div className="text-sm font-medium text-gray-950">{item.label}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div
            className="relative"
            onMouseEnter={() => setOpenDropdown("solutions")}
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <button
              type="button"
              onClick={() => setOpenDropdown(openDropdown === "solutions" ? null : "solutions")}
              className="inline-flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-950 py-2 transition-colors cursor-pointer"
            >
              Solutions
              <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
            </button>
            {openDropdown === "solutions" && (
              <div className="absolute left-0 top-full pt-1 w-72">
                <div className="rounded-2xl bg-white border border-gray-200 shadow-lg p-2 space-y-1">
                  {SOLUTION_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setOpenDropdown(null)}
                      className="block rounded-xl px-3 py-2.5 hover:bg-gray-50 transition-colors"
                    >
                      <div className="text-sm font-medium text-gray-950">{item.label}</div>
                      <div className="text-xs text-gray-500 mt-0.5">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link href="/about" className="text-sm font-medium text-gray-700 hover:text-gray-950 transition-colors">
            About us
          </Link>
          <Link href="/pricing" className="text-sm font-medium text-gray-700 hover:text-gray-950 transition-colors">
            Pricing
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <a
            href="#hero-try"
            className="hidden sm:inline-flex synthycon-border-beam-wrap rounded-full shadow-[0_0_24px_rgba(15,118,110,0.28)] hover:shadow-[0_0_32px_rgba(15,118,110,0.45)] transition-shadow"
          >
            <span className="synthycon-shimmer-btn inline-flex items-center gap-2 rounded-full bg-gray-950 hover:bg-gray-900 px-4 py-1.5 text-sm font-semibold text-white transition-colors">
              <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
              Book a Demo
            </span>
          </a>
          <Link
            href="/login"
            className="hidden lg:inline-flex items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-50 px-4 py-2 text-sm font-medium text-gray-800 transition-colors"
          >
            Log in
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="lg:hidden rounded-lg p-2 text-gray-700 hover:bg-gray-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-gray-200 bg-white px-6 py-5 space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 px-2 pb-1">Platform</div>
            {PLATFORM_ITEMS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-2 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="space-y-1 pt-2 border-t border-gray-100">
            <Link href="/about" onClick={() => setMobileOpen(false)} className="block rounded-lg px-2 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
              About us
            </Link>
            <Link href="/pricing" onClick={() => setMobileOpen(false)} className="block rounded-lg px-2 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
              Pricing
            </Link>
          </div>
          <div className="pt-3 flex flex-col gap-2.5 border-t border-gray-100">
            <a
              href="#hero-try"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gray-950 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(15,118,110,0.25)]"
            >
              <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
              Book a Demo
            </a>
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center rounded-full border border-gray-200 py-2.5 text-sm font-medium text-gray-800"
            >
              Log in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
