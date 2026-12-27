"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";

const DemoContactForm = dynamic(
  () => import("./DemoContactForm").then((m) => m.DemoContactForm),
  { ssr: false }
);

const PLATFORM_ITEMS = [
  { label: "Synthycon Voice (Maya)", desc: "24/7 missed-call recovery & multilingual pickup", href: "/solutions/ai-voice-receptionist" },
  { label: "Synthycon Flow & WhatsApp", desc: "0% markup Cloud API reminders & follow-ups", href: "/solutions/whatsapp-clinic-booking" },
  { label: "Clinics & Hospitals OS", desc: "OPD queue, Digital Rx & Patient Care Pass", href: "/clinics" },
  { label: "Google Review Growth", desc: "Service recovery & 5★ review invitations", href: "/clinics#reviews" },
];

const SOLUTION_ITEMS = [
  {
    label: "Hospital & Clinic",
    desc: "Outcome-led reception, OPD scheduling, 0% markup WhatsApp & Care Pass",
    href: "/clinics",
  },
  {
    label: "0% WhatsApp Markup",
    desc: "Direct Meta India Cloud API rates vs third-party BSP markups",
    href: "/0-percent-whatsapp-markup",
  },
  {
    label: "IAP Vaccine Calculator",
    desc: "Free birth-to-12yr IAP ACVIP & Govt UIP milestone calculator",
    href: "/tools/vaccination-schedule-calculator",
  },
  {
    label: "Bengali & Kolkata Clinic AI",
    desc: "Natural EN/HI/BN call handling for East India polyclinics",
    href: "/solutions/clinic-voice-agent-kolkata",
  },
  {
    label: "Guides & Research (/learn)",
    desc: "2026 India WhatsApp rates, voice AI breakdowns & playbooks",
    href: "/learn",
  },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<"platform" | "solutions" | null>(null);
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
        setDemoModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" aria-label="Synthycon Home" className="flex items-center gap-2.5 shrink-0">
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
              aria-expanded={openDropdown === "platform"}
              aria-haspopup="true"
              onClick={() => setOpenDropdown(openDropdown === "platform" ? null : "platform")}
              className="inline-flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-950 py-2 transition-colors cursor-pointer"
            >
              Platform
              <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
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
                      <div className="text-xs text-gray-600 mt-0.5">{item.desc}</div>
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
              aria-expanded={openDropdown === "solutions"}
              aria-haspopup="true"
              onClick={() => setOpenDropdown(openDropdown === "solutions" ? null : "solutions")}
              className="inline-flex items-center gap-1 text-sm font-medium text-gray-700 hover:text-gray-950 py-2 transition-colors cursor-pointer"
            >
              Solutions
              <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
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
                      <div className="text-xs text-gray-600 mt-0.5">{item.desc}</div>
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
          <Link href="/book-a-demo" className="text-sm font-medium text-gray-700 hover:text-gray-950 transition-colors">
            Book a Demo
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/login"
            className="hidden lg:inline-flex items-center justify-center px-3 py-2 text-[13px] font-medium text-gray-700 hover:text-gray-950 transition-colors"
          >
            Log in
          </Link>
          <button
            type="button"
            onClick={() => {
              setDemoModalOpen(true);
              setMobileOpen(false);
            }}
            className="group inline-flex items-center gap-1.5 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 sm:px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <span>Try Live Demo</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="lg:hidden rounded-lg p-2 text-gray-700 hover:bg-gray-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-gray-200 bg-white px-5 py-5 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 px-2 pb-1">Platform</div>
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
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-500 px-2 pb-1">Solutions</div>
            {SOLUTION_ITEMS.map((item) => (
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
            <Link href="/book-a-demo" onClick={() => setMobileOpen(false)} className="block rounded-lg px-2 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50">
              Book a Demo
            </Link>
          </div>
          <div className="pt-3 flex flex-col gap-2.5 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setDemoModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <span>Try Live Demo</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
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

      {demoModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 sm:p-6 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="Contact & Try Live Demo"
            onClick={() => setDemoModalOpen(false)}
          >
            <div className="relative w-full max-w-4xl my-auto" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                aria-label="Close contact dialog"
                className="absolute -top-3 -right-3 z-20 rounded-full bg-white border border-gray-200 p-2 text-gray-700 shadow-lg hover:bg-gray-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <DemoContactForm
                compact
                source="navbar_try_live_demo"
                heading="Contact Information"
                subheading="Fill up the form and our Team will get back to you within 24 hours, or ping us directly on WhatsApp."
              />
            </div>
          </div>,
          document.body
        )}
    </header>
  );
}
