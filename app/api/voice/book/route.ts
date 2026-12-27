import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyVoiceServiceAuth } from "@/lib/voice/auth";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let body: Record<string, unknown> = {};
    try {
      body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    } catch {
      return NextResponse.json({ error: "Malformed JSON payload" }, { status: 400 });
    }

    const org_id = body.org_id ? String(body.org_id) : undefined;
    const caller_phone = body.caller_phone ? String(body.caller_phone) : undefined;
    const patient_name = body.patient_name ? String(body.patient_name) : undefined;
    const doctor_id = body.doctor_id ? String(body.doctor_id) : undefined;
    const starts_at = body.starts_at ? String(body.starts_at) : undefined;
    const ends_at = body.ends_at ? String(body.ends_at) : undefined;
    const notes = body.notes ? String(body.notes) : undefined;
    const service_id = body.service_id ? String(body.service_id) : undefined;
    const location_id = body.location_id ? String(body.location_id) : undefined;
    const call_sid = body.call_sid ? String(body.call_sid) : undefined;


    // Strict Service-to-Service HMAC, Replay Prevention, and Tenant Boundary Authentication
    const authResult = await verifyVoiceServiceAuth(req, rawBody, org_id);
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    if (!org_id || !caller_phone || !patient_name || !starts_at) {
      return NextResponse.json(
        { error: "Missing required fields: org_id, caller_phone, patient_name, starts_at" },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // 1. Resolve Doctor / Resource (Strictly Tenant-Bound)
    let resourceId = doctor_id;
    let doctorName = "Physician";

    if (resourceId) {
      const { data: doc } = await admin
        .from("booking_resources")
        .select("id, name")
        .eq("id", resourceId)
        .eq("organization_id", org_id)
        .maybeSingle();

      if (!doc) {
        return NextResponse.json(
          { error: `Doctor/resource not found or does not belong to organization: ${resourceId}` },
          { status: 404 }
        );
      }
      doctorName = doc.name;
    } else {
      const { data: firstDoc } = await admin
        .from("booking_resources")
        .select("id, name")
        .eq("organization_id", org_id)
        .eq("active", true)
        .limit(1)
        .maybeSingle();

      if (firstDoc) {
        resourceId = firstDoc.id;
        doctorName = firstDoc.name;
      }
    }

    // 2. Resolve Service & Location defaults (Strictly Tenant-Bound)
    let locId = location_id;
    if (locId) {
      const { data: loc } = await admin
        .from("business_locations")
        .select("id")
        .eq("id", locId)
        .eq("organization_id", org_id)
        .maybeSingle();

      if (!loc) {
        return NextResponse.json(
          { error: `Business location not found or does not belong to organization: ${locId}` },
          { status: 404 }
        );
      }
    } else {
      const { data: firstLoc } = await admin
        .from("business_locations")
        .select("id")
        .eq("organization_id", org_id)
        .limit(1)
        .maybeSingle();
      if (firstLoc) locId = firstLoc.id;
    }

    let srvId = service_id;
    if (srvId) {
      const { data: srv } = await admin
        .from("organization_services")
        .select("id")
        .eq("id", srvId)
        .eq("organization_id", org_id)
        .maybeSingle();

      if (!srv) {
        return NextResponse.json(
          { error: `Organization service not found or does not belong to organization: ${srvId}` },
          { status: 404 }
        );
      }
    } else {
      const { data: firstSrv } = await admin
        .from("organization_services")
        .select("id")
        .eq("organization_id", org_id)
        .limit(1)
        .maybeSingle();
      if (firstSrv) srvId = firstSrv.id;
    }

    // 3. Compute ends_at (default +30 mins)
    const startDate = new Date(starts_at);
    if (Number.isNaN(startDate.getTime())) {
      return NextResponse.json({ error: "Invalid starts_at timestamp." }, { status: 400 });
    }
    const endDate = ends_at ? new Date(ends_at) : new Date(startDate.getTime() + 30 * 60 * 1000);
    if (Number.isNaN(endDate.getTime())) {
      return NextResponse.json({ error: "Invalid ends_at timestamp." }, { status: 400 });
    }

    const bookingIntentKey = String(call_sid || authResult.requestId || body.idempotency_key || "");

    // 4. Database-Level Booking Idempotency Check
    if (bookingIntentKey) {
      const { data: existingAppt } = await admin
        .from("appointments")
        .select("*")
        .eq("organization_id", org_id)
        .filter("metadata->>voice_call_sid", "eq", bookingIntentKey)
        .maybeSingle();

      if (existingAppt) {
        return NextResponse.json({
          success: true,
          idempotent: true,
          appointment: existingAppt,
          message: "Appointment already booked for this voice session (idempotent replay)",
        });
      }
    }

    // 5. Check for overlapping appointment slot conflicts
    if (resourceId) {
      const { data: conflict } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", org_id)
        .eq("resource_id", resourceId)
        .in("status", ["confirmed", "pending", "payment_pending", "arrived", "booked", "rescheduled"])
        .lt("starts_at", endDate.toISOString())
        .gt("ends_at", startDate.toISOString())
        .maybeSingle();

      if (conflict) {
        return NextResponse.json(
          { error: "Slot conflict: The requested time window is already booked with this doctor." },
          { status: 409 }
        );
      }
    }

    // 6 & 7. Reserve slot atomically via create_voice_booking_hold (15m hold if online pay enabled, or confirmed Pay at Clinic)
    const { data: holdRaw, error: holdErr } = await admin.rpc("create_voice_booking_hold", {
      p_organization_id: org_id,
      p_resource_id: resourceId || null,
      p_location_id: locId || null,
      p_service_id: srvId || null,
      p_customer_name: patient_name,
      p_customer_phone: caller_phone,
      p_starts_at: startDate.toISOString(),
      p_ends_at: endDate.toISOString(),
      p_call_sid: bookingIntentKey || null,
      p_notes: notes || "Booked via Maya Voice AI",
    });

    if (holdErr || !holdRaw) {
      const msg = holdErr?.message || "Failed to reserve voice slot.";
      return NextResponse.json(
        { error: msg },
        { status: /conflict|booked/i.test(msg) ? 409 : 500 }
      );
    }

    const hold = holdRaw as Record<string, any>;
    const { data: appointment } = await admin
      .from("appointments")
      .select("*")
      .eq("id", String(hold.appointment_id))
      .maybeSingle();

    // 8. Update voice_call_logs if call_sid provided
    if (call_sid) {
      await admin
        .from("voice_call_logs")
        .update({
          outcome: hold.requires_payment_choice ? "appointment_payment_pending" : "appointment_booked",
          summary: `${hold.requires_payment_choice ? "Reserved 15-min payment hold" : "Confirmed Pay at Clinic"} for ${patient_name} with Dr. ${doctorName} at ${startDate.toLocaleTimeString("en-IN")}.`,
          updated_at: new Date().toISOString(),
        })
        .eq("exotel_call_sid", call_sid)
        .eq("org_id", org_id);
    }

    const readableDate = startDate.toLocaleDateString("en-IN", {
      weekday: "long",
      month: "short",
      day: "numeric",
      timeZone: "Asia/Kolkata",
    });
    const readableTime = startDate.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });

    const { data: orgRow } = await admin
      .from("organizations")
      .select("name")
      .eq("id", org_id)
      .maybeSingle();
    const clinicName = String(orgRow?.name || "Your Clinic");
    const feeRupees = Number(hold.fee_paise || 0) > 0 ? `₹${Math.round(Number(hold.fee_paise) / 100)}` : "Standard OPD";
    const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/$/, "");

    // Dispatch omnirelay_payment_options when online payment choice is required
    if (hold.requires_payment_choice) {
      await (async () => {
        try {
          const creds = await resolveClinicWhatsAppCredentials(admin, org_id);
          if (!creds?.phoneNumberId || !creds?.accessToken) return;
          let toDigits = caller_phone.replace(/\D/g, "");
          if (toDigits.length === 10) toDigits = `91${toDigits}`;
          if (toDigits.length === 11 && toDigits.startsWith("0")) toDigits = `91${toDigits.slice(1)}`;
          if (toDigits.length < 11) return;

          const holdNote = hold.fallback_pay_at_clinic
            ? "Held for 15 minutes (auto-confirms as Pay at Clinic if not paid online)."
            : "Held for 15 minutes — complete payment online to confirm your slot.";

          const tplRes = await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${creds.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: toDigits,
              type: "template",
              template: {
                name: "omnirelay_payment_options",
                language: { code: "en" },
                components: [
                  {
                    type: "body",
                    parameters: [
                      { type: "text", text: patient_name },
                      { type: "text", text: doctorName.replace(/^Dr\.?\s+/i, "") },
                      { type: "text", text: clinicName },
                      { type: "text", text: `${readableDate} at ${readableTime}` },
                      { type: "text", text: feeRupees },
                      { type: "text", text: holdNote },
                    ],
                  },
                ],
              },
            }),
          });
          if (!tplRes.ok) {
            const payUrl = `${siteBase}/booking/pay/${encodeURIComponent(String(hold.booking_reference))}?token=${encodeURIComponent(String(hold.manage_token || ""))}`;
            await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${creds.accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: toDigits,
                type: "text",
                text: {
                  body: `Hi ${patient_name}, Maya reserved your slot with Dr. ${doctorName} at ${clinicName} for ${readableDate} at ${readableTime} (${feeRupees}).\nPay Online: ${payUrl}\nOr reply "Pay at Clinic" to lock it immediately.`,
                },
              }),
            });
          }
        } catch {
          // Non-blocking WhatsApp payment options dispatch
        }
      })();
    }

    const confirmationSpeech = hold.requires_payment_choice
      ? `Thank you ${patient_name}! I have reserved your slot with Dr. ${doctorName} for ${readableDate} at ${readableTime} for 15 minutes and sent payment options to your WhatsApp. Choose Pay Online or Pay at Clinic there — your booking confirmation and Care Pass link will arrive right away.`
      : `Thank you ${patient_name}! Your Pay at Clinic appointment with Dr. ${doctorName} is confirmed for ${readableDate} at ${readableTime}. Your confirmation and Care Pass link have been sent to your WhatsApp.`;

    return NextResponse.json({
      success: true,
      appointment,
      booking_reference: hold.booking_reference,
      manage_token: hold.manage_token,
      requires_payment_choice: Boolean(hold.requires_payment_choice),
      confirmation_speech: confirmationSpeech,
      doctor_name: doctorName,
      date: readableDate,
      time: readableTime,
    }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
