import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createServiceAdminClient,
  getIstDateKey,
  NO_STORE_HEADERS,
  normalizeCanonicalPhone,
  UUID_RE,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import { dispatchSynthyconAuthOtp } from "@/lib/whatsapp/platform-otp";
import { processBookingRefundForAppointment } from "@/lib/billing/cashfree-refunds";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";
import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill";

const HEADERS = NO_STORE_HEADERS;
const BOOKING_SCOPES = new Set(["all", "bookings"]);
const RECORD_SCOPES = new Set(["all", "records"]);
const WORKSPACE_SCOPES = new Set(["all", "bookings", "records"]);

const REDEEM_CATALOG: Record<string, { cost: number; title: string }> = {
  "15% OEM Supplement": { cost: 150, title: "15% OEM Supplement" },
  "₹100 Clinic Credit": { cost: 200, title: "₹100 Clinic Credit" },
  "Free Sugar Add-On": { cost: 350, title: "Free Sugar Add-On" },
  priority_check_in: { cost: 100, title: "Priority Clinic Check-In Pass" },
  follow_up_discount_100: { cost: 250, title: "₹100 Follow-Up Consultation Credit" },
  lab_panel_discount_15: { cost: 400, title: "15% Preventive Lab Panel Voucher" },
  family_care_pass: { cost: 500, title: "Monthly Family Care Pass Bonus" },
};

function getIstWeekKey(date = new Date()): string {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const firstJan = new Date(Date.UTC(ist.getUTCFullYear(), 0, 1));
  const days = Math.floor((ist.getTime() - firstJan.getTime()) / 86400000);
  return `${ist.getUTCFullYear()}-W${String(Math.ceil((days + firstJan.getUTCDay() + 1) / 7)).padStart(2, "0")}`;
}

function getIstYesterdayDateKey(): string {
  return getIstDateKey(new Date(Date.now() - 86400000));
}

