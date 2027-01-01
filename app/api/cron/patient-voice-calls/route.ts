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
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekdayIso: weekdayMap[get("weekday")] ?? 1,
    totalMinutes: hour * 60 + minute,
  };
}

function isScheduleDueNow(hhmm: string, currentTotalMins: number, windowMins = 6): boolean {
  const [hStr, mStr] = String(hhmm || "").split(":");
  const target = Number(hStr) * 60 + Number(mStr);
  if (!Number.isFinite(target)) return false;
  const diff = currentTotalMins - target;
  return diff >= 0 && diff <= windowMins;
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

  // 1. Trigger due Call 1 personal reminders (exclude already-triggered today at DB level)
  const { data: activeReminders } = await admin
    .from("patient_ai_voice_reminders")
    .select("*")
    .eq("active", true)
    .or(`last_triggered_date.is.null,last_triggered_date.neq.${istDate}`)
    .limit(1000);

  let call1Dispatched = 0;
  let call2Dispatched = 0;
  let lowBalanceSkipped = 0;

  const dueCall1 = (activeReminders ?? []).filter((r: any) => {
    const dateMatch = String(r.template_id || "").match(/@(\d{4}-\d{2}-\d{2})$/);
    if (dateMatch) {
      return (
        dateMatch[1] === istDate &&
        r.last_triggered_date !== istDate &&
        isScheduleDueNow(String(r.schedule_time), ist.totalMinutes)
      );
    }
    const days = Array.isArray(r.days_of_week) ? r.days_of_week : [1, 2, 3, 4, 5, 6, 7];
    return (
      days.includes(ist.weekdayIso) &&
      r.last_triggered_date !== istDate &&
      isScheduleDueNow(String(r.schedule_time), ist.totalMinutes)
    );
  });

  if (dueCall1.length > 0) {
    const accIds = Array.from(new Set(dueCall1.map((r: any) => String(r.account_id))));
    const { data: accounts } = await admin
      .from("patient_accounts")
      .select("id, phone_e164, full_name")
      .in("id", accIds);
    const phoneMap = new Map((accounts ?? []).map((a: any) => [String(a.id), String(a.phone_e164)]));
    const ownerNameMap = new Map((accounts ?? []).map((a: any) => [String(a.id), String(a.full_name || "")]));

    await runInBatches(dueCall1, 25, async (rem: any) => {
      const ownerPhone = phoneMap.get(String(rem.account_id));
      const phoneE164 = rem.target_phone_e164 || ownerPhone;
      if (!phoneE164) return;

      const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);
      if (isFamilyTarget) {
        // Unified TRAI window (09:00-20:30 IST) for third-party family member calls
        if (ist.totalMinutes < 9 * 60 || ist.totalMinutes >= 20 * 60 + 30) return;

        // Re-check family member opt-out status & account paid wallet status
        const [{ data: famRow }, { data: walletRow }] = await Promise.all([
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
        if (!famRow || !famRow.phone_verified_at || famRow.opted_out_at) return;
        if (Number(walletRow?.total_recharged_paise ?? 0) <= 0) return;
      }

      // Atomic CAS claim prevents concurrent cron-job.org / Vercel triggers from double-dialing Call 1
      const { data: claimedRem } = await admin
        .from("patient_ai_voice_reminders")
        .update({ last_triggered_date: istDate, updated_at: new Date().toISOString() })
        .eq("id", rem.id)
        .or(`last_triggered_date.is.null,last_triggered_date.neq.${istDate}`)
        .select("id")
        .maybeSingle();

      if (!claimedRem) return;

      // Re-check 2/day family cap after acquiring reminder claim
      if (isFamilyTarget) {
        const { count: dailyCount } = await admin
          .from("patient_ai_voice_call_runs")
          .select("id", { count: "exact", head: true })
          .eq("account_id", rem.account_id)
          .eq("run_date", istDate)
          .in("status", ["scheduled", "dialing", "confirmed", "completed"]);
        if ((dailyCount ?? 0) >= 2) return;
      }

      const { data: insertedRun } = await admin
        .from("patient_ai_voice_call_runs")
        .insert({
          reminder_id: rem.id,
          account_id: rem.account_id,
          run_date: istDate,
          call_stage: 1,
          scheduled_for: new Date().toISOString(),
          status: "scheduled",
        })
        .select("*")
        .maybeSingle();

      if (!insertedRun) return;

      const res = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: insertedRun.id,
        accountId: rem.account_id,
        phoneE164,
        reminder: rem,
        callStage: 1,
        ownerDisplayName: isFamilyTarget ? (ownerNameMap.get(String(rem.account_id)) || rem.caller_display_name) : null,
      });

      if (res.status === "skipped_low_balance") lowBalanceSkipped += 1;
      else if (res.ok) call1Dispatched += 1;
    });
  }

  // Expire prior-day stale scheduled Call 2 rows so they never starve the queue or dial next morning
  await admin
    .from("patient_ai_voice_call_runs")
    .update({ status: "skipped_expired", updated_at: new Date().toISOString() })
    .eq("call_stage", 2)
    .eq("status", "scheduled")
    .lt("run_date", istDate);

  // 2. Sweep scheduled Call 2 confirmation follow-ups (today only)
  const { data: dueCall2 } = await admin
    .from("patient_ai_voice_call_runs")
    .select("*")
    .eq("call_stage", 2)
    .eq("status", "scheduled")
    .eq("run_date", istDate)
    .lte("scheduled_for", new Date().toISOString())
    .limit(100);

  if ((dueCall2 ?? []).length > 0) {
    const remIds = Array.from(new Set((dueCall2 ?? []).map((r: any) => String(r.reminder_id))));
    const accIds = Array.from(new Set((dueCall2 ?? []).map((r: any) => String(r.account_id))));
    const [{ data: rems }, { data: accs }] = await Promise.all([
      admin.from("patient_ai_voice_reminders").select("*").in("id", remIds),
      admin.from("patient_accounts").select("id, phone_e164, full_name").in("id", accIds),
    ]);
    const remMap = new Map((rems ?? []).map((r: any) => [String(r.id), r]));
    const phoneMap = new Map((accs ?? []).map((a: any) => [String(a.id), String(a.phone_e164)]));
    const ownerNameMap = new Map((accs ?? []).map((a: any) => [String(a.id), String(a.full_name || "")]));

    await runInBatches(dueCall2 ?? [], 25, async (run2: any) => {
      const rem = remMap.get(String(run2.reminder_id));
      const ownerPhone = phoneMap.get(String(run2.account_id));
      const phoneE164 = rem?.target_phone_e164 || ownerPhone;
      if (!rem || !rem.active || !phoneE164) {
        await admin
          .from("patient_ai_voice_call_runs")
          .update({ status: "skipped_inactive", updated_at: new Date().toISOString() })
          .eq("id", run2.id)
          .eq("status", "scheduled");
        return;
      }

      const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);
      if (isFamilyTarget) {
        if (ist.totalMinutes < 9 * 60 || ist.totalMinutes >= 20 * 60 + 30) {
          await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_trai_window", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          return;
        }
        const [{ data: famRow }, { data: walletRow }] = await Promise.all([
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
        if (!famRow || !famRow.phone_verified_at || famRow.opted_out_at) {
          await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_opted_out", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          return;
        }
        if (Number(walletRow?.total_recharged_paise ?? 0) <= 0) {
          await admin
            .from("patient_ai_voice_call_runs")
            .update({ status: "skipped_low_balance", updated_at: new Date().toISOString() })
            .eq("id", run2.id)
            .eq("status", "scheduled");
          return;
        }
      }

      // Atomic CAS claim prevents concurrent cron sweeps from double-dialing Call 2
      const { data: claimedCall2 } = await admin
        .from("patient_ai_voice_call_runs")
        .update({ status: "dialing", updated_at: new Date().toISOString() })
        .eq("id", run2.id)
        .eq("status", "scheduled")
        .select("id")
        .maybeSingle();
      if (!claimedCall2) return;

      const res = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: run2.id,
        accountId: run2.account_id,
        phoneE164,
        reminder: rem,
        callStage: 2,
        ownerDisplayName: isFamilyTarget ? (ownerNameMap.get(String(run2.account_id)) || rem.caller_display_name) : null,
      });

      if (res.status === "skipped_low_balance") lowBalanceSkipped += 1;
      else if (res.ok) call2Dispatched += 1;
    });
  }

  return NextResponse.json({
    ok: true,
    mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
    ist_date: istDate,
    call1_dispatched: call1Dispatched,
    call2_dispatched: call2Dispatched,
    skipped_low_balance: lowBalanceSkipped,
  });
}
