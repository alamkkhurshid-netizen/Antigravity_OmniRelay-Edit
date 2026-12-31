import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { supabase, organization, user } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }

  const url = new URL(request.url);
  const appointmentId = (url.searchParams.get("appointmentId") || "").trim();
  if (!appointmentId) {
    return NextResponse.json({ error: "appointmentId is required." }, { status: 400 });
  }

  const { data: appt, error: apptErr } = await supabase
    .from("appointments")
    .select("id,patient_id,customer_name,customer_phone,starts_at,status,resource:booking_resources(name)")
    .eq("id", appointmentId)
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (apptErr || !appt) {
    return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
  }

  const admin = process.env.SUPABASE_SECRET_KEY ? createAdminClient() : null;
  const db = admin ?? supabase;

  let patientId = appt.patient_id as string | null;
  if (!patientId) {
    try {
      await db.rpc("sync_patient_from_appointment", { p_appointment_id: appointmentId });
      const { data: refreshed } = await db
        .from("appointments")
        .select("patient_id")
        .eq("id", appointmentId)
        .maybeSingle();
      patientId = (refreshed?.patient_id as string | null) ?? null;
    } catch {
      // Fallback: match by phone last 10 digits
    }
  }

  if (!patientId && appt.customer_phone) {
    const digits = String(appt.customer_phone).replace(/\D/g, "").slice(-10);
    if (digits) {
      const { data: byPhone } = await db
        .from("patient_profiles")
        .select("id")
        .eq("organization_id", organization.id)
        .ilike("phone", `%${digits}`)
        .limit(1)
        .maybeSingle();
      patientId = (byPhone?.id as string | null) ?? null;
    }
  }

  if (!patientId) {
    return NextResponse.json({ error: "Patient profile could not be resolved for this appointment." }, { status: 404 });
  }

  const [
    { data: patientRow },
    { data: appointments },
    encQuery,
    { data: prescriptions },
    docsQuery,
    { data: consentEvents },
    { data: tasks },
    { data: carePlans },
    { data: carePlanReminders },
    { data: staff },
    { data: guardianLinks },
    { data: doctors },
    { data: locations },
    { data: actor },
  ] = await Promise.all([
    db
      .from("patient_profiles")
      .select("id,full_name,phone,email,age,date_of_birth,primary_contact_phone,identity_status,health_concern,locality,pincode,patient_summary,care_communications_consent,marketing_consent,first_seen_at,last_seen_at,avatar_storage_path,avatar_updated_at")
      .eq("id", patientId)
      .eq("organization_id", organization.id)
      .maybeSingle(),
    db
      .from("appointments")
      .select("id,patient_id,starts_at,status,source,notes,health_concern,patient_summary,location:business_locations(name),service:organization_services(name),resource:booking_resources(name)")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("starts_at", { ascending: false })
      .limit(50),
    db
      .from("patient_encounters")
      .select("id,patient_id,appointment_id,encounter_type,occurred_at,diagnosis,clinical_note,treatment_plan,follow_up_at,follow_up_status,created_at,mom_summary,transcript_text,transcript_duration_sec,share_mom_with_patient")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("occurred_at", { ascending: false })
      .limit(50),
    db
      .from("prescriptions")
      .select("id,patient_id,encounter_id,appointment_id,prescription_number,issued_at,status,diagnosis,advice,tests_requested,follow_up_at,version,items:prescription_items(id,prescription_id,medicine_name,dosage,frequency,duration,instructions,sort_order)")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("issued_at", { ascending: false })
      .limit(50),
    db
      .from("patient_documents")
      .select("id,patient_id,encounter_id,appointment_id,document_type,title,mime_type,file_size_bytes,doctor_name,doctor_remark,reviewed_by,reviewed_at,ocr_status,parsed_summary,abnormal_count,critical_flag,created_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("patient_consent_events")
      .select("id,patient_id,consent_type,previous_status,new_status,source,captured_at,note")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("captured_at", { ascending: false })
      .limit(50),
    db
      .from("patient_care_tasks")
      .select("id,patient_id,encounter_id,appointment_id,care_plan_id,task_type,title,details,due_at,priority,status,assigned_to,created_by,completed_by,completed_at,created_at,updated_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("patient_care_plans")
      .select("id,patient_id,encounter_id,plan_type,title,goal,instructions,status,starts_on,target_date,next_review_at,assigned_to,created_by,completed_by,completed_at,created_at,updated_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(50),
    db
      .from("care_reminders")
      .select("id,patient_id,care_plan_id,status,next_run_at,last_run_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .not("care_plan_id", "is", null)
      .limit(50),
    db
      .from("agents")
      .select("user_id,name,extra")
      .eq("organization_id", organization.id)
      .eq("ai", false)
      .not("user_id", "is", null)
      .limit(100),
    db
      .from("patient_guardian_links")
      .select("id,patient_id,guardian_name,guardian_phone,relationship,verification_status,verified_at,created_at,updated_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: true })
      .limit(20),
    db
      .from("booking_resources")
      .select("id,name,provider_profiles(specialization)")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name")
      .limit(100),
    db
      .from("business_locations")
      .select("id,name")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name")
      .limit(100),
    db
      .from("agents")
      .select("extra")
      .eq("organization_id", organization.id)
      .eq("user_id", user.id)
      .eq("ai", false)
      .maybeSingle(),
  ]);

  if (!patientRow) {
    return NextResponse.json({ error: "Patient profile not found." }, { status: 404 });
  }

  let avatarUrl: string | null = null;
  if (patientRow.avatar_storage_path) {
    const { data: signed } = await db.storage
      .from("patient-avatars")
      .createSignedUrl(patientRow.avatar_storage_path, 3600)
      .catch(() => ({ data: null }));
    avatarUrl = signed?.signedUrl ?? null;
  }

  const doctorRows = (doctors ?? []).map((doc) => {
    const raw = (doc as { provider_profiles?: { specialization?: string | null } | Array<{ specialization?: string | null }> | null }).provider_profiles;
    const spec = Array.isArray(raw) ? raw[0]?.specialization : raw?.specialization;
    return { id: doc.id, name: doc.name, specialization: spec ?? null };
  });
  const locationRows = (locations ?? []).map((loc) => ({ id: loc.id, name: loc.name }));
  const accessRole = String(actor?.extra?.role ?? "member");

  return NextResponse.json(
    {
      patients: [{ ...patientRow, avatar_url: avatarUrl }],
      appointments: appointments ?? [],
      encounters: encQuery.data ?? [],
      prescriptions: prescriptions ?? [],
      documents: docsQuery.data ?? [],
      consentEvents: consentEvents ?? [],
      tasks: tasks ?? [],
      carePlans: carePlans ?? [],
      carePlanReminders: carePlanReminders ?? [],
      staff: staff ?? [],
      guardianLinks: guardianLinks ?? [],
      doctors: doctorRows,
      locations: locationRows,
      carePassSummaries: [],
      canManageFamily: accessRole === "owner" || accessRole === "admin",
      nowIso: new Date().toISOString(),
      initialDoctorName:
        Array.isArray(appt.resource) ? appt.resource[0]?.name ?? "" : (appt.resource as { name?: string } | null)?.name ?? "",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
