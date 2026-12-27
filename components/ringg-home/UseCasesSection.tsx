"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  UserCheck,
  ShoppingCart,
  Bell,
  HeartHandshake,
  Star,
  Stethoscope,
  PackageSearch,
  RefreshCw,
  FileText,
  Clock,
  PhoneForwarded,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Loader2,
  PhoneCall,
  MessageCircle,
} from "lucide-react";

type TabKey = "activate" | "retain" | "support";

type UseCaseItem = {
  id: string;
  title: string;
  vertical: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  previewHeader: string;
  previewLang: string;
  dialogue: Array<{ speaker: "maya" | "caller"; text: string }>;
};

const USE_CASES: Record<TabKey, UseCaseItem[]> = {
  activate: [
    {
      id: "booking",
      title: "Appointment booking & rescheduling",
      vertical: "Healthcare",
      desc: "Synthycon Voice answers patient enquiries, checks live doctor slots, and confirms the booking right on the call.",
      icon: CalendarCheck,
      previewHeader: "Hospital OPD Desk",
      previewLang: "EN · HI · BN Live Call",
      dialogue: [
        { speaker: "maya", text: "Namaste! Welcome to Aurelia Medicity. Would you like to book an OPD consultation today?" },
        { speaker: "caller", text: "Haan, Dr. Sengupta ka kal subah ka slot chahiye." },
        { speaker: "maya", text: "Dr. Sengupta is available tomorrow at 11:30 AM in Salt Lake. Locking your slot and sending your WhatsApp Care Pass now." },
      ],
    },
    {
      id: "qualification",
      title: "Discovery & lead qualification",
      vertical: "Clinics & IVF",
      desc: "Calls or answers every ad lead in English, Hindi, or Bengali, qualifies intent, and books high-value consults.",
      icon: UserCheck,
      previewHeader: "IVF & Fertility Desk",
      previewLang: "Bengali · Ad Lead Pickup",
      dialogue: [
        { speaker: "maya", text: "Nomoshkar! Saw your fertility consultation request — prefer Salt Lake or South Kolkata centre?" },
        { speaker: "caller", text: "Salt Lake branch, ei week-er Friday bikal hole bhalo hoy." },
        { speaker: "maya", text: "Friday 4:30 PM confirmed with our senior specialist. Sharing the clinic map and checklist on WhatsApp." },
      ],
    },
    {
      id: "cart",
      title: "High-value procedure & surgery pickup",
      vertical: "Dental, Ortho & IVF",
      desc: "Answer Google & Meta consult leads in <10 seconds in English, Hindi, or regional languages and book specialist evaluations.",
      icon: ShoppingCart,
      previewHeader: "Procedure Inquiry Desk",
      previewLang: "Voice + Pre-Visit Guide",
      dialogue: [
        { speaker: "maya", text: "Hello! Saw your dental implant enquiry — would you like tomorrow's specialist evaluation slot and fee breakdown?" },
        { speaker: "caller", text: "Yes, evening around 6 PM works if Dr. Sen is available." },
        { speaker: "maya", text: "Confirmed for tomorrow 6:00 PM! Sending your clinic pin and estimate PDF on WhatsApp right now." },
      ],
    },
    {
      id: "intake",
      title: "Multi-branch package inquiry",
      vertical: "Diagnostics",
      desc: "Share instant scan pricing, fasting prep rules, and home sample collection bookings across all centres.",
      icon: Stethoscope,
      previewHeader: "Diagnostic Network",
      previewLang: "MRI & Home Collection",
      dialogue: [
        { speaker: "maya", text: "Our MRI Abdomen slot is open tomorrow at 8:15 AM. Note that 6 hours of fasting is required." },
        { speaker: "caller", text: "Okay, book that 8:15 AM slot." },
        { speaker: "maya", text: "Slot locked! I have scheduled an evening fasting reminder on your WhatsApp." },
      ],
    },
  ],
  retain: [
    {
      id: "reminders",
      title: "24h & 2h OPD visit reminders",
      vertical: "Healthcare",
      desc: "Confirm attendance automatically ahead of visits and re-open cancelled slots instantaneously.",
      icon: Bell,
      previewHeader: "24h Reminder Flow",
      previewLang: "Outbound Cached Call",
      dialogue: [
        { speaker: "maya", text: "Hello! Reminder for your 10:30 AM consultation tomorrow at Neoclinic. Shall I keep your slot confirmed?" },
        { speaker: "caller", text: "Yes, I will be on time." },
        { speaker: "maya", text: "Thank you! Your token and directions are pinned on WhatsApp." },
      ],
    },
    {
      id: "carepass",
      title: "Post-discharge & Care Pass follow-up",
      vertical: "Clinics",
      desc: "Deliver 2-page Digital Rx PDFs, dose reminders, and follow-up nudges directly to patients' phones.",
      icon: HeartHandshake,
      previewHeader: "Care Pass Follow-Up",
      previewLang: "Rx + Pill Alarms",
      dialogue: [
        { speaker: "maya", text: "Your Digital Rx from Dr. Roy is ready! Would you like daily morning pill alerts activated on WhatsApp?" },
        { speaker: "caller", text: "Yes please activate morning reminders." },
        { speaker: "maya", text: "Activated! Your 2-page Rx PDF and follow-up date are saved inside your Care Pass." },
      ],
    },
    {
      id: "reviews",
      title: "Automated Google review growth",
      vertical: "Patient Experience",
      desc: "Check in post-visit: escalate operational feedback privately to your manager and send every patient a one-tap Google review link on WhatsApp.",
      icon: Star,
      previewHeader: "Feedback & Review Loop",
      previewLang: "Post-Visit Check-In",
      dialogue: [
        { speaker: "maya", text: "Thank you for visiting today! How did everything go with your consultation on a scale of 1 to 5?" },
        { speaker: "caller", text: "Wait time was zero, 5 out of 5!" },
        { speaker: "maya", text: "Thank you! Sharing our one-tap Google review link on WhatsApp right now." },
      ],
    },
    {
      id: "recall",
      title: "Seasonal & repeat checkup recall",
      vertical: "Preventive Care",
      desc: "Re-engage overdue follow-up patients and repeat buyers automatically on approved WhatsApp templates.",
      icon: RefreshCw,
      previewHeader: "Recall Automation",
      previewLang: "TRAI Hygiene Clean",
      dialogue: [
        { speaker: "maya", text: "Hi! Your 6-month dental checkup is due next week — want me to reserve Saturday morning for you?" },
        { speaker: "caller", text: "Sure, 11 AM works." },
        { speaker: "maya", text: "Reserved Saturday 11:00 AM! Confirmation sent on WhatsApp." },
      ],
    },
  ],
  support: [
    {
      id: "delays",
      title: "OT delay & instant rescheduling",
      vertical: "Specialty Hospitals",
      desc: "Notify affected patients automatically if a surgeon runs late and shift slots with zero front-desk chaos.",
      icon: Clock,
      previewHeader: "Schedule Update Desk",
      previewLang: "1-Click Broadcast + Voice",
      dialogue: [
        { speaker: "maya", text: "Quick update: Dr. Sen's OPD is shifted by 45 minutes today due to an OT procedure. Keep your shifted slot?" },
        { speaker: "caller", text: "Yes, 12:15 PM works well." },
        { speaker: "maya", text: "Updated! Your revised arrival token is now live on your Care Pass." },
      ],
    },
    {
      id: "orderstatus",
      title: "Lab report readiness & repeat test alerts",
      vertical: "Pathology & Labs",
      desc: "Resolve report-ready calls, fasting rules, and tariff questions 24/7 directly from your clinic's approved knowledge base.",
      icon: PackageSearch,
      previewHeader: "Diagnostics Helpdesk",
      previewLang: "Report & Tariff Sync",
      dialogue: [
        { speaker: "maya", text: "Your HbA1c & Thyroid report #4821 is ready! Shall I send the verified PDF to your WhatsApp?" },
        { speaker: "caller", text: "Yes, please send it now." },
        { speaker: "maya", text: "Sent! I also shared Dr. Sen's earliest evening review slot if you'd like to discuss the report." },
      ],
    },
    {
      id: "escalation",
      title: "Dial-108 bypass & warm desk transfer",
      vertical: "Clinical Safety",
      desc: "Emergencies bypass the booking flow immediately: Maya tells callers to dial 108 and rings your staff.",
      icon: PhoneForwarded,
      previewHeader: "Safety Guardrail",
      previewLang: "Non-Diagnostic Escalation",
      dialogue: [
        { speaker: "caller", text: "Meri mother ko severe chest pain ho raha hai." },
        { speaker: "maya", text: "Please call 108 emergency services or visit the nearest ER immediately. Connecting you to our duty desk right now." },
        { speaker: "maya", text: "Urgent priority alert dispatched to Centre Head & Reception." },
      ],
    },
    {
      id: "brochure",
      title: "PDF package & tariff brochure dispatch",
      vertical: "Clinics & Service Teams",
      desc: "Send approved health checkup cards, doctor timings, or service brochures right during an active voice call.",
      icon: FileText,
      previewHeader: "Voice-to-WhatsApp Kit",
      previewLang: "Instant Document Push",
      dialogue: [
        { speaker: "caller", text: "Can you share full package pricing and doctor timings?" },
        { speaker: "maya", text: "Sending our verified brochure PDF and live booking link directly to your WhatsApp now!" },
        { speaker: "maya", text: "You can tap any doctor inside the link to lock a slot." },
      ],
    },
  ],
};

