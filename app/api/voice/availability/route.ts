import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyVoiceServiceAuth } from "@/lib/voice/auth";
import {
  generateDaySlots,
  filterAvailableSlots,
  buildVoiceAvailabilitySpeech,
} from "@/lib/voice/availability";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orgId = searchParams.get("org_id");
    const doctorId = searchParams.get("doctor_id");
    const dateQuery = searchParams.get("date") || new Date().toISOString().split("T")[0];

    if (!orgId) {
      return NextResponse.json({ error: "Missing required parameter: org_id" }, { status: 400 });
    }

    // Strict Service-to-Service HMAC, Replay Prevention, and Tenant Boundary Authentication
    const authResult = await verifyVoiceServiceAuth(req, "", orgId);
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const admin = createAdminClient();

    // 1. Get Provider / Doctor (Column is 'active' in canonical postgres schema)
    let doctorQuery = admin
      .from("booking_resources")
      .select("id, name, active")
      .eq("organization_id", orgId)
      .eq("active", true);

    if (doctorId) {
      doctorQuery = doctorQuery.eq("id", doctorId);
    }

    let { data: doctors, error: docError } = await doctorQuery;

    // Fallback attempt if column was migrated as is_active in legacy instance
    if (docError && docError.message.includes("active")) {
      const fallbackQuery = admin
        .from("booking_resources")
        .select("id, name, is_active")
        .eq("organization_id", orgId)
        .eq("is_active", true);
      const fbResult = await (doctorId ? fallbackQuery.eq("id", doctorId) : fallbackQuery);
      doctors = (fbResult.data || []).map((d: any) => ({
        id: d.id,
        name: d.name,
        active: d.is_active,
      })) as any;
      docError = fbResult.error;
    }

    if (docError) {
      return NextResponse.json({ error: docError.message }, { status: 500 });
    }

    if (!doctors || doctors.length === 0) {
      return NextResponse.json({
        available: false,
        slots: [],
        speech_summary: "No doctors are currently available on this date. Would you like to check another day?",
      });
    }

    const activeDoctor = doctors[0];

    // 2. Fetch booked appointments, active schedule exceptions & live delay state for this date (fail-closed on booking error - F-06)
    const dayStartIso = new Date(`${dateQuery}T00:00:00+05:30`).toISOString();
    const dayEndIso = new Date(`${dateQuery}T23:59:59+05:30`).toISOString();

    let bookedQuery = admin
      .from("voice_appointments_readonly")
      .select("starts_at, ends_at, doctor_id")
      .eq("organization_id", orgId)
      .eq("appointment_date", dateQuery);

    if (activeDoctor.id && activeDoctor.id !== "default") {
      bookedQuery = bookedQuery.eq("doctor_id", activeDoctor.id);
    }

    const [{ data: booked, error: apptError }, { data: exceptions }, liveQueueRes] = await Promise.all([
      bookedQuery,
      admin
        .from("schedule_exceptions")
        .select("starts_at, ends_at, reason, resource_id")
        .eq("organization_id", orgId)
        .eq("status", "active")
        .lt("starts_at", dayEndIso)
        .gt("ends_at", dayStartIso)
        .or(`resource_id.is.null,resource_id.eq.${activeDoctor.id}`),
      admin
        .from("live_queue_state")
        .select("delay_minutes, delay_reason, now_serving_token, manual_walkin_ahead, pace_note")
        .eq("organization_id", orgId)
        .eq("resource_id", activeDoctor.id)
        .eq("queue_date", dateQuery)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (apptError) {
      console.error("[Voice Availability] View query failure, refusing to invent fake slots:", apptError.message);
      return NextResponse.json(
        { error: "APPOINTMENT_DATA_UNAVAILABLE", message: "Unable to retrieve calendar availability securely." },
        { status: 500 }
      );
    }

    // 3. Compute slots subtracting both booked appointments & active schedule exceptions
    const daySlots = generateDaySlots(dateQuery, 10, 19, 30);
    const blockedRanges = [
      ...(booked || []),
      ...((exceptions || []).map((ex: any) => ({ starts_at: ex.starts_at, ends_at: ex.ends_at }))),
    ];
    const slots = filterAvailableSlots(
      daySlots,
      blockedRanges,
      activeDoctor.id,
      activeDoctor.name
    );

    const liveQueue = liveQueueRes?.error ? null : liveQueueRes?.data ?? null;
    const blockedReason = (exceptions && exceptions.length > 0 && slots.every((s) => !s.available))
      ? String(exceptions[0]?.reason || "a schedule update")
      : null;

    const speechSummary = buildVoiceAvailabilitySpeech(activeDoctor.name, dateQuery, slots, {
      delayMinutes: Number(liveQueue?.delay_minutes ?? 0),
      delayReason: liveQueue?.delay_reason ?? null,
      blockedReason,
    });

    return NextResponse.json({
      organization_id: orgId,
      date: dateQuery,
      doctor: activeDoctor,
      slots,
      available_count: slots.filter((s) => s.available).length,
      live_queue: liveQueue,
      speech_summary: speechSummary,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
