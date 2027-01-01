"use client";

import { useState } from "react";
import { ChevronDown, CheckCircle2 } from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
import { CLINIC_PILLARS } from "@/lib/clinic-pillars-data";

export function PillarExplorer() {
  const [activeId, setActiveId] = useState("");
  const activePillar = CLINIC_PILLARS.find((p) => p.id === activeId) ?? null;

  return (
    <section id="capabilities" className="py-16 px-6 bg-white">
      <div className="max-w-6xl mx-auto">
        <div className="text-center max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087fb9]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#087fb9]">
            <MedicalIcon name="health-dashboard" size={14} />
            Complete 6-Pillar Clinic OS
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Everything Your Clinic Needs: What, Why &amp; How It Delivers ROI
          </h2>
          <p className="mt-3 text-slate-600 text-sm sm:text-base">
            Explore all 6 pillars powering modern Indian clinics, polyclinics, and multi-specialty hospitals.
          </p>
        </div>

        {/* 6-Pillar Tab Switcher */}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {CLINIC_PILLARS.map((pillar) => {
            const isActive = pillar.id === activeId;
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setActiveId(isActive ? "" : pillar.id)}
                className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition ${
                  isActive
                    ? "bg-[#071426] text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {pillar.label}
              </button>
            );
          })}
        </div>

        {/* Active Pillar Panel */}
        {activePillar && (
          <div className="mt-8 rounded-3xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="max-w-3xl">
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{activePillar.headline}</h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600">{activePillar.subheadline}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveId("")}
                className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
            </div>

          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {activePillar.features.map((feat) => (
              <article
                key={feat.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="text-base font-bold text-slate-900">{feat.name}</h4>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        feat.badge === "Coming Soon"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-teal-100 text-teal-800"
                      }`}
                    >
                      {feat.badge ?? "Live"}
                    </span>
                  </div>
                  <dl className="mt-3 space-y-2 text-xs sm:text-sm">
                    <div>
                      <dt className="inline font-semibold text-slate-900">What: </dt>
                      <dd className="inline text-slate-600">{feat.what}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-slate-900">Why: </dt>
                      <dd className="inline text-slate-600">{feat.why}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-slate-900">How: </dt>
                      <dd className="inline text-slate-600">{feat.how}</dd>
                    </div>
                  </dl>
                </div>
                <div className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                  <span>
                    <strong>Value:</strong> {feat.output}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </div>
        )}

        {/* Full Crawlable Matrix Accordion (All 6 Pillars in DOM for SEO & Full Audit) */}
        <details className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <summary className="flex cursor-pointer items-center justify-between text-sm font-bold text-slate-900">
            <span>View Complete All-In-One Feature Breakdown ({CLINIC_PILLARS.reduce((n, p) => n + p.features.length, 0)} Capabilities)</span>
            <ChevronDown className="h-4 w-4 text-slate-500" />
          </summary>
          <div className="mt-5 space-y-6">
            {CLINIC_PILLARS.map((pillar) => (
              <div key={pillar.id}>
                <h4 className="text-sm font-extrabold uppercase tracking-wider text-[#087fb9]">
                  {pillar.label}: {pillar.headline}
                </h4>
                <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3">Feature</th>
                        <th className="py-2.5 px-3">What</th>
                        <th className="py-2.5 px-3">Why</th>
                        <th className="py-2.5 px-3">Tangible Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pillar.features.map((f) => (
                        <tr key={f.id}>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {f.name} {f.badge === "Coming Soon" ? "(Coming Soon)" : ""}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{f.what}</td>
                          <td className="py-2.5 px-3 text-slate-600">{f.why}</td>
                          <td className="py-2.5 px-3 font-medium text-emerald-700">{f.output}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}
