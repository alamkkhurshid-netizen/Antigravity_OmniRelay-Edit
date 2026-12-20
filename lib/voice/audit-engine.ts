import crypto from "crypto";
import { createAdminClient } from "../supabase/admin.ts";
import { sanitizeAuditPatch, type ValidVoicePatch } from "./audit-schema.ts";
import { cleanEnvValue, resolveGeminiModelName } from "../ai/model-resolver.ts";

export interface ScreenedClinicMetrics {
  totalCalls: number;
  flaggedLogs: any[];
  bookingRate: number;
  shortHangupRate: number;
  avgLatencyMs: number;
  negativeFeedbackCount: number;
  qualityScore: number;
  riskTier: "green" | "amber" | "red";
  frictionTags: string[];
  intentSamples: { text: string; outcome: string }[];
}

export interface GeneratedClinicSuggestion {
  category: "custom_faq" | "doctor_alias" | "diagnostic_prep" | "greeting_tweak" | "language_mode" | "package_tweak";
  title: string;
  reason: string;
  evidenceCount: number;
  proposedPatch: ValidVoicePatch;
}

export interface ClinicAuditEvaluation {
  summary: string;
  topFrictionPoints: { label: string; count: number; detail: string }[];
  unmetPatientIntents: { topic: string; count: number; sample: string }[];
  suggestions: GeneratedClinicSuggestion[];
}

export interface GlobalProposalCandidate {
  proposalType: "global_config" | "code_fix";
  title: string;
  affectedClinicsCount: number;
  affectedCallsCount: number;
  anonymizedSummary: string;
  proposedRulePatch: Record<string, any> | null;
  antigravityBrief: string | null;
}

