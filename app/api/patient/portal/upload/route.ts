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

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const admin = createServiceAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Storage service is temporarily unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    }

    const session = await verifyPatientPortalSession(request, admin, new Set(["records", "all"]));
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

    // Cross-clinic target requires verified caller identity and a verified/active target link
    if (UUID_RE.test(targetOrgIdRaw) && targetOrgIdRaw !== session.organizationId) {
      const callerVerified =
        sessionPatient.identity_status === "verified" ||
        sessionPatient.identity_status === "staff_verified";
      const { last10 } = normalizeCanonicalPhone(sessionPatient.phone);
      if (!callerVerified || last10.length !== 10) {
        return NextResponse.json({ error: "Cross-clinic upload requires a verified Care Pass identity." }, { status: 403, headers: NO_STORE_HEADERS });
      }

      const [{ data: linkedTargetProfile }, { data: apptMatch }] = await Promise.all([
        admin
          .from("patient_profiles")
          .select("id, identity_status")
          .eq("organization_id", targetOrgIdRaw)
          .in("identity_status", ["verified", "staff_verified"])
          .ilike("phone", `%${last10}`)
          .limit(1)
          .maybeSingle(),
        admin
          .from("appointments")
          .select("id, patient_id")
          .eq("organization_id", targetOrgIdRaw)
          .neq("status", "cancelled")
          .ilike("customer_phone", `%${last10}`)
          .limit(1)
          .maybeSingle(),
      ]);

      if (!linkedTargetProfile && !apptMatch) {
        return NextResponse.json({ error: "Selected clinic is not linked to your Care Pass." }, { status: 403, headers: NO_STORE_HEADERS });
      }

      targetOrganizationId = targetOrgIdRaw;
      if (linkedTargetProfile?.id) {
        targetPatientId = linkedTargetProfile.id;
      } else if (apptMatch?.patient_id) {
        targetPatientId = String(apptMatch.patient_id);
      } else {
        const { data: createdTargetProfile } = await admin
          .from("patient_profiles")
          .insert({
            organization_id: targetOrgIdRaw,
            full_name: sessionPatient.full_name || "Patient",
            phone: sessionPatient.phone,
            email: sessionPatient.email,
            source: "patient_portal_upload",
          })
          .select("id")
          .maybeSingle();
        if (createdTargetProfile?.id) {
          targetPatientId = createdTargetProfile.id;
        }
      }
    }

    // Validate optional attribution IDs belong to targetOrganizationId
    if (appointmentId) {
      const { data: validAppt } = await admin
        .from("appointments")
        .select("id")
        .eq("id", appointmentId)
        .eq("organization_id", targetOrganizationId)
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

    const baseDocPayload = {
      id: docId,
      organization_id: targetOrganizationId,
      patient_id: targetPatientId,
      document_type: docType,
      title,
      storage_bucket: uploadRes.storageBucket,
      storage_path: storagePath,
      file_url: null,
      mime_type: sniffed.mime,
      file_size_bytes: file.size,
      uploaded_by_patient: true,
      ocr_status: autoOcrEligible ? "pending" : "none",
    };

    let docInsert = await admin
      .from("patient_documents")
      .insert({
        ...baseDocPayload,
        doctor_name: doctorName,
        resource_id: resourceId,
        network_doctor_id: networkDoctorId,
        appointment_id: appointmentId,
      })
      .select("id, title, document_type, storage_path, mime_type, file_size_bytes, created_at")
      .single();

    if (docInsert.error && /column|schema cache/i.test(docInsert.error.message || "")) {
      docInsert = await admin
        .from("patient_documents")
        .insert(baseDocPayload)
        .select("id, title, document_type, storage_path, mime_type, file_size_bytes, created_at")
        .single();
    }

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
            body: `Patient uploaded ${documentType.replace("_", " ")} (${Math.max(1, Math.round(file.size / 1024))} KB)${doctorName ? ` assigned to ${doctorName}` : ""}.`,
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
