import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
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
    let patientName = payload.patientName?.trim() || "";
    let doctorName = payload.doctorName?.trim() || "";

    const admin = createAdminClient();

    if (patientId && (!rawPhone || !patientName)) {
      const { data: patient } = await admin
        .from("patient_profiles")
        .select("full_name, phone, primary_contact_phone")
        .eq("id", patientId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (patient) {
        if (!rawPhone) rawPhone = patient.phone || patient.primary_contact_phone || "";
        if (!patientName && patient.full_name) patientName = patient.full_name;
      }
    }

    if (appointmentId && (!rawPhone || !doctorName || !patientName)) {
      const { data: appt } = await admin
        .from("appointments")
        .select("customer_name, customer_phone, resource:booking_resources(name)")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (appt) {
        if (!rawPhone && appt.customer_phone) rawPhone = appt.customer_phone;
        if (!patientName && appt.customer_name) patientName = appt.customer_name;
        if (!doctorName && (appt.resource as any)?.name) doctorName = (appt.resource as any).name;
      }
    }

    if (!rawPhone) {
      return NextResponse.json({ error: "Patient phone number is required." }, { status: 400 });
    }

    const result = await dispatchPatientVaultWhatsapp({
      admin,
      organizationId: organization.id,
      organizationName: organization.name || "Synthycon Clinic",
      patientName,
      rawPhone,
      doctorName,
      siteUrlFallback: new URL(request.url).origin,
      rxNumber: payload.rxNumber,
      medicinesSummary: payload.medicinesSummary,
      customMessage: payload.customMessage,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.errorDetail || "Failed to send portal link." }, { status: 500 });
    }

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to dispatch portal link" }, { status: 500 });
  }
}