function extractLatencyMs(metrics: any): number | null {
  if (!metrics || typeof metrics !== "object") return null;
  const val = Number(metrics.avg_turn_ms ?? metrics.ttfa_ms ?? metrics.avg_latency_ms ?? 0);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractUserUtterances(transcript: any): string[] {
  if (!Array.isArray(transcript)) return [];
  const out: string[] = [];
  for (const turn of transcript) {
    if (!turn || typeof turn !== "object") continue;
    const role = String(turn.role || turn.speaker || "").toLowerCase();
    if (role === "user" || role === "caller") {
      const text = typeof turn.content === "string" ? turn.content : String(turn.text || "");
      if (text.trim()) out.push(text.trim().slice(0, 240));
    }
  }
  return out;
}

/**
 * Stage 1: Deterministic call screener (zero LLM cost).
 * Flags short hangups, high turn latency, unbooked multi-turn calls, emergencies, and negative feedback.
 */
export function screenClinicLogsDeterministically(logs: any[], feedbackRows: any[] = []): ScreenedClinicMetrics {
  const totalCalls = logs.length;
  if (totalCalls === 0) {
    return {
      totalCalls: 0,
      flaggedLogs: [],
      bookingRate: 0,
      shortHangupRate: 0,
      avgLatencyMs: 0,
      negativeFeedbackCount: 0,
      qualityScore: 95,
      riskTier: "green",
      frictionTags: [],
      intentSamples: [],
    };
  }

  let booked = 0;
  let shortHangups = 0;
  let latencySum = 0;
  let latencyCount = 0;
  const flaggedLogs: any[] = [];
  const frictionSet = new Set<string>();
  const intentSamples: { text: string; outcome: string }[] = [];

  for (const row of logs) {
    const dur = Number(row.duration_seconds || 0);
    const outcome = String(row.outcome || "");
    const latMs = extractLatencyMs(row.latency_metrics);
    const utterances = extractUserUtterances(row.transcript);

    if (outcome === "appointment_booked" || outcome === "appointment_confirmed") booked += 1;
    if (outcome === "caller_hung_up" || dur < 20) shortHangups += 1;
    if (latMs !== null) {
      latencySum += latMs;
      latencyCount += 1;
    }

    const isFlagged =
      outcome === "caller_hung_up" ||
      dur < 20 ||
      Boolean(row.emergency_flag) ||
      (latMs !== null && latMs > 1800) ||
      (utterances.length >= 4 && outcome === "inquiry_resolved");

    if (isFlagged) {
      if (dur < 20 || outcome === "caller_hung_up") frictionSet.add("short_hangup");
      if (latMs !== null && latMs > 1800) frictionSet.add("high_latency_turn");
      if (flaggedLogs.length < 40) flaggedLogs.push(row);
    }

    for (const u of utterances) {
      if (intentSamples.length < 60) intentSamples.push({ text: u, outcome });
    }
  }

  const negativeFeedbackCount = feedbackRows.filter(
    (f) => f.sentiment === "negative" || (typeof f.rating === "number" && f.rating <= 3)
  ).length;
  if (negativeFeedbackCount > 0) frictionSet.add("negative_patient_feedback");

  const bookingRate = Number(((booked / totalCalls) * 100).toFixed(2));
  const shortHangupRate = Number(((shortHangups / totalCalls) * 100).toFixed(2));
  const avgLatencyMs = latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;

  let score = 92;
  score -= Math.min(35, shortHangupRate * 0.55);
  if (avgLatencyMs > 1500) score -= Math.min(18, ((avgLatencyMs - 1500) / 100) * 2);
  score -= Math.min(20, negativeFeedbackCount * 6);
  if (bookingRate >= 25) score += 5;

  const qualityScore = Math.max(0, Math.min(100, Math.round(score)));
  const riskTier: "green" | "amber" | "red" =
    qualityScore >= 80 ? "green" : qualityScore >= 65 ? "amber" : "red";

  return {
    totalCalls,
    flaggedLogs,
    bookingRate,
    shortHangupRate,
    avgLatencyMs,
    negativeFeedbackCount,
    qualityScore,
    riskTier,
    frictionTags: Array.from(frictionSet),
    intentSamples,
  };
}

const INTENT_DETECTORS: Array<{
  regex: RegExp;
  topic: string;
  category: GeneratedClinicSuggestion["category"];
  title: string;
  buildPatch: (clinicName: string) => ValidVoicePatch;
}> = [
  {
    regex: /home\s*(blood|sample|collection)|home\s*visit/i,
    topic: "Home sample collection timings & charges",
    category: "diagnostic_prep",
    title: "Add Home Sample Collection Rules",
    buildPatch: () =>
      sanitizeAuditPatch({
        diagnostic_prep_rules: [
          {
            test_name: "Home Blood & Sample Collection",
            prep_instructions: "Morning phlebotomy visits run 6:00 AM to 11:00 AM daily; fasting samples preferred before 9:30 AM.",
            home_collection_available: true,
            home_collection_fee_inr: 150,
          },
        ],
      }),
  },
  {
    regex: /sunday|weekend|holiday|open\s*today|timing|hours/i,
    topic: "Sunday / holiday & OPD timing inquiries",
    category: "custom_faq",
    title: "Clarify Sunday & OPD Timings FAQ",
    buildPatch: (clinicName) =>
      sanitizeAuditPatch({
        custom_faqs: [
          {
            question: "Are you open on Sundays and what are the OPD/lab hours?",
            answer: `${clinicName} morning diagnostic collection starts at 7:30 AM Monday-Saturday. Sunday slots are by prior appointment confirmation.`,
            category: "timings",
          },
        ],
      }),
  },
  {
    regex: /fasting|empty\s*stomach|lipid|thyroid|sugar|hba1c|usg|ultrasound/i,
    topic: "Diagnostic test fasting & prep instructions",
    category: "diagnostic_prep",
    title: "Add Fasting & Ultrasound Prep Guidance",
    buildPatch: () =>
      sanitizeAuditPatch({
        diagnostic_prep_rules: [
          {
            test_name: "Fasting Blood / Lipid / Glucose Profile",
            prep_instructions: "10-12 hours overnight fasting required; plain water is allowed before sample collection.",
            home_collection_available: true,
          },
        ],
      }),
  },
  {
    regex: /report|when.*ready|whatsapp.*report|pdf/i,
    topic: "Lab report turnaround & WhatsApp delivery",
    category: "custom_faq",
    title: "Add Report Turnaround FAQ",
    buildPatch: () =>
      sanitizeAuditPatch({
        custom_faqs: [
          {
            question: "When and how will I get my diagnostic report?",
            answer: "Routine blood reports are delivered on WhatsApp the same evening by 7:00 PM; specialized panels take 24-48 hours.",
            category: "reports",
          },
        ],
      }),
  },
];

/**
 * Stage 2 (Heuristic/Deterministic Fallback + Base Extractor):
 * Produces grounded clinic friction points, unmet patient intents, and schema-validated patches.
 */
export function evaluateClinicAuditHeuristically(
  clinicName: string,
  screened: ScreenedClinicMetrics
): ClinicAuditEvaluation {
  const topFrictionPoints: { label: string; count: number; detail: string }[] = [];
  const unmetPatientIntents: { topic: string; count: number; sample: string }[] = [];
  const suggestions: GeneratedClinicSuggestion[] = [];

  if (screened.shortHangupRate >= 25) {
    topFrictionPoints.push({
      label: "Early Caller Hangups (<20s)",
      count: screened.flaggedLogs.length,
      detail: `${screened.shortHangupRate}% of calls ended under 20s.`,
    });
    suggestions.push({
      category: "greeting_tweak",
      title: "Shorten Opening Greeting for Faster Engagement",
      reason: `${screened.shortHangupRate}% of callers disconnected before completing the first turn.`,
      evidenceCount: screened.flaggedLogs.length,
      proposedPatch: sanitizeAuditPatch({
        greeting_message: `Namaste, ${clinicName}! How can I help you with an appointment or test today?`,
      }),
    });
  }

  if (screened.avgLatencyMs > 1600) {
    topFrictionPoints.push({
      label: "High Voice Response Latency",
      count: screened.flaggedLogs.length,
      detail: `Average turn latency was ${screened.avgLatencyMs}ms (target <1400ms).`,
    });
  }

  for (const detector of INTENT_DETECTORS) {
    const hits = screened.intentSamples.filter((s) => detector.regex.test(s.text));
    if (hits.length > 0) {
      unmetPatientIntents.push({
        topic: detector.topic,
        count: hits.length,
        sample: hits[0].text,
      });
      suggestions.push({
        category: detector.category,
        title: detector.title,
        reason: `${hits.length} caller(s) asked about "${detector.topic}" this week.`,
        evidenceCount: hits.length,
        proposedPatch: detector.buildPatch(clinicName),
      });
    }
  }

  const summary =
    screened.totalCalls === 0
      ? `No calls recorded for ${clinicName} in the last 7 days.`
      : `${clinicName} handled ${screened.totalCalls} calls (${screened.bookingRate}% booking conversion, ${screened.shortHangupRate}% early hangups). Quality Score: ${screened.qualityScore}/100.`;

  return { summary, topFrictionPoints, unmetPatientIntents, suggestions };
}

/**
 * Optional LLM refinement pass (Gemini) when GEMINI_API_KEY / GOOGLE_API_KEY is configured.
 * Falls back safely to deterministic evaluation on any API error.
 */
async function enrichAuditWithGemini(
  clinicName: string,
  screened: ScreenedClinicMetrics,
  baseEval: ClinicAuditEvaluation
): Promise<ClinicAuditEvaluation> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey || screened.flaggedLogs.length === 0) return baseEval;

  try {
    const cleanKey = cleanEnvValue(apiKey, "GEMINI_API_KEY");
    const modelName = await resolveGeminiModelName(cleanKey, "gemini-flash-lite-latest");
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(cleanKey);
    const model = genAI.getGenerativeModel({ model: modelName });

    const snippets = screened.flaggedLogs.slice(0, 15).map((l) => ({
      outcome: l.outcome,
      dur_s: l.duration_seconds,
      utterances: extractUserUtterances(l.transcript).slice(0, 4),
    }));

    const prompt = `You are the Synthycon Voice Quality Auditor reviewing anonymized call snippets for "${clinicName}".
Metrics: total=${screened.totalCalls}, booking_rate=${screened.bookingRate}%, short_hangup_rate=${screened.shortHangupRate}%, avg_latency_ms=${screened.avgLatencyMs}.
Return ONLY valid JSON:
{
  "summary": "1-2 concise actionable sentences",
  "extra_faqs": [{"question":"...", "answer":"...", "category":"clinic"}]
}
Snippets: ${JSON.stringify(snippets)}`;

    const res = await model.generateContent(prompt);
    const text = res.response.text().replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(text);

    if (typeof parsed.summary === "string" && parsed.summary.trim()) {
      baseEval.summary = parsed.summary.trim().slice(0, 500);
    }
    if (Array.isArray(parsed.extra_faqs) && parsed.extra_faqs.length > 0) {
      const cleanPatch = sanitizeAuditPatch({ custom_faqs: parsed.extra_faqs.slice(0, 3) });
      if (cleanPatch.custom_faqs && cleanPatch.custom_faqs.length > 0) {
        baseEval.suggestions.push({
          category: "custom_faq",
          title: "AI-Detected Patient FAQ Additions",
          reason: "Recurring patient questions extracted from this week's call transcripts.",
          evidenceCount: screened.flaggedLogs.length,
          proposedPatch: cleanPatch,
        });
      }
    }
  } catch {
    // Non-fatal fallback to deterministic audit
  }
  return baseEval;
}

