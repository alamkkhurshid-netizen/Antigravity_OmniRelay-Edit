import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await requireClinicMember("member");
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    const { organization } = auth;

    const ent = await checkFeatureEntitlement(organization.id, "care_pass");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Care Pass invites require Clinic Core or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402, headers: NO_STORE_HEADERS }
      );
    }

    const payload = (await request.json().catch(() => ({}))) as {
      patientId?: string;
      appointmentId?: string;
      phone?: string;
      patientName?: string;
      doctorName?: string;
      rxNumber?: string;
      medicinesSummary?: string;
      customMessage?: string;
    };

    let rawPhone = payload.phone?.trim() || "";
    const appointmentId = payload.appointmentId?.trim() || "";
    const patientId = payload.patientId?.trim() || "";
    let patientName = payload.patientName?.trim().slice(0, 120) || "";
    let doctorName = payload.doctorName?.trim().slice(0, 120) || "";

    const admin = createAdminClient();

    if (patientId && UUID_RE.test(patientId)) {
      const { data: patient } = await admin
        .from("patient_profiles")
        .select("full_name, phone, primary_contact_phone")
        .eq("id", patientId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (!patient) {
        return NextResponse.json({ error: "Patient profile not found in your clinic." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      const dbPhone = patient.phone || patient.primary_contact_phone || "";
      if (dbPhone) rawPhone = dbPhone;
      if (patient.full_name) patientName = patient.full_name;
    }

    if (appointmentId && UUID_RE.test(appointmentId)) {
      const { data: appt } = await admin
        .from("appointments")
        .select("customer_name, customer_phone, resource:booking_resources(name)")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (!appt) {
        return NextResponse.json({ error: "Appointment not found in your clinic." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (appt.customer_phone) rawPhone = appt.customer_phone;
      if (appt.customer_name) patientName = appt.customer_name;
      const resObj = Array.isArray((appt as any).resource) ? (appt as any).resource[0] : (appt as any).resource;
      if (!doctorName && resObj?.name) doctorName = String(resObj.name);
    }

    if (!rawPhone) {
      return NextResponse.json({ error: "Patient phone number is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const trustedSiteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com";
    const result = await dispatchPatientVaultWhatsapp({
      admin,
      organizationId: organization.id,
      organizationName: organization.name || "Synthycon Clinic",
      patientName,
      rawPhone,
      doctorName,
      siteUrlFallback: trustedSiteUrl,
      rxNumber: payload.rxNumber?.slice(0, 40),
      medicinesSummary: payload.medicinesSummary?.slice(0, 600),
      customMessage: payload.customMessage?.slice(0, 400),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.errorDetail || "Failed to send portal link." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        deliveryStatus: result.deliveryStatus,
        deliveryMode: result.deliveryMode,
        errorDetail: result.errorDetail ?? null,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json({ error: "Failed to dispatch portal link" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
