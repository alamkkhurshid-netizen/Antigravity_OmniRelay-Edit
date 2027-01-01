import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { consumeVoiceMinutes, checkAndDispatchVoiceAlertsFromState } from "@/lib/billing/voice-quota";
import { processBookingRefundForAppointment } from "@/lib/billing/cashfree-refunds";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";
import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill";
import {
  getClinicBookingUrl,
  istDateKey,
  upsertDedupedAgentDraft,
} from "@/lib/agents/draft-helpers";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolvePatientReminderStatus(
  dtmfOrIntent: string,
  outcome: string,
  durationSec: number
): "confirmed" | "snoozed" | "opted_out" | "answered" | "missed" {
  const dtmf = String(dtmfOrIntent || "").trim();
  const norm = String(outcome || "").trim().toLowerCase();
  if (dtmf === "9" || norm === "opted_out" || norm === "opt_out" || norm === "stop") {
    return "opted_out";
  }
  if (dtmf === "1" || norm === "confirmed") return "confirmed";
  if (dtmf === "2" || norm === "snoozed") return "snoozed";
  return durationSec > 0 ? "answered" : "missed";
}

async function handlePatientReminderWebhook(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  callRunId: string,
  durationSec: number,
  dtmfOrIntent: string,
  outcome: string
): Promise<{ ok: boolean; error?: string }> {
  const finalStatus = resolvePatientReminderStatus(dtmfOrIntent, outcome, durationSec);
  const { error: debitErr } = await supabaseAdmin.rpc("debit_patient_voice_call_run", {
    p_call_run_id: callRunId,
    p_duration_seconds: durationSec,
    p_dtmf_or_intent: dtmfOrIntent || null,
    p_final_status: finalStatus,
  });
  if (debitErr) {
    console.error("[Voice Webhook] debit_patient_voice_call_run failed:", {
      callRunId,
      finalStatus,
      error: debitErr.message,
    });
    return { ok: false, error: debitErr.message };
  }

  if (finalStatus === "opted_out") {
    const nowIso = new Date().toISOString();
    const { data: runRow, error: runErr } = await supabaseAdmin
      .from("patient_ai_voice_call_runs")
      .select("reminder_id, account_id")
      .eq("id", callRunId)
      .maybeSingle();
    if (runErr) {
      console.error("[Voice Webhook] opt-out run lookup failed:", runErr.message);
      return { ok: false, error: runErr.message };
    }
    if (runRow?.reminder_id && runRow?.account_id) {
      const { data: remRow, error: remErr } = await supabaseAdmin
        .from("patient_ai_voice_reminders")
        .select("id, target_family_member_id")
        .eq("id", runRow.reminder_id)
        .eq("account_id", runRow.account_id)
        .maybeSingle();
      if (remErr) {
        console.error("[Voice Webhook] opt-out reminder lookup failed:", remErr.message);
        return { ok: false, error: remErr.message };
      }

      let cancelReminderIds = [String(runRow.reminder_id)];
      if (remRow?.target_family_member_id) {
        // patient_family_members has no updated_at column in live schema
        const { error: famOptErr } = await supabaseAdmin
          .from("patient_family_members")
          .update({ opted_out_at: nowIso })
          .eq("id", remRow.target_family_member_id)
          .eq("account_id", runRow.account_id);
        if (famOptErr) {
          console.error("[Voice Webhook] family opt-out update failed:", famOptErr.message);
          return { ok: false, error: famOptErr.message };
        }
        const { data: famRems, error: famRemsErr } = await supabaseAdmin
          .from("patient_ai_voice_reminders")
          .select("id")
          .eq("account_id", runRow.account_id)
          .eq("target_family_member_id", remRow.target_family_member_id);
        if (famRemsErr) {
          console.error("[Voice Webhook] family opt-out reminder lookup failed:", famRemsErr.message);
          return { ok: false, error: famRemsErr.message };
        }
        cancelReminderIds = Array.from(
          new Set([...cancelReminderIds, ...(famRems ?? []).map((r: any) => String(r.id))])
        );
      } else if (remRow?.id) {
        const { error: selfOptErr } = await supabaseAdmin
          .from("patient_ai_voice_reminders")
          .update({ active: false, updated_at: nowIso })
          .eq("id", remRow.id)
          .eq("account_id", runRow.account_id);
        if (selfOptErr) {
          console.error("[Voice Webhook] self reminder opt-out pause failed:", selfOptErr.message);
          return { ok: false, error: selfOptErr.message };
        }
      }

      const { error: cancelC2Err } = await supabaseAdmin
        .from("patient_ai_voice_call_runs")
        .update({ status: "skipped_opted_out", updated_at: nowIso })
        .in("reminder_id", cancelReminderIds)
        .eq("call_stage", 2)
        .eq("status", "scheduled");
      if (cancelC2Err) {
        console.error("[Voice Webhook] opt-out Call 2 cancel failed:", cancelC2Err.message);
        return { ok: false, error: cancelC2Err.message };
      }
    }
  }

  return { ok: true };
}