/**
 * Stage 3: Aggregates anonymized cross-clinic patterns (>= 3 clinics) into Track 1 Global Proposals.
 */
export function aggregateGlobalProposals(
  clinicResults: Array<{
    organizationId: string;
    clinicName: string;
    qualityScore: number;
    riskTier: string;
    flaggedCount: number;
    avgLatencyMs: number;
    shortHangupRate: number;
    unmetIntents: string[];
    frictionTags: string[];
  }>
): GlobalProposalCandidate[] {
  const proposals: GlobalProposalCandidate[] = [];

  const intentClinicCount = new Map<string, { clinics: number; calls: number }>();
  const highLatencyClinics = clinicResults.filter((c) => c.avgLatencyMs > 1800);
  const hangupClinics = clinicResults.filter((c) => c.shortHangupRate > 25);

  for (const c of clinicResults) {
    for (const intent of c.unmetIntents) {
      const entry = intentClinicCount.get(intent) || { clinics: 0, calls: 0 };
      entry.clinics += 1;
      entry.calls += c.flaggedCount;
      intentClinicCount.set(intent, entry);
    }
  }

  for (const [intent, stats] of intentClinicCount.entries()) {
    if (stats.clinics >= 3) {
      proposals.push({
        proposalType: "global_config",
        title: `Global Diagnostic & Intent Prompt Rule: ${intent}`,
        affectedClinicsCount: stats.clinics,
        affectedCallsCount: stats.calls,
        anonymizedSummary: `${stats.clinics} clinics showed unmet caller questions around "${intent}". Recommend adding global diagnostic vocabulary & prompt guidance.`,
        proposedRulePatch: {
          rule_key: "global_keyterms",
          add_terms: ["CBC", "HbA1c", "Lipid Profile", "Thyroid", "USG", "Home Collection", "Fasting"],
          global_prompt_addenda: `Always answer diagnostic timing, fasting, and home-collection questions concisely in 1-2 sentences before offering slot booking.`,
        },
        antigravityBrief: null,
      });
    }
  }

  if (highLatencyClinics.length >= 3) {
    proposals.push({
      proposalType: "code_fix",
      title: "Pipeline Turn-Latency Optimization (>1800ms Fleet Pattern)",
      affectedClinicsCount: highLatencyClinics.length,
      affectedCallsCount: highLatencyClinics.reduce((s, c) => s + c.flaggedCount, 0),
      anonymizedSummary: `${highLatencyClinics.length} clinics averaged >1800ms turn latency this week.`,
      proposedRulePatch: null,
      antigravityBrief: [
        `# Antigravity Fix Brief: Fleet Turn-Latency Regression`,
        `- Affected Clinics: ${highLatencyClinics.length}`,
        `- Inspect: omnirelay-voice/pipeline/factory.py, echo_guard_turn.py, resilient_llm.py`,
        `- Action: Profile STT endpointing + TTS first-byte latency and tighten streaming overlap.`,
      ].join("\n"),
    });
  }

  if (hangupClinics.length >= 3) {
    proposals.push({
      proposalType: "code_fix",
      title: "Early Hangup (<20s) VAD / Greeting Delay Investigation",
      affectedClinicsCount: hangupClinics.length,
      affectedCallsCount: hangupClinics.reduce((s, c) => s + c.flaggedCount, 0),
      anonymizedSummary: `${hangupClinics.length} clinics experienced >25% early hangups (<20s).`,
      proposedRulePatch: null,
      antigravityBrief: [
        `# Antigravity Fix Brief: Early Caller Hangup Mitigation`,
        `- Affected Clinics: ${hangupClinics.length}`,
        `- Inspect: omnirelay-voice/server/routes/websocket.py (on_client_connected greeting timing) & echo_guard_turn.py`,
        `- Action: Ensure cached MP3/PCM greeting plays within <400ms of stream start.`,
      ].join("\n"),
    });
  }

  return proposals;
}

