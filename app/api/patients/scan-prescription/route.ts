import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { consumeMonthlyFeatureQuota } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";
import { matchIndianMedicines } from "@/lib/ocr/indian-drug-matcher";
import { getClinicalOcrProvider } from "@/lib/ocr/provider";

const ALLOWED_SCAN_MIMES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_BASE64_CHARS = 7 * 1024 * 1024;

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization } = gate;

  const ocrQuota = await consumeMonthlyFeatureQuota({
    organizationId: organization.id,
    fullFeatureKey: "report_ocr",
    cappedFeatureKey: "report_ocr_capped",
    cappedMonthlyLimit: 100,
    usageBucketKey: "report_ocr",
  });
  if (!ocrQuota.allowed) {
    return NextResponse.json(
      { error: ocrQuota.reason || "Prescription OCR requires Voice Starter or Pro Growth Suite.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    image_base64?: string;
    mime_type?: string;
    patientId?: string;
  };

  const rawBase64 = String(body.image_base64 ?? "")
    .replace(/^data:[^;]+;base64,/, "")
    .trim();
  const mimeType = String(body.mime_type || "image/jpeg").toLowerCase();
  if (!ALLOWED_SCAN_MIMES.has(mimeType)) {
    return NextResponse.json(
      { error: "Unsupported format. Use JPG, PNG, WebP, or PDF." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (!rawBase64 || rawBase64.length < 100 || rawBase64.length > MAX_BASE64_CHARS) {
    return NextResponse.json(
      { error: "Prescription image must be under 5 MB." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const provider = getClinicalOcrProvider();
  if (!provider) {
    return NextResponse.json(
      { error: "Vision engine is not configured." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const knownAllergies: string[] = [];
  const activeSalts: string[] = [];

  if (body.patientId && UUID_RE.test(body.patientId)) {
    const [{ data: pat }, { data: recentRx }] = await Promise.all([
      admin
        .from("patient_profiles")
        .select("id, health_concern")
        .eq("id", body.patientId)
        .eq("organization_id", organization.id)
        .maybeSingle(),
      admin
        .from("prescriptions")
        .select("items:prescription_items(medicine_name, catalogue_snapshot)")
        .eq("organization_id", organization.id)
        .eq("patient_id", body.patientId)
        .order("issued_at", { ascending: false })
        .limit(3),
    ]);

    if (pat?.health_concern && /allerg/i.test(String(pat.health_concern))) {
      knownAllergies.push(String(pat.health_concern));
    }
    for (const rx of (recentRx ?? []) as Array<{ items?: Array<{ medicine_name?: string; catalogue_snapshot?: { generic_name?: string | null } }> }>) {
      for (const it of rx.items ?? []) {
        if (it.catalogue_snapshot?.generic_name) activeSalts.push(it.catalogue_snapshot.generic_name);
        else if (it.medicine_name) activeSalts.push(it.medicine_name);
      }
    }
  }

  try {
    const rawResult = await provider.extractPrescription({
      base64Data: rawBase64,
      mimeType,
      escalateIfUnclear: true,
    });

    const items = await matchIndianMedicines({
      admin,
      organizationId: organization.id,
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
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not scan handwritten prescription cleanly." },
      { status: 422, headers: NO_STORE_HEADERS }
    );
  }
}
