import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { sniffMedicalFile, UUID_RE } from "@/lib/patient/security";
import { deleteClinicalObject, uploadClinicalObject } from "@/lib/storage/clinical-vault";

const allowedTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);
const allowedDocumentTypes = new Set([
  "prescription",
  "lab_report",
  "imaging",
  "referral",
  "consent",
  "other",
]);

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const { supabase, organization, user } = gate;

  const form = await request.formData();
  const file = form.get("file");
  const patientId = String(form.get("patientId") ?? "").trim();
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  const documentType = String(form.get("documentType") ?? "other").trim();
  const encounterId = String(form.get("encounterId") ?? "").trim() || null;
  const appointmentId = String(form.get("appointmentId") ?? "").trim() || null;

  if (!(file instanceof File) || !UUID_RE.test(patientId) || !title) {
    return NextResponse.json({ error: "Valid patient, title and file are required." }, { status: 400 });
  }
  if (!allowedTypes.has(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Upload a PDF, JPEG, PNG, WebP or HEIC file up to 10 MB." },
      { status: 400 },
    );
  }
  if (!allowedDocumentTypes.has(documentType)) {
    return NextResponse.json({ error: "Invalid document type." }, { status: 400 });
  }
  if (encounterId && !UUID_RE.test(encounterId)) {
    return NextResponse.json({ error: "Invalid encounterId." }, { status: 400 });
  }
  if (appointmentId && !UUID_RE.test(appointmentId)) {
    return NextResponse.json({ error: "Invalid appointmentId." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const sniffed = sniffMedicalFile(buffer, file.type);
  if (!sniffed.valid) {
    return NextResponse.json(
      { error: "File content does not match a valid PDF, JPEG, PNG, WebP or HEIC document." },
      { status: 400 },
    );
  }

  const { data: patient } = await supabase
    .from("patient_profiles")
    .select("id")
    .eq("id", patientId)
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (!patient) return NextResponse.json({ error: "Patient not found." }, { status: 404 });

  if (encounterId) {
    const { data: enc } = await supabase
      .from("patient_encounters")
      .select("id, patient_id")
      .eq("id", encounterId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!enc || String(enc.patient_id) !== patientId) {
      return NextResponse.json({ error: "Encounter does not belong to this patient/clinic." }, { status: 403 });
    }
  }

  if (appointmentId) {
    const { data: appt } = await supabase
      .from("appointments")
      .select("id")
      .eq("id", appointmentId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!appt) {
      return NextResponse.json({ error: "Appointment does not belong to this clinic." }, { status: 403 });
    }
  }

  const safeBase = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(-80) || "document";
  const path = `${organization.id}/${patientId}/${crypto.randomUUID()}-${safeBase}.${sniffed.ext}`;
  const uploadRes = await uploadClinicalObject({
    supabaseOrAdmin: supabase,
    path,
    buffer,
    mimeType: sniffed.mime,
  });
  if (!uploadRes.ok) {
    return NextResponse.json({ error: uploadRes.error }, { status: 400 });
  }

  const { data: document, error: documentError } = await supabase
    .from("patient_documents")
    .insert({
      organization_id: organization.id,
      patient_id: patientId,
      encounter_id: encounterId,
      appointment_id: appointmentId,
      document_type: documentType,
      title,
      storage_bucket: uploadRes.storageBucket,
      storage_path: path,
      mime_type: sniffed.mime,
      file_size_bytes: file.size,
      uploaded_by: user.id,
    })
    .select("id,patient_id,encounter_id,appointment_id,document_type,title,mime_type,file_size_bytes,created_at")
    .single();

  if (documentError || !document) {
    await deleteClinicalObject({
      supabaseOrAdmin: supabase,
      storageBucket: uploadRes.storageBucket,
      storagePath: path,
    });
    return NextResponse.json(
      { error: documentError?.message ?? "Document record could not be saved." },
      { status: 400 },
    );
  }
  return NextResponse.json({ document });
}
