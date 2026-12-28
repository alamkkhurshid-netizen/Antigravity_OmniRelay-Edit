import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";
import { verifyInternalEdgeRequest } from "@/lib/email/internal-auth";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    organizationId?: string;
    appointmentId?: string;
    action?: "confirmed" | "cancelled" | "rescheduled";
    reason?: string;
  };

  if (!body.appointmentId) {
    return NextResponse.json({ error: "appointmentId required" }, { status: 400 });
  }

  let orgId = body.organizationId;
  const isEdgeSigned = verifyInternalEdgeRequest(request, body.organizationId, body.appointmentId);

  if (!isEdgeSigned) {
    const { organization, user } = await getWorkspace();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    orgId = organization.id;
  }

  if (!orgId) {
    return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const result = await notifyStaffAndDoctorBookingEmail(admin, {
    organizationId: orgId,
    appointmentId: body.appointmentId,
    action: body.action || "confirmed",
    reason: body.reason,
  });

  return NextResponse.json({ ok: true, ...result });
}
