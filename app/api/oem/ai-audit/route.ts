import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { runAiVisibilityAudit } from "@/lib/geo/audit-engine";

export const dynamic = "force-dynamic";

async function requireOemOperator() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, status: 401, user: null };
  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return { ok: false as const, status: 403, user };
  return { ok: true as const, status: 200, user };
}

export async function GET() {
  const auth = await requireOemOperator();
  if (!auth.ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: auth.status, headers: NO_STORE_HEADERS });
  }

  const admin = createAdminClient();
  const { data: audits, error } = await admin
    .from("ai_visibility_audits")
    .select("id, share_code, clinic_name, city, locality, specialty, competitors, overall_mention_rate, gemini_score, openai_score, perplexity_score, readiness_score, engine_status, summary_text, is_prospect, created_at")
    .eq("is_prospect", true)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error && /relation|does not exist/i.test(error.message || "")) {
    return NextResponse.json({ migrationPending: true, audits: [] }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ audits: audits ?? [] }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const auth = await requireOemOperator();
  if (!auth.ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: auth.status, headers: NO_STORE_HEADERS });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const clinicName = String(body.clinicName ?? "").trim().slice(0, 120);
  const city = String(body.city ?? "").trim().slice(0, 80);
  const locality = String(body.locality ?? "").trim().slice(0, 80);
  const specialty = String(body.specialty ?? "").trim().slice(0, 120);
  const targetPhone = body.phone ? String(body.phone).trim().slice(0, 30) : null;
  const languageFocus = String(body.languageFocus ?? "en");

  if (!clinicName || !city || !specialty) {
    return NextResponse.json(
      { error: "Prospect Clinic Name, City, and Specialty are required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const competitors = Array.isArray(body.competitors)
    ? body.competitors.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
    : String(body.competitors ?? "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
        .slice(0, 3);

  const report = await runAiVisibilityAudit({
    clinicName,
    city,
    locality,
    specialty,
    competitors,
    languageFocus,
    targetPhone,
    maxPrompts: 7,
  });

  const admin = createAdminClient();
  const { data: saved, error } = await admin
    .from("ai_visibility_audits")
    .insert({
      share_code: report.shareCode,
      organization_id: null,
      is_prospect: true,
      clinic_name: report.clinicName,
      city: report.city,
      locality: report.locality,
      specialty: report.specialty,
      competitors: report.competitors,
      prompts_run: report.prompts,
      overall_mention_rate: report.overallMentionRate,
      gemini_score: report.geminiScore,
      openai_score: report.openaiScore,
      perplexity_score: report.perplexityScore,
      maps_score: report.mapsScore,
      readiness_score: report.readinessScore,
      technical_checks: report.technicalChecks,
      citations: report.topCitations,
      fact_drift_alerts: report.factDriftAlerts,
      engine_status: report.engineStatus,
      summary_text: report.summaryText,
      created_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    { ok: true, audit: saved, shareUrl: `/audit/ai/${report.shareCode}` },
    { status: 201, headers: NO_STORE_HEADERS }
  );
}
