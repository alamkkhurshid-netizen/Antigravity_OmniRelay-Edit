"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Flame,
  Loader2,
  Pause,
  PhoneCall,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  Wallet,
} from "lucide-react";
import {
  AI_VOICE_REMINDER_TEMPLATES,
  AI_VOICE_TONE_LABELS,
  PATIENT_VOICE_PACKS,
  type AiReminderCategory,
  type AiReminderTone,
  type Call2Mode,
} from "@/lib/patient/ai-voice-reminders";

interface WalletState {
  balance_paise: number;
  active_rate_per_min_paise: number;
  trial_bonus_granted?: boolean;
  total_calls_completed?: number;
  total_recharged_paise?: number;
}

interface FamilyMemberOption {
  id: string;
  full_name: string;
  relation: string;
  phone_e164?: string | null;
  phone_verified_at?: string | null;
  opted_out_at?: string | null;
}

interface ReminderRow {
  id: string;
  caller_display_name: string;
  title: string;
  category: AiReminderCategory;
  tone_style: AiReminderTone;
  template_id: string | null;
  custom_script: string;
  schedule_time: string;
  call_2_enabled: boolean;
  call_2_mode: Call2Mode;
  call_2_delay_minutes: number;
  active: boolean;
  streak_count: number;
  target_family_member_id?: string | null;
  target_phone_e164?: string | null;
}

interface CallRunRow {
  id: string;
  reminder_id: string;
  run_date: string;
  call_stage: number;
  scheduled_for: string;
  status: string;
  duration_seconds: number;
  billed_pulses: number;
  billed_paise: number;
  created_at: string;
}

