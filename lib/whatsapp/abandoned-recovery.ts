import type { SupabaseClient } from "@supabase/supabase-js";
import { dispatchWhatsAppMessageForOrg } from "@/lib/billing/booking-payment-link";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

const BOOKED_APPOINTMENT_STATUSES = [
  "pending",
  "payment_pending",
  "confirmed",
  "arrived",
  "in_consultation",
  "completed",
];

function isWithinTraiCallingHoursIst(now = new Date()): boolean {
  const hm = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);
  const [hh, mm] = hm.split(":").map(Number);
  const mins = hh * 60 + mm;
  return mins >= 9 * 60 && mins <= 20 * 60 + 30;
}

export async function runAbandonedBookingRecovery(admin: SupabaseClient) {
  const now = new Date();
  const stage1MinAgo = new Date(now.getTime() - 15 * 60_000).toISOString();
  const stage1MaxAgo = new Date(now.getTime() - 180 * 60_000).toISOString();
  const stage2MinAgo = new Date(now.getTime() - 90 * 60_000).toISOString();
  const stage2MaxAgo = new Date(now.getTime() - 24 * 3600_000).toISOString();

  const summary = {
    stage1_claimed: 0,
    stage1_wa_sent: 0,
    stage1_skipped_booked: 0,
    stage2_voice_queued: 0,
    voice_dropoff_wa_sent: 0,
    voice_dropoff_voice_queued: 0,
    backfill_voice_queued: 0,
  };

  // =========================================================================
  // STAGE 1: 15-minute Abandoned Booking WhatsApp Nudge (atomic claim first!)
  // =========================================================================
  const { data: stage1Candidates } = await admin
    .from("whatsapp_booking_sessions")
    .select(`
      id, organization_id, conversation_id, state, context, updated_at,
      conversation:conversations(contact_address),
      organization:organizations(name)
    `)
    .in("state", ["location", "express_date", "solo_date", "department", "express_doctor", "quick_name", "payment"])
    .eq("abandoned_followup_stage", 0)
    .is("abandoned_recovered_at", null)
    .lte("updated_at", stage1MinAgo)
    .gte("updated_at", stage1MaxAgo)
    .order("updated_at", { ascending: true })
    .limit(25);

  for (const cand of (stage1Candidates ?? []) as Array<Record<string, any>>) {
    const { data: claimed } = await admin
      .from("whatsapp_booking_sessions")
      .update({
        abandoned_followup_stage: 1,
        abandoned_followup_at: now.toISOString(),
      })
      .eq("id", cand.id)
      .eq("abandoned_followup_stage", 0)
      .select("id")
      .maybeSingle();

    if (!claimed?.id) continue;
    summary.stage1_claimed++;

    const convObj = Array.isArray(cand.conversation) ? cand.conversation[0] : cand.conversation;
    const orgObj = Array.isArray(cand.organization) ? cand.organization[0] : cand.organization;
    const phoneDigits = String(convObj?.contact_address || "").replace(/\D/g, "");
    const last10 = phoneDigits.slice(-10);
    if (last10.length < 10) continue;

    const { data: recentAppt, error: recentApptErr } = await admin
      .from("appointments")
      .select("id")
      .eq("organization_id", cand.organization_id)
      .in("status", BOOKED_APPOINTMENT_STATUSES)
      .ilike("customer_phone", `%${last10}`)
      .gte("created_at", cand.updated_at)
      .limit(1)
      .maybeSingle();

    if (recentApptErr) continue; // fail closed

    if (recentAppt?.id) {
      summary.stage1_skipped_booked++;
      await admin
        .from("whatsapp_booking_sessions")
        .update({ abandoned_followup_stage: 3, abandoned_recovered_at: now.toISOString() })
        .eq("id", cand.id);
      continue;
    }

    const { data: waOptOut, error: waOptErr } = await admin
      .from("communication_opt_outs")
      .select("id")
      .eq("organization_id", cand.organization_id)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care"])
      .ilike("address", `%${last10}`)
      .limit(1)
      .maybeSingle();

    if (waOptErr) continue; // fail closed
    if (waOptOut?.id) continue;

    const clinicName = orgObj?.name || (cand.context?.clinic_name as string) || "Clinic";
    const ctxDoc = String(cand.context?.resource?.name || "").trim();
    const docHint = ctxDoc ? ` with *${ctxDoc}*` : "";

    const sent = await dispatchWhatsAppMessageForOrg(admin, {
      organizationId: cand.organization_id,
      recipientPhone: phoneDigits,
      bodyText: `Still looking to book an appointment at *${clinicName}*${docHint}?\n\nTap *Express Book* below to confirm the earliest open slot in 1 minute, or let us know if you'd like Reception to call you.`,
      buttons: [
        { id: "quick_booking", title: "⚡ Express Book" },
        { id: "9", title: "Talk to Reception" },
      ],
      footer: "Reply STOP to opt out of reminders",
      source: "abandoned_booking_stage1",
    }).catch(() => null);

    if (sent) summary.stage1_wa_sent++;
  }

  // =========================================================================
  // STAGE 2: AI Voice Confirmation Follow-up (>90 mins unbooked, TRAI 09:00-20:30 IST)
  // =========================================================================
  if (isWithinTraiCallingHoursIst(now)) {
    const { data: stage2Candidates } = await admin
      .from("whatsapp_booking_sessions")
      .select(`
        id, organization_id, conversation_id, state, context, updated_at, abandoned_followup_at,
        conversation:conversations(contact_address)
      `)
      .in("state", ["location", "express_date", "solo_date", "department", "express_doctor", "quick_name", "payment"])
      .eq("abandoned_followup_stage", 1)
      .is("abandoned_recovered_at", null)
      .is("abandoned_voice_attempted_at", null)
      .lte("abandoned_followup_at", stage2MinAgo)
      .gte("updated_at", stage2MaxAgo)
      .order("abandoned_followup_at", { ascending: true })
      .limit(10);

    for (const cand of (stage2Candidates ?? []) as Array<Record<string, any>>) {
      const voiceAgentUrl = (
        process.env.VOICE_AGENT_SERVER_URL ||
        process.env.VOICE_ENGINE_URL ||
        ""
      ).trim().replace(/\/+$/, "");
      const voiceSecret = (
        process.env.VOICE_ENGINE_API_KEY ||
        process.env.VOICE_SERVER_SECRET ||
        ""
      ).trim();
      const canDialVoice =
        process.env.ENABLE_ABANDONED_VOICE_CALL === "true" &&
        Boolean(voiceAgentUrl) &&
        Boolean(voiceSecret);

      const { data: claimed2 } = await admin
        .from("whatsapp_booking_sessions")
        .update({
          abandoned_followup_stage: 2,
          abandoned_voice_attempted_at: now.toISOString(),
        })
        .eq("id", cand.id)
        .eq("abandoned_followup_stage", 1)
        .is("abandoned_voice_attempted_at", null)
        .select("id")
        .maybeSingle();

      if (!claimed2?.id) continue;

      const convObj = Array.isArray(cand.conversation) ? cand.conversation[0] : cand.conversation;
      const phoneDigits = String(convObj?.contact_address || "").replace(/\D/g, "");
      const last10 = phoneDigits.slice(-10);
      if (last10.length < 10) continue;

      const { data: recentAppt, error: recentApptErr } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", cand.organization_id)
        .in("status", BOOKED_APPOINTMENT_STATUSES)
        .ilike("customer_phone", `%${last10}`)
        .gte("created_at", cand.updated_at)
        .limit(1)
        .maybeSingle();

      if (recentApptErr) continue; // fail closed

      if (recentAppt?.id) {
        await admin
          .from("whatsapp_booking_sessions")
          .update({ abandoned_followup_stage: 3, abandoned_recovered_at: now.toISOString() })
          .eq("id", cand.id);
        continue;
      }

      const [{ data: voiceOptOut, error: voiceOptErr }, voiceEnt] = await Promise.all([
        admin
          .from("communication_opt_outs")
          .select("id")
          .eq("organization_id", cand.organization_id)
          .in("channel", ["voice", "whatsapp"])
          .in("scope", ["all", "care"])
          .ilike("address", `%${last10}`)
          .limit(1)
          .maybeSingle(),
        checkFeatureEntitlement(cand.organization_id, "voice_ai_agent").catch(() => null),
      ]);

      if (voiceOptErr) continue; // fail closed
      if (voiceOptOut?.id || !voiceEnt?.allowed) continue;

      if (canDialVoice) {
        const resp = await fetch(`${voiceAgentUrl}/api/outbound-booking-recovery`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${voiceSecret}`,
            "x-api-key": voiceSecret,
          },
          body: JSON.stringify({
            organizationId: cand.organization_id,
            phone: phoneDigits,
            sessionId: cand.id,
            doctorName: cand.context?.resource?.name || null,
            source: "abandoned_whatsapp",
          }),
          signal: AbortSignal.timeout(10000),
        }).catch(() => null);
        if (resp?.ok) summary.stage2_voice_queued++;
      } else {
        await admin.from("operational_events").insert({
          organization_id: cand.organization_id,
          event_source: "abandoned_booking_voice_hook",
          severity: "warning",
          error_code: "ABANDONED_VOICE_ELIGIBLE",
          safe_message: `Patient session eligible for single Stage-2 AI recovery call (awaiting VOICE_ENGINE_URL / VOICE_ENGINE_API_KEY / ENABLE_ABANDONED_VOICE_CALL).`,
          metadata: { session_id: cand.id },
        });
      }
    }
  }

  // =========================================================================
  // STAGE 3: Voice Mid-Call Drop-Offs (>= 35s, did not book) -> WA (15m) -> Voice (90m)
  // =========================================================================
  const stageVoiceUrl = (
    process.env.VOICE_AGENT_SERVER_URL ||
    process.env.VOICE_ENGINE_URL ||
    ""
  ).trim().replace(/\/+$/, "");
  const stageVoiceSecret = (
    process.env.VOICE_ENGINE_API_KEY ||
    process.env.VOICE_SERVER_SECRET ||
    ""
  ).trim();
  const stageVoiceReady =
    process.env.ENABLE_ABANDONED_VOICE_CALL === "true" &&
    Boolean(stageVoiceUrl) &&
    Boolean(stageVoiceSecret);

  const { data: voiceDropCandidates } = await admin
    .from("voice_call_logs")
    .select("id, org_id, contact_phone, created_at, dropoff_recovery_stage, dropoff_wa_sent_at")
    .eq("direction", "inbound")
    .gte("duration_seconds", 35)
    .neq("outcome", "appointment_booked")
    .in("dropoff_recovery_stage", [0, 1])
    .gte("created_at", stage2MaxAgo)
    .lte("created_at", stage1MinAgo)
    .order("created_at", { ascending: true })
    .limit(20);

  for (const vc of (voiceDropCandidates ?? []) as Array<{
    id: string;
    org_id: string | null;
    contact_phone: string | null;
    created_at: string;
    dropoff_recovery_stage: number;
    dropoff_wa_sent_at: string | null;
  }>) {
    const orgId = String(vc.org_id || "");
    const rawPhone = String(vc.contact_phone || "").replace(/\D/g, "");
    const last10 = rawPhone.slice(-10);
    if (!orgId || last10.length < 10) continue;

    const { data: bookedAfter, error: bookedAfterErr } = await admin
      .from("appointments")
      .select("id")
      .eq("organization_id", orgId)
      .in("status", BOOKED_APPOINTMENT_STATUSES)
      .ilike("customer_phone", `%${last10}`)
      .gte("created_at", vc.created_at)
      .limit(1)
      .maybeSingle();

    if (bookedAfterErr) continue; // fail closed

    if (bookedAfter?.id) {
      await admin.from("voice_call_logs").update({ dropoff_recovery_stage: 3 }).eq("id", vc.id);
      continue;
    }

    if (vc.dropoff_recovery_stage === 0) {
      const { data: waOptOut, error: waOptErr } = await admin
        .from("communication_opt_outs")
        .select("id")
        .eq("organization_id", orgId)
        .eq("channel", "whatsapp")
        .in("scope", ["all", "care"])
        .ilike("address", `%${last10}`)
        .limit(1)
        .maybeSingle();
      if (waOptErr) continue; // fail closed
      if (waOptOut?.id) {
        await admin.from("voice_call_logs").update({ dropoff_recovery_stage: 3 }).eq("id", vc.id);
        continue;
      }

      const { data: claimed } = await admin
        .from("voice_call_logs")
        .update({ dropoff_recovery_stage: 1, dropoff_wa_sent_at: now.toISOString() })
        .eq("id", vc.id)
        .eq("dropoff_recovery_stage", 0)
        .select("id")
        .maybeSingle();
      if (!claimed?.id) continue;

      const sent = await dispatchWhatsAppMessageForOrg(admin, {
        organizationId: orgId,
        recipientPhone: rawPhone.length === 10 ? `91${rawPhone}` : rawPhone,
        bodyText: `Namaste! Thanks for calling us earlier.\n\nIf you still want to book an appointment, tap *Express Book* below to lock the earliest available doctor slot in seconds.`,
        buttons: [{ id: "quick_booking", title: "⚡ Express Book" }],
        footer: "Reply STOP to opt out of reminders",
        source: "voice_dropoff_stage1",
      }).catch(() => false);
      if (sent) summary.voice_dropoff_wa_sent++;
    } else if (
      vc.dropoff_recovery_stage === 1 &&
      vc.dropoff_wa_sent_at &&
      vc.dropoff_wa_sent_at <= stage2MinAgo &&
      isWithinTraiCallingHoursIst(now) &&
      stageVoiceReady
    ) {
      const [{ data: voiceOptOut, error: vOptErr }, voiceEnt] = await Promise.all([
        admin
          .from("communication_opt_outs")
          .select("id")
          .eq("organization_id", orgId)
          .in("channel", ["voice", "whatsapp"])
          .in("scope", ["all", "care"])
          .ilike("address", `%${last10}`)
          .limit(1)
          .maybeSingle(),
        checkFeatureEntitlement(orgId, "voice_ai_agent").catch(() => null),
      ]);
      if (vOptErr) continue; // fail closed
      if (voiceOptOut?.id || !voiceEnt?.allowed) {
        await admin.from("voice_call_logs").update({ dropoff_recovery_stage: 3 }).eq("id", vc.id);
        continue;
      }

      const { data: claimed2 } = await admin
        .from("voice_call_logs")
        .update({ dropoff_recovery_stage: 2, dropoff_voice_attempted_at: now.toISOString() })
        .eq("id", vc.id)
        .eq("dropoff_recovery_stage", 1)
        .select("id")
        .maybeSingle();
      if (!claimed2?.id) continue;

      const resp = await fetch(`${stageVoiceUrl}/api/outbound-booking-recovery`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stageVoiceSecret}`,
          "x-api-key": stageVoiceSecret,
        },
        body: JSON.stringify({ organizationId: orgId, phone: rawPhone, sessionId: vc.id, source: "voice_dropoff" }),
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (resp?.ok) summary.voice_dropoff_voice_queued++;
    }
  }

  // =========================================================================
  // STAGE 4: Cancellation Slot-Backfill Voice Escalation (45m after WA if slot STILL open)
  // =========================================================================
  if (isWithinTraiCallingHoursIst(now) && stageVoiceReady) {
    const backfill45mAgo = new Date(now.getTime() - 45 * 60_000).toISOString();
    const minSlotFuture = new Date(now.getTime() + 30 * 60_000).toISOString();
    const { data: backfillRows } = await admin
      .from("slot_backfill_offers")
      .select("*")
      .eq("stage", 1)
      .lte("wa_sent_at", backfill45mAgo)
      .gte("slot_starts_at", minSlotFuture)
      .order("wa_sent_at", { ascending: true })
      .limit(10);

    for (const offer of (backfillRows ?? []) as Array<{
      id: string;
      organization_id: string;
      resource_id: string | null;
      slot_starts_at: string;
      patient_phone: string;
      doctor_name: string | null;
      branch_name: string | null;
    }>) {
      const voiceEnt = await checkFeatureEntitlement(offer.organization_id, "voice_ai_agent").catch(() => null);
      if (!voiceEnt?.allowed) {
        // Advance unentitled offer past stage 1 so it cannot starve paying clinics' .limit(10) queue
        await admin.from("slot_backfill_offers").update({ stage: 4 }).eq("id", offer.id);
        continue;
      }

      const last10 = String(offer.patient_phone || "").replace(/\D/g, "").slice(-10);
      if (last10.length < 10) {
        await admin.from("slot_backfill_offers").update({ stage: 4 }).eq("id", offer.id);
        continue;
      }

      const { data: optedOut, error: optErr } = await admin
        .from("communication_opt_outs")
        .select("id")
        .eq("organization_id", offer.organization_id)
        .in("channel", ["voice", "whatsapp"])
        .in("scope", ["all", "care"])
        .ilike("address", `%${last10}`)
        .limit(1)
        .maybeSingle();
      if (optErr) continue; // fail closed
      if (optedOut?.id) {
        await admin.from("slot_backfill_offers").update({ stage: 4 }).eq("id", offer.id);
        continue;
      }

      if (offer.resource_id) {
        const [{ data: taken, error: takenErr }, { data: waitOffer, error: waitErr }] = await Promise.all([
          admin
            .from("appointments")
            .select("id")
            .eq("organization_id", offer.organization_id)
            .eq("resource_id", offer.resource_id)
            .eq("starts_at", offer.slot_starts_at)
            .in("status", BOOKED_APPOINTMENT_STATUSES)
            .limit(1)
            .maybeSingle(),
          admin
            .from("waitlist_offers")
            .select("id")
            .eq("organization_id", offer.organization_id)
            .eq("resource_id", offer.resource_id)
            .eq("starts_at", offer.slot_starts_at)
            .eq("status", "pending")
            .limit(1)
            .maybeSingle(),
        ]);
        if (takenErr || waitErr) continue; // fail closed
        if (taken?.id || waitOffer?.id) {
          await admin.from("slot_backfill_offers").update({ stage: 4 }).eq("id", offer.id);
          continue;
        }
      }

      const { data: claimedOffer } = await admin
        .from("slot_backfill_offers")
        .update({ stage: 2, voice_attempted_at: now.toISOString() })
        .eq("id", offer.id)
        .eq("stage", 1)
        .select("id")
        .maybeSingle();
      if (!claimedOffer?.id) continue;

      const resp = await fetch(`${stageVoiceUrl}/api/outbound-booking-recovery`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${stageVoiceSecret}`,
          "x-api-key": stageVoiceSecret,
        },
        body: JSON.stringify({
          organizationId: offer.organization_id,
          phone: offer.patient_phone,
          backfillOfferId: offer.id,
          doctorName: offer.doctor_name,
          branchName: offer.branch_name,
          source: "slot_backfill",
        }),
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (resp?.ok) summary.backfill_voice_queued++;
    }
  }

  return summary;
}
