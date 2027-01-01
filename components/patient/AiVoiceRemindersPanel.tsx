"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Flame,
  Loader2,
  Pause,
  Pencil,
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
  schedule_date?: string | null;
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
  is_test?: boolean;
  created_at: string;
}

function getTodayIstDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatIstDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
}

function getReminderOneTimeDate(rem: ReminderRow): string | null {
  if (rem.schedule_date && /^\d{4}-\d{2}-\d{2}$/.test(rem.schedule_date)) {
    return rem.schedule_date;
  }
  const m = String(rem.template_id || "").match(/@(\d{4}-\d{2}-\d{2})$/);
  return m ? m[1] : null;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function AiVoiceRemindersPanel({
  defaultName,
  presetRequest,
}: {
  defaultName?: string;
  presetRequest?: { templateId: string; scheduleTime?: string; nonce: number } | null;
}) {
  const firstDefault = String(defaultName || "").trim().split(/\s+/)[0] || "Champion";
  const todayIst = getTodayIstDate();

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
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("info");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Synchronous double-submit lock
  const submitLockRef = useRef(false);

  // Safe default form states: One-time (today IST), Call 2 OFF, Smart Retry
  const [targetFamilyMemberId, setTargetFamilyMemberId] = useState<string>("");
  const [callerName, setCallerName] = useState(firstDefault);
  const [selectedTemplateId, setSelectedTemplateId] = useState("wakeup_beast");
  const [title, setTitle] = useState("5 AM Workout & Wake-Up");
  const [category, setCategory] = useState<AiReminderCategory>("workout");
  const [toneStyle, setToneStyle] = useState<AiReminderTone>("high_energy_coach");
  const [scheduleTime, setScheduleTime] = useState("05:00");
  const [recurrence, setRecurrence] = useState<"once" | "daily">("once");
  const [scheduleDate, setScheduleDate] = useState<string>(todayIst);
  const [customScript, setCustomScript] = useState(AI_VOICE_REMINDER_TEMPLATES[0].scriptTemplate);
  const [call2Enabled, setCall2Enabled] = useState(false);
  const [call2Mode, setCall2Mode] = useState<Call2Mode>("retry_if_unconfirmed");
  const [call2Delay, setCall2Delay] = useState(15);

  const showNotice = useCallback((msg: string, tone: "info" | "error" = "info") => {
    setNotice(msg);
    setNoticeTone(tone);
  }, []);

  const resetBuilderForm = useCallback(() => {
    setEditingId(null);
    setTargetFamilyMemberId("");
    setCallerName(firstDefault);
    setSelectedTemplateId("custom");
    setTitle("");
    setCategory("custom");
    setToneStyle("high_energy_coach");
    setScheduleTime("09:00");
    setRecurrence("once");
    setScheduleDate(getTodayIstDate());
    setCustomScript(`Hey {{name}}, this is your Synthycon reminder!`);
    setCall2Enabled(false);
    setCall2Mode("retry_if_unconfirmed");
    setCall2Delay(15);
  }, [firstDefault]);

  const reminderTitleMap = useMemo(
    () => new Map(reminders.map((r) => [r.id, r.title])),
    [reminders]
  );

  const loadData = useCallback(async () => {
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", { cache: "no-store" });
      if (resp.status === 401 || resp.status === 403) {
        setIsDemoMode(true);
        setLoading(false);
        return;
      }
      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        showNotice(errJson.error || "Could not load AI voice reminders. Please refresh.", "error");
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
      showNotice("Network issue loading AI voice reminders. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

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
          showNotice(`Wallet recharged! New balance: ₹${((vJson.result?.balance_paise ?? 0) / 100).toFixed(2)}.`, "info");
          params.delete("wallet_order_id");
          const nextSearch = params.toString();
          window.history.replaceState({}, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`);
          await loadData();
        } else {
          showNotice(vJson.error || "Payment verification pending.", "error");
        }
      } catch {
        showNotice("Could not verify wallet payment right now.", "error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadData, showNotice]);

  const applyTemplate = useCallback((tplId: string) => {
    setSelectedTemplateId(tplId);
    setRecurrence("once");
    setScheduleDate(getTodayIstDate());
    if (tplId === "custom") {
      setCategory("custom");
      setTitle("Personal AI Reminder");
      setCustomScript(
        `Hey {{name}}, this is your custom Synthycon reminder! Stay focused and complete your task now.`
      );
      setCall2Enabled(false);
      setCall2Mode("retry_if_unconfirmed");
      return;
    }
    const found = AI_VOICE_REMINDER_TEMPLATES.find((t) => t.id === tplId);
    if (!found) return;
    setCategory(found.category);
    setToneStyle(found.defaultTone);
    setScheduleTime(found.defaultTime);
    setCall2Delay(found.defaultDelayMin);
    setCall2Mode("retry_if_unconfirmed");
    setCall2Enabled(false);
    setTitle(found.label);
    setCustomScript(found.scriptTemplate);
  }, []);

  useEffect(() => {
    if (!presetRequest) return;
    const timer = window.setTimeout(() => {
      setEditingId(null);
      setShowBuilder(true);
      setShowRecharge(false);
      applyTemplate(presetRequest.templateId);
      if (presetRequest.scheduleTime) {
        setScheduleTime(presetRequest.scheduleTime);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applyTemplate, presetRequest]);

  function startEditReminder(rem: ReminderRow) {
    const oneTimeDate = getReminderOneTimeDate(rem);
    setEditingId(rem.id);
    setTargetFamilyMemberId(rem.target_family_member_id || "");
    setCallerName(rem.caller_display_name);
    setTitle(rem.title);
    setCategory(rem.category);
    setToneStyle(rem.tone_style);
    setScheduleTime(rem.schedule_time);
    setRecurrence(oneTimeDate ? "once" : "daily");
    setScheduleDate(oneTimeDate || getTodayIstDate());
    setCustomScript(rem.custom_script);
    setCall2Enabled(Boolean(rem.call_2_enabled));
    setCall2Mode(rem.call_2_mode || "retry_if_unconfirmed");
    setCall2Delay(rem.call_2_delay_minutes || 15);
    setShowRecharge(false);
    setShowBuilder(true);
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault();
    if (submitLockRef.current) return;
    if (isDemoMode) {
      showNotice("Preview mode: log in with your Care Pass link to activate live AI calls.", "info");
      return;
    }
    submitLockRef.current = true;
    setBusyId("create");
    setNotice("");
    try {
      const isEditing = Boolean(editingId);
      const idempotencyKey = isEditing ? undefined : makeIdempotencyKey();
      const resp = await fetch("/api/patient/ai-voice-reminders", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        body: JSON.stringify({
          ...(isEditing ? { id: editingId } : { templateId: selectedTemplateId, idempotencyKey }),
          callerDisplayName: callerName,
          title,
          category,
          toneStyle,
          customScript,
          scheduleTime,
          recurrence,
          scheduleDate: recurrence === "once" ? scheduleDate || getTodayIstDate() : null,
          call2Enabled,
          call2Mode,
          call2DelayMinutes: call2Delay,
          ...(isEditing ? {} : { targetFamilyMemberId: targetFamilyMemberId || null }),
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(json.error || "Could not save reminder.", "error");
        return;
      }
      const savedTitle = title;
      const savedTime = scheduleTime;
      const savedRec = recurrence;
      const savedDate = recurrence === "once" ? (scheduleDate || getTodayIstDate()) : null;
      const savedCall2 = call2Enabled;
      setShowBuilder(false);
      resetBuilderForm();
      showNotice(
        `Saved "${savedTitle}" for ${savedTime} IST (${savedRec === "daily" ? "Daily" : `One-time on ${savedDate}`}${savedCall2 ? " · with Call 2 check-in" : " · single call"}).`,
        "info"
      );
      await loadData();
    } catch {
      showNotice("Network error while saving reminder. Please try again.", "error");
    } finally {
      submitLockRef.current = false;
      setBusyId(null);
    }
  }

  async function handleTestCall(remId: string) {
    if (isDemoMode) {
      showNotice("Preview mode: open your verified Care Pass to test a call.", "info");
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
      const json = await resp.json().catch(() => ({}));
      showNotice(
        json.dispatch?.detail ||
          (resp.ok
            ? `Call dispatched (${json.dispatch?.mode || telecomMode})!`
            : json.error || "Could not start test call."),
        resp.ok ? "info" : "error"
      );
      await loadData();
    } catch {
      showNotice("Network error while placing test call.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSkipCall2(remId: string) {
    if (isDemoMode) return;
    setBusyId(`skip2_${remId}`);
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_today", reminderId: remId }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(json.error || "Could not skip Call 2.", "error");
        return;
      }
      showNotice(json.message || "Call 2 skipped.", "info");
      await loadData();
    } catch {
      showNotice("Network error while skipping Call 2.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(rem: ReminderRow) {
    if (isDemoMode) return;
    setBusyId(`toggle_${rem.id}`);
    try {
      const resp = await fetch("/api/patient/ai-voice-reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: rem.id, active: !rem.active }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(json.error || "Could not update reminder status.", "error");
        return;
      }
      showNotice(rem.active ? `Paused "${rem.title}".` : `Resumed "${rem.title}".`, "info");
      await loadData();
    } catch {
      showNotice("Network error while updating reminder.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (isDemoMode) return;
    setBusyId(`del_${id}`);
    try {
      const resp = await fetch(`/api/patient/ai-voice-reminders?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(json.error || "Could not delete reminder.", "error");
        return;
      }
      setConfirmDeleteId(null);
      showNotice("Reminder deleted and any pending Call 2 cancelled.", "info");
      await loadData();
    } catch {
      showNotice("Network error while deleting reminder.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRechargePack(packId: string) {
    if (isDemoMode) {
      showNotice("Preview mode: open your verified Care Pass link to recharge via UPI.", "info");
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
      const order = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(order.error || "Recharge checkout failed.", "error");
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
          const vJson = await vResp.json().catch(() => ({}));
          if (vResp.ok) {
            setShowRecharge(false);
            showNotice(`Wallet recharged! New balance: ₹${((vJson.result?.balance_paise ?? 0) / 100).toFixed(2)}.`, "info");
            await loadData();
          } else {
            showNotice(vJson.error || "Verification pending.", "error");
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
              showNotice("Wallet recharged successfully!", "info");
              await loadData();
            } else {
              const vJson = await vResp.json().catch(() => ({}));
              showNotice(vJson.error || "Payment verification failed.", "error");
            }
          },
        });
        rzp.open();
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Could not open recharge gateway.", "error");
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
              One-time or daily workout, task &amp; medicine calls in your name — optional Call 2 confirmation.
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
              if (showBuilder) {
                setShowBuilder(false);
                resetBuilderForm();
              } else {
                resetBuilderForm();
                setShowBuilder(true);
              }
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
        <div
          className={`mx-4 mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
            noticeTone === "error"
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : "bg-teal-50 border-teal-200 text-teal-900"
          }`}
        >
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
        <form onSubmit={handleSaveReminder} className="p-4 border-b border-[#E8F3F1] bg-[#FBFBFB] space-y-3">
          {!editingId && (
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
          )}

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
                  onClick={() => {
                    setRecurrence("once");
                    if (!scheduleDate) setScheduleDate(getTodayIstDate());
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                    recurrence === "once"
                      ? "bg-[#199A8E] text-white border-[#199A8E]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  One-Time Date
                </button>
                <button
                  type="button"
                  onClick={() => setRecurrence("daily")}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition ${
                    recurrence === "daily"
                      ? "bg-[#071426] text-white border-[#071426]"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  Repeat Daily
                </button>
              </div>
            </div>
            {recurrence === "once" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Reminder Date (IST)
                </label>
                <input
                  type="date"
                  required
                  value={scheduleDate}
                  min={getTodayIstDate()}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </div>
            )}
          </div>

          {!editingId && (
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
          )}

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
                placeholder="e.g. 4pm Tennis Court"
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

          {/* Optional Call 2 Confirmation Cadence Card */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#199A8E]" />
                Optional Call 2 Follow-Up Check-In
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
                    <option value="retry_if_unconfirmed">Smart Save (Only call if Call 1 unconfirmed)</option>
                    <option value="always_confirm">Strict Follow-Up (Always call again)</option>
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
            By saving, you consent to receive personal scheduled AI calls at your chosen hour. Say &ldquo;Stop&rdquo; or press 9 on any call to pause it.
          </p>

          <button
            type="submit"
            disabled={busyId === "create"}
            className="w-full rounded-xl bg-[#199A8E] hover:bg-[#148278] py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {busyId === "create"
              ? "Saving AI Call Schedule..."
              : editingId
              ? "Update AI Reminder"
              : call2Enabled
              ? "Save Reminder (with Call 2)"
              : "Save AI Reminder"}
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
              Tap <strong>New AI Call Schedule</strong> above to set a one-time or daily reminder call with{" "}
              <strong>₹{(wallet.balance_paise / 100).toFixed(0)} balance</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {reminders.map((rem) => {
              const oneTimeDate = getReminderOneTimeDate(rem);
              const hasScheduledCall2 = recentRuns.some(
                (run) => run.reminder_id === rem.id && run.call_stage === 2 && run.status === "scheduled"
              );
              return (
                <div
                  key={rem.id}
                  className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    rem.active ? "border-[#E8F3F1] bg-[#FBFBFB]" : "border-slate-200 bg-slate-50/70 opacity-80"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#199A8E] bg-[#E8F3F1] px-2 py-0.5 rounded-md">
                        {rem.schedule_time}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">{rem.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase ${
                          oneTimeDate
                            ? "bg-sky-100 text-sky-900"
                            : "bg-indigo-100 text-indigo-900"
                        }`}
                      >
                        {oneTimeDate ? `ONE-TIME · ${oneTimeDate}` : "DAILY"}
                      </span>
                      {!rem.active && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[9.5px] font-bold uppercase text-slate-700">
                          PAUSED
                        </span>
                      )}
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

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {hasScheduledCall2 && (
                      <button
                        type="button"
                        disabled={busyId === `skip2_${rem.id}`}
                        onClick={() => void handleSkipCall2(rem.id)}
                        className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900 cursor-pointer"
                      >
                        Skip Call 2
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!rem.active || busyId === `test_${rem.id}`}
                      onClick={() => void handleTestCall(rem.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#071426] hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      <PhoneCall className="w-3 h-3" />
                      {busyId === `test_${rem.id}` ? "Calling..." : "Test Call"}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditReminder(rem)}
                      aria-label="Edit reminder"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `toggle_${rem.id}`}
                      onClick={() => void handleToggleActive(rem)}
                      aria-label={rem.active ? "Pause reminder" : "Resume reminder"}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {rem.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#199A8E]" />}
                    </button>
                    {confirmDeleteId === rem.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === `del_${rem.id}`}
                          onClick={() => void handleDelete(rem.id)}
                          className="rounded-lg bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[10.5px] font-bold text-white cursor-pointer"
                        >
                          {busyId === `del_${rem.id}` ? "..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(rem.id)}
                        aria-label="Delete reminder"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent Activity & 30s Pulse Billing */}
        {recentRuns.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              Recent Call Activity &amp; 30s Pulse Billing
            </div>
            <div className="space-y-1">
              {recentRuns.slice(0, 6).map((run) => {
                const runTitle = reminderTitleMap.get(run.reminder_id) || "Reminder";
                return (
                  <div
                    key={run.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-800 truncate">
                      {runTitle} · Call {run.call_stage}
                      {run.is_test ? " (Test)" : ""} · {formatIstDateTime(run.scheduled_for || run.created_at)} IST ·{" "}
                      <span className="uppercase text-[10px] font-bold text-[#199A8E]">
                        {run.status.replaceAll("_", " ")}
                      </span>
                    </span>
                    <span className="font-mono text-slate-600 shrink-0">
                      {run.duration_seconds > 0
                        ? `${run.duration_seconds}s (${run.billed_pulses}p = ₹${(run.billed_paise / 100).toFixed(2)})`
                        : "₹0.00"}
                    </span>
                  </div>
                );
              })}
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
                      {label} · {new Date(tx.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}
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
