import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import crypto from "crypto";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const phone = searchParams.get("phone")?.replace(/\D/g, "") || "";
    const appointmentId = searchParams.get("appointmentId");
    const admin = createAdminClient();

    let patientId = searchParams.get("patientId");

    if (!patientId && appointmentId) {
      const { data: appt } = await admin
        .from("appointments")
        .select("patient_id, customer_phone")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (appt?.patient_id) {
        patientId = appt.patient_id;
      }
    }

    if (!patientId && phone) {
      const { data: patient } = await admin
        .from("patient_profiles")
        .select("id")
        .eq("organization_id", organization.id)
        .or(`phone.eq.${phone},phone.eq.+${phone},phone.eq.0${phone}`)
        .limit(1)
        .maybeSingle();
      if (patient?.id) {
        patientId = patient.id;
      }
    }

    if (!patientId) {
      return NextResponse.json({ documents: [] });
    }

    const { data: documents, error } = await admin
      .from("patient_documents")
      .select("id, title, document_type, storage_path, file_url, mime_type, file_size_bytes, uploaded_by_patient, created_at")
      .eq("organization_id", organization.id)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ documents: documents || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to fetch patient documents" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const documentType = (formData.get("documentType") as string) || "prescription";
    const customTitle = (formData.get("title") as string) || "";
    const rawPhone = (formData.get("phone") as string) || "";
    const appointmentId = (formData.get("appointmentId") as string) || "";
    let patientId = (formData.get("patientId") as string) || "";

    if (!file) {
      return NextResponse.json({ error: "No file was provided." }, { status: 400 });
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

    const admin = createAdminClient();

    // Resolve patient if not explicitly supplied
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
      const cleanPhone = rawPhone.replace(/\D/g, "");
      const { data: patient } = await admin
        .from("patient_profiles")
        .select("id")
        .eq("organization_id", organization.id)
        .or(`phone.eq.${cleanPhone},phone.eq.+${cleanPhone}`)
        .limit(1)
        .maybeSingle();
      if (patient?.id) patientId = patient.id;
    }

    if (!patientId) {
      return NextResponse.json({ error: "Could not associate document with a patient profile." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileExt = file.name.split(".").pop() || "pdf";
    const docId = crypto.randomUUID();
    const storagePath = `${organization.id}/${patientId}/${docId}.${fileExt}`;

    let bucketName = "clinical-documents";
    let uploadResult = await admin.storage
      .from(bucketName)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadResult.error) {
      // Fallback bucket
      bucketName = "creative-assets";
      uploadResult = await admin.storage
        .from(bucketName)
        .upload(storagePath, buffer, {
          contentType: file.type,
          upsert: true,
        });
      if (uploadResult.error) {
        return NextResponse.json({ error: `Upload failed: ${uploadResult.error.message}` }, { status: 500 });
      }
    }

    const { data: publicUrlData } = admin.storage.from(bucketName).getPublicUrl(storagePath);
    const fileUrl = publicUrlData?.publicUrl || "";

    const title = customTitle.trim() || file.name.replace(/\.[^/.]+$/, "");

    const { data: insertedDoc, error: insertError } = await admin
      .from("patient_documents")
      .insert({
        id: docId,
        organization_id: organization.id,
        patient_id: patientId,
        uploaded_by: user.id,
        uploaded_by_patient: false,
        document_type: documentType,
        title: title,
        storage_path: storagePath,
        file_url: fileUrl,
        mime_type: file.type,
        file_size_bytes: file.size,
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      document: insertedDoc,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to upload document" }, { status: 500 });
  }
}