/**
 * Fan out an `app_notifications` row to active workspace owners/admins (`recipient_user_id` is NOT NULL)
 * while sanitizing `entity_id` to a valid UUID (preserving non-UUID Call SIDs in `body`).
 */
async function notifyOrgAdmins(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  orgId: string,
  payload: {
    notification_type: string;
    priority: string;
    title: string;
    body: string;
    href: string;
    entity_type: string;
    entity_id?: string | null;
    escalation_level: number;
  }
) {
  const { data: agents } = await supabaseAdmin
    .from("agents")
    .select("user_id, extra")
    .eq("organization_id", orgId)
    .eq("ai", false)
    .not("user_id", "is", null)
    .limit(50);

  const allUserIds = Array.from(
    new Set((agents ?? []).map((a) => String(a.user_id || "")).filter(Boolean))
  );
  const adminUserIds = Array.from(
    new Set(
      (agents ?? [])
        .filter((a) => {
          const role = String((a.extra as Record<string, unknown> | null)?.role || "");
          return role === "owner" || role === "admin";
        })
        .map((a) => String(a.user_id || ""))
        .filter(Boolean)
    )
  );
  const recipients = adminUserIds.length > 0 ? adminUserIds : allUserIds.slice(0, 3);
  if (recipients.length === 0) {
    return { error: null };
  }

  const rawEntity = payload.entity_id ? String(payload.entity_id).trim() : "";
  const safeEntityId = rawEntity && UUID_RE.test(rawEntity) ? rawEntity : null;
  const safeBody =
    rawEntity && !safeEntityId && !payload.body.includes(rawEntity)
      ? `${payload.body} (Ref: ${rawEntity})`
      : payload.body;

  const rows = recipients.map((recipientUserId) => ({
    organization_id: orgId,
    recipient_user_id: recipientUserId,
    notification_type: payload.notification_type,
    priority: payload.priority,
    title: payload.title,
    body: safeBody,
    href: payload.href,
    entity_type: payload.entity_type,
    entity_id: safeEntityId,
    escalation_level: payload.escalation_level,
  }));

  return supabaseAdmin.from("app_notifications").insert(rows);
}

