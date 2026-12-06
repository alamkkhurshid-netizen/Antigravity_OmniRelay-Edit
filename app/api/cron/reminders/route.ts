import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderBookingConfirmationEmail, renderBookingReminderEmail, resolveEmailSender, sendEmail } from "@/lib/email";
import { dispatchDueReviewRequests, sweepCompletedAppointmentsForReviews, type ReviewDispatchSummary } from "@/lib/reviews/dispatcher";
import { sendCarePassInvite } from "@/lib/patient/send-care-pass-invite";

const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_ID || "1486286344562658";
const WHATSAPP_SYSTEM_TOKEN = process.env.WHATSAPP_SYSTEM_TOKEN || "EAAN1nz22BFsBS4rWRx6Xv0xR39ken2D5zZC1IaJWvZAVsE9WcwSuLnwk0pLMbznJBeW5gPZCm5IWEidL2PaRZCZAYSL9y5ZBkimsjtHQcuhqPVs1CuLV0fqRoWp8SVE7sIr4OpFoagVQYuANDZBcf5MpZCFA0SfEtB1fcMco8ZBRjyaZBAgqqVHZBw1T44oskUvwKrtB9auW5frEkpl2ZCXQ59ntXVR3uu2qLE631FbiJO0MtLOfisa0O9aFtHZBTuZBRT5Do4PCA7tF3YdNGcF47VHmrnzIZAkN3BK4YmhUZCggxvNT7uhUhuKLLV6ojwzhMzoaP3MIg7uT8YX2XmIZD";

interface AppointmentRow {
  id: string;
  organization_id: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email?: string | null;
  starts_at: string;
  status: string;
  resource?: { name: string } | null;
  location?: { name: string; address?: unknown } | null;
  organization?: { name: string; extra?: Record<string, unknown> | null } | null;
  service?: { name: string } | null;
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

async function sendMetaTemplate(phone: string, template: Record<string, unknown>): Promise<{ success: boolean; wamid?: string; error?: string }> {
  const cleanPhone = phone.replace(/\D/g, "");
  const normalizedPhone = cleanPhone.startsWith("91") && cleanPhone.length === 12
    ? cleanPhone
    : cleanPhone.length === 10
      ? `91${cleanPhone}`
      : cleanPhone;

  const url = `https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_ID}/messages`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WHATSAPP_SYSTEM_TOKEN}`,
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
  // Authorization check (optional CRON_SECRET)
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    const url = new URL(request.url);
    if (url.searchParams.get("secret") !== cronSecret && request.headers.get("x-vercel-cron") !== "1") {
      return NextResponse.json({ error: "Unauthorized cron invocation" }, { status: 401 });
    }
  }

  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    return NextResponse.json({ error: "Failed to initialize Supabase client", details: String(err) }, { status: 500 });
  }

  const results = {
    reminders_claimed: 0,
    reminders_sent: 0,
    reminders_failed: 0,
    doctor_queues_claimed: 0,
    doctor_queues_sent: 0,
    doctor_queues_failed: 0,
  };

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
              id, organization_id, customer_name, customer_phone, customer_email, starts_at, status,
              resource:booking_resources(name),
              location:business_locations(name, address),
              organization:organizations(name, extra),
              service:organization_services(name)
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

          const patientName = appt.customer_name || "Patient";
          const rawDocName = appt.resource?.name || "Khurshid Alam";
          const cleanDoc = rawDocName.replace(/^Dr\.?\s+/i, "");
          const clinicName = appt.organization?.name || "Dr Alam Clinic";
          const chamberName = appt.location?.name || "Ranikuthi Chamber";
          const serviceName = appt.service?.name || "OPD Consultation";
          const ref = `OR-${appt.id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;

          const apptDate = new Date(appt.starts_at);
          const dateStr = new Intl.DateTimeFormat("en-IN", {
            day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata"
          }).format(apptDate);
          const timeStr = new Intl.DateTimeFormat("en-IN", {
            hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata"
          }).format(apptDate);

          let templatePayload: Record<string, unknown> | null = null;

          if (item.event_type === "confirmation") {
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
                  { type: "text", text: ref }
                ]
              }]
            };
          } else if (item.event_type === "reminder_24h" || item.event_type === "reminder_2h") {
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
          const metaResult = await sendMetaTemplate(recipientPhone, templatePayload);

          // Companion / fallback email reminder when customer_email is present
          if (appt.customer_email && appt.customer_email.includes("@")) {
            const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://omnirelay.in";
            const dateTimeLabel = `${dateStr} at ${timeStr}`;
            const rendered =
              item.event_type === "confirmation"
                ? renderBookingConfirmationEmail({
                    vertical: "healthcare",
                    orgName: clinicName,
                    customerName: patientName,
                    providerName: rawDocName,
                    serviceName,
                    dateTimeLabel,
                    bookingReference: ref,
                    manageUrl: `${appUrl}/manage`,
                  })
                : renderBookingReminderEmail({
                    vertical: "healthcare",
                    orgName: clinicName,
                    customerName: patientName,
                    providerName: rawDocName,
                    serviceName,
                    dateTimeLabel,
                    bookingReference: ref,
                    windowLabel: item.event_type === "reminder_2h" ? "In 2 Hours" : "Tomorrow (24h)",
                    manageUrl: `${appUrl}/manage`,
                  });
            const sender = resolveEmailSender({
              orgName: clinicName,
              orgExtra: appt.organization?.extra || null,
            });
            void sendEmail({
              from: sender.from,
              replyTo: sender.replyTo,
              to: appt.customer_email,
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.text,
              organizationId: appt.organization_id,
              vertical: "healthcare",
              templateId: item.event_type === "confirmation" ? "booking_confirmation" : "booking_reminder",
            });
          }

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
            if (item.event_type === "confirmation" && item.recipient) {
              await sendCarePassInvite({
                admin,
                organizationId: appt.organization_id,
                clinicName,
                patientName,
                phone: item.recipient,
                siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com",
              });
            }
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
          const clinicName = organization?.name || "Dr Alam Clinic";
          const chamberName = (rule as { location?: { name?: string } }).location?.name || "Ranikuthi Chamber";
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
          const metaResult = await sendMetaTemplate(doctorPhone, templatePayload);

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

  const reviewSummary: ReviewDispatchSummary = {
    swept: 0,
    enqueued: 0,
    dispatched: 0,
    skipped_cooldown: 0,
    failed: 0,
  };

  // ==========================================
  // PART 3: POST-VISIT GOOGLE REVIEW REQUESTS
  // ==========================================
  try {
    await sweepCompletedAppointmentsForReviews(admin, reviewSummary);
    await dispatchDueReviewRequests(admin, reviewSummary);
  } catch (revErr) {
    console.error("[Review Cron] Unexpected error in review pipeline:", revErr);
  }

  return NextResponse.json({
    success: true,
    timestamp: new Date().toISOString(),
    results: {
      ...results,
      reviews: reviewSummary,
    },
  });
}
