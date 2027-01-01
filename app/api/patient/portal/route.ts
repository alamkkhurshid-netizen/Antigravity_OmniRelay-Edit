import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import { signClinicalObjectUrl } from "@/lib/storage/clinical-vault";
import { processBookingRefundForAppointment } from "@/lib/billing/cashfree-refunds";
import { notifyStaffAndDoctorBookingEmail } from "@/lib/email/booking-notifications";
import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

const headers = { "Cache-Control": "no-store, max-age=0", "Referrer-Policy": "no-referrer" };
const cookieName = "omnirelay_patient_session";
const deviceCookieName = "omnirelay_care_device";

function cookieValue(request: Request, targetName = cookieName) {
  const cookie = request.headers.get("cookie") ?? "";
  const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${targetName}=`));
  return value ? decodeURIComponent(value.slice(targetName.length + 1)) : "";
}

function buildDemoPortalPayload() {
  const now = Date.now();
  const upcomingStart = new Date(now + 42 * 3600 * 1000).toISOString();
  const upcomingEnd = new Date(now + 42.5 * 3600 * 1000).toISOString();
  const pastStart = new Date(now - 9 * 24 * 3600 * 1000).toISOString();
  const pastEnd = new Date(now - 9 * 24 * 3600 * 1000 + 1800 * 1000).toISOString();
  const followUp = new Date(now + 7 * 24 * 3600 * 1000).toISOString();

  return {
    scope: "all",
    is_demo: true,
    expires_at: new Date(now + 24 * 3600 * 1000).toISOString(),
    business: "Aurelia Medicity · Kolkata",
    organization: {
      id: "demo-org",
      name: "Aurelia Medicity · Kolkata",
      slug: "aurelia-medicity",
      locality: "Salt Lake Sector V, Kolkata",
      pincode: "700091",
    },
    primary_doctor: "Aarav Sengupta (MD)",
    patient: {
      full_name: "Aarav Sharma (Preview Patient)",
      age: 34,
      locality: "Salt Lake Sector V",
      pincode: "700091",
      phone: "+91 98300 00000",
    },
    appointments: [
      {
        id: "demo-apt-upcoming",
        starts_at: upcomingStart,
        ends_at: upcomingEnd,
        status: "confirmed",
        payment_status: "paid",
        payment: { mode: "full_online", amount_paise: 80000, currency: "INR", status: "paid", paid_at: pastStart },
        service_id: "demo-svc-1",
        location_id: "demo-loc-1",
        resource_id: "demo-doc-1",
        service: "Follow-Up Consultation & Report Review",
        location: "Main Chamber · Desk 4, Salt Lake",
        provider: "Dr. Aarav Sengupta (MD)",
        slug: "aurelia-medicity",
      },
      {
        id: "demo-apt-past",
        starts_at: pastStart,
        ends_at: pastEnd,
        status: "completed",
        payment_status: "paid",
        payment: null,
        service_id: "demo-svc-1",
        location_id: "demo-loc-1",
        resource_id: "demo-doc-1",
        service: "First OPD Consultation",
        location: "Main Chamber · Desk 4, Salt Lake",
        provider: "Dr. Aarav Sengupta (MD)",
        slug: "aurelia-medicity",
      },
    ],
    visits: [
      {
        id: "demo-visit-1",
        occurred_at: pastStart,
        encounter_type: "OPD Consultation",
        follow_up_at: followUp,
        follow_up_status: "scheduled",
      },
    ],
    prescriptions: [
      {
        id: "demo-rx-1",
        prescription_number: "SYN-RX-2026-014",
        issued_at: pastStart,
        diagnosis: "Acid Peptic Discomfort · Glycemic Monitoring",
        advice: "Have dinner 2 hours before sleep, walk 20 mins daily, upload fasting sugar report before review.",
        tests_requested: "FBS, PPBS, HbA1c, LFT",
        follow_up_at: followUp,
        items: [
          {
            medicine_name: "Tab. Pan-D (Pantoprazole 40mg + Domperidone)",
            dosage: "1 Tab",
            frequency: "1-0-0",
            duration: "14 Days",
            instructions: "Before breakfast with lukewarm water",
          },
          {
            medicine_name: "Cap. Enterogermina Probiotic",
            dosage: "1 Cap",
            frequency: "1-0-1",
            duration: "5 Days",
            instructions: "After lunch and dinner",
          },
          {
            medicine_name: "Tab. Metformin XR 500mg",
            dosage: "1 Tab",
            frequency: "0-0-1",
            duration: "30 Days",
            instructions: "After dinner",
          },
        ],
      },
    ],
    care_plans: [
      {
        id: "demo-plan-1",
        title: "7-Day Fasting Blood Sugar & Gut Recovery Protocol",
        plan_type: "chronic_care",
        status: "active",
        starts_on: pastStart,
        target_date: followUp,
        next_review_at: upcomingStart,
        reminder_status: "scheduled",
        reminder_scheduled_for: upcomingStart,
      },
    ],
    documents: [
      {
        id: "demo-doc-1",
        title: "Digital Prescription #SYN-RX-2026-014.pdf",
        document_type: "prescription",
        storage_path: "",
        file_url: null,
        mime_type: "application/pdf",
        file_size_bytes: 184320,
        uploaded_by_patient: false,
        doctor_name: "Dr. Aarav Sengupta (MD)",
        clinic_name: "Aurelia Medicity · Kolkata",
        organization_id: "demo-org-aurelia",
        doctor_remark: "Reviewed by Dr. Sengupta — continue morning dose and repeat HbA1c in 7 days.",
        reviewed_by: "Dr. Aarav Sengupta (MD)",
        reviewed_at: pastStart,
        created_at: pastStart,
      },
      {
        id: "demo-doc-2",
        title: "Fasting Lipid & HbA1c Report.pdf",
        document_type: "lab_report",
        storage_path: "",
        file_url: null,
        mime_type: "application/pdf",
        file_size_bytes: 412000,
        uploaded_by_patient: true,
        doctor_name: "Dr. Aarav Sengupta (MD)",
        clinic_name: "Aurelia Medicity · Kolkata",
        organization_id: "demo-org-aurelia",
        doctor_remark: "Received on Care Vault. Will discuss values at Friday review.",
        reviewed_by: "Dr. Aarav Sengupta (MD)",
        reviewed_at: pastStart,
        created_at: pastStart,
      },
      {
        id: "demo-doc-3",
        title: "12-Lead ECG & Lipid Baseline.pdf",
        document_type: "imaging",
        storage_path: "",
        file_url: null,
        mime_type: "application/pdf",
        file_size_bytes: 305120,
        uploaded_by_patient: true,
        doctor_name: "Dr. Ishita Sen",
        clinic_name: "Aurelia Medicity · Kolkata",
        organization_id: "demo-org-aurelia",
        doctor_remark: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: pastStart,
      },
    ],
    doctor_messages: [
      {
        id: "demo-msg-1",
        document_id: "demo-doc-2",
        document_title: "Fasting Lipid & HbA1c Report.pdf",
        doctor_name: "Dr. Aarav Sengupta (MD)",
        clinic_name: "Aurelia Medicity · Kolkata",
        message: "Please upload your repeat fasting blood report before Friday 11:00 AM so I can finalize your next 30-day dose.",
        is_read: false,
        created_at: pastStart,
      },
    ],
    consultation_moms: [
      {
        id: "demo-mom-1",
        occurred_at: pastStart,
        encounter_type: "consultation",
        clinic_name: "Aurelia Medicity · Kolkata",
        doctor_name: "Dr. Aarav Sengupta (MD)",
        duration_sec: 410,
        mom_summary: {
          chief_complaint: "Post-viral dry cough & fasting glucose review",
          clinical_reasoning: "Airway irritation recovering steadily; repeat HbA1c requested in 7 days before adjusting Metformin.",
          verbal_advice_lifestyle: [
            "Take warm steam inhalation twice daily before bed",
            "Walk 20 minutes after dinner and limit late-night sweets",
          ],
          warning_signs_explained: ["Return earlier if fever exceeds 101°F or breathing feels tight"],
          follow_up_plan: "Review with repeat HbA1c & Lipid report on Friday at 11:00 AM",
          suggested_follow_up_days: 7,
          generated_at: pastStart,
        },
      },
    ],
    data_requests: [],
  };
}

export async function GET(request: Request) {
  const linkToken = new URL(request.url).searchParams.get("token") ?? "";
  if (linkToken === "demo-portal") {
    const accept = (request.headers.get("accept") ?? "").toLowerCase();
    if (accept.includes("text/html")) {
      return NextResponse.redirect(new URL("/patient?demo=portal", request.url), 307);
    }
    return NextResponse.json(buildDemoPortalPayload(), { headers });
  }
  let sessionToken = cookieValue(request);
  const deviceToken = cookieValue(request, deviceCookieName);
  if (!sessionToken && !/^[a-f0-9]{64}$/.test(linkToken)) {
    return NextResponse.json({ error: "This secure link is invalid or has expired." }, { status: 400, headers });
  }
  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: "Secure access is temporarily unavailable." }, { status: 503, headers });
  let expiresAt = "";
  let issuedDeviceToken = "";
  if (/^[a-f0-9]{64}$/.test(linkToken) && linkToken !== sessionToken) {
    const { data: exchange, error: exchangeError } = await admin.rpc("exchange_patient_portal_link_v2", {
      p_token: linkToken,
      p_device_token: deviceToken || null,
    });
    if (!exchangeError && exchange?.requires_otp) {
      return NextResponse.json(
        {
          requiresDeviceOtp: true,
          maskedPhone: String(exchange.masked_phone ?? ""),
          clinicName: String(exchange.clinic_name ?? "Clinic"),
          bookingSlug: exchange.booking_slug ? String(exchange.booking_slug) : null,
          error: "Verify the 6-digit WhatsApp OTP sent to the registered patient number to open Care Pass on this new device.",
        },
        { status: 401, headers }
      );
    }
    const nextToken = String(exchange?.access_token ?? "");
    const nextExp = String(exchange?.expires_at ?? "");
    if (!exchangeError && /^[a-f0-9]{64}$/.test(nextToken)) {
      sessionToken = nextToken;
      expiresAt = nextExp;
      if (exchange?.device_token) issuedDeviceToken = String(exchange.device_token);
    } else if (!sessionToken) {
      return NextResponse.json({ error: "This secure link is invalid, expired, or already used." }, { status: 403, headers });
    }
  }
  const { data, error } = await admin.rpc("get_patient_portal", { p_token: sessionToken });
  if (error || !data) return NextResponse.json({ error: "This secure link is invalid or has expired." }, { status: 403, headers });
  const portalScope = String((data as Record<string, any>)?.scope ?? "all");
  const deviceTrusted = Boolean((data as Record<string, any>)?.device_trusted);
  const { data: dataRequests } = await admin.rpc("get_patient_data_requests_from_portal", { p_token: sessionToken });
  const patientId = String((data as Record<string, any>)?.patient?.id ?? "");
  const patientOrgId = String((data as Record<string, any>)?.organization?.id ?? "");
  const patientPhoneRaw = String((data as Record<string, any>)?.patient?.phone ?? "");
  const phoneDigits = patientPhoneRaw.replace(/\D/g, "");
  const patientLast10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : "";
  const canReadRecords =
    deviceTrusted &&
    (portalScope === "records" || portalScope === "all" || portalScope === "bookings");
  let enrichedDocs = canReadRecords ? ((data as Record<string, any>)?.documents ?? []) : [];
  let doctorMessages: Array<Record<string, unknown>> = [];
  let consultationMoms: Array<Record<string, unknown>> = [];
  if (patientId && canReadRecords) {
    let allPatientIds = [patientId];
    const { data: selfProf } = await admin
      .from("patient_profiles")
      .select("id, organization_id, identity_status")
      .eq("id", patientId)
      .maybeSingle();

    const isIdentityVerified =
      selfProf?.identity_status === "verified" || selfProf?.identity_status === "staff_verified";

    if (patientLast10.length === 10 && isIdentityVerified) {
      const { data: siblingProfiles } = await admin
        .from("patient_profiles")
        .select("id")
        .in("identity_status", ["verified", "staff_verified"])
        .ilike("phone", `%${patientLast10}`)
        .limit(20);
      if (Array.isArray(siblingProfiles) && siblingProfiles.length > 0) {
        allPatientIds = Array.from(new Set([patientId, ...siblingProfiles.map((p: any) => String(p.id))]));
      }
    }

    let docsQuery = await admin
      .from("patient_documents")
      .select("id, organization_id, patient_id, document_type, title, storage_bucket, storage_path, mime_type, file_size_bytes, doctor_name, doctor_remark, reviewed_by, reviewed_at, ocr_status, parsed_summary, abnormal_count, critical_flag, created_at")
      .in("patient_id", allPatientIds)
      .order("created_at", { ascending: false })
      .limit(50);

    if (docsQuery.error && /column|schema cache/i.test(docsQuery.error.message || "")) {
      docsQuery = (await admin
        .from("patient_documents")
        .select("id, organization_id, patient_id, document_type, title, storage_bucket, storage_path, mime_type, file_size_bytes, doctor_name, doctor_remark, reviewed_by, reviewed_at, created_at")
        .in("patient_id", allPatientIds)
        .order("created_at", { ascending: false })
        .limit(50)) as typeof docsQuery;
    }

    const encMomQuery = await admin
      .from("patient_encounters")
      .select("id, organization_id, appointment_id, occurred_at, encounter_type, diagnosis, mom_summary, transcript_duration_sec")
      .in("patient_id", allPatientIds)
      .eq("share_mom_with_patient", true)
      .not("mom_summary", "is", null)
      .order("occurred_at", { ascending: false })
      .limit(10);

    const encMomRows = encMomQuery.error ? [] : (encMomQuery.data ?? []);

    const [docsRes, msgsRes] = await Promise.all([
      Promise.resolve(docsQuery),
      admin
        .from("patient_doctor_messages")
        .select("id, organization_id, document_id, doctor_name, message, is_read, created_at")
        .in("patient_id", allPatientIds)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    const extraOrgIds = new Set<string>();
    for (const d of docsRes.data ?? []) {
      if (d.organization_id) extraOrgIds.add(String(d.organization_id));
    }
    for (const m of msgsRes.data ?? []) {
      if (m.organization_id) extraOrgIds.add(String(m.organization_id));
    }
    for (const em of encMomRows) {
      if (em.organization_id) extraOrgIds.add(String(em.organization_id));
    }
    if (patientOrgId) extraOrgIds.add(patientOrgId);
    const allOrgIds = Array.from(extraOrgIds);
    const { data: docOrgs } = allOrgIds.length
      ? await admin.from("organizations").select("id, name").in("id", allOrgIds)
      : { data: [] as any[] };
    const orgNameMap = new Map<string, string>((docOrgs ?? []).map((o: any) => [String(o.id), String(o.name)]));
    const fallbackDocName = (data as Record<string, any>)?.primary_doctor
      ? `Dr. ${(data as Record<string, any>).primary_doctor}`
      : "Attending Doctor";
    const fallbackClinicName = String((data as Record<string, any>)?.business ?? "Clinic");

    if (Array.isArray(docsRes.data) && docsRes.data.length > 0) {
      enrichedDocs = await Promise.all(
        docsRes.data.map(async (d: any) => {
          let signedFileUrl: string | null = null;
          if (d.storage_path) {
            const signed = await signClinicalObjectUrl({
              supabaseOrAdmin: admin,
              storageBucket: d.storage_bucket,
              storagePath: d.storage_path,
              expiresInSeconds: 900,
            });
            if (signed) signedFileUrl = signed;
          }
          return {
            id: d.id,
            organization_id: d.organization_id,
            document_type: d.document_type,
            title: d.title,
            mime_type: d.mime_type,
            file_size_bytes: d.file_size_bytes,
            doctor_name: d.doctor_name || d.reviewed_by || fallbackDocName,
            doctor_remark: d.doctor_remark ?? null,
            reviewed_by: d.reviewed_by ?? null,
            reviewed_at: d.reviewed_at ?? null,
            uploaded_by_patient: Boolean(d.uploaded_by_patient ?? false),
            ocr_status: d.ocr_status ?? "none",
            parsed_summary: d.parsed_summary ?? null,
            abnormal_count: d.abnormal_count ?? 0,
            critical_flag: Boolean(d.critical_flag),
            created_at: d.created_at,
            file_url: signedFileUrl,
            clinic_name: orgNameMap.get(String(d.organization_id)) || fallbackClinicName,
          };
        })
      );
    }
    const docTitleMap = new Map<string, string>(
      (enrichedDocs ?? []).map((d: any) => [String(d.id), String(d.title)])
    );
    const docClinicMap = new Map<string, string>(
      (enrichedDocs ?? []).map((d: any) => [String(d.id), String(d.clinic_name || "")])
    );
    doctorMessages = (msgsRes.data ?? []).map((m: any) => ({
      ...m,
      document_title: m.document_id ? docTitleMap.get(String(m.document_id)) || null : null,
      clinic_name:
        (m.organization_id ? orgNameMap.get(String(m.organization_id)) : "") ||
        (m.document_id ? docClinicMap.get(String(m.document_id)) : "") ||
        fallbackClinicName,
    }));
    const momApptIds = Array.from(
      new Set(encMomRows.map((em: any) => em.appointment_id).filter(Boolean).map(String))
    );
    const { data: momAppts } = momApptIds.length
      ? await admin
          .from("appointments")
          .select("id, resource:booking_resources(name)")
          .in("id", momApptIds)
      : { data: [] as any[] };
    const momDoctorByAppt = new Map<string, string>();
    for (const a of momAppts ?? []) {
      const rName = String((a as { resource?: { name?: string } | null }).resource?.name ?? "").trim();
      if (rName) momDoctorByAppt.set(String(a.id), rName);
    }

    // Never return transcript_text to patient portal — only sanitized mom_summary when shared explicitly
    consultationMoms = encMomRows.map((e: any) => {
      const linkedApptDoc = e.appointment_id ? momDoctorByAppt.get(String(e.appointment_id)) : "";
      const isPrimaryOrg = !e.organization_id || String(e.organization_id) === patientOrgId;
      return {
        id: e.id,
        occurred_at: e.occurred_at,
        encounter_type: e.encounter_type,
        clinic_name: (e.organization_id ? orgNameMap.get(String(e.organization_id)) : "") || fallbackClinicName,
        doctor_name: linkedApptDoc || (isPrimaryOrg ? fallbackDocName : "Attending Doctor"),
        duration_sec: e.transcript_duration_sec ?? null,
        mom_summary: e.mom_summary,
      };
    });
  }
  const response = NextResponse.json(
    { ...data, documents: enrichedDocs, doctor_messages: doctorMessages, consultation_moms: consultationMoms, data_requests: dataRequests ?? [] },
    { headers }
  );
  const longCookieExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  if (expiresAt) {
    response.cookies.set(cookieName, sessionToken, {
      httpOnly: true, secure: true, sameSite: "strict", path: "/",
      expires: longCookieExpiry,
    });
  }
  if (issuedDeviceToken) {
    response.cookies.set(deviceCookieName, issuedDeviceToken, {
      httpOnly: true, secure: true, sameSite: "strict", path: "/",
      expires: longCookieExpiry,
    });
  }
  return response;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { action?: string; appointmentId?: string; startsAt?: string; requestType?: string; summary?: string };
  const sessionToken = cookieValue(request);
  if (!/^[a-f0-9]{64}$/.test(sessionToken)) {
    return NextResponse.json({ error: "Invalid secure request." }, { status: 400, headers });
  }
  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: "Secure access is temporarily unavailable." }, { status: 503, headers });
  if (body.action === "mark_pwa_installed") {
    const { data: pwaRes } = await admin.rpc("mark_care_pass_pwa_installed", { p_token: sessionToken });
    return NextResponse.json({ ok: Boolean((pwaRes as any)?.ok ?? true) }, { headers });
  }
  if (body.action === "data_request") {
    if (!new Set(["access_export", "correction", "consent_withdrawal", "erasure"]).has(body.requestType ?? "") || typeof body.summary !== "string" || body.summary.trim().length < 5 || body.summary.trim().length > 1000) return NextResponse.json({ error: "Choose a request type and provide a short description." }, { status: 400, headers });
    const { data, error } = await admin.rpc("create_patient_data_request_from_portal", { p_token: sessionToken, p_request_type: body.requestType, p_summary: body.summary.trim() });
    if (error) return NextResponse.json({ error: "Could not submit privacy request." }, { status: 409, headers });
    return NextResponse.json({ ok: true, request: data }, { headers });
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.appointmentId ?? "")) {
    return NextResponse.json({ error: "Invalid appointment identifier." }, { status: 400, headers });
  }
  const requestName = body.action === "cancel" ? "patient_portal_cancel" : body.action === "reschedule" ? "patient_portal_reschedule" : "";
  if (!requestName) return NextResponse.json({ error: "Unsupported action." }, { status: 400, headers });
  if (requestName === "patient_portal_reschedule" && (!body.startsAt || Number.isNaN(Date.parse(body.startsAt)))) {
    return NextResponse.json({ error: "Invalid target date/time." }, { status: 400, headers });
  }
  const args = requestName === "patient_portal_cancel"
    ? { p_token: sessionToken, p_appointment_id: body.appointmentId }
    : { p_token: sessionToken, p_appointment_id: body.appointmentId, p_starts_at: body.startsAt };
  const { error } = await admin.rpc(requestName, args);
  if (error) return NextResponse.json({ error: error.message }, { status: 409, headers });
  let refundResult: Record<string, unknown> | null = null;
  if (requestName === "patient_portal_cancel" && body.appointmentId) {
    const nowIso = new Date().toISOString();
    const { data: cancelledAppt } = await admin
      .from("appointments")
      .select("organization_id")
      .eq("id", body.appointmentId)
      .maybeSingle();

    refundResult = (await processBookingRefundForAppointment(admin, body.appointmentId).catch((err) => {
      console.warn("[Patient Portal Cancel] Refund execution failed:", err);
      return null;
    })) as unknown as Record<string, unknown> | null;
    await Promise.allSettled([
      admin
        .from("immunization_records")
        .update({ status: "due", booking_appointment_id: null, updated_at: nowIso })
        .eq("booking_appointment_id", body.appointmentId)
        .eq("status", "scheduled"),
      admin
        .from("patient_followups")
        .update({ status: "pending", appointment_id: null, updated_at: nowIso })
        .eq("appointment_id", body.appointmentId)
        .eq("status", "booked"),
      ...(cancelledAppt?.organization_id
        ? [
            notifyStaffAndDoctorBookingEmail(admin, {
              organizationId: cancelledAppt.organization_id,
              appointmentId: body.appointmentId,
              action: "cancelled",
            }),
            triggerSlotOpenedBackfill(admin, {
              organizationId: cancelledAppt.organization_id,
              appointmentId: body.appointmentId,
            }),
          ]
        : []),
    ]);
  }
  return NextResponse.json({ ok: true, ...(refundResult ? { refund: refundResult } : {}) }, { headers });
}

export async function DELETE(request: Request) {
  const sessionToken = cookieValue(request);
  const admin = adminClient();
  if (admin && /^[a-f0-9]{64}$/.test(sessionToken)) {
    const { error: revokeErr } = await admin.rpc("revoke_patient_portal_session", { p_token: sessionToken });
    if (revokeErr) {
      return NextResponse.json({ error: "Could not revoke session." }, { status: 500, headers });
    }
  }
  const response = NextResponse.json({ ok: true }, { headers });
  response.cookies.set(cookieName, "", {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", expires: new Date(0),
  });
  response.cookies.set(deviceCookieName, "", {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", expires: new Date(0),
  });
  return response;
}
