import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE, getIstDateKey } from "@/lib/patient/security";
import {
  generateCertificateCode,
  signVaccineCertificate,
} from "@/lib/immunization/certificate";
import {
  generatePediatricSchedule,
  type ImmunizationProgram,
} from "@/lib/immunization/schedules";

export const dynamic = "force-dynamic";

const VALID_ROUTES = new Set(["IM", "SC", "ID", "Oral", "Nasal"]);

export async function GET(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { supabase, organization } = gate;

  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId")?.trim() || "";

  let recQuery = supabase
    .from("immunization_records")
    .select("*")
    .eq("organization_id", organization.id)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (patientId) {
    if (!UUID_RE.test(patientId)) {
      return NextResponse.json({ error: "Invalid patientId." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    recQuery = recQuery.eq("patient_id", patientId);
  }

  const [recRes, lotRes, driveRes] = await Promise.all([
    recQuery,
    supabase
      .from("vaccine_inventory_lots")
      .select("*")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("expiry_date", { ascending: true })
      .limit(80),
    supabase
      .from("vaccine_drives")
      .select("*")
      .eq("organization_id", organization.id)
      .order("drive_date", { ascending: false })
      .limit(30),
  ]);

  if (recRes.error && /relation|does not exist|schema cache/i.test(recRes.error.message || "")) {
    return NextResponse.json(
      { records: [], lots: [], drives: [], migrationPending: true },
      { headers: NO_STORE_HEADERS }
    );
  }

  const todayKey = getIstDateKey();
  const normalizedRecords = (recRes.data ?? []).map((r: any) => {
    const computedStatus =
      r.status === "due" && r.due_date && String(r.due_date) < todayKey
        ? "overdue"
        : r.status;
    return { ...r, status: computedStatus };
  });

  return NextResponse.json(
    {
      records: normalizedRecords,
      lots: lotRes.data ?? [],
      drives: driveRes.data ?? [],
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { supabase, organization, user } = gate;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "").trim();

  if (action === "add_lot") {
    const vaccineName = String(body.vaccineName ?? "").trim().slice(0, 120);
    const brandName = String(body.brandName ?? "").trim().slice(0, 120);
    const batchLot = String(body.batchLotNumber ?? "").trim().slice(0, 80);
    const expiryDate = String(body.expiryDate ?? "").trim().slice(0, 10);
    const dosesTotal = Math.max(1, Math.min(10000, Math.round(Number(body.dosesTotal ?? 10))));
    const tempRaw = body.storageTempC != null && String(body.storageTempC).trim() !== ""
      ? Number(body.storageTempC)
      : null;

    if (!vaccineName || !batchLot || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      return NextResponse.json(
        { error: "Vaccine name, Batch/Lot #, and expiry date (YYYY-MM-DD) are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: lot, error } = await supabase
      .from("vaccine_inventory_lots")
      .insert({
        organization_id: organization.id,
        vaccine_name: vaccineName,
        brand_name: brandName,
        batch_lot_number: batchLot,
        manufacturer: body.manufacturer ? String(body.manufacturer).trim().slice(0, 100) : null,
        doses_total: dosesTotal,
        doses_remaining: dosesTotal,
        expiry_date: expiryDate,
        storage_temp_c: tempRaw !== null && Number.isFinite(tempRaw) ? tempRaw : null,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, lot }, { status: 201, headers: NO_STORE_HEADERS });
  }

  const patientId = String(body.patientId ?? "").trim();
  if (!UUID_RE.test(patientId)) {
    return NextResponse.json({ error: "Valid patientId is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const { data: patient } = await supabase
    .from("patient_profiles")
    .select("id, full_name, phone, date_of_birth")
    .eq("id", patientId)
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (!patient) {
    return NextResponse.json({ error: "Patient not found in this clinic." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  if (action === "apply_pediatric_schedule") {
    const dob = String(body.dateOfBirth ?? patient.date_of_birth ?? "").trim().slice(0, 10);
    const program: ImmunizationProgram = body.program === "uip" ? "uip" : "iap";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      return NextResponse.json(
        { error: "Child Date of Birth (YYYY-MM-DD) is required to build schedule." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!patient.date_of_birth) {
      await supabase
        .from("patient_profiles")
        .update({ date_of_birth: dob })
        .eq("id", patient.id)
        .eq("organization_id", organization.id);
    }

    const milestones = generatePediatricSchedule(dob, program);
    const { data: existing } = await supabase
      .from("immunization_records")
      .select("milestone_key")
      .eq("organization_id", organization.id)
      .eq("patient_id", patient.id);

    const existingKeys = new Set(
      (existing ?? []).map((x: any) => String(x.milestone_key || "")).filter(Boolean)
    );

    const toInsert = milestones
      .filter((m) => !existingKeys.has(m.milestone_key))
      .map((m) => ({
        organization_id: organization.id,
        patient_id: patient.id,
        schedule_source: program === "uip" ? "uip_india" : "iap_2026",
        vaccine_name: m.vaccine_name,
        dose_label: `${m.age_label} · ${m.dose_label}`,
        milestone_key: m.milestone_key,
        due_date: m.due_date,
        status: m.status,
        injection_site: m.recommended_site,
        route: m.route,
      }));

    if (toInsert.length > 0) {
      const { error: insErr } = await supabase.from("immunization_records").insert(toInsert);
      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 400, headers: NO_STORE_HEADERS });
      }
    }

    // Create 1 next upcoming follow-up reminder cleanly in patient_followups & link followup_id back to the milestone
    if (body.scheduleNextReminder !== false && patient.phone) {
      const todayKey = getIstDateKey();
      const nextDue = milestones.find((m) => m.due_date >= todayKey);
      if (nextDue) {
        const { data: fuRow } = await supabase
          .from("patient_followups")
          .insert({
            organization_id: organization.id,
            patient_id: patient.id,
            patient_name: patient.full_name,
            patient_phone: patient.phone,
            doctor_name: body.doctorName ? String(body.doctorName).trim() : null,
            followup_type: "vaccination",
            vaccine_name: nextDue.vaccine_name,
            dose_number: nextDue.dose_label,
            due_at: new Date(`${nextDue.due_date}T10:00:00+05:30`).toISOString(),
            priority: "high",
            status: "pending",
          })
          .select("id")
          .maybeSingle();

        if (fuRow?.id) {
          await supabase
            .from("immunization_records")
            .update({ followup_id: fuRow.id })
            .eq("organization_id", organization.id)
            .eq("patient_id", patient.id)
            .eq("milestone_key", nextDue.milestone_key);
        }
      }
    }

    return NextResponse.json(
      { ok: true, created_count: toInsert.length, total_milestones: milestones.length },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  }

  if (action === "quick_log" || action === "mark_administered") {
    const vaccineName = String(body.vaccineName ?? "").trim().slice(0, 120);
    const doseLabel = String(body.doseLabel ?? "Dose 1").trim().slice(0, 80);
    const route = VALID_ROUTES.has(String(body.route)) ? String(body.route) : "IM";
    const lotIdRaw = String(body.lotId ?? "").trim();
    const recordIdRaw = String(body.recordId ?? "").trim();
    const administeredIso = new Date().toISOString();

    let batchLotNumber = body.batchLotNumber
      ? String(body.batchLotNumber).trim().slice(0, 80)
      : null;
    let brandName = body.brandName ? String(body.brandName).trim().slice(0, 100) : null;
    let expiryDate =
      body.expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(String(body.expiryDate))
        ? String(body.expiryDate)
        : null;
    let resolvedLotId: string | null = null;

    if (UUID_RE.test(lotIdRaw)) {
      const todayKey = getIstDateKey();
      const { data: lot } = await supabase
        .from("vaccine_inventory_lots")
        .select("id, brand_name, batch_lot_number, expiry_date, doses_remaining")
        .eq("id", lotIdRaw)
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (!lot) {
        return NextResponse.json({ error: "Selected vaccine batch lot not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (lot.expiry_date && String(lot.expiry_date) < todayKey) {
        return NextResponse.json(
          { error: `Safety Block: Batch Lot ${lot.batch_lot_number} expired on ${lot.expiry_date}. Please select a valid non-expired batch.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (lot.doses_remaining <= 0) {
        return NextResponse.json(
          { error: `Batch Lot ${lot.batch_lot_number} has 0 remaining doses.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      resolvedLotId = lot.id;
      batchLotNumber = batchLotNumber || lot.batch_lot_number;
      brandName = brandName || lot.brand_name;
      expiryDate = expiryDate || lot.expiry_date;

      const { data: deducted } = await supabase
        .from("vaccine_inventory_lots")
        .update({
          doses_remaining: lot.doses_remaining - 1,
          updated_at: administeredIso,
        })
        .eq("id", lot.id)
        .eq("organization_id", organization.id)
        .gt("doses_remaining", 0)
        .select("id")
        .maybeSingle();

      if (!deducted) {
        return NextResponse.json(
          { error: `Batch Lot ${lot.batch_lot_number} is out of stock.` },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
    }

    const administeredBy =
      String(body.administeredByName ?? "").trim().slice(0, 120) || "Clinic Care Team";

    if (action === "mark_administered" && UUID_RE.test(recordIdRaw)) {
      const { data: existingRec } = await supabase
        .from("immunization_records")
        .select("*")
        .eq("id", recordIdRaw)
        .eq("organization_id", organization.id)
        .eq("patient_id", patient.id)
        .maybeSingle();

      if (!existingRec) {
        return NextResponse.json({ error: "Immunization milestone not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }

      const certCode = existingRec.certificate_code || generateCertificateCode();
      const certSig = signVaccineCertificate({
        certificateCode: certCode,
        organizationId: organization.id,
        patientId: patient.id,
        vaccineName: existingRec.vaccine_name,
        administeredDateIso: administeredIso,
      });

      const { data: updated, error: updErr } = await supabase
        .from("immunization_records")
        .update({
          status: "completed",
          administered_at: administeredIso,
          lot_id: resolvedLotId,
          brand_name: brandName,
          batch_lot_number: batchLotNumber,
          expiry_date: expiryDate,
          injection_site: body.injectionSite
            ? String(body.injectionSite).trim().slice(0, 80)
            : existingRec.injection_site,
          administered_by_user_id: user.id,
          administered_by_name: administeredBy,
          aefi_note: body.aefiNote ? String(body.aefiNote).trim().slice(0, 300) : null,
          certificate_code: certCode,
          certificate_sig: certSig,
          updated_at: administeredIso,
        })
        .eq("id", existingRec.id)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400, headers: NO_STORE_HEADERS });
      }

      if (existingRec.followup_id) {
        await supabase
          .from("patient_followups")
          .update({ status: "completed", updated_at: administeredIso })
          .eq("id", existingRec.followup_id)
          .eq("organization_id", organization.id);
      }

      return NextResponse.json({ ok: true, record: updated }, { headers: NO_STORE_HEADERS });
    }

    if (!vaccineName) {
      return NextResponse.json({ error: "Vaccine name is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const certCode = generateCertificateCode();
    const certSig = signVaccineCertificate({
      certificateCode: certCode,
      organizationId: organization.id,
      patientId: patient.id,
      vaccineName,
      administeredDateIso: administeredIso,
    });

    const { data: inserted, error: insErr } = await supabase
      .from("immunization_records")
      .insert({
        organization_id: organization.id,
        patient_id: patient.id,
        schedule_source: body.scheduleSource === "adult_travel" ? "adult_travel" : "solo_quick",
        vaccine_name: vaccineName,
        dose_label: doseLabel,
        due_date: administeredIso.slice(0, 10),
        administered_at: administeredIso,
        status: "completed",
        lot_id: resolvedLotId,
        brand_name: brandName,
        batch_lot_number: batchLotNumber,
        expiry_date: expiryDate,
        injection_site: body.injectionSite ? String(body.injectionSite).trim().slice(0, 80) : null,
        route,
        administered_by_user_id: user.id,
        administered_by_name: administeredBy,
        aefi_note: body.aefiNote ? String(body.aefiNote).trim().slice(0, 300) : null,
        certificate_code: certCode,
        certificate_sig: certSig,
      })
      .select("*")
      .single();

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const nextDays = Number(body.nextBoosterDays);
    if (Number.isFinite(nextDays) && nextDays >= 7 && nextDays <= 730) {
      const nextDue = new Date(Date.now() + Math.round(nextDays) * 86400000);
      const nextDueIso = nextDue.toISOString().slice(0, 10);
      let linkedFollowupId: string | null = null;

      if (patient.phone) {
        const { data: fuRow } = await supabase
          .from("patient_followups")
          .insert({
            organization_id: organization.id,
            patient_id: patient.id,
            patient_name: patient.full_name,
            patient_phone: patient.phone,
            doctor_name: administeredBy,
            followup_type: "vaccination",
            vaccine_name: vaccineName,
            dose_number: "Next Booster",
            due_at: nextDue.toISOString(),
            priority: "high",
            status: "pending",
          })
          .select("id")
          .maybeSingle();
        if (fuRow?.id) linkedFollowupId = fuRow.id;
      }

      await supabase.from("immunization_records").insert({
        organization_id: organization.id,
        patient_id: patient.id,
        schedule_source: body.scheduleSource === "adult_travel" ? "adult_travel" : "solo_quick",
        vaccine_name: vaccineName,
        dose_label: "Next Booster Due",
        due_date: nextDueIso,
        status: "due",
        route,
        injection_site: body.injectionSite ? String(body.injectionSite).trim().slice(0, 80) : null,
        followup_id: linkedFollowupId,
      });
    }

    return NextResponse.json({ ok: true, record: inserted }, { status: 201, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ error: "Unsupported immunization action." }, { status: 400, headers: NO_STORE_HEADERS });
}
