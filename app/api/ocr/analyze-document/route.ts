import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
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

  // Authorize either Patient Portal session or Clinic Member belonging to the document's clinic
  let authorized = false;
  const clinicGate = await requireClinicMember("member").catch(() => null);
  if (clinicGate && clinicGate.ok && clinicGate.organization.id === doc.organization_id) {
    authorized = true;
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
        const { last10 } = normalizeCanonicalPhone(patientSession.patient.phone);
        if (last10.length === 10) {
          const { data: docPatient } = await admin
            .from("patient_profiles")
            .select("phone")
            .eq("id", doc.patient_id)
            .maybeSingle();
          const docLast10 = normalizeCanonicalPhone(docPatient?.phone).last10;
          if (docLast10 === last10) authorized = true;
        }
      }
    }
  }

  if (!authorized) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const inlineBase64 =
    typeof body.inlineBase64 === "string" && body.inlineBase64.length <= 7 * 1024 * 1024
      ? body.inlineBase64
      : undefined;

  const result = await analyzeAndCacheDocument({
    admin,
    documentId,
    force: Boolean(body.force),
    inlineBase64,
    inlineMimeType: typeof body.inlineMimeType === "string" ? body.inlineMimeType : undefined,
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
