"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, CheckCircle2, QrCode, ShieldCheck, Syringe } from "lucide-react";
import {
  generatePediatricSchedule,
  type ImmunizationProgram,
} from "@/lib/immunization/schedules";

export function IapVaccineCalculator() {
  const [dob, setDob] = useState("2026-08-01");
  const [program, setProgram] = useState<ImmunizationProgram>("iap");

  const milestones = useMemo(
    () => generatePediatricSchedule(dob, program),
    [dob, program]
  );

  // Group concisely by age milestone for crisp showcase display
  const grouped = useMemo(() => {
    const map = new Map<string, { ageLabel: string; dueDate: string; status: string; vaccines: string[] }>();
    for (const m of milestones) {
      const prev = map.get(m.age_label);
      if (prev) {
        prev.vaccines.push(`${m.vaccine_name} (${m.dose_label})`);
      } else {
        map.set(m.age_label, {
          ageLabel: m.age_label,
          dueDate: m.due_date,
          status: m.status,
          vaccines: [`${m.vaccine_name} (${m.dose_label})`],
        });
      }
    }
    return Array.from(map.values());
  }, [milestones]);

  return (
    <section className="mt-14 rounded-3xl border border-slate-200 bg-gradient-to-br from-[#F4FBF9] to-white p-6 sm:p-8 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-teal-800">
            <Syringe className="size-3.5" /> Live Interactive Pediatric Scheduler
          </span>
          <h2 className="mt-3 text-2xl font-extrabold text-slate-900">
            Free Birth-to-12yr IAP &amp; Govt UIP Vaccine Schedule Calculator
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Solo pediatricians, clinics, and maternity hospitals use this same engine inside Synthycon CRM to plot every due dose automatically and trigger WhatsApp &amp; Voice AI reminders + QR Vaccine Certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
              Child Date of Birth
            </label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
              Guideline
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setProgram("iap")}
                className={`rounded-md px-3 py-1.5 cursor-pointer transition ${
                  program === "iap" ? "bg-[#071426] text-white" : "text-slate-600"
                }`}
              >
                Indian IAP
              </button>
              <button
                type="button"
                onClick={() => setProgram("uip")}
                className={`rounded-md px-3 py-1.5 cursor-pointer transition ${
                  program === "uip" ? "bg-[#071426] text-white" : "text-slate-600"
                }`}
              >
                Govt UIP
              </button>
            </div>
          </div>
        </div>
      </div>

      {grouped.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {grouped.slice(0, 9).map((g) => (
            <div
              key={g.ageLabel}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">{g.ageLabel}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    g.status === "overdue"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  <Calendar className="size-3" /> {g.dueDate}
                </span>
              </div>
              <ul className="space-y-1 text-xs text-slate-600">
                {g.vaccines.map((v) => (
                  <li key={v} className="flex items-start gap-1.5">
                    <CheckCircle2 className="size-3.5 text-teal-600 mt-0.5 shrink-0" />
                    <span>{v}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-[11.5px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-slate-900">Sources:</strong>{" "}
          <span title="Indian Academy of Pediatrics Advisory Committee on Vaccines and Immunization Practices">IAP ACVIP (2023–2024 schedule)</span> &amp;{" "}
          <span title="Government of India Universal Immunization Programme">Govt. of India UIP</span>.
        </span>
        <span className="font-medium text-slate-700">
          Informational estimator only — not medical advice. Always confirm due dates &amp; brands with your pediatrician.
        </span>
      </div>

      <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-[#071426] p-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-teal-500/20 text-teal-300 shrink-0">
            <QrCode className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-300">
              <ShieldCheck className="size-3.5" /> Built for Solo Doctors, Pediatric Clinics &amp; Hospital Drives
            </div>
            <p className="mt-0.5 text-xs text-slate-300">
              Track Batch/Lot &amp; Expiry inventory, automate WhatsApp &amp; Voice reminders before every due dose, and issue QR-verified school vaccine cards automatically.
            </p>
          </div>
        </div>
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-teal-400 shrink-0"
        >
          Start Clinic Trial <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
