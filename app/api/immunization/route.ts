import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE, getIstDateKey, normalizeCanonicalPhone } from "@/lib/patient/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";
import {
  generateCertificateCode,
  signVaccineCertificate,
} from "@/lib/immunization/certificate";
import {
  computeEddFromLmp,
  generateMaternalSchedule,
  generatePediatricSchedule,
  shiftIsoDateByDays,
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
  const familyMemberId = searchParams.get("familyMemberId")?.trim() || "";
  const includeQueue = searchParams.get("includeQueue") === "true";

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
  if (familyMemberId && UUID_RE.test(familyMemberId)) {
    recQuery = recQuery.eq("family_member_id", familyMemberId);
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

  if (!includeQueue) {
    return NextResponse.json(
      {
        records: normalizedRecords,
        lots: lotRes.data ?? [],
        drives: driveRes.data ?? [],
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  // Reception / Pediatrician Closed-Loop Queue: Booked Vaccination Visits + Due/Overdue Recall List
  const nextWeekIso = shiftIsoDateByDays(todayKey, 7) || todayKey;
  const [{ data: bookedAppts }, { data: recallRows }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, customer_name, customer_phone, starts_at, status, visit_category, immunization_record_ids, family_member_id, resource:booking_resources(id, name)")
      .eq("organization_id", organization.id)
      .in("status", ["pending", "confirmed", "arrived"])
      .gte("starts_at", new Date(Date.now() - 6 * 3600000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(120),
    supabase
      .from("immunization_records")
      .select("id, patient_id, family_member_id, vaccine_name, dose_label, due_date, status, recommended_by_doctor_name, booking_appointment_id, pre_screen_notes, patient:patient_profiles(full_name, phone)")
      .eq("organization_id", organization.id)
      .in("status", ["due", "scheduled", "overdue"])
      .lte("due_date", nextWeekIso)
      .order("due_date", { ascending: true })
      .limit(80),
  ]);

  const vaccinationVisits = (bookedAppts ?? []).filter(
    (a: any) =>
      a.visit_category === "vaccination" ||
      (Array.isArray(a.immunization_record_ids) && a.immunization_record_ids.length > 0)
  );

  const dueRecall = (recallRows ?? []).map((r: any) => {
    const p = Array.isArray(r.patient) ? r.patient[0] : r.patient;
    const effStatus = r.status === "due" && r.due_date && String(r.due_date) < todayKey ? "overdue" : r.status;
    return {
      id: r.id,
      patient_id: r.patient_id,
      family_member_id: r.family_member_id,
      patient_name: p?.full_name || "Patient",
      patient_phone: p?.phone || "",
      vaccine_name: r.vaccine_name,
      dose_label: r.dose_label,
      due_date: r.due_date,
      status: effStatus,
      recommended_by_doctor_name: r.recommended_by_doctor_name,
      booking_appointment_id: r.booking_appointment_id,
      pre_screen_notes: r.pre_screen_notes,
    };
  });

  return NextResponse.json(
    {
      records: normalizedRecords,
      lots: lotRes.data ?? [],
      drives: driveRes.data ?? [],
      bookedVisits: vaccinationVisits,
      dueRecall,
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

  if (action === "apply_pediatric_schedule" || action === "apply_maternal_schedule") {
    const program: ImmunizationProgram =
      action === "apply_maternal_schedule" || body.program === "maternal"
        ? "maternal"
        : body.program === "uip"
          ? "uip"
          : "iap";
    const familyMemberIdRaw = body.familyMemberId ? String(body.familyMemberId).trim() : "";
    const familyMemberId = UUID_RE.test(familyMemberIdRaw) ? familyMemberIdRaw : null;
    const doctorIdRaw = body.recommendedByDoctorId ? String(body.recommendedByDoctorId).trim() : "";
    const recommendedByDoctorId = UUID_RE.test(doctorIdRaw) ? doctorIdRaw : null;
    const recommendedByDoctorName = body.recommendedByDoctorName
      ? String(body.recommendedByDoctorName).trim().slice(0, 120)
      : body.doctorName
        ? String(body.doctorName).trim().slice(0, 120)
        : null;

    let milestones: ReturnType<typeof generatePediatricSchedule> = [];
    let eddDate: string | null = null;

    if (program === "maternal") {
      const lmp = String(body.pregnancyLmp ?? body.lmpDate ?? "").trim().slice(0, 10);
      const priorTd = Math.max(0, Math.min(5, Math.round(Number(body.priorTdDoses ?? 0))));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(lmp)) {
        return NextResponse.json(
          { error: "Last Menstrual Period (LMP YYYY-MM-DD) is required for maternal schedule." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      milestones = generateMaternalSchedule(lmp, priorTd);
      eddDate = computeEddFromLmp(lmp);
    } else {
      const dob = String(body.dateOfBirth ?? patient.date_of_birth ?? "").trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        return NextResponse.json(
          { error: "Child Date of Birth (YYYY-MM-DD) is required to build schedule." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!patient.date_of_birth && !familyMemberId) {
        await supabase
          .from("patient_profiles")
          .update({ date_of_birth: dob })
          .eq("id", patient.id)
          .eq("organization_id", organization.id);
      }
      milestones = generatePediatricSchedule(dob, program);
    }

    let existingQuery = supabase
      .from("immunization_records")
      .select("milestone_key")
      .eq("organization_id", organization.id)
      .eq("patient_id", patient.id);
    if (familyMemberId) {
      existingQuery = existingQuery.eq("family_member_id", familyMemberId);
    }
    const { data: existing } = await existingQuery;

    const existingKeys = new Set(
      (existing ?? []).map((x: any) => String(x.milestone_key || "")).filter(Boolean)
    );

    const scheduleSource =
      program === "maternal" ? "maternal_obgyn" : program === "uip" ? "uip_india" : "iap_2026";

    const toInsert = milestones
      .filter((m) => !existingKeys.has(m.milestone_key))
      .map((m) => ({
        organization_id: organization.id,
        patient_id: patient.id,
        family_member_id: familyMemberId,
        recommended_by_doctor_id: recommendedByDoctorId,
        recommended_by_doctor_name: recommendedByDoctorName,
        schedule_source: scheduleSource,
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
            family_member_id: familyMemberId,
            patient_name: body.beneficiaryName ? String(body.beneficiaryName).trim().slice(0, 120) : patient.full_name,
            patient_phone: patient.phone,
            doctor_name: recommendedByDoctorName,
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
      { ok: true, created_count: toInsert.length, total_milestones: milestones.length, edd_date: eddDate },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  }

  if (action === "shift_pending_dates") {
    const shiftDays = Math.round(Number(body.shiftDays ?? 0));
    if (!Number.isFinite(shiftDays) || shiftDays < -30 || shiftDays > 365 || shiftDays === 0) {
      return NextResponse.json({ error: "Shift days must be between -30 and 365." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const familyMemberId = body.familyMemberId && UUID_RE.test(String(body.familyMemberId))
      ? String(body.familyMemberId)
      : null;

    let q = supabase
      .from("immunization_records")
      .select("id, due_date, followup_id")
      .eq("organization_id", organization.id)
      .eq("patient_id", patient.id)
      .in("status", ["due", "overdue", "scheduled"]);
    if (familyMemberId) q = q.eq("family_member_id", familyMemberId);

    const { data: pendingRows } = await q.limit(100);
    const todayKey = getIstDateKey();
    let updatedCount = 0;

    for (const row of pendingRows ?? []) {
      const shifted = row.due_date ? shiftIsoDateByDays(String(row.due_date), shiftDays) : null;
      if (!shifted) continue;
      const newStatus = shifted < todayKey ? "overdue" : "due";
      await supabase
        .from("immunization_records")
        .update({ due_date: shifted, status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("organization_id", organization.id);
      if (row.followup_id) {
        await supabase
          .from("patient_followups")
          .update({ due_at: new Date(`${shifted}T10:00:00+05:30`).toISOString(), updated_at: new Date().toISOString() })
          .eq("id", row.followup_id)
          .eq("organization_id", organization.id)
          .in("status", ["pending", "notified", "booked"]);
      }
      updatedCount++;
    }

    return NextResponse.json({ ok: true, shifted_count: updatedCount, shift_days: shiftDays }, { headers: NO_STORE_HEADERS });
  }

  if (action === "send_recall_whatsapp") {
    const recordIdRaw = String(body.recordId ?? "").trim();
    if (!patient.phone || normalizeCanonicalPhone(patient.phone).last10.length !== 10) {
      return NextResponse.json({ error: "Patient WhatsApp mobile number is missing." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const { data: rec } = UUID_RE.test(recordIdRaw)
      ? await supabase
          .from("immunization_records")
          .select("id, vaccine_name, dose_label, due_date")
          .eq("id", recordIdRaw)
          .eq("organization_id", organization.id)
          .maybeSingle()
      : { data: null };

    const { data: bp } = await supabase
      .from("booking_pages")
      .select("slug")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .limit(1)
      .maybeSingle();

    const siteBase = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";
    const bookLink = bp?.slug ? `${siteBase}/book/${bp.slug}` : `${siteBase}/patient`;
    const vaccineDesc = rec ? `${rec.vaccine_name} (${rec.dose_label})` : "scheduled immunization";
    const dueInfo = rec?.due_date ? ` due ${rec.due_date}` : "";

    const wa = await dispatchPatientVaultWhatsapp({
      admin: createAdminClient(),
      organizationId: organization.id,
      organizationName: organization.name,
      patientName: patient.full_name,
      rawPhone: patient.phone,
      customMessage: `Synthycon Care Reminder from ${organization.name}: ${patient.full_name || "Your"} ${vaccineDesc}${dueInfo} is ready. Book your slot cleanly here: ${bookLink}`,
    });

    return NextResponse.json(
      { ok: true, deliveryStatus: wa.deliveryStatus },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (action === "quick_log" || action === "mark_administered") {
    const vaccineName = String(body.vaccineName ?? "").trim().slice(0, 120);
    const doseLabel = String(body.doseLabel ?? "Dose 1").trim().slice(0, 80);
    const route = VALID_ROUTES.has(String(body.route)) ? String(body.route) : "IM";
    const lotIdRaw = String(body.lotId ?? "").trim();
    const recordIdRaw = String(body.recordId ?? "").trim();
    const familyMemberId = body.familyMemberId && UUID_RE.test(String(body.familyMemberId))
      ? String(body.familyMemberId)
      : null;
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
      const { data: lotResult, error: lotRpcErr } = await supabase.rpc("consume_vaccine_lot_dose", {
        p_organization_id: organization.id,
        p_lot_id: lotIdRaw,
      });

      if (lotRpcErr || !lotResult || lotResult.ok !== true) {
        return NextResponse.json(
          { error: String(lotResult?.error || lotRpcErr?.message || "Could not deduct batch lot.") },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      resolvedLotId = lotResult.lot_id ?? lotIdRaw;
      batchLotNumber = batchLotNumber || lotResult.batch_lot_number;
      brandName = brandName || lotResult.brand_name;
      expiryDate = expiryDate || lotResult.expiry_date;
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
        doseLabel: String(existingRec.dose_label || ""),
        batchLotNumber,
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

      // Auto-schedule NEXT pending milestone's reminder so the closed loop never breaks
      let nextQ = supabase
        .from("immunization_records")
        .select("id, vaccine_name, dose_label, due_date, followup_id, recommended_by_doctor_name")
        .eq("organization_id", organization.id)
        .eq("patient_id", patient.id)
        .in("status", ["due", "overdue"])
        .neq("id", existingRec.id)
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(1);
      if (existingRec.family_member_id) {
        nextQ = nextQ.eq("family_member_id", existingRec.family_member_id);
      }

      const { data: nextList } = await nextQ;
      const nextMilestone = nextList?.[0] ?? null;
      let nextFollowupId: string | null = nextMilestone?.followup_id ?? null;

      if (nextMilestone && !nextMilestone.followup_id && nextMilestone.due_date && patient.phone) {
        const { data: fuNext } = await supabase
          .from("patient_followups")
          .insert({
            organization_id: organization.id,
            patient_id: patient.id,
            family_member_id: existingRec.family_member_id || null,
            patient_name: patient.full_name,
            patient_phone: patient.phone,
            doctor_name: nextMilestone.recommended_by_doctor_name || existingRec.recommended_by_doctor_name || administeredBy,
            followup_type: "vaccination",
            vaccine_name: nextMilestone.vaccine_name,
            dose_number: nextMilestone.dose_label,
            due_at: new Date(`${nextMilestone.due_date}T10:00:00+05:30`).toISOString(),
            priority: "high",
            status: "pending",
          })
          .select("id")
          .maybeSingle();

        if (fuNext?.id) {
          nextFollowupId = fuNext.id;
          await supabase
            .from("immunization_records")
            .update({ followup_id: fuNext.id })
            .eq("id", nextMilestone.id)
            .eq("organization_id", organization.id);
        }
      }

      let whatsappStatus: string | null = null;
      if (body.sendWhatsapp !== false && patient.phone && normalizeCanonicalPhone(patient.phone).last10.length === 10) {
        const siteBase = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";
        const certUrl = `${siteBase}/verify/vaccine/${certCode}`;
        const nextLine = nextMilestone?.due_date
          ? ` Next due: ${nextMilestone.vaccine_name} on ${nextMilestone.due_date}.`
          : "";
        const wa = await dispatchPatientVaultWhatsapp({
          admin: createAdminClient(),
          organizationId: organization.id,
          organizationName: organization.name,
          patientName: patient.full_name,
          rawPhone: patient.phone,
          customMessage: `${organization.name}: ${existingRec.vaccine_name} (${existingRec.dose_label}) recorded. Verified QR Cert (${certCode}): ${certUrl}.${nextLine}`,
        }).catch(() => null);
        whatsappStatus = wa?.deliveryStatus || null;
      }

      return NextResponse.json(
        { ok: true, record: updated, nextMilestone, nextFollowupId, whatsappStatus },
        { headers: NO_STORE_HEADERS }
      );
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
      doseLabel,
      batchLotNumber,
    });

    const { data: inserted, error: insErr } = await supabase
      .from("immunization_records")
      .insert({
        organization_id: organization.id,
        patient_id: patient.id,
        family_member_id: familyMemberId,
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
            family_member_id: familyMemberId,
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
        family_member_id: familyMemberId,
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
