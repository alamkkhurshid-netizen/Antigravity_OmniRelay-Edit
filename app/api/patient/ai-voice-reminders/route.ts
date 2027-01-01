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
const MAX_ACTIVE_REMINDERS = 20;

function isValidCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getCurrentIstMins(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hh * 60 + mm;
}

function parseHhmmToMins(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

async function cancelPendingCall2(
  admin: NonNullable<ReturnType<typeof createServiceAdminClient>>,
  accountId: string,
  reminderId: string,
  status: "skipped_inactive" | "skipped_confirmed" = "skipped_inactive"
): Promise<{ error: string | null }> {
  const { error } = await admin
    .from("patient_ai_voice_call_runs")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("reminder_id", reminderId)
    .eq("account_id", accountId)
    .eq("call_stage", 2)
    .eq("status", "scheduled");
  if (error) {
    console.error("[ai-voice-reminders] cancelPendingCall2 failed", { reminderId, error: error.message });
    return { error: error.message };
  }
  return { error: null };
}

async function countFamilyDailyCall1Runs(
  admin: NonNullable<ReturnType<typeof createServiceAdminClient>>,
  accountId: string,
  runDate: string
): Promise<{ count: number; error: string | null }> {
  const { data: famRems, error: famErr } = await admin
    .from("patient_ai_voice_reminders")
    .select("id")
    .eq("account_id", accountId)
    .not("target_family_member_id", "is", null);
  if (famErr) {
    return { count: 0, error: famErr.message };
  }
  const famIds = (famRems ?? []).map((r: any) => String(r.id));
  if (famIds.length === 0) return { count: 0, error: null };

  const { count, error } = await admin
    .from("patient_ai_voice_call_runs")
    .select("id", { count: "exact", head: true })
    .eq("account_id", accountId)
    .eq("run_date", runDate)
    .eq("call_stage", 1)
    .in("reminder_id", famIds)
    .in("status", ["scheduled", "dialing", "answered", "confirmed", "snoozed", "missed", "opted_out"]);
  if (error) return { count: 0, error: error.message };
  return { count: count ?? 0, error: null };
}

async function resolvePatientAccount(request: Request) {
  const admin = createServiceAdminClient();
  if (!admin) return { error: "Service unavailable.", status: 503 as const };

  const session = await verifyPatientPortalSession(request, admin, SCOPES);
  if (!session) return { error: "Unauthorized session.", status: 401 as const };
  if (session.forbiddenScope) return { error: "Forbidden scope.", status: 403 as const };

  const phone = normalizeCanonicalPhone(session.patient.phone);
  if (!phone.e164) return { error: "Verified mobile number required for AI voice calls.", status: 400 as const };

  let { data: account, error: acctErr } = await admin
    .from("patient_accounts")
    .select("id, phone_e164, full_name")
    .eq("phone_e164", phone.e164)
    .maybeSingle();

  if (acctErr) {
    console.error("[ai-voice-reminders] account lookup failed", acctErr.message);
    return { error: "Could not load patient account.", status: 500 as const };
  }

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

  const isVerified = String(session.patient.identity_status || "").toLowerCase() === "verified";

  const { data: wallet, error: walletErr } = await admin.rpc("ensure_patient_voice_wallet", {
    p_account_id: account.id,
    p_grant_bonus: isVerified,
  });
  if (walletErr) {
    console.error("[ai-voice-reminders] wallet initialization failed", walletErr.message);
    return { error: "Could not load wallet.", status: 500 as const };
  }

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
      .is("deleted_at", null)
      .order("schedule_time", { ascending: true })
      .limit(50),
    admin
      .from("patient_ai_voice_call_runs")
      .select("id, reminder_id, run_date, call_stage, scheduled_for, status, duration_seconds, billed_pulses, billed_paise, dtmf_or_intent, is_test, created_at")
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

  if (remRes.error || runsRes.error || txRes.error || famRes.error) {
    console.error("[ai-voice-reminders] GET query failed", {
      rem: remRes.error?.message,
      runs: runsRes.error?.message,
      tx: txRes.error?.message,
      fam: famRes.error?.message,
    });
    return NextResponse.json(
      { error: "Failed to load AI voice reminders. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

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
    const { data: rem, error: remErr } = await admin
      .from("patient_ai_voice_reminders")
      .select("*")
      .eq("id", reminderId)
      .eq("account_id", account.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (remErr) {
      return NextResponse.json({ error: "Failed to load reminder." }, { status: 500, headers: NO_STORE_HEADERS });
    }
    if (!rem) {
      return NextResponse.json({ error: "Reminder not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }
    if (!rem.active) {
      return NextResponse.json({ error: "This reminder is paused. Enable it before testing a call." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const istDate = getIstDateKey();
    const isFamilyTarget = Boolean(rem.target_family_member_id && rem.target_phone_e164);

    if (isFamilyTarget) {
      if (Number((ctx.wallet as any)?.total_recharged_paise ?? 0) <= 0) {
        return NextResponse.json(
          { error: "Free ₹20 trial is for your own number only. Recharge ₹99+ to call verified family members." },
          { status: 402, headers: NO_STORE_HEADERS }
        );
      }
      const { data: fam, error: famErr } = await admin
        .from("patient_family_members")
        .select("opted_out_at, phone_verified_at, full_name")
        .eq("id", rem.target_family_member_id)
        .eq("account_id", account.id)
        .maybeSingle();
      if (famErr || !fam || !fam.phone_verified_at || fam.opted_out_at) {
        return NextResponse.json(
          { error: `${fam?.full_name || "Family member"} is unverified or has opted out of AI calls.` },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (isLivePatientVoiceCallsEnabled()) {
        const mins = getCurrentIstMins();
        if (mins < 9 * 60 || mins >= 20 * 60 + 30) {
          return NextResponse.json(
            { error: "Family AI reminder calls can only be placed between 09:00 and 20:30 IST." },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
      }
      const cap = await countFamilyDailyCall1Runs(admin, account.id, istDate);
      if (cap.error) {
        return NextResponse.json({ error: "Failed verifying daily family call limit." }, { status: 500, headers: NO_STORE_HEADERS });
      }
      if (cap.count >= 2) {
        return NextResponse.json(
          { error: "Daily cap of 2 AI reminder calls for family members reached today." },
          { status: 429, headers: NO_STORE_HEADERS }
        );
      }
    }

    const { data: existingRun, error: existingErr } = await admin
      .from("patient_ai_voice_call_runs")
      .select("id, status")
      .eq("reminder_id", rem.id)
      .eq("run_date", istDate)
      .eq("call_stage", 1)
      .maybeSingle();
    if (existingErr) {
      return NextResponse.json({ error: "Failed checking today's call run." }, { status: 500, headers: NO_STORE_HEADERS });
    }
    if (existingRun && existingRun.status !== "scheduled") {
      return NextResponse.json(
        { error: `Today's reminder call was already processed (status: ${existingRun.status}). Wait for tomorrow's run or test another reminder.` },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const { data: run, error: runErr } = existingRun
      ? await admin
          .from("patient_ai_voice_call_runs")
          .update({ is_test: true, status: "dialing", updated_at: new Date().toISOString() })
          .eq("id", existingRun.id)
          .eq("account_id", account.id)
          .eq("status", "scheduled")
          .select("*")
          .maybeSingle()
      : await admin
          .from("patient_ai_voice_call_runs")
          .insert({
            reminder_id: rem.id,
            account_id: account.id,
            run_date: istDate,
            call_stage: 1,
            scheduled_for: new Date().toISOString(),
            status: "scheduled",
            is_test: true,
          })
          .select("*")
          .single();

    if (runErr) {
      const code = (runErr as any).code === "23505" ? 409 : 400;
      return NextResponse.json({ error: code === 409 ? "Today's reminder call is already running." : runErr.message }, { status: code, headers: NO_STORE_HEADERS });
    }
    if (!run) {
      return NextResponse.json({ error: "Today's reminder call is already being processed." }, { status: 409, headers: NO_STORE_HEADERS });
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
      existingMetadata: (run.metadata as Record<string, unknown>) ?? {},
    });

    const httpStatus = dispatch.ok
      ? 200
      : dispatch.status === "skipped_low_balance"
        ? 402
        : dispatch.status === "skipped_opted_out"
          ? 403
          : dispatch.status === "skipped_trai_window" || dispatch.status === "skipped_inactive"
            ? 400
            : 502;

    return NextResponse.json({ ok: dispatch.ok, dispatch }, { status: httpStatus, headers: NO_STORE_HEADERS });
  }

  if (action === "confirm_today") {
    const reminderId = String(body.reminderId ?? "").trim();
    if (!UUID_RE.test(reminderId)) {
      return NextResponse.json({ error: "Valid reminderId is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const cancelRes = await cancelPendingCall2(admin, account.id, reminderId, "skipped_confirmed");
    if (cancelRes.error) {
      return NextResponse.json({ error: "Could not skip Call 2 right now." }, { status: 500, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, message: "Confirmed! Call 2 skipped to save wallet balance." }, { headers: NO_STORE_HEADERS });
  }

  const callerName = String(body.callerDisplayName ?? account.full_name ?? "Champion").trim().slice(0, 60);
  const title = String(body.title ?? "").trim().slice(0, 100);
  const categoryRaw = String(body.category ?? "workout") as AiReminderCategory;
  const toneRaw = String(body.toneStyle ?? "high_energy_coach") as AiReminderTone;
  const modeRaw = String(body.call2Mode ?? "retry_if_unconfirmed") as Call2Mode;
  const script = String(body.customScript ?? "").trim().slice(0, 600);
  const scheduleTime = String(body.scheduleTime ?? "05:00").trim();
  const call2Enabled = body.call2Enabled === true;
  const call2Delay = Math.max(5, Math.min(120, Number(body.call2DelayMinutes ?? 15) || 15));
  const rawTemplateId = String(body.templateId ?? "custom").trim().slice(0, 35);
  const istDate = getIstDateKey();
  const currentIstMins = getCurrentIstMins();

  // Default to One-time (today IST) unless recurrence === "daily" is explicitly requested
  const recurrence = body.recurrence === "daily" ? "daily" : "once";
  const rawScheduleDate = String(body.scheduleDate ?? "").trim();
  const effectiveScheduleDate = recurrence === "once" ? (rawScheduleDate || istDate) : null;

  if (!title || !script) {
    return NextResponse.json({ error: "Title and personalized script are required." }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const mod = moderateCustomReminderScript(`${callerName} ${title} ${script}`);
  if (!mod.ok) {
    return NextResponse.json({ error: mod.reason }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)) {
    return NextResponse.json({ error: "Schedule time must be in HH:MM format (e.g. 05:00)." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const scheduleMins = parseHhmmToMins(scheduleTime);
  if (effectiveScheduleDate) {
    if (!isValidCalendarDate(effectiveScheduleDate)) {
      return NextResponse.json({ error: "Please select a valid calendar date (YYYY-MM-DD)." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (effectiveScheduleDate < istDate) {
      return NextResponse.json({ error: "Reminder date cannot be in the past." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (effectiveScheduleDate === istDate && scheduleMins < currentIstMins - 1) {
      return NextResponse.json(
        { error: "That time has already passed today (IST). Choose a later time or tomorrow's date." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
  }

  let targetFamilyMemberId: string | null = null;
  let targetPhoneE164: string | null = null;
  const rawFamilyId = body.targetFamilyMemberId ? String(body.targetFamilyMemberId).trim() : "";
  if (rawFamilyId) {
    if (!UUID_RE.test(rawFamilyId)) {
      return NextResponse.json({ error: "Invalid family member selected." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (scheduleMins < 9 * 60 || scheduleMins >= 20 * 60 + 30) {
      return NextResponse.json(
        { error: "Family AI reminder calls must be scheduled between 09:00 and 20:29 IST." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    if (Number((ctx.wallet as any)?.total_recharged_paise ?? 0) <= 0) {
      return NextResponse.json(
        { error: "Free ₹20 trial is for your own number only. Recharge ₹99+ to unlock verified family AI calls." },
        { status: 402, headers: NO_STORE_HEADERS }
      );
    }
    const { data: fam, error: famErr } = await admin
      .from("patient_family_members")
      .select("id, full_name, phone_e164, phone_verified_at, opted_out_at")
      .eq("id", rawFamilyId)
      .eq("account_id", account.id)
      .maybeSingle();
    if (famErr || !fam || !fam.phone_e164 || !fam.phone_verified_at) {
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

  // Enforce active reminder cap + duplicate active reminder guard
  const { data: activeRows, error: activeErr } = await admin
    .from("patient_ai_voice_reminders")
    .select("id, title, schedule_time, schedule_date, template_id, target_family_member_id")
    .eq("account_id", account.id)
    .eq("active", true)
    .is("deleted_at", null);
  if (activeErr) {
    return NextResponse.json({ error: "Failed checking existing reminders." }, { status: 500, headers: NO_STORE_HEADERS });
  }
  if ((activeRows ?? []).length >= MAX_ACTIVE_REMINDERS) {
    return NextResponse.json(
      { error: `Maximum of ${MAX_ACTIVE_REMINDERS} active reminders reached. Pause or delete one first.` },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const normTitle = title.toLowerCase();
  const duplicate = (activeRows ?? []).find((r: any) => {
    const legacyDate = String(r.template_id || "").match(/@(\d{4}-\d{2}-\d{2})$/)?.[1] ?? null;
    const rowDate = r.schedule_date || legacyDate || null;
    return (
      String(r.title || "").trim().toLowerCase() === normTitle &&
      String(r.schedule_time || "") === scheduleTime &&
      rowDate === effectiveScheduleDate &&
      (r.target_family_member_id || null) === targetFamilyMemberId
    );
  });
  if (duplicate) {
    return NextResponse.json(
      { error: "An identical active reminder is already scheduled for that time and date." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const idempotencyKeyRaw =
    request.headers.get("idempotency-key")?.trim() ||
    (typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "");
  const idempotencyKey = idempotencyKeyRaw ? idempotencyKeyRaw.slice(0, 128) : null;

  const templateId = effectiveScheduleDate ? `${rawTemplateId}@${effectiveScheduleDate}` : rawTemplateId;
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
      schedule_date: effectiveScheduleDate,
      idempotency_key: idempotencyKey,
      call_2_enabled: call2Enabled,
      call_2_mode: VALID_MODES.has(modeRaw) ? modeRaw : "retry_if_unconfirmed",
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
    const status = (error as any).code === "23505" ? 409 : 400;
    return NextResponse.json(
      { error: status === 409 ? "This reminder request was already submitted." : error.message },
      { status, headers: NO_STORE_HEADERS }
    );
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

  const { data: existingRem, error: existingErr } = await admin
    .from("patient_ai_voice_reminders")
    .select("*")
    .eq("id", id)
    .eq("account_id", account.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (existingErr) {
    return NextResponse.json({ error: "Failed loading reminder." }, { status: 500, headers: NO_STORE_HEADERS });
  }
  if (!existingRem) {
    return NextResponse.json({ error: "Reminder not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.active === "boolean") {
    if (body.active === true && !existingRem.active) {
      const { count: activeCount, error: countErr } = await admin
        .from("patient_ai_voice_reminders")
        .select("id", { count: "exact", head: true })
        .eq("account_id", account.id)
        .eq("active", true)
        .is("deleted_at", null);
      if (countErr) {
        return NextResponse.json({ error: "Failed checking active reminder limit." }, { status: 500, headers: NO_STORE_HEADERS });
      }
      if ((activeCount ?? 0) >= MAX_ACTIVE_REMINDERS) {
        return NextResponse.json(
          { error: `Maximum of ${MAX_ACTIVE_REMINDERS} active reminders reached. Pause or delete one first.` },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }
    if (body.active === true && existingRem.target_family_member_id) {
      const { data: fam, error: famErr } = await admin
        .from("patient_family_members")
        .select("opted_out_at, phone_verified_at, full_name")
        .eq("id", existingRem.target_family_member_id)
        .eq("account_id", account.id)
        .maybeSingle();
      if (famErr) {
        return NextResponse.json({ error: "Failed checking family consent status." }, { status: 500, headers: NO_STORE_HEADERS });
      }
      if (!fam || !fam.phone_verified_at || fam.opted_out_at) {
        return NextResponse.json(
          { error: `${fam?.full_name || "Family member"} must have a verified phone and not be opted out of AI calls.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
    }
    updates.active = body.active;
  }

  const nextCaller = typeof body.callerDisplayName === "string" ? body.callerDisplayName.trim().slice(0, 60) : existingRem.caller_display_name;
  const nextTitle = typeof body.title === "string" ? body.title.trim().slice(0, 100) : existingRem.title;
  const nextScript = typeof body.customScript === "string" ? body.customScript.trim().slice(0, 600) : existingRem.custom_script;
  if (typeof body.title === "string" || typeof body.customScript === "string" || typeof body.callerDisplayName === "string") {
    if (!nextTitle || !nextScript) {
      return NextResponse.json({ error: "Title and personalized script are required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const mod = moderateCustomReminderScript(`${nextCaller} ${nextTitle} ${nextScript}`);
    if (!mod.ok) {
      return NextResponse.json({ error: mod.reason }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (typeof body.title === "string") updates.title = nextTitle;
    if (typeof body.customScript === "string") updates.custom_script = nextScript;
    if (typeof body.callerDisplayName === "string" && nextCaller) updates.caller_display_name = nextCaller;
  }

  if (typeof body.scheduleTime === "string") {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.scheduleTime)) {
      return NextResponse.json({ error: "Schedule time must be in HH:MM format." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (existingRem.target_family_member_id) {
      const mins = parseHhmmToMins(body.scheduleTime);
      if (mins < 9 * 60 || mins >= 20 * 60 + 30) {
        return NextResponse.json(
          { error: "Family AI reminder calls must be scheduled between 09:00 and 20:29 IST." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
    }
    updates.schedule_time = body.scheduleTime;
  }

  const istDate = getIstDateKey();
  if (body.recurrence === "daily") {
    updates.schedule_date = null;
    updates.template_id = String(existingRem.template_id || "custom").replace(/@\d{4}-\d{2}-\d{2}$/, "");
  } else if (typeof body.scheduleDate === "string" && body.scheduleDate.trim()) {
    const d = body.scheduleDate.trim();
    if (!isValidCalendarDate(d) || d < istDate) {
      return NextResponse.json({ error: "Reminder date must be a valid date today or in the future." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    updates.schedule_date = d;
    const baseTpl = String(existingRem.template_id || "custom").replace(/@\d{4}-\d{2}-\d{2}$/, "");
    updates.template_id = `${baseTpl}@${d}`;
  }

  const effectiveNextDate = updates.schedule_date !== undefined ? updates.schedule_date : existingRem.schedule_date;
  const effectiveNextTime = String(updates.schedule_time ?? existingRem.schedule_time);
  if (effectiveNextDate === istDate && parseHhmmToMins(effectiveNextTime) < getCurrentIstMins() - 1) {
    return NextResponse.json(
      { error: "That time has already passed today (IST). Choose a later time or tomorrow's date." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof body.toneStyle === "string" && VALID_TONES.has(body.toneStyle as AiReminderTone)) {
    updates.tone_style = body.toneStyle;
  }
  if (typeof body.category === "string" && VALID_CATEGORIES.has(body.category as AiReminderCategory)) {
    updates.category = body.category;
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
    .is("deleted_at", null)
    .select("*")
    .maybeSingle();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || "Reminder not found." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  // Cancel any pending Call 2 when pausing or disabling Call 2
  if (updates.active === false || updates.call_2_enabled === false) {
    const cancelRes = await cancelPendingCall2(admin, account.id, id, "skipped_inactive");
    if (cancelRes.error) {
      return NextResponse.json({ error: "Reminder updated, but failed cancelling pending Call 2." }, { status: 500, headers: NO_STORE_HEADERS });
    }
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

  const nowIso = new Date().toISOString();
  const { data: softDeleted, error } = await admin
    .from("patient_ai_voice_reminders")
    .update({ active: false, deleted_at: nowIso, updated_at: nowIso })
    .eq("id", id)
    .eq("account_id", account.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (!softDeleted) {
    return NextResponse.json({ error: "Reminder not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const cancelRes = await cancelPendingCall2(admin, account.id, id, "skipped_inactive");
  if (cancelRes.error) {
    return NextResponse.json({ error: "Reminder deleted, but failed cancelling pending Call 2." }, { status: 500, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
