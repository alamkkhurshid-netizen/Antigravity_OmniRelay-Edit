import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  createServiceAdminClient,
  getIstDateKey,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const session = await verifyPatientPortalSession(
    request,
    admin,
    new Set(["records", "all"])
  );
  if (!session) {
    return NextResponse.json({ error: "Session expired." }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (session.forbiddenScope) {
    return NextResponse.json(
      { error: "Pass scope does not permit viewing vaccine records." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const patientIds = new Set<string>([String(session.patient.id)]);
  const { e164, last10 } = normalizeCanonicalPhone(session.patient.phone);
  const isVerified =
    session.patient.identity_status === "verified" ||
    session.patient.identity_status === "staff_verified";

  if (isVerified && last10.length === 10 && e164.length >= 10) {
    const { data: linked } = await admin
      .from("patient_profiles")
      .select("id, identity_status")
      .in("identity_status", ["verified", "staff_verified"])
      .ilike("phone", `%${last10}`)
      .limit(20);
    for (const p of linked ?? []) {
      if (p.id) patientIds.add(String(p.id));
    }
  }

  const res = await admin
    .from("immunization_records")
    .select(
      "id, organization_id, vaccine_name, dose_label, due_date, administered_at, status, brand_name, batch_lot_number, route, injection_site, administered_by_name, certificate_code, schedule_source"
    )
    .in("patient_id", Array.from(patientIds))
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("administered_at", { ascending: false })
    .limit(100);

  if (res.error && /relation|does not exist|schema cache/i.test(res.error.message || "")) {
    return NextResponse.json({ records: [], counts: { completed: 0, due: 0, overdue: 0 } }, { headers: NO_STORE_HEADERS });
  }

  const orgIds = Array.from(new Set((res.data ?? []).map((r: any) => String(r.organization_id))));
  const { data: orgs } = orgIds.length
    ? await admin.from("organizations").select("id, name").in("id", orgIds)
    : { data: [] as any[] };
  const orgMap = new Map<string, string>((orgs ?? []).map((o: any) => [String(o.id), String(o.name)]));

  const todayKey = getIstDateKey();
  const records = (res.data ?? []).map((r: any) => {
    const effStatus =
      r.status === "due" && r.due_date && String(r.due_date) < todayKey ? "overdue" : r.status;
    return {
      ...r,
      status: effStatus,
      clinic_name: orgMap.get(String(r.organization_id)) || session.businessName || "Clinic",
    };
  });

  const counts = {
    completed: records.filter((r: any) => r.status === "completed").length,
    due: records.filter((r: any) => r.status === "due" || r.status === "scheduled").length,
    overdue: records.filter((r: any) => r.status === "overdue").length,
  };

  return NextResponse.json({ records, counts }, { headers: NO_STORE_HEADERS });
}
