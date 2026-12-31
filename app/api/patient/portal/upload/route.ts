import { after, NextResponse } from "next/server";
import crypto from "crypto";
import { analyzeAndCacheDocument } from "@/lib/ocr/analyze-pipeline";
import {
  NO_STORE_HEADERS,
  UUID_RE,
  createServiceAdminClient,
  normalizeCanonicalPhone,
  sniffMedicalFile,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import {
  deleteClinicalObject,
  signClinicalObjectUrl,
  uploadClinicalObject,
} from "@/lib/storage/clinical-vault";
import { enforcePatientDocumentRetention } from "@/lib/storage/patient-retention";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const admin = createServiceAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Storage service is temporarily unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    }

    const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "records", "all"]));
    if (!session) {
      return NextResponse.json({ error: "Your secure session has expired. Please request a fresh link from WhatsApp." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    if (session.forbiddenScope) {
      return NextResponse.json({ error: "Your portal link does not permit record uploads." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const sessionPatient = session.patient;
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const documentType = (formData.get("documentType") as string) || "lab_report";
    const customTitle = (formData.get("title") as string) || "";
    const doctorName = String(formData.get("doctorName") ?? "").trim().slice(0, 120) || null;
    const resourceIdRaw = String(formData.get("resourceId") ?? "").trim();
    const networkDoctorIdRaw = String(formData.get("networkDoctorId") ?? "").trim();
    const appointmentIdRaw = String(formData.get("appointmentId") ?? "").trim();
    const targetOrgIdRaw = String(formData.get("organizationId") ?? "").trim();

    let resourceId = UUID_RE.test(resourceIdRaw) ? resourceIdRaw : null;
    let networkDoctorId = UUID_RE.test(networkDoctorIdRaw) ? networkDoctorIdRaw : null;
    let appointmentId = UUID_RE.test(appointmentIdRaw) ? appointmentIdRaw : null;
    let targetOrganizationId = session.organizationId;
    let targetPatientId = session.patient.id;

    // Cross-clinic target requires verified caller identity and a verified canonical-phone profile in target org
    if (UUID_RE.test(targetOrgIdRaw) && targetOrgIdRaw !== session.organizationId) {
      const callerVerified =
        sessionPatient.identity_status === "verified" ||
        sessionPatient.identity_status === "staff_verified";
      const { e164: callerE164, last10 } = normalizeCanonicalPhone(sessionPatient.phone);
      if (!callerVerified || !callerE164 || last10.length !== 10) {
        return NextResponse.json({ error: "Cross-clinic upload requires a verified Care Pass identity." }, { status: 403, headers: NO_STORE_HEADERS });
      }

      const { data: candidateProfiles } = await admin
        .from("patient_profiles")
        .select("id, phone, identity_status")
        .eq("organization_id", targetOrgIdRaw)
        .in("identity_status", ["verified", "staff_verified"])
        .ilike("phone", `%${last10}`)
        .limit(10);

      const linkedTargetProfile = (candidateProfiles ?? []).find(
        (row) => normalizeCanonicalPhone(row.phone).e164 === callerE164
      );

      if (!linkedTargetProfile?.id) {
        return NextResponse.json({ error: "Selected clinic is not linked to your Care Pass." }, { status: 403, headers: NO_STORE_HEADERS });
      }

      targetOrganizationId = targetOrgIdRaw;
      targetPatientId = linkedTargetProfile.id;
    }

    // Validate optional attribution IDs belong to targetOrganizationId & targetPatientId
    if (appointmentId) {
      const { data: validAppt } = await admin
        .from("appointments")
        .select("id")
        .eq("id", appointmentId)
        .eq("organization_id", targetOrganizationId)
        .eq("patient_id", targetPatientId)
        .maybeSingle();
      if (!validAppt) appointmentId = null;
    }
    if (resourceId) {
      const { data: validRes } = await admin
        .from("booking_resources")
        .select("id")
        .eq("id", resourceId)
        .eq("organization_id", targetOrganizationId)
        .maybeSingle();
      if (!validRes) resourceId = null;
    }
    if (networkDoctorId) {
      const { data: validDoc } = await admin
        .from("doctor_clinic_links")
        .select("doctor_id")
        .eq("doctor_id", networkDoctorId)
        .eq("organization_id", targetOrganizationId)
        .eq("status", "active")
        .maybeSingle();
      if (!validDoc) networkDoctorId = null;
    }

    if (!file) {
      return NextResponse.json({ error: "No file was provided." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size <= 0 || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "File must be non-empty and under 10 MB." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength <= 0 || buffer.byteLength > MAX_SIZE) {
      return NextResponse.json({ error: "File must be non-empty and under 10 MB." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const sniffed = sniffMedicalFile(buffer, file.type);
    if (!sniffed.valid) {
      return NextResponse.json({ error: "Only valid PDF documents and medical images (JPG, PNG, WebP, HEIC) are supported." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const docId = crypto.randomUUID();
    const storagePath = `${targetOrganizationId}/${targetPatientId}/${docId}.${sniffed.ext}`;

    // Store in private Cloudflare R2 clinical bucket (or private Supabase Storage fallback)
    const uploadRes = await uploadClinicalObject({
      supabaseOrAdmin: admin,
      path: storagePath,
      buffer,
      mimeType: sniffed.mime,
    });

    if (!uploadRes.ok) {
      console.error("[PATIENT_VAULT_UPLOAD] Storage upload error:", uploadRes.error);
      return NextResponse.json({ error: "Could not securely store medical document." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    const signedUrl =
      (await signClinicalObjectUrl({
        supabaseOrAdmin: admin,
        storageBucket: uploadRes.storageBucket,
        storagePath,
        expiresInSeconds: 900,
      })) || "";

    const title = customTitle.trim().slice(0, 140) || file.name.replace(/\.[^/.]+$/, "").slice(0, 140) || "Medical Report";

    const docType = ["prescription", "lab_report", "imaging", "referral", "consent", "other"].includes(documentType)
      ? documentType
      : "lab_report";
    const autoOcrEligible = docType === "lab_report" || docType === "imaging";

    // Resolve a valid clinic actor user_id for `patient_documents.uploaded_by` (NOT NULL FK)
    const { data: clinicActors } = await admin
      .from("agents")
      .select("user_id, extra")
      .eq("organization_id", targetOrganizationId)
      .eq("ai", false)
      .not("user_id", "is", null)
      .limit(20);
    const ownerActor = (clinicActors ?? []).find(
      (a) => String((a.extra as Record<string, unknown> | null)?.role || "") === "owner"
    );
    const fallbackUploaderId = String(ownerActor?.user_id || clinicActors?.[0]?.user_id || "").trim() || null;

    const baseDocPayload = {
      id: docId,
      organization_id: targetOrganizationId,
      patient_id: targetPatientId,
      document_type: docType,
      title,
      storage_bucket: uploadRes.storageBucket,
      storage_path: storagePath,
      mime_type: sniffed.mime,
      file_size_bytes: file.size,
      ...(fallbackUploaderId ? { uploaded_by: fallbackUploaderId } : {}),
      ocr_status: autoOcrEligible ? "processing" : "none",
    };

    const docInsert = await admin
      .from("patient_documents")
      .insert({
        ...baseDocPayload,
        doctor_name: doctorName,
        resource_id: resourceId,
        network_doctor_id: networkDoctorId,
        appointment_id: appointmentId,
      })
      .select("id, title, document_type, mime_type, file_size_bytes, created_at")
      .single();

    const { data: docRecord, error: insertErr } = docInsert;

    if (insertErr) {
      await deleteClinicalObject({
        supabaseOrAdmin: admin,
        storageBucket: uploadRes.storageBucket,
        storagePath,
      });
      console.error("[PATIENT_VAULT_UPLOAD] Record insertion error:", insertErr.message);
      return NextResponse.json({ error: "Could not link uploaded file to patient vault." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    await enforcePatientDocumentRetention({
      admin,
      patientId: targetPatientId,
    }).catch((err) => console.error("[PATIENT_RETENTION] Upload trim error:", err));

    // Notify Clinic CRM Desk & Ordering Doctor with valid recipient_user_id and notification_type
    try {
      const recipientSet = new Set<string>();
      const targetHref = `/app/contacts?patient=${targetPatientId}&tab=summary`;

      if (networkDoctorId) {
        const { data: netDoc } = await admin
          .from("network_doctors")
          .select("user_id")
          .eq("id", networkDoctorId)
          .maybeSingle();
        if (netDoc?.user_id) {
          recipientSet.add(String(netDoc.user_id));
        }
      }

      const { data: clinicAgents } = await admin
        .from("agents")
        .select("user_id")
        .eq("organization_id", targetOrganizationId)
        .eq("ai", false)
        .not("user_id", "is", null);

      for (const ag of clinicAgents ?? []) {
        if (ag.user_id) recipientSet.add(String(ag.user_id));
      }

      const recipients = Array.from(recipientSet);
      if (recipients.length > 0) {
        await admin.from("app_notifications").insert(
          recipients.map((uid) => ({
            organization_id: targetOrganizationId,
            recipient_user_id: uid,
            notification_type: "system",
            priority: "normal",
            title: (doctorName ? `Lab/Scan for ${doctorName}: ${title}` : `Medical Record Uploaded: ${title}`).slice(0, 160),
            body: `Patient uploaded ${docType.replaceAll("_", " ")} (${Math.max(1, Math.round(buffer.byteLength / 1024))} KB)${doctorName ? ` assigned to ${doctorName}` : ""}.`,
            href: targetHref,
            entity_type: "patient_document",
            entity_id: docId,
            escalation_level: 0,
          }))
        );
      }
    } catch (notifErr) {
      console.warn("[PATIENT_VAULT_UPLOAD] Non-blocking notification error:", notifErr);
    }

    if (autoOcrEligible) {
      after(async () => {
        try {
          await analyzeAndCacheDocument({ admin, documentId: docId });
        } catch (bgErr) {
          console.warn("[PATIENT_VAULT_UPLOAD] Async OCR error:", bgErr);
        }
      });
    }

    return NextResponse.json(
      {
        ok: true,
        document: { ...docRecord, file_url: signedUrl || null, ocr_status: autoOcrEligible ? "pending" : "none" },
        message: "Medical record uploaded securely to your Health Vault.",
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[PATIENT_VAULT_UPLOAD] Unexpected error:", err);
    return NextResponse.json({ error: "Failed to upload document." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = createServiceAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Storage service is temporarily unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    }

    const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "records", "all"]));
    if (!session) {
      return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    if (session.forbiddenScope) {
      return NextResponse.json({ error: "Your portal link does not permit deleting records." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const { searchParams } = new URL(request.url);
    const docId = searchParams.get("id")?.trim() || "";
    const deleteAll = searchParams.get("all") === "true";

    if (!deleteAll && !UUID_RE.test(docId)) {
      return NextResponse.json({ error: "Provide a valid document id or all=true." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    let query = admin
      .from("patient_documents")
      .select("id, storage_bucket, storage_path")
      .eq("organization_id", session.organizationId)
      .eq("patient_id", session.patient.id);

    if (!deleteAll) {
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
      .eq("organization_id", session.organizationId)
      .eq("patient_id", session.patient.id)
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
    return NextResponse.json({ error: "Failed to delete document." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
