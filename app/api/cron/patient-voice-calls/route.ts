import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getIstDateKey } from "@/lib/patient/security";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import {
  dispatchPatientVoiceCallRun,
  isLivePatientVoiceCallsEnabled,
} from "@/lib/patient/ai-voice-dispatch";

export const dynamic = "force-dynamic";

function currentIstTimeMetadata() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(now);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const prevParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const getPrev = (t: string) => prevParts.find((p) => p.type === t)?.value ?? "";
  const prevDate = `${getPrev("year")}-${getPrev("month")}-${getPrev("day")}`;
  const weekdayIso = weekdayMap[get("weekday")] ?? 1;
  const prevWeekdayIso = weekdayIso === 1 ? 7 : weekdayIso - 1;

  return {
    date,
    prevDate,
    weekdayIso,
    prevWeekdayIso,
    totalMinutes: hour * 60 + minute,
  };
}

function getOneTimeScheduleDate(rem: { schedule_date?: string | null; template_id?: string | null }): string | null {
  if (rem.schedule_date && /^\d{4}-\d{2}-\d{2}$/.test(String(rem.schedule_date))) {
    return String(rem.schedule_date);
  }
  const dateMatch = String(rem.template_id || "").match(/@(\d{4}-\d{2}-\d{2})$/);
  return dateMatch ? dateMatch[1] : null;
}

function isScheduleDueNow(hhmm: string, currentTotalMins: number, windowMins = 6): boolean {
  const [hStr, mStr] = String(hhmm || "").split(":");
  const target = Number(hStr) * 60 + Number(mStr);
  if (!Number.isFinite(target)) return false;
  const diff = (currentTotalMins - target + 1440) % 1440;
  return diff >= 0 && diff <= windowMins;
}

function parseScheduleMinutes(hhmm: string): number {
  const [hStr, mStr] = String(hhmm || "").split(":");
  return Number(hStr) * 60 + Number(mStr);
}

