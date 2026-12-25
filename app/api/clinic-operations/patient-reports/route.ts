import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireClinicMember } from "@/lib/workspace";
import { supabaseUrl } from "@/lib/supabase/config";
import { UUID_RE } from "@/lib/patient/security";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";

export const dynamic = "force-dynamic";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET() {
  const gate = await requireClinicMember("member");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const { supabase, organization } = gate;

  const db = adminClient() ?? supabase;
  let docsQuery = await db
    .from("patient_documents")
    .select(
      "id, patient_id, document_type, title, file_url, storage_bucket, storage_path, mime_type, file_size_bytes, uploaded_by_patient, doctor_name, doctor_remark, reviewed_by, reviewed_at, ocr_status, parsed_summary, abnormal_count, critical_flag, created_at"
    )
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (docsQuery.error && /column|schema cache/i.test(docsQuery.error.message || "")) {
    docsQuery = await db
      .from("patient_documents")
      .select(
        "id, patient_id, document_type, title, file_url, storage_bucket, storage_path, mime_type, file_size_bytes, uploaded_by_patient, doctor_remark, reviewed_by, reviewed_at, created_at"
      )
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(50) as typeof docsQuery;
  }

  const [patientsRes, msgsRes] = await Promise.all([
    db
      .from("patient_profiles")
      .select("id, full_name, phone")
      .eq("organization_id", organization.id)
      .limit(200),
    db
      .from("patient_doctor_messages")
      .select("id, patient_id, document_id, doctor_name, message, created_at")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const patientMap: Record<string, { full_name: string; phone: string }> = {};
  for (const p of patientsRes.data ?? []) {
    patientMap[String(p.id)] = {
      full_name: String(p.full_name ?? "Patient"),
      phone: String(p.phone ?? ""),
    };
  }

  const reports = await Promise.all(
    (docsQuery.data ?? []).map(async (doc: any) => {
      const p = patientMap[String(doc.patient_id)] ?? { full_name: "Patient", phone: "" };
      const signedUrl = doc.storage_path
        ? await signClinicalObjectUrl({
            supabaseOrAdmin: db,
            storageBucket: doc.storage_bucket,
            storagePath: doc.storage_path,
            expiresInSeconds: 900,
          })
        : null;
      return {
        ...doc,
        file_url: signedUrl,
        patient_name: p.full_name,
        patient_phone: p.phone,
      };
    })
  );

  const messages = (msgsRes.data ?? []).map((m) => {
    const p = patientMap[String(m.patient_id)] ?? { full_name: "Patient", phone: "" };
    return {
      ...m,
      patient_name: p.full_name,
    };
  });

  return NextResponse.json({
    reports,
    messages,
    patients: patientsRes.data ?? [],
  });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const { supabase, organization, user } = gate;

  const db = adminClient() ?? supabase;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const cleanUserLabel = user.email?.split("@")[0] ?? "Attending Doctor";
  const requestedDoc = String(body.doctor_name ?? "").trim().replace(/^(?:dr\.?\s+)+/i, "").trim();
  const doctorName = requestedDoc ? `Dr. ${requestedDoc}` : cleanUserLabel;

  if (action === "review_report") {
    const documentId = String(body.document_id ?? "").trim();
    const remark = String(body.doctor_remark ?? "").trim().slice(0, 1500);
    const pushMessage = Boolean(body.push_message ?? true);
    if (!UUID_RE.test(documentId) || !remark) {
      return NextResponse.json({ error: "Valid Document ID and doctor remark are required." }, { status: 400 });
    }

    const { data: updated, error } = await db
      .from("patient_documents")
      .update({
        doctor_remark: remark,
        reviewed_by: doctorName,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", documentId)
      .eq("organization_id", organization.id)
      .select("*")
      .single();

    if (error || !updated) {
      return NextResponse.json({ error: error?.message ?? "Report not found." }, { status: 404 });
    }

    if (pushMessage && updated.patient_id) {
      await db.from("patient_doctor_messages").insert({
        organization_id: organization.id,
        patient_id: updated.patient_id,
        document_id: updated.id,
        doctor_name: doctorName,
        message: `Report "${updated.title}": ${remark}`,
      });
    }

    return NextResponse.json({ ok: true, report: updated });
  }

  if (action === "push_message") {
    const patientId = String(body.patient_id ?? "").trim();
    const message = String(body.message ?? "").trim().slice(0, 1500);
    const documentId = body.document_id ? String(body.document_id).trim() : null;
    if (!UUID_RE.test(patientId) || !message) {
      return NextResponse.json({ error: "Valid patient and message are required." }, { status: 400 });
    }

    const { data: ownedPatient } = await db
      .from("patient_profiles")
      .select("id")
      .eq("id", patientId)
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (!ownedPatient) {
      return NextResponse.json({ error: "Patient does not belong to this clinic." }, { status: 404 });
    }

    if (documentId) {
      if (!UUID_RE.test(documentId)) {
        return NextResponse.json({ error: "Invalid document_id." }, { status: 400 });
      }
      const { data: ownedDoc } = await db
        .from("patient_documents")
        .select("id, patient_id")
        .eq("id", documentId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (!ownedDoc || String(ownedDoc.patient_id) !== patientId) {
        return NextResponse.json({ error: "Document does not belong to this patient/clinic." }, { status: 404 });
      }
    }

    const { data: msg, error } = await db
      .from("patient_doctor_messages")
      .insert({
        organization_id: organization.id,
        patient_id: patientId,
        document_id: documentId,
        doctor_name: doctorName,
        message,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ok: true, message: msg });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
