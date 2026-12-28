import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";

export async function POST(request: Request) {
  const { organization, user } = await getWorkspace();
  if (!user || !organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    appointmentId?: string;
    action?: "confirmed" | "cancelled" | "rescheduled";
    reason?: string;
  };

  if (!body.appointmentId) {
    return NextResponse.json({ error: "appointmentId required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const result = await notifyStaffAndDoctorBookingEmail(admin, {
    organizationId: organization.id,
    appointmentId: body.appointmentId,
    action: body.action || "confirmed",
    reason: body.reason,
  });

  return NextResponse.json({ ok: true, ...result });
}
