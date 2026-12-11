import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ACTIVE_ORG_COOKIE, getWorkspace } from "@/lib/workspace";
import { queueDoctorWhatsAppMessage } from "@/lib/network/doctor-whatsapp";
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

  const [orgRes, myDocRes, clinicLinksRes, resourcesRes] = await Promise.all([
    db.from("organizations").select("id, name, cln_code").eq("id", organization.id).maybeSingle(),
    db.from("network_doctors").select("*").eq("user_id", user.id).maybeSingle(),
    db
      .from("doctor_clinic_links")
      .select("id, doctor_id, organization_id, resource_id, role, status, payment_mode, travel_buffer_mins, schedule_json, created_at, doctor:network_doctors(id, doc_code, full_name, specialty, personal_bot_active)")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false }),
    db
      .from("booking_resources")
      .select("id, name, resource_type")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name", { ascending: true }),
  ]);

  let myDoctorLinks: Array<Record<string, unknown>> = [];
  if (myDocRes.data?.id) {
    const [{ data }] = await Promise.all([
      db
        .from("doctor_clinic_links")
        .select("id, doctor_id, organization_id, resource_id, role, status, payment_mode, travel_buffer_mins, schedule_json, org:organizations(id, name, cln_code)")
        .eq("doctor_id", myDocRes.data.id)
        .order("created_at", { ascending: false }),
      db
        .from("network_doctors")
        .update({ last_active_at: new Date().toISOString() })
        .eq("id", myDocRes.data.id),
    ]);
    myDoctorLinks = (data as Array<Record<string, unknown>>) ?? [];
  }

  return NextResponse.json({
    organization: orgRes.data ?? { id: organization.id, name: organization.name, cln_code: null },
    my_doctor: myDocRes.data ?? null,
    clinic_links: clinicLinksRes.data ?? [],
    my_doctor_links: myDoctorLinks,
    clinic_resources: resourcesRes.data ?? [],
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

  if (action === "lookup_doc_by_code") {
    const docCode = String(body.doc_code ?? "").trim().toUpperCase();
    if (!docCode) return NextResponse.json({ error: "DOC-ID is required." }, { status: 400 });

    const { data: doc } = await db
      .from("network_doctors")
      .select("id, doc_code, full_name, specialty, claim_status")
      .eq("doc_code", docCode)
      .maybeSingle();

    if (!doc) {
      return NextResponse.json({ error: `Doctor ID ${docCode} not found on Synthycon Network.` }, { status: 404 });
    }

    return NextResponse.json({ ok: true, doctor: doc });
  }

  if (action === "bulk_provision_doctors") {
    const items = Array.isArray(body.doctors) ? (body.doctors as Array<Record<string, unknown>>) : [];
    if (items.length === 0) {
      return NextResponse.json({ error: "At least one doctor entry is required." }, { status: 400 });
    }

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com").replace(/\/+$/, "");
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.NOTIFICATION_FROM_EMAIL || "Synthycon <notifications@omnirelay.in>";
    const provisioned: Array<{ full_name: string; doc_code: string; status: string; reused_existing: boolean }> = [];

    for (const raw of items.slice(0, 50)) {
      const inputCode = String(raw.doc_code ?? "").trim().toUpperCase();
      const rawName = String(raw.full_name ?? "").trim();
      const rawSpecialty = String(raw.specialty ?? "General Medicine").trim() || "General Medicine";
      const rawEmail = String(raw.email ?? "").trim().toLowerCase() || null;
      const digits = String(raw.phone_e164 ?? "").replace(/\D/g, "");
      const normalizedPhone = digits.length === 10 ? `+91${digits}` : digits.length > 10 ? `+${digits}` : null;
      const role = raw.role === "owner" ? "owner" : "visiting";
      const paymentMode = role === "owner" ? "online_and_offline" : "pay_at_clinic";
      const travelBuffer = Math.max(0, Math.min(180, Number(raw.travel_buffer_mins ?? 30)));
      const startTime = String(raw.start_time ?? "10:00").trim();
      const endTime = String(raw.end_time ?? "18:00").trim();
      const weekdays = Array.isArray(raw.weekdays) && raw.weekdays.length > 0
        ? raw.weekdays.map(Number).filter((d) => d >= 0 && d <= 6)
        : [1, 2, 3, 4, 5, 6];

      let docRow: { id: string; doc_code: string; full_name: string; claim_status?: string; email?: string | null } | null = null;
      let reusedExisting = false;

      if (inputCode) {
        const { data } = await db
          .from("network_doctors")
          .select("id, doc_code, full_name, claim_status, email")
          .eq("doc_code", inputCode)
          .maybeSingle();
        if (data) {
          docRow = data;
          reusedExisting = true;
        }
      }

      if (!docRow && normalizedPhone) {
        const { data } = await db
          .from("network_doctors")
          .select("id, doc_code, full_name, claim_status, email")
          .eq("phone_e164", normalizedPhone)
          .maybeSingle();
        if (data) {
          docRow = data;
          reusedExisting = true;
        }
      }

      if (!docRow) {
        if (!rawName) continue;
        const { data: inserted, error: docErr } = await db
          .from("network_doctors")
          .insert({
            user_id: null,
            doc_code: "",
            full_name: rawName,
            specialty: rawSpecialty,
            phone_e164: normalizedPhone,
            email: rawEmail,
            claim_status: "unclaimed",
          })
          .select("id, doc_code, full_name, claim_status, email")
          .single();
        if (docErr || !inserted) continue;
        docRow = inserted;
      }

      const displayName = rawName || docRow.full_name;
      const { data: existingRes } = await db
        .from("booking_resources")
        .select("id")
        .eq("organization_id", organization.id)
        .ilike("name", displayName)
        .limit(1)
        .maybeSingle();

      let resourceId = existingRes?.id ? String(existingRes.id) : null;
      if (!resourceId) {
        const { data: createdRes } = await db
          .from("booking_resources")
          .insert({
            organization_id: organization.id,
            name: displayName,
            resource_type: "doctor",
            timezone: "Asia/Kolkata",
            active: true,
          })
          .select("id")
          .single();
        resourceId = createdRes?.id ? String(createdRes.id) : null;
      }

      if (resourceId && (rawEmail || normalizedPhone)) {
        await db.from("provider_profiles").upsert(
          {
            organization_id: organization.id,
            resource_id: resourceId,
            display_name: displayName,
            specialty: rawSpecialty,
            email: rawEmail,
            phone: normalizedPhone,
          },
          { onConflict: "resource_id" }
        );
      }

      if (resourceId && startTime && endTime && startTime < endTime) {
        const { data: existingRules } = await db
          .from("availability_rules")
          .select("id")
          .eq("resource_id", resourceId)
          .limit(1);
        if (!existingRules || existingRules.length === 0) {
          await db.from("availability_rules").insert(
            weekdays.map((weekday) => ({
              organization_id: organization.id,
              resource_id: resourceId,
              location_id: null,
              weekday,
              start_time: startTime,
              end_time: endTime,
              slot_interval_minutes: 15,
              active: true,
            }))
          );
        }
      }

      const linkStatus = docRow.claim_status === "claimed" && reusedExisting ? "pending" : "active";
      await db.from("doctor_clinic_links").upsert(
        {
          doctor_id: docRow.id,
          organization_id: organization.id,
          resource_id: resourceId,
          role,
          status: linkStatus,
          payment_mode: paymentMode,
          travel_buffer_mins: travelBuffer,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "doctor_id,organization_id" }
      );

      const claimUrl = `${appUrl}/onboarding?doc=${encodeURIComponent(docRow.doc_code)}`;
      const clnCode = String((organization as { cln_code?: string | null }).cln_code ?? "");
      const doctorNameWithoutPrefix = displayName.replace(/^dr\.?\s+/i, "").trim() || displayName;

      if (normalizedPhone) {
        await queueDoctorWhatsAppMessage({
          admin: db,
          organizationId: organization.id,
          doctorName: displayName,
          doctorPhone: normalizedPhone,
          eventType: "doctor_doc_id_welcome",
          bodyParams: [
            doctorNameWithoutPrefix,
            organization.name || "Synthycon Clinic",
            clnCode || "Synthycon Network",
            docRow.doc_code,
            claimUrl,
          ],
          fallbackText: `Hello Dr. ${doctorNameWithoutPrefix}, ${organization.name} has onboarded you on Synthycon.\nYour Portable Doctor ID: *${docRow.doc_code}*\nClaim & sync all your clinics: ${claimUrl}`,
          source: "doctor_doc_id_welcome",
        }).catch(() => false);
      }

      if (apiKey && (rawEmail || docRow.email)) {
        const recipient = rawEmail || String(docRow.email);
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient],
            subject: `Your Synthycon Doctor ID: ${docRow.doc_code} (${organization.name})`,
            html: `<p>Hello Dr. ${doctorNameWithoutPrefix},</p><p><strong>${organization.name}</strong> has added your OPD schedule on Synthycon.</p><p><strong>Your Portable Doctor ID:</strong> <code>${docRow.doc_code}</code></p><p><a href="${claimUrl}">Click here to open Synthycon &amp; claim your Doctor ID</a> (you can also install the app from the browser menu).</p>`,
          }),
        }).catch(() => null);
      }

      provisioned.push({
        full_name: displayName,
        doc_code: docRow.doc_code,
        status: linkStatus,
        reused_existing: reusedExisting,
      });
    }

    return NextResponse.json({ ok: true, provisioned });
  }

  if (action === "invite_doc_by_code") {
    const docCode = String(body.doc_code ?? "").trim().toUpperCase();
    const role = body.role === "owner" ? "owner" : "visiting";
    const paymentMode = role === "owner" ? "online_and_offline" : "pay_at_clinic";
    const travelBuffer = Math.max(0, Math.min(180, Number(body.travel_buffer_mins ?? 30)));
    const resourceId = typeof body.resource_id === "string" && body.resource_id.trim() ? body.resource_id.trim() : null;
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
          resource_id: resourceId,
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

  if (action === "map_resource") {
    const linkId = String(body.link_id ?? "").trim();
    const resourceId = typeof body.resource_id === "string" && body.resource_id.trim() ? body.resource_id.trim() : null;
    if (!linkId) return NextResponse.json({ error: "Link ID is required." }, { status: 400 });

    const { data: link, error } = await db
      .from("doctor_clinic_links")
      .update({ resource_id: resourceId, updated_at: new Date().toISOString() })
      .eq("id", linkId)
      .eq("organization_id", organization.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 409 });

    // Backfill upcoming appointments on this resource so cross-clinic lock & Holiday Cascade see them immediately
    if (resourceId && link?.doctor_id && link?.status === "active") {
      await db
        .from("appointments")
        .update({ network_doctor_id: link.doctor_id })
        .eq("organization_id", organization.id)
        .eq("resource_id", resourceId)
        .is("network_doctor_id", null)
        .in("status", ["pending", "confirmed"]);
    }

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

    const [{ data: linkRow }, { data: myDoc }] = await Promise.all([
      db.from("doctor_clinic_links").select("id, doctor_id, organization_id, resource_id").eq("id", linkId).maybeSingle(),
      db.from("network_doctors").select("id").eq("user_id", user.id).maybeSingle(),
    ]);
    if (!linkRow) return NextResponse.json({ error: "Link not found." }, { status: 404 });

    const isClinicOwner = linkRow.organization_id === organization.id;
    const isTargetDoctor = Boolean(myDoc?.id && linkRow.doctor_id === myDoc.id);
    if (!isClinicOwner && !isTargetDoctor) {
      return NextResponse.json({ error: "Not authorized to update this network link." }, { status: 403 });
    }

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

    let exceptionsCreated = 0;
    if (action === "apply_holiday_cascade") {
      if (rows.length > 0) {
        const ids = rows.map((r: any) => String(r.id));
        await db
          .from("appointments")
          .update({ reschedule_status: "awaiting_patient_choice", updated_at: new Date().toISOString() })
          .in("id", ids);
      }

      // Block future slots across selected (or all) active linked chambers
      let linksQuery = db
        .from("doctor_clinic_links")
        .select("organization_id, resource_id")
        .eq("doctor_id", myDoc.id)
        .eq("status", "active")
        .not("resource_id", "is", null);

      if (orgIds.length > 0) {
        linksQuery = linksQuery.in("organization_id", orgIds);
      }

      const { data: activeLinks } = await linksQuery;
      const exceptionRows = (activeLinks ?? [])
        .filter((l: any) => l.resource_id)
        .map((l: any) => ({
          organization_id: l.organization_id,
          resource_id: l.resource_id,
          starts_at: new Date(startIso).toISOString(),
          ends_at: new Date(endIso).toISOString(),
          exception_type: "holiday",
          reason: "Doctor holiday cascade",
          status: "active",
          created_by: user.id,
        }));

      if (exceptionRows.length > 0) {
        const { error: excErr } = await db.from("schedule_exceptions").insert(exceptionRows);
        if (!excErr) exceptionsCreated = exceptionRows.length;
      }
    }

    return NextResponse.json({
      ok: true,
      applied: action === "apply_holiday_cascade",
      total_affected: rows.length,
      exceptions_created: exceptionsCreated,
      clinic_breakdown: Array.from(byClinic.values()),
    });
  }

  if (action === "switch_clinic") {
    const targetOrgId = String(body.organization_id ?? "").trim();
    if (!targetOrgId) return NextResponse.json({ error: "Organization ID is required." }, { status: 400 });

    const [{ data: agentMatch }, { data: myDoc }] = await Promise.all([
      db
        .from("agents")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("organization_id", targetOrgId)
        .eq("ai", false)
        .limit(1)
        .maybeSingle(),
      db.from("network_doctors").select("id").eq("user_id", user.id).maybeSingle(),
    ]);

    let authorized = Boolean(agentMatch?.organization_id);
    if (!authorized && myDoc?.id) {
      const { data: linkMatch } = await db
        .from("doctor_clinic_links")
        .select("organization_id")
        .eq("doctor_id", myDoc.id)
        .eq("organization_id", targetOrgId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      authorized = Boolean(linkMatch?.organization_id);
    }

    if (!authorized) {
      return NextResponse.json({ error: "Not authorized to switch to this clinic." }, { status: 403 });
    }

    const res = NextResponse.json({ ok: true, organization_id: targetOrgId });
    res.cookies.set(ACTIVE_ORG_COOKIE, targetOrgId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
