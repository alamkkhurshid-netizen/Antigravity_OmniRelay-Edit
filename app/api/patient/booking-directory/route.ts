import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  UUID_RE,
  createServiceAdminClient,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";

export const dynamic = "force-dynamic";

const headers = NO_STORE_HEADERS;

function buildDemoDirectory() {
  const now = new Date();
  const slotDates = Array.from({ length: 5 }, (_, dIdx) => {
    const d = new Date(now.getTime() + (dIdx + 1) * 86400 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });

  const clinics = [
    {
      organization_id: "demo-org-aurelia",
      cln_code: "CLN-KOL-001",
      name: "Aurelia Medicity · Kolkata",
      slug: "aurelia-medicity",
      locality: "Salt Lake Sector V, Kolkata",
      pincode: "700091",
      phone: "+91 93304 83304",
      locations: [
        {
          id: "demo-loc-1",
          name: "Main Chamber · Salt Lake Sector V",
          address: { line1: "Plot DN-12, Sector V", city: "Kolkata", postal_code: "700091" },
          phone: "+91 93304 83304",
        },
      ],
      services: [
        { id: "demo-svc-1", name: "Follow-Up Consultation & Report Review", duration_minutes: 20, price_paise: 80000, payment_mode: "pay_at_location" },
        { id: "demo-svc-2", name: "First OPD Consultation", duration_minutes: 30, price_paise: 120000, payment_mode: "pay_at_location" },
        { id: "demo-svc-3", name: "Comprehensive Diabetes & Metabolic Panel", duration_minutes: 30, price_paise: 180000, payment_mode: "pay_at_location" },
      ],
      resources: [
        {
          id: "demo-doc-1",
          name: "Dr. Aarav Sengupta (MD)",
          specialization: "Internal Medicine & Diabetology",
          doc_code: "DOC-KOL-014",
        },
        {
          id: "demo-doc-2",
          name: "Dr. Ishita Sen",
          specialization: "Cardiology & Preventive Health",
          doc_code: "DOC-KOL-029",
        },
      ],
      assignments: [
        {
          resource_id: "demo-doc-1",
          location_id: "demo-loc-1",
          services: [
            { service_id: "demo-svc-1", payment_mode: "pay_at_location" },
            { service_id: "demo-svc-2", payment_mode: "pay_at_location" },
          ],
        },
        {
          resource_id: "demo-doc-2",
          location_id: "demo-loc-1",
          services: [
            { service_id: "demo-svc-2", payment_mode: "pay_at_location" },
            { service_id: "demo-svc-3", payment_mode: "pay_at_location" },
          ],
        },
      ],
    },
    {
      organization_id: "demo-org-citydiag",
      cln_code: "CLN-KOL-009",
      name: "City Diagnostics & Speciality · Park Street",
      slug: "city-diagnostics-kolkata",
      locality: "Park Street, Kolkata",
      pincode: "700016",
      phone: "+91 98300 11223",
      locations: [
        {
          id: "demo-loc-2",
          name: "Park Street Speciality Wing",
          address: { line1: "42B Park Street", city: "Kolkata", postal_code: "700016" },
          phone: "+91 98300 11223",
        },
      ],
      services: [
        { id: "demo-svc-4", name: "Evening Chamber Consultation", duration_minutes: 20, price_paise: 100000, payment_mode: "pay_at_location" },
        { id: "demo-svc-5", name: "Fasting Lipid + HbA1c Screening", duration_minutes: 15, price_paise: 145000, payment_mode: "pay_at_location" },
      ],
      resources: [
        {
          id: "demo-doc-1-park",
          name: "Dr. Aarav Sengupta (MD)",
          specialization: "Internal Medicine & Diabetology",
          doc_code: "DOC-KOL-014",
        },
      ],
      assignments: [
        {
          resource_id: "demo-doc-1-park",
          location_id: "demo-loc-2",
          services: [
            { service_id: "demo-svc-4", payment_mode: "pay_at_location" },
            { service_id: "demo-svc-5", payment_mode: "pay_at_location" },
          ],
        },
      ],
    },
  ];

  const doctors = [
    {
      key: "DOC-KOL-014",
      doc_code: "DOC-KOL-014",
      full_name: "Dr. Aarav Sengupta (MD)",
      specialty: "Internal Medicine & Diabetology",
      phone_e164: "+91 98301 55440",
      chambers: [
        {
          organization_id: "demo-org-aurelia",
          clinic_name: "Aurelia Medicity · Kolkata",
          clinic_slug: "aurelia-medicity",
          cln_code: "CLN-KOL-001",
          role: "owner",
          payment_mode: "online_and_offline",
          location_id: "demo-loc-1",
          chamber_name: "Main Chamber · Salt Lake Sector V",
          locality: "Salt Lake Sector V, Kolkata",
          pincode: "700091",
          phone: "+91 93304 83304",
          resource_id: "demo-doc-1",
          services: clinics[0].services.slice(0, 2),
        },
        {
          organization_id: "demo-org-citydiag",
          clinic_name: "City Diagnostics & Speciality · Park Street",
          clinic_slug: "city-diagnostics-kolkata",
          cln_code: "CLN-KOL-009",
          role: "visiting",
          payment_mode: "pay_at_clinic",
          location_id: "demo-loc-2",
          chamber_name: "Park Street Speciality Wing",
          locality: "Park Street, Kolkata",
          pincode: "700016",
          phone: "+91 98300 11223",
          resource_id: "demo-doc-1-park",
          services: clinics[1].services,
        },
      ],
    },
    {
      key: "DOC-KOL-029",
      doc_code: "DOC-KOL-029",
      full_name: "Dr. Ishita Sen",
      specialty: "Cardiology & Preventive Health",
      phone_e164: "+91 98302 66771",
      chambers: [
        {
          organization_id: "demo-org-aurelia",
          clinic_name: "Aurelia Medicity · Kolkata",
          clinic_slug: "aurelia-medicity",
          cln_code: "CLN-KOL-001",
          role: "owner",
          payment_mode: "online_and_offline",
          location_id: "demo-loc-1",
          chamber_name: "Main Chamber · Salt Lake Sector V",
          locality: "Salt Lake Sector V, Kolkata",
          pincode: "700091",
          phone: "+91 93304 83304",
          resource_id: "demo-doc-2",
          services: clinics[0].services.slice(1),
        },
      ],
    },
  ];

  return {
    clinics,
    doctors,
    demoDates: slotDates,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("demo") === "portal" || url.searchParams.get("token") === "demo-portal") {
    return NextResponse.json(buildDemoDirectory(), { headers });
  }

  try {
    const admin = createServiceAdminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers });

    const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "all"]));
    if (!session) {
      return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers });
    }
    if (session.forbiddenScope) {
      return NextResponse.json({ error: "Session scope does not allow booking access." }, { status: 403, headers });
    }

    const patientProf = session.patient;
    const portalData = session.portalData;

    // Collect all linked organization IDs from profile + verified cross-clinic appointments
    const orgIdSet = new Set<string>([session.organizationId]);
    const visitedDoctorsByRes = new Map<string, { name: string; orgId: string }>();

    const { last10 } = normalizeCanonicalPhone(patientProf.phone);
    if (last10.length === 10) {
      const { data: appts } = await admin
        .from("appointments")
        .select("organization_id, resource_id, network_doctor_id, resource:booking_resources(id, name)")
        .neq("status", "cancelled")
        .ilike("customer_phone", `%${last10}`)
        .limit(40);
      for (const a of appts ?? []) {
        if (a.organization_id) orgIdSet.add(a.organization_id);
        const resObj = Array.isArray((a as any).resource) ? (a as any).resource[0] : (a as any).resource;
        if (a.resource_id && resObj?.name) {
          visitedDoctorsByRes.set(String(a.resource_id), {
            name: String(resObj.name),
            orgId: String(a.organization_id),
          });
        }
      }
    }

    const orgIds = Array.from(orgIdSet);
    const [{ data: bpRows }, { data: linkRows }] = await Promise.all([
      admin.from("booking_pages").select("organization_id, slug, active").in("organization_id", orgIds).eq("active", true),
      admin
        .from("doctor_clinic_links")
        .select("doctor_id, organization_id, resource_id, role, status, payment_mode, doctor:network_doctors(id, doc_code, full_name, specialty), org:organizations(id, name, cln_code)")
        .in("organization_id", orgIds)
        .eq("status", "active"),
    ]);

    const slugByOrg = new Map<string, string>();
    for (const bp of bpRows ?? []) {
      if (!slugByOrg.has(bp.organization_id)) slugByOrg.set(bp.organization_id, bp.slug);
    }

    const matchedDoctorIds = Array.from(
      new Set((linkRows ?? []).map((l: any) => l.doctor_id).filter(Boolean))
    );

    const allDocChambersRes =
      matchedDoctorIds.length > 0
        ? await admin
            .from("doctor_clinic_links")
            .select("doctor_id, organization_id, resource_id, role, status, payment_mode, doctor:network_doctors(id, doc_code, full_name, specialty), org:organizations(id, name, cln_code)")
            .in("doctor_id", matchedDoctorIds)
            .eq("status", "active")
        : { data: [] as any[] };

    const allLinks = (allDocChambersRes.data && allDocChambersRes.data.length > 0 ? allDocChambersRes.data : linkRows) ?? [];
    for (const l of allLinks as any[]) {
      if (l.organization_id) orgIdSet.add(String(l.organization_id));
    }

    const fullOrgIds = Array.from(orgIdSet);
    const [{ data: orgRows }, { data: extraBpRows }] = fullOrgIds.length
      ? await Promise.all([
          admin.from("organizations").select("id, name, cln_code").in("id", fullOrgIds),
          admin.from("booking_pages").select("organization_id, slug, active").in("organization_id", fullOrgIds).eq("active", true),
        ])
      : [{ data: [] as any[] }, { data: [] as any[] }];

    for (const bp of extraBpRows ?? []) {
      if (!slugByOrg.has(bp.organization_id)) slugByOrg.set(bp.organization_id, bp.slug);
    }

    // Hydrate public booking page details (locations, services, resources, assignments) per slug
    const pageByOrg = new Map<string, any>();
    await Promise.all(
      Array.from(slugByOrg.entries()).map(async ([oid, slug]) => {
        const { data: pubPage } = await admin.rpc("get_public_booking_page", { p_slug: slug });
        if (pubPage) pageByOrg.set(oid, pubPage);
      })
    );

    const clinics = fullOrgIds.map((oid) => {
      const orgRow = (orgRows ?? []).find((o: any) => o.id === oid) as any;
      const pubPage = pageByOrg.get(oid);
      const firstLoc = pubPage?.locations?.[0];
      const addrObj = firstLoc?.address || {};
      const locality =
        [addrObj.line1, addrObj.city].filter(Boolean).join(", ") ||
        portalData?.organization?.locality ||
        "";
      return {
        organization_id: oid,
        cln_code: orgRow?.cln_code || null,
        name: orgRow?.name || pubPage?.business?.name || portalData?.business || "Clinic",
        slug: slugByOrg.get(oid) || pubPage?.slug || "",
        locality,
        pincode: addrObj.postal_code || portalData?.organization?.pincode || "",
        phone: firstLoc?.phone || "",
        locations: pubPage?.locations ?? [],
        services: pubPage?.services ?? [],
        resources: pubPage?.resources ?? [],
        assignments: pubPage?.assignments ?? [],
      };
    });

    // Build Doctor 360 directory with all mapped chambers (never exposing personal phone_e164)
    const doctorMap = new Map<string, any>();
    for (const l of allLinks as any[]) {
      const docObj = Array.isArray(l.doctor) ? l.doctor[0] : l.doctor;
      const orgObj = Array.isArray(l.org) ? l.org[0] : l.org;
      if (!docObj?.id) continue;

      const clinicInfo = clinics.find((c) => c.organization_id === l.organization_id);
      const clinicServices = clinicInfo?.services ?? [];
      const matchingLoc =
        clinicInfo?.assignments?.find((a: any) => a.resource_id === l.resource_id)?.location_id ||
        clinicInfo?.locations?.[0]?.id ||
        null;

      if (!doctorMap.has(docObj.id)) {
        doctorMap.set(docObj.id, {
          key: docObj.doc_code || docObj.id,
          doctor_id: docObj.id,
          doc_code: docObj.doc_code || null,
          full_name: docObj.full_name,
          specialty: docObj.specialty || "General Practice",
          chambers: [],
        });
      }

      const entry = doctorMap.get(docObj.id);
      const alreadyAdded = entry.chambers.some(
        (ch: any) => ch.organization_id === l.organization_id && ch.resource_id === l.resource_id
      );
      if (!alreadyAdded) {
        entry.chambers.push({
          organization_id: l.organization_id,
          clinic_name: orgObj?.name || clinicInfo?.name || "Clinic",
          clinic_slug: clinicInfo?.slug || "",
          cln_code: orgObj?.cln_code || clinicInfo?.cln_code || null,
          role: l.role || "owner",
          payment_mode: l.payment_mode || "online_and_offline",
          location_id: matchingLoc,
          chamber_name: clinicInfo?.locations?.[0]?.name || orgObj?.name || "Main Chamber",
          locality: clinicInfo?.locality || "",
          pincode: clinicInfo?.pincode || "",
          phone: clinicInfo?.phone || "",
          resource_id: l.resource_id,
          services: clinicServices,
        });
      }
    }

    if (doctorMap.size === 0 && clinics.length > 0) {
      const c0 = clinics[0];
      const res0 = c0.resources?.[0];
      doctorMap.set("primary-doc", {
        key: "primary-doc",
        doc_code: null,
        full_name: res0?.name || portalData.primary_doctor || "Attending Doctor",
        specialty: res0?.specialization || "Specialist Care",
        chambers: [
          {
            organization_id: c0.organization_id,
            clinic_name: c0.name,
            clinic_slug: c0.slug,
            cln_code: c0.cln_code,
            role: "owner",
            payment_mode: "pay_at_clinic",
            location_id: c0.locations?.[0]?.id || null,
            chamber_name: c0.locations?.[0]?.name || c0.name,
            locality: c0.locality,
            pincode: c0.pincode,
            phone: c0.phone,
            resource_id: res0?.id || null,
            services: c0.services,
          },
        ],
      });
    }

    return NextResponse.json(
      {
        clinics,
        doctors: Array.from(doctorMap.values()),
      },
      { headers }
    );
  } catch (err) {
    console.error("[PATIENT_BOOKING_DIR_GET]", err);
    return NextResponse.json({ error: "Failed to load directory." }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      demo?: boolean;
      slug?: string;
      organization_id?: string;
      resource_id?: string;
      location_id?: string;
      service_id?: string;
      starts_at?: string;
      for_whom?: "self" | "other";
      patient_name?: string;
      patient_phone?: string;
      relation?: string;
      contact_name?: string;
      contact_phone?: string;
      care_consent?: boolean;
      care_communications_consent?: boolean;
      family_member_id?: string | null;
      immunization_record_ids?: string[];
      pre_screen?: {
        fever_today?: boolean;
        known_allergy?: boolean;
        prior_reaction?: boolean;
      };
      notes?: string;
      service_name?: string;
      clinic_name?: string;
      doctor_name?: string;
      location_name?: string;
    };

    const parsedStartsAt = body.starts_at ? Date.parse(body.starts_at) : Number.NaN;
    if (!body.starts_at || Number.isNaN(parsedStartsAt)) {
      return NextResponse.json({ error: "Please choose a valid appointment date & time." }, { status: 400, headers });
    }

    if (body.demo === true) {
      return NextResponse.json(
        {
          ok: true,
          preview: true,
          booking_reference: `OMNI-DEMO${Math.floor(1000 + Math.random() * 9000)}`,
          appointment: {
            id: `demo-apt-${Date.now()}`,
            starts_at: body.starts_at,
            ends_at: new Date(parsedStartsAt + 30 * 60000).toISOString(),
            status: "confirmed",
            payment_status: "pay_at_clinic",
            payment: null,
            service_id: body.service_id || "demo-svc-1",
            location_id: body.location_id || "demo-loc-1",
            resource_id: body.resource_id || "demo-doc-1",
            service: body.service_name || "Consultation",
            location: body.location_name || body.clinic_name || "Main Chamber",
            provider: body.doctor_name || "Attending Doctor",
            slug: body.slug || "aurelia-medicity",
            patient_label: body.for_whom === "other" ? `${body.patient_name || "Family"} (${body.relation || "Family"})` : "Self",
          },
        },
        { headers }
      );
    }

    if (parsedStartsAt <= Date.now()) {
      return NextResponse.json({ error: "Appointment time must be in the future." }, { status: 400, headers });
    }

    const admin = createServiceAdminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers });

    const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "all"]));
    if (!session) {
      return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers });
    }
    if (session.forbiddenScope) {
      return NextResponse.json({ error: "Session scope does not allow booking." }, { status: 403, headers });
    }

    const patientProf = session.patient;
    const pSlug = String(body.slug ?? "").trim();
    const pResource = String(body.resource_id ?? "").trim();
    const pLocation = String(body.location_id ?? "").trim();
    const pService = String(body.service_id ?? "").trim();
    if (!pSlug || !UUID_RE.test(pResource) || !UUID_RE.test(pLocation) || !UUID_RE.test(pService)) {
      return NextResponse.json({ error: "Incomplete or invalid clinic, doctor, or service selection." }, { status: 400, headers });
    }

    const isOther = body.for_whom === "other";
    const allowedRelations = new Set(["self", "child", "parent", "spouse", "relative", "other"]);
    const normalizedRelation = isOther
      ? (allowedRelations.has(String(body.relation ?? "")) ? String(body.relation) : "other")
      : "self";

    const customerName = (isOther ? body.patient_name : patientProf.full_name || body.patient_name || "").trim().slice(0, 120);
    const customerPhone = (isOther ? body.patient_phone : patientProf.phone || body.patient_phone || "").trim().slice(0, 30);
    const contactName = (body.contact_name || patientProf.full_name || customerName).trim().slice(0, 120);
    const contactPhone = (body.contact_phone || patientProf.phone || customerPhone).trim().slice(0, 30);

    if (!customerName || customerPhone.replace(/\D/g, "").length < 10) {
      return NextResponse.json({ error: "Patient name and a valid 10-digit phone number are required." }, { status: 400, headers });
    }

    const effectiveConsent = body.care_consent ?? body.care_communications_consent;
    const requestedImmIds = Array.isArray(body.immunization_record_ids)
      ? body.immunization_record_ids.map((id) => String(id).trim()).filter((id) => UUID_RE.test(id)).slice(0, 10)
      : [];
    const requestedFamId = body.family_member_id && UUID_RE.test(String(body.family_member_id).trim())
      ? String(body.family_member_id).trim()
      : null;

    const { data: created, error: createErr } = await admin.rpc("create_public_appointment_v2", {
      p_slug: pSlug,
      p_resource_id: pResource,
      p_location_id: pLocation,
      p_service_id: pService,
      p_starts_at: body.starts_at,
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_customer_email: patientProf.email || "",
      p_notes: String(body.notes ?? "").trim().slice(0, 300) || (isOther ? `Booked via Care Pass for ${normalizedRelation}` : "Booked via Care Pass"),
      p_intake: {
        care_communications_consent: isOther ? effectiveConsent === true : effectiveConsent !== false,
        marketing_consent: false,
        ...(body.pre_screen ? { vaccine_pre_screen: body.pre_screen } : {}),
      },
    });

    if (createErr || !created) {
      return NextResponse.json({ error: createErr?.message || "Could not reserve slot." }, { status: 409, headers });
    }

    const { error: identErr } = await admin.rpc("attach_public_booking_identity", {
      p_booking_reference: created.booking_reference,
      p_manage_token: created.manage_token,
      p_booking_contact_name: contactName,
      p_booking_contact_phone: contactPhone,
      p_patient_relationship: normalizedRelation,
      p_patient_date_of_birth: null,
    });
    if (identErr) {
      console.warn("[PATIENT_BOOKING_DIR_POST] Identity attach warning:", identErr.message);
    }

    // Closed-loop vaccination linkage (verify caller owns family_member_id & immunization_record_ids)
    if (created.appointment_id && (requestedImmIds.length > 0 || requestedFamId)) {
      let verifiedFamId: string | null = null;
      const callerE164 = normalizeCanonicalPhone(patientProf.phone).e164;
      if (requestedFamId && callerE164.length >= 10) {
        const { data: acct } = await admin
          .from("patient_accounts")
          .select("id")
          .eq("phone_e164", callerE164)
          .maybeSingle();
        if (acct?.id) {
          const { data: fam } = await admin
            .from("patient_family_members")
            .select("id")
            .eq("id", requestedFamId)
            .eq("account_id", acct.id)
            .maybeSingle();
          if (fam?.id) verifiedFamId = String(fam.id);
        }
      }

      let verifiedImmIds: string[] = [];
      if (requestedImmIds.length > 0) {
        const allowedPatientIds = new Set<string>([String(patientProf.id)]);
        const { last10 } = normalizeCanonicalPhone(patientProf.phone);
        const callerVerified =
          patientProf.identity_status === "verified" ||
          patientProf.identity_status === "staff_verified";
        if (callerVerified && last10.length === 10) {
          const { data: linked } = await admin
            .from("patient_profiles")
            .select("id")
            .in("identity_status", ["verified", "staff_verified"])
            .ilike("phone", `%${last10}`)
            .limit(20);
          for (const p of linked ?? []) {
            if (p.id) allowedPatientIds.add(String(p.id));
          }
        }

        const { data: ownedRecs } = await admin
          .from("immunization_records")
          .select("id, followup_id")
          .in("id", requestedImmIds)
          .in("patient_id", Array.from(allowedPatientIds));

        verifiedImmIds = (ownedRecs ?? []).map((r: any) => String(r.id));
        const followupIds = (ownedRecs ?? []).map((r: any) => r.followup_id).filter(Boolean).map(String);

        if (verifiedImmIds.length > 0) {
          await admin
            .from("immunization_records")
            .update({
              booking_appointment_id: created.appointment_id,
              status: "scheduled",
              ...(body.pre_screen ? { pre_screen_notes: body.pre_screen } : {}),
              updated_at: new Date().toISOString(),
            })
            .in("id", verifiedImmIds);
        }
        if (followupIds.length > 0) {
          await admin
            .from("patient_followups")
            .update({
              status: "booked",
              appointment_id: created.appointment_id,
              updated_at: new Date().toISOString(),
            })
            .in("id", followupIds);
        }
      }

      if (verifiedImmIds.length > 0 || verifiedFamId) {
        await admin
          .from("appointments")
          .update({
            ...(verifiedFamId ? { family_member_id: verifiedFamId } : {}),
            ...(verifiedImmIds.length > 0
              ? { immunization_record_ids: verifiedImmIds, visit_category: "vaccination" }
              : {}),
          })
          .eq("id", created.appointment_id);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        booking_reference: created.booking_reference,
        starts_at: created.starts_at,
        appointment: created.appointment_id
          ? {
              id: created.appointment_id,
              starts_at: created.starts_at || body.starts_at,
              ends_at: created.ends_at || new Date(parsedStartsAt + 30 * 60000).toISOString(),
              status: "confirmed",
              payment_status: "pay_at_clinic",
              payment: null,
              service_id: pService,
              location_id: pLocation,
              resource_id: pResource,
              service: body.service_name || "Consultation",
              location: body.location_name || body.clinic_name || "Main Chamber",
              provider: body.doctor_name || "Attending Doctor",
              slug: pSlug,
            }
          : undefined,
      },
      { headers }
    );
  } catch (err) {
    console.error("[PATIENT_BOOKING_DIR_POST]", err);
    return NextResponse.json({ error: "Failed to book appointment." }, { status: 500, headers });
  }
}
