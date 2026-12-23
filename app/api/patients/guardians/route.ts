import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";

const relationships = new Set(["child", "parent", "spouse", "relative", "other"]);
const guardianSelect = "id,patient_id,guardian_name,guardian_phone,relationship,verification_status,verified_at,created_at,updated_at";
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

async function context() {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) return { ...gate, canManage: false as const };
  return { ...gate, canManage: true as const };
}

export async function POST(request: Request) {
  const ctx = await context();
  if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const { supabase, organization } = ctx;

  const payload = await request.json().catch(() => ({})) as { patientId?: string; guardianName?: string; guardianPhone?: string; relationship?: string; staffVerified?: boolean };
  const patientId = clean(payload.patientId);
  const guardianName = clean(payload.guardianName);
  const guardianPhone = clean(payload.guardianPhone);
  const relationship = clean(payload.relationship);
  const normalizedPhone = guardianPhone.replace(/[^0-9]/g, "");
  if (!patientId || guardianName.length < 2 || guardianName.length > 120) return NextResponse.json({ error: "Enter a valid contact name." }, { status: 400 });
  if (normalizedPhone.length < 10 || normalizedPhone.length > 15) return NextResponse.json({ error: "Enter a valid mobile number with country code." }, { status: 400 });
  if (!relationships.has(relationship)) return NextResponse.json({ error: "Choose a valid relationship." }, { status: 400 });
  const { data: patient } = await supabase.from("patient_profiles").select("id").eq("id", patientId).eq("organization_id", organization.id).maybeSingle();
  if (!patient) return NextResponse.json({ error: "Patient not found." }, { status: 404 });

  const verificationStatus = payload.staffVerified ? "staff_verified" : "unverified";
  const { data: existingLinks, error: lookupError } = await supabase
    .from("patient_guardian_links")
    .select("id,guardian_phone")
    .eq("organization_id", organization.id)
    .eq("patient_id", patientId);
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 400 });
  const existing = existingLinks?.find((link) => String(link.guardian_phone ?? "").replace(/[^0-9]/g, "") === normalizedPhone);
  const values = {
    organization_id: organization.id,
    patient_id: patientId,
    guardian_name: guardianName,
    guardian_phone: normalizedPhone,
    relationship,
    verification_status: verificationStatus,
    verified_at: payload.staffVerified ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const query = existing
    ? supabase.from("patient_guardian_links").update(values).eq("id", existing.id).eq("organization_id", organization.id)
    : supabase.from("patient_guardian_links").insert(values);
  const { data: guardian, error } = await query.select(guardianSelect).single();
  if (error || !guardian) return NextResponse.json({ error: error?.message ?? "Booking contact could not be saved." }, { status: 400 });
  return NextResponse.json({ guardian });
}

export async function DELETE(request: Request) {
  const ctx = await context();
  if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const { supabase, organization } = ctx;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Booking contact is required." }, { status: 400 });
  const { error } = await supabase.from("patient_guardian_links").delete().eq("id", id).eq("organization_id", organization.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ deleted: true });
}
