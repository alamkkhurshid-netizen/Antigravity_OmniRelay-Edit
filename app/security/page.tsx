import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Server, FileCheck2, Lock, HeartPulse, ArrowRight } from "lucide-react";
import { Navbar, SiteFooter } from "@/components/ringg-home";
import { graph, orgStub, webPage, breadcrumb, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Security, Privacy & Infrastructure Disclosures — Synthycon",
  description:
    "Plain-English security disclosures for Synthycon (THERASYNERGY BIOMEDEX LLP): Mumbai data residency, 30-day call recording purge, vendor certifications, DPDP alignment, and non-device administrative boundaries.",
  alternates: {
    canonical: "/security",
  },
};

const securityGraph = graph([
  orgStub(),
  webPage({
    path: "/security",
    name: "Security & Compliance Disclosures — Synthycon",
    description:
      "Verified security controls, infrastructure certifications, DPDP alignment, and non-diagnostic boundaries of Synthycon.",
  }),
  breadcrumb("/security", [{ name: "Home", path: "" }, { name: "Security" }]),
]);

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans flex flex-col">
      <JsonLd data={securityGraph} />
      <Navbar />

      <main className="flex-1">
        <section className="bg-[#071426] text-white py-14 sm:py-18 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-teal-200">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
              Trust &amp; Transparency
            </div>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight">
              Security, Data Residency &amp; Honest Disclosures
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Hospital IT and procurement teams deserve straight answers instead of borrowed logos. Here is exactly where data lives, who holds which certifications, and what boundaries our software enforces.
            </p>
          </div>
        </section>

        <section className="py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC] border-b border-gray-200">
          <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                <Server className="w-4 h-4 text-teal-700" />
                1. Where Your Data Lives (Mumbai, India)
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">
                Voice orchestration services and clinic databases run in Mumbai (`ap-south-1` / `bom1`) with strict PostgreSQL row-level security (`organization_id`) isolating every clinic. Inbound/outbound call recordings purge automatically after 30 days, and Consultation MOM audio slices are discarded immediately after transcription.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                <FileCheck2 className="w-4 h-4 text-indigo-700" />
                2. Infrastructure Vendor Certifications
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">
                Synthycon runs on <strong className="text-gray-950">Supabase, Vercel, Plivo &amp; Razorpay</strong> — cloud infrastructure independently certified to SOC 2 Type II and ISO 27001. Those certificates belong to our infrastructure providers. Synthycon itself is not yet independently certified and does not issue HIPAA BAAs; our own SOC 2 audit is planned for 2027.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                <HeartPulse className="w-4 h-4 text-rose-700" />
                3. Non-Medical-Device Scope &amp; Dial-108 Rule
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">
                Synthycon handles administrative clinic operations—appointment booking, reminders, consultation MOM notes for doctor sign-off, and review workflows. It does not diagnose, advise, triage, or interpret lab tests. In an emergency, Maya stops booking, instructs the caller to dial 108, and transfers directly to clinic staff.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                <Lock className="w-4 h-4 text-emerald-700" />
                4. Zero-Gating Reviews &amp; Zero-PHI Replies
              </div>
              <p className="text-sm text-gray-700 leading-relaxed">
                In compliance with Google&apos;s User-Contributed Content Policy, every patient receives the exact same Google review link with zero filtering or gating. Public Google Business Profile AI reply drafts also enforce deterministic Zero-PHI guardrails so patient conditions or treatments are never echoed publicly.
              </p>
            </div>
          </div>

          <div className="max-w-4xl mx-auto mt-8 rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs sm:text-sm text-gray-700 space-y-1">
              <div className="font-semibold text-gray-950">
                THERASYNERGY BIOMEDEX LLP · LLPIN: ACJ-4420 · GSTIN: 19AAWFT8498B1Z8
              </div>
              <div>
                Gandhi Nagar Kolkata, Panihati, North 24 Parganas, Kolkata 700114 · Privacy Officer:{" "}
                <a href="mailto:support@synthycon.com" className="text-teal-700 underline">
                  support@synthycon.com
                </a>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/data-deletion"
                className="rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
              >
                DPDP Data Deletion
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA]"
              >
                Contact Legal Team
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
