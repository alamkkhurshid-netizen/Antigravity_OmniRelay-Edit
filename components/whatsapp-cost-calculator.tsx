"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Calculator, CircleHelp, MessageCircleMore, Plus, ShieldCheck, UsersRound, X } from "lucide-react";

type Rate = {
  message_category: string;
  base_rate_paise: number | string;
  platform_fee_paise: number | string;
  source_version: string;
  verification_status?: "draft" | "verified";
};

const WORKING_DAYS = 26;
const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(paise / 100);

function InfoToggle({
  id,
  label,
  active,
  onToggle,
}: {
  id: string;
  label: string;
  active: string | null;
  onToggle: (id: string) => void;
}) {
  const open = active === id;
  return (
    <>
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-label={label}
        aria-expanded={open}
        className="inline-grid size-4 place-items-center rounded-full bg-indigo-50 text-[#2E37A4] hover:bg-indigo-100 cursor-pointer"
      >
        <CircleHelp className="size-3" />
      </button>
      {open && (
        <span className="mt-1.5 block rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-normal leading-relaxed text-slate-700">
          {label}
        </span>
      )}
    </>
  );
}

export function WhatsAppCostCalculator({
  rates,
  variant = "hero",
}: {
  rates: Rate[];
  variant?: "hero" | "header";
}) {
  const [open, setOpen] = useState(false);
  const [patientsPerDay, setPatientsPerDay] = useState(20);
  const [doctors, setDoctors] = useState(1);
  const [campaignAudience, setCampaignAudience] = useState(0);
  const [campaigns, setCampaigns] = useState(1);
  const [followUpPatients, setFollowUpPatients] = useState(0);
  const [medicationMessages, setMedicationMessages] = useState(0);
  const [continuedCareOpen, setContinuedCareOpen] = useState(false);
  const [activeInfo, setActiveInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const rate = (category: string) => rates.find((item) => item.message_category === category);
  // Zero Synthycon markup — direct Meta pass-through base rate only
  const rateValue = (category: string) => Number(rate(category)?.base_rate_paise ?? 0);
  const utility = rateValue("utility");
  const marketing = rateValue("marketing");
  const available = Boolean(rate("utility") && rate("marketing"));

  const monthlyVisits = patientsPerDay * doctors * WORKING_DAYS;
  const coreBookingMessages = monthlyVisits * 3;
  const utilityMessages = coreBookingMessages + followUpPatients + medicationMessages;
  const utilityTotal = utilityMessages * utility;
  const marketingTotal = campaignAudience * campaigns * marketing;
  const beforeTax = utilityTotal + marketingTotal;
  const indicativeTax = Math.round(beforeTax * 0.18);
  const totalWithGst = beforeTax + indicativeTax;
  const perVisitPaise = monthlyVisits > 0 ? totalWithGst / monthlyVisits : 0;
  const isDraft = rates.some((item) => item.verification_status !== "verified");

  const number = (value: string, set: (next: number) => void) => set(Math.max(0, Number(value) || 0));

  const applyPreset = (p: number, d: number, aud: number) => {
    setPatientsPerDay(p);
    setDoctors(d);
    setCampaignAudience(aud);
  };

  const modalNode =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[2px]"
            role="presentation"
            onMouseDown={() => setOpen(false)}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="wa-calculator-title"
              onMouseDown={(event) => event.stopPropagation()}
              className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              {/* Header */}
              <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    0% MARKUP · DIRECT META WABA PLANNER
                  </span>
                  <h2 id="wa-calculator-title" className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
                    Plan a Typical OPD Month
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600">
                    26-day clinic month at Meta&apos;s published India pass-through rate — <strong>you pay Meta directly</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close WABA Calc"
                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </header>

              {/* Scrollable Body */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
                {/* Quick Presets */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-emerald-900">
                    <ShieldCheck className="size-4 shrink-0 text-[#0F766E]" />
                    <span>0% Synthycon Markup on WhatsApp API</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPreset(15, 1, 0)}
                      className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-emerald-100 cursor-pointer"
                    >
                      Solo · 15/day
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset(35, 3, 300)}
                      className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-emerald-100 cursor-pointer"
                    >
                      Polyclinic · 3 Drs
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset(25, 8, 1000)}
                      className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-emerald-100 cursor-pointer"
                    >
                      Hospital · 8 Drs
                    </button>
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
                  {/* Left: Volume Inputs */}
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-semibold text-slate-800">
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <UsersRound className="size-3.5 text-[#2E37A4]" /> Patients / Dr / day
                          </span>
                          <InfoToggle
                            id="patients"
                            label="Average daily flow for one doctor across 26 working days."
                            active={activeInfo}
                            onToggle={(id) => setActiveInfo(activeInfo === id ? null : id)}
                          />
                        </span>
                        <input
                          inputMode="numeric"
                          type="number"
                          min="0"
                          value={patientsPerDay}
                          onChange={(e) => number(e.target.value, setPatientsPerDay)}
                          className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-base font-bold text-slate-900"
                        />
                        <small className="mt-1 block text-xs font-normal text-slate-500">Avg flow per doctor</small>
                      </label>

                      <label className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-semibold text-slate-800">
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <UsersRound className="size-3.5 text-[#2E37A4]" /> Doctors available
                          </span>
                          <InfoToggle
                            id="doctors"
                            label="Multiplies expected daily patient visits across OPD chambers."
                            active={activeInfo}
                            onToggle={(id) => setActiveInfo(activeInfo === id ? null : id)}
                          />
                        </span>
                        <input
                          inputMode="numeric"
                          type="number"
                          min="0"
                          value={doctors}
                          onChange={(e) => number(e.target.value, setDoctors)}
                          className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-base font-bold text-slate-900"
                        />
                        <small className="mt-1 block text-xs font-normal text-slate-500">Active consultants</small>
                      </label>

                      <label className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-semibold text-slate-800">
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <MessageCircleMore className="size-3.5 text-[#0F766E]" /> Marketing audience
                          </span>
                          <InfoToggle
                            id="audience"
                            label="Consented patients receiving optional health camp or recall broadcasts."
                            active={activeInfo}
                            onToggle={(id) => setActiveInfo(activeInfo === id ? null : id)}
                          />
                        </span>
                        <input
                          inputMode="numeric"
                          type="number"
                          min="0"
                          value={campaignAudience}
                          onChange={(e) => number(e.target.value, setCampaignAudience)}
                          className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-base font-bold text-slate-900"
                        />
                        <small className="mt-1 block text-xs font-normal text-slate-500">Opted-in contacts</small>
                      </label>

                      <label className="block rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-semibold text-slate-800">
                        <span className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <MessageCircleMore className="size-3.5 text-[#0F766E]" /> Campaigns / month
                          </span>
                          <InfoToggle
                            id="campaigns"
                            label="Set to 0 when only transactional appointment reminders run."
                            active={activeInfo}
                            onToggle={(id) => setActiveInfo(activeInfo === id ? null : id)}
                          />
                        </span>
                        <input
                          inputMode="numeric"
                          type="number"
                          min="0"
                          value={campaigns}
                          onChange={(e) => number(e.target.value, setCampaigns)}
                          className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-base font-bold text-slate-900"
                        />
                        <small className="mt-1 block text-xs font-normal text-slate-500">Monthly sends</small>
                      </label>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setContinuedCareOpen(!continuedCareOpen)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2E37A4] hover:underline cursor-pointer"
                      >
                        <Plus className={`size-3.5 transition-transform ${continuedCareOpen ? "rotate-45" : ""}`} />
                        {continuedCareOpen ? "Hide continued-care reminders" : "Add follow-up & medication reminders"}
                      </button>

                      {continuedCareOpen && (
                        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                          <label className="block rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800">
                            Follow-up patients / mo
                            <input
                              inputMode="numeric"
                              type="number"
                              min="0"
                              value={followUpPatients}
                              onChange={(e) => number(e.target.value, setFollowUpPatients)}
                              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-bold text-slate-900"
                            />
                          </label>
                          <label className="block rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-800">
                            Dose reminders / mo
                            <input
                              inputMode="numeric"
                              type="number"
                              min="0"
                              value={medicationMessages}
                              onChange={(e) => number(e.target.value, setMedicationMessages)}
                              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm font-bold text-slate-900"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Live Estimate Summary */}
                  <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 text-xs">
                        <span className="font-semibold text-slate-600">Expected Monthly Visits</span>
                        <strong className="text-sm font-bold text-slate-900">{monthlyVisits.toLocaleString("en-IN")}</strong>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Core booking alerts (3×/visit)</span>
                          <b className="text-slate-900">{coreBookingMessages.toLocaleString("en-IN")}</b>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Continued-care reminders</span>
                          <b className="text-slate-900">{(followUpPatients + medicationMessages).toLocaleString("en-IN")}</b>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600">Marketing templates</span>
                          <b className="text-slate-900">{(campaignAudience * campaigns).toLocaleString("en-IN")}</b>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-indigo-200 bg-[#EEF0FA] p-4 space-y-1">
                      <span className="block text-xs font-bold uppercase tracking-wide text-[#2E37A4]">
                        Estimated Direct Meta Spend
                      </span>
                      <b className="block text-2xl font-extrabold text-slate-900">
                        {available ? money(totalWithGst) : "Rates pending"}
                      </b>
                      <small className="block text-xs text-slate-600">
                        {available
                          ? `${money(beforeTax)} + 18% GST · ~${money(perVisitPaise)} per OPD visit`
                          : "Add planning rate cards in owner settings to view INR totals."}
                      </small>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6 text-xs">
                <span className="text-slate-500">
                  {isDraft
                    ? "Using official Meta India planning rates (0% Synthycon markup)."
                    : "Official Meta pass-through estimate (0% Synthycon markup)."}
                </span>
                <div className="flex items-center gap-2.5">
                  <Link
                    href="/app/billing"
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[#2E37A4] hover:bg-indigo-50"
                  >
                    Billing &amp; Wallet →
                  </Link>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-xl bg-[#2E37A4] px-4 py-2 font-semibold text-white hover:bg-[#232a82] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </footer>
            </section>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open WABA Calc"
        className={
          variant === "header"
            ? "or-compact-control hidden h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-slate-50 hover:text-[#0F766E] sm:inline-flex cursor-pointer"
            : "inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-[#0F766E] hover:bg-teal-100 cursor-pointer"
        }
      >
        <Calculator className="size-3.5 text-[#0F766E]" />
        <span>WABA Calc</span>
      </button>
      {modalNode}
    </>
  );
}
