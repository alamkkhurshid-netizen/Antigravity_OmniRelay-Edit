import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { consumeMonthlyFeatureQuota } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { generateConsultationMom } from "@/lib/encounters/mom-scribe";

export const dynamic = "force-dynamic";

type SummarizePayload = {
  transcript?: string;
  diagnosisHint?: string | null;
  visitType?: string | null;
  patientName?: string | null;
};

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }

  const quota = await consumeMonthlyFeatureQuota({
    organizationId: gate.organization.id,
    fullFeatureKey: "visit_notes_scribe",
    cappedFeatureKey: "visit_notes_scribe_capped",
    cappedMonthlyLimit: 150,
    usageBucketKey: "visit_notes_scribe",
  });
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.reason || "Visit Notes Scribe requires Voice Starter or Pro Growth Suite.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS },
    );
  }

  const body = (await request.json().catch(() => ({}))) as SummarizePayload;
  const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
  if (transcript.length < 10) {
    return NextResponse.json(
      { error: "Please record or enter at least a short consultation discussion before generating MOM." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { mom, modelUsed } = await generateConsultationMom({
    transcript,
    diagnosisHint: typeof body.diagnosisHint === "string" ? body.diagnosisHint : null,
    visitType: typeof body.visitType === "string" ? body.visitType : null,
    patientName: typeof body.patientName === "string" ? body.patientName : null,
  });

  return NextResponse.json({ mom, modelUsed }, { headers: NO_STORE_HEADERS });
}
