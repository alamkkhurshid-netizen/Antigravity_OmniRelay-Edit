import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";
import { createShortCarePassLink } from "@/lib/whatsapp/short-links";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";
import { runAbandonedBookingRecovery } from "@/lib/whatsapp/abandoned-recovery";
import { runAdminScanForOrg, runSilentReminderMaintenance } from "@/lib/agents/admin-scanner";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import {
  dispatchDueReviewRequests,
  sweepCompletedAppointmentsForReviews,
  type ReviewDispatchSummary,
} from "@/lib/reviews/dispatcher";

interface AppointmentRow {
  id: string;
  organization_id: string;
  customer_name: string;
  customer_phone: string | null;
  starts_at: string;
  created_at?: string | null;
  status: string;
  payment_status?: string | null;
  metadata?: Record<string, unknown> | null;
  resource?: { name: string } | null;
  location?: { name: string; address?: unknown } | null;
  organization?: { name: string } | null;
  service?: { name: string; price_paise?: number | null } | null;
}

interface ClaimedReminder {
  id: string;
  organization_id: string;
  appointment_id: string;
  event_type: string;
  recipient: string;
  status: string;
}

interface ClaimedDoctorQueue {
  id: string;
  organization_id: string;
  resource_id: string;
  availability_rule_id: string;
  shift_date: string;
  shift_starts_at: string;
  recipient_phone: string;
  booking_count: number;
}

async function sendMetaTemplate(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  phone: string,
  template: Record<string, unknown>,
): Promise<{ success: boolean; wamid?: string; error?: string }> {
  const cleanPhone = phone.replace(/\D/g, "");
  const normalizedPhone = cleanPhone.startsWith("91") && cleanPhone.length === 12
    ? cleanPhone
    : cleanPhone.length === 10
      ? `91${cleanPhone}`
      : cleanPhone;

  const clinicCreds = await resolveClinicWhatsAppCredentials(admin, organizationId).catch(() => null);
  const phoneId = clinicCreds?.phoneNumberId;
  const token = clinicCreds?.accessToken;
  const graphVersion = clinicCreds?.graphVersion || "v21.0";

  if (!phoneId || !token) {
    return { success: false, error: "Clinic WhatsApp Cloud API credentials are not connected." };
  }

  const url = `https://graph.facebook.com/${graphVersion}/${phoneId}/messages`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedPhone,
        type: "template",
        template,
      }),
    });

    const data = await res.json();
    if (res.ok && data.messages?.[0]?.id) {
      return { success: true, wamid: data.messages[0].id };
    }
    return { success: false, error: JSON.stringify(data) };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

export async function GET(request: Request) {
  return handleReminderDispatch(request);
}

export async function POST(request: Request) {
  return handleReminderDispatch(request);
}

