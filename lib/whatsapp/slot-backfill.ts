import type { SupabaseClient } from "@supabase/supabase-js";
import { dispatchWhatsAppMessageForOrg } from "@/lib/billing/booking-payment-link";

export async function triggerSlotOpenedBackfill(
  admin: SupabaseClient,
  params: { organizationId: string; appointmentId: string }
): Promise<{ sent: number; skippedReason?: string }> {
  const { organizationId, appointmentId } = params;
  const now = new Date();
  const minFutureIso = new Date(now.getTime() + 60 * 60_000).toISOString();

  const { data: cancelledAppt, error: apptErr } = await admin
    .from("appointments")
    .select("id, status, resource_id, location_id, starts_at, booking_resources(name), business_locations(name)")
    .eq("id", appointmentId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (apptErr) {
    return { sent: 0, skippedReason: "appointment_query_failed" };
  }
  if (!cancelledAppt || cancelledAppt.status !== "cancelled") {
    return { sent: 0, skippedReason: "appointment_not_cancelled" };
  }
  if (!cancelledAppt.starts_at || cancelledAppt.starts_at < minFutureIso) {
    return { sent: 0, skippedReason: "slot_too_soon_or_missing" };
  }

  // Formal waitlist takes priority over general backfill broadcast
  if (cancelledAppt.resource_id) {
    const { data: waitOffer, error: waitErr } = await admin
      .from("waitlist_offers")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("resource_id", cancelledAppt.resource_id)
      .eq("starts_at", cancelledAppt.starts_at)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();
    if (waitErr) {
      return { sent: 0, skippedReason: "waitlist_check_failed" };
    }
    if (waitOffer?.id) {
      return { sent: 0, skippedReason: "waitlist_offer_pending" };
    }
  }

  const docObj = Array.isArray(cancelledAppt.booking_resources)
    ? cancelledAppt.booking_resources[0]
    : cancelledAppt.booking_resources;
  const locObj = Array.isArray(cancelledAppt.business_locations)
    ? cancelledAppt.business_locations[0]
    : cancelledAppt.business_locations;

  const doctorName = String((docObj as { name?: string } | null)?.name || "our specialist");
  const branchName = String((locObj as { name?: string } | null)?.name || "the clinic");

  const slotLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(cancelledAppt.starts_at));

  const lookback48h = new Date(now.getTime() - 48 * 3600_000).toISOString();
  const lookback24h = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const lookback12h = new Date(now.getTime() - 12 * 3600_000).toISOString();

  const [
    { data: waSessions, error: waErr },
    { data: voiceDrops, error: voiceErr },
    { data: activeAppts, error: activeErr },
    { data: optOuts, error: optErr },
    { data: recentOffers, error: offersErr },
  ] = await Promise.all([
    admin
      .from("whatsapp_booking_sessions")
      .select("id, context, state, conversation:conversations(contact_address)")
      .eq("organization_id", organizationId)
      .in("state", ["location", "express_date", "solo_date", "department", "express_doctor", "quick_name", "payment"])
      .is("abandoned_recovered_at", null)
      .gte("updated_at", lookback48h)
      .order("updated_at", { ascending: false })
      .limit(20),
    admin
      .from("voice_call_logs")
      .select("id, contact_phone, outcome")
      .eq("org_id", organizationId)
      .eq("direction", "inbound")
      .gte("duration_seconds", 35)
      .neq("outcome", "appointment_booked")
      .gte("created_at", lookback24h)
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("appointments")
      .select("customer_phone")
      .eq("organization_id", organizationId)
      .or(`status.in.(arrived,in_consultation),and(status.in.(pending,payment_pending,confirmed),starts_at.gte.${now.toISOString()})`),
    admin
      .from("communication_opt_outs")
      .select("address")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care"]),
    admin
      .from("slot_backfill_offers")
      .select("patient_phone")
      .eq("organization_id", organizationId)
      .gte("created_at", lookback12h),
  ]);

  if (waErr || voiceErr || activeErr || optErr || offersErr) {
    console.warn("[Slot Backfill] Aborting due to query error:", {
      waErr: waErr?.message,
      voiceErr: voiceErr?.message,
      activeErr: activeErr?.message,
      optErr: optErr?.message,
      offersErr: offersErr?.message,
    });
    return { sent: 0, skippedReason: "candidate_query_failed" };
  }

  const blockedLast10 = new Set<string>();
  for (const row of activeAppts ?? []) {
    const d = String(row.customer_phone || "").replace(/\D/g, "").slice(-10);
    if (d.length === 10) blockedLast10.add(d);
  }
  for (const row of optOuts ?? []) {
    const d = String(row.address || "").replace(/\D/g, "").slice(-10);
    if (d.length === 10) blockedLast10.add(d);
  }
  for (const row of recentOffers ?? []) {
    const d = String(row.patient_phone || "").replace(/\D/g, "").slice(-10);
    if (d.length === 10) blockedLast10.add(d);
  }

  const candidatePhones: string[] = [];
  const seen = new Set<string>();

  for (const sess of (waSessions ?? []) as Array<Record<string, unknown>>) {
    const conv = Array.isArray(sess.conversation) ? sess.conversation[0] : sess.conversation;
    const raw = String((conv as { contact_address?: string } | null)?.contact_address || "").replace(/\D/g, "");
    const last10 = raw.slice(-10);
    if (last10.length < 10 || blockedLast10.has(last10) || seen.has(last10)) continue;
    seen.add(last10);
    candidatePhones.push(raw.length === 10 ? `91${raw}` : raw);
    if (candidatePhones.length >= 5) break;
  }

  if (candidatePhones.length < 5) {
    for (const vc of voiceDrops ?? []) {
      const raw = String(vc.contact_phone || "").replace(/\D/g, "");
      const last10 = raw.slice(-10);
      if (last10.length < 10 || blockedLast10.has(last10) || seen.has(last10)) continue;
      seen.add(last10);
      candidatePhones.push(raw.length === 10 ? `91${raw}` : raw);
      if (candidatePhones.length >= 5) break;
    }
  }

  let sent = 0;
  for (const phone of candidatePhones) {
    const ok = await dispatchWhatsAppMessageForOrg(admin, {
      organizationId,
      recipientPhone: phone,
      bodyText: `⚡ *Earlier Slot Opened*\n\nA slot with *${doctorName}* (${branchName}) just opened for *${slotLabel}*.\n\nTap *Express Book* below to confirm before it fills.`,
      buttons: [{ id: "quick_booking", title: "⚡ Express Book" }],
      footer: "Reply STOP to opt out of reminders",
      source: "slot_backfill_stage1",
    }).catch(() => false);

    if (!ok) continue;

    const { error: insErr } = await admin.from("slot_backfill_offers").insert({
      organization_id: organizationId,
      cancelled_appointment_id: appointmentId,
      resource_id: cancelledAppt.resource_id,
      location_id: cancelledAppt.location_id,
      slot_starts_at: cancelledAppt.starts_at,
      patient_phone: phone,
      doctor_name: doctorName,
      branch_name: branchName,
      stage: 1,
      wa_sent_at: now.toISOString(),
    });
    if (insErr) {
      console.warn("[Slot Backfill] Failed to persist sent offer:", insErr.message);
      continue;
    }

    sent += 1;
  }

  return { sent };
}