/**
 * Executes full 7-day audit run across 1 clinic or entire active fleet.
 */
export async function runVoiceAuditPipeline(opts: {
  scope: "weekly_cron" | "manual_oem" | "manual_clinic";
  organizationId?: string;
  triggeredBy?: string;
}) {
  const admin = createAdminClient();
  const untilDate = new Date();
  const sinceDate = new Date(untilDate.getTime() - 7 * 24 * 3600 * 1000);

  const { data: runRow, error: runErr } = await admin
    .from("voice_audit_runs")
    .insert({
      run_scope: opts.scope,
      triggered_by: opts.triggeredBy || null,
      period_start: sinceDate.toISOString(),
      period_end: untilDate.toISOString(),
      status: "running",
    })
    .select("id")
    .single();

  if (runErr || !runRow) {
    throw new Error(`Failed to initialize audit run: ${runErr?.message || "unknown"}`);
  }

  let orgsQuery = admin.from("organizations").select("id, name");
  if (opts.organizationId) orgsQuery = orgsQuery.eq("id", opts.organizationId);
  const { data: orgs } = await orgsQuery;
  const targetOrgs = orgs || [];

  let totalCallsScanned = 0;
  let clinicsScanned = 0;
  const fleetAggregateInputs: Array<{
    organizationId: string;
    clinicName: string;
    qualityScore: number;
    riskTier: string;
    flaggedCount: number;
    avgLatencyMs: number;
    shortHangupRate: number;
    unmetIntents: string[];
    frictionTags: string[];
  }> = [];

  for (const org of targetOrgs) {
    try {
      const [{ data: logs }, { data: feedback }] = await Promise.all([
        admin
          .from("voice_call_logs")
          .select("id, outcome, duration_seconds, emergency_flag, latency_metrics, transcript, created_at")
          .eq("org_id", org.id)
          .gte("created_at", sinceDate.toISOString())
          .order("created_at", { ascending: false })
          .limit(500),
        admin
          .from("patient_feedback")
          .select("rating, sentiment, category_tags, action_note, escalation_status")
          .eq("organization_id", org.id)
          .gte("created_at", sinceDate.toISOString())
          .limit(200),
      ]);

      const callList = logs || [];
      if (callList.length === 0 && opts.scope !== "manual_clinic") continue;

      clinicsScanned += 1;
      totalCallsScanned += callList.length;

      const screened = screenClinicLogsDeterministically(callList, feedback || []);
      const baseEval = evaluateClinicAuditHeuristically(org.name || "Clinic", screened);
      const evaluation = await enrichAuditWithGemini(org.name || "Clinic", screened, baseEval);

      const { data: auditRow } = await admin
        .from("voice_clinic_weekly_audits")
        .insert({
          run_id: runRow.id,
          organization_id: org.id,
          clinic_name: org.name || "Clinic",
          quality_score: screened.qualityScore,
          risk_tier: screened.riskTier,
          total_calls: screened.totalCalls,
          flagged_calls: screened.flaggedLogs.length,
          booking_rate: screened.bookingRate,
          short_hangup_rate: screened.shortHangupRate,
          avg_latency_ms: screened.avgLatencyMs,
          summary: evaluation.summary,
          top_friction_points: evaluation.topFrictionPoints,
          unmet_patient_intents: evaluation.unmetPatientIntents,
        })
        .select("id")
        .single();

      if (auditRow && evaluation.suggestions.length > 0) {
        const expiresAt = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
        const suggestionRows = evaluation.suggestions.map((s) => ({
          audit_id: auditRow.id,
          organization_id: org.id,
          track: "clinic_config",
          category: s.category,
          title: s.title,
          reason: s.reason,
          evidence_count: s.evidenceCount,
          proposed_patch: s.proposedPatch,
          approval_token: crypto.randomBytes(18).toString("base64url"),
          approval_token_expires_at: expiresAt,
          status: "pending",
        }));
        await admin.from("voice_audit_suggestions").insert(suggestionRows);
      }

      if (screened.riskTier === "red" && screened.totalCalls > 0) {
        await admin.from("app_notifications").insert({
          organization_id: org.id,
          notification_type: "system_alert",
          priority: "high",
          title: `Red Voice Quality Alert (${screened.qualityScore}/100)`,
          body: evaluation.summary,
          href: "/oem/voice-audit",
          entity_type: "voice_audit",
          entity_id: auditRow?.id || runRow.id,
          escalation_level: 2,
        });
      }

      fleetAggregateInputs.push({
        organizationId: org.id,
        clinicName: org.name || "Clinic",
        qualityScore: screened.qualityScore,
        riskTier: screened.riskTier,
        flaggedCount: screened.flaggedLogs.length,
        avgLatencyMs: screened.avgLatencyMs,
        shortHangupRate: screened.shortHangupRate,
        unmetIntents: evaluation.unmetPatientIntents.map((u) => u.topic),
        frictionTags: screened.frictionTags,
      });
    } catch (orgErr) {
      console.warn(`[VoiceAudit] Failed scanning org ${org.id}:`, orgErr);
    }
  }

  let globalProposalsCreated = 0;
  if (!opts.organizationId && fleetAggregateInputs.length > 0) {
    const globals = aggregateGlobalProposals(fleetAggregateInputs);
    if (globals.length > 0) {
      await admin.from("voice_audit_global_proposals").insert(
        globals.map((g) => ({
          run_id: runRow.id,
          proposal_type: g.proposalType,
          title: g.title,
          affected_clinics_count: g.affectedClinicsCount,
          affected_calls_count: g.affectedCallsCount,
          anonymized_summary: g.anonymizedSummary,
          proposed_rule_patch: g.proposedRulePatch,
          antigravity_brief: g.antigravityBrief,
          status: "pending",
        }))
      );
      globalProposalsCreated = globals.length;
    }
  }

  await admin
    .from("voice_audit_runs")
    .update({
      clinics_scanned: clinicsScanned,
      calls_scanned: totalCallsScanned,
      status: "completed",
      completed_at: new Date().toISOString(),
    })
    .eq("id", runRow.id);

  return {
    runId: runRow.id,
    clinicsScanned,
    totalCallsScanned,
    globalProposalsCreated,
  };
}
