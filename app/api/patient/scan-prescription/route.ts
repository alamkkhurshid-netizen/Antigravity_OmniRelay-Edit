import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  createServiceAdminClient,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import { matchIndianMedicines } from "@/lib/ocr/indian-drug-matcher";
import { getClinicalOcrProvider } from "@/lib/ocr/provider";
import type { ParsedMedicineItem } from "@/lib/ocr/types";

const HEADERS = NO_STORE_HEADERS;
const MAX_BASE64_CHARS = 7 * 1024 * 1024;
const ALLOWED_SCAN_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    image_base64?: string;
    mime_type?: string;
    demo?: boolean;
  };

  if (body.demo === true) {
    const demoItems: ParsedMedicineItem[] = [
      {
        id: crypto.randomUUID(),
        medicine_name: "Pantoprazole 40mg (Pan-40)",
        candidate_spellings: ["Pan 40", "Pantoprazole 40mg"],
        salt_hint: "Pantoprazole Sodium",
        dosage: "1 tab",
        frequency: "1-0-0 (OD)",
        duration_days: 14,
        meal_timing: "before_meal",
        schedule_times: ["07:30"],
        confidence: 0.94,
        needs_verification: false,
        catalog_match: "Pan 40 Tablet",
        catalog_entry_id: null,
        salt_composition: "Pantoprazole (40mg)",
        candidates: [
          {
            catalog_entry_id: null,
            display_name: "Pan 40 Tablet",
            generic_name: "Pantoprazole (40mg)",
            dose_form_name: "Tablet",
            supplier_name: "Alkem",
            match_score: 0.94,
            source: "national_catalog",
          },
        ],
        duplicate_salt_warning: null,
        allergy_warning: null,
        confirmed: false,
      },
      {
        id: crypto.randomUUID(),
        medicine_name: "Augmentin 625 Duo Tablet",
        candidate_spellings: ["Augmntn 625", "Augmentin 625 Duo"],
        salt_hint: "Amoxycillin + Clavulanic Acid",
        dosage: "1 tab",
        frequency: "1-0-1 (BD)",
        duration_days: 5,
        meal_timing: "after_meal",
        schedule_times: ["08:30", "20:30"],
        confidence: 0.89,
        needs_verification: true,
        catalog_match: "Augmentin 625 Duo Tablet",
        catalog_entry_id: null,
        salt_composition: "Amoxycillin (500mg) + Clavulanic Acid (125mg)",
        candidates: [
          {
            catalog_entry_id: null,
            display_name: "Augmentin 625 Duo Tablet",
            generic_name: "Amoxycillin (500mg) + Clavulanic Acid (125mg)",
            dose_form_name: "Tablet",
            supplier_name: "GSK",
            match_score: 0.89,
            source: "clinic_formulary",
          },
        ],
        duplicate_salt_warning: null,
        allergy_warning: null,
        confirmed: false,
      },
      {
        id: crypto.randomUUID(),
        medicine_name: "Azithral 500 Tablet",
        candidate_spellings: ["Azythrall 500", "Azee 500"],
        salt_hint: "Azithromycin",
        dosage: "1 tab",
        frequency: "1-0-0 (OD)",
        duration_days: 3,
        meal_timing: "after_meal",
        schedule_times: ["08:30"],
        confidence: 0.62,
        needs_verification: true,
        catalog_match: null,
        catalog_entry_id: null,
        salt_composition: "Azithromycin (500mg)",
        candidates: [
          {
            catalog_entry_id: null,
            display_name: "Azithral 500 Tablet",
            generic_name: "Azithromycin (500mg)",
            dose_form_name: "Tablet",
            supplier_name: "Alembic",
            match_score: 0.78,
            source: "national_catalog",
          },
          {
            catalog_entry_id: null,
            display_name: "Azee 500 Tablet",
            generic_name: "Azithromycin (500mg)",
            dose_form_name: "Tablet",
            supplier_name: "Cipla",
            match_score: 0.71,
            source: "national_catalog",
          },
        ],
        duplicate_salt_warning: null,
        allergy_warning: null,
        confirmed: false,
      },
    ];
    return NextResponse.json(
      {
        items: demoItems,
        diagnosis_context: "Upper Respiratory Tract Infection",
        doctor_name: "Demo Consultation",
        follow_up_days: 5,
        advice: "Warm salt water gargles & plenty of fluids.",
        provider_used: "demo",
        escalated_to_pro: false,
      },
      { headers: HEADERS }
    );
  }

  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: HEADERS });
  }

  const session = await verifyPatientPortalSession(request, admin, new Set(["bookings", "records", "all"]));
  if (!session) {
    return NextResponse.json({ error: "Valid session required." }, { status: 401, headers: HEADERS });
  }
  if (session.forbiddenScope) {
    return NextResponse.json(
      { error: "Session scope does not allow scanning prescriptions." },
      { status: 403, headers: HEADERS }
    );
  }

  const rawBase64 = String(body.image_base64 ?? "")
    .replace(/^data:[^;]+;base64,/, "")
    .trim();
  const mimeType = String(body.mime_type || "image/jpeg").toLowerCase();
  if (!ALLOWED_SCAN_MIMES.has(mimeType)) {
    return NextResponse.json(
      { error: "Unsupported format. Use JPG, PNG, WebP, or PDF." },
      { status: 400, headers: HEADERS }
    );
  }
  if (!rawBase64 || rawBase64.length < 100 || rawBase64.length > MAX_BASE64_CHARS) {
    return NextResponse.json(
      { error: "Prescription image must be under 5 MB." },
      { status: 400, headers: HEADERS }
    );
  }

  const provider = getClinicalOcrProvider();
  if (!provider) {
    return NextResponse.json(
      {
        items: [],
        error: "Vision scanner is not configured on this environment. Please upload Rx to clinic chat for verification.",
      },
      { status: 200, headers: HEADERS }
    );
  }

  try {
    const rawResult = await provider.extractPrescription({
      base64Data: rawBase64,
      mimeType,
      escalateIfUnclear: true,
    });

    const phoneE164 = normalizeCanonicalPhone(session.patient.phone).e164;
    const activeSalts: string[] = [];
    const knownAllergies: string[] = [];

    if (phoneE164) {
      const [{ data: acct }, { data: prof }] = await Promise.all([
        admin
          .from("patient_accounts")
          .select("id")
          .eq("phone_e164", phoneE164)
          .maybeSingle(),
        admin
          .from("patient_profiles")
          .select("health_concern")
          .eq("id", session.patient.id)
          .maybeSingle(),
      ]);

      if (prof?.health_concern && /allerg/i.test(String(prof.health_concern))) {
        knownAllergies.push(String(prof.health_concern));
      }

      if (acct?.id) {
        const { data: activeRems } = await admin
          .from("medicine_reminders")
          .select("medicine_name, salt_composition")
          .eq("account_id", acct.id)
          .eq("active", true)
          .limit(30);
        for (const r of (activeRems ?? []) as Array<{
          medicine_name?: string;
          salt_composition?: string | null;
        }>) {
          if (r.salt_composition) activeSalts.push(r.salt_composition);
          else if (r.medicine_name) activeSalts.push(r.medicine_name);
        }
      }
    }

    const items = await matchIndianMedicines({
      admin,
      organizationId: session.organizationId,
      rawMedicines: rawResult.medicines,
      activeSalts,
      knownAllergies,
    });

    return NextResponse.json(
      {
        items,
        diagnosis_context: rawResult.diagnosis_context,
        doctor_name: rawResult.doctor_name,
        follow_up_days: rawResult.follow_up_days,
        advice: rawResult.advice,
        provider_used: rawResult.provider_used,
        escalated_to_pro: rawResult.escalated_to_pro,
      },
      { headers: HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        error: "Could not read prescription clearly. Please crop tightly or share directly with your clinic.",
      },
      { status: 422, headers: HEADERS }
    );
  }
}
