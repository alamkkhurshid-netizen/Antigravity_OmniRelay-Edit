import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getWorkspace } from "@/lib/workspace";
import { supabaseUrl } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function GET() {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });

  const db = adminClient() ?? supabase;

  const [orgRes, myDocRes, clinicLinksRes] = await Promise.all([
    db.from("organizations").select("id, name, cln_code").eq("id", organization.id).maybeSingle(),
    db.from("network_doctors").select("*").eq("user_id", user.id).maybeSingle(),
    db
      .from("doctor_clinic_links")
      .select("id, doctor_id, organization_id, resource_id, role, status, payment_mode, travel_buffer_mins, schedule_json, created_at, doctor:network_doctors(id, doc_code, full_name, specialty, personal_bot_active)")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false }),
  ]);

  let myDoctorLinks: Array<Record<string, unknown>> = [];
  if (myDocRes.data?.id) {
    const { data } = await db
      .from("doctor_clinic_links")
      .select("id, doctor_id, organization_id, resource_id, role, status, payment_mode, travel_buffer_mins, schedule_json, org:organizations(id, name, cln_code)")
      .eq("doctor_id", myDocRes.data.id)
      .order("created_at", { ascending: false });
    myDoctorLinks = (data as Array<Record<string, unknown>>) ?? [];
  }

  return NextResponse.json({
    organization: orgRes.data ?? { id: organization.id, name: organization.name, cln_code: null },
    my_doctor: myDocRes.data ?? null,
    clinic_links: clinicLinksRes.data ?? [],
    my_doctor_links: myDoctorLinks,
  });
}

export async function POST(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });

  const db = adminClient() ?? supabase;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");

  if (action === "register_doctor_profile") {
    const fullName = String(body.full_name ?? user.email?.split("@")[0] ?? "Doctor").trim();
    const specialty = String(body.specialty ?? "General Medicine").trim();
    const phone = String(body.phone_e164 ?? "").trim() || null;
    const personalBotActive = Boolean(body.personal_bot_active ?? false);

    const { data: existing } = await db
      .from("network_doctors")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (existing) {
      const { data: updated, error } = await db
        .from("network_doctors")
        .update({
          full_name: fullName,
          specialty,
          phone_e164: phone,
          personal_bot_active: personalBotActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 409 });
      return NextResponse.json({ ok: true, doctor: updated });
    }

    const { data: created, error } = await db
      .from("network_doctors")
      .insert({
        user_id: user.id,
        doc_code: "",
        full_name: fullName,
        specialty,
        phone_e164: phone,
        personal_bot_active: personalBotActive,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ok: true, doctor: created });
  }

  if (action === "invite_doc_by_code") {
    const docCode = String(body.doc_code ?? "").trim().toUpperCase();
    const role = body.role === "owner" ? "owner" : "visiting";
    const paymentMode = role === "owner" ? "online_and_offline" : "pay_at_clinic";
    const travelBuffer = Math.max(0, Math.min(180, Number(body.travel_buffer_mins ?? 30)));
    if (!docCode) return NextResponse.json({ error: "DOC-ID is required." }, { status: 400 });

    const { data: doc } = await db
      .from("network_doctors")
      .select("id, doc_code, full_name")
      .eq("doc_code", docCode)
      .maybeSingle();

    if (!doc) {
      return NextResponse.json({ error: `Doctor ID ${docCode} not found on Synthycon Network.` }, { status: 404 });
    }

    const { data: link, error } = await db
      .from("doctor_clinic_links")
      .upsert(
        {
          doctor_id: doc.id,
          organization_id: organization.id,
          role,
          status: "pending",
          payment_mode: paymentMode,
          travel_buffer_mins: travelBuffer,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "doctor_id,organization_id" }
      )
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ok: true, link });
  }

  if (action === "link_clinic_by_code") {
    const clnCode = String(body.cln_code ?? "").trim().toUpperCase();
    if (!clnCode) return NextResponse.json({ error: "CLN-ID is required." }, { status: 400 });

    const { data: myDoc } = await db.from("network_doctors").select("id").eq("user_id", user.id).maybeSingle();
    if (!myDoc) return NextResponse.json({ error: "Create your DOC-ID profile first." }, { status: 400 });

    const { data: targetOrg } = await db
      .from("organizations")
      .select("id, name, cln_code")
      .eq("cln_code", clnCode)
      .maybeSingle();

    if (!targetOrg) {
      return NextResponse.json({ error: `Clinic ID ${clnCode} not found on Synthycon Network.` }, { status: 404 });
    }

    const { data: link, error } = await db
      .from("doctor_clinic_links")
      .upsert(
        {
          doctor_id: myDoc.id,
          organization_id: targetOrg.id,
          role: "visiting",
          status: "pending",
          payment_mode: "pay_at_clinic",
          travel_buffer_mins: 30,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "doctor_id,organization_id" }
      )
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ok: true, link });
  }

  if (action === "respond_link") {
    const linkId = String(body.link_id ?? "").trim();
    const status = body.status === "active" ? "active" : "revoked";
    if (!linkId) return NextResponse.json({ error: "Link ID is required." }, { status: 400 });

    const { data: updated, error } = await db
      .from("doctor_clinic_links")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", linkId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ok: true, link: updated });
  }

  if (action === "preview_holiday_impact" || action === "apply_holiday_cascade") {
    const startIso = String(body.start_iso ?? "").trim();
    const endIso = String(body.end_iso ?? "").trim();
    const orgIds = Array.isArray(body.organization_ids) ? body.organization_ids.map(String) : [];

    const { data: myDoc } = await db.from("network_doctors").select("id").eq("user_id", user.id).maybeSingle();
    if (!myDoc || !startIso || !endIso) {
      return NextResponse.json({ error: "Doctor profile and holiday range are required." }, { status: 400 });
    }

    let query = db
      .from("appointments")
      .select("id, organization_id, starts_at, org:organizations(name)")
      .eq("network_doctor_id", myDoc.id)
      .in("status", ["pending", "confirmed"])
      .gte("starts_at", startIso)
      .lte("starts_at", endIso);

    if (orgIds.length > 0) {
      query = query.in("organization_id", orgIds);
    }

    const { data: impacted } = await query;
    const rows = impacted ?? [];

    const byClinic = new Map<string, { organization_id: string; clinic_name: string; count: number }>();
    for (const r of rows as any[]) {
      const oid = String(r.organization_id);
      const orgObj = Array.isArray(r.org) ? r.org[0] : r.org;
      const entry = byClinic.get(oid) ?? {
        organization_id: oid,
        clinic_name: String(orgObj?.name ?? "Clinic"),
        count: 0,
      };
      entry.count += 1;
      byClinic.set(oid, entry);
    }

    if (action === "apply_holiday_cascade" && rows.length > 0) {
      const ids = rows.map((r: any) => String(r.id));
      await db
        .from("appointments")
        .update({ reschedule_status: "awaiting_patient_choice", updated_at: new Date().toISOString() })
        .in("id", ids);
    }

    return NextResponse.json({
      ok: true,
      applied: action === "apply_holiday_cascade",
      total_affected: rows.length,
      clinic_breakdown: Array.from(byClinic.values()),
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
