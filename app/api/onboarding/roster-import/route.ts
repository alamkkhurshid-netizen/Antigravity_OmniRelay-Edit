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
  branch_name?: string;
  chamber: string;
  weekdays: number[];
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  display_priority?: number;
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
  if (rows.length === 0 || rows.length > 1000) {
    return NextResponse.json({ error: "Provide between 1 and 1000 doctor schedule rows per batch." }, { status: 400 });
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

  // Normalize rows and resolve branch/chamber cleanly (supporting multi-branch hospitals + visiting doctors)
  const { data: existingLocs } = await admin
    .from("business_locations")
    .select("id, name, location_type, parent_branch_id")
    .eq("organization_id", organization.id)
    .eq("active", true)
    .order("created_at", { ascending: true });

  const physicalBranches = (existingLocs ?? []).filter((l) => String(l.location_type || "clinic") !== "chamber");
  const branchByName = new Map<string, string>();
  for (const b of physicalBranches) {
    branchByName.set(String(b.name).trim().toLowerCase(), b.id);
  }
  const primaryBranch = physicalBranches[0] ?? existingLocs?.[0];
  const defaultChamber = primaryBranch?.name || "Clinic 1";

  const rpcRows = rows
    .filter((r) => String(r.doctor_name || "").trim().length >= 2)
    .map((r) => {
      const rawBranch = String(r.branch_name || "").trim();
      const rawChamber = String(r.chamber || "").trim() || "Chamber 1";
      return {
        ...r,
        doctor_name: String(r.doctor_name || "").trim(),
        specialization: String(r.specialization || "General Medicine").trim() || "General Medicine",
        department: String(r.department || r.specialization || "General OPD").trim(),
        branch_name: rawBranch || undefined,
        chamber: rawChamber || defaultChamber,
        weekdays: Array.isArray(r.weekdays) && r.weekdays.length > 0 ? r.weekdays.map(Number) : [1, 2, 3, 4, 5, 6],
        start_time: /^\d{2}:\d{2}$/.test(String(r.start_time || "")) ? String(r.start_time) : "09:00",
        end_time: /^\d{2}:\d{2}$/.test(String(r.end_time || "")) ? String(r.end_time) : "17:00",
        slot_duration_minutes: Math.max(5, Math.min(240, Number(r.slot_duration_minutes || 15))),
        ...(typeof r.display_priority === "number" ? { display_priority: r.display_priority } : {}),
      };
    });

  if (rpcRows.length === 0) {
    return NextResponse.json({ error: "Provide at least one valid doctor row." }, { status: 400 });
  }

  const { data: rpcResult, error: rpcErr } = await supabase.rpc("import_doctor_roster_v2", {
    p_organization_id: organization.id,
    p_rows: rpcRows,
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

  const newRowsOnly = rpcRows;
  const remappedChambers: string[] = [];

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
              // Note: per-branch consultation fees (price_paise) are set per assignment inside import_doctor_roster_v2.
              // Here we only align payment_mode defaults cleanly for rows matching resolvedPaymentMode.
              const { error: svcFeeErr } = await admin
                .from("provider_location_services")
                .update({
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
