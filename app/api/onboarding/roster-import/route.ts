import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { normalizePlanId, SAAS_PLANS } from "@/lib/billing/subscription";

export interface OnboardingDoctorRow {
  doctor_name: string;
  specialization: string;
  department?: string;
  qualifications?: string;
  registration_number?: string;
  experience_years?: number;
  languages?: string[];
  consultation_fee?: number;
  contact_phone?: string;
  contact_email?: string;
  chamber: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  biography?: string;
}

export async function POST(request: Request) {
  const { user, organization: initialOrg, supabase, memberRole: initialRole } = await getWorkspace();
  if (!user) {
    return NextResponse.json(
      { error: "Your sign-in session expired. Please sign in again to save your doctors.", code: "SESSION_EXPIRED" },
      { status: 401 }
    );
  }

  const admin = createAdminClient();
  let organizationId = initialOrg?.id ?? null;
  let memberRole = initialRole;

  if (!organizationId) {
    const { data: fallbackAgent } = await admin
      .from("agents")
      .select("organization_id, extra")
      .eq("user_id", user.id)
      .eq("ai", false)
      .limit(1)
      .maybeSingle();
    if (fallbackAgent?.organization_id) {
      organizationId = fallbackAgent.organization_id;
      memberRole = ((fallbackAgent.extra as Record<string, unknown> | null)?.role as "owner" | "admin" | "member") || "owner";
    }
  }

  if (!organizationId) {
    return NextResponse.json({ error: "Complete Step 2 (Clinic Identity) first so your workspace exists." }, { status: 409 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Owner/Admin required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    rows?: OnboardingDoctorRow[];
    sourceFormat?: "csv" | "json";
    selectedPlan?: string;
    branchCount?: number;
  };

  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0 || rows.length > 200) {
    return NextResponse.json({ error: "Provide between 1 and 200 doctor schedule rows." }, { status: 400 });
  }

  const organization = { id: organizationId };
  const { data: ent } = await admin
    .from("entitlements")
    .select("plan_id, max_workspaces")
    .eq("organization_id", organization.id)
    .maybeSingle();

  const planDef = SAAS_PLANS[normalizePlanId(body.selectedPlan || ent?.plan_id || "starter")];
  const maxAllowedLocations = Math.max(
    ent?.max_workspaces ?? 1,
    planDef.maxLocations,
    Number(body.branchCount || 1),
    35 // Support up to 35 OPD chambers inside a hospital/clinic roster import
  );

  // Clean up uncustomized placeholder provider & any orphaned placeholder DOC link
  const { data: placeholderResources } = await admin
    .from("booking_resources")
    .select("id")
    .eq("organization_id", organization.id)
    .eq("name", "Primary provider");

  if (placeholderResources?.length) {
    const phIds = placeholderResources.map((r) => r.id);
    await admin
      .from("doctor_clinic_links")
      .delete()
      .eq("organization_id", organization.id)
      .in("resource_id", phIds);
    await admin
      .from("booking_resources")
      .delete()
      .eq("organization_id", organization.id)
      .eq("name", "Primary provider");
  }

  // Ensure every referenced chamber exists as an active business_location (up to cap)
  const { data: existingLocs } = await admin
    .from("business_locations")
    .select("id, name")
    .eq("organization_id", organization.id)
    .eq("active", true)
    .order("created_at", { ascending: true });

  const existingByLower = new Map<string, string>();
  for (const loc of existingLocs ?? []) {
    existingByLower.set(String(loc.name).trim().toLowerCase(), loc.name);
  }
  const defaultChamber = existingLocs?.[0]?.name || "Clinic 1";

  const requestedChambers = new Set<string>();
  const normalizedRows = rows.map((r) => {
    const rawChamber = String(r.chamber || "").trim() || defaultChamber;
    requestedChambers.add(rawChamber);
    return {
      ...r,
      doctor_name: String(r.doctor_name || "").trim(),
      specialization: String(r.specialization || "General Medicine").trim() || "General Medicine",
      department: String(r.department || r.specialization || "General OPD").trim(),
      chamber: existingByLower.get(rawChamber.toLowerCase()) || rawChamber,
      weekdays: Array.isArray(r.weekdays) && r.weekdays.length > 0 ? r.weekdays.map(Number) : [1, 2, 3, 4, 5, 6],
      start_time: /^\d{2}:\d{2}$/.test(String(r.start_time || "")) ? String(r.start_time) : "09:00",
      end_time: /^\d{2}:\d{2}$/.test(String(r.end_time || "")) ? String(r.end_time) : "17:00",
      slot_duration_minutes: Math.max(5, Math.min(240, Number(r.slot_duration_minutes || 15))),
    };
  });

  const remappedChambers: string[] = [];
  for (const ch of requestedChambers) {
    if (!existingByLower.has(ch.toLowerCase())) {
      if (existingByLower.size < maxAllowedLocations) {
        const { error: locErr } = await admin.from("business_locations").insert({
          organization_id: organization.id,
          name: ch,
          location_type: "chamber",
          timezone: "Asia/Kolkata",
          created_by: user.id,
          active: true,
        });
        if (!locErr) {
          existingByLower.set(ch.toLowerCase(), ch);
        } else {
          remappedChambers.push(ch);
        }
      } else {
        remappedChambers.push(ch);
      }
    }
  }

  // Fallback any uncreated chamber to primary active location so RPC validates cleanly
  const rpcRows = normalizedRows.map((r) => ({
    ...r,
    chamber: existingByLower.get(r.chamber.toLowerCase()) || defaultChamber,
  }));

  // Filter out doctors already existing in DB to avoid duplicate error on repeat/edit saves
  const { data: existingDocs } = await admin
    .from("booking_resources")
    .select("name")
    .eq("organization_id", organization.id);
  const existingDocNames = new Set((existingDocs ?? []).map((d) => String(d.name).trim().toLowerCase()));

  const newRowsOnly = rpcRows.filter((r) => r.doctor_name.length >= 2 && !existingDocNames.has(r.doctor_name.toLowerCase()));
  if (newRowsOnly.length === 0) {
    return NextResponse.json({
      ok: true,
      imported_count: 0,
      already_present: existingDocNames.size,
      total_doctors: existingDocNames.size,
    });
  }

  const { data: rpcResult, error: rpcErr } = await supabase.rpc("import_doctor_roster_v2", {
    p_organization_id: organization.id,
    p_rows: newRowsOnly,
    p_commit: true,
    p_source_format: body.sourceFormat === "csv" ? "csv" : "json",
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 400 });
  }

  const resultObj = (rpcResult || {}) as { valid?: boolean; errors?: Array<{ row?: number; field?: string; message?: string }>; imported_count?: number };
  if (resultObj.valid === false) {
    return NextResponse.json({ error: resultObj.errors?.[0]?.message || "Doctor schedule validation failed.", details: resultObj.errors }, { status: 400 });
  }

  // Persist consultation fees & extra doctor metadata in parallel (both provider_profiles AND provider_location_services)
  const { data: activeGateway } = await admin
    .from("payment_gateway_connections")
    .select("settlement_mode")
    .eq("organization_id", organization.id)
    .in("status", ["live", "test", "connected"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const resolvedPaymentMode =
    activeGateway?.settlement_mode === "full_online" || activeGateway?.settlement_mode === "deposit_online"
      ? activeGateway.settlement_mode
      : "pay_at_location";

  const profileWarnings: string[] = [];
  await Promise.all(
    newRowsOnly.map(async (row) => {
      const hasFee = typeof row.consultation_fee === "number" && row.consultation_fee >= 0;
      const feePaise = hasFee ? Math.round(Number(row.consultation_fee) * 100) : null;
      if (hasFee || row.qualifications || row.registration_number || row.biography || row.experience_years || (row.languages && row.languages.length)) {
        const { data: resRow } = await admin
          .from("booking_resources")
          .select("id")
          .eq("organization_id", organization.id)
          .ilike("name", row.doctor_name)
          .maybeSingle();

        if (resRow?.id) {
          const updatePayload: Record<string, unknown> = {};
          if (feePaise !== null) {
            updatePayload.consultation_fee_paise = feePaise;
          }
          if (row.qualifications) updatePayload.qualifications = row.qualifications;
          if (row.registration_number) updatePayload.registration_number = row.registration_number;
          if (row.experience_years) updatePayload.experience_years = row.experience_years;
          if (row.biography) updatePayload.biography = row.biography;
          if (row.languages && row.languages.length) updatePayload.languages = row.languages;
          if (Object.keys(updatePayload).length > 0) {
            const { error: profErr } = await admin
              .from("provider_profiles")
              .update(updatePayload)
              .eq("resource_id", resRow.id);
            if (profErr && updatePayload.consultation_fee_paise !== undefined) {
              // Retry without consultation_fee_paise if column migration hasn't run yet so other fields never drop
              const { consultation_fee_paise: _omit, ...safePayload } = updatePayload;
              if (Object.keys(safePayload).length > 0) {
                const { error: retryErr } = await admin
                  .from("provider_profiles")
                  .update(safePayload)
                  .eq("resource_id", resRow.id);
                if (retryErr) profileWarnings.push(retryErr.message);
              }
            } else if (profErr) {
              profileWarnings.push(profErr.message);
            }
          }

          if (feePaise !== null) {
            const { data: assignRows } = await admin
              .from("provider_location_assignments")
              .select("id")
              .eq("organization_id", organization.id)
              .eq("resource_id", resRow.id)
              .eq("active", true);
            const assignIds = (assignRows ?? []).map((a) => a.id);
            if (assignIds.length > 0) {
              const { error: svcFeeErr } = await admin
                .from("provider_location_services")
                .update({
                  price_paise: feePaise,
                  payment_mode: resolvedPaymentMode,
                  allowed_payment_modes:
                    resolvedPaymentMode === "pay_at_location"
                      ? ["pay_at_location"]
                      : ["pay_at_location", resolvedPaymentMode],
                  updated_at: new Date().toISOString(),
                })
                .eq("organization_id", organization.id)
                .in("assignment_id", assignIds);
              if (svcFeeErr) profileWarnings.push(svcFeeErr.message);
            }
          }
        }
      }
    })
  );

  const { count: totalDoctors } = await admin
    .from("booking_resources")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("active", true);

  return NextResponse.json({
    ok: true,
    imported_count: resultObj.imported_count ?? newRowsOnly.length,
    total_doctors: totalDoctors ?? newRowsOnly.length,
    warnings: [
      ...(remappedChambers.length
        ? [`Note: ${remappedChambers.join(", ")} mapped to ${defaultChamber} due to branch plan limit.`]
        : []),
      ...profileWarnings,
    ],
  });
}
