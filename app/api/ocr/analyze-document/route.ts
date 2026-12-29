import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { consumeMonthlyFeatureQuota } from "@/lib/billing/subscription";
import {
  NO_STORE_HEADERS,
  UUID_RE,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import { analyzeAndCacheDocument } from "@/lib/ocr/analyze-pipeline";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    documentId?: string;
    force?: boolean;
    inlineBase64?: string;
    inlineMimeType?: string;
  };

  const documentId = String(body.documentId ?? "").trim();
  if (!UUID_RE.test(documentId)) {
    return NextResponse.json(
      { error: "Valid documentId is required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const { data: doc } = await admin
    .from("patient_documents")
    .select("id, organization_id, patient_id")
    .eq("id", documentId)
    .maybeSingle();

  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  // Authorize either Clinic Member (same org) or verified Patient Portal owner (same profile or verified canonical phone)
  let authorized = false;
  let isClinicStaff = false;
  const clinicGate = await requireClinicMember("member").catch(() => null);
  if (clinicGate && clinicGate.ok && clinicGate.organization.id === doc.organization_id) {
    authorized = true;
    isClinicStaff = true;
  }

  if (!authorized) {
    const patientSession = await verifyPatientPortalSession(
      request,
      admin,
      new Set(["records", "all"])
    );
    if (patientSession && !patientSession.forbiddenScope) {
      if (String(doc.patient_id) === String(patientSession.patient.id)) {
        authorized = true;
      } else {
        const callerVerified =
          patientSession.patient.identity_status === "verified" ||
          patientSession.patient.identity_status === "staff_verified";
        const callerPhone = normalizeCanonicalPhone(patientSession.patient.phone);
        if (callerVerified && callerPhone.e164.length >= 10) {
          const { data: docPatient } = await admin
            .from("patient_profiles")
            .select("phone, identity_status")
            .eq("id", doc.patient_id)
            .maybeSingle();
          const targetVerified =
            docPatient?.identity_status === "verified" ||
            docPatient?.identity_status === "staff_verified";
          const docPhone = normalizeCanonicalPhone(docPatient?.phone);
          if (targetVerified && docPhone.e164 === callerPhone.e164) {
            authorized = true;
          }
        }
      }
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const unlimitedPortalOcr = process.env.ENABLE_UNLIMITED_PATIENT_REPORT_OCR !== "false";

  // Only consume capped staff OCR quota when unlimited mode is explicitly disabled
  if (!isClinicStaff) {
    if (!unlimitedPortalOcr) {
      const { checkFeatureEntitlement } = await import("@/lib/billing/subscription");
      const fullOcr = await checkFeatureEntitlement(String(doc.organization_id), "report_ocr");
      if (!fullOcr.allowed) {
        return NextResponse.json(
          { ok: false, skipped: "patient_auto_ocr_requires_pro", error: "Staff OCR analysis available on clinic desk." },
          { status: 402, headers: NO_STORE_HEADERS }
        );
      }
    }
  } else if (!unlimitedPortalOcr) {
    const ocrQuota = await consumeMonthlyFeatureQuota({
      organizationId: String(doc.organization_id),
      fullFeatureKey: "report_ocr",
      cappedFeatureKey: "report_ocr_capped",
      cappedMonthlyLimit: 100,
      usageBucketKey: "report_ocr",
    });
    if (!ocrQuota.allowed) {
      return NextResponse.json(
        { error: ocrQuota.reason || "Report OCR requires Voice Starter or Pro Growth Suite.", code: "UPGRADE_REQUIRED" },
        { status: 402, headers: NO_STORE_HEADERS }
      );
    }
  }

  // Only permit inlineBase64 overrides from authenticated clinic staff on unstored documents
  const allowInline = isClinicStaff;
  const inlineBase64 =
    allowInline && typeof body.inlineBase64 === "string" && body.inlineBase64.length <= 7 * 1024 * 1024
      ? body.inlineBase64
      : undefined;

  const result = await analyzeAndCacheDocument({
    admin,
    documentId,
    force: Boolean(body.force),
    inlineBase64,
    inlineMimeType: allowInline && typeof body.inlineMimeType === "string" ? body.inlineMimeType : undefined,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { ok: true, cached: result.cached, summary: result.summary },
    { headers: NO_STORE_HEADERS }
  );
}