async function claimDailyAction(
  admin: NonNullable<ReturnType<typeof createServiceAdminClient>>,
  accountId: string,
  logDate: string,
  actionType: string,
  targetId = "default"
): Promise<{ claimed: boolean; unavailable: boolean }> {
  const cleanTarget = targetId.trim().slice(0, 80) || "default";
  const { error } = await admin.from("patient_daily_actions").insert({
    account_id: accountId,
    log_date: logDate,
    action_type: actionType,
    target_id: cleanTarget,
  });
  if (!error) return { claimed: true, unavailable: false };
  if (error.code === "23505" || /duplicate key/i.test(error.message || "")) {
    return { claimed: false, unavailable: false };
  }
  return { claimed: false, unavailable: true };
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

import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";

async function resolveSessionContext(request: Request) {
  const admin = createServiceAdminClient();
  if (!admin) return { error: "Service temporarily unavailable.", status: 503 as const };

  const auth = await verifyPatientPortalSession(request, admin, WORKSPACE_SCOPES);
  if (!auth) return { error: "Session expired or invalid.", status: 401 as const };
  if (auth.forbiddenScope) return { error: "Pass scope does not allow this view.", status: 403 as const };

  const { portalData, patient } = auth;
  const rawPhone = String(patient.phone ?? "");
  const phoneE164 = normalizeCanonicalPhone(rawPhone).e164;
  const fullName = String(patient.full_name ?? "").trim();
  const isVerifiedIdentity =
    patient.identity_status === "verified" || patient.identity_status === "staff_verified";

  if (!phoneE164) {
    return {
      admin,
      portalData,
      scope: auth.scope,
      organizationId: auth.organizationId,
      isVerifiedIdentity,
      account: null,
      phoneE164: "",
    };
  }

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

  return {
    admin,
    portalData,
    scope: auth.scope,
    organizationId: auth.organizationId,
    isVerifiedIdentity,
    account,
    phoneE164,
  };
}

export async function GET(request: Request) {
  const ctx = await resolveSessionContext(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: HEADERS });
  }
  const { admin, account, phoneE164, portalData, organizationId, isVerifiedIdentity } = ctx;
  if (!account) {
    return NextResponse.json(
      {
        account: null,
        family_members: [],
        medicine_reminders: [],
        meds_taken_today: [],
        cross_clinic_appointments: portalData.appointments ?? [],
        clinic_resources: [],
        consent: { analytics_cookies: false, personalized_wellness_offers: false, whatsapp_reminders: true },
      },
      { headers: HEADERS }
    );
  }

  const last10 = normalizeCanonicalPhone(phoneE164).last10;
  const todayDate = getIstDateKey();
  const weekKey = getIstWeekKey();

  const apptsPromise =
    last10.length === 10
      ? (() => {
          let q = admin
            .from("appointments")
            .select("id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status, reschedule_status, notes")
            .ilike("customer_phone", `%${last10}`);
          if (!isVerifiedIdentity) {
            q = q.eq("organization_id", organizationId);
          }
          return q.order("starts_at", { ascending: false }).limit(30);
        })()
      : Promise.resolve({ data: [] as Record<string, unknown>[] });

  const [familyRes, remRes, consentRes, habitRes, apptsRes, storeRes, vitalsRes, manualApptsRes, oemRes, inviteRes, refProgRes, careCoinsRes, coinLedgerRes, dailyActionsRes, localAqi] = await Promise.all([
    admin
      .from("patient_family_members")
      .select("id, account_id, full_name, relation, age, gender, blood_group, date_of_birth, is_pregnant, pregnancy_lmp, phone_e164, phone_verified_at, opted_out_at, created_at")
      .eq("account_id", account.id)
      .order("created_at", { ascending: true }),
    admin.from("medicine_reminders").select("*").eq("account_id", account.id).order("created_at", { ascending: false }),
    admin.from("patient_consents").select("*").eq("account_id", account.id).maybeSingle(),
    admin
      .from("patient_habit_logs")
      .select("*")
      .eq("account_id", account.id)
      .order("log_date", { ascending: false })
      .limit(7),
    apptsPromise,
    admin
      .from("retail_products")
      .select("id, organization_id, title, price, currency, image_link, availability")
      .neq("availability", "out of stock")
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
    admin
      .from("patient_daily_actions")
      .select("action_type, target_id")
      .eq("account_id", account.id)
      .eq("log_date", todayDate),
    fetchLiveAqi(String(account.pin_code ?? "")),
  ]);

  const appts = (apptsRes.data ?? []).filter((a) => {
    const clean = String(a.customer_phone ?? "").replace(/\D/g, "");
    return clean.length >= 10 && clean.endsWith(last10);
  });
  const orgIds = Array.from(new Set(appts.map((a) => String(a.organization_id || "")).filter(Boolean)));
  if (organizationId && !orgIds.includes(organizationId)) orgIds.push(organizationId);

  const orgMap: Record<string, { name: string; slug: string; phone: string }> = {};
  let resources: Record<string, unknown>[] = [];

  if (orgIds.length > 0) {
    const [orgsRes, bpRes, resList] = await Promise.all([
      admin.from("organizations").select("id, name, cln_code, extra").in("id", orgIds),
      admin.from("booking_pages").select("organization_id, slug").in("organization_id", orgIds),
      admin
        .from("clinic_patient_resources")
        .select("*")
        .in("organization_id", orgIds)
        .order("published_at", { ascending: false })
        .limit(20),
    ]);
    const slugByOrg = new Map<string, string>(
      (bpRes.data ?? []).map((b) => [String(b.organization_id), String(b.slug ?? "")])
    );
    for (const o of orgsRes.data ?? []) {
      const extra = (o.extra as Record<string, unknown> | null) ?? {};
      const phone = String(extra.phone || extra.clinic_phone || extra.whatsapp_phone || "+918031008500");
      orgMap[String(o.id)] = {
        name: String(o.name ?? "Clinic"),
        slug: slugByOrg.get(String(o.id)) ?? "",
        phone,
      };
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
      reschedule_status: a.reschedule_status ?? null,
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
  const consentRow = consentRes.data ?? {
    analytics_cookies: false,
    personalized_wellness_offers: false,
    whatsapp_reminders: true,
  };
  const medsTakenToday = (dailyActionsRes.data ?? [])
    .filter((d) => d.action_type === "med_taken")
    .map((d) => String(d.target_id));

  return NextResponse.json(
    {
      account,
      family_members: familyRes.data ?? [],
      medicine_reminders: remRes.data ?? [],
      meds_taken_today: medsTakenToday,
      cross_clinic_appointments: [...crossClinicAppointments, ...manualAppointments].sort(
        (a, b) => new Date(String(b.starts_at)).getTime() - new Date(String(a.starts_at)).getTime()
      ),
      clinic_resources: resources,
      local_aqi: localAqi,
      store_products: (storeRes.data ?? []).map((p) => ({
        id: p.id,
        organization_id: p.organization_id,
        title: p.title,
        price_inr: Number(p.price ?? 0),
        image_url: p.image_link ?? null,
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
      oem_offers: consentRow.personalized_wellness_offers ? oemRes.data ?? [] : [],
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
      consent: consentRow,
    },
    { headers: HEADERS }
  );
}

export async function POST(request: Request) {
  const ctx = await resolveSessionContext(request);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: HEADERS });
  }
  const { admin, account, scope, organizationId, isVerifiedIdentity } = ctx;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "discover_clinics") {
    const q = String(body.query ?? "").trim();
    const { data: orgs } = await admin
      .from("organizations")
      .select("id, name, cln_code")
      .order("created_at", { ascending: false })
      .limit(20);
    const orgList = (orgs ?? []).filter((o) =>
      q ? String(o.name || "").toLowerCase().includes(q.toLowerCase()) : true
    );
    const ids = orgList.map((o) => o.id);
    const [bpRes, docsRes] = ids.length
      ? await Promise.all([
          admin.from("booking_pages").select("organization_id, slug").in("organization_id", ids),
          admin
            .from("booking_resources")
            .select("id, organization_id, name, type")
            .in("organization_id", ids)
            .eq("active", true),
        ])
      : [{ data: [] as Record<string, unknown>[] }, { data: [] as Record<string, unknown>[] }];

    const slugByOrg = new Map<string, string>(
      (bpRes.data ?? []).map((b) => [String(b.organization_id), String(b.slug ?? "")])
    );
    const docsByOrg: Record<string, string[]> = {};
    for (const d of docsRes.data ?? []) {
      const oid = String(d.organization_id);
      if (!docsByOrg[oid]) docsByOrg[oid] = [];
      docsByOrg[oid].push(String(d.name || "Doctor"));
    }

    return NextResponse.json(
      {
        clinics: orgList.slice(0, 8).map((o) => ({
          id: o.id,
          name: o.name,
          slug: slugByOrg.get(String(o.id)) ?? "",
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
    if (!BOOKING_SCOPES.has(scope)) {
      return NextResponse.json({ error: "Bookings scope required for refund requests." }, { status: 403, headers: HEADERS });
    }
    const appointmentId = String(body.appointment_id ?? "").trim();
    if (!UUID_RE.test(appointmentId)) {
      return NextResponse.json({ error: "Valid Appointment ID is required." }, { status: 400, headers: HEADERS });
    }
    const acctPhone = normalizeCanonicalPhone(String(account.phone_e164 ?? ""));
    const { data: appt } = await admin
      .from("appointments")
      .select("id, organization_id, customer_phone, status, reschedule_status")
      .eq("id", appointmentId)
      .maybeSingle();

    const apptPhone = normalizeCanonicalPhone(String(appt?.customer_phone ?? ""));
    const crossOrgBlocked = appt && appt.organization_id !== organizationId && !isVerifiedIdentity;
    if (!appt || crossOrgBlocked || acctPhone.e164.length < 10 || apptPhone.e164 !== acctPhone.e164) {
      return NextResponse.json({ error: "Appointment not found for this Care Pass." }, { status: 404, headers: HEADERS });
    }
    if (!["rescheduling_required", "pending", "confirmed"].includes(String(appt.status ?? ""))) {
      return NextResponse.json({ error: "Only active upcoming holiday-affected visits qualify for holiday refund." }, { status: 409, headers: HEADERS });
    }
    if (String(appt.reschedule_status ?? "") !== "awaiting_patient_choice") {
      return NextResponse.json({ error: "Only doctor-holiday affected visits qualify for holiday refund." }, { status: 409, headers: HEADERS });
    }

    const { data: cancelRes, error: cancelErr } = await admin.rpc("patient_request_holiday_refund_atomic", {
      p_organization_id: appt.organization_id,
      p_appointment_id: appointmentId,
      p_actor_type: "patient_portal",
      p_source: "care_pass",
    });
    if (cancelErr) return NextResponse.json({ error: cancelErr.message }, { status: 409, headers: HEADERS });
    const cancelObj = (cancelRes || {}) as { ok?: boolean; cancelled?: boolean; already_cancelled?: boolean; reason?: string };
    if (!cancelObj.ok) {
      const msg =
        cancelObj.reason === "past_appointment"
          ? "Past appointments cannot be refunded online."
          : cancelObj.reason === "not_holiday_affected"
            ? "Only doctor-holiday affected visits qualify for holiday refund."
            : "This appointment cannot be refunded right now.";
      return NextResponse.json({ error: msg }, { status: 409, headers: HEADERS });
    }
    if (cancelObj.already_cancelled || !cancelObj.cancelled) {
      return NextResponse.json({ ok: true, status: "cancelled", organization_id: appt.organization_id }, { headers: HEADERS });
    }

    const [refundSettled] = await Promise.allSettled([
      processBookingRefundForAppointment(admin, appointmentId),
      notifyStaffAndDoctorBookingEmail(admin, {
        organizationId: appt.organization_id,
        appointmentId,
        action: "cancelled",
        reason: "doctor_holiday_refund",
      }),
      triggerSlotOpenedBackfill(admin, {
        organizationId: appt.organization_id,
        appointmentId,
      }),
    ]);
    const refundResult = refundSettled.status === "fulfilled" ? refundSettled.value : null;
    if (refundSettled.status === "rejected") {
      console.warn("[Workspace Holiday Refund] Refund processing failed:", refundSettled.reason);
    }
    return NextResponse.json(
      { ok: true, status: "cancelled", organization_id: appt.organization_id, ...(refundResult ? { refund: refundResult } : {}) },
      { headers: HEADERS }
    );
  }

  if (action === "save_profile") {
    const fullName = String(body.full_name ?? "").trim().slice(0, 120);
    const age = Number(body.age);
    const gender = String(body.gender ?? "").trim().slice(0, 40);
    const email = String(body.email ?? "").trim().slice(0, 160);
    const pinCode = String(body.pin_code ?? "").replace(/\D/g, "").slice(0, 6);

    if (!fullName || !Number.isFinite(age) || age < 0 || age > 125 || !gender || !email.includes("@")) {
      return NextResponse.json(
        { error: "Valid Name, Email, Age, and Gender are required." },
        { status: 400, headers: HEADERS }
      );
    }

    // Security: account.phone_e164 is the identity anchor; ignore untrusted client phone changes.
    const { data: updated, error } = await admin
      .from("patient_accounts")
      .update({
        full_name: fullName,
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
    const fullName = String(body.full_name ?? "").trim().slice(0, 120);
    const relation = String(body.relation ?? "family").trim().slice(0, 40);
    const age = body.age != null && body.age !== "" ? Number(body.age) : null;
    const gender = String(body.gender ?? "").trim().slice(0, 30);
    const dob = body.date_of_birth ? String(body.date_of_birth).trim().slice(0, 10) : null;
    const isPregnant = Boolean(body.is_pregnant);
    const pregnancyLmp = body.pregnancy_lmp ? String(body.pregnancy_lmp).trim().slice(0, 10) : null;
    const rawPhone = String(body.phone ?? "").trim();
    let phoneE164: string | null = null;
    if (rawPhone) {
      const norm = normalizeCanonicalPhone(rawPhone);
      if (!norm.e164) {
        return NextResponse.json({ error: "Enter a valid mobile number (e.g. 9876543210)." }, { status: 400, headers: HEADERS });
      }
      const { count } = await admin
        .from("patient_family_members")
        .select("id", { count: "exact", head: true })
        .eq("account_id", account.id)
        .not("phone_e164", "is", null);
      if ((count ?? 0) >= 5) {
        return NextResponse.json({ error: "Maximum 5 family members with phone numbers allowed." }, { status: 400, headers: HEADERS });
      }
      phoneE164 = norm.e164;
    }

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
        ...(dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) ? { date_of_birth: dob } : {}),
        is_pregnant: isPregnant,
        ...(pregnancyLmp && /^\d{4}-\d{2}-\d{2}$/.test(pregnancyLmp) ? { pregnancy_lmp: pregnancyLmp } : {}),
        ...(phoneE164 ? { phone_e164: phoneE164 } : {}),
      })
      .select("id, account_id, full_name, relation, age, gender, blood_group, date_of_birth, is_pregnant, pregnancy_lmp, phone_e164, phone_verified_at, opted_out_at, created_at")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    return NextResponse.json({ ok: true, member: data }, { headers: HEADERS });
  }

  if (action === "send_family_phone_otp") {
    const memberId = String(body.member_id ?? "").trim();
    if (!UUID_RE.test(memberId)) {
      return NextResponse.json({ error: "Valid family member ID is required." }, { status: 400, headers: HEADERS });
    }
    const { data: member, error: memberErr } = await admin
      .from("patient_family_members")
      .select("id, full_name, phone_e164, consent_otp_hash, consent_otp_last_sent_at, consent_otp_daily_date, consent_otp_daily_count")
      .eq("id", memberId)
      .eq("account_id", account.id)
      .maybeSingle();
    if (memberErr) {
      return NextResponse.json({ error: "Failed loading family member." }, { status: 500, headers: HEADERS });
    }
    if (!member) {
      return NextResponse.json({ error: "Family member not found." }, { status: 404, headers: HEADERS });
    }

    const rawPhone = String(body.phone ?? member.phone_e164 ?? "").trim();
    const norm = normalizeCanonicalPhone(rawPhone);
    if (!norm.e164) {
      return NextResponse.json({ error: "Valid WhatsApp mobile number is required." }, { status: 400, headers: HEADERS });
    }

    if (!member.phone_e164) {
      const { count, error: countErr } = await admin
        .from("patient_family_members")
        .select("id", { count: "exact", head: true })
        .eq("account_id", account.id)
        .not("phone_e164", "is", null);
      if (countErr) {
        return NextResponse.json({ error: "Failed checking family phone limit." }, { status: 500, headers: HEADERS });
      }
      if ((count ?? 0) >= 5) {
        return NextResponse.json({ error: "Maximum 5 family members with phone numbers allowed." }, { status: 400, headers: HEADERS });
      }
    }

    const otpSecret =
      process.env.OTP_SIGNING_SECRET ||
      process.env.SANDBOX_SIGNING_SECRET ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "";
    if (!otpSecret) {
      return NextResponse.json({ error: "OTP signing secret unavailable." }, { status: 503, headers: HEADERS });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const todayIst = getIstDateKey();
    const lastSentMs = member.consent_otp_last_sent_at
      ? new Date(member.consent_otp_last_sent_at).getTime()
      : 0;
    if (lastSentMs > 0 && nowMs - lastSentMs < 60 * 1000) {
      return NextResponse.json(
        { error: "Please wait 60 seconds before requesting another OTP." },
        { status: 429, headers: HEADERS }
      );
    }

    const prevDailyCount =
      String(member.consent_otp_daily_date || "") === todayIst
        ? Number(member.consent_otp_daily_count ?? 0)
        : 0;
    if (prevDailyCount >= 8) {
      return NextResponse.json(
        { error: "Daily WhatsApp OTP limit reached for this family member. Try again tomorrow." },
        { status: 429, headers: HEADERS }
      );
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = crypto
      .createHmac("sha256", otpSecret)
      .update(`${memberId}:${norm.e164}:${otpCode}`)
      .digest("hex");
    const expiresAt = new Date(nowMs + 10 * 60 * 1000).toISOString();
    // Rate-limit counters live in dedicated columns (never cleared on lockout/success).
    // Pending phone lives inside consent_otp_hash until OTP verification succeeds.
    const encodedPending = `v3|${norm.e164}|0|${otpHash}`;

    let sendClaim = admin
      .from("patient_family_members")
      .update({
        consent_otp_hash: encodedPending,
        consent_otp_expires_at: expiresAt,
        consent_otp_last_sent_at: nowIso,
        consent_otp_daily_date: todayIst,
        consent_otp_daily_count: prevDailyCount + 1,
      })
      .eq("id", memberId)
      .eq("account_id", account.id);
    // Optimistic CAS prevents concurrent send bursts from bypassing cooldown / daily cap
    sendClaim = member.consent_otp_last_sent_at
      ? sendClaim.eq("consent_otp_last_sent_at", member.consent_otp_last_sent_at)
      : sendClaim.is("consent_otp_last_sent_at", null);

    const { data: claimedSend, error: updErr } = await sendClaim.select("id").maybeSingle();
    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500, headers: HEADERS });
    }
    if (!claimedSend) {
      return NextResponse.json(
        { error: "Please wait 60 seconds before requesting another OTP." },
        { status: 429, headers: HEADERS }
      );
    }

    const sendRes = await dispatchSynthyconAuthOtp({
      admin,
      toDigits: norm.digits,
      otpCode,
      purposeLabel: "Family AI Reminder Verification",
    });
    if (!sendRes.ok) {
      return NextResponse.json(
        { error: sendRes.error || "Could not send WhatsApp OTP right now." },
        { status: 502, headers: HEADERS }
      );
    }

    return NextResponse.json({ ok: true, pending_phone_e164: norm.e164 }, { headers: HEADERS });
  }

  if (action === "verify_family_phone_otp") {
    const memberId = String(body.member_id ?? "").trim();
    const otp = String(body.otp ?? "").trim();
    if (!UUID_RE.test(memberId) || !/^\d{6}$/.test(otp)) {
      return NextResponse.json({ error: "Valid family member ID and 6-digit OTP are required." }, { status: 400, headers: HEADERS });
    }

    const otpSecret =
      process.env.OTP_SIGNING_SECRET ||
      process.env.SANDBOX_SIGNING_SECRET ||
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "";
    if (!otpSecret) {
      return NextResponse.json({ error: "OTP signing secret unavailable." }, { status: 503, headers: HEADERS });
    }

    const { data: member, error: memberErr } = await admin
      .from("patient_family_members")
      .select("id, phone_e164, consent_otp_hash, consent_otp_expires_at")
      .eq("id", memberId)
      .eq("account_id", account.id)
      .maybeSingle();
    if (memberErr) {
      return NextResponse.json({ error: "Failed loading family member." }, { status: 500, headers: HEADERS });
    }
    if (!member) {
      return NextResponse.json({ error: "Family member not found." }, { status: 404, headers: HEADERS });
    }
    if (!member.consent_otp_hash || !member.consent_otp_expires_at) {
      return NextResponse.json({ error: "Request a WhatsApp OTP first." }, { status: 400, headers: HEADERS });
    }
    if (new Date(member.consent_otp_expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: "OTP expired. Please request a new OTP." }, { status: 400, headers: HEADERS });
    }

    const rawStored = String(member.consent_otp_hash);
    const parts = rawStored.split("|");
    if (!rawStored.startsWith("v3|") || parts.length !== 4) {
      return NextResponse.json({ error: "Please request a fresh WhatsApp OTP." }, { status: 400, headers: HEADERS });
    }
    const pendingPhone = parts[1] || "";
    const attempts = Number(parts[2]);
    const storedHashHex = parts[3] || "";
    if (!pendingPhone || !Number.isFinite(attempts) || attempts < 0 || !/^[0-9a-f]{64}$/i.test(storedHashHex)) {
      return NextResponse.json({ error: "Please request a fresh WhatsApp OTP." }, { status: 400, headers: HEADERS });
    }

    if (attempts >= 5) {
      const { error: lockErr } = await admin
        .from("patient_family_members")
        .update({ consent_otp_hash: null, consent_otp_expires_at: null })
        .eq("id", memberId)
        .eq("account_id", account.id)
        .eq("consent_otp_hash", rawStored);
      if (lockErr) {
        return NextResponse.json({ error: "Failed updating OTP lockout state." }, { status: 500, headers: HEADERS });
      }
      return NextResponse.json(
        { error: "Too many invalid attempts. Please request a new OTP." },
        { status: 429, headers: HEADERS }
      );
    }

    const expectedHash = crypto
      .createHmac("sha256", otpSecret)
      .update(`${memberId}:${pendingPhone}:${otp}`)
      .digest("hex");
    const expBuf = Buffer.from(expectedHash, "hex");
    const stoBuf = Buffer.from(storedHashHex, "hex");
    const matched = expBuf.length === stoBuf.length && crypto.timingSafeEqual(expBuf, stoBuf);

    if (!matched) {
      const nextAttempts = attempts + 1;
      const lockout = nextAttempts >= 5;
      // Atomic CAS on rawStored prevents concurrent brute-force attempts from resetting the counter
      const { data: casRow, error: casErr } = await admin
        .from("patient_family_members")
        .update(
          lockout
            ? { consent_otp_hash: null, consent_otp_expires_at: null }
            : { consent_otp_hash: `v3|${pendingPhone}|${nextAttempts}|${storedHashHex}` }
        )
        .eq("id", memberId)
        .eq("account_id", account.id)
        .eq("consent_otp_hash", rawStored)
        .select("id")
        .maybeSingle();
      if (casErr) {
        return NextResponse.json({ error: "Failed updating OTP attempt counter." }, { status: 500, headers: HEADERS });
      }
      if (!casRow) {
        return NextResponse.json(
          { error: "Too many concurrent attempts. Please retry." },
          { status: 429, headers: HEADERS }
        );
      }
      return NextResponse.json(
        {
          error: lockout
            ? "Too many invalid attempts. Please request a new OTP."
            : "Invalid OTP code. Please check WhatsApp and try again.",
        },
        { status: lockout ? 429 : 400, headers: HEADERS }
      );
    }

    const verifiedAt = new Date().toISOString();
    // Never clear consent_otp_last_sent_at / daily_date / daily_count on success
    const { data: updated, error: verErr } = await admin
      .from("patient_family_members")
      .update({
        phone_e164: pendingPhone,
        phone_verified_at: verifiedAt,
        consent_otp_hash: null,
        consent_otp_expires_at: null,
        opted_out_at: null,
      })
      .eq("id", memberId)
      .eq("account_id", account.id)
      .eq("consent_otp_hash", rawStored)
      .select("id, account_id, full_name, relation, age, gender, blood_group, date_of_birth, is_pregnant, pregnancy_lmp, phone_e164, phone_verified_at, opted_out_at, created_at")
      .maybeSingle();
    if (verErr) {
      return NextResponse.json({ error: verErr.message }, { status: 500, headers: HEADERS });
    }
    if (!updated) {
      return NextResponse.json({ error: "OTP already consumed. Please request a new OTP if needed." }, { status: 409, headers: HEADERS });
    }

    return NextResponse.json({ ok: true, member: updated }, { headers: HEADERS });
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
    if (!RECORD_SCOPES.has(scope)) {
      return NextResponse.json({ error: "Records scope required for medicine reminders." }, { status: 403, headers: HEADERS });
    }
    const medicineName = String(body.medicine_name ?? "").trim().slice(0, 120);
    const dosage = String(body.dosage ?? "").trim().slice(0, 60);
    const rawTimes = Array.isArray(body.schedule_times) ? body.schedule_times : ["08:00", "20:00"];
    const scheduleTimes = rawTimes
      .map((t) => String(t).trim())
      .filter((t) => /^\d{2}:\d{2}$/.test(t))
      .slice(0, 8);
    const familyMemberId = body.family_member_id ? String(body.family_member_id).trim() : null;
    if (familyMemberId) {
      if (!UUID_RE.test(familyMemberId)) {
        return NextResponse.json({ error: "Invalid family_member_id." }, { status: 400, headers: HEADERS });
      }
      const { data: ownedFam } = await admin
        .from("patient_family_members")
        .select("id")
        .eq("id", familyMemberId)
        .eq("account_id", account.id)
        .maybeSingle();
      if (!ownedFam) return NextResponse.json({ error: "Family member not found." }, { status: 403, headers: HEADERS });
    }
    const channel = ["push", "whatsapp", "voice"].includes(String(body.channel ?? "push"))
      ? String(body.channel ?? "push")
      : "push";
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
        schedule_times: scheduleTimes.length > 0 ? scheduleTimes : ["08:00", "20:00"],
        channel,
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
    const todayDate = getIstDateKey();
    const yesterdayDate = getIstYesterdayDateKey();
    const [{ data: existingToday }, { data: existingPrev }] = await Promise.all([
      admin
        .from("patient_habit_logs")
        .select("streak_count, mission_completed, habit_score")
        .eq("account_id", account.id)
        .eq("log_date", todayDate)
        .maybeSingle(),
      admin
        .from("patient_habit_logs")
        .select("streak_count, habit_score, mission_completed")
        .eq("account_id", account.id)
        .lt("log_date", todayDate)
        .order("log_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const missionCompleted = Boolean(body.mission_completed);
    // Compute streak and habit_score strictly server-side from database history
    let streak = Number(
      existingToday?.streak_count ??
        (existingPrev?.mission_completed ? existingPrev.streak_count : 0) ??
        0
    );
    if (missionCompleted && !existingToday?.mission_completed) {
      const { data: yesterdayLog } = await admin
        .from("patient_habit_logs")
        .select("streak_count, mission_completed")
        .eq("account_id", account.id)
        .eq("log_date", yesterdayDate)
        .maybeSingle();
      streak = yesterdayLog?.mission_completed ? Number(yesterdayLog.streak_count ?? 0) + 1 : 1;
    }

    const completedHabits = Array.isArray(body.completed_habits)
      ? body.completed_habits.map((h) => String(h).slice(0, 60)).slice(0, 12)
      : [];
    const isRestDay = Boolean(body.is_rest_day);
    const waterGlasses = Math.max(0, Math.min(20, Math.round(Number(body.water_glasses ?? 0)) || 0));
    const prevScore = Number(existingToday?.habit_score ?? existingPrev?.habit_score ?? 60);
    const dailyRatio = isRestDay ? 1 : Math.min(1, completedHabits.length / 4);
    const nextScore = isRestDay
      ? prevScore
      : Math.min(100, Math.max(0, Math.round(prevScore * 0.85 + dailyRatio * 100 * 0.15)));

    const alarmTimeRaw = String(body.alarm_time ?? "06:00");
    const alarmTime = /^\d{2}:\d{2}$/.test(alarmTimeRaw) ? alarmTimeRaw : "06:00";
    const missionType = ["math", "steps", "qr"].includes(String(body.mission_type ?? "math"))
      ? String(body.mission_type ?? "math")
      : "math";

    const { data, error } = await admin
      .from("patient_habit_logs")
      .upsert(
        {
          account_id: account.id,
          log_date: todayDate,
          alarm_time: alarmTime,
          alarm_enabled: Boolean(body.alarm_enabled ?? true),
          mission_type: missionType,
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
    if (!BOOKING_SCOPES.has(scope)) {
      return NextResponse.json({ error: "Bookings scope required." }, { status: 403, headers: HEADERS });
    }
    const apptId = String(body.appointment_id ?? "").trim();
    if (!UUID_RE.test(apptId)) {
      return NextResponse.json({ error: "Valid appointment_id is required." }, { status: 400, headers: HEADERS });
    }
    const { data: targetAppt } = await admin
      .from("appointments")
      .select("id, organization_id, resource_id, customer_phone, starts_at, ends_at, status")
      .eq("id", apptId)
      .maybeSingle();

    if (!targetAppt) {
      return NextResponse.json({ error: "Appointment not found." }, { status: 404, headers: HEADERS });
    }

    if (targetAppt.organization_id !== organizationId && !isVerifiedIdentity) {
      return NextResponse.json({ error: "Verified Care Pass identity required for other clinics." }, { status: 403, headers: HEADERS });
    }

    const acctPhone = normalizeCanonicalPhone(String(account.phone_e164 || ""));
    const apptPhone = normalizeCanonicalPhone(String(targetAppt.customer_phone || ""));
    if (acctPhone.e164.length < 10 || acctPhone.e164 !== apptPhone.e164) {
      return NextResponse.json({ error: "Unauthorized for this appointment." }, { status: 403, headers: HEADERS });
    }

    if (action === "cancel_appointment") {
      if (targetAppt.status === "cancelled") {
        return NextResponse.json({ ok: true, status: "cancelled", organization_id: targetAppt.organization_id }, { headers: HEADERS });
      }
      if (!["pending", "payment_pending", "confirmed", "rescheduling_required"].includes(String(targetAppt.status))) {
        return NextResponse.json({ error: "Only active upcoming appointments can be cancelled." }, { status: 409, headers: HEADERS });
      }
      const { data: cancelRes, error: cancelErr } = await admin.rpc("patient_cancel_appointment_atomic", {
        p_organization_id: targetAppt.organization_id,
        p_appointment_id: apptId,
        p_actor_type: "patient_portal",
        p_source: "care_pass",
      });
      if (cancelErr) {
        return NextResponse.json({ error: cancelErr.message }, { status: 409, headers: HEADERS });
      }
      const cancelObj = (cancelRes || {}) as { ok?: boolean; cancelled?: boolean; already_cancelled?: boolean; reason?: string };
      if (!cancelObj.ok) {
        const reasonMsg =
          cancelObj.reason === "past_appointment"
            ? "Past appointments cannot be cancelled."
            : "Only active upcoming appointments can be cancelled.";
        return NextResponse.json({ error: reasonMsg }, { status: 409, headers: HEADERS });
      }
      if (cancelObj.already_cancelled || !cancelObj.cancelled) {
        return NextResponse.json({ ok: true, status: "cancelled", organization_id: targetAppt.organization_id }, { headers: HEADERS });
      }
      const [refundSettled] = await Promise.allSettled([
        processBookingRefundForAppointment(admin, apptId),
        notifyStaffAndDoctorBookingEmail(admin, {
          organizationId: targetAppt.organization_id,
          appointmentId: apptId,
          action: "cancelled",
        }),
        triggerSlotOpenedBackfill(admin, {
          organizationId: targetAppt.organization_id,
          appointmentId: apptId,
        }),
      ]);
      const refundResult = refundSettled.status === "fulfilled" ? refundSettled.value : null;
      if (refundSettled.status === "rejected") {
        console.warn("[Workspace Cancel] Refund processing failed:", refundSettled.reason);
      }
      return NextResponse.json(
        {
          ok: true,
          status: "cancelled",
          organization_id: targetAppt.organization_id,
          ...(refundResult ? { refund: refundResult } : {}),
        },
        { headers: HEADERS }
      );
    }

    if (!["pending", "confirmed", "rescheduling_required"].includes(String(targetAppt.status))) {
      return NextResponse.json({ error: "This appointment cannot be rescheduled." }, { status: 409, headers: HEADERS });
    }
    const newStartsAt = String(body.starts_at ?? "").trim();
    const parsedStart = new Date(newStartsAt);
    if (!newStartsAt || Number.isNaN(parsedStart.getTime()) || parsedStart.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Valid future starts_at timestamp is required." }, { status: 400, headers: HEADERS });
    }

    const { data: reschedRes, error: reschedErr } = await admin.rpc("patient_reschedule_appointment_atomic", {
      p_organization_id: targetAppt.organization_id,
      p_appointment_id: apptId,
      p_starts_at: parsedStart.toISOString(),
      p_actor_type: "patient_portal",
      p_source: "care_pass",
    });
    if (reschedErr) return NextResponse.json({ error: reschedErr.message }, { status: 409, headers: HEADERS });
    const reschedObj = (reschedRes || {}) as { ok?: boolean; status?: string; starts_at?: string; reason?: string };
    if (!reschedObj.ok) {
      const msg =
        reschedObj.reason === "past_slot"
          ? "Valid future starts_at timestamp is required."
          : reschedObj.reason === "past_appointment"
            ? "Past appointments cannot be rescheduled."
            : reschedObj.reason === "slot_taken"
              ? "That time was just booked. Please choose another slot."
              : reschedObj.reason === "doctor_unavailable"
                ? "Selected time is not available due to doctor leave or holiday."
                : reschedObj.reason === "slot_unavailable"
                  ? "Selected time slot is no longer available."
                  : "This appointment cannot be rescheduled.";
      return NextResponse.json({ error: msg }, { status: reschedObj.reason === "past_slot" ? 400 : 409, headers: HEADERS });
    }

    await notifyStaffAndDoctorBookingEmail(admin, {
      organizationId: targetAppt.organization_id,
      appointmentId: apptId,
      action: "rescheduled",
    }).catch((err) => {
      console.warn("[Workspace Reschedule] Staff email notification failed:", err);
    });

    return NextResponse.json(
      {
        ok: true,
        status: reschedObj.status ?? targetAppt.status,
        starts_at: reschedObj.starts_at ?? parsedStart.toISOString(),
        organization_id: targetAppt.organization_id,
      },
      { headers: HEADERS }
    );
  }

  if (action === "unlock_share_pass") {
    const weekKey = getIstWeekKey();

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

    const code = `SYNC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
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
    const todayDate = getIstDateKey();
    const { claimed } = await claimDailyAction(admin, account.id, todayDate, "clinic_referral", "daily");
    const { data: curr } = await admin
      .from("patient_referral_progress")
      .select("clinic_referrals_count")
      .eq("account_id", account.id)
      .maybeSingle();
    if (!claimed) {
      return NextResponse.json(
        { ok: true, already_logged_today: true, clinic_referrals_done: Number(curr?.clinic_referrals_count ?? 0) },
        { headers: HEADERS }
      );
    }
    const nextCount = Number(curr?.clinic_referrals_count ?? 0) + 1;
    await admin.from("patient_referral_progress").upsert({
      account_id: account.id,
      clinic_referrals_count: nextCount,
      updated_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, clinic_referrals_done: nextCount }, { headers: HEADERS });
  }

  if (action === "add_manual_appointment") {
    const clinicName = String(body.clinic_name ?? "").trim().slice(0, 120);
    const doctorName = String(body.doctor_name ?? "").trim().slice(0, 120);
    const startsAt = String(body.starts_at ?? "").trim();
    const parsedDate = new Date(startsAt);
    if (!clinicName || !doctorName || !startsAt || Number.isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { error: "Clinic name, Doctor name, and valid Date/Time are required." },
        { status: 400, headers: HEADERS }
      );
    }
    const familyMemberId = body.family_member_id ? String(body.family_member_id).trim() : null;
    if (familyMemberId) {
      if (!UUID_RE.test(familyMemberId)) {
        return NextResponse.json({ error: "Invalid family_member_id." }, { status: 400, headers: HEADERS });
      }
      const { data: ownedFam } = await admin
        .from("patient_family_members")
        .select("id")
        .eq("id", familyMemberId)
        .eq("account_id", account.id)
        .maybeSingle();
      if (!ownedFam) return NextResponse.json({ error: "Family member not found." }, { status: 403, headers: HEADERS });
    }
    const { data, error } = await admin
      .from("patient_manual_appointments")
      .insert({
        account_id: account.id,
        family_member_id: familyMemberId,
        clinic_name: clinicName,
        doctor_name: doctorName,
        department: String(body.department ?? "").trim().slice(0, 80),
        starts_at: parsedDate.toISOString(),
        fee_inr: body.fee_inr && Number.isFinite(Number(body.fee_inr)) ? Math.max(0, Math.round(Number(body.fee_inr))) : null,
        notes: String(body.notes ?? "").trim().slice(0, 400),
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
    if (!RECORD_SCOPES.has(scope)) {
      return NextResponse.json({ error: "Records scope required for vitals." }, { status: 403, headers: HEADERS });
    }
    const bpSys = body.bp_systolic !== undefined && body.bp_systolic !== null && body.bp_systolic !== "" ? Number(body.bp_systolic) : null;
    const bpDia = body.bp_diastolic !== undefined && body.bp_diastolic !== null && body.bp_diastolic !== "" ? Number(body.bp_diastolic) : null;
    const sugar = body.blood_sugar_mg_dl !== undefined && body.blood_sugar_mg_dl !== null && body.blood_sugar_mg_dl !== "" ? Number(body.blood_sugar_mg_dl) : null;
    const weight = body.weight_kg !== undefined && body.weight_kg !== null && body.weight_kg !== "" ? Number(body.weight_kg) : null;
    if (!bpSys && !sugar && !weight) {
      return NextResponse.json({ error: "Enter at least one reading (BP, Sugar, or Weight)." }, { status: 400, headers: HEADERS });
    }
    if (bpSys !== null && (!Number.isFinite(bpSys) || bpSys < 50 || bpSys > 260)) {
      return NextResponse.json({ error: "Systolic BP must be between 50 and 260 mmHg." }, { status: 400, headers: HEADERS });
    }
    if (bpDia !== null && (!Number.isFinite(bpDia) || bpDia < 30 || bpDia > 160)) {
      return NextResponse.json({ error: "Diastolic BP must be between 30 and 160 mmHg." }, { status: 400, headers: HEADERS });
    }
    if (sugar !== null && (!Number.isFinite(sugar) || sugar < 20 || sugar > 800)) {
      return NextResponse.json({ error: "Blood sugar must be between 20 and 800 mg/dL." }, { status: 400, headers: HEADERS });
    }
    if (weight !== null && (!Number.isFinite(weight) || weight < 2 || weight > 350)) {
      return NextResponse.json({ error: "Weight must be between 2 and 350 kg." }, { status: 400, headers: HEADERS });
    }
    const familyMemberId = body.family_member_id ? String(body.family_member_id).trim() : null;
    if (familyMemberId) {
      if (!UUID_RE.test(familyMemberId)) {
        return NextResponse.json({ error: "Invalid family_member_id." }, { status: 400, headers: HEADERS });
      }
      const { data: ownedFam } = await admin
        .from("patient_family_members")
        .select("id")
        .eq("id", familyMemberId)
        .eq("account_id", account.id)
        .maybeSingle();
      if (!ownedFam) return NextResponse.json({ error: "Family member not found." }, { status: 403, headers: HEADERS });
    }
    const { data, error } = await admin
      .from("patient_vitals_logs")
      .insert({
        account_id: account.id,
        family_member_id: familyMemberId,
        bp_systolic: bpSys !== null ? Math.round(bpSys) : null,
        bp_diastolic: bpDia !== null ? Math.round(bpDia) : null,
        blood_sugar_mg_dl: sugar !== null ? Math.round(sugar) : null,
        weight_kg: weight !== null ? Number(weight.toFixed(1)) : null,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: HEADERS });
    const todayDate = getIstDateKey();
    const { claimed } = await claimDailyAction(admin, account.id, todayDate, "vitals_log", familyMemberId || "self");
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    let nextBal = Number(coinRow?.balance ?? 0);
    let coinsAwarded = 0;
    if (claimed) {
      coinsAwarded = 15;
      nextBal += coinsAwarded;
      await admin.from("patient_care_coins").upsert(
        {
          account_id: account.id,
          balance: nextBal,
          lifetime_earned: Number(coinRow?.lifetime_earned ?? 0) + coinsAwarded,
          current_streak: Number(coinRow?.current_streak ?? 0),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id" }
      );
      await admin.from("patient_coin_ledger").insert({ account_id: account.id, delta: coinsAwarded, reason: "Vitals logged" });
    }
    return NextResponse.json({ ok: true, vital: data, coins_awarded: coinsAwarded, balance: nextBal }, { headers: HEADERS });
  }

  if (action === "daily_checkin") {
    const todayDate = getIstDateKey();
    const yesterdayDate = getIstYesterdayDateKey();
    const { claimed, unavailable } = await claimDailyAction(admin, account.id, todayDate, "daily_checkin", "daily");
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    if (!claimed && !unavailable) {
      return NextResponse.json(
        {
          ok: true,
          already_checked_in: true,
          balance: Number(coinRow?.balance ?? 0),
          current_streak: Number(coinRow?.current_streak ?? 1),
        },
        { headers: HEADERS }
      );
    }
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
    const todayDate = getIstDateKey();
    const { claimed, unavailable } = await claimDailyAction(admin, account.id, todayDate, "daily_tip", "daily");
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    if ((!claimed && !unavailable) || coinRow?.daily_tip_claimed_date === todayDate) {
      return NextResponse.json({ ok: true, already_claimed: true, balance: Number(coinRow?.balance ?? 0) }, { headers: HEADERS });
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
    const todayDate = getIstDateKey();
    let targetId = "";
    if (action === "mark_med_taken") {
      const reminderId = String(body.reminder_id ?? "").trim();
      if (UUID_RE.test(reminderId)) {
        const { data: ownedRem } = await admin
          .from("medicine_reminders")
          .select("id")
          .eq("id", reminderId)
          .eq("account_id", account.id)
          .maybeSingle();
        if (!ownedRem) {
          return NextResponse.json({ error: "Medicine reminder not found for this account." }, { status: 403, headers: HEADERS });
        }
        targetId = reminderId;
      } else {
        // Daily fallback cap on unlinked custom check-ins to prevent coin farming
        const { count: medClaimsToday } = await admin
          .from("patient_daily_actions")
          .select("id", { count: "exact", head: true })
          .eq("account_id", account.id)
          .eq("log_date", todayDate)
          .eq("action_type", "med_taken");
        if ((medClaimsToday ?? 0) >= 5) {
          const { data: coinRow } = await admin.from("patient_care_coins").select("balance").eq("account_id", account.id).maybeSingle();
          return NextResponse.json({ ok: true, already_logged_today: true, coins_awarded: 0, balance: Number(coinRow?.balance ?? 0) }, { headers: HEADERS });
        }
        targetId = String(body.target_id || body.label || "dose").trim().slice(0, 80);
      }
    } else {
      targetId = String(body.family_member_id || body.target_id || "family").trim().slice(0, 80);
    }

    if (action === "family_care_checkin" && body.family_member_id) {
      const famId = String(body.family_member_id).trim();
      if (!UUID_RE.test(famId)) {
        return NextResponse.json({ error: "Invalid family_member_id." }, { status: 400, headers: HEADERS });
      }
      const { data: ownedFam } = await admin
        .from("patient_family_members")
        .select("id")
        .eq("id", famId)
        .eq("account_id", account.id)
        .maybeSingle();
      if (!ownedFam) return NextResponse.json({ error: "Family member not found." }, { status: 403, headers: HEADERS });
    }

    const { claimed } = await claimDailyAction(
      admin,
      account.id,
      todayDate,
      action === "mark_med_taken" ? "med_taken" : "family_checkin",
      targetId
    );
    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    if (!claimed) {
      return NextResponse.json(
        { ok: true, already_logged_today: true, coins_awarded: 0, balance: Number(coinRow?.balance ?? 0) },
        { headers: HEADERS }
      );
    }

    const reward = action === "mark_med_taken" ? 10 : 5;
    const label = String(body.label ?? (action === "mark_med_taken" ? "Medicine dose taken" : "Family care check-in")).slice(0, 80);
    const { data: rpcBal, error: rpcAwardErr } = await admin.rpc("award_patient_care_coins", {
      p_account_id: account.id,
      p_reward: reward,
      p_reason: label,
    });
    if (!rpcAwardErr && typeof rpcBal === "number") {
      return NextResponse.json({ ok: true, coins_awarded: reward, balance: rpcBal }, { headers: HEADERS });
    }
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
    const rewardKey = String(body.reward_id ?? "").trim();
    const matched =
      (rewardKey && REDEEM_CATALOG[rewardKey]) ||
      Object.values(REDEEM_CATALOG).find((r) => r.title === String(body.reward_title ?? "").trim()) ||
      null;
    if (!matched) {
      return NextResponse.json({ error: "Select a valid Care Coins reward from the catalog." }, { status: 400, headers: HEADERS });
    }
    const { data: rpcRedeem, error: rpcRedeemErr } = await admin.rpc("redeem_patient_care_coins", {
      p_account_id: account.id,
      p_cost: matched.cost,
      p_reason: `Redeemed: ${matched.title}`,
    });
    if (!rpcRedeemErr && rpcRedeem) {
      const r = rpcRedeem as { ok?: boolean; balance?: number; error?: string };
      if (!r.ok) {
        return NextResponse.json({ error: r.error || `Need ${matched.cost} Health Coins.` }, { status: 400, headers: HEADERS });
      }
      const voucherCode = `CARE-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      return NextResponse.json({ ok: true, balance: Number(r.balance ?? 0), voucher_code: voucherCode }, { headers: HEADERS });
    }

    const { data: coinRow } = await admin.from("patient_care_coins").select("*").eq("account_id", account.id).maybeSingle();
    const curBal = Number(coinRow?.balance ?? 0);
    if (curBal < matched.cost) {
      return NextResponse.json({ error: `Need ${matched.cost} Health Coins (you have ${curBal}).` }, { status: 400, headers: HEADERS });
    }
    const nextBal = curBal - matched.cost;
    const { data: updatedCoin, error: redeemErr } = await admin
      .from("patient_care_coins")
      .update({ balance: nextBal, updated_at: new Date().toISOString() })
      .eq("account_id", account.id)
      .eq("balance", curBal)
      .gte("balance", matched.cost)
      .select("balance")
      .maybeSingle();
    if (redeemErr || !updatedCoin) {
      return NextResponse.json({ error: "Insufficient Health Coins or concurrent update." }, { status: 409, headers: HEADERS });
    }
    await admin.from("patient_coin_ledger").insert({
      account_id: account.id,
      delta: -matched.cost,
      reason: `Redeemed: ${matched.title}`,
    });
    const voucherCode = `CARE-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    return NextResponse.json({ ok: true, balance: Number(updatedCoin.balance), voucher_code: voucherCode }, { headers: HEADERS });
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
