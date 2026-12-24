import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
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
