import { NextResponse } from "next/server";
import crypto from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";
import { google } from "googleapis";
import ical from "ical-generator";
import { renderBookingConfirmationEmail, resolveEmailSender, sendEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const configuredSecret = process.env.SUPABASE_WEBHOOK_SECRET;
    if (!configuredSecret || configuredSecret === "123456" || configuredSecret.length < 16) {
      return NextResponse.json({ error: "Server webhook secret not configured" }, { status: 500 });
    }
    const incomingSecret = request.headers.get("x-webhook-secret") || "";
    const inBuf = Buffer.from(incomingSecret);
    const expBuf = Buffer.from(configuredSecret);
    if (!incomingSecret || inBuf.length !== expBuf.length || !crypto.timingSafeEqual(inBuf, expBuf)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = await request.json();
    const rawRecord = payload.record;
    if (!rawRecord || typeof rawRecord.id !== "string" || !UUID_RE.test(rawRecord.id)) {
      return NextResponse.json({ ok: true, message: "Ignored: missing valid appointment id" });
    }

    const admin = createAdminClient();

    // Always read authoritative appointment state directly from DB
    const { data: appointmentDetails } = await admin
      .from("appointments")
      .select(`
        id, organization_id, resource_id, status, starts_at, ends_at,
        customer_name, customer_phone, customer_email, notes, booking_reference,
        resource:booking_resources(name),
        service:organization_services(name),
        location:business_locations(name),
        organization:organizations(name, extra)
      `)
      .eq("id", rawRecord.id)
      .maybeSingle();

    const record = appointmentDetails as any;
    if (!record || record.status !== "confirmed" || !record.starts_at) {
      return NextResponse.json({ ok: true, message: "Ignored: not confirmed or no start time" });
    }

    if (payload.type === "UPDATE" && payload.old_record && payload.old_record.status === "confirmed" && payload.old_record.starts_at === record.starts_at) {
      return NextResponse.json({ ok: true, message: "Ignored: no change to schedule" });
    }

    const details = record;
    const doctorName = details?.resource?.name || "Doctor";
    const serviceName = details?.service?.name || "Consultation";
    const clinicName = details?.location?.name || details?.organization?.name || "Synthycon Clinic";

    const startTime = new Date(record.starts_at);
    const endTime = record.ends_at ? new Date(record.ends_at) : new Date(startTime.getTime() + 30 * 60000); // default 30m

    const results = { patientSync: false, doctorSync: false, googleEventId: null as string | null };

    // --- 1. PATIENT SYNC (.ics via email) ---
    if (record.customer_email) {
      const cal = ical({ name: `${clinicName} Appointments` });
      cal.createEvent({
        start: startTime,
        end: endTime,
        summary: `Appointment with ${doctorName}`,
        description: `Service: ${serviceName}\nClinic: ${clinicName}`,
        location: clinicName,
        url: `${process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com"}/manage`,
      });

      const icsString = cal.toString();
      const rendered = renderBookingConfirmationEmail({
        vertical: (details?.organization?.vertical as any) || "healthcare",
        orgName: clinicName,
        customerName: record.customer_name || "Patient",
        providerName: doctorName,
        serviceName,
        dateTimeLabel: startTime.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        bookingReference: record.booking_reference || undefined,
        manageUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com"}/manage`,
        hasIcsAttachment: true,
      });

      const sender = resolveEmailSender({
        orgName: details?.organization?.name || clinicName,
        orgExtra: details?.organization?.extra || null,
      });

      const emailRes = await sendEmail({
        from: sender.from,
        replyTo: sender.replyTo,
        to: record.customer_email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        organizationId: record.organization_id,
        vertical: (details?.organization?.vertical as any) || "healthcare",
        templateId: "booking_confirmation",
        attachments: [
          {
            filename: "invite.ics",
            content: icsString,
            encoding: "utf8",
          },
        ],
      });
      results.patientSync = emailRes.success && !emailRes.simulated;
    }

    // --- 2. DOCTOR SYNC (Google Calendar) ---
    if (record.resource_id && record.organization_id) {
      const { data: connection } = await admin
        .from("google_calendar_connections")
        .select("access_token, refresh_token")
        .eq("organization_id", record.organization_id)
        .eq("resource_id", record.resource_id)
        .single();

      if (connection && connection.access_token) {
        try {
          const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            `${process.env.NEXT_PUBLIC_APP_URL || 'https://care.synthycon.com'}/api/auth/google-calendar/callback`
          );

          oauth2Client.setCredentials({
            access_token: connection.access_token,
            refresh_token: connection.refresh_token,
          });

          const calendar = google.calendar({ version: "v3", auth: oauth2Client });

          const response = await calendar.events.insert({
            calendarId: "primary",
            requestBody: {
              summary: `[OMNI] ${serviceName} - ${record.customer_name || 'Patient'}`,
              description: `Patient Phone: ${record.customer_phone || 'N/A'}\nPatient Email: ${record.customer_email || 'N/A'}\nNotes: ${record.notes || 'None'}\n\nManaged by Synthycon`,
              start: { dateTime: startTime.toISOString() },
              end: { dateTime: endTime.toISOString() },
            }
          });
          
          results.doctorSync = true;
          // You could optionally save the response.data.id back to the appointment here
          if (response.data.id) {
            results.googleEventId = response.data.id;
          }
        } catch (err) {
          console.error("Failed to insert into Google Calendar", err);
        }
      }
    }

    return NextResponse.json({ ok: true, results });

  } catch (error) {
    console.error("Calendar sync webhook error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
