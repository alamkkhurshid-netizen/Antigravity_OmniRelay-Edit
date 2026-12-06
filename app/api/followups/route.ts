import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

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
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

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
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const patientName = String(body.patientName ?? "").trim();
  const patientPhone = String(body.patientPhone ?? "").trim();
  const followupType = String(body.followupType ?? "routine_followup").trim();
  const priority = VALID_PRIORITIES.has(String(body.priority)) ? String(body.priority) : "high";
  const dueAt = String(body.dueAt ?? "").trim();

  if (!patientName || !patientPhone) {
    return NextResponse.json({ error: "Patient name and phone are required." }, { status: 400 });
  }
  if (!VALID_TYPES.has(followupType)) {
    return NextResponse.json({ error: "Invalid follow-up case type." }, { status: 400 });
  }
  if (!dueAt || Number.isNaN(new Date(dueAt).getTime())) {
    return NextResponse.json({ error: "Valid due date/time is required." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("patient_followups")
    .insert({
      organization_id: organization.id,
      patient_id: body.patientId || null,
      patient_name: patientName,
      patient_phone: patientPhone,
      doctor_name: body.doctorName ? String(body.doctorName).trim() : null,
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
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !organization) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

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
