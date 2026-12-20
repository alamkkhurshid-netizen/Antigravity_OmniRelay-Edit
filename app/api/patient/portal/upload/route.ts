import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import crypto from "crypto";

export const dynamic = "force-dynamic";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

const cookieName = "omnirelay_patient_session";

function cookieValue(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  return value ? decodeURIComponent(value.slice(cookieName.length + 1)) : "";
}

export async function POST(request: Request) {
  try {
    const sessionToken = cookieValue(request) || request.headers.get("x-patient-session-token") || "";
    if (!/^[a-f0-9]{64}$/.test(sessionToken)) {
      return NextResponse.json({ error: "Unauthorized session. Please use a verified WhatsApp portal link." }, { status: 401 });
    }

    const admin = adminClient();
    if (!admin) {
      return NextResponse.json({ error: "Storage service is temporarily unavailable." }, { status: 503 });
    }

    // Verify session
    const tokenHash = crypto.createHash("sha256").update(sessionToken, "utf8").digest();
    const { data: session, error: sessErr } = await admin
      .from("patient_portal_sessions")
      .select("id, organization_id, patient_id, expires_at, revoked_at")
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    // Fallback lookup using access_token_hash if private schema is partitioned
    let activeSession = session;
    if (!activeSession) {
      const { data: portalData } = await admin.rpc("get_patient_portal", { p_token: sessionToken });
      if (portalData?.patient?.id) {
        // Resolve patient & organization from portal RPC
        const { data: patientProf } = await admin
          .from("patient_profiles")
          .select("id, organization_id")
          .eq("id", portalData.patient.id)
          .maybeSingle();
        if (patientProf) {
          activeSession = {
            id: "verified_session",
            organization_id: patientProf.organization_id,
            patient_id: patientProf.id,
            expires_at: portalData.expires_at,
            revoked_at: null,
          };
        }
      }
    }

    if (!activeSession) {
      return NextResponse.json({ error: "Your secure session has expired. Please request a fresh link from WhatsApp." }, { status: 403 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const documentType = (formData.get("documentType") as string) || "lab_report";
    const customTitle = (formData.get("title") as string) || "";
    const doctorName = String(formData.get("doctorName") ?? "").trim() || null;
    const resourceIdRaw = String(formData.get("resourceId") ?? "").trim();
    const networkDoctorIdRaw = String(formData.get("networkDoctorId") ?? "").trim();
    const appointmentIdRaw = String(formData.get("appointmentId") ?? "").trim();
    const targetOrgIdRaw = String(formData.get("organizationId") ?? "").trim();

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const resourceId = uuidRegex.test(resourceIdRaw) ? resourceIdRaw : null;
    const networkDoctorId = uuidRegex.test(networkDoctorIdRaw) ? networkDoctorIdRaw : null;
    const appointmentId = uuidRegex.test(appointmentIdRaw) ? appointmentIdRaw : null;
    let targetOrganizationId = activeSession.organization_id;

    // Allow patient to route upload to another linked clinic where the ordering doctor sits
    if (uuidRegex.test(targetOrgIdRaw) && targetOrgIdRaw !== activeSession.organization_id) {
      const { data: linkMatch } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", targetOrgIdRaw)
        .limit(1)
        .maybeSingle();
      if (linkMatch) {
        targetOrganizationId = targetOrgIdRaw;
      }
    }

    if (!file) {
      return NextResponse.json({ error: "No file was provided." }, { status: 400 });
    }

    // Max 15MB file size limit
    const MAX_SIZE = 15 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "File size exceeds 15MB limit." }, { status: 400 });
    }

    const allowedMimes = new Set([
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
    ]);

    if (!allowedMimes.has(file.type)) {
      return NextResponse.json({ error: "Only PDF documents and medical images (JPG, PNG, WebP) are supported." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileExt = file.name.split(".").pop() || "pdf";
    const docId = crypto.randomUUID();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `${activeSession.organization_id}/${activeSession.patient_id}/${docId}_${cleanFileName}`;

    // Target bucket: clinical-documents or creative-assets fallback
    let targetBucket = "clinical-documents";
    let uploadRes = await admin.storage.from(targetBucket).upload(storagePath, buffer, {
      contentType: file.type,
      upsert: true,
    });

    if (uploadRes.error) {
      // Fallback to creative-assets
      targetBucket = "creative-assets";
      uploadRes = await admin.storage.from(targetBucket).upload(storagePath, buffer, {
        contentType: file.type,
        upsert: true,
      });
    }

    if (uploadRes.error) {
      console.error("[PATIENT_VAULT_UPLOAD] Storage upload error:", uploadRes.error);
      return NextResponse.json({ error: "Could not upload file to clinical vault." }, { status: 500 });
    }

    const { data: publicUrlData } = admin.storage.from(targetBucket).getPublicUrl(storagePath);
    const fileUrl = publicUrlData?.publicUrl || "";

    const title = customTitle.trim() || file.name.replace(/\.[^/.]+$/, "");

    // Insert into patient_documents (routes to BOTH clinic CRM organization_id AND ordering doctor)
    const baseDocPayload = {
      id: docId,
      organization_id: targetOrganizationId,
      patient_id: activeSession.patient_id,
      document_type: ["prescription", "lab_report", "imaging", "referral", "consent", "other"].includes(documentType) ? documentType : "lab_report",
      title,
      storage_bucket: targetBucket,
      storage_path: storagePath,
      file_url: fileUrl,
      mime_type: file.type,
      file_size_bytes: file.size,
      uploaded_by_patient: true,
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
      .select("id, title, document_type, file_url, storage_path, mime_type, file_size_bytes, created_at")
      .single();

    // Backward-compatible fallback if doctor attribution migration hasn't been pushed yet
    if (docInsert.error && /column|schema cache/i.test(docInsert.error.message || "")) {
      docInsert = await admin
        .from("patient_documents")
        .insert(baseDocPayload)
        .select("id, title, document_type, file_url, storage_path, mime_type, file_size_bytes, created_at")
        .single();
    }

    const { data: docRecord, error: insertErr } = docInsert;

    if (insertErr) {
      console.error("[PATIENT_VAULT_UPLOAD] Record insertion error:", insertErr);
      return NextResponse.json({ error: "File uploaded, but could not link to patient vault." }, { status: 500 });
    }

    // Notify Clinic CRM Desk & Ordering Doctor in CRM (/app/contacts)
    try {
      await admin.from("app_notifications").insert({
        organization_id: targetOrganizationId,
        notification_type: "record_uploaded",
        priority: "normal",
        title: doctorName ? `Lab/Scan for ${doctorName}: ${title}` : `Medical Record Uploaded: ${title}`,
        body: `Patient uploaded a ${documentType.replace("_", " ")} (${(file.size / 1024).toFixed(0)} KB)${doctorName ? ` assigned to ${doctorName}` : ""}.`,
        href: "/app/contacts",
        entity_type: "patient_document",
        entity_id: docId,
        escalation_level: 0,
      });
    } catch (notifErr) {
      console.warn("[PATIENT_VAULT_UPLOAD] Non-blocking notification error:", notifErr);
    }

    return NextResponse.json({
      ok: true,
      document: docRecord,
      message: "Medical record uploaded securely to your Health Vault.",
    });
  } catch (err: any) {
    console.error("[PATIENT_VAULT_UPLOAD] Unexpected error:", err);
    return NextResponse.json({ error: err.message || "Failed to upload document." }, { status: 500 });
  }
}