async function handleReminderDispatch(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized cron invocation" }, { status: 401 });
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: "Failed to initialize Supabase client", details: String(err) }, { status: 500 });
  }

  const { isWorkerPaused } = await import("@/lib/runtime-controls");
  const pauseState = await isWorkerPaused("appointment_reminder").catch(() => ({ paused: false, controlKey: null, reason: null }));
  if (pauseState.paused) {
    return NextResponse.json({ ok: true, paused: true, controlKey: pauseState.controlKey });
  }

  const results = {
    reminders_claimed: 0,
    reminders_sent: 0,
    reminders_failed: 0,
    doctor_queues_claimed: 0,
    doctor_queues_sent: 0,
    doctor_queues_failed: 0,
    vaccination_recalls_sent: 0,
    admin_scans_completed: 0,
    growth_scans_completed: 0,
  };

  // ==========================================
  // PART 0: EXPIRED 15-MIN VOICE HOLD SWEEPER
  // ==========================================
  try {
    const { data: holdSweep } = await admin.rpc("finalize_expired_voice_booking_holds");
    const released = Array.isArray((holdSweep as any)?.expired_released) ? (holdSweep as any).expired_released : [];
    const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/$/, "");
    for (const rel of released as Array<{ organization_id?: string; customer_name?: string; customer_phone?: string; slug?: string }>) {
      if (!rel.organization_id || !rel.customer_phone) continue;
      const creds = await resolveClinicWhatsAppCredentials(admin, String(rel.organization_id)).catch(() => null);
      if (!creds?.phoneNumberId || !creds?.accessToken) continue;
      let toDigits = String(rel.customer_phone).replace(/\D/g, "");
      if (toDigits.length === 10) toDigits = `91${toDigits}`;
      if (toDigits.length === 11 && toDigits.startsWith("0")) toDigits = `91${toDigits.slice(1)}`;
      if (toDigits.length < 11) continue;
      const rebookUrl = rel.slug ? `${siteBase}/book/${rel.slug}` : siteBase;
      await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${creds.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toDigits,
          type: "text",
          text: {
            body: `Hi ${rel.customer_name || "there"}, your 15-minute payment hold expired because online payment was not completed in time. Please choose a fresh slot here: ${rebookUrl}`,
          },
        }),
      }).catch(() => null);
    }
  } catch (holdErr) {
    console.warn("[Reminders Cron] Voice hold sweep error:", holdErr);
  }

  // ==========================================
  // PART 0.5: GLOBAL TRANSIENT REMINDER RETRY (heals BEFORE dispatch in same sweep)
  // ==========================================
  try {
    await runSilentReminderMaintenance(admin);
  } catch (retryErr) {
    console.warn("[Reminders Cron] Silent transient retry error:", retryErr);
  }

  // ==========================================
  // PART 1: APPOINTMENT REMINDERS & CONFIRMATIONS
  // ==========================================
  try {
    const { data: claimedReminders, error: claimErr } = await admin.rpc(
      "claim_due_appointment_reminders",
      { p_limit: 20 }
    );

    if (claimErr) {
      console.error("[Reminders Cron] Failed to claim reminders:", claimErr);
    } else if (claimedReminders && claimedReminders.length > 0) {
      results.reminders_claimed = claimedReminders.length;

      for (const raw of claimedReminders) {
        const item = raw as ClaimedReminder;
        try {
          const { data: apptData } = await admin
            .from("appointments")
            .select(`
              id, organization_id, customer_name, customer_phone, starts_at, created_at, status, payment_status, metadata,
              resource:booking_resources(name),
              location:business_locations(name, address),
              organization:organizations(name),
              service:organization_services(name, price_paise)
            `)
            .eq("id", item.appointment_id)
            .maybeSingle();

          if (!apptData) {
            await admin
              .from("reminder_events")
              .update({ status: "cancelled", failure_reason: "Appointment no longer exists", updated_at: new Date().toISOString() })
              .eq("id", item.id);
            continue;
          }

          const appt = apptData as unknown as AppointmentRow;

          if (["cancelled", "completed", "no_show"].includes(appt.status) && item.event_type !== "cancellation") {
            await admin
              .from("reminder_events")
              .update({ status: "cancelled", failure_reason: `Appointment status is ${appt.status}`, updated_at: new Date().toISOString() })
              .eq("id", item.id);
            continue;
          }

          if (item.event_type !== "cancellation") {
            const remEnt = await checkFeatureEntitlement(appt.organization_id, "whatsapp_reminders");
            if (!remEnt.allowed) {
              await admin
                .from("reminder_events")
                .update({ status: "cancelled", failure_reason: remEnt.reason || "WhatsApp reminders not active on current plan.", updated_at: new Date().toISOString() })
                .eq("id", item.id);
              continue;
            }
          }

          const patientName = appt.customer_name || "Patient";
          const rawDocName = appt.resource?.name || "Clinic Doctor";
          const cleanDoc = rawDocName.replace(/^Dr\.?\s+/i, "");
          const clinicName = appt.organization?.name || "Your Clinic";
          const chamberName = clinicName;
          const serviceName = appt.service?.name || "OPD Consultation";
          const rsAmount = appt.service?.price_paise ? Math.round(appt.service.price_paise / 100) : 0;
          const rawFeeLabel = rsAmount > 0 ? `${rsAmount}/-` : "Standard OPD";
          const payModeMeta = String((appt.metadata as Record<string, unknown> | null)?.confirmed_payment_mode ?? "").toLowerCase();
          const payStat = String(appt.payment_status ?? "").toLowerCase();
          const feeLabel = payStat === "paid"
            ? `${rawFeeLabel} — Paid Online`
            : payModeMeta === "deposit_online"
              ? `${rawFeeLabel} — Deposit Paid · Balance at clinic`
              : `${rawFeeLabel} — Pay at Clinic`;
          const ref = `OMNI-${appt.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

          const apptDate = new Date(appt.starts_at);
          const dateStr = new Intl.DateTimeFormat("en-IN", {
            day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
          }).format(apptDate);
          const timeStr = new Intl.DateTimeFormat("en-IN", {
            hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata"
          }).format(apptDate);

          let templatePayload: Record<string, unknown> | null = null;

          if (item.event_type === "confirmation") {
            void notifyStaffAndDoctorBookingEmail(admin, {
              organizationId: appt.organization_id,
              appointmentId: appt.id,
              action: "confirmed",
            }).catch(() => null);
            const siteBaseUrl = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/$/, "");
            const [shortCareUrl, { data: v2Tpl }] = await Promise.all([
              createShortCarePassLink(admin, {
                organizationId: appt.organization_id,
                phone: item.recipient || appt.customer_phone || "",
                scope: "bookings",
              }),
              admin.from("channel_message_templates")
                .select("provider_template_name")
                .eq("organization_id", appt.organization_id)
                .eq("provider_template_name", "omnirelay_booking_confirmation_v2")
                .eq("status", "approved")
                .maybeSingle(),
            ]);
            const carePassUrl = shortCareUrl || `${siteBaseUrl}/patient`;
            if (v2Tpl?.provider_template_name) {
              templatePayload = {
                name: "omnirelay_booking_confirmation_v2",
                language: { code: "en" },
                components: [{
                  type: "body",
                  parameters: [
                    { type: "text", text: patientName },
                    { type: "text", text: cleanDoc },
                    { type: "text", text: clinicName },
                    { type: "text", text: serviceName },
                    { type: "text", text: dateStr },
                    { type: "text", text: timeStr },
                    { type: "text", text: chamberName },
                    { type: "text", text: feeLabel },
                    { type: "text", text: ref },
                    { type: "text", text: carePassUrl }
                  ]
                }]
              };
            } else {
              templatePayload = {
                name: "omnirelay_booking_confirmation",
                language: { code: "en" },
                components: [{
                  type: "body",
                  parameters: [
                    { type: "text", text: patientName },
                    { type: "text", text: cleanDoc },
                    { type: "text", text: clinicName },
                    { type: "text", text: serviceName },
                    { type: "text", text: dateStr },
                    { type: "text", text: timeStr },
                    { type: "text", text: chamberName },
                    { type: "text", text: feeLabel },
                    { type: "text", text: ref }
                  ]
                }]
              };
            }
          } else if (item.event_type === "reminder_24h" || item.event_type === "reminder_2h") {
            if (item.event_type === "reminder_24h" && appt.created_at) {
              const bookedAheadMs = apptDate.getTime() - new Date(appt.created_at).getTime();
              if (Number.isFinite(bookedAheadMs) && bookedAheadMs < 30 * 3600_000) {
                await admin
                  .from("reminder_events")
                  .update({
                    status: "cancelled",
                    failure_reason: "Skipped 24h reminder: booked within 30h of visit (anti-spam)",
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", item.id);
                continue;
              }
            }
            if (item.event_type === "reminder_24h") {
              const istNow = new Date(Date.now() + 330 * 60_000);
              const istMins = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
              if (istMins < 510 || istMins >= 1260) {
                const nextWake = new Date(istNow);
                if (istMins >= 1260) nextWake.setUTCDate(nextWake.getUTCDate() + 1);
                nextWake.setUTCHours(8, 30, 0, 0);
                const nextAttemptIso = new Date(nextWake.getTime() - 330 * 60_000).toISOString();
                await admin
                  .from("reminder_events")
                  .update({
                    status: "scheduled",
                    next_attempt_at: nextAttemptIso,
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", item.id);
                continue;
              }
            }
            templatePayload = {
              name: "omnirelay_appointment_reminder",
              language: { code: "en" },
              components: [{
                type: "body",
                parameters: [
                  { type: "text", text: patientName },
                  { type: "text", text: cleanDoc },
                  { type: "text", text: dateStr },
                  { type: "text", text: timeStr },
                  { type: "text", text: chamberName },
                  { type: "text", text: ref }
                ]
              }]
            };
          }

          if (!templatePayload) {
            await admin
              .from("reminder_events")
              .update({ status: "cancelled", failure_reason: `Unsupported event type ${item.event_type}`, updated_at: new Date().toISOString() })
              .eq("id", item.id);
            continue;
          }

          const recipientPhone = item.recipient || appt.customer_phone || "";
          const metaResult = await sendMetaTemplate(admin, item.organization_id, recipientPhone, templatePayload);

          if (metaResult.success && metaResult.wamid) {
            await admin
              .from("reminder_events")
              .update({
                status: "sent",
                sent_at: new Date().toISOString(),
                provider_message_id: metaResult.wamid,
                updated_at: new Date().toISOString()
              })
              .eq("id", item.id);
            results.reminders_sent++;
          } else {
            await admin
              .from("reminder_events")
              .update({
                status: "failed",
                failure_reason: metaResult.error || "Meta delivery failed",
                updated_at: new Date().toISOString()
              })
              .eq("id", item.id);
            results.reminders_failed++;
          }
        } catch (singleErr) {
          console.error(`[Reminders Cron] Failed processing reminder ${item.id}:`, singleErr);
          results.reminders_failed++;
        }
      }
    }
  } catch (remErr) {
    console.error("[Reminders Cron] Unexpected error in reminder pipeline:", remErr);
  }

  // ==========================================
  // PART 2: DOCTOR QUEUE SHIFT DISPATCHES
  // ==========================================
  try {
    const nowIso = new Date().toISOString();
    await admin.rpc("materialize_due_doctor_queue_dispatches", { p_now: nowIso });
    const { data: claimedQueues, error: qErr } = await admin.rpc(
      "claim_due_doctor_queue_dispatches",
      { p_limit: 20 }
    );

    if (qErr) {
      console.error("[Doctor Queue Cron] Failed to claim doctor queue dispatches:", qErr);
    } else if (claimedQueues && claimedQueues.length > 0) {
      results.doctor_queues_claimed = claimedQueues.length;

      for (const raw of claimedQueues) {
        const item = raw as ClaimedDoctorQueue;
        try {
          const [{ data: resource }, { data: rule }, { data: organization }] = await Promise.all([
            admin.from("booking_resources").select("name, provider_profiles(contact_phone, queue_notifications_enabled, whatsapp_queue_consent_at)").eq("id", item.resource_id).maybeSingle(),
            admin.from("availability_rules").select("start_time, end_time, location:business_locations(name)").eq("id", item.availability_rule_id).maybeSingle(),
            admin.from("organizations").select("name").eq("id", item.organization_id).maybeSingle(),
          ]);

          const profile = (resource as { provider_profiles?: { contact_phone?: string; queue_notifications_enabled?: boolean; whatsapp_queue_consent_at?: string } })?.provider_profiles;

          if (!resource || !rule || !profile?.queue_notifications_enabled || !profile.whatsapp_queue_consent_at) {
            await admin
              .from("doctor_queue_dispatches")
              .update({ status: "cancelled", failure_reason: "Doctor consent or shift rule not active", updated_at: new Date().toISOString() })
              .eq("id", item.id);
            continue;
          }

          const qEnt = await checkFeatureEntitlement(item.organization_id, "whatsapp_reminders");
          if (!qEnt.allowed) {
            await admin
              .from("doctor_queue_dispatches")
              .update({ status: "cancelled", failure_reason: qEnt.reason || "Plan inactive for doctor queue alerts", updated_at: new Date().toISOString() })
              .eq("id", item.id);
            continue;
          }

          // DYNAMIC RECOUNT: Calculate EXACT active appointments booked for this doctor's shift
          const shiftStart = item.shift_starts_at;
          const shiftDate = item.shift_date;
          const shiftEnd = `${shiftDate}T${rule.end_time}+05:30`;

          const { count: liveAppointmentCount } = await admin
            .from("appointments")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", item.organization_id)
            .eq("resource_id", item.resource_id)
            .gte("starts_at", shiftStart)
            .lt("starts_at", new Date(shiftEnd).toISOString())
            .neq("status", "cancelled");

          const exactCount = liveAppointmentCount ?? item.booking_count ?? 0;

          const docName = resource.name.replace(/^Dr\.?\s+/i, "");
          const clinicName = organization?.name || "Your Clinic";
          const chamberName = (rule as { location?: { name?: string } }).location?.name || "Main Chamber";
          const shiftDateFormatted = new Intl.DateTimeFormat("en-IN", {
            day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata"
          }).format(new Date(item.shift_starts_at));

          const shiftString = `${shiftDateFormatted} · ${chamberName}`;

          const templatePayload = {
            name: "omnirelay_doctor_queue",
            language: { code: "en" },
            components: [{
              type: "body",
              parameters: [
                { type: "text", text: docName },
                { type: "text", text: clinicName },
                { type: "text", text: shiftString },
                { type: "text", text: String(exactCount) }
              ]
            }]
          };

          const doctorPhone = item.recipient_phone || profile.contact_phone || "";
          const metaResult = await sendMetaTemplate(admin, item.organization_id, doctorPhone, templatePayload);

          if (metaResult.success && metaResult.wamid) {
            await admin
              .from("doctor_queue_dispatches")
              .update({
                status: "sent",
                booking_count: exactCount,
                provider_response: { wamid: metaResult.wamid, live_count: exactCount },
                updated_at: new Date().toISOString()
              })
              .eq("id", item.id);
            results.doctor_queues_sent++;
          } else {
            await admin
              .from("doctor_queue_dispatches")
              .update({
                status: "failed",
                failure_reason: metaResult.error || "Meta delivery failed",
                updated_at: new Date().toISOString()
              })
              .eq("id", item.id);
            results.doctor_queues_failed++;
          }
        } catch (qSingleErr) {
          console.error(`[Doctor Queue Cron] Failed processing dispatch ${item.id}:`, qSingleErr);
          results.doctor_queues_failed++;
        }
      }
    }
  } catch (qErr) {
    console.error("[Doctor Queue Cron] Unexpected error in doctor queue pipeline:", qErr);
  }

  // PART 3: AUTOMATED VACCINATION FOLLOW-UP CADENCE (T-5d / Due / Overdue)
  try {
    const windowEnd = new Date(Date.now() + 5 * 86400000).toISOString();
    const cooldownCutoff = new Date(Date.now() - 4 * 86400000).toISOString();
    const { data: dueVax } = await admin
      .from("patient_followups")
      .select("id, organization_id, patient_name, patient_phone, doctor_name, vaccine_name, dose_number, due_at, organization:organizations(name)")
      .eq("followup_type", "vaccination")
      .eq("status", "pending")
      .lte("due_at", windowEnd)
      .or(`last_notified_at.is.null,last_notified_at.lt.${cooldownCutoff}`)
      .order("due_at", { ascending: true })
      .limit(25);

    if (dueVax && dueVax.length > 0) {
      const orgIds = Array.from(new Set(dueVax.map((f: any) => String(f.organization_id))));
      const { data: bpRows } = await admin
        .from("booking_pages")
        .select("organization_id, slug")
        .in("organization_id", orgIds)
        .eq("active", true);
      const slugByOrg = new Map((bpRows ?? []).map((b: any) => [String(b.organization_id), String(b.slug)]));
      const siteBase = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";

      for (const fu of dueVax as any[]) {
        if (!fu.patient_phone) continue;
        const vaxEnt = await checkFeatureEntitlement(String(fu.organization_id), "whatsapp_reminders").catch(() => null);
        if (!vaxEnt?.allowed) continue;
        const orgObj = Array.isArray(fu.organization) ? fu.organization[0] : fu.organization;
        const clinicName = orgObj?.name || "Your Clinic";
        const slug = slugByOrg.get(String(fu.organization_id));
        const bookUrl = slug ? `${siteBase}/book/${slug}` : `${siteBase}/patient`;
        const dueDate = String(fu.due_at).slice(0, 10);
        const docText = fu.doctor_name ? ` with ${fu.doctor_name}` : "";

        const wa = await dispatchPatientVaultWhatsapp({
          admin,
          organizationId: String(fu.organization_id),
          organizationName: clinicName,
          patientName: fu.patient_name,
          rawPhone: fu.patient_phone,
          customMessage: `${clinicName} Care Reminder: ${fu.patient_name}'s ${fu.vaccine_name || "vaccination"}${fu.dose_number ? ` (${fu.dose_number})` : ""} is due on ${dueDate}${docText}. Book slot in 1 tap: ${bookUrl}`,
        }).catch(() => null);

        if (wa?.deliveryStatus === "sent" || wa?.deliveryStatus === "queued") {
          results.vaccination_recalls_sent++;
          await admin
            .from("patient_followups")
            .update({ last_notified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
            .eq("id", fu.id);
        }
      }
    }
  } catch (vaxErr) {
    console.error("[Vaccination Cron] Error:", vaxErr);
  }

  // ==========================================
  // PART 4: MORNING ADMIN & GROWTH AGENT SCANS (Entitled-only, no free-org starvation)
  // ==========================================
  try {
    const scanCooldown = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
    const nowIstHour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        hour12: false,
      }).format(new Date())
    );
    const isMorningBriefWindow = nowIstHour >= 7 && nowIstHour <= 10;
    const todayIst = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    // Fetch all eligible entitlements (including grace-period past_due & feature overrides)
    // and chunk organization IDs to avoid URI Too Long & arbitrary .limit(200) starvation.
    const nowMs = Date.now();
    const eligibleOrgIdsSet = new Set<string>();
    const PAGE_SIZE = 500;
    for (let offset = 0; offset < 5000; offset += PAGE_SIZE) {
      const { data: entPage } = await admin
        .from("entitlements")
        .select("organization_id, status, plan_id, features, trial_ends_at, grace_ends_at")
        .in("status", ["active", "trialing", "past_due"])
        .order("organization_id", { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);

      if (!entPage || entPage.length === 0) break;
      for (const e of entPage) {
        const st = String(e.status || "");
        if (st === "trialing" && e.trial_ends_at && new Date(String(e.trial_ends_at)).getTime() < nowMs) continue;
        if (st === "past_due" && e.grace_ends_at && new Date(String(e.grace_ends_at)).getTime() < nowMs) continue;
        const plan = String(e.plan_id || "").toLowerCase();
        const feat = (e.features as Record<string, unknown> | null) ?? {};
        const hasPlanOrOverride =
          ["voice_starter", "pro_growth", "plan_pro", "pro", "plan_growth", "growth", "hospital", "specialty_flagship", "network_chain"].includes(plan) ||
          feat.admin_watchdog_agent === true ||
          feat.growth_officer_agent === true ||
          feat.morning_brief === true;
        if (hasPlanOrOverride) {
          eligibleOrgIdsSet.add(String(e.organization_id));
        }
      }
      if (entPage.length < PAGE_SIZE) break;
    }

    const eligibleOrgIds = Array.from(eligibleOrgIdsSet);
    const agentOrgs: Array<{
      id: string;
      last_admin_scan_at: string | null;
      last_growth_scan_at: string | null;
      last_morning_brief_date: string | null;
      last_morning_brief_attempt_at: string | null;
    }> = [];

    // Chunk .in("id", ...) to keep GET URLs compact (<2KB)
    for (let i = 0; i < eligibleOrgIds.length && agentOrgs.length < 40; i += 40) {
      const chunk = eligibleOrgIds.slice(i, i + 40);
      const { data: orgChunk } = await admin
        .from("organizations")
        .select("id, last_admin_scan_at, last_growth_scan_at, last_morning_brief_date, last_morning_brief_attempt_at")
        .in("id", chunk)
        .or(`last_admin_scan_at.is.null,last_admin_scan_at.lt.${scanCooldown},last_growth_scan_at.is.null,last_growth_scan_at.lt.${scanCooldown}`)
        .order("last_admin_scan_at", { ascending: true, nullsFirst: true })
        .limit(20);
      if (orgChunk) {
        agentOrgs.push(...(orgChunk as typeof agentOrgs));
      }
    }

    agentOrgs.sort((a, b) => {
      const ta = a.last_admin_scan_at ? new Date(a.last_admin_scan_at).getTime() : 0;
      const tb = b.last_admin_scan_at ? new Date(b.last_admin_scan_at).getTime() : 0;
      return ta - tb;
    });

    const selectedAgentOrgs = agentOrgs.slice(0, 20);
    const attemptIsoNow = new Date().toISOString();

    for (const aOrg of selectedAgentOrgs) {
      const orgId = String(aOrg.id);
      const [adminAccess, growthAccess, briefEnt] = await Promise.all([
        canRunAgentForOrg(admin, orgId, "admin_watchdog_agent"),
        canRunAgentForOrg(admin, orgId, "growth_officer_agent"),
        checkFeatureEntitlement(orgId, "morning_brief").catch(() => null),
      ]);
      const adminAllowed = adminAccess.allowed;
      const growthAllowed = growthAccess.allowed;
      const morningBriefAllowed = Boolean(briefEnt?.allowed) && isMorningBriefWindow;

      const briefAlreadySentToday = aOrg.last_morning_brief_date === todayIst;
      const briefAttemptedToday =
        Boolean(aOrg.last_morning_brief_attempt_at) &&
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date(String(aOrg.last_morning_brief_attempt_at))) === todayIst;

      const adminDue = !aOrg.last_admin_scan_at || aOrg.last_admin_scan_at < scanCooldown;
      if (adminAllowed && adminDue) {
        const res = await runAdminScanForOrg(admin, orgId, {
          runSilentMaintenance: false,
          sendMorningBrief: morningBriefAllowed && !briefAlreadySentToday && !briefAttemptedToday,
        }).catch((err) => {
          console.warn("[Admin Scan Cron] Org failed:", orgId, err);
          return null;
        });
        if (!res) {
          // Stamp attempt so a broken org rotates to back of queue instead of starving others
          await admin.from("organizations").update({ last_admin_scan_at: attemptIsoNow }).eq("id", orgId);
        } else {
          results.admin_scans_completed++;
        }
      } else if (!adminAllowed) {
        if (morningBriefAllowed && !briefAlreadySentToday && !briefAttemptedToday) {
          // voice_starter / admin-paused org gets Morning Brief without leaking the 6 Admin Watchdog scenarios
          await runAdminScanForOrg(admin, orgId, {
            runSilentMaintenance: false,
            sendMorningBrief: true,
            briefOnly: true,
          }).catch((err) => {
            console.warn("[Morning Brief Cron] Org failed:", orgId, err);
            return null;
          });
        }
        // Always advance last_admin_scan_at so non-watchdog / paused orgs never pin NULLS FIRST
        if (adminDue) {
          await admin.from("organizations").update({ last_admin_scan_at: attemptIsoNow }).eq("id", orgId);
        }
      }

      const growthDue = !aOrg.last_growth_scan_at || aOrg.last_growth_scan_at < scanCooldown;
      if (growthAllowed && growthDue) {
        const gRes = await runGrowthScanForOrg(admin, orgId).catch((err) => {
          console.warn("[Growth Scan Cron] Org failed:", orgId, err);
          return null;
        });
        if (!gRes) {
          await admin.from("organizations").update({ last_growth_scan_at: attemptIsoNow }).eq("id", orgId);
        } else {
          results.growth_scans_completed++;
        }
      } else if (!growthAllowed && growthDue) {
        await admin.from("organizations").update({ last_growth_scan_at: attemptIsoNow }).eq("id", orgId);
      }
    }
  } catch (agentCronErr) {
    console.error("[Agent Morning Scan Cron] Error:", agentCronErr);
  }

  // PART 5: 15-MIN ABANDONED BOOKING RECOVERY (piggybacks on 2-min cron-job.org sweep)
  // ==========================================
  let abandonedRecovery = null;
  try {
    abandonedRecovery = await runAbandonedBookingRecovery(admin);
  } catch (abErr) {
    console.error("[Abandoned Recovery Cron] Non-blocking error:", abErr);
  }

  // PART 6: POST-VISIT GOOGLE REVIEW SWEEP & DISPATCH (09:00-20:00 IST quiet hours)
  // ==========================================
  const reviewSummary: ReviewDispatchSummary = {
    swept: 0,
    enqueued: 0,
    dispatched: 0,
    skipped_cooldown: 0,
    failed: 0,
  };
  try {
    await sweepCompletedAppointmentsForReviews(admin, reviewSummary);
    await dispatchDueReviewRequests(admin, reviewSummary);
  } catch (revErr) {
    console.error("[Reviews Cron] Non-blocking error:", revErr);
  }

  return NextResponse.json({
    success: true,
    timestamp: new Date().toISOString(),
    results,
    abandonedRecovery,
    reviewSummary,
  });
}