async function queueVoiceCallbackFollowup(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  opts: {
    orgId: string;
    callerPhone: string;
    patientName?: string;
    title: string;
    summary: string;
    urgency: "high" | "normal";
    contextSource: string;
    channelLabel: string;
  }
) {
  const digits = opts.callerPhone.replace(/\D/g, "").slice(-10);
  if (!digits || digits.length < 7) return;

  const todayIst = istDateKey();
  const [{ data: org }, bookingUrl, { data: patientMatch }, { data: adminMember }] = await Promise.all([
    supabaseAdmin.from("organizations").select("name").eq("id", opts.orgId).maybeSingle(),
    getClinicBookingUrl(supabaseAdmin, opts.orgId),
    supabaseAdmin
      .from("patient_profiles")
      .select("id, full_name")
      .eq("organization_id", opts.orgId)
      .ilike("phone", `%${digits}`)
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("agents")
      .select("user_id")
      .eq("organization_id", opts.orgId)
      .eq("ai", false)
      .not("user_id", "is", null)
      .limit(1)
      .maybeSingle(),
  ]);

  const clinicName = org?.name || "Clinic";
  const displayName = opts.patientName || patientMatch?.full_name || "Caller";

  const dedupeCategory = String(opts.contextSource || "missed_call").split(":")[0].replace(/[^a-z0-9_]/gi, "_").toLowerCase();
  await upsertDedupedAgentDraft(supabaseAdmin, {
    organizationId: opts.orgId,
    agentRole: "admin_agent",
    contextSource: opts.contextSource,
    proposedAction: "admin_unbooked_inquiry_recovery",
    dedupeKey: `adm_voice_${dedupeCategory}_${todayIst}_${digits}`,
    draftPayload: {
      text: `${opts.title} — ${opts.summary} Approve to send quick self-booking link via omnirelay_booking_resume.`,
      booking_url: bookingUrl,
      clinic_name: clinicName,
      leads: [
        {
          phone: opts.callerPhone,
          name: displayName,
          channel: opts.channelLabel,
        },
      ],
    },
    impactSummary: {
      count: 1,
      category: "admin",
      headline: `${opts.channelLabel}: ${displayName} (${opts.callerPhone})`,
      templateName: "omnirelay_booking_resume",
      highlights: [opts.title],
    },
  });

  if (patientMatch?.id && adminMember?.user_id) {
    const dueMins = opts.urgency === "high" ? 15 : 60;
    const { error: taskErr } = await supabaseAdmin.from("patient_care_tasks").insert({
      organization_id: opts.orgId,
      patient_id: patientMatch.id,
      created_by: adminMember.user_id,
      title: opts.title,
      task_type: "call",
      priority: opts.urgency === "high" ? "high" : "normal",
      status: "open",
      due_at: new Date(Date.now() + dueMins * 60 * 1000).toISOString(),
      details: opts.summary,
    });
    if (taskErr) {
      console.warn("[Voice Webhook] Optional care task insert skipped:", taskErr.message);
    }
  }
}

export const dynamic = "force-dynamic";

const voiceWebhookReplayCache = new Map<string, number>();

