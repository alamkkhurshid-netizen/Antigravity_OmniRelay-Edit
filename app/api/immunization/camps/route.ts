import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { NO_STORE_HEADERS, UUID_RE, getIstDateKey, normalizeCanonicalPhone } from "@/lib/patient/security";
import {
  generateCertificateCode,
  signVaccineCertificate,
} from "@/lib/immunization/certificate";
import { evaluateColdChainLot, parseCampRosterSpreadsheet } from "@/lib/immunization/camps";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { supabase, organization } = gate;
  const { searchParams } = new URL(request.url);
  const driveId = searchParams.get("driveId")?.trim() || "";

  const [drivesRes, lotsRes] = await Promise.all([
    supabase
      .from("vaccine_drives")
      .select("*")
      .eq("organization_id", organization.id)
      .order("drive_date", { ascending: false })
      .limit(40),
    supabase
      .from("vaccine_inventory_lots")
      .select("*")
      .eq("organization_id", organization.id)
      .order("expiry_date", { ascending: true })
      .limit(100),
  ]);

  if (drivesRes.error && /relation|does not exist/i.test(drivesRes.error.message || "")) {
    return NextResponse.json({ drives: [], lots: [], queue: [] }, { headers: NO_STORE_HEADERS });
  }

  const annotatedLots = (lotsRes.data ?? []).map((lot: any) => ({
    ...lot,
    ...evaluateColdChainLot(lot),
  }));

  const drives = drivesRes.data ?? [];
  const targetDriveId = UUID_RE.test(driveId) ? driveId : drives[0]?.id ? String(drives[0].id) : "";

  // Load attendee counts across drives & queue for targetDriveId
  const driveIds = drives.map((d: any) => String(d.id));
  const countsMap = new Map<string, { registered: number; completed: number }>();

  if (driveIds.length > 0) {
    const { data: driveRecs } = await supabase
      .from("immunization_records")
      .select("drive_id, status")
      .eq("organization_id", organization.id)
      .in("drive_id", driveIds)
      .limit(2000);

    for (const r of driveRecs ?? []) {
      const did = String(r.drive_id || "");
      if (!did) continue;
      const cur = countsMap.get(did) ?? { registered: 0, completed: 0 };
      cur.registered++;
      if (r.status === "completed") cur.completed++;
      countsMap.set(did, cur);
    }
  }

  let queue: any[] = [];
  if (targetDriveId) {
    const { data: qRows } = await supabase
      .from("immunization_records")
      .select("id, patient_id, drive_id, vaccine_name, dose_label, status, administered_at, batch_lot_number, certificate_code, patient:patient_profiles(full_name, phone, age)")
      .eq("organization_id", organization.id)
      .eq("drive_id", targetDriveId)
      .order("status", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(350);

    queue = (qRows ?? []).map((row: any) => {
      const p = Array.isArray(row.patient) ? row.patient[0] : row.patient;
      return {
        id: row.id,
        patient_id: row.patient_id,
        patient_name: p?.full_name || "Attendee",
        patient_phone: p?.phone || "",
        patient_age: p?.age ?? null,
        vaccine_name: row.vaccine_name,
        dose_label: row.dose_label,
        status: row.status,
        administered_at: row.administered_at,
        batch_lot_number: row.batch_lot_number,
        certificate_code: row.certificate_code,
      };
    });
  }

  return NextResponse.json(
    {
      drives: drives.map((d: any) => ({
        ...d,
        registered_count: countsMap.get(String(d.id))?.registered ?? 0,
        completed_count: countsMap.get(String(d.id))?.completed ?? 0,
      })),
      lots: annotatedLots,
      queue,
      selectedDriveId: targetDriveId || null,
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

  const contentType = request.headers.get("content-type") || "";

  // Bulk Excel/CSV Camp Roster Upload
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    const driveId = String(form.get("driveId") ?? "").trim();

    if (!(file instanceof File) || !UUID_RE.test(driveId)) {
      return NextResponse.json(
        { error: "Valid driveId and CSV/Excel file are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: drive } = await supabase
      .from("vaccine_drives")
      .select("id, vaccine_name, drive_date, location_name")
      .eq("id", driveId)
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (!drive) {
      return NextResponse.json({ error: "Vaccination drive not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsedRows = parseCampRosterSpreadsheet(buffer);
    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows found. Include columns: Name and 10-digit Phone." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: existingDriveRecs } = await supabase
      .from("immunization_records")
      .select("patient_id")
      .eq("organization_id", organization.id)
      .eq("drive_id", drive.id);
    const alreadyInDrive = new Set((existingDriveRecs ?? []).map((x: any) => String(x.patient_id)));

    let addedCount = 0;
    let skippedCount = 0;

    for (const row of parsedRows) {
      const { data: existingPatient } = await supabase
        .from("patient_profiles")
        .select("id")
        .eq("organization_id", organization.id)
        .ilike("phone", `%${row.last10}`)
        .limit(1)
        .maybeSingle();

      let patientId = existingPatient?.id ? String(existingPatient.id) : "";
      if (!patientId) {
        const { data: createdPat } = await supabase
          .from("patient_profiles")
          .insert({
            organization_id: organization.id,
            full_name: row.fullName,
            phone: row.phone,
            age: row.age,
            source: "vaccine_camp_roster",
          })
          .select("id")
          .single();
        if (!createdPat?.id) continue;
        patientId = String(createdPat.id);
      }

      if (alreadyInDrive.has(patientId)) {
        skippedCount++;
        continue;
      }

      const { error: recErr } = await supabase.from("immunization_records").insert({
        organization_id: organization.id,
        patient_id: patientId,
        drive_id: drive.id,
        schedule_source: "camp",
        vaccine_name: drive.vaccine_name,
        dose_label: "Camp Dose",
        due_date: drive.drive_date,
        status: "due",
        route: "IM",
      });

      if (!recErr) {
        alreadyInDrive.add(patientId);
        addedCount++;
      }
    }

    return NextResponse.json(
      { ok: true, added_count: addedCount, skipped_duplicates: skippedCount, parsed_total: parsedRows.length },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "").trim();

  if (action === "create_drive") {
    const title = String(body.title ?? "").trim().slice(0, 140);
    const vaccineName = String(body.vaccineName ?? "").trim().slice(0, 120);
    const driveDate = String(body.driveDate ?? "").trim().slice(0, 10);
    const validTypes = new Set(["clinic_camp", "corporate", "school", "hospital_outreach"]);
    const driveType = validTypes.has(String(body.driveType)) ? String(body.driveType) : "clinic_camp";
    const defaultLotId =
      body.defaultLotId && UUID_RE.test(String(body.defaultLotId)) ? String(body.defaultLotId) : null;
    const capacityRaw = body.capacity != null && String(body.capacity).trim() !== "" ? Number(body.capacity) : null;

    if (!title || !vaccineName || !/^\d{4}-\d{2}-\d{2}$/.test(driveDate)) {
      return NextResponse.json(
        { error: "Title, vaccine name, and drive date (YYYY-MM-DD) are required." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const driveCode = `CAMP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const { data: drive, error } = await supabase
      .from("vaccine_drives")
      .insert({
        organization_id: organization.id,
        drive_code: driveCode,
        title,
        drive_type: driveType,
        vaccine_name: vaccineName,
        location_name: body.locationName ? String(body.locationName).trim().slice(0, 140) : null,
        drive_date: driveDate,
        default_lot_id: defaultLotId,
        capacity: capacityRaw && Number.isFinite(capacityRaw) && capacityRaw > 0 ? Math.round(capacityRaw) : null,
        status: "live",
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, drive }, { status: 201, headers: NO_STORE_HEADERS });
  }

  if (action === "update_drive_status") {
    const driveId = String(body.driveId ?? "").trim();
    const status = String(body.status ?? "").trim();
    if (!UUID_RE.test(driveId) || !["scheduled", "live", "completed", "cancelled"].includes(status)) {
      return NextResponse.json({ error: "Valid driveId and status required." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const { error } = await supabase
      .from("vaccine_drives")
      .update({ status })
      .eq("id", driveId)
      .eq("organization_id", organization.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  }

  if (action === "administer_camp_dose") {
    const recordId = String(body.recordId ?? "").trim();
    const lotIdRaw = String(body.lotId ?? "").trim();
    const sendWhatsapp = body.sendWhatsapp !== false;
    if (!UUID_RE.test(recordId)) {
      return NextResponse.json({ error: "Valid recordId required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { data: rec } = await supabase
      .from("immunization_records")
      .select("*, patient:patient_profiles(id, full_name, phone)")
      .eq("id", recordId)
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (!rec) {
      return NextResponse.json({ error: "Attendee dose record not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const administeredIso = new Date().toISOString();
    const todayKey = getIstDateKey();

    let chosenLotId: string | null = UUID_RE.test(lotIdRaw) ? lotIdRaw : null;
    if (!chosenLotId && rec.drive_id) {
      const { data: drv } = await supabase
        .from("vaccine_drives")
        .select("default_lot_id")
        .eq("id", rec.drive_id)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (drv?.default_lot_id) chosenLotId = String(drv.default_lot_id);
    }

    let brandName: string | null = rec.brand_name ?? null;
    let batchLotNumber: string | null = rec.batch_lot_number ?? null;
    let expiryDate: string | null = rec.expiry_date ?? null;

    if (chosenLotId) {
      const { data: lot } = await supabase
        .from("vaccine_inventory_lots")
        .select("id, brand_name, batch_lot_number, expiry_date, doses_remaining")
        .eq("id", chosenLotId)
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (!lot) {
        return NextResponse.json({ error: "Selected batch lot not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (lot.expiry_date && String(lot.expiry_date) < todayKey) {
        return NextResponse.json(
          { error: `Safety Block: Batch Lot ${lot.batch_lot_number} expired on ${lot.expiry_date}.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (lot.doses_remaining <= 0) {
        return NextResponse.json(
          { error: `Batch Lot ${lot.batch_lot_number} has 0 remaining doses.` },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const { data: deducted } = await supabase
        .from("vaccine_inventory_lots")
        .update({ doses_remaining: lot.doses_remaining - 1, updated_at: administeredIso })
        .eq("id", lot.id)
        .eq("organization_id", organization.id)
        .gt("doses_remaining", 0)
        .select("id")
        .maybeSingle();

      if (!deducted) {
        return NextResponse.json({ error: "Lot stock exhausted." }, { status: 409, headers: NO_STORE_HEADERS });
      }

      brandName = lot.brand_name;
      batchLotNumber = lot.batch_lot_number;
      expiryDate = lot.expiry_date;
    }

    const certCode = rec.certificate_code || generateCertificateCode();
    const certSig = signVaccineCertificate({
      certificateCode: certCode,
      organizationId: organization.id,
      patientId: String(rec.patient_id),
      vaccineName: String(rec.vaccine_name),
      administeredDateIso: administeredIso,
    });

    const { data: updated, error: updErr } = await supabase
      .from("immunization_records")
      .update({
        status: "completed",
        administered_at: administeredIso,
        lot_id: chosenLotId,
        brand_name: brandName,
        batch_lot_number: batchLotNumber,
        expiry_date: expiryDate,
        administered_by_user_id: user.id,
        administered_by_name: body.administeredByName ? String(body.administeredByName).trim().slice(0, 120) : "Camp Immunization Desk",
        certificate_code: certCode,
        certificate_sig: certSig,
        updated_at: administeredIso,
      })
      .eq("id", rec.id)
      .select("*")
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400, headers: NO_STORE_HEADERS });
    }

    let whatsappStatus: string | null = null;
    const p = Array.isArray(rec.patient) ? rec.patient[0] : rec.patient;
    if (sendWhatsapp && p?.phone && normalizeCanonicalPhone(p.phone).last10.length === 10) {
      const siteBase = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://synthycon.com";
      const certUrl = `${siteBase}/verify/vaccine/${certCode}`;
      const wa = await dispatchPatientVaultWhatsapp({
        admin: createAdminClient(),
        organizationId: organization.id,
        organizationName: organization.name,
        patientName: p.full_name,
        rawPhone: p.phone,
        customMessage: `Hello ${p.full_name || ""}, your ${rec.vaccine_name} (${rec.dose_label}) has been recorded cleanly at ${organization.name}. Verified Certificate (${certCode}): ${certUrl}`,
      }).catch(() => null);
      whatsappStatus = wa?.deliveryStatus || null;
    }

    return NextResponse.json(
      { ok: true, record: updated, whatsappStatus },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ error: "Unsupported camp action." }, { status: 400, headers: NO_STORE_HEADERS });
}
