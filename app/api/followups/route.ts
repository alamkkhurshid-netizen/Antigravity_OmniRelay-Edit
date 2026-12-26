import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { normalizeIndianPhoneOrNull } from "@/lib/encounters/mom-types";

const VALID_TYPES = new Set([
  "critical_followup",
  "vaccination",
  "routine_followup",
  "lab_review",
  "chronic_care",
  "post_procedure",
]);

const VALID_PRIORITIES = new Set(["normal", "high", "critical"]);
const VALID_STATUSES = new Set(["pending", "notified", "booked", "completed", "cancelled"]);

export async function GET(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization } = gate;

  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId");
  const status = searchParams.get("status");

  let query = supabase
    .from("patient_followups")
    .select("*")
    .eq("organization_id", organization.id)
    .order("due_at", { ascending: true })
    .limit(100);

  if (patientId) query = query.eq("patient_id", patientId);
  if (status && VALID_STATUSES.has(status)) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ followups: data ?? [] });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization } = gate;

  const body = await request.json().catch(() => ({}));
  const patientId = body.patientId ? String(body.patientId).trim() : null;
  const patientName = String(body.patientName ?? "").trim();
  const rawPhone = String(body.patientPhone ?? "").trim();
  const normalizedPhone = normalizeIndianPhoneOrNull(rawPhone);
  const followupType = String(body.followupType ?? "routine_followup").trim();
  const priority = VALID_PRIORITIES.has(String(body.priority)) ? String(body.priority) : "high";
  const dueAt = String(body.dueAt ?? "").trim();

  if (!patientName || !normalizedPhone) {
    return NextResponse.json({ error: "Patient name and valid 10-digit mobile are required." }, { status: 400 });
  }
  if (!VALID_TYPES.has(followupType)) {
    return NextResponse.json({ error: "Invalid follow-up case type." }, { status: 400 });
  }
  if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) {
    return NextResponse.json({ error: "Valid due date/time is required." }, { status: 400 });
  }
  if (patientId) {
    const { data: ownedPatient } = await supabase
      .from("patient_profiles")
      .select("id")
      .eq("id", patientId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!ownedPatient) {
      return NextResponse.json({ error: "Patient not found in this organization." }, { status: 404 });
    }
  }

  const { data, error } = await supabase
    .from("patient_followups")
    .insert({
      organization_id: organization.id,
      patient_id: patientId,
      patient_name: patientName.slice(0, 120),
      patient_phone: normalizedPhone,
      doctor_name: body.doctorName ? String(body.doctorName).trim().slice(0, 120) : null,
      followup_type: followupType,
      vaccine_name: body.vaccineName ? String(body.vaccineName).trim() : null,
      dose_number: body.doseNumber ? String(body.doseNumber).trim() : null,
      reason: body.reason ? String(body.reason).trim() : null,
      due_at: new Date(dueAt).toISOString(),
      priority,
      status: "pending",
      appointment_id: body.appointmentId || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Failed to schedule follow-up." }, { status: 400 });
  }

  return NextResponse.json({ followup: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization } = gate;

  const body = await request.json().catch(() => ({}));
  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "").trim();
  if (!id || !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Valid follow-up id and status are required." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("patient_followups")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", organization.id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "Update failed." }, { status: 400 });
  }
  return NextResponse.json({ followup: data });
}
