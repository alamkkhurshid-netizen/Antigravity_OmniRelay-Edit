import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

type CrmConfirmMedInput = {
  medicine_name?: string;
  dosage?: string;
  frequency?: string;
  duration_days?: number | null;
  meal_timing?: string;
  catalog_entry_id?: number | null;
  salt_composition?: string | null;
  confirmed?: boolean;
};

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { supabase, organization, user } = gate;

  const body = (await request.json().catch(() => ({}))) as {
    patientId?: string;
    appointmentId?: string | null;
    diagnosis?: string | null;
    advice?: string | null;
    items?: CrmConfirmMedInput[];
  };

  const patientId = String(body.patientId ?? "").trim();
  if (!UUID_RE.test(patientId)) {
    return NextResponse.json({ error: "Valid patientId is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > 15) {
    return NextResponse.json(
      { error: "Select between 1 and 15 verified medicines." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (items.some((i) => i?.confirmed !== true)) {
    return NextResponse.json(
      { error: "Every digitized medicine must be explicitly confirmed before saving." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { data: patient } = await supabase
    .from("patient_profiles")
    .select("id")
    .eq("id", patientId)
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (!patient) {
    return NextResponse.json({ error: "Patient not found in this clinic." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  let appointmentId: string | null = null;
  if (body.appointmentId && UUID_RE.test(body.appointmentId)) {
    const { data: appt } = await supabase
      .from("appointments")
      .select("id")
      .eq("id", body.appointmentId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (appt?.id) appointmentId = String(appt.id);
  }

  const rxNumber = `RX-SCAN-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const { data: rx, error: rxErr } = await supabase
    .from("prescriptions")
    .insert({
      organization_id: organization.id,
      patient_id: patientId,
      appointment_id: appointmentId,
      prescription_number: rxNumber,
      status: "issued",
      diagnosis: body.diagnosis ? String(body.diagnosis).trim().slice(0, 240) : "Digitized Prescription",
      advice: body.advice ? String(body.advice).trim().slice(0, 400) : null,
      created_by: user.id,
    })
    .select("id, prescription_number, issued_at")
    .single();

  if (rxErr || !rx) {
    return NextResponse.json(
      { error: rxErr?.message ?? "Could not save digitized prescription." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  if (items.some((i) => !String(i?.dosage ?? "").trim() || !String(i?.frequency ?? "").trim())) {
    return NextResponse.json(
      { error: "Explicit dosage and frequency are required for every medicine before issuing." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rows = items
    .map((item, idx) => ({
      organization_id: organization.id,
      prescription_id: rx.id,
      medicine_name: String(item.medicine_name ?? "").trim().slice(0, 140),
      dosage: String(item.dosage ?? "").trim().slice(0, 60),
      frequency: String(item.frequency ?? "").trim().slice(0, 40),
      duration:
        typeof item.duration_days === "number" && item.duration_days > 0
          ? `${item.duration_days} days`
          : null,
      instructions:
        item.meal_timing === "before_meal"
          ? "Before meal"
          : item.meal_timing === "after_meal"
            ? "After meal"
            : null,
      sort_order: idx,
      catalog_entry_id: typeof item.catalog_entry_id === "number" ? item.catalog_entry_id : null,
      medicine_source: typeof item.catalog_entry_id === "number" ? "cdci_flat" : "manual",
      catalogue_snapshot: item.salt_composition
        ? { generic_name: item.salt_composition, verified_by_human: true }
        : { verified_by_human: true },
    }))
    .filter((r) => r.medicine_name.length > 0 && r.dosage.length > 0 && r.frequency.length > 0);

  if (rows.length === 0) {
    await supabase.from("prescriptions").delete().eq("id", rx.id).eq("organization_id", organization.id);
    return NextResponse.json(
      { error: "No valid medicine rows with dosage and frequency provided." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { error: itemsErr } = await supabase.from("prescription_items").insert(rows);
  if (itemsErr) {
    await supabase.from("prescriptions").delete().eq("id", rx.id).eq("organization_id", organization.id);
    return NextResponse.json(
      { error: "Could not insert digitized prescription items." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({
    ok: true,
    prescription: rx,
    saved_count: rows.length,
  });
}
