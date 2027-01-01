import { NextResponse } from "next/server";
import {
  createServiceAdminClient,
  getIstDateKey,
  NO_STORE_HEADERS,
  normalizeCanonicalPhone,
  UUID_RE,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import {
  AI_VOICE_REMINDER_TEMPLATES,
  AI_VOICE_TONE_LABELS,
  moderateCustomReminderScript,
  PATIENT_VOICE_PACKS,
  type AiReminderCategory,
  type AiReminderTone,
  type Call2Mode,
} from "@/lib/patient/ai-voice-reminders";
import {
  dispatchPatientVoiceCallRun,
  isLivePatientVoiceCallsEnabled,
} from "@/lib/patient/ai-voice-dispatch";

const SCOPES = new Set(["bookings", "all", "records"]);
const VALID_CATEGORIES = new Set<AiReminderCategory>(["wakeup", "workout", "medicine", "work_focus", "custom"]);
const VALID_TONES = new Set<AiReminderTone>(["high_energy_coach", "calm_caregiver", "crisp_assistant"]);
const VALID_MODES = new Set<Call2Mode>(["always_confirm", "retry_if_unconfirmed"]);

async function resolvePatientAccount(request: Request) {
  const admin = createServiceAdminClient();
  if (!admin) return { error: "Service unavailable.", status: 503 as const };

  const session = await verifyPatientPortalSession(request, admin, SCOPES);
  if (!session) return { error: "Unauthorized session.", status: 401 as const };
  if (session.forbiddenScope) return { error: "Forbidden scope.", status: 403 as const };

  const phone = normalizeCanonicalPhone(session.patient.phone);
  if (!phone.e164) return { error: "Verified mobile number required for AI voice calls.", status: 400 as const };

  let { data: account } = await admin
    .from("patient_accounts")
    .select("id, phone_e164, full_name")
    .eq("phone_e164", phone.e164)
    .maybeSingle();

  if (!account) {
    const { data: created, error: createErr } = await admin
      .from("patient_accounts")
      .insert({
        phone_e164: phone.e164,
        full_name: String(session.patient.full_name || "").trim(),
      })
      .select("id, phone_e164, full_name")
      .single();
    if (createErr || !created) return { error: "Could not initialize patient account.", status: 500 as const };
    account = created;
  }

  const isVerified = Boolean(phone.e164);

  const { data: wallet } = await admin.rpc("ensure_patient_voice_wallet", {
    p_account_id: account.id,
    p_grant_bonus: isVerified,
  });

  return { admin, account, wallet, session };
}

export async function GET(request: Request) {
  const ctx = await resolvePatientAccount(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: NO_STORE_HEADERS });
  }
  const { admin, account, wallet } = ctx;

  const [remRes, runsRes, txRes, famRes] = await Promise.all([
    admin
      .from("patient_ai_voice_reminders")
      .select("*")
      .eq("account_id", account.id)
      .order("schedule_time", { ascending: true })
      .limit(30),
    admin
      .from("patient_ai_voice_call_runs")
      .select("id, reminder_id, run_date, call_stage, scheduled_for, status, duration_seconds, billed_pulses, billed_paise, dtmf_or_intent, created_at")
      .eq("account_id", account.id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("patient_voice_wallet_transactions")
      .select("id, tx_type, amount_paise, gst_amount_paise, total_paid_paise, pack_id, status, metadata, created_at")
      .eq("account_id", account.id)
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("patient_family_members")
      .select("id, full_name, relation, phone_e164, phone_verified_at, opted_out_at")
      .eq("account_id", account.id)
      .order("created_at", { ascending: true }),
  ]);

  return NextResponse.json(
    {
      telecomMode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
      wallet,
      packs: PATIENT_VOICE_PACKS,
      templates: AI_VOICE_REMINDER_TEMPLATES,
      tones: AI_VOICE_TONE_LABELS,
      reminders: remRes.data ?? [],
      recentRuns: runsRes.data ?? [],
      transactions: txRes.data ?? [],
      familyMembers: famRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const ctx = await resolvePatientAccount(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: NO_STORE_HEADERS });
  }
  const { admin, account } = ctx;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "create");

  if (action === "test_call_now") {
    const reminderId = String(body.reminderId ?? "").trim();
    if (!UUID_RE.test(reminderId)) {
      return NextResponse.json({ error: "Valid reminderId is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const { data: rem } = await admin
      .from("patient_ai_voice_reminders")
      .select("*")
      .eq("id", reminderId)
      .eq("account_id", account.id)
      .maybeSingle();
    if (!rem) {
      return NextResponse.json({ error: "Reminder not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }
    if (!rem.active) {
      return NextResponse.json({ error: "This reminder is paused. Enable it before testing a call." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const istDate = getIstDateKey();
    const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);

    // Gate paid wallet, family opt-out/verification, TRAI hours & daily cap BEFORE creating call_runs row
    if (isFamilyTarget) {
      if (Number((ctx.wallet as any)?.total_recharged_paise ?? 0) <= 0) {
        return NextResponse.json(
          { error: "Free ₹20 trial is for your own number only. Recharge ₹99+ to call verified family members." },
          { status: 402, headers: NO_STORE_HEADERS }
        );
      }
      const { data: fam } = await admin
        .from("patient_family_members")
        .select("opted_out_at, phone_verified_at, full_name")
        .eq("id", rem.target_family_member_id)
        .eq("account_id", account.id)
        .maybeSingle();
      if (!fam || !fam.phone_verified_at || fam.opted_out_at) {
        return NextResponse.json(
          { error: `${fam?.full_name || "Family member"} is unverified or has opted out of AI calls.` },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (isLivePatientVoiceCallsEnabled()) {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(new Date());
        const mins =
          Number(parts.find((p) => p.type === "hour")?.value ?? 0) * 60 +
          Number(parts.find((p) => p.type === "minute")?.value ?? 0);
        if (mins < 9 * 60 || mins >= 20 * 60 + 30) {
          return NextResponse.json(
            { error: "Family AI reminder calls can only be placed between 09:00 and 20:30 IST." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }
      const { count: dailyCount } = await admin
        .from("patient_ai_voice_call_runs")
        .select("id", { count: "exact", head: true })
        .eq("account_id", account.id)
        .eq("run_date", istDate)
        .in("status", ["scheduled", "dialing", "confirmed", "completed"]);
      if ((dailyCount ?? 0) >= 2) {
        return NextResponse.json(
          { error: "Daily cap of 2 AI reminder calls for family members reached today." },
          { status: 429, headers: NO_STORE_HEADERS }
        );
      }
    }

    // Avoid overwriting an already-executed daily Call 1 row by checking existing run first
    const { data: existingRun } = await admin
      .from("patient_ai_voice_call_runs")
      .select("id, status")
      .eq("reminder_id", rem.id)
      .eq("run_date", istDate)
      .eq("call_stage", 1)
      .maybeSingle();
    if (existingRun && existingRun.status !== "scheduled") {
      return NextResponse.json(
        { error: `Today's reminder call was already processed (status: ${existingRun.status}). Wait for tomorrow's run or test another reminder.` },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    const { data: run, error: runErr } = existingRun
      ? await admin.from("patient_ai_voice_call_runs").select("*").eq("id", existingRun.id).single()
      : await admin
          .from("patient_ai_voice_call_runs")
          .insert({
            reminder_id: rem.id,
            account_id: account.id,
            run_date: istDate,
            call_stage: 1,
            scheduled_for: new Date().toISOString(),
            status: "scheduled",
          })
          .select("*")
          .single();

    if (runErr || !run) {
      return NextResponse.json({ error: runErr?.message || "Could not create test call run." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const targetPhone = rem.target_phone_e164 || account.phone_e164;

    const dispatch = await dispatchPatientVoiceCallRun({
      admin,
      callRunId: run.id,
      accountId: account.id,
      phoneE164: targetPhone,
      reminder: rem,
      callStage: 1,
      simulateSandbox: isLivePatientVoiceCallsEnabled() ? false : Boolean(body.simulateSandbox),
      ownerDisplayName: rem.target_family_member_id ? (account.full_name || rem.caller_display_name) : null,
    });

    return NextResponse.json({ ok: dispatch.ok, dispatch }, { status: dispatch.ok ? 200 : 402, headers: NO_STORE_HEADERS });
  }

  if (action === "confirm_today") {
    const reminderId = String(body.reminderId ?? "").trim();
    if (!UUID_RE.test(reminderId)) {
      return NextResponse.json({ error: "Valid reminderId is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const istDate = getIstDateKey();
    await admin
      .from("patient_ai_voice_call_runs")
      .update({ status: "skipped_confirmed", updated_at: new Date().toISOString() })
      .eq("reminder_id", reminderId)
      .eq("account_id", account.id)
      .eq("run_date", istDate)
      .eq("call_stage", 2)
      .eq("status", "scheduled");

    return NextResponse.json({ ok: true, message: "Confirmed! Call 2 skipped to save wallet balance." }, { headers: NO_STORE_HEADERS });
  }

  const callerName = String(body.callerDisplayName ?? account.full_name ?? "Champion").trim().slice(0, 60);
  const title = String(body.title ?? "").trim().slice(0, 100);
  const categoryRaw = String(body.category ?? "workout") as AiReminderCategory;
  const toneRaw = String(body.toneStyle ?? "high_energy_coach") as AiReminderTone;
  const modeRaw = String(body.call2Mode ?? "always_confirm") as Call2Mode;
  const script = String(body.customScript ?? "").trim().slice(0, 600);
  const scheduleTime = String(body.scheduleTime ?? "05:00").trim();
  const call2Enabled = body.call2Enabled !== false;
  const call2Delay = Math.max(5, Math.min(120, Number(body.call2DelayMinutes ?? 15) || 15));
  const rawTemplateId = String(body.templateId ?? "custom").trim().slice(0, 35);
  const scheduleDateRaw = String(body.scheduleDate ?? "").trim();
  const scheduleDate = /^\d{4}-\d{2}-\d{2}$/.test(scheduleDateRaw) ? scheduleDateRaw : "";
  const templateId = scheduleDate ? `${rawTemplateId}@${scheduleDate}` : rawTemplateId;

  if (!title || !script) {
    return NextResponse.json({ error: "Title and personalized script are required." }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const mod = moderateCustomReminderScript(`${title} ${script}`);
  if (!mod.ok) {
    return NextResponse.json({ error: mod.reason }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)) {
    return NextResponse.json({ error: "Schedule time must be in HH:MM format (e.g. 05:00)." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  let targetFamilyMemberId: string | null = null;
  let targetPhoneE164: string | null = null;
  const rawFamilyId = body.targetFamilyMemberId ? String(body.targetFamilyMemberId).trim() : "";
  if (rawFamilyId) {
    if (!UUID_RE.test(rawFamilyId)) {
      return NextResponse.json({ error: "Invalid family member selected." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (Number((ctx.wallet as any)?.total_recharged_paise ?? 0) <= 0) {
      return NextResponse.json(
        { error: "Free ₹20 trial is for your own number only. Recharge ₹99+ to unlock verified family AI calls." },
        { status: 402, headers: NO_STORE_HEADERS }
      );
    }
    const { data: fam } = await admin
      .from("patient_family_members")
      .select("id, full_name, phone_e164, phone_verified_at, opted_out_at")
      .eq("id", rawFamilyId)
      .eq("account_id", account.id)
      .maybeSingle();
    if (!fam || !fam.phone_e164 || !fam.phone_verified_at) {
      return NextResponse.json(
        { error: "Selected family member must have a WhatsApp-verified phone number first." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (fam.opted_out_at) {
      return NextResponse.json(
        { error: `${fam.full_name} opted out of AI reminder calls.` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    targetFamilyMemberId = fam.id;
    targetPhoneE164 = fam.phone_e164;
  }

  const optInIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

  const { data: created, error } = await admin
    .from("patient_ai_voice_reminders")
    .insert({
      account_id: account.id,
      caller_display_name: callerName,
      title,
      category: VALID_CATEGORIES.has(categoryRaw) ? categoryRaw : "custom",
      tone_style: VALID_TONES.has(toneRaw) ? toneRaw : "high_energy_coach",
      template_id: templateId,
      custom_script: script,
      schedule_time: scheduleTime,
      call_2_enabled: call2Enabled,
      call_2_mode: VALID_MODES.has(modeRaw) ? modeRaw : "always_confirm",
      call_2_delay_minutes: call2Delay,
      opt_in_consent_at: new Date().toISOString(),
      opt_in_ip: optInIp,
      active: true,
      target_family_member_id: targetFamilyMemberId,
      target_phone_e164: targetPhoneE164,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, reminder: created }, { status: 201, headers: NO_STORE_HEADERS });
}

export async function PATCH(request: Request) {
  const ctx = await resolvePatientAccount(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: NO_STORE_HEADERS });
  }
  const { admin, account } = ctx;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Valid reminder id is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.active === "boolean") {
    if (body.active === true) {
      const { data: existingRem } = await admin
        .from("patient_ai_voice_reminders")
        .select("target_family_member_id")
        .eq("id", id)
        .eq("account_id", account.id)
        .maybeSingle();
      if (existingRem?.target_family_member_id) {
        const { data: fam } = await admin
          .from("patient_family_members")
          .select("opted_out_at, phone_verified_at, full_name")
          .eq("id", existingRem.target_family_member_id)
          .eq("account_id", account.id)
          .maybeSingle();
        if (!fam || !fam.phone_verified_at || fam.opted_out_at) {
          return NextResponse.json(
            { error: `${fam?.full_name || "Family member"} must have a verified phone and not be opted out of AI calls.` },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }
    }
    updates.active = body.active;
  }
  if (typeof body.scheduleTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.scheduleTime)) {
    updates.schedule_time = body.scheduleTime;
  }
  if (typeof body.call2Enabled === "boolean") updates.call_2_enabled = body.call2Enabled;
  if (typeof body.call2Mode === "string" && VALID_MODES.has(body.call2Mode as Call2Mode)) {
    updates.call_2_mode = body.call2Mode;
  }
  if (typeof body.call2DelayMinutes === "number") {
    updates.call_2_delay_minutes = Math.max(5, Math.min(120, Math.round(body.call2DelayMinutes)));
  }

  const { data: updated, error } = await admin
    .from("patient_ai_voice_reminders")
    .update(updates)
    .eq("id", id)
    .eq("account_id", account.id)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || "Reminder not found." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, reminder: updated }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(request: Request) {
  const ctx = await resolvePatientAccount(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: NO_STORE_HEADERS });
  }
  const { admin, account } = ctx;

  const id = new URL(request.url).searchParams.get("id")?.trim() || "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Valid reminder id is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const { error } = await admin
    .from("patient_ai_voice_reminders")
    .delete()
    .eq("id", id)
    .eq("account_id", account.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
