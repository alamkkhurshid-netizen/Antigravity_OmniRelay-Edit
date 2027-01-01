import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { signClinicalObjectUrl, uploadClinicalObject } from "@/lib/storage/clinical-vault";

const ALLOWED_DOC_TYPES = new Set([
  "pan",
  "medical_reg",
  "establishment_or_trade_license",
  "address_proof",
  "gst_optional",
]);

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_BYTES = 10 * 1024 * 1024;

type StoredKycDoc = {
  storageBucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
};

export async function GET() {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "No active organization." }, { status: 400 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Only workspace owners or admins can view KYC documents." }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: kyc }, { data: profile }] = await Promise.all([
    admin
      .from("organization_kyc_verifications")
      .select("*")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    admin
      .from("onboarding_profiles")
      .select("clinic_mode, business_name")
      .eq("organization_id", organization.id)
      .maybeSingle(),
  ]);

  const rawDocs = (kyc?.docs || {}) as Record<string, StoredKycDoc>;
  const signedDocs: Record<string, StoredKycDoc & { signedUrl?: string | null }> = {};
  for (const [key, doc] of Object.entries(rawDocs)) {
    if (!doc?.storagePath) continue;
    const signedUrl = await signClinicalObjectUrl({
      supabaseOrAdmin: admin,
      storageBucket: doc.storageBucket,
      storagePath: doc.storagePath,
      expiresInSeconds: 900,
    });
    signedDocs[key] = { ...doc, signedUrl };
  }

  return NextResponse.json({
    ok: true,
    clinicMode: profile?.clinic_mode || "multi_doctor_clinic",
    businessName: profile?.business_name || organization.name,
    kyc: kyc
      ? { ...kyc, docs: signedDocs }
      : {
          organization_id: organization.id,
          status: "not_submitted",
          docs: {},
          dpa_accepted_at: null,
          due_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          rejection_reason: null,
        },
  });
}

export async function POST(req: NextRequest) {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "No active organization." }, { status: 400 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Only workspace owners or admins can update KYC." }, { status: 403 });
  }

  const admin = createAdminClient();
  const contentType = req.headers.get("content-type") || "";
  const nowIso = new Date().toISOString();
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const docType = String(form.get("docType") || "").trim();
    const file = form.get("file");

    if (!ALLOWED_DOC_TYPES.has(docType)) {
      return NextResponse.json({ error: "Invalid document type." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File is required." }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json({ error: "Only PDF, JPG, PNG, or WEBP files are allowed." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File must be between 1 byte and 10 MB." }, { status: 400 });
    }

    const ext = (file.name.split(".").pop() || "pdf").replace(/[^a-z0-9]/gi, "").toLowerCase() || "pdf";
    const objectPath = `kyc/${organization.id}/${docType}_${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const uploaded = await uploadClinicalObject({
      supabaseOrAdmin: admin,
      path: objectPath,
      buffer,
      mimeType: file.type,
    });
    if (!uploaded.ok) {
      return NextResponse.json({ error: uploaded.error }, { status: 500 });
    }

    const { data: existing } = await admin
      .from("organization_kyc_verifications")
      .select("docs, status")
      .eq("organization_id", organization.id)
      .maybeSingle();

    const nextDocs = {
      ...((existing?.docs as Record<string, StoredKycDoc> | null) ?? {}),
      [docType]: {
        storageBucket: uploaded.storageBucket,
        storagePath: uploaded.storagePath,
        fileName: file.name.slice(0, 120),
        mimeType: file.type,
        uploadedAt: nowIso,
      },
    };

    const nextStatus = existing?.status === "approved" ? "submitted" : existing?.status || "not_submitted";
    const { error: upsertErr } = await admin
      .from("organization_kyc_verifications")
      .upsert(
        {
          organization_id: organization.id,
          docs: nextDocs,
          status: nextStatus,
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      );

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, docType, status: nextStatus, docs: nextDocs });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string };

  if (body.action === "accept_dpa") {
    const { error: dpaErr } = await admin
      .from("organization_kyc_verifications")
      .upsert(
        {
          organization_id: organization.id,
          dpa_accepted_at: nowIso,
          dpa_accepted_by: user.id,
          dpa_ip: clientIp,
          dpa_version: "2026-12-v1",
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      );
    if (dpaErr) {
      return NextResponse.json({ error: dpaErr.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, dpa_accepted_at: nowIso });
  }

  if (body.action === "submit_for_review") {
    const [{ data: existing }, { data: profile }] = await Promise.all([
      admin
        .from("organization_kyc_verifications")
        .select("docs, dpa_accepted_at")
        .eq("organization_id", organization.id)
        .maybeSingle(),
      admin
        .from("onboarding_profiles")
        .select("clinic_mode")
        .eq("organization_id", organization.id)
        .maybeSingle(),
    ]);

    const docs = (existing?.docs || {}) as Record<string, StoredKycDoc>;
    const isSolo = profile?.clinic_mode === "solo_practitioner";
    const required = isSolo
      ? ["pan", "medical_reg", "address_proof"]
      : ["pan", "establishment_or_trade_license", "address_proof"];

    const missing = required.filter((k) => !docs[k]?.storagePath);
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Please upload all required documents first: ${missing.join(", ")}` },
        { status: 400 }
      );
    }

    const { error: subErr } = await admin
      .from("organization_kyc_verifications")
      .upsert(
        {
          organization_id: organization.id,
          status: "submitted",
          rejection_reason: null,
          ...(existing?.dpa_accepted_at
            ? {}
            : {
                dpa_accepted_at: nowIso,
                dpa_accepted_by: user.id,
                dpa_ip: clientIp,
                dpa_version: "2026-12-v1",
              }),
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      );

    if (subErr) {
      return NextResponse.json({ error: subErr.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, status: "submitted" });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
