import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";

const COOKIE_NAME = "omnirelay_patient_session";
const HEADERS = { "Cache-Control": "no-store, max-age=0", "Referrer-Policy": "no-referrer" };

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readSessionToken(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${COOKIE_NAME}=`));
  return match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : "";
}

function normalizePhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length >= 11) return `+${digits}`;
  return "";
}

async function fetchLiveAqi(pinCode: string): Promise<{
  us_aqi: number | null;
  pm2_5: number | null;
  label: string;
  city: string;
} | null> {
  const cleanPin = pinCode.replace(/\D/g, "").slice(0, 6);
  if (cleanPin.length < 6) return null;
  try {
    const geoResp = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanPin)}&count=1&countryCode=IN`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!geoResp.ok) return null;
    const geoJson = (await geoResp.json()) as {
      results?: Array<{ latitude: number; longitude: number; name?: string }>;
    };
    const loc = geoJson.results?.[0];
    if (!loc) return null;

    const aqiResp = await fetch(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.latitude}&longitude=${loc.longitude}&current=us_aqi,pm2_5`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!aqiResp.ok) return null;
    const aqiJson = (await aqiResp.json()) as {
      current?: { us_aqi?: number; pm2_5?: number };
    };
    const usAqi = aqiJson.current?.us_aqi ?? null;
    const pm25 = aqiJson.current?.pm2_5 ?? null;
    let label = "Good";
    if (usAqi != null) {
      if (usAqi > 200) label = "Very Unhealthy";
      else if (usAqi > 150) label = "Unhealthy";
      else if (usAqi > 100) label = "Sensitive";
      else if (usAqi > 50) label = "Moderate";
    }
    return { us_aqi: usAqi, pm2_5: pm25, label, city: loc.name || `PIN ${cleanPin}` };
  } catch {
    return null;
  }
}

async function resolveSessionContext(request: Request) {
  const token = readSessionToken(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return { error: "Session expired or invalid.", status: 401 as const };

  const admin = adminClient();
  if (!admin) return { error: "Service temporarily unavailable.", status: 503 as const };

  const { data: portalData, error } = await admin.rpc("get_patient_portal", { p_token: token });
  if (error || !portalData) return { error: "Invalid session.", status: 403 as const };

  const patient = (portalData.patient ?? {}) as Record<string, unknown>;
  const rawPhone = String(patient.phone ?? patient.customer_phone ?? "");
  const phoneE164 = normalizePhone(rawPhone);
  const fullName = String(patient.name ?? patient.full_name ?? "").trim();

  if (!phoneE164) return { admin, portalData, account: null, phoneE164: "" };

  const { data: existing } = await admin
    .from("patient_accounts")
    .select("*")
    .eq("phone_e164", phoneE164)
    .maybeSingle();

  let account = existing;
  if (!account) {
    const { data: created } = await admin
      .from("patient_accounts")
      .insert({
        phone_e164: phoneE164,
        full_name: fullName,
        email: String(patient.email ?? "").trim(),
      })
      .select("*")
      .single();
    account = created ?? null;
  }

  return { admin, portalData, account, phoneE164 };
}

export async function GET(request: Request) {
  const ctx = await resolveSessionContext(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: HEADERS });
  }
  const { admin, account, phoneE164, portalData } = ctx;
  if (!account) {
    return NextResponse.json(
      {
        account: null,
        family_members: [],
        medicine_reminders: [],
        cross_clinic_appointments: portalData.appointments ?? [],
        clinic_resources: [],
        consent: { analytics_cookies: false, personalized_wellness_offers: false, whatsapp_reminders: true },
      },
      { headers: HEADERS }
    );
  }

  const last10 = phoneE164.replace(/\D/g, "").slice(-10);

  const todayDate = new Date().toISOString().slice(0, 10);

  const weekKey = (() => {
    const d = new Date();
    const firstJan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const days = Math.floor((d.getTime() - firstJan.getTime()) / 86400000);
    return `${d.getUTCFullYear()}-W${String(Math.ceil((days + firstJan.getUTCDay() + 1) / 7)).padStart(2, "0")}`;
  })();

  const [familyRes, remRes, consentRes, habitRes, apptsRes, storeRes, vitalsRes, manualApptsRes, oemRes, inviteRes, refProgRes, careCoinsRes, coinLedgerRes, localAqi] = await Promise.all([
    admin.from("patient_family_members").select("*").eq("account_id", account.id).order("created_at", { ascending: true }),
    admin.from("medicine_reminders").select("*").eq("account_id", account.id).order("created_at", { ascending: false }),
    admin.from("patient_consents").select("*").eq("account_id", account.id).maybeSingle(),
    admin
      .from("patient_habit_logs")
      .select("*")
      .eq("account_id", account.id)
      .order("log_date", { ascending: false })
      .limit(7),
    last10
      ? admin
          .from("appointments")
          .select("id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status, reschedule_status, notes")
          .ilike("customer_phone", `%${last10}`)
          .order("starts_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    admin
      .from("retail_products")
      .select("id, organization_id, title, price_paise, currency, image_url")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(6),
    admin
      .from("patient_vitals_logs")
      .select("*")
      .eq("account_id", account.id)
      .order("recorded_at", { ascending: false })
      .limit(10),
    admin
      .from("patient_manual_appointments")
      .select("*")
      .eq("account_id", account.id)
      .order("starts_at", { ascending: false })
      .limit(20),
    admin
      .from("oem_wellness_offers")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(6),
    admin
      .from("patient_share_invites")
      .select("*")
      .eq("account_id", account.id)
      .eq("week_key", weekKey)
      .maybeSingle(),
    admin
      .from("patient_referral_progress")
      .select("*")
      .eq("account_id", account.id)
      .maybeSingle(),
    admin
      .from("patient_care_coins")
      .select("*")
      .eq("account_id", account.id)
      .maybeSingle(),
    admin
      .from("patient_coin_ledger")
      .select("*")
      .eq("account_id", account.id)
      .order("created_at", { ascending: false })
      .limit(10),
    fetchLiveAqi(String(account.pin_code ?? "")),
  ]);

  const appts = apptsRes.data ?? [];
  const orgIds = Array.from(new Set(appts.map((a) => String(a.organization_id || "")).filter(Boolean)));
  const currentOrgId = String((portalData.organization as Record<string, unknown> | undefined)?.id ?? "");
  if (currentOrgId && !orgIds.includes(currentOrgId)) orgIds.push(currentOrgId);

  let orgMap: Record<string, { name: string; slug: string; phone: string }> = {};
  let resources: Record<string, unknown>[] = [];

  if (orgIds.length > 0) {
    const [orgsRes, resList] = await Promise.all([
      admin.from("organizations").select("id, name, slug, extra").in("id", orgIds),
      admin
        .from("clinic_patient_resources")
        .select("*")
        .in("organization_id", orgIds)
        .order("published_at", { ascending: false })
        .limit(20),
    ]);
    for (const o of orgsRes.data ?? []) {
      const extra = (o.extra as Record<string, unknown> | null) ?? {};
      const phone = String(extra.phone || extra.clinic_phone || extra.whatsapp_phone || "+918031008500");
      orgMap[String(o.id)] = { name: String(o.name ?? "Clinic"), slug: String(o.slug ?? ""), phone };
    }
    resources = resList.data ?? [];
  }

  const resourceIds = Array.from(new Set(appts.map((a) => String(a.resource_id || "")).filter(Boolean)));
  const docMap: Record<string, string> = {};
  if (resourceIds.length > 0) {
    const { data: docsData } = await admin.from("booking_resources").select("id, name").in("id", resourceIds);
    for (const d of docsData ?? []) {
      docMap[String(d.id)] = String(d.name ?? "Doctor");
    }
  }

  const crossClinicAppointments = appts.map((a) => {
    const org = orgMap[String(a.organization_id)] ?? { name: "Synthycon Clinic", slug: "", phone: "+918031008500" };
    return {
      id: a.id,
      organization_id: a.organization_id,
      clinic_name: org.name,
      clinic_slug: org.slug,
      clinic_phone: org.phone,
      resource_id: a.resource_id,
      location_id: a.location_id,
      service_id: a.service_id,
      doctor_name: docMap[String(a.resource_id || "")] || "Clinic Doctor",
      starts_at: a.starts_at,
      ends_at: a.ends_at,
      status: a.status,
      notes: a.notes,
      is_manual: false,
    };
  });

  const manualAppointments = (manualApptsRes.data ?? []).map((m) => ({
    id: m.id,
    organization_id: "manual",
    clinic_name: m.clinic_name,
    clinic_slug: "",
    clinic_phone: "",
    doctor_name: m.doctor_name,
    department: m.department,
    fee_inr: m.fee_inr,
    starts_at: m.starts_at,
    status: "local",
    notes: m.notes,
    is_manual: true,
  }));

  const habitRows = habitRes.data ?? [];
  const todayHabit = habitRows.find((h) => String(h.log_date) === todayDate) ?? null;
  const latestHabit = todayHabit ?? habitRows[0] ?? null;

  return NextResponse.json(
    {
      account,
      family_members: familyRes.data ?? [],
      medicine_reminders: remRes.data ?? [],
      cross_clinic_appointments: [...crossClinicAppointments, ...manualAppointments].sort(
        (a, b) => new Date(String(b.starts_at)).getTime() - new Date(String(a.starts_at)).getTime()
      ),
      clinic_resources: resources,
      local_aqi: localAqi,
      store_products: (storeRes.data ?? []).map((p) => ({
        id: p.id,
        organization_id: p.organization_id,
        title: p.title,
        price_inr: Math.round(Number(p.price_paise ?? 0) / 100),
        clinic_slug: orgMap[String(p.organization_id)]?.slug || "",
      })),
      habit_state: latestHabit
        ? {
            alarm_time: latestHabit.alarm_time,
            alarm_enabled: latestHabit.alarm_enabled,
            mission_type: latestHabit.mission_type,
            completed_habits: todayHabit ? latestHabit.completed_habits : [],
            mission_completed: todayHabit ? latestHabit.mission_completed : false,
            streak_count: latestHabit.streak_count ?? 0,
            water_glasses: todayHabit ? (latestHabit.water_glasses ?? 0) : 0,
            is_rest_day: todayHabit ? Boolean(latestHabit.is_rest_day) : false,
            habit_score: latestHabit.habit_score ?? 60,
          }
        : null,
      habit_history_7d: habitRows.map((h) => ({
        log_date: h.log_date,
        completed_habits: Array.isArray(h.completed_habits) ? h.completed_habits : [],
        is_rest_day: Boolean(h.is_rest_day),
      })),
      vitals_logs: vitalsRes.data ?? [],
      oem_offers: oemRes.data ?? [],
      care_coins: (() => {
        const c = careCoinsRes.data;
        const streak = Number(c?.current_streak ?? 0);
        const multiplier = streak >= 30 ? 2 : streak >= 7 ? 1.5 : 1;
        return {
          balance: Number(c?.balance ?? 0),
          lifetime_earned: Number(c?.lifetime_earned ?? 0),
          current_streak: streak,
          multiplier,
          checked_in_today: c?.last_checkin_date === todayDate,
          daily_tip_claimed_today: c?.daily_tip_claimed_date === todayDate,
          ledger: coinLedgerRes.data ?? [],
        };
      })(),
      share_wallet: (() => {
        const weeklyMissionsDone = habitRows.filter((h) => Boolean(h.mission_completed)).length;
        const referralsDone = Number(refProgRes.data?.clinic_referrals_count ?? 0);
        const currentScore = Number(latestHabit?.habit_score ?? 60);
        const taskEligible = weeklyMissionsDone >= 5 || referralsDone >= 5 || currentScore >= 75;
        const invite = inviteRes.data;
        const maxUses = Number(invite?.max_uses ?? 2);
        const usedCount = Number(invite?.used_count ?? 0);
        return {
          week_key: weekKey,
          task_eligible: taskEligible,
          weekly_missions_done: weeklyMissionsDone,
          clinic_referrals_done: referralsDone,
          habit_score: currentScore,
          is_unlocked: Boolean(invite) && usedCount < maxUses,
          invites_remaining: invite ? Math.max(0, maxUses - usedCount) : 0,
          max_uses: maxUses,
          invite_code: invite?.invite_code ?? null,
        };
      })(),
      consent: consentRes.data ?? {
        analytics_cookies: false,
        personalized_wellness_offers: false,
        whatsapp_reminders: true,
      },
    },
    { headers: HEADERS }
  );
}

export async function POST(request: Request) {
  const ctx = await resolveSessionContext(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: HEADERS });
  }
  const { admin, account } = ctx;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "discover_clinics") {
    const q = String(body.query ?? "").trim();
    const { data: orgs } = await admin
      .from("organizations")
      .select("id, name, slug")
      .order("created_at", { ascending: false })
      .limit(20);
    const orgList = (orgs ?? []).filter((o) =>
      q ? String(o.name || "").toLowerCase().includes(q.toLowerCase()) : true
    );
    const ids = orgList.map((o) => o.id);
    const { data: docs } = ids.length
      ? await admin
          .from("booking_resources")
          .select("id, organization_id, name, specialty")
          .in("organization_id", ids)
          .eq("is_active", true)
      : { data: [] as Record<string, unknown>[] };

    const docsByOrg: Record<string, string[]> = {};
    for (const d of docs ?? []) {
      const oid = String(d.organization_id);
      if (!docsByOrg[oid]) docsByOrg[oid] = [];
      docsByOrg[oid].push(String(d.name || "Doctor"));
    }

    return NextResponse.json(
      {
        clinics: orgList.slice(0, 8).map((o) => ({
          id: o.id,
          name: o.name,
          slug: o.slug,
          doctors: docsByOrg[String(o.id)] ?? [],
        })),
      },
      { headers: HEADERS }
    );
  }

  if (action === "medgemma_search") {
    const query = String(body.query ?? "").trim().slice(0, 300);
    const pinCode = String(body.pin_code ?? account?.pin_code ?? "").trim();
    if (!query) {
      return NextResponse.json({ error: "Enter a health question." }, { status: 400, headers: HEADERS });
    }

    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    let answer =
      "For accurate medical advice tailored to your history, please book a consultation with a doctor at your Synthycon clinic. Stay hydrated, monitor symptoms, and seek urgent 108 care for severe pain, high fever, or breathing difficulty.";

    if (geminiKey) {
      try {
        const prompt = `You are MedGemma Health Guide inside a patient companion app (India, PIN code: ${pinCode || "India"}). Give a concise, 3-sentence educational answer for: "${query}". Never diagnose or prescribe medicines. End by suggesting booking a doctor consultation if symptoms persist.`;
        const { response: resp } = await fetchWithGeminiFallback({
          apiKey: geminiKey,
          preferredModel: "gemini-flash-lite-latest",
          buildUrl: (m) =>
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
          body: { contents: [{ parts: [{ text: prompt }] }] },
        });
        if (resp?.ok) {
          const json = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) answer = text;
        }
      } catch {
        // Fallback informational message already set
      }
    }

    return NextResponse.json(
      {
        answer,
        disclaimer: "Informational only — not a medical diagnosis.",
      },
      { headers: HEADERS }
    );
  }

  if (!account) {
    return NextResponse.json({ error: "Patient account not linked." }, { status: 400, headers: HEADERS });
  }

  if (action === "update_broadcast_prefs") {
    const clinicOptIn = typeof body.clinic_broadcast_opt_in === "boolean" ? body.clinic_broadcast_opt_in : Boolean(account.clinic_broadcast_opt_in ?? true);
    const doctorOptIn = typeof body.doctor_broadcast_opt_in === "boolean" ? body.doctor_broadcast_opt_in : Boolean(account.doctor_broadcast_opt_in ?? true);

    const { data: updated, error } = await admin
      .from("patient_accounts")
      .update({
        clinic_broadcast_opt_in: clinicOptIn,
        doctor_broadcast_opt_in: doctorOptIn,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, account: updated }, { headers: HEADERS });
  }

  if (action === "request_holiday_refund") {
    const appointmentId = String(body.appointment_id ?? "").trim();
    if (!appointmentId) {
      return NextResponse.json({ error: "Appointment ID is required." }, { status: 400, headers: HEADERS });
    }
    const last10 = String(account.phone_e164 ?? "").replace(/\D/g, "").slice(-10);
    const { data: appt } = await admin
      .from("appointments")
      .select("id, customer_phone")
      .eq("id", appointmentId)
      .maybeSingle();

    if (!appt || (last10 && !String(appt.customer_phone ?? "").replace(/\D/g, "").endsWith(last10))) {
      return NextResponse.json({ error: "Appointment not found for this Care Pass." }, { status: 404, headers: HEADERS });
    }

    const { error } = await admin
      .from("appointments")
      .update({
        reschedule_status: "refund_initiated",
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", appointmentId);

    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  }

  if (action === "save_profile") {
    const fullName = String(body.full_name ?? "").trim();
    const rawPhone = String(body.phone_e164 ?? account.phone_e164 ?? "").trim();
    const normalizedPhone = rawPhone.replace(/[^\d+]/g, "");
    const age = Number(body.age);
    const gender = String(body.gender ?? "").trim();
    const email = String(body.email ?? "").trim();
    const pinCode = String(body.pin_code ?? "").replace(/\D/g, "").slice(0, 6);

    if (!fullName || normalizedPhone.replace(/\D/g, "").length < 10 || !Number.isFinite(age) || age < 0 || age > 125 || !gender || !email) {
      return NextResponse.json(
        { error: "Name, Phone Number, Email, Age, and Gender are required." },
        { status: 400, headers: HEADERS }
      );
    }

    const { data: updated, error } = await admin
      .from("patient_accounts")
      .update({
        full_name: fullName,
        phone_e164: normalizedPhone,
        age: Math.round(age),
        gender,
        email,
        ...(pinCode.length === 6 ? { pin_code: pinCode } : {}),
        profile_completed: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", account.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, account: updated }, { headers: HEADERS });
  }

  if (action === "add_family_member") {
    const fullName = String(body.full_name ?? "").trim();
    const relation = String(body.relation ?? "family").trim();
    const age = body.age != null && body.age !== "" ? Number(body.age) : null;
    const gender = String(body.gender ?? "").trim();
    if (!fullName) {
      return NextResponse.json({ error: "Family member name is required." }, { status: 400, headers: HEADERS });
    }
    const { data, error } = await admin
      .from("patient_family_members")
      .insert({
        account_id: account.id,
        full_name: fullName,
        relation,
        age: age !== null && Number.isFinite(age) ? Math.round(age) : null,
        gender,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, member: data }, { headers: HEADERS });
  }

  if (action === "remove_family_member") {
    const memberId = String(body.member_id ?? "");
    const { error } = await admin
      .from("patient_family_members")
      .delete()
      .eq("id", memberId)
      .eq("account_id", account.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  }

  if (action === "add_medicine_reminder") {
    const medicineName = String(body.medicine_name ?? "").trim();
    const dosage = String(body.dosage ?? "").trim();
    const scheduleTimes = Array.isArray(body.schedule_times) ? body.schedule_times : ["08:00", "20:00"];
    const familyMemberId = body.family_member_id ? String(body.family_member_id) : null;
    if (!medicineName) {
      return NextResponse.json({ error: "Medicine name is required." }, { status: 400, headers: HEADERS });
    }
    const { data, error } = await admin
      .from("medicine_reminders")
      .insert({
        account_id: account.id,
        family_member_id: familyMemberId,
        medicine_name: medicineName,
        dosage,
        schedule_times: scheduleTimes,
        channel: String(body.channel ?? "push"),
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, reminder: data }, { headers: HEADERS });
  }

  if (action === "toggle_medicine_reminder") {
    const reminderId = String(body.reminder_id ?? "");
    const active = Boolean(body.active);
    const { error } = await admin
      .from("medicine_reminders")
      .update({ active, updated_at: new Date().toISOString() })
      .eq("id", reminderId)
      .eq("account_id", account.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  }

  if (action === "delete_medicine_reminder") {
    const reminderId = String(body.reminder_id ?? "");
    const { error } = await admin
      .from("medicine_reminders")
      .delete()
      .eq("id", reminderId)
      .eq("account_id", account.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  }

  if (action === "save_habit_and_alarm") {
    const todayDate = new Date().toISOString().slice(0, 10);
    const { data: existingToday } = await admin
      .from("patient_habit_logs")
      .select("streak_count, mission_completed, habit_score")
      .eq("account_id", account.id)
      .eq("log_date", todayDate)
      .maybeSingle();

    const missionCompleted = Boolean(body.mission_completed);
    let streak = Number(body.streak_count ?? existingToday?.streak_count ?? 0);
    if (missionCompleted && !existingToday?.mission_completed) {
      streak = streak + 1;
    }

    const completedHabits = Array.isArray(body.completed_habits) ? body.completed_habits : [];
    const isRestDay = Boolean(body.is_rest_day);
    const waterGlasses = Math.max(0, Math.min(20, Number(body.water_glasses ?? 0)));
    const prevScore = Number(body.habit_score ?? existingToday?.habit_score ?? 60);
    const dailyRatio = isRestDay ? 1 : Math.min(1, completedHabits.length / 4);
    const nextScore = isRestDay
      ? prevScore
      : Math.min(100, Math.max(0, Math.round(prevScore * 0.85 + dailyRatio * 100 * 0.15)));

    const { data, error } = await admin
      .from("patient_habit_logs")
      .upsert(
        {
          account_id: account.id,
          log_date: todayDate,
          alarm_time: String(body.alarm_time ?? "06:00"),
          alarm_enabled: Boolean(body.alarm_enabled ?? true),
          mission_type: String(body.mission_type ?? "math"),
          completed_habits: completedHabits,
          mission_completed: missionCompleted,
          streak_count: streak,
          water_glasses: waterGlasses,
          is_rest_day: isRestDay,
          habit_score: nextScore,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id,log_date" }
      )
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, habit_state: data }, { headers: HEADERS });
  }

  if (action === "cancel_appointment" || action === "reschedule_appointment") {
    const apptId = String(body.appointment_id ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(apptId)) {
      return NextResponse.json({ error: "Valid appointment_id is required." }, { status: 400, headers: HEADERS });
    }
    const { data: targetAppt } = await admin
      .from("appointments")
      .select("id, organization_id, customer_phone, starts_at, ends_at")
      .eq("id", apptId)
      .maybeSingle();

    if (!targetAppt) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404, headers: HEADERS });
    }

    const acctLast10 = String(account.phone_e164 || "").replace(/\D/g, "").slice(-10);
    const apptLast10 = String(targetAppt.customer_phone || "").replace(/\D/g, "").slice(-10);
    if (!acctLast10 || acctLast10 !== apptLast10) {
      return NextResponse.json({ error: "Unauthorized for this appointment." }, { status: 403, headers: HEADERS });
    }

    if (action === "cancel_appointment") {
      const { error } = await admin
        .from("appointments")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", apptId)
        .eq("organization_id", targetAppt.organization_id);
      if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
      return NextResponse.json({ ok: true, status: "cancelled", organization_id: targetAppt.organization_id }, { headers: HEADERS });
    }

    const newStartsAt = String(body.starts_at ?? "").trim();
    const parsedStart = new Date(newStartsAt);
    if (!newStartsAt || Number.isNaN(parsedStart.getTime())) {
      return NextResponse.json({ error: "Valid starts_at timestamp is required." }, { status: 400, headers: HEADERS });
    }
    const oldStart = new Date(String(targetAppt.starts_at)).getTime();
    const oldEnd = new Date(String(targetAppt.ends_at || targetAppt.starts_at)).getTime();
    const durationMs = Number.isFinite(oldEnd - oldStart) && oldEnd > oldStart ? oldEnd - oldStart : 30 * 60 * 1000;
    const newEndsAt = new Date(parsedStart.getTime() + durationMs).toISOString();

    const { error } = await admin
      .from("appointments")
      .update({
        starts_at: parsedStart.toISOString(),
        ends_at: newEndsAt,
        status: "confirmed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", apptId)
      .eq("organization_id", targetAppt.organization_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json(
      { ok: true, status: "confirmed", starts_at: parsedStart.toISOString(), organization_id: targetAppt.organization_id },
      { headers: HEADERS }
    );
  }

  if (action === "unlock_share_pass") {
    const d = new Date();
    const firstJan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const days = Math.floor((d.getTime() - firstJan.getTime()) / 86400000);
    const weekKey = `${d.getUTCFullYear()}-W${String(Math.ceil((days + firstJan.getUTCDay() + 1) / 7)).padStart(2, "0")}`;

    const [{ data: habits7d }, { data: refRow }, { data: existingInvite }] = await Promise.all([
      admin.from("patient_habit_logs").select("mission_completed, habit_score").eq("account_id", account.id).order("log_date", { ascending: false }).limit(7),
      admin.from("patient_referral_progress").select("clinic_referrals_count").eq("account_id", account.id).maybeSingle(),
      admin.from("patient_share_invites").select("*").eq("account_id", account.id).eq("week_key", weekKey).maybeSingle(),
    ]);

    if (existingInvite) {
      return NextResponse.json({ ok: true, invite: existingInvite }, { headers: HEADERS });
    }

    const missions = (habits7d ?? []).filter((h) => Boolean(h.mission_completed)).length;
    const score = Number(habits7d?.[0]?.habit_score ?? 0);
    const refs = Number(refRow?.clinic_referrals_count ?? 0);
    if (missions < 5 && refs < 5 && score < 75) {
      return NextResponse.json(
        { error: "Complete 5 morning missions, reach 75% Habit Score, or refer 5 clinic visits to unlock this week's 2 invites." },
        { status: 403, headers: HEADERS }
      );
    }

    const code = `SYNC-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const reason = refs >= 5 ? "5_clinic_referrals" : missions >= 5 ? "5_morning_missions" : "habit_score_75";
    const { data, error } = await admin
      .from("patient_share_invites")
      .insert({
        account_id: account.id,
        invite_code: code,
        week_key: weekKey,
        max_uses: 2,
        used_count: 0,
        unlocked_reason: reason,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, invite: data }, { headers: HEADERS });
  }

  if (action === "log_clinic_referral") {
    const { data: curr } = await admin
      .from("patient_referral_progress")
      .select("clinic_referrals_count")
      .eq("account_id", account.id)
      .maybeSingle();
    const nextCount = Number(curr?.clinic_referrals_count ?? 0) + 1;
    await admin.from("patient_referral_progress").upsert({
      account_id: account.id,
      clinic_referrals_count: nextCount,
      updated_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, clinic_referrals_done: nextCount }, { headers: HEADERS });
  }

  if (action === "add_manual_appointment") {
    const clinicName = String(body.clinic_name ?? "").trim();
    const doctorName = String(body.doctor_name ?? "").trim();
    const startsAt = String(body.starts_at ?? "").trim();
    if (!clinicName || !doctorName || !startsAt) {
      return NextResponse.json(
        { error: "Clinic name, Doctor name, and Date/Time are required." },
        { status: 400, headers: HEADERS }
      );
    }
    const { data, error } = await admin
      .from("patient_manual_appointments")
      .insert({
        account_id: account.id,
        family_member_id: body.family_member_id ? String(body.family_member_id) : null,
        clinic_name: clinicName,
        doctor_name: doctorName,
        department: String(body.department ?? "").trim(),
        starts_at: new Date(startsAt).toISOString(),
        fee_inr: body.fee_inr ? Number(body.fee_inr) : null,
        notes: String(body.notes ?? "").trim(),
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json(
      {
        ok: true,
        appointment: {
          id: data.id,
          organization_id: "manual",
          clinic_name: data.clinic_name,
          clinic_slug: "",
          clinic_phone: "",
          doctor_name: data.doctor_name,
          department: data.department,
          fee_inr: data.fee_inr,
          starts_at: data.starts_at,
          status: "local",
          notes: data.notes,
          is_manual: true,
        },
      },
      { headers: HEADERS }
    );
  }

  if (action === "delete_manual_appointment") {
    const id = String(body.appointment_id ?? "");
    await admin.from("patient_manual_appointments").delete().eq("id", id).eq("account_id", account.id);
    return NextResponse.json({ ok: true }, { headers: HEADERS });
  }

  if (action === "add_vitals_log") {
    const bpSys = body.bp_systolic ? Number(body.bp_systolic) : null;
    const bpDia = body.bp_diastolic ? Number(body.bp_diastolic) : null;
    const sugar = body.blood_sugar_mg_dl ? Number(body.blood_sugar_mg_dl) : null;
    const weight = body.weight_kg ? Number(body.weight_kg) : null;
    if (!bpSys && !sugar && !weight) {
      return NextResponse.json({ error: "Enter at least one reading (BP, Sugar, or Weight)." }, { status: 400, headers: HEADERS });
    }
    const { data, error } = await admin
      .from("patient_vitals_logs")
      .insert({
        account_id: account.id,
        family_member_id: body.family_member_id ? String(body.family_member_id) : null,
        bp_systolic: bpSys,
        bp_diastolic: bpDia,
        blood_sugar_mg_dl: sugar,
        weight_kg: weight,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    // Award +15 Health Coins for logging vitals
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    const nextBal = Number(coinRow?.balance ?? 0) + 15;
    await admin.from("patient_care_coins").upsert(
      {
        account_id: account.id,
        balance: nextBal,
        lifetime_earned: Number(coinRow?.lifetime_earned ?? 0) + 15,
        current_streak: Number(coinRow?.current_streak ?? 0),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id" }
    );
    await admin.from("patient_coin_ledger").insert({ account_id: account.id, delta: 15, reason: "Vitals logged" });
    return NextResponse.json({ ok: true, vital: data, coins_awarded: 15, balance: nextBal }, { headers: HEADERS });
  }

  if (action === "daily_checkin") {
    const todayDate = new Date().toISOString().slice(0, 10);
    const yesterdayDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    if (coinRow?.last_checkin_date === todayDate) {
      return NextResponse.json(
        {
          ok: true,
          already_checked_in: true,
          balance: Number(coinRow.balance ?? 0),
          current_streak: Number(coinRow.current_streak ?? 1),
        },
        { headers: HEADERS }
      );
    }
    const nextStreak = coinRow?.last_checkin_date === yesterdayDate ? Number(coinRow.current_streak ?? 0) + 1 : 1;
    const multiplier = nextStreak >= 30 ? 2 : nextStreak >= 7 ? 1.5 : 1;
    const reward = Math.round(20 * multiplier);
    const nextBal = Number(coinRow?.balance ?? 0) + reward;
    await admin.from("patient_care_coins").upsert(
      {
        account_id: account.id,
        balance: nextBal,
        lifetime_earned: Number(coinRow?.lifetime_earned ?? 0) + reward,
        current_streak: nextStreak,
        last_checkin_date: todayDate,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id" }
    );
    await admin.from("patient_coin_ledger").insert({
      account_id: account.id,
      delta: reward,
      reason: `Daily Care Check-in (${nextStreak}d streak · ${multiplier}x)`,
    });
    return NextResponse.json(
      { ok: true, coins_awarded: reward, balance: nextBal, current_streak: nextStreak, multiplier },
      { headers: HEADERS }
    );
  }

  if (action === "claim_daily_tip") {
    const todayDate = new Date().toISOString().slice(0, 10);
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    if (coinRow?.daily_tip_claimed_date === todayDate) {
      return NextResponse.json({ ok: true, already_claimed: true, balance: Number(coinRow.balance ?? 0) }, { headers: HEADERS });
    }
    const nextBal = Number(coinRow?.balance ?? 0) + 10;
    await admin.from("patient_care_coins").upsert(
      {
        account_id: account.id,
        balance: nextBal,
        lifetime_earned: Number(coinRow?.lifetime_earned ?? 0) + 10,
        current_streak: Number(coinRow?.current_streak ?? 0),
        daily_tip_claimed_date: todayDate,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id" }
    );
    await admin.from("patient_coin_ledger").insert({
      account_id: account.id,
      delta: 10,
      reason: "Daily 60-sec Doctor Tip read",
    });
    return NextResponse.json({ ok: true, coins_awarded: 10, balance: nextBal }, { headers: HEADERS });
  }

  if (action === "mark_med_taken" || action === "family_care_checkin") {
    const reward = action === "mark_med_taken" ? 10 : 5;
    const label = String(body.label ?? (action === "mark_med_taken" ? "Medicine dose taken" : "Family care check-in")).slice(0, 80);
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    const nextBal = Number(coinRow?.balance ?? 0) + reward;
    await admin.from("patient_care_coins").upsert(
      {
        account_id: account.id,
        balance: nextBal,
        lifetime_earned: Number(coinRow?.lifetime_earned ?? 0) + reward,
        current_streak: Number(coinRow?.current_streak ?? 0),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "account_id" }
    );
    await admin.from("patient_coin_ledger").insert({ account_id: account.id, delta: reward, reason: label });
    return NextResponse.json({ ok: true, coins_awarded: reward, balance: nextBal }, { headers: HEADERS });
  }

  if (action === "redeem_coins") {
    const cost = Math.max(1, Number(body.cost ?? 0));
    const rewardTitle = String(body.reward_title ?? "Clinic Perk").slice(0, 80);
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    const curBal = Number(coinRow?.balance ?? 0);
    if (curBal < cost) {
      return NextResponse.json({ error: `Need ${cost} Health Coins (you have ${curBal}).` }, { status: 400, headers: HEADERS });
    }
    const nextBal = curBal - cost;
    await admin
      .from("patient_care_coins")
      .update({ balance: nextBal, updated_at: new Date().toISOString() })
      .eq("account_id", account.id);
    await admin.from("patient_coin_ledger").insert({
      account_id: account.id,
      delta: -cost,
      reason: `Redeemed: ${rewardTitle}`,
    });
    return NextResponse.json({ ok: true, balance: nextBal, voucher_code: `CARE-${Math.random().toString(36).slice(2, 7).toUpperCase()}` }, { headers: HEADERS });
  }

  if (action === "save_consent") {
    const { data, error } = await admin
      .from("patient_consents")
      .upsert({
        account_id: account.id,
        analytics_cookies: Boolean(body.analytics_cookies),
        personalized_wellness_offers: Boolean(body.personalized_wellness_offers),
        whatsapp_reminders: Boolean(body.whatsapp_reminders),
        updated_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, consent: data }, { headers: HEADERS });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400, headers: HEADERS });
}
