import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import {
  notifyUnbookedCustomersOnReleasedSlot,
  processBookingRefundForAppointment,
} from "@/lib/billing/cashfree-refunds";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";

export async function POST(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    organizationId?: string;
    appointmentId?: string;
  };

  if (!body.organizationId || !body.appointmentId) {
    return NextResponse.json({ error: "organizationId and appointmentId required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const [refund, recovery, emailRes] = await Promise.all([
    processBookingRefundForAppointment(admin, body.appointmentId),
    notifyUnbookedCustomersOnReleasedSlot(admin, {
      organizationId: body.organizationId,
      appointmentId: body.appointmentId,
    }),
    notifyStaffAndDoctorBookingEmail(admin, {
      organizationId: body.organizationId,
      appointmentId: body.appointmentId,
      action: "cancelled",
    }),
  ]);

  return NextResponse.json({ ok: true, refund, recovery, emailSent: emailRes.sent });
}
