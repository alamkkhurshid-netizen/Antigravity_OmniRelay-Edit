import { NextResponse } from "next/server";
import crypto from "crypto";
import { normalizeSafePhoneVariants, requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { NO_STORE_HEADERS, UUID_RE, sniffMedicalFile } from "@/lib/patient/security";
import {
  deleteClinicalObject,
  signClinicalObjectUrl,
  uploadClinicalObject,
} from "@/lib/storage/clinical-vault";
import { enforcePatientDocumentRetention } from "@/lib/storage/patient-retention";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireClinicMember("member");
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    const { organization } = auth;

    const { searchParams } = new URL(request.url);
    const rawPhone = searchParams.get("phone") || "";
    const appointmentId = searchParams.get("appointmentId");
    const admin = createAdminClient();

    let patientId = searchParams.get("patientId");
    if (patientId && !UUID_RE.test(patientId)) {
      return NextResponse.json({ documents: [] }, { headers: NO_STORE_HEADERS });
    }

    if (patientId) {
      const { data: verifiedPatient } = await admin
        .from("patient_profiles")
        .select("id")
        .eq("id", patientId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (!verifiedPatient) patientId = null;
    }

    if (!patientId && appointmentId && UUID_RE.test(appointmentId)) {
      const { data: appt } = await admin
        .from("appointments")
        .select("patient_id, customer_phone")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (appt?.patient_id) {
        patientId = appt.patient_id;
      } else if (appt?.customer_phone) {
        const { last10 } = normalizeSafePhoneVariants(appt.customer_phone);
        if (last10.length === 10) {
          const { data: matchedProf } = await admin
            .from("patient_profiles")
            .select("id")
            .eq("organization_id", organization.id)
            .ilike("phone", `%${last10}`)
            .limit(1)
            .maybeSingle();
          if (matchedProf?.id) patientId = matchedProf.id;
        }
      }
    }

    if (!patientId && rawPhone) {
      const { last10 } = normalizeSafePhoneVariants(rawPhone);
      if (last10.length === 10) {
        const { data: patient } = await admin
          .from("patient_profiles")
          .select("id")
          .eq("organization_id", organization.id)
          .ilike("phone", `%${last10}`)
          .limit(1)
          .maybeSingle();
        if (patient?.id) {
          patientId = patient.id;
        }
      }
    }

    if (!patientId) {
      return NextResponse.json({ documents: [] }, { headers: NO_STORE_HEADERS });
    }

    let docsQuery = await admin
      .from("patient_documents")
      .select("id, title, document_type, storage_bucket, storage_path, mime_type, file_size_bytes, ocr_status, parsed_summary, abnormal_count, critical_flag, created_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false });

    if (docsQuery.error && /column|schema cache/i.test(docsQuery.error.message || "")) {
      docsQuery = (await admin
        .from("patient_documents")
        .select("id, title, document_type, storage_bucket, storage_path, mime_type, file_size_bytes, created_at")
        .eq("organization_id", organization.id)
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })) as typeof docsQuery;
    }

    const { data: documents, error } = docsQuery;

    if (error) {
      return NextResponse.json({ error: "Could not load clinical documents." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    const enriched = await Promise.all(
      (documents || []).map(async (d: any) => {
        let signedUrl: string | null = null;
        if (d.storage_path) {
          const signed = await signClinicalObjectUrl({
            supabaseOrAdmin: admin,
            storageBucket: d.storage_bucket,
            storagePath: d.storage_path,
            expiresInSeconds: 900,
          });
          signedUrl = signed ?? `/api/patients/documents/${d.id}`;
        }
        return {
          id: d.id,
          title: d.title,
          document_type: d.document_type,
          storage_path: d.storage_path,
          file_url: signedUrl,
          mime_type: d.mime_type,
          file_size_bytes: d.file_size_bytes,
          ocr_status: d.ocr_status ?? "none",
          parsed_summary: d.parsed_summary ?? null,
          abnormal_count: d.abnormal_count ?? 0,
          critical_flag: Boolean(d.critical_flag),
          created_at: d.created_at,
        };
      })
    );

    return NextResponse.json({ documents: enriched }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Failed to fetch patient documents" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireClinicMember("member");
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    const { user, organization } = auth;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const rawDocType = (formData.get("documentType") as string) || "prescription";
    const documentType = ["prescription", "lab_report", "imaging", "referral", "consent", "other"].includes(rawDocType)
      ? rawDocType
      : "other";
    const customTitle = (formData.get("title") as string) || "";
    const rawPhone = (formData.get("phone") as string) || "";
    const appointmentIdRaw = (formData.get("appointmentId") as string) || "";
    const appointmentId = UUID_RE.test(appointmentIdRaw) ? appointmentIdRaw : null;
    let patientId = (formData.get("patientId") as string) || "";

    if (!file) {
      return NextResponse.json({ error: "No file was provided." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size <= 0 || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "File must be non-empty and under 10 MB." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const admin = createAdminClient();

    if (patientId) {
      if (!UUID_RE.test(patientId)) {
        return NextResponse.json({ error: "Invalid patient identifier." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      const { data: verifiedPatient } = await admin
        .from("patient_profiles")
        .select("id")
        .eq("id", patientId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (!verifiedPatient) {
        return NextResponse.json({ error: "Patient not found in your clinic." }, { status: 404, headers: NO_STORE_HEADERS });
      }
    }

    if (!patientId && appointmentId) {
      const { data: appt } = await admin
        .from("appointments")
        .select("patient_id")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (appt?.patient_id) patientId = appt.patient_id;
    }

    if (!patientId && rawPhone) {
      const { last10 } = normalizeSafePhoneVariants(rawPhone);
      if (last10.length === 10) {
        const { data: patient } = await admin
          .from("patient_profiles")
          .select("id")
          .eq("organization_id", organization.id)
          .ilike("phone", `%${last10}`)
          .limit(1)
          .maybeSingle();
        if (patient?.id) patientId = patient.id;
      }
    }

    if (!patientId) {
      return NextResponse.json({ error: "Could not associate document with a patient profile." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffMedicalFile(buffer, file.type);
    if (!sniffed.valid) {
      return NextResponse.json({ error: "Only valid PDF documents and medical images (JPG, PNG, WebP, HEIC) are supported." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const docId = crypto.randomUUID();
    const storagePath = `${organization.id}/${patientId}/${docId}.${sniffed.ext}`;

    const uploadResult = await uploadClinicalObject({
      supabaseOrAdmin: admin,
      path: storagePath,
      buffer,
      mimeType: sniffed.mime,
    });

    if (!uploadResult.ok) {
      return NextResponse.json({ error: "Could not store clinical document securely." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    const signed = await signClinicalObjectUrl({
      supabaseOrAdmin: admin,
      storageBucket: uploadResult.storageBucket,
      storagePath,
      expiresInSeconds: 900,
    });
    const signedUrl = signed ?? `/api/patients/documents/${docId}`;
    const title = customTitle.trim().slice(0, 140) || file.name.replace(/\.[^/.]+$/, "").slice(0, 140) || "Clinical Document";

    const { data: insertedDoc, error: insertError } = await admin
      .from("patient_documents")
      .insert({
        id: docId,
        organization_id: organization.id,
        patient_id: patientId,
        uploaded_by: user.id,
        document_type: documentType,
        title,
        storage_bucket: uploadResult.storageBucket,
        storage_path: storagePath,
        mime_type: sniffed.mime,
        file_size_bytes: file.size,
      })
      .select("id, title, document_type, storage_path, mime_type, file_size_bytes, created_at")
      .single();

    if (insertError) {
      await deleteClinicalObject({
        supabaseOrAdmin: admin,
        storageBucket: uploadResult.storageBucket,
        storagePath,
      });
      return NextResponse.json({ error: "Could not save document record." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    await enforcePatientDocumentRetention({
      admin,
      patientId,
    }).catch((err) => console.error("[PATIENT_RETENTION] CRM upload trim error:", err));

    return NextResponse.json(
      {
        ok: true,
        document: { ...insertedDoc, file_url: signedUrl },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json({ error: "Failed to upload document" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireClinicMember("member");
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status, headers: NO_STORE_HEADERS });
    }
    const { organization } = auth;
    const { searchParams } = new URL(request.url);
    const docId = searchParams.get("id")?.trim() || "";
    const patientId = searchParams.get("patientId")?.trim() || "";
    const deleteAll = searchParams.get("all") === "true";

    if (!deleteAll && !UUID_RE.test(docId)) {
      return NextResponse.json({ error: "Valid document id is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    if (deleteAll && !UUID_RE.test(patientId)) {
      return NextResponse.json({ error: "Valid patientId is required to delete all reports." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const admin = createAdminClient();
    let query = admin
      .from("patient_documents")
      .select("id, storage_bucket, storage_path")
      .eq("organization_id", organization.id);

    if (deleteAll) {
      query = query.eq("patient_id", patientId);
    } else {
      query = query.eq("id", docId);
    }

    const { data: docs, error: fetchErr } = await query;
    if (fetchErr) {
      return NextResponse.json({ error: "Could not locate documents to delete." }, { status: 500, headers: NO_STORE_HEADERS });
    }
    if (!docs || docs.length === 0) {
      return NextResponse.json({ ok: true, deletedCount: 0 }, { headers: NO_STORE_HEADERS });
    }

    const ids = docs.map((d: any) => d.id);
    const { error: delErr } = await admin
      .from("patient_documents")
      .delete()
      .eq("organization_id", organization.id)
      .in("id", ids);

    if (delErr) {
      return NextResponse.json({ error: "Failed to delete document record." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    await Promise.allSettled(
      docs
        .filter((d: any) => Boolean(d.storage_path))
        .map((d: any) =>
          deleteClinicalObject({
            supabaseOrAdmin: admin,
            storageBucket: d.storage_bucket,
            storagePath: d.storage_path,
          })
        )
    );

    return NextResponse.json({ ok: true, deletedCount: ids.length, deletedIds: ids }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
