"use client";

import Link from "next/link";
import { Download, FileBarChart2 } from "lucide-react";
import { DateRangeKey, DoctorResource } from "@/lib/analytics-engine";
import { WhatsAppLiveCounter } from "@/app/app/analytics/whatsapp-live-counter";

interface ExecutiveHeaderProps {
  clinicName: string;
  organizationId: string;
  initialWhatsappCounts: { messages: number; estimatedCostPaise: number };
  range: DateRangeKey;
  handleRangeChange: (val: DateRangeKey) => void;
  selectedDoctor: string;
  handleDoctorChange: (val: string) => void;
  doctors: DoctorResource[];
  downloadCsv: () => void;
}

export function ExecutiveHeader({
  clinicName, organizationId, initialWhatsappCounts,
  range, handleRangeChange, selectedDoctor, handleDoctorChange,
  doctors, downloadCsv
}: ExecutiveHeaderProps) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/90 bg-white px-6 py-5 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 max-w-xl">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#2E37A4]/15 bg-[#EEF0FA] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#2E37A4] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
            CLINIC INTELLIGENCE &amp; VALUE ENGINE
          </span>
        </div>
        <h1 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {clinicName ? `${clinicName.trim()} — Operations & Value Analytics` : "Operations & Value Analytics"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 font-medium">
          Verified operational facts, queue delay benchmarks, and automated staff time savings.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <WhatsAppLiveCounter 
          organizationId={organizationId} 
          initialCounts={initialWhatsappCounts} 
        />

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
          {(
            [
              ["today", "Today"],
              ["7d", "7 Days"],
              ["30d", "30 Days"],
              ["month", "This Month"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleRangeChange(key)}
              className={`rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                range === key
                  ? "bg-white text-[#2E37A4] shadow-2xs font-bold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={selectedDoctor}
          onChange={(e) => handleDoctorChange(e.target.value)}
          aria-label="Filter by doctor"
          className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors focus:border-[#2E37A4] focus:outline-none cursor-pointer"
        >
          <option value="all">
            All Doctors ({doctors.length})
          </option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <Link
          href="/app/reports"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
        >
          <FileBarChart2 className="size-3.5 text-[#2E37A4]" />
          <span>View Reports →</span>
        </Link>

        <button
          type="button"
          onClick={downloadCsv}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#2E37A4] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#232a82] cursor-pointer"
        >
          <Download className="size-3.5" />
          <span>Export CSV</span>
        </button>
      </div>
    </section>
  );
}