async function runInBatches<T>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<void>
) {
  for (let i = 0; i < items.length; i += batchSize) {
    await Promise.allSettled(items.slice(i, i + batchSize).map((item) => worker(item)));
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(auth, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const ist = currentIstTimeMetadata();
  const istDate = ist.date || getIstDateKey();
  const nowIso = new Date().toISOString();
  const staleDialingCutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const call2ExpiryCutoffIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  let call1Dispatched = 0;
  let call2Dispatched = 0;
  let lowBalanceSkipped = 0;
  let staleDialingReaped = 0;
  let oneTimeExpired = 0;
  let familyCapSkipped = 0;
  let dbErrors = 0;

  // 0. Reap stale 'dialing' runs (>15 min without completion webhook)
  const { data: reapedRows, error: reapErr } = await admin
    .from("patient_ai_voice_call_runs")
    .update({
      status: "failed",
      dtmf_or_intent: "stale_dialing_reaped",
      updated_at: nowIso,
    })
    .eq("status", "dialing")
    .lt("updated_at", staleDialingCutoffIso)
    .select("id");
  if (reapErr) {
    dbErrors += 1;
    console.error("[cron/patient-voice-calls] stale dialing reaper failed", reapErr.message);
  } else {
    staleDialingReaped = (reapedRows ?? []).length;
  }

  // 1. Trigger due Call 1 personal reminders (exclude soft-deleted and already-triggered today)
  const { data: activeReminders, error: activeErr } = await admin
    .from("patient_ai_voice_reminders")
    .select("*")
    .eq("active", true)
    .is("deleted_at", null)
    .or(`last_triggered_date.is.null,last_triggered_date.neq.${istDate}`)
    .order("schedule_time", { ascending: true })
    .order("id", { ascending: true })
    .limit(500);

  if (activeErr) {
    console.error("[cron/patient-voice-calls] failed loading active reminders", activeErr.message);
    return NextResponse.json({ ok: false, error: "Failed loading active reminders" }, { status: 500 });
  }

  // Auto-deactivate strictly past one-time reminders without dialing
  const expiredOneTimeIds: string[] = [];
  const dueCall1: Array<{ rem: any; runDate: string; oneTimeDate: string | null }> = [];

  for (const r of activeReminders ?? []) {
    const oneTimeDate = getOneTimeScheduleDate(r);
    if (oneTimeDate) {
      if (oneTimeDate < istDate) {
        const targetMins = parseScheduleMinutes(String(r.schedule_time));
        const wrappedFromYesterday =
          oneTimeDate === ist.prevDate &&
          Number.isFinite(targetMins) &&
          ist.totalMinutes < targetMins &&
          isScheduleDueNow(String(r.schedule_time), ist.totalMinutes) &&
          r.last_triggered_date !== oneTimeDate;
        if (wrappedFromYesterday) {
          dueCall1.push({ rem: r, runDate: oneTimeDate, oneTimeDate });
        } else {
          expiredOneTimeIds.push(String(r.id));
        }
        continue;
      }
      if (
        oneTimeDate === istDate &&
        r.last_triggered_date !== istDate &&
        isScheduleDueNow(String(r.schedule_time), ist.totalMinutes)
      ) {
        dueCall1.push({ rem: r, runDate: istDate, oneTimeDate });
      }
      continue;
    }

    const days = Array.isArray(r.days_of_week) ? r.days_of_week : [1, 2, 3, 4, 5, 6, 7];
    const targetMins = parseScheduleMinutes(String(r.schedule_time));
    const wrappedFromYesterday = Number.isFinite(targetMins) && ist.totalMinutes < targetMins;
    const effectiveDay = wrappedFromYesterday ? ist.prevWeekdayIso : ist.weekdayIso;
    const effectiveRunDate = wrappedFromYesterday ? ist.prevDate : istDate;
    if (
      days.includes(effectiveDay) &&
      r.last_triggered_date !== effectiveRunDate &&
      isScheduleDueNow(String(r.schedule_time), ist.totalMinutes)
    ) {
      dueCall1.push({ rem: r, runDate: effectiveRunDate, oneTimeDate: null });
    }
  }

  if (expiredOneTimeIds.length > 0) {
    // Do NOT deactivate a one-time reminder that still has a live midnight-crossing Call 2 pending
    const { data: pendingC2Rows, error: pendingC2Err } = await admin
      .from("patient_ai_voice_call_runs")
      .select("reminder_id")
      .eq("call_stage", 2)
      .eq("status", "scheduled")
      .gte("scheduled_for", call2ExpiryCutoffIso)
      .in("reminder_id", expiredOneTimeIds);
    if (pendingC2Err) {
      dbErrors += 1;
      console.error("[cron/patient-voice-calls] failed checking pending Call 2 before one-time expiry", pendingC2Err.message);
    } else {
      const protectedIds = new Set((pendingC2Rows ?? []).map((x: any) => String(x.reminder_id)));
      const safeToExpireIds = expiredOneTimeIds.filter((id) => !protectedIds.has(id));
      if (safeToExpireIds.length > 0) {
        const { error: expRemErr } = await admin
          .from("patient_ai_voice_reminders")
          .update({ active: false, updated_at: nowIso })
          .in("id", safeToExpireIds);
        if (expRemErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] failed expiring one-time reminders", expRemErr.message);
        } else {
          oneTimeExpired = safeToExpireIds.length;
        }
      }
    }
  }

  if (dueCall1.length > 0) {
    const accIds = Array.from(new Set(dueCall1.map(({ rem }) => String(rem.account_id))));
    const { data: accounts, error: accErr } = await admin
      .from("patient_accounts")
      .select("id, phone_e164, full_name")
      .in("id", accIds);
    if (accErr) {
      dbErrors += 1;
      console.error("[cron/patient-voice-calls] failed loading patient accounts", accErr.message);
    }
    const phoneMap = new Map((accounts ?? []).map((a: any) => [String(a.id), String(a.phone_e164)]));
    const ownerNameMap = new Map((accounts ?? []).map((a: any) => [String(a.id), String(a.full_name || "")]));

    // Serialize family cap reservations per account:runDate via in-flight Promise chain
    // so concurrent reminders in runInBatches never overshoot the 2/day cap.
    const familyCountCache = new Map<string, number>();
    const familyCapLocks = new Map<string, Promise<void>>();
    const withFamilyCapLock = async <T,>(key: string, fn: () => Promise<T>): Promise<T> => {
      const prev = familyCapLocks.get(key) ?? Promise.resolve();
      let release!: () => void;
      const next = new Promise<void>((res) => {
        release = res;
      });
      familyCapLocks.set(key, prev.then(() => next));
      await prev;
      try {
        return await fn();
      } finally {
        release();
      }
    };

    await runInBatches(dueCall1, 25, async ({ rem, runDate, oneTimeDate }) => {
      const ownerPhone = phoneMap.get(String(rem.account_id));
      const phoneE164 = rem.target_phone_e164 || ownerPhone;
      if (!phoneE164) return;

      const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);
      if (isFamilyTarget) {
        // Unified TRAI window (09:00-20:30 IST) for third-party family member calls
        if (ist.totalMinutes < 9 * 60 || ist.totalMinutes >= 20 * 60 + 30) return;

        // Re-check family member opt-out status & account paid wallet status
        const [{ data: famRow, error: famErr }, { data: walletRow, error: walletErr }] = await Promise.all([
          admin
            .from("patient_family_members")
            .select("opted_out_at, phone_verified_at")
            .eq("id", rem.target_family_member_id)
            .eq("account_id", rem.account_id)
            .maybeSingle(),
          admin
            .from("patient_voice_wallets")
            .select("total_recharged_paise")
            .eq("account_id", rem.account_id)
            .maybeSingle(),
        ]);
        if (famErr || walletErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] family precheck failed", {
            reminderId: rem.id,
            famErr: famErr?.message,
            walletErr: walletErr?.message,
          });
          return;
        }
        if (!famRow || !famRow.phone_verified_at || famRow.opted_out_at) return;
        if (Number(walletRow?.total_recharged_paise ?? 0) <= 0) return;

        // Check & reserve 2/day family cap atomically per account:runDate BEFORE claiming last_triggered_date
        const cacheKey = `${rem.account_id}:${runDate}`;
        const allowed = await withFamilyCapLock(cacheKey, async () => {
          let currentFamilyCount = familyCountCache.get(cacheKey);
          if (currentFamilyCount === undefined) {
            const { data: familyRems, error: famRemsErr } = await admin
              .from("patient_ai_voice_reminders")
              .select("id")
              .eq("account_id", rem.account_id)
              .not("target_family_member_id", "is", null);
            if (famRemsErr) {
              dbErrors += 1;
              console.error("[cron/patient-voice-calls] failed loading family reminder ids", famRemsErr.message);
              return false;
            }
            const famRemIds = (familyRems ?? []).map((x: any) => String(x.id));
            if (famRemIds.length === 0) {
              currentFamilyCount = 0;
            } else {
              const { count: dailyCount, error: countErr } = await admin
                .from("patient_ai_voice_call_runs")
                .select("id", { count: "exact", head: true })
                .eq("account_id", rem.account_id)
                .eq("run_date", runDate)
                .eq("call_stage", 1)
                .in("reminder_id", famRemIds)
                .in("status", ["scheduled", "dialing", "answered", "confirmed", "snoozed", "missed", "opted_out"]);
              if (countErr) {
                dbErrors += 1;
                console.error("[cron/patient-voice-calls] family daily cap count failed", countErr.message);
                return false;
              }
              currentFamilyCount = dailyCount ?? 0;
            }
            familyCountCache.set(cacheKey, currentFamilyCount);
          }

          if (currentFamilyCount >= 2) {
            familyCapSkipped += 1;
            const { error: capLogErr } = await admin
              .from("patient_ai_voice_call_runs")
              .upsert(
                {
                  reminder_id: rem.id,
                  account_id: rem.account_id,
                  run_date: runDate,
                  call_stage: 1,
                  scheduled_for: nowIso,
                  status: "skipped_daily_cap",
                },
                { onConflict: "reminder_id,run_date,call_stage", ignoreDuplicates: true }
              );
            if (capLogErr) {
              dbErrors += 1;
              console.error("[cron/patient-voice-calls] failed logging skipped_daily_cap", capLogErr.message);
            }
            return false;
          }
          familyCountCache.set(cacheKey, currentFamilyCount + 1);
          return true;
        });
        if (!allowed) return;
      }

      // Atomic CAS claim prevents concurrent cron-job.org / Vercel triggers from double-dialing Call 1
      // Keep active=true until AFTER dispatch so dial.py server-side verification passes for one-time Call-1-only reminders!
      const claimPayload: Record<string, unknown> = {
        last_triggered_date: runDate,
        updated_at: new Date().toISOString(),
      };

      const { data: claimedRem, error: claimErr } = await admin
        .from("patient_ai_voice_reminders")
        .update(claimPayload)
        .eq("id", rem.id)
        .eq("active", true)
        .is("deleted_at", null)
        .or(`last_triggered_date.is.null,last_triggered_date.neq.${runDate}`)
        .select("id")
        .maybeSingle();

      if (claimErr) {
        dbErrors += 1;
        console.error("[cron/patient-voice-calls] Call 1 claim failed", {
          reminderId: rem.id,
          error: claimErr.message,
        });
        return;
      }
      if (!claimedRem) return;

      const { data: insertedRun, error: insertRunErr } = await admin
        .from("patient_ai_voice_call_runs")
        .insert({
          reminder_id: rem.id,
          account_id: rem.account_id,
          run_date: runDate,
          call_stage: 1,
          scheduled_for: new Date().toISOString(),
          status: "scheduled",
        })
        .select("*")
        .maybeSingle();

      if (insertRunErr) {
        if ((insertRunErr as any).code !== "23505") {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] Call 1 run insert failed", {
            reminderId: rem.id,
            error: insertRunErr.message,
          });
        }
        return;
      }
      if (!insertedRun) return;

      const res = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: insertedRun.id,
        accountId: rem.account_id,
        phoneE164,
        reminder: rem,
        callStage: 1,
        ownerDisplayName: isFamilyTarget ? (ownerNameMap.get(String(rem.account_id)) || rem.caller_display_name) : null,
        existingMetadata: (insertedRun.metadata as Record<string, unknown>) ?? {},
      });

      // Auto-deactivate one-time reminders with no Call 2 AFTER dispatch completes
      if (oneTimeDate && !rem.call_2_enabled) {
        const { error: deactErr } = await admin
          .from("patient_ai_voice_reminders")
          .update({ active: false, updated_at: new Date().toISOString() })
          .eq("id", rem.id);
        if (deactErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] one-time post-Call-1 deactivate failed", deactErr.message);
        }
      }

      if (res.status === "skipped_low_balance") lowBalanceSkipped += 1;
      else if (res.ok) call1Dispatched += 1;
    });
  }

  // Expire stale scheduled Call 2 rows older than 2 hours (handles midnight-crossing Call 2 properly)
  const { error: expireErr } = await admin
    .from("patient_ai_voice_call_runs")
    .update({ status: "skipped_expired", updated_at: new Date().toISOString() })
    .eq("call_stage", 2)
    .eq("status", "scheduled")
    .lt("scheduled_for", call2ExpiryCutoffIso);
  if (expireErr) {
    dbErrors += 1;
    console.error("[cron/patient-voice-calls] Call 2 expiry update failed", expireErr.message);
  }

  // 2. Sweep scheduled Call 2 confirmation follow-ups (ordered, cross-midnight safe)
  const { data: dueCall2, error: call2Err } = await admin
    .from("patient_ai_voice_call_runs")
    .select("*")
    .eq("call_stage", 2)
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(100);
  if (call2Err) {
    dbErrors += 1;
    console.error("[cron/patient-voice-calls] failed loading due Call 2 runs", call2Err.message);
  }

  if ((dueCall2 ?? []).length > 0) {
    const remIds = Array.from(new Set((dueCall2 ?? []).map((r: any) => String(r.reminder_id))));
    const accIds = Array.from(new Set((dueCall2 ?? []).map((r: any) => String(r.account_id))));
    const [{ data: rems, error: remsErr }, { data: accs, error: accsErr }] = await Promise.all([
      admin.from("patient_ai_voice_reminders").select("*").in("id", remIds),
      admin.from("patient_accounts").select("id, phone_e164, full_name").in("id", accIds),
    ]);
    if (remsErr || accsErr) {
      dbErrors += 1;
      console.error("[cron/patient-voice-calls] Call 2 metadata load failed", {
        remsErr: remsErr?.message,
        accsErr: accsErr?.message,
      });
    }
    const remMap = new Map((rems ?? []).map((r: any) => [String(r.id), r]));
    const phoneMap = new Map((accs ?? []).map((a: any) => [String(a.id), String(a.phone_e164)]));
    const ownerNameMap = new Map((accs ?? []).map((a: any) => [String(a.id), String(a.full_name || "")]));

    await runInBatches(dueCall2 ?? [], 25, async (run2: any) => {
      const rem = remMap.get(String(run2.reminder_id));
      const ownerPhone = phoneMap.get(String(run2.account_id));
      const phoneE164 = rem?.target_phone_e164 || ownerPhone;
      if (!rem || !rem.active || rem.deleted_at || !rem.call_2_enabled || !phoneE164) {
        const { error: skipErr } = await admin
          .from("patient_ai_voice_call_runs")
          .update({ status: "skipped_inactive", updated_at: new Date().toISOString() })
          .eq("id", run2.id)
          .eq("status", "scheduled");
        if (skipErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] skipped_inactive update failed", skipErr.message);
        }
        return;
      }

      const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);
      if (isFamilyTarget) {
        if (ist.totalMinutes < 9 * 60 || ist.totalMinutes >= 20 * 60 + 30) {
          const { error: traiErr } = await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_trai_window", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          if (traiErr) {
            dbErrors += 1;
            console.error("[cron/patient-voice-calls] skipped_trai_window update failed", traiErr.message);
          }
          return;
        }
        const [{ data: famRow, error: famErr }, { data: walletRow, error: walletErr }] = await Promise.all([
          admin
            .from("patient_family_members")
            .select("opted_out_at, phone_verified_at")
            .eq("id", rem.target_family_member_id)
            .eq("account_id", rem.account_id)
            .maybeSingle(),
          admin
            .from("patient_voice_wallets")
            .select("total_recharged_paise")
            .eq("account_id", rem.account_id)
            .maybeSingle(),
        ]);
        if (famErr || walletErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] Call 2 family precheck failed", {
            runId: run2.id,
            famErr: famErr?.message,
            walletErr: walletErr?.message,
          });
          return;
        }
        if (!famRow || !famRow.phone_verified_at || famRow.opted_out_at) {
          const { error: optErr } = await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_opted_out", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          if (optErr) {
            dbErrors += 1;
            console.error("[cron/patient-voice-calls] skipped_opted_out update failed", optErr.message);
          }
          return;
        }
        if (Number(walletRow?.total_recharged_paise ?? 0) <= 0) {
          const { error: balErr } = await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_low_balance", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          if (balErr) {
            dbErrors += 1;
            console.error("[cron/patient-voice-calls] skipped_low_balance update failed", balErr.message);
          }
          return;
        }
      }

      // Atomic CAS claim prevents concurrent cron sweeps from double-dialing Call 2
      const { data: claimedCall2, error: claim2Err } = await admin
        .from("patient_ai_voice_call_runs")
        .update({ status: "dialing", updated_at: new Date().toISOString() })
        .eq("id", run2.id)
        .eq("status", "scheduled")
        .select("id")
        .maybeSingle();
      if (claim2Err) {
        dbErrors += 1;
        console.error("[cron/patient-voice-calls] Call 2 claim failed", {
          runId: run2.id,
          error: claim2Err.message,
        });
        return;
      }
      if (!claimedCall2) return;

      const res = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: run2.id,
        accountId: run2.account_id,
        phoneE164,
        reminder: rem,
        callStage: 2,
        ownerDisplayName: isFamilyTarget ? (ownerNameMap.get(String(rem.account_id)) || rem.caller_display_name) : null,
        existingMetadata: (run2.metadata as Record<string, unknown>) ?? {},
      });

      // Auto-deactivate one-time reminder once its Call 2 has been handled
      if (getOneTimeScheduleDate(rem)) {
        const { error: deactErr } = await admin
          .from("patient_ai_voice_reminders")
          .update({ active: false, updated_at: new Date().toISOString() })
          .eq("id", rem.id);
        if (deactErr) {
          dbErrors += 1;
          console.error("[cron/patient-voice-calls] one-time post-Call-2 deactivate failed", deactErr.message);
        }
      }

      if (res.status === "skipped_low_balance") lowBalanceSkipped += 1;
      else if (res.ok) call2Dispatched += 1;
    });
  }

  return NextResponse.json({
    ok: dbErrors === 0,
    mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
    ist_date: istDate,
    call1_dispatched: call1Dispatched,
    call2_dispatched: call2Dispatched,
    skipped_low_balance: lowBalanceSkipped,
    skipped_daily_cap: familyCapSkipped,
    stale_dialing_reaped: staleDialingReaped,
    one_time_expired: oneTimeExpired,
    db_errors: dbErrors,
  });
}