const TAB_ORDER: TabKey[] = ["activate", "retain", "support"];

export function UseCasesSection() {
  const [selection, setSelection] = useState<{ tab: TabKey; id: string }>({
    tab: "activate",
    id: USE_CASES.activate[0].id,
  });
  const [stageMode, setStageMode] = useState<"preview" | "custom_form">("preview");
  const [autoCycle, setAutoCycle] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!autoCycle || hovered || stageMode === "custom_form") return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setSelection((prev) => {
        const list = USE_CASES[prev.tab];
        const idx = list.findIndex((i) => i.id === prev.id);
        if (idx >= 0 && idx < list.length - 1) {
          return { tab: prev.tab, id: list[idx + 1].id };
        }
        const nextTab = TAB_ORDER[(TAB_ORDER.indexOf(prev.tab) + 1) % TAB_ORDER.length];
        return { tab: nextTab, id: USE_CASES[nextTab][0].id };
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoCycle, hovered, stageMode]);

  // Stylish custom voice flow request form state
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState("Healthcare & Clinics");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [workflowGoal, setWorkflowGoal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<{ requestCode: string; e164: string } | null>(null);

  const tab = selection.tab;
  const items = USE_CASES[tab];
  const selectedItem = items.find((item) => item.id === selection.id) ?? items[0];

  const handleTabSwitch = (nextTab: TabKey) => {
    setSelection({ tab: nextTab, id: USE_CASES[nextTab][0].id });
    setStageMode("preview");
    setAutoCycle(false);
  };

  const handleCustomFlowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/custom-flow-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessName,
          industry,
          countryCode,
          phone,
          workflowGoal,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        requestCode?: string;
        e164?: string;
      };
      if (!res.ok || !json.success) {
        setFormError(json.error || "Please check your details and try again.");
        return;
      }
      setFormSuccess({
        requestCode: json.requestCode || "FLW-SAVED",
        e164: json.e164 || `${countryCode}${phone}`,
      });
    } catch {
      setFormError("Network error submitting your custom flow request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="custom-voice-flow"
      className="bg-white py-18 sm:py-22 px-4 sm:px-6 lg:px-8 border-b border-gray-100"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* LEFT COLUMN: Use-Case Tabs & Accordion List */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-600 shrink-0" />
              <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
                Synthycon Voice &amp; Flow for every use case
              </h2>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">
              Live out of the box for clinics, hospitals &amp; diagnostics — and customizable for hospitality, retail, and multi-branch service teams.
            </p>

            <div
              role="tablist"
              aria-label="Workflow categories"
              className="inline-flex rounded-full border border-gray-200 bg-gray-50 p-1"
            >
              {(["activate", "retain", "support"] as const).map((key) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTabSwitch(key)}
                    className={`rounded-full px-5 py-1.5 text-sm font-medium capitalize transition-colors cursor-pointer ${
                      active ? "bg-white text-gray-950 shadow-xs" : "text-gray-600 hover:text-gray-950"
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-gray-200 border-t border-b border-gray-200">
            {items.map((item) => {
              const Icon = item.icon;
              const isSelected = selectedItem.id === item.id;
              return (
                <div key={item.id} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isSelected}
                    onClick={() => {
                      setSelection({ tab, id: item.id });
                      setStageMode("preview");
                      setAutoCycle(false);
                    }}
                    className="w-full text-left flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-4 group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? "border-[#071426] bg-[#071426] text-white"
                            : "border-gray-200 bg-gray-50 text-gray-700 group-hover:border-gray-300"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span
                        className={`text-sm sm:text-base font-medium transition-colors ${
                          isSelected ? "text-gray-950 font-semibold" : "text-gray-800 group-hover:text-gray-950"
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>

                    <span className="shrink-0 rounded-full border border-gray-200 bg-gray-50 px-3 py-0.5 text-xs font-medium text-gray-600 ml-11 sm:ml-0">
                      {item.vertical}
                    </span>
                  </button>

                  {isSelected && (
                    <div className="mt-3 pl-11 pr-2 space-y-2.5">
                      <p className="text-sm text-gray-600 leading-relaxed">{item.desc}</p>
                      <button
                        type="button"
                        onClick={() => setStageMode("custom_form")}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 transition-colors cursor-pointer"
                      >
                        <span>Customize this flow for your business</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Stylish BorderBeam Stage (Live Call Flow + Build Custom Voice Flow Contact Form) */}
        <div className="lg:col-span-6">
          <div className="synthycon-border-beam-wrap rounded-3xl bg-gray-200/80 shadow-xl shadow-gray-200/60">
            <div className="relative z-10 rounded-[22px] bg-white overflow-hidden">
              {/* Top Mode Switch Bar */}
              <div className="border-b border-gray-100 bg-gray-50/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Preview or custom setup"
                  className="inline-flex rounded-full border border-gray-200 bg-white p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={stageMode === "preview"}
                    onClick={() => setStageMode("preview")}
                    className={`rounded-full px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                      stageMode === "preview"
                        ? "bg-[#071426] text-white"
                        : "text-gray-600 hover:text-gray-950"
                    }`}
                  >
                    Live Call Preview
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={stageMode === "custom_form"}
                    onClick={() => setStageMode("custom_form")}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                      stageMode === "custom_form"
                        ? "bg-teal-700 text-white"
                        : "text-gray-600 hover:text-gray-950"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    Build Custom Voice Flow
                  </button>
                </div>

                <span className="text-xs font-mono text-gray-600">
                  {stageMode === "preview" ? selectedItem.previewLang : "Tailored Setup"}
                </span>
              </div>

              {stageMode === "preview" ? (
                /* Ringg-style Clean Dotted Stage Phone Dialogue Card */
                <div
                  className="p-6 sm:p-8 min-h-[430px] flex flex-col justify-between"
                  style={{
                    backgroundImage: "radial-gradient(#E5E7EB 1px, transparent 1px)",
                    backgroundSize: "18px 18px",
                  }}
                >
                  <div className="max-w-sm mx-auto w-full rounded-[28px] border border-gray-200 bg-white shadow-lg overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center text-xs font-bold">
                          S
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-gray-950">{selectedItem.previewHeader}</div>
                          <div className="inline-flex items-center gap-1 text-xs text-emerald-600 font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Synthycon Voice · Live Flow
                          </div>
                        </div>
                      </div>
                      <PhoneCall className="w-4 h-4 text-gray-400" />
                    </div>

                    <div className="p-4 space-y-3 bg-white">
                      {selectedItem.dialogue.map((msg, i) => (
                        <div
                          key={i}
                          className={`flex ${msg.speaker === "caller" ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              msg.speaker === "caller"
                                ? "bg-gray-950 text-white rounded-br-sm"
                                : "bg-gray-100 text-gray-800 rounded-bl-sm"
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Clear bottom callout inviting custom workflow request */}
                  <div className="mt-6 rounded-2xl border border-gray-200 bg-white/95 backdrop-blur-xs p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div>
                      <div className="text-xs font-semibold text-gray-950">
                        Need a custom Synthycon Voice flow for your business?
                      </div>
                      <div className="text-xs text-gray-500">
                        Share your routing rules, languages &amp; CRM — we build it for you.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStageMode("custom_form")}
                      className="synthycon-shimmer-btn shrink-0 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      Build Custom Flow →
                    </button>
                  </div>
                </div>
              ) : (
                /* Stylish "Build Your Custom Synthycon Voice Flow" Contact Form */
                <div className="p-6 sm:p-8 min-h-[430px]">
                  {!formSuccess ? (
                    <div className="space-y-5">
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                          <Sparkles className="w-3 h-3" />
                          Custom Workflow Architecture
                        </div>
                        <h3 className="text-xl font-semibold tracking-tight text-gray-950">
                          Build your custom Synthycon Voice flow
                        </h3>
                        <p className="text-xs text-gray-500 leading-relaxed">
                          Tell us your industry, languages, and target workflow (bookings, recalls, orders, or support) — our engineering team configures it directly on top of your existing tools.
                        </p>
                      </div>

                      <form onSubmit={handleCustomFlowSubmit} className="space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            required
                            aria-label="Your Name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Your Name *"
                            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                          />
                          <input
                            type="text"
                            required
                            aria-label="Clinic or Business Name"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder="Clinic or Business Name *"
                            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <select
                            aria-label="Select industry"
                            value={industry}
                            onChange={(e) => setIndustry(e.target.value)}
                            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                          >
                            <option value="Healthcare & Clinics">Healthcare &amp; Clinics</option>
                            <option value="Diagnostics & Pathology">Diagnostics &amp; Pathology</option>
                            <option value="IVF & Specialty Hospitals">IVF &amp; Specialty Hospitals</option>
                            <option value="Dental & Procedure Centres">Dental &amp; Procedure Centres</option>
                            <option value="Retail & E-Commerce">Retail &amp; E-Commerce</option>
                            <option value="Hospitality & Travel">Hospitality &amp; Travel</option>
                            <option value="Other Service Business">Other Service Business</option>
                          </select>

                          <div className="flex gap-1.5">
                            <select
                              aria-label="Country code"
                              value={countryCode}
                              onChange={(e) => setCountryCode(e.target.value)}
                              className="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-2.5 text-xs font-medium text-gray-800 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none shrink-0"
                            >
                              <option value="+91">🇮🇳 +91</option>
                              <option value="+1">🇺🇸 +1</option>
                              <option value="+44">🇬🇧 +44</option>
                              <option value="+971">🇦🇪 +971</option>
                              <option value="+880">🇧🇩 +880</option>
                              <option value="+65">🇸🇬 +65</option>
                            </select>
                            <input
                              type="tel"
                              required
                              aria-label="WhatsApp or Mobile Number"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="WhatsApp / Mobile *"
                              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                            />
                          </div>
                        </div>

                        <textarea
                          rows={3}
                          required
                          aria-label="Ideal voice and WhatsApp workflow"
                          value={workflowGoal}
                          onChange={(e) => setWorkflowGoal(e.target.value)}
                          placeholder="Describe your ideal voice & WhatsApp flow (e.g., 24/7 Hindi/English booking + 24h reminder + HMS sync) *"
                          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none resize-none"
                        />

                        {formError && (
                          <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
                            {formError}
                          </p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="submit"
                            disabled={submitting}
                            className="synthycon-shimmer-btn w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
                          >
                            {submitting ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Submitting...
                              </>
                            ) : (
                              <>
                                <span>Direct Submit</span>
                                <ArrowRight className="w-4 h-4" />
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const text = `Hi Synthycon Team, I want a custom voice & WhatsApp workflow.\nName: ${name || "-"}\nBusiness: ${businessName || "-"}\nIndustry: ${industry}\nPhone: ${countryCode} ${phone || "-"}\nGoal: ${workflowGoal || "-"}`;
                              window.open(
                                `https://wa.me/919330483304?text=${encodeURIComponent(text)}`,
                                "_blank",
                                "noopener,noreferrer"
                              );
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4 text-emerald-600" />
                            <span>Send on WhatsApp</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  ) : (
                    <div className="py-12 text-center space-y-4">
                      <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>
                      <div className="space-y-1">
                        <div className="font-mono text-xs font-semibold text-teal-700">
                          REQUEST RECEIVED · {formSuccess.requestCode}
                        </div>
                        <h3 className="text-xl font-semibold text-gray-950">
                          Custom Voice Flow Brief Logged
                        </h3>
                        <p className="text-sm text-gray-500 max-w-sm mx-auto leading-relaxed">
                          Thank you, <span className="font-medium text-gray-900">{name}</span>. Our solutions team will connect with{" "}
                          <span className="font-medium text-gray-900">{businessName}</span> on{" "}
                          <span className="font-mono">{formSuccess.e164}</span>.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <Link
                          href="/book-a-demo"
                          className="rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-5 py-2 text-xs font-semibold text-white transition-colors"
                        >
                          Schedule Google Meet / Zoom →
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setFormSuccess(null);
                            setWorkflowGoal("");
                          }}
                          className="rounded-full border border-gray-200 px-5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                        >
                          Submit Another Workflow
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
