import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { dispatchWhatsAppMessageForOrg } from "@/lib/billing/booking-payment-link";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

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

export async function GET(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }

  const admin = createAdminClient();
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
    // Atomic claim prevents duplicate WhatsApp nudges across concurrent cron invocations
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

    // Check if patient finished booking already after session updated_at
    const { data: recentAppt } = await admin
      .from("appointments")
      .select("id")
      .eq("organization_id", cand.organization_id)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
      .ilike("customer_phone", `%${last10}`)
      .gte("created_at", cand.updated_at)
      .limit(1)
      .maybeSingle();

    if (recentAppt?.id) {
      summary.stage1_skipped_booked++;
      await admin
        .from("whatsapp_booking_sessions")
        .update({ abandoned_followup_stage: 3, abandoned_recovered_at: now.toISOString() })
        .eq("id", cand.id);
      continue;
    }

    // Check WhatsApp opt-out cleanly (never resend to opted-out users)
    const { data: waOptOut } = await admin
      .from("communication_opt_outs")
      .select("id")
      .eq("organization_id", cand.organization_id)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care"])
      .ilike("address", `%${last10}`)
      .limit(1)
      .maybeSingle();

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

      const { data: recentAppt } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", cand.organization_id)
        .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
        .ilike("customer_phone", `%${last10}`)
        .gte("created_at", cand.updated_at)
        .limit(1)
        .maybeSingle();

      if (recentAppt?.id) {
        await admin
          .from("whatsapp_booking_sessions")
          .update({ abandoned_followup_stage: 3, abandoned_recovered_at: now.toISOString() })
          .eq("id", cand.id);
        continue;
      }

      const [{ data: voiceOptOut }, voiceEnt] = await Promise.all([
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

      if (voiceOptOut?.id || !voiceEnt?.allowed) continue;

      // Dispatch outbound AI recovery hook once voice service URL + Plivo live outbound are enabled
      const voiceAgentUrl = process.env.VOICE_AGENT_SERVER_URL?.replace(/\/+$/, "");
      if (voiceAgentUrl && process.env.ENABLE_ABANDONED_VOICE_CALL === "true") {
        await fetch(`${voiceAgentUrl}/api/outbound-booking-recovery`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(process.env.VOICE_SERVER_SECRET ? { Authorization: `Bearer ${process.env.VOICE_SERVER_SECRET}` } : {}),
          },
          body: JSON.stringify({
            organizationId: cand.organization_id,
            phone: phoneDigits,
            sessionId: cand.id,
            doctorName: cand.context?.resource?.name || null,
          }),
        }).catch(() => null);
        summary.stage2_voice_queued++;
      } else {
        await admin.from("operational_events").insert({
          organization_id: cand.organization_id,
          event_source: "abandoned_booking_voice_hook",
          severity: "info",
          error_code: "ABANDONED_VOICE_ELIGIBLE",
          safe_message: `Patient session eligible for single Stage-2 AI recovery call (awaiting ENABLE_ABANDONED_VOICE_CALL voice activation).`,
          metadata: { session_id: cand.id },
        });
      }
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}
