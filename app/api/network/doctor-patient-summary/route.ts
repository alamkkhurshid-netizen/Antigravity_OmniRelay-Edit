import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const rawPhone = searchParams.get("phone") || "";
  const digits = rawPhone.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (!last10 || last10.length < 10) {
    return NextResponse.json({ error: "Valid patient phone number is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id, full_name, doc_code")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!myDoc) {
    return NextResponse.json({ error: "Doctor profile required." }, { status: 403 });
  }

  // Verify doctor actually has an appointment, thread, or attributed report for this patient
  const [{ data: linkRows }, { data: apptMatch }, { data: convMatch }] = await Promise.all([
    admin
      .from("doctor_clinic_links")
      .select("organization_id")
      .eq("doctor_id", myDoc.id)
      .eq("status", "active"),
    admin
      .from("appointments")
      .select("id, organization_id, patient_id")
      .eq("network_doctor_id", myDoc.id)
      .ilike("customer_phone", `%${last10}`)
      .limit(1)
      .maybeSingle(),
    admin
      .from("conversations")
      .select("id, organization_id")
      .eq("network_doctor_id", myDoc.id)
      .ilike("contact_address", `%${last10}`)
      .limit(1)
      .maybeSingle(),
  ]);

  const linkedOrgIds = (linkRows ?? []).map((r: any) => String(r.organization_id));
  if (!apptMatch && !convMatch) {
    // Check attributed patient_documents fallback
    const { data: profs } =
      linkedOrgIds.length > 0
        ? await admin
            .from("patient_profiles")
            .select("id, organization_id")
            .in("organization_id", linkedOrgIds)
            .ilike("phone", `%${last10}`)
            .limit(10)
        : { data: [] as any[] };
    const pids = (profs ?? []).map((p: any) => String(p.id));
    let docAccess = false;
    if (pids.length > 0) {
      const { data: docMatch } = await admin
        .from("patient_documents")
        .select("id")
        .in("patient_id", pids)
        .eq("network_doctor_id", myDoc.id)
        .limit(1)
        .maybeSingle();
      docAccess = Boolean(docMatch);
    }
    if (!docAccess) {
      return NextResponse.json({ error: "Patient is not mapped to your chambers." }, { status: 403 });
    }
  }

  const [{ data: account }, { data: profiles }] = await Promise.all([
    admin
      .from("patient_accounts")
      .select("id, pat_code, full_name, phone_e164, age, gender, email, pin_code")
      .ilike("phone_e164", `%${last10}`)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    linkedOrgIds.length > 0
      ? admin
          .from("patient_profiles")
          .select("id, organization_id, full_name, age, health_concern, patient_summary, locality, pincode")
          .in("organization_id", linkedOrgIds)
          .ilike("phone", `%${last10}`)
          .order("last_seen_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const patientIds = (profiles ?? []).map((p: any) => String(p.id));
  const cleanDocName = String(myDoc.full_name || "").replace(/^Dr\.\s*/i, "").trim();

  const [vitalsRes, habitsRes, medsRes, manualRes, familyRes, docsRes, rxRes] = await Promise.all([
    account?.id
      ? admin
          .from("patient_vitals_logs")
          .select("bp_systolic, bp_diastolic, blood_sugar_mg_dl, weight_kg, recorded_at")
          .eq("account_id", account.id)
          .order("recorded_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] as any[] }),
    account?.id
      ? admin
          .from("patient_habit_logs")
          .select("habit_score, streak_count, water_glasses, alarm_time, log_date")
          .eq("account_id", account.id)
          .order("log_date", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null as any }),
    account?.id
      ? admin
          .from("medicine_reminders")
          .select("medicine_name, dosage, schedule_times")
          .eq("account_id", account.id)
          .eq("active", true)
          .limit(12)
      : Promise.resolve({ data: [] as any[] }),
    account?.id
      ? admin
          .from("patient_manual_appointments")
          .select("id, clinic_name, doctor_name, department, starts_at")
          .eq("account_id", account.id)
          .order("starts_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as any[] }),
    account?.id
      ? admin
          .from("patient_family_members")
          .select("id, full_name, relation, age, gender")
          .eq("account_id", account.id)
          .order("created_at", { ascending: true })
          .limit(8)
      : Promise.resolve({ data: [] as any[] }),
    patientIds.length > 0
      ? admin
          .from("patient_documents")
          .select("id, title, document_type, storage_bucket, storage_path, file_url, doctor_remark, created_at")
          .in("patient_id", patientIds)
          .or(
            cleanDocName
              ? `network_doctor_id.eq.${myDoc.id},doctor_name.ilike.%${cleanDocName}%`
              : `network_doctor_id.eq.${myDoc.id}`
          )
          .order("created_at", { ascending: false })
          .limit(12)
      : Promise.resolve({ data: [] as any[] }),
    patientIds.length > 0
      ? admin
          .from("prescriptions")
          .select("id, prescription_number, diagnosis, issued_at, items:prescription_items(id)")
          .in("patient_id", patientIds)
          .order("issued_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const docsWithUrls = await Promise.all(
    (docsRes.data ?? []).map(async (d: any) => {
      let url = d.file_url || null;
      if (d.storage_path) {
        const { data: signed } = await admin.storage
          .from(d.storage_bucket || "clinical-documents")
          .createSignedUrl(String(d.storage_path), 3600);
        if (signed?.signedUrl) url = signed.signedUrl;
      }
      return {
        id: d.id,
        title: d.title,
        document_type: d.document_type,
        file_url: url,
        doctor_remark: d.doctor_remark ?? null,
        created_at: d.created_at,
      };
    })
  );

  const primaryProfile = (profiles ?? [])[0] as any;
  const vitals = vitalsRes.data ?? [];
  const v0 = vitals[0] as any;
  const habit = habitsRes.data as any;

  return NextResponse.json({
    summary: {
      pat_code: account?.pat_code ?? null,
      full_name: account?.full_name || primaryProfile?.full_name || "Patient",
      phone: account?.phone_e164 || rawPhone,
      age: account?.age ?? primaryProfile?.age ?? null,
      gender: account?.gender ?? null,
      pin_code: account?.pin_code ?? primaryProfile?.pincode ?? null,
      health_concern: primaryProfile?.health_concern ?? null,
      patient_summary: primaryProfile?.patient_summary ?? null,
      latest_bp: v0?.bp_systolic ? `${v0.bp_systolic}/${v0.bp_diastolic ?? 80}` : null,
      latest_sugar: v0?.blood_sugar_mg_dl ?? null,
      latest_weight: v0?.weight_kg != null ? Number(v0.weight_kg) : null,
      vitals_recorded_at: v0?.recorded_at ?? null,
      recent_vitals: vitals,
      habit_score: habit?.habit_score ?? null,
      streak_count: habit?.streak_count ?? null,
      water_glasses: habit?.water_glasses ?? null,
      alarm_time: habit?.alarm_time ?? null,
      active_medicines: medsRes.data ?? [],
      manual_visits: manualRes.data ?? [],
      family_members: familyRes.data ?? [],
      documents: docsWithUrls,
      prescriptions: rxRes.data ?? [],
    },
  });
}