function verifySignature(rawBody: string, signature: string | null, timestampStr: string | null, eventId: string | null): boolean {
  if (!signature || !timestampStr) return false;

  const secret = process.env.VOICE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[Voice Webhook] VOICE_WEBHOOK_SECRET is not configured. Rejecting request.");
    return false;
  }

  const timestamp = parseInt(timestampStr, 10);
  const now = Math.floor(Date.now() / 1000);
  // Replay protection: within 300 seconds
  if (isNaN(timestamp) || Math.abs(now - timestamp) > 300) return false;

  const dedupKey = eventId || signature;
  for (const [k, ts] of voiceWebhookReplayCache.entries()) {
    if (now - ts > 600) voiceWebhookReplayCache.delete(k);
  }
  if (voiceWebhookReplayCache.has(dedupKey)) {
    console.warn("[Voice Webhook] Replay attack detected for event:", eventId ? eventId : "(sig-redacted)");
    return false;
  }

  const toSign = `${timestamp}.${rawBody}`;
  const expectedSig = "v1=" + crypto.createHmac("sha256", secret).update(toSign).digest("hex");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  // Only record replay key AFTER HMAC succeeds (prevents unauthenticated pre-auth cache poisoning)
  voiceWebhookReplayCache.set(dedupKey, now);
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-omnirelay-signature");
    const timestamp = req.headers.get("x-omnirelay-timestamp");
    const eventName = req.headers.get("x-omnirelay-event");

    const eventId = req.headers.get("x-omnirelay-event-id") || req.headers.get("x-omnirelay-request-id");

    // 1. Cryptographic Authentication
    if (!verifySignature(rawBody, signature, timestamp, eventId)) {
      return NextResponse.json({ error: "Invalid webhook signature or expired timestamp" }, { status: 401 });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const event = eventName || payload?.event;
    const data = payload?.data || payload;
    const rawOrgId = payload?.org_id || data?.org_id || data?.organization_id;
    const orgId = typeof rawOrgId === "string" && UUID_RE.test(rawOrgId) ? rawOrgId : undefined;

    const supabaseAdmin = createAdminClient();

    // Durable cross-instance replay protection backed by Postgres voice_service_nonces
    if (orgId) {
      const nonceKey = eventId
        ? `vw:${eventId}`
        : `vw:${crypto.createHash("sha256").update(`${timestamp}:${signature}`).digest("hex").slice(0, 48)}`;
      const { data: consumed, error: nonceErr } = await supabaseAdmin.rpc("consume_voice_request_nonce", {
        p_request_id: nonceKey,
        p_org_id: orgId,
        p_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
      if (nonceErr) {
        console.error("[Voice Webhook] Durable nonce check unavailable (failing closed):", nonceErr.message);
        return NextResponse.json({ error: "Replay protection unavailable" }, { status: 503 });
      } else if (consumed === false) {
        console.warn("[Voice Webhook] Cross-instance replay blocked for event:", eventId ? eventId : "(sig-redacted)");
        return NextResponse.json({ error: "Duplicate webhook event rejected" }, { status: 409 });
      }
    }

    console.log(`[Voice Webhook] Received authenticated event: '${event}' for org '${orgId}'`);

    switch (event) {
      case "emergency.escalated": {
        // High-priority clinical emergency intervention
        if (orgId) {
          const { error: emergErr } = await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "serious_action",
            priority: "critical",
            title: `CRITICAL: Voice 108 Emergency Intervention (${data?.caller_phone || "Caller"})`,
            body: `Emergency escalated by Voice AI: ${data?.reason || "Severe clinical distress"}. Immediate attention required.`,
            href: "/app/agents",
            entity_type: "voice_call_emergency",
            entity_id: data?.call_sid || null,
            escalation_level: 3,
          });
          if (emergErr) {
            console.error("[Voice Webhook] Emergency notification failed:", emergErr.message);
            return NextResponse.json({ error: "Emergency alert persistence failed" }, { status: 500 });
          }
        }
        break;
      }

      case "call.transferred": {
        // Transfer to human receptionist
        if (orgId) {
          const isTransferFailed = data?.status === "failed" || data?.transfer_failed === true;

          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: isTransferFailed ? "serious_action" : "task_assigned",
            priority: isTransferFailed ? "high" : "normal",
            title: isTransferFailed
              ? `Transfer Failed: Call from ${data?.caller_phone || "Patient"}`
              : `Call Transferred to Front Desk (${data?.caller_phone || "Patient"})`,
            body: isTransferFailed
              ? `Front desk was busy or unanswered. Durable callback task created for ${data?.caller_phone}.`
              : `Patient transferred to ${data?.transferred_to || "reception"}. Reason: ${data?.reason || "Patient request"}.`,
            href: "/app/agents",
            entity_type: "voice_call_transfer",
            entity_id: data?.call_sid || null,
            escalation_level: isTransferFailed ? 2 : 1,
          });

          // Create durable Action Centre recovery + optional care task if receptionist was busy/unreachable
          if (isTransferFailed && data?.caller_phone) {
            await queueVoiceCallbackFollowup(supabaseAdmin, {
              orgId,
              callerPhone: String(data.caller_phone),
              patientName: data?.patient_name ? String(data.patient_name) : undefined,
              title: `Urgent Callback: Transfer Failed (${data.caller_phone})`,
              summary: `Voice AI transfer to reception was unanswered or busy (${data?.dial_status || "failed"}). Reason: ${data?.reason || "Patient inquiry"}.`,
              urgency: "high",
              contextSource: `transfer_failed:${data?.call_sid || Date.now()}`,
              channelLabel: "Reception Busy / Transfer Failed",
            });
          }
        }
        break;
      }

      case "call.missed": {
        if (orgId && data?.caller_phone) {
          const reasonLabel =
            data?.reason === "dnd_blocked"
              ? "Missed Call (DND Fallback)"
              : data?.reason === "off_hours"
                ? "Missed Call (After Hours)"
                : "Missed Ring (Pre-Connect)";
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "serious_action",
            priority: "high",
            title: `${reasonLabel}: ${data.caller_phone}`,
            body: `Caller ${data.caller_phone} could not connect (${data?.status || data?.reason || "missed"}). Recovery WhatsApp link prepared in Action Centre.`,
            href: "/app/action-centre",
            entity_type: "voice_call_missed",
            entity_id: data?.call_sid || null,
            escalation_level: 2,
          });
          await queueVoiceCallbackFollowup(supabaseAdmin, {
            orgId,
            callerPhone: String(data.caller_phone),
            patientName: data?.patient_name ? String(data.patient_name) : undefined,
            title: `${reasonLabel}: ${data.caller_phone}`,
            summary: `Inbound ring ended (${data?.status || data?.reason || "missed"}) without live booking.`,
            urgency: "high",
            contextSource: `missed_call:${data?.call_sid || Date.now()}`,
            channelLabel: reasonLabel,
          });
        }
        break;
      }

      case "appointment.booked": {
        // Voice appointment confirmation
        if (orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "task_updated",
            priority: "normal",
            title: `Voice Booking: ${data?.patient_name || "Patient"} with ${data?.doctor_name || "Doctor"}`,
            body: `Confirmed slot: ${data?.appointment_time || "Scheduled slot"} for ${data?.contact_phone || "caller"}.`,
            href: "/app/appointments",
            entity_type: "voice_appointment",
            entity_id: null,
            escalation_level: 0,
          });
        }
        break;
      }

      case "outbound.reminder_confirmed": {
        const apptId = data?.appointment_id;
        const followupId = data?.followup_id;
        if (apptId && apptId !== "app_default" && orgId) {
          await supabaseAdmin
            .from("appointments")
            .update({
              status: "confirmed",
              notes: `[Voice AI Outbound] Confirmed by patient with Maya AI (${new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}).`,
              updated_at: new Date().toISOString(),
            })
            .eq("id", apptId)
            .eq("organization_id", orgId)
            .in("status", ["scheduled", "confirmed", "pending", "rescheduling_required"]);
        }
        if (followupId && orgId) {
          await supabaseAdmin
            .from("patient_followups")
            .update({
              status: "booked",
              ai_call_status: "booked",
              updated_at: new Date().toISOString(),
            })
            .eq("id", followupId)
            .eq("organization_id", orgId);
        }
        if (orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "task_updated",
            priority: "normal",
            title: `Outbound AI: Appointment Confirmed (${data?.patient_name || "Patient"})`,
            body: `Patient confirmed visit with Dr. ${data?.doctor_name || "Doctor"} for ${data?.appointment_time || "scheduled slot"}.`,
            href: "/app/appointments",
            entity_type: "voice_appointment_reminder",
            entity_id: apptId || null,
            escalation_level: 0,
          });
        }
        break;
      }

      case "outbound.reminder_rescheduled": {
        const apptId = data?.appointment_id;
        const followupId = data?.followup_id;
        if (apptId && apptId !== "app_default" && orgId) {
          await supabaseAdmin
            .from("appointments")
            .update({
              status: "rescheduling_required",
              notes: `[Voice AI Outbound] Patient requested rescheduling during reminder call.`,
              updated_at: new Date().toISOString(),
            })
            .eq("id", apptId)
            .eq("organization_id", orgId)
            .in("status", ["scheduled", "confirmed", "pending", "rescheduling_required"]);
        }
        if (followupId && orgId) {
          await supabaseAdmin
            .from("patient_followups")
            .update({
              ai_call_status: "retry_pending",
              updated_at: new Date().toISOString(),
            })
            .eq("id", followupId)
            .eq("organization_id", orgId);
        }
        if (orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "task_assigned",
            priority: "high",
            title: `Reschedule Requested: ${data?.patient_name || "Patient"}`,
            body: `Patient requested new time during reminder call for Dr. ${data?.doctor_name || "Doctor"}. Action required.`,
            href: "/app/appointments",
            entity_type: "voice_appointment_reminder",
            entity_id: apptId || null,
            escalation_level: 1,
          });
        }
        break;
      }

      case "outbound.reminder_cancelled": {
        const apptId = data?.appointment_id;
        const followupId = data?.followup_id;
        let didCancel = false;
        let cancelFailureReason: string | null = null;
        if (apptId && apptId !== "app_default" && UUID_RE.test(String(apptId)) && orgId) {
          const { data: cancelRes, error: cancelErr } = await supabaseAdmin.rpc(
            "patient_cancel_appointment_atomic",
            {
              p_organization_id: orgId,
              p_appointment_id: String(apptId),
              p_actor_type: "customer",
              p_source: "outbound_voice_reminder",
              p_note: "[Voice AI Outbound] Patient cancelled slot during reminder call.",
            }
          );
          const cancelObj = (cancelRes || {}) as {
            cancelled?: boolean;
            already_cancelled?: boolean;
            reason?: string;
          };
          if (cancelErr) {
            cancelFailureReason = cancelErr.message;
            console.warn("[Voice Webhook] Cancel RPC blocked/failed:", cancelErr.message);
          } else if (cancelObj.cancelled === true) {
            didCancel = true;
            await Promise.allSettled([
              processBookingRefundForAppointment(supabaseAdmin, String(apptId)),
              notifyStaffAndDoctorBookingEmail(supabaseAdmin, {
                organizationId: orgId,
                appointmentId: String(apptId),
                action: "cancelled",
                reason: "Cancelled during outbound voice reminder call",
              }),
              triggerSlotOpenedBackfill(supabaseAdmin, {
                organizationId: orgId,
                appointmentId: String(apptId),
              }),
            ]);
          } else if (!cancelObj.already_cancelled) {
            cancelFailureReason = cancelObj.reason || "cancel_rejected";
          }
        }
        if (didCancel && followupId && UUID_RE.test(String(followupId)) && orgId) {
          const { error: fuErr } = await supabaseAdmin
            .from("patient_followups")
            .update({
              status: "cancelled",
              ai_call_status: "declined",
              ai_call_enabled: false,
              updated_at: new Date().toISOString(),
            })
            .eq("id", followupId)
            .eq("organization_id", orgId);
          if (fuErr) {
            console.warn("[Voice Webhook] Failed to update followup on cancel:", fuErr.message);
          }
        }
        if (didCancel && orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "task_updated",
            priority: "normal",
            title: `Appointment Cancelled: ${data?.patient_name || "Patient"}`,
            body: `Slot reopened. Patient cancelled visit with Dr. ${data?.doctor_name || "Doctor"}.`,
            href: "/app/appointments",
            entity_type: "voice_appointment_reminder",
            entity_id: apptId || null,
            escalation_level: 0,
          });
        } else if (cancelFailureReason && orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "serious_action",
            priority: "high",
            title: `Cancellation Blocked: ${data?.patient_name || "Patient"}`,
            body: `Patient requested cancellation on reminder call, but appointment stayed active (${cancelFailureReason}). Please review with desk.`,
            href: "/app/appointments",
            entity_type: "voice_appointment_reminder",
            entity_id: apptId || null,
            escalation_level: 1,
          });
        }
        break;
      }

      case "outbound.marketing_converted": {
        if (orgId) {
          await notifyOrgAdmins(supabaseAdmin, orgId, {
            notification_type: "serious_action",
            priority: "high",
            title: `🎯 Marketing Lead Won: ${data?.patient_name || "Prospect"}`,
            body: `Interested in ${data?.offer_name || "Health Checkup Package"}. Slot reserved or callback requested.`,
            href: "/app/conversations",
            entity_type: "voice_marketing_lead",
            entity_id: null,
            escalation_level: 1,
          });
          if (data?.contact_phone) {
            await queueVoiceCallbackFollowup(supabaseAdmin, {
              orgId,
              callerPhone: String(data.contact_phone),
              patientName: data?.patient_name ? String(data.patient_name) : undefined,
              title: `Hot Lead Callback: ${data.patient_name || "Prospect"} (${data.contact_phone})`,
              summary: `Voice AI marketing campaign converted lead. Package: ${data?.offer_name || "Healthcare Package"}.`,
              urgency: "high",
              contextSource: `marketing_lead:${Date.now()}`,
              channelLabel: "Voice Marketing Lead",
            });
          }
        }
        break;
      }

      case "patient_reminder.outcome": {
        const patientCallRunId = data?.patient_call_run_id || data?.appointment_id;
        const durationSec = Math.max(0, Number(data?.duration_seconds ?? 0));
        const dtmfIntent = String(data?.dtmf_or_intent || data?.intent || "");
        const outcomeRaw = String(data?.outcome || "");

        if (patientCallRunId && UUID_RE.test(String(patientCallRunId))) {
          const outcomeRes = await handlePatientReminderWebhook(
            supabaseAdmin,
            String(patientCallRunId),
            durationSec,
            dtmfIntent,
            outcomeRaw
          );
          if (!outcomeRes.ok) {
            return NextResponse.json(
              { error: "Failed to persist reminder call outcome" },
              { status: 500 }
            );
          }
        }
        break;
      }

      case "call.completed": {
        const patientRunId = data?.patient_call_run_id || data?.custom_context?.patient_call_run_id;
        const durationSec = Math.max(0, Number(data?.duration_seconds ?? 0));
        if (patientRunId && UUID_RE.test(String(patientRunId))) {
          const dtmfIntent = String(data?.dtmf_or_intent || data?.intent || "");
          const outcomeRes = await handlePatientReminderWebhook(
            supabaseAdmin,
            String(patientRunId),
            durationSec,
            dtmfIntent,
            String(data?.outcome || "")
          );
          if (!outcomeRes.ok) {
            return NextResponse.json(
              { error: "Failed to persist reminder call completion" },
              { status: 500 }
            );
          }
          break;
        }

        // Metering deduction trigger (B2B clinic calls): use unified consumeVoiceMinutes (idempotent with voice_<call_sid>)
        const callLogId = data?.call_log_id || data?.id;
        const callSid = data?.exotel_call_sid || data?.call_sid || callLogId;

        if (orgId && callSid && durationSec > 0) {
          try {
            const deduction = await consumeVoiceMinutes(orgId, String(callSid), durationSec);
            if (!deduction.alreadyDeducted) {
              await checkAndDispatchVoiceAlertsFromState(orgId).catch(() => {});
            }
            if (callLogId) {
              await supabaseAdmin
                .from("voice_call_logs")
                .update({
                  ...(deduction.alreadyDeducted ? {} : { cost_inr: deduction.overageInr }),
                  billing_deducted: true,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", callLogId)
                .eq("org_id", orgId);
            }
          } catch (billingErr) {
            console.error("[Voice Webhook] Automatic post-call metering failed:", billingErr);
            return NextResponse.json({ error: "Post-call metering failed" }, { status: 500 });
          }
        }

        // Auto-Recovery for dropped calls (checks both caller_phone & contact_phone)
        const droppedPhone = data?.caller_phone || data?.contact_phone;
        if (orgId && data?.outcome === "caller_hung_up" && droppedPhone && droppedPhone !== "telephony_caller") {
          await queueVoiceCallbackFollowup(supabaseAdmin, {
            orgId,
            callerPhone: String(droppedPhone),
            patientName: data?.patient_name ? String(data.patient_name) : undefined,
            title: `Follow-up: Dropped Call (${droppedPhone})`,
            summary: `Caller disconnected after ${durationSec}s before completing booking (${data?.summary || "Inquiry in progress"}).`,
            urgency: durationSec >= 10 ? "normal" : "high",
            contextSource: `dropped_call:${callLogId || Date.now()}`,
            channelLabel: "Voice AI Drop-Off",
          });
        }
        break;
      }

      case "call.quota_alert": {
        if (orgId) {
          await checkAndDispatchVoiceAlertsFromState(orgId).catch(() => {});
        }
        break;
      }

      default:
        console.log(`[Voice Webhook] Ignored unhandled event: ${event}`);
    }

    return NextResponse.json({ success: true, event });
  } catch (err: any) {
    console.error("[Voice Webhook] Event processing failed:", err);
    return NextResponse.json({ error: "Internal webhook processing error." }, { status: 500 });
  }
}
