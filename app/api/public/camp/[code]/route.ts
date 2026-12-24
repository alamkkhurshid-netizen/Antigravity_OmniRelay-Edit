import { NextResponse } from "next/server";
import { createServiceAdminClient, NO_STORE_HEADERS, normalizeCanonicalPhone } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const cleanCode = decodeURIComponent(String(code || "")).trim().toUpperCase();
  if (!/^CAMP-[A-F0-9]{6}$/.test(cleanCode)) {
    return NextResponse.json({ error: "Invalid camp code." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const { data: drive } = await admin
    .from("vaccine_drives")
    .select("id, organization_id, drive_code, title, drive_type, vaccine_name, location_name, drive_date, capacity, status")
    .eq("drive_code", cleanCode)
    .maybeSingle();

  if (!drive) {
    return NextResponse.json({ error: "Vaccination camp not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const [{ data: org }, { count: regCount }] = await Promise.all([
    admin.from("organizations").select("name").eq("id", drive.organization_id).maybeSingle(),
    admin
      .from("immunization_records")
      .select("id", { count: "exact", head: true })
      .eq("drive_id", drive.id),
  ]);

  const registered = regCount ?? 0;
  const spotsRemaining =
    typeof drive.capacity === "number" ? Math.max(0, drive.capacity - registered) : null;

  return NextResponse.json(
    {
      drive: {
        drive_code: drive.drive_code,
        title: drive.title,
        drive_type: drive.drive_type,
        vaccine_name: drive.vaccine_name,
        location_name: drive.location_name,
        drive_date: drive.drive_date,
        status: drive.status,
        clinic_name: org?.name || "Synthycon Clinic",
        spots_remaining: spotsRemaining,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const cleanCode = decodeURIComponent(String(code || "")).trim().toUpperCase();
  if (!/^CAMP-[A-F0-9]{6}$/.test(cleanCode)) {
    return NextResponse.json({ error: "Invalid camp code." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const body = (await request.json().catch(() => ({}))) as {
    fullName?: string;
    phone?: string;
    age?: number | null;
  };
  const fullName = String(body.fullName ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);
  const { e164, last10 } = normalizeCanonicalPhone(body.phone);
  if (!fullName || last10.length !== 10) {
    return NextResponse.json(
      { error: "Full name and valid 10-digit WhatsApp mobile number are required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const { data: drive } = await admin
    .from("vaccine_drives")
    .select("*")
    .eq("drive_code", cleanCode)
    .maybeSingle();

  if (!drive || drive.status === "cancelled" || drive.status === "completed") {
    return NextResponse.json(
      { error: "Registrations are closed for this vaccination camp." },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  if (typeof drive.capacity === "number") {
    const { count: currentReg } = await admin
      .from("immunization_records")
      .select("id", { count: "exact", head: true })
      .eq("drive_id", drive.id);
    if ((currentReg ?? 0) >= drive.capacity) {
      return NextResponse.json(
        { error: "This vaccination camp has reached full capacity." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
  }

  const { data: existingPatient } = await admin
    .from("patient_profiles")
    .select("id")
    .eq("organization_id", drive.organization_id)
    .ilike("phone", `%${last10}`)
    .limit(1)
    .maybeSingle();

  let patientId = existingPatient?.id ? String(existingPatient.id) : "";
  if (!patientId) {
    const ageVal =
      typeof body.age === "number" && body.age >= 0 && body.age <= 120
        ? Math.round(body.age)
        : null;
    const { data: createdPat, error: patErr } = await admin
      .from("patient_profiles")
      .insert({
        organization_id: drive.organization_id,
        full_name: fullName,
        phone: e164,
        age: ageVal,
        source: "vaccine_camp_qr",
      })
      .select("id")
      .single();
    if (patErr || !createdPat?.id) {
      return NextResponse.json({ error: "Could not register attendee profile." }, { status: 500, headers: NO_STORE_HEADERS });
    }
    patientId = String(createdPat.id);
  }

  const { data: dupRec } = await admin
    .from("immunization_records")
    .select("id, status, certificate_code")
    .eq("organization_id", drive.organization_id)
    .eq("drive_id", drive.id)
    .eq("patient_id", patientId)
    .maybeSingle();

  if (dupRec) {
    return NextResponse.json(
      {
        ok: true,
        already_registered: true,
        status: dupRec.status,
        certificate_code: dupRec.certificate_code,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const { data: rec, error: recErr } = await admin
    .from("immunization_records")
    .insert({
      organization_id: drive.organization_id,
      patient_id: patientId,
      drive_id: drive.id,
      schedule_source: "camp",
      vaccine_name: drive.vaccine_name,
      dose_label: "Camp Slot",
      due_date: drive.drive_date,
      status: "scheduled",
      route: "IM",
    })
    .select("id, status")
    .single();

  if (recErr || !rec) {
    return NextResponse.json({ error: "Could not confirm camp slot." }, { status: 500, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { ok: true, already_registered: false, registration_id: rec.id, status: rec.status },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
