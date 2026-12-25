import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id, full_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!myDoc) return NextResponse.json({ reports: [] });

  const { data: links } = await admin
    .from("doctor_clinic_links")
    .select("organization_id, org:organizations(id, name)")
    .eq("doctor_id", myDoc.id)
    .eq("status", "active");

  const orgNameMap = new Map<string, string>();
  const linkedOrgIds: string[] = [];
  for (const l of (links ?? []) as any[]) {
    const oid = String(l.organization_id);
    const org = Array.isArray(l.org) ? l.org[0] : l.org;
    linkedOrgIds.push(oid);
    orgNameMap.set(oid, String(org?.name ?? "Clinic"));
  }
  if (linkedOrgIds.length === 0) return NextResponse.json({ reports: [] });

  let docsRes = await admin
    .from("patient_documents")
    .select("id, organization_id, patient_id, document_type, title, storage_bucket, storage_path, doctor_name, network_doctor_id, doctor_remark, reviewed_by, reviewed_at, ocr_status, parsed_summary, abnormal_count, critical_flag, created_at")
    .in("organization_id", linkedOrgIds)
    .eq("network_doctor_id", myDoc.id)
    .order("created_at", { ascending: false })
    .limit(40);

  if (docsRes.error && /column|schema cache/i.test(docsRes.error.message || "")) {
    docsRes = (await admin
      .from("patient_documents")
      .select("id, organization_id, patient_id, document_type, title, storage_bucket, storage_path, doctor_name, network_doctor_id, doctor_remark, reviewed_by, reviewed_at, created_at")
      .in("organization_id", linkedOrgIds)
      .eq("network_doctor_id", myDoc.id)
      .order("created_at", { ascending: false })
      .limit(40)) as typeof docsRes;
  }

  if (docsRes.error) {
    return NextResponse.json({ error: docsRes.error.message }, { status: 500 });
  }

  const docs = docsRes.data ?? [];
  const patientIds = Array.from(new Set(docs.map((d: any) => String(d.patient_id)).filter(Boolean)));
  const patientMap = new Map<string, { full_name: string; phone: string }>();

  if (patientIds.length > 0) {
    const { data: profs } = await admin
      .from("patient_profiles")
      .select("id, full_name, phone")
      .in("id", patientIds);
    for (const p of profs ?? []) {
      patientMap.set(String(p.id), { full_name: String(p.full_name ?? "Patient"), phone: String(p.phone ?? "") });
    }
  }

  // Enrich latest Care Pass vitals by normalized phone
  const phoneLast10List = Array.from(
    new Set(
      Array.from(patientMap.values())
        .map((p) => p.phone.replace(/\D/g, "").slice(-10))
        .filter((d) => /^\d{10}$/.test(d))
    )
  );
  const vitalsByLast10 = new Map<string, { bp?: string; sugar?: number | null; weight?: number | null }>();
  if (phoneLast10List.length > 0) {
    const orPhones = phoneLast10List.slice(0, 40).map((d) => `phone_e164.ilike.%${d}`).join(",");
    const { data: accts } = await admin.from("patient_accounts").select("id, phone_e164").or(orPhones);
    const acctIds = (accts ?? []).map((a: any) => String(a.id));
    if (acctIds.length > 0) {
      const { data: vlogs } = await admin
        .from("patient_vitals_logs")
        .select("account_id, bp_systolic, bp_diastolic, blood_sugar_mg_dl, weight_kg, recorded_at")
        .in("account_id", acctIds)
        .order("recorded_at", { ascending: false })
        .limit(100);
      const acctPhone = new Map<string, string>(
        (accts ?? []).map((a: any) => [String(a.id), String(a.phone_e164 || "").replace(/\D/g, "").slice(-10)])
      );
      for (const v of vlogs ?? []) {
        const l10 = acctPhone.get(String(v.account_id));
        if (l10 && !vitalsByLast10.has(l10)) {
          vitalsByLast10.set(l10, {
            bp: v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic ?? 80}` : undefined,
            sugar: v.blood_sugar_mg_dl ?? null,
            weight: v.weight_kg != null ? Number(v.weight_kg) : null,
          });
        }
      }
    }
  }

  const reports = await Promise.all(
    docs.map(async (d: any) => {
      const p = patientMap.get(String(d.patient_id)) ?? { full_name: "Patient", phone: "" };
      const l10 = p.phone.replace(/\D/g, "").slice(-10);
      const signedUrl = await signClinicalObjectUrl({
        supabaseOrAdmin: admin,
        storageBucket: d.storage_bucket,
        storagePath: d.storage_path,
        expiresInSeconds: 900,
      });
      return {
        id: d.id,
        organization_id: d.organization_id,
        clinic_name: orgNameMap.get(String(d.organization_id)) || "Clinic",
        patient_name: p.full_name,
        patient_phone: p.phone,
        title: d.title,
        document_type: d.document_type,
        file_url: signedUrl,
        doctor_remark: d.doctor_remark ?? null,
        reviewed_by: d.reviewed_by ?? null,
        reviewed_at: d.reviewed_at ?? null,
        ocr_status: d.ocr_status ?? "none",
        parsed_summary: d.parsed_summary ?? null,
        abnormal_count: d.abnormal_count ?? 0,
        critical_flag: Boolean(d.critical_flag),
        latest_vitals: l10 ? vitalsByLast10.get(l10) ?? null : null,
        created_at: d.created_at,
      };
    })
  );

  return NextResponse.json({ reports });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id, full_name")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!myDoc) return NextResponse.json({ error: "Doctor profile required." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { document_id?: string; doctor_remark?: string };
  const docId = String(body.document_id ?? "").trim();
  const remark = String(body.doctor_remark ?? "").trim().slice(0, 1500);
  if (!UUID_RE.test(docId) || !remark) {
    return NextResponse.json({ error: "Valid Document ID and remark are required." }, { status: 400 });
  }

  const { data: links } = await admin
    .from("doctor_clinic_links")
    .select("organization_id")
    .eq("doctor_id", myDoc.id)
    .eq("status", "active");
  const allowedOrgIds = new Set((links ?? []).map((l: any) => String(l.organization_id)));

  const { data: existingDoc } = await admin
    .from("patient_documents")
    .select("id, organization_id, patient_id, title, network_doctor_id")
    .eq("id", docId)
    .maybeSingle();

  if (
    !existingDoc ||
    !allowedOrgIds.has(String(existingDoc.organization_id)) ||
    existingDoc.network_doctor_id !== myDoc.id
  ) {
    return NextResponse.json({ error: "Report is not attributed to you in an active chamber." }, { status: 403 });
  }

  const cleanDocName = String(myDoc.full_name || "Doctor").replace(/^(?:dr\.?\s+)+/i, "").trim() || "Doctor";
  const drDisplay = `Dr. ${cleanDocName}`;
  const { data: updated, error } = await admin
    .from("patient_documents")
    .update({
      doctor_remark: remark,
      reviewed_by: drDisplay,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", docId)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || "Could not save remark." }, { status: 409 });
  }

  if (existingDoc.patient_id) {
    await admin.from("patient_doctor_messages").insert({
      organization_id: existingDoc.organization_id,
      patient_id: existingDoc.patient_id,
      document_id: existingDoc.id,
      doctor_name: drDisplay,
      message: `Report "${existingDoc.title}": ${remark}`,
    });
  }

  return NextResponse.json({ ok: true, report: updated });
}
