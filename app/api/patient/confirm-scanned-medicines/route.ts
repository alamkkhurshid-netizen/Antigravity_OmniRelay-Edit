import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  UUID_RE,
  createServiceAdminClient,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";

export const dynamic = "force-dynamic";

type ConfirmMedicineInput = {
  medicine_name?: string;
  dosage?: string;
  schedule_times?: string[];
  salt_composition?: string | null;
  confirmed?: boolean;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    items?: ConfirmMedicineInput[];
    source_document_id?: string | null;
    family_member_id?: string | null;
    demo?: boolean;
  };

  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > 12) {
    return NextResponse.json(
      { error: "Select between 1 and 12 verified medicines to activate." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Enforce mandatory explicit confirmation per medicine
  const unconfirmed = items.some((item) => item?.confirmed !== true);
  if (unconfirmed) {
    return NextResponse.json(
      { error: "Every medicine must be explicitly checked and confirmed before saving." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const sanitized = items
    .map((item) => ({
      medicine_name: String(item.medicine_name ?? "")
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, 120),
      dosage: String(item.dosage ?? "1 dose")
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, 60),
      schedule_times: Array.isArray(item.schedule_times)
        ? item.schedule_times
            .map((t) => String(t).trim())
            .filter((t) => /^\d{1,2}:\d{2}$/.test(t))
            .slice(0, 6)
        : ["08:30"],
      salt_composition: item.salt_composition
        ? String(item.salt_composition).trim().slice(0, 160)
        : null,
    }))
    .filter((i) => i.medicine_name.length > 0);

  if (sanitized.length === 0) {
    return NextResponse.json(
      { error: "Valid medicine names are required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (body.demo === true) {
    return NextResponse.json(
      { ok: true, saved_count: sanitized.length, items: sanitized },
      { headers: NO_STORE_HEADERS }
    );
  }

  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "records", "all"]));
  if (!session) {
    return NextResponse.json({ error: "Session expired." }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (session.forbiddenScope) {
    return NextResponse.json(
      { error: "Your link does not allow adding reminders." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const phoneE164 = normalizeCanonicalPhone(session.patient.phone).e164;
  if (!phoneE164) {
    return NextResponse.json(
      { error: "Verified patient phone is required to save reminders." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  let { data: account } = await admin
    .from("patient_accounts")
    .select("id")
    .eq("phone_e164", phoneE164)
    .maybeSingle();

  if (!account) {
    const { data: created } = await admin
      .from("patient_accounts")
      .insert({
        phone_e164: phoneE164,
        full_name: String(session.patient.full_name || "Patient"),
        email: String(session.patient.email || ""),
      })
      .select("id")
      .single();
    account = created;
  }

  if (!account?.id) {
    return NextResponse.json({ error: "Could not resolve Care Pass account." }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const sourceDocId =
    body.source_document_id && UUID_RE.test(body.source_document_id)
      ? body.source_document_id
      : null;

  let familyMemberId: string | null = null;
  if (body.family_member_id && UUID_RE.test(body.family_member_id)) {
    const { data: fm } = await admin
      .from("patient_family_members")
      .select("id")
      .eq("id", body.family_member_id)
      .eq("account_id", account.id)
      .maybeSingle();
    if (fm?.id) familyMemberId = String(fm.id);
  }

  const fullRows = sanitized.map((row) => ({
    account_id: account!.id,
    family_member_id: familyMemberId,
    medicine_name: row.medicine_name,
    dosage: row.dosage,
    schedule_times: row.schedule_times.length > 0 ? row.schedule_times : ["08:30"],
    channel: "push",
    active: true,
    verified_by_human: true,
    source_document_id: sourceDocId,
    salt_composition: row.salt_composition,
  }));

  let insertRes = await admin
    .from("medicine_reminders")
    .insert(fullRows)
    .select("id, medicine_name, dosage, schedule_times, active");

  if (insertRes.error && /column|schema cache/i.test(insertRes.error.message || "")) {
    const fallbackRows = sanitized.map((row) => ({
      account_id: account!.id,
      family_member_id: familyMemberId,
      medicine_name: row.medicine_name,
      dosage: row.dosage,
      schedule_times: row.schedule_times.length > 0 ? row.schedule_times : ["08:30"],
      channel: "push",
      active: true,
    }));
    insertRes = await admin
      .from("medicine_reminders")
      .insert(fallbackRows)
      .select("id, medicine_name, dosage, schedule_times, active");
  }

  if (insertRes.error) {
    return NextResponse.json(
      { error: "Could not activate confirmed reminders." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      saved_count: (insertRes.data ?? []).length,
      reminders: insertRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS }
  );
}
