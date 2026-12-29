import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE, verifyPatientPortalSession } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const documentId = String(searchParams.get("documentId") ?? "").trim();
  let patientId = String(searchParams.get("patientId") ?? "").trim();

  const admin = createAdminClient();
  let authorized = false;

  const clinicGate = await requireClinicMember("member").catch(() => null);
  if (clinicGate?.ok) {
    if (!patientId && UUID_RE.test(documentId)) {
      const { data: d } = await admin
        .from("patient_documents")
        .select("patient_id")
        .eq("id", documentId)
        .eq("organization_id", clinicGate.organization.id)
        .maybeSingle();
      if (d?.patient_id) patientId = String(d.patient_id);
    }
    if (UUID_RE.test(patientId)) {
      const { data: p } = await admin
        .from("patient_profiles")
        .select("id")
        .eq("id", patientId)
        .eq("organization_id", clinicGate.organization.id)
        .maybeSingle();
      if (p) authorized = true;
    }
  } else {
    const session = await verifyPatientPortalSession(request, admin, new Set(["records", "all"]));
    if (session && !session.forbiddenScope) {
      patientId = session.patient.id;
      authorized = true;
    }
  }

  if (!authorized || !UUID_RE.test(patientId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { data: rows } = await admin
    .from("patient_lab_observations")
    .select("canonical_code, value_numeric, observed_at")
    .eq("patient_id", patientId)
    .not("value_numeric", "is", null)
    .order("observed_at", { ascending: true })
    .limit(400);

  const series: Record<string, Array<{ value: number; date: string }>> = {};
  for (const r of rows ?? []) {
    const code = String(r.canonical_code || "").trim();
    if (!code || typeof r.value_numeric !== "number") continue;
    if (!series[code]) series[code] = [];
    series[code].push({
      value: r.value_numeric,
      date: String(r.observed_at || "").slice(0, 10),
    });
  }

  return NextResponse.json({ ok: true, series }, { headers: NO_STORE_HEADERS });
}