export function AiVoiceRemindersPanel({
  defaultName,
  presetRequest,
}: {
  defaultName?: string;
  presetRequest?: { templateId: string; scheduleTime?: string; nonce: number } | null;
}) {
  const firstDefault = String(defaultName || "").trim().split(/\s+/)[0] || "Champion";

  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [telecomMode, setTelecomMode] = useState<"live" | "sandbox">("sandbox");
  const [wallet, setWallet] = useState<WalletState>({
    balance_paise: 2000,
    active_rate_per_min_paise: 399,
    trial_bonus_granted: true,
    total_calls_completed: 0,
  });
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberOption[]>([]);
  const [recentRuns, setRecentRuns] = useState<CallRunRow[]>([]);
  const [transactions, setTransactions] = useState<Array<{
    id: string;
    tx_type: string;
    amount_paise: number;
    total_paid_paise?: number | null;
    status: string;
    created_at: string;
  }>>([]);

  const [showBuilder, setShowBuilder] = useState(false);
  const [showRecharge, setShowRecharge] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>("");

  // Form states
  const [targetFamilyMemberId, setTargetFamilyMemberId] = useState<string>("");
  const [callerName, setCallerName] = useState(firstDefault);
  const [selectedTemplateId, setSelectedTemplateId] = useState("wakeup_beast");
  const [title, setTitle] = useState("5 AM Workout & Wake-Up");
  const [category, setCategory] = useState<AiReminderCategory>("workout");
  const [toneStyle, setToneStyle] = useState<AiReminderTone>("high_energy_coach");
  const [scheduleTime, setScheduleTime] = useState("05:00");
  const [scheduleDate, setScheduleDate] = useState("");
  const [customScript, setCustomScript] = useState(AI_VOICE_REMINDER_TEMPLATES[0].scriptTemplate);
  const [call2Enabled, setCall2Enabled] = useState(true);
  const [call2Mode, setCall2Mode] = useState<Call2Mode>("always_confirm");
  const [call2Delay, setCall2Delay] = useState(15);

  const loadData = useCallback(async () => {
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", { cache: "no-store" });
      if (resp.status === 401 || resp.status === 403) {
        setIsDemoMode(true);
        setLoading(false);
        return;
      }
      if (!resp.ok) {
        setLoading(false);
        return;
      }
      const data = await resp.json();
      setIsDemoMode(false);
      setTelecomMode(data.telecomMode === "live" ? "live" : "sandbox");
      if (data.wallet) setWallet(data.wallet);
      setReminders(Array.isArray(data.reminders) ? data.reminders : []);
      setFamilyMembers(Array.isArray(data.familyMembers) ? data.familyMembers : []);
      setRecentRuns(Array.isArray(data.recentRuns) ? data.recentRuns : []);
      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
    } catch {
      // ignore transient offline state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  // Verify Cashfree redirect returns (?wallet_order_id=...) automatically on return
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const walletOrderId = params.get("wallet_order_id");
    if (!walletOrderId) return;
    let cancelled = false;
    (async () => {
      try {
        const vResp = await fetch("/api/patient/ai-voice-wallet/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: walletOrderId }),
        });
        const vJson = await vResp.json().catch(() => ({}));
        if (cancelled) return;
        if (vResp.ok) {
          setNotice(`Wallet recharged! New balance: ₹${((vJson.result?.balance_paise ?? 0) / 100).toFixed(2)}.`);
          params.delete("wallet_order_id");
          const nextSearch = params.toString();
          window.history.replaceState({}, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
          await loadData();
        } else {
          setNotice(vJson.error || "Payment verification pending.");
        }
      } catch {
        // ignore transient verify error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const applyTemplate = useCallback((tplId: string) => {
    setSelectedTemplateId(tplId);
    if (tplId === "custom") {
      setCategory("custom");
      setTitle("Personal AI Reminder");
      setCustomScript(
        `Hey {{name}}, this is your custom Synthycon reminder! Stay focused and complete your task now.`
      );
      return;
    }
    const found = AI_VOICE_REMINDER_TEMPLATES.find((t) => t.id === tplId);
    if (!found) return;
    setCategory(found.category);
    setToneStyle(found.defaultTone);
    setScheduleTime(found.defaultTime);
    setCall2Delay(found.defaultDelayMin);
    setCall2Mode(found.call2Mode);
    setTitle(found.label);
    setCustomScript(found.scriptTemplate);
  }, []);

  useEffect(() => {
    if (!presetRequest) return;
    const timer = window.setTimeout(() => {
      setShowBuilder(true);
      setShowRecharge(false);
      applyTemplate(presetRequest.templateId);
      if (presetRequest.scheduleTime) {
        setScheduleTime(presetRequest.scheduleTime);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applyTemplate, presetRequest]);

  async function handleCreateReminder(e: React.FormEvent) {
    e.preventDefault();
    if (isDemoMode) {
      setNotice("Preview mode: log in with your Care Pass link to activate live morning AI calls.");
      return;
    }
    setBusyId("create");
    setNotice("");
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          callerDisplayName: callerName,
          title,
          category,
          toneStyle,
          templateId: selectedTemplateId,
          customScript,
          scheduleTime,
          scheduleDate: scheduleDate || null,
          call2Enabled,
          call2Mode,
          call2DelayMinutes: call2Delay,
          targetFamilyMemberId: targetFamilyMemberId || null,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setNotice(json.error || "Could not create reminder.");
        return;
      }
      setShowBuilder(false);
      setNotice(`Saved "${title}" for ${scheduleTime} IST with 2-Call Confirmation!`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleTestCall(remId: string) {
    if (isDemoMode) {
      setNotice("Preview mode: open your verified Care Pass to test a call.");
      return;
    }
    setBusyId(`test_${remId}`);
    setNotice("");
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_call_now", reminderId: remId }),
      });
      const json = await resp.json();
      setNotice(
        json.dispatch?.detail ||
          (resp.ok
            ? `Call dispatched (${json.dispatch?.mode || telecomMode})!`
            : json.error || "Could not start test call.")
      );
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(rem: ReminderRow) {
    if (isDemoMode) return;
    setBusyId(`toggle_${rem.id}`);
    try {
      await fetch("/api/patient/ai-voice-reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: rem.id, active: !rem.active }),
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (isDemoMode) return;
    setBusyId(`del_${id}`);
    try {
      await fetch(`/api/patient/ai-voice-reminders?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRechargePack(packId: string) {
    if (isDemoMode) {
      setNotice("Preview mode: open your verified Care Pass link to recharge via UPI.");
      return;
    }
    setBusyId(`pack_${packId}`);
    setNotice("");
    try {
      const resp = await fetch("/api/patient/ai-voice-wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pack_id: packId,
          return_path: typeof window !== "undefined" ? window.location.pathname : "/patient",
        }),
      });
      const order = await resp.json();
      if (!resp.ok) {
        setNotice(order.error || "Recharge checkout failed.");
        return;
      }

      if (order.gateway === "cashfree" && order.payment_session_id) {
        if (!(window as any).Cashfree) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Cashfree could not load"));
            document.head.appendChild(s);
          });
        }
        const cf = (window as any).Cashfree({ mode: order.mode || "production" });
        const result = await cf.checkout({
          paymentSessionId: order.payment_session_id,
          redirectTarget: "_modal",
        });
        if (!result?.error) {
          const vResp = await fetch("/api/patient/ai-voice-wallet/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ order_id: order.order_id }),
          });
          const vJson = await vResp.json();
          if (vResp.ok) {
            setShowRecharge(false);
            setNotice(`Wallet recharged! New balance: ₹${((vJson.result?.balance_paise ?? 0) / 100).toFixed(2)}.`);
            await loadData();
          } else {
            setNotice(vJson.error || "Verification pending.");
          }
        }
      } else if (order.gateway === "razorpay" && order.order_id) {
        if (!(window as any).Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://checkout.razorpay.com/v1/checkout.js";
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Razorpay could not load"));
            document.head.appendChild(s);
          });
        }
        const rzp = new (window as any).Razorpay({
          key: order.key_id,
          amount: order.amount_paise,
          currency: "INR",
          name: "Synthycon AI Call Coach",
          description: order.pack_name,
          order_id: order.order_id,
          handler: async (res: any) => {
            const vResp = await fetch("/api/patient/ai-voice-wallet/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(res),
            });
            if (vResp.ok) {
              setShowRecharge(false);
              setNotice("Wallet recharged successfully!");
              await loadData();
            }
          },
        });
        rzp.open();
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not open recharge gateway.");
    } finally {
      setBusyId(null);
    }
  }

  const ratePerMinInr = (wallet.active_rate_per_min_paise / 100).toFixed(2);
  const pulseInr = (Math.ceil(wallet.active_rate_per_min_paise / 2) / 100).toFixed(2);

  return (
    <div className="bg-white rounded-2xl border border-[#E8F3F1] shadow-sm overflow-hidden">
      {/* Dark Prepaid Wallet + Voice Coach Header */}
      <div className="bg-gradient-to-br from-[#071426] via-[#0E2439] to-[#134E4A] text-white p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-teal-300">
                <PhoneCall className="w-3.5 h-3.5" /> Personal AI Voice Call Coach
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-teal-100">
                {telecomMode === "live" ? "Live Calls" : "Sandbox Ready"}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-1">
              5 AM workout wake-up, motivational pep talk, tasks &amp; medicine calls in your name — with 2-Call Confirmation.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-300 flex items-center justify-end gap-1">
              <Wallet className="w-3 h-3 text-amber-300" /> Voice Wallet
            </div>
            <div className="text-xl font-bold text-white leading-tight">
              ₹{(wallet.balance_paise / 100).toFixed(2)}
            </div>
            <div className="text-[10px] text-teal-200">
              ₹{ratePerMinInr}/min · ₹{pulseInr}/30s
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowBuilder((v) => !v);
              setShowRecharge(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#199A8E] hover:bg-[#148278] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition"
          >
            <Plus className="w-3.5 h-3.5" />
            {showBuilder ? "Close Builder" : "New AI Call Schedule"}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowRecharge((v) => !v);
              setShowBuilder(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer transition"
          >
            <Wallet className="w-3.5 h-3.5 text-amber-300" />
            {showRecharge ? "Hide Packs" : "Recharge Wallet (UPI)"}
          </button>
        </div>
      </div>

      {notice && (
        <div className="mx-4 mt-3 rounded-xl bg-teal-50 border border-teal-200 px-3 py-2 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* Wallet Recharge Packs Drawer */}
      {showRecharge && (
        <div className="p-4 border-b border-[#E8F3F1] bg-slate-50/70 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900">
              Choose Voice Recharge Pack (Billed in 30s Pulses · Unanswered Calls = ₹0)
            </h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {PATIENT_VOICE_PACKS.map((pack) => (
              <div
                key={pack.id}
                className={`rounded-xl border p-3 bg-white space-y-2 ${
                  pack.badge ? "border-[#199A8E] shadow-xs" : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900">{pack.name}</span>
                  {pack.badge && (
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[9.5px] font-bold text-teal-900">
                      {pack.badge}
                    </span>
                  )}
                </div>
                <div className="text-lg font-extrabold text-[#199A8E]">
                  ₹{pack.baseAmountInr} <span className="text-[10px] font-medium text-slate-500">+ GST</span>
                </div>
                <ul className="space-y-1 text-[10.5px] text-slate-600">
                  {pack.highlights.map((h) => (
                    <li key={h} className="flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-[#199A8E] shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={busyId === `pack_${pack.id}`}
                  onClick={() => void handleRechargePack(pack.id)}
                  className="w-full rounded-lg bg-[#071426] hover:bg-slate-800 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  {busyId === `pack_${pack.id}` ? "Opening Checkout..." : `Add ₹${pack.baseAmountInr}`}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom / Template AI Call Builder Form */}
      {showBuilder && (
        <form onSubmit={handleCreateReminder} className="p-4 border-b border-[#E8F3F1] bg-[#FBFBFB] space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Who is this AI call for?
            </label>
            <select
              value={targetFamilyMemberId}
              onChange={(e) => {
                const nextId = e.target.value;
                setTargetFamilyMemberId(nextId);
                if (!nextId) {
                  setCallerName(firstDefault);
                } else {
                  const fam = familyMembers.find((f) => f.id === nextId);
                  if (fam) {
                    setCallerName(fam.full_name.trim().split(/\s+/)[0] || fam.full_name);
                  }
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">Myself (My registered number)</option>
              {familyMembers.map((fam) => {
                const isVerified = Boolean(fam.phone_e164 && fam.phone_verified_at && !fam.opted_out_at);
                const hasRecharged = Number(wallet.total_recharged_paise ?? 0) > 0;
                const disabled = !isVerified || !hasRecharged;
                const statusLabel = fam.opted_out_at
                  ? "Opted out"
                  : !fam.phone_e164
                  ? "No phone added"
                  : !fam.phone_verified_at
                  ? "Verify WhatsApp OTP first"
                  : !hasRecharged
                  ? "Recharge ₹99+ to unlock"
                  : fam.phone_e164;
                return (
                  <option key={fam.id} value={fam.id} disabled={disabled}>
                    {fam.full_name} ({fam.relation}) · {statusLabel}
                  </option>
                );
              })}
            </select>
            {Number(wallet.total_recharged_paise ?? 0) <= 0 && familyMembers.length > 0 && (
              <p className="mt-1 text-[10px] text-amber-700 font-medium">
                Free ₹20 trial calls your own number only. Recharge ₹99+ to call verified family members.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Name AI Should Call You
              </label>
              <input
                type="text"
                required
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                placeholder="e.g. Khurshid"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Call Time (IST)
              </label>
              <input
                type="time"
                required
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Schedule Frequency
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setScheduleDate("")}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                    !scheduleDate
                      ? "bg-[#071426] text-white border-[#071426]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  Repeat Daily
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!scheduleDate) {
                      setScheduleDate(new Date().toISOString().slice(0, 10));
                    }
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                    scheduleDate
                      ? "bg-[#199A8E] text-white border-[#199A8E]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  Specific Date
                </button>
              </div>
            </div>
            {scheduleDate && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Reminder Date (Birthday / Event / Visit)
                </label>
                <input
                  type="date"
                  required
                  value={scheduleDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Readymade Templates or Write Custom
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AI_VOICE_REMINDER_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                    selectedTemplateId === tpl.id
                      ? "bg-[#199A8E] text-white border-[#199A8E]"
                      : "bg-white text-slate-700 border-slate-200 hover:border-[#199A8E]"
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyTemplate("custom")}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition ${
                  selectedTemplateId === "custom"
                    ? "bg-[#071426] text-white border-[#071426]"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                + Custom Message
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Reminder Label
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Voice Tone &amp; Energy
              </label>
              <select
                value={toneStyle}
                onChange={(e) => setToneStyle(e.target.value as AiReminderTone)}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {(Object.keys(AI_VOICE_TONE_LABELS) as AiReminderTone[]).map((tKey) => (
                  <option key={tKey} value={tKey}>
                    {AI_VOICE_TONE_LABELS[tKey].title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Spoken Script (<code className="text-[10px]">{"{{name}}"}</code> auto-fills {callerName})
            </label>
            <textarea
              rows={3}
              required
              value={customScript}
              onChange={(e) => setCustomScript(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900"
            />
          </div>

          {/* 2-Call Confirmation Cadence Card */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#199A8E]" />
                Enable Call 2 Confirmation Check-In
              </span>
              <input
                type="checkbox"
                checked={call2Enabled}
                onChange={(e) => setCall2Enabled(e.target.checked)}
                className="h-4 w-4 accent-[#199A8E]"
              />
            </label>
            {call2Enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                    Call 2 Behavior
                  </label>
                  <select
                    value={call2Mode}
                    onChange={(e) => setCall2Mode(e.target.value as Call2Mode)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="always_confirm">Strict 2-Call (Always confirm completion)</option>
                    <option value="retry_if_unconfirmed">Smart Save (Only call if Call 1 unconfirmed)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                    Interval After Call 1
                  </label>
                  <select
                    value={call2Delay}
                    onChange={(e) => setCall2Delay(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  >
                    <option value={10}>+10 minutes</option>
                    <option value={15}>+15 minutes (Recommended)</option>
                    <option value={20}>+20 minutes</option>
                    <option value={30}>+30 minutes</option>
                    <option value={60}>+60 minutes</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <p className="text-[10.5px] text-slate-500">
            By saving, you consent to receive personal scheduled AI calls at your chosen hour (including early mornings). Press 9 on any call to pause tomorrow.
          </p>

          <button
            type="submit"
            disabled={busyId === "create"}
            className="w-full rounded-xl bg-[#199A8E] hover:bg-[#148278] py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {busyId === "create" ? "Saving AI Call Schedule..." : "Save 2-Call AI Reminder"}
          </button>
        </form>
      )}

      {/* Active Scheduled AI Call Reminders */}
      <div className="p-4 space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading AI Call Schedules...
          </div>
        ) : reminders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-3 text-center space-y-1">
            <div className="text-xs font-semibold text-slate-800">
              No personal AI voice calls configured yet
            </div>
            <p className="text-[11px] text-slate-500">
              Tap <strong>New AI Call Schedule</strong> above to set a 5:00 AM workout wake-up or custom medicine call with{" "}
              <strong>₹{(wallet.balance_paise / 100).toFixed(0)} balance</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {reminders.map((rem) => (
              <div
                key={rem.id}
                className="rounded-xl border border-[#E8F3F1] bg-[#FBFBFB] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-[#199A8E] bg-[#E8F3F1] px-2 py-0.5 rounded-md">
                      {rem.schedule_time}
                    </span>
                    <span className="text-xs font-bold text-slate-900 truncate">{rem.title}</span>
                    {rem.streak_count > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <Flame className="w-2.5 h-2.5" /> {rem.streak_count}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Volume2 className="w-3 h-3 text-slate-400" /> Calls &ldquo;{rem.caller_display_name}&rdquo; ·{" "}
                      {AI_VOICE_TONE_LABELS[rem.tone_style]?.title || rem.tone_style}
                    </span>
                    {rem.call_2_enabled && (
                      <span className="text-[#0F766E] font-medium">
                        + Call 2 ({rem.call_2_delay_minutes}m ·{" "}
                        {rem.call_2_mode === "always_confirm" ? "Strict" : "Smart Retry"})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === `test_${rem.id}`}
                    onClick={() => void handleTestCall(rem.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#071426] hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <PhoneCall className="w-3 h-3" />
                    {busyId === `test_${rem.id}` ? "Calling..." : "Test Call"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(rem)}
                    aria-label={rem.active ? "Pause reminder" : "Resume reminder"}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    {rem.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#199A8E]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(rem.id)}
                    aria-label="Delete reminder"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent 2-Call Logs & 30s Pulse Billing */}
        {recentRuns.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Recent 2-Call Activity &amp; 30s Pulse Billing
            </div>
            <div className="space-y-1">
              {recentRuns.slice(0, 5).map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5"
                >
                  <span className="font-medium text-slate-800">
                    Call {run.call_stage} · {run.run_date} ·{" "}
                    <span className="uppercase text-[10px] font-bold text-[#199A8E]">
                      {run.status.replaceAll("_", " ")}
                    </span>
                  </span>
                  <span className="font-mono text-slate-600">
                    {run.duration_seconds > 0
                      ? `${run.duration_seconds}s (${run.billed_pulses}p = ₹${(run.billed_paise / 100).toFixed(2)})`
                      : "₹0.00"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Wallet Transactions Ledger */}
        {transactions.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Wallet Transactions &amp; Recharges
            </div>
            <div className="space-y-1">
              {transactions.slice(0, 6).map((tx) => {
                const isCredit = tx.amount_paise > 0;
                const amtInr = (Math.abs(tx.amount_paise) / 100).toFixed(2);
                const label =
                  tx.tx_type === "welcome_bonus"
                    ? "Welcome Bonus"
                    : tx.tx_type === "recharge"
                      ? `Wallet Recharge (${tx.status})`
                      : "AI Call Charge";
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-800">
                      {label} · {new Date(tx.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                    <span className={`font-mono font-bold ${isCredit ? "text-emerald-700" : "text-rose-700"}`}>
                      {isCredit ? "+" : "-"}₹{amtInr}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
