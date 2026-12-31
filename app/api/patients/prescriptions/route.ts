import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";

type Medicine = {
  medicineName?: string;
  catalogueSelection?: {
    id?: number;
    sourceIdentifier?: string;
    entryType?: "brand" | "generic";
    displayName?: string;
    genericName?: string | null;
    supplierName?: string | null;
    doseFormName?: string | null;
  } | null;
  dosage?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  reminderEnabled?: boolean;
  reminderTimes?: string;
  reminderDays?: number;
};

type Payload = {
  patientId?: string;
  encounterId?: string | null;
  appointmentId?: string | null;
  diagnosis?: string;
  advice?: string;
  testsRequested?: string;
  followUpAt?: string | null;
  autoSendWhatsapp?: boolean;
  doctorName?: string | null;
  medicines?: Medicine[];
};

const clean = (value: unknown) =>
  typeof value === "string" ? value.trim() || null : null;

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization, user } = gate;

  const payload = (await request.json().catch(() => ({}))) as Payload;
  const patientId = clean(payload.patientId);
  const medicines = (payload.medicines ?? [])
    .map((item) => {
      const reminderTimes = (clean(item.reminderTimes) ?? "")
        .split(",")
        .map((time) => time.trim())
        .filter(Boolean);
      const rawId = item.catalogueSelection?.id;
      const isDbCatalogId = Number.isSafeInteger(rawId) && Number(rawId) > 0;
      const cdnSnapshot = !isDbCatalogId && item.catalogueSelection?.sourceIdentifier
        ? {
            source_identifier: clean(item.catalogueSelection.sourceIdentifier),
            entry_type: item.catalogueSelection.entryType ?? "brand",
            display_name: clean(item.catalogueSelection.displayName) ?? clean(item.medicineName),
            generic_name: clean(item.catalogueSelection.genericName),
            supplier_name: clean(item.catalogueSelection.supplierName),
            dose_form_name: clean(item.catalogueSelection.doseFormName),
          }
        : null;
      return {
        medicine_name: clean(item.medicineName),
        catalog_entry_id: isDbCatalogId ? Number(rawId) : null,
        cdn_snapshot: cdnSnapshot,
        dosage: clean(item.dosage),
        frequency: clean(item.frequency),
        duration: clean(item.duration),
        instructions: clean(item.instructions),
        reminder_enabled: item.reminderEnabled === true,
        reminder_times: reminderTimes,
        reminder_days: Math.min(365, Math.max(1, Number(item.reminderDays) || 1)),
      };
    })
    .filter((item) => item.medicine_name && item.frequency);

  if (!patientId) {
    return NextResponse.json({ error: "Patient is required." }, { status: 400 });
  }
  if (medicines.length === 0) {
    return NextResponse.json(
      { error: "Add at least one medicine with a frequency." },
      { status: 400 },
    );
  }
  if (medicines.length > 20) {
    return NextResponse.json({ error: "A prescription can contain up to 20 medicines." }, { status: 400 });
  }
  const invalidReminder = medicines.find(
    (item) =>
      item.reminder_enabled &&
      (item.reminder_times.length === 0 ||
        item.reminder_times.length > 6 ||
        item.reminder_times.some((time) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))),
  );
  if (invalidReminder) {
    return NextResponse.json(
      { error: "Reminder times must use 24-hour HH:MM format, with up to six times per medicine." },
      { status: 400 },
    );
  }

  const catalogIds = [
    ...new Set(
      medicines
        .map((item) => item.catalog_entry_id)
        .filter((id): id is number => id !== null),
    ),
  ];
  const { data: catalogEntries, error: catalogError } = catalogIds.length
    ? await supabase
        .from("medicine_catalog_entries")
        .select(
          "id,source_identifier,entry_type,display_name,generic_identifier,generic_name,product_identifier,product_name,supplier_identifier,supplier_name,dose_form_identifier,dose_form_name,route_identifiers,route_names",
        )
        .in("id", catalogIds)
    : { data: [], error: null };

  if (catalogError || (catalogEntries?.length ?? 0) !== catalogIds.length) {
    return NextResponse.json(
      { error: "One or more catalogue medicines are no longer active. Search and select them again." },
      { status: 409 },
    );
  }
  const catalogById = new Map((catalogEntries ?? []).map((entry) => [entry.id, entry]));
  const verifiedMedicines = medicines.map((medicine) => {
    const entry = medicine.catalog_entry_id
      ? catalogById.get(medicine.catalog_entry_id)
      : null;
    const { cdn_snapshot, ...cleanMedicine } = medicine;
    return {
      ...cleanMedicine,
      medicine_name: entry?.display_name ?? medicine.medicine_name,
      medicine_identifier: entry?.source_identifier ?? cdn_snapshot?.source_identifier ?? null,
      medicine_source: entry ? "cdci_flat" : "manual",
      catalogue_snapshot: entry ?? cdn_snapshot ?? {},
    };
  });

  const { data, error } = await supabase.rpc("issue_clinical_prescription", {
    p_organization_id: organization.id,
    p_patient_id: patientId,
    p_encounter_id: clean(payload.encounterId),
    p_appointment_id: clean(payload.appointmentId),
    p_diagnosis: clean(payload.diagnosis),
    p_advice: clean(payload.advice),
    p_tests_requested: clean(payload.testsRequested),
    p_follow_up_at: clean(payload.followUpAt),
    p_medicines: verifiedMedicines,
  });

  if (error || !data?.prescription) {
    return NextResponse.json(
      { error: error?.message ?? "Prescription could not be issued." },
      { status: error?.code === "P0002" ? 404 : 400 },
    );
  }

  const rxApptId = clean(payload.appointmentId);
  if (rxApptId) {
    try {
      const { data: apptRow } = await supabase
        .from("appointments")
        .select("id,status")
        .eq("id", rxApptId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (apptRow && ["pending", "confirmed", "arrived", "in_consultation"].includes(apptRow.status)) {
        await supabase.rpc("update_appointment_status", {
          p_organization_id: organization.id,
          p_appointment_id: rxApptId,
          p_status: "completed",
        });
      }
    } catch {
      // Non-fatal appointment completion
    }
  }

  let whatsappResult: { sent: boolean; mode?: string; error?: string | null } | null = null;
  if (payload.autoSendWhatsapp !== false) {
    try {
      const admin = createAdminClient();
      const { data: patient } = await admin
        .from("patient_profiles")
        .select("full_name, phone, primary_contact_phone, care_communications_consent")
        .eq("id", patientId)
        .eq("organization_id", organization.id)
        .maybeSingle();

      const targetPhone = patient?.phone || patient?.primary_contact_phone || "";
      if (targetPhone && patient?.care_communications_consent) {
        const medsSummary = verifiedMedicines
          .map((m, idx) => `${idx + 1}. ${m.medicine_name}${m.dosage ? ` (${m.dosage})` : ""} — ${m.frequency}${m.duration ? ` × ${m.duration}` : ""}${m.instructions ? ` · ${m.instructions}` : ""}`)
          .join("\n");
        const wa = await dispatchPatientVaultWhatsapp({
          admin,
          organizationId: organization.id,
          organizationName: organization.name || "Synthycon Clinic",
          patientName: patient.full_name,
          rawPhone: targetPhone,
          doctorName: clean(payload.doctorName),
          siteUrlFallback: process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com",
          rxNumber: data.prescription.prescription_number,
          medicinesSummary: medsSummary,
        });
        whatsappResult = {
          sent: wa.deliveryStatus === "sent",
          mode: wa.deliveryMode,
          error: wa.errorDetail,
        };
      }
    } catch (waErr: any) {
      whatsappResult = { sent: false, error: waErr?.message || "WhatsApp auto-send failed" };
    }
  }

  return NextResponse.json({
    prescription: data.prescription,
    reminderCount: data.reminder_count ?? 0,
    whatsappSent: whatsappResult?.sent ?? false,
    whatsappMode: whatsappResult?.mode ?? null,
    whatsappError: whatsappResult?.error ?? null,
    warning: data.reminders_skipped_for_consent
      ? "Prescription issued. Medication reminders were not activated because care-message consent is not active."
      : null,
  });
}
