import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInternalEdgeRequest } from "@/lib/email/internal-auth";
import {
  notifyUnbookedCustomersOnReleasedSlot,
  processBookingRefundForAppointment,
} from "@/lib/billing/cashfree-refunds";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    organizationId?: string;
    appointmentId?: string;
  };

  if (!body.organizationId || !body.appointmentId) {
    return NextResponse.json({ error: "organizationId and appointmentId required" }, { status: 400 });
  }

  if (!verifyInternalEdgeRequest(request, body.organizationId, body.appointmentId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
