import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { parseServiceControls } from "@/lib/service-controls";
import { normalizeRecommendedTests } from "@/lib/encounters/mom-types";
import {
  buildFollowupDialPayload,
  hasRecentUploadedReport,
  isAlreadyBookedForFollowupWindow,
  isWithinTraiCallingHours,
} from "@/lib/encounters/followup-voice-cron";

export const dynamic = "force-dynamic";

function getVoiceEngineKey(): string {
  return (
    process.env.VOICE_ENGINE_API_KEY ||
    process.env.OMNIRELAY_VOICE_API_KEY ||
    process.env.INTERNAL_SERVICE_KEY ||
    process.env.VOICE_SERVICE_SECRET ||
    process.env.OMNIRELAY_API_KEY ||
    ""
  ).trim();
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!cronSecret || !timingSafeTokenEqual(auth, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry_run") === "1";

  if (!dryRun && !isWithinTraiCallingHours()) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "outside_trai_calling_window_09_to_2030_ist",
    });
  }

  const admin = createAdminClient();
  const now = new Date();
  const horizonIso = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString();

  let hasExtendedCols = true;
  let queryRes = await admin
    .from("patient_followups")
    .select(
      "id,organization_id,patient_id,patient_name,patient_phone,doctor_name,followup_type,reason,due_at,status,ai_call_enabled,ai_call_status,ai_call_attempts,preferred_language,recommended_tests",
    )
    .eq("ai_call_enabled", true)
    .eq("status", "pending")
    .lt("ai_call_attempts", 2)
    .gte("due_at", now.toISOString())
    .lte("due_at", horizonIso)
    .order("due_at", { ascending: true })
    .limit(25);

  if (queryRes.error && /column|schema cache/i.test(queryRes.error.message || "")) {
    hasExtendedCols = false;
    queryRes = (await admin
      .from("patient_followups")
      .select("id,organization_id,patient_name,patient_phone,doctor_name,followup_type,reason,due_at,status")
      .eq("status", "pending")
      .gte("due_at", now.toISOString())
      .lte("due_at", horizonIso)
      .order("due_at", { ascending: true })
      .limit(25)) as unknown as typeof queryRes;
  }

  const rows = (queryRes.data ?? []) as Array<Record<string, unknown>>;
  if (rows.length === 0) {
    return NextResponse.json({ ok: true, matched: 0, dialed: 0, skipped: 0, dryRun });
  }

  const voiceUrl = (process.env.VOICE_ENGINE_URL || "https://130.210.29.75.sslip.io").replace(/\/$/, "");
  const voiceKey = getVoiceEngineKey();
  const defaultCallerId = process.env.DEFAULT_OUTBOUND_CALLER_ID || process.env.EXOTEL_CALLER_ID || "08047283676";

  const orgCache = new Map<string, { allowed: boolean; reason?: string; callerId: string }>();
  let dialed = 0;
  let skipped = 0;
  const results: Array<{ id: string; action: string; reason?: string }> = [];

  for (const row of rows) {
    const id = String(row.id);
    const orgId = String(row.organization_id);
    const phone = String(row.patient_phone || "").trim();
    const dueAtIso = String(row.due_at || "");
    const patientId = row.patient_id ? String(row.patient_id) : null;

    if (!phone) {
      skipped++;
      results.push({ id, action: "skipped", reason: "missing_phone" });
      continue;
    }

    // 1. Check whether patient already booked a slot near target due date
    const { data: appts } = await admin
      .from("appointments")
      .select("id,starts_at,status")
      .eq("organization_id", orgId)
      .eq("customer_phone", phone)
      .gte("starts_at", now.toISOString())
      .limit(10);

    if (isAlreadyBookedForFollowupWindow((appts ?? []) as Array<{ starts_at?: string; status?: string }>, dueAtIso)) {
      if (!dryRun) {
        await admin
          .from("patient_followups")
          .update(
            hasExtendedCols
              ? { status: "booked", ai_call_status: "booked", updated_at: new Date().toISOString() }
              : { status: "booked", updated_at: new Date().toISOString() },
          )
          .eq("id", id);
      }
      skipped++;
      results.push({ id, action: "skipped_already_booked" });
      continue;
    }

    // 2. Consent check via patient_profiles
    if (patientId) {
      const { data: prof } = await admin
        .from("patient_profiles")
        .select("care_communications_consent")
        .eq("id", patientId)
        .maybeSingle();
      if (prof && prof.care_communications_consent === false) {
        skipped++;
        results.push({ id, action: "skipped_no_consent" });
        continue;
      }
    }

    // 3. Check org entitlement, Voice AI kill switch, and minute quota (cached per org)
    let orgGate = orgCache.get(orgId);
    if (!orgGate) {
      const [{ data: orgRow }, ent] = await Promise.all([
        admin.from("organizations").select("extra,whatsapp_phone_display").eq("id", orgId).maybeSingle(),
        checkFeatureEntitlement(orgId, "voice_ai_agent"),
      ]);
      const controls = parseServiceControls(orgRow?.extra);
      let quotaOk = true;
      if (ent.allowed && controls.outbound_voice_enabled) {
        const quota = await getVoiceQuotaStatus(orgId).catch(() => ({ allowed: true, reason: "ok" }));
        quotaOk = quota.allowed || quota.reason !== "QUOTA_AND_WALLET_EXHAUSTED";
      }
      const allowed = Boolean(ent.allowed && controls.outbound_voice_enabled && quotaOk && voiceKey);
      orgGate = {
        allowed,
        reason: !ent.allowed
          ? "not_on_voice_plan"
          : !controls.outbound_voice_enabled
            ? "outbound_voice_off"
            : !quotaOk
              ? "quota_exhausted"
              : !voiceKey
                ? "voice_key_missing"
                : undefined,
        callerId: defaultCallerId,
      };
      orgCache.set(orgId, orgGate);
    }

    if (!orgGate.allowed) {
      skipped++;
      results.push({ id, action: "skipped_voice_gate", reason: orgGate.reason });
      continue;
    }

    // 4. Optional Lab Upload check for context-aware greeting
    let uploadedReports = false;
    if (patientId) {
      const { data: docs } = await admin
        .from("patient_documents")
        .select("created_at,document_type")
        .eq("organization_id", orgId)
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })
        .limit(5);
      uploadedReports = hasRecentUploadedReport(
        (docs ?? []) as Array<{ created_at?: string; document_type?: string }>,
      );
    }

    const dialPayload = buildFollowupDialPayload({
      followupId: id,
      organizationId: orgId,
      patientName: String(row.patient_name || "Patient"),
      patientPhoneE164: phone,
      doctorName: row.doctor_name ? String(row.doctor_name) : null,
      dueAtIso,
      followupType: String(row.followup_type || "followup_booking"),
      reason: row.reason ? String(row.reason) : null,
      preferredLanguage: row.preferred_language ? String(row.preferred_language) : null,
      recommendedTests: normalizeRecommendedTests(row.recommended_tests),
      hasUploadedReports: uploadedReports,
      callerId: orgGate.callerId,
    });

    if (dryRun) {
      dialed++;
      results.push({ id, action: "dry_run_would_dial" });
      continue;
    }

    try {
      const resp = await fetch(`${voiceUrl}/api/voice/dial`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": voiceKey,
          Authorization: `Bearer ${voiceKey}`,
        },
        body: JSON.stringify(dialPayload),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await resp.json().catch(() => ({}))) as { call_sid?: string; detail?: unknown };
      const attempts = Number(row.ai_call_attempts ?? 0) + 1;

      if (resp.ok) {
        dialed++;
        await admin
          .from("patient_followups")
          .update(
            hasExtendedCols
              ? {
                  status: "notified",
                  ai_call_status: "dialing",
                  ai_call_attempts: attempts,
                  last_call_sid: json.call_sid ?? null,
                  last_called_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                }
              : {
                  status: "notified",
                  last_called_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
          )
          .eq("id", id);
        results.push({ id, action: "dialed" });
      } else {
        skipped++;
        await admin
          .from("patient_followups")
          .update(
            hasExtendedCols
              ? {
                  ai_call_status: "unreachable",
                  ai_call_attempts: attempts,
                  last_called_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                }
              : {
                  last_called_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                },
          )
          .eq("id", id);

        if (patientId && String(row.followup_type) === "post_procedure" && attempts >= 2) {
          await admin.from("patient_care_tasks").insert({
            organization_id: orgId,
            patient_id: patientId,
            task_type: "call",
            title: `Manual post-procedure follow-up needed: ${String(row.patient_name)}`.slice(0, 155),
            details: `AI outbound booking call failed/unanswered twice (${String(json.detail ?? resp.status)}).`,
            priority: "high",
            status: "open",
          });
        }
        results.push({ id, action: "dial_failed", reason: `HTTP ${resp.status}` });
      }
    } catch (err) {
      skipped++;
      results.push({ id, action: "dial_error", reason: err instanceof Error ? err.message : "timeout" });
    }
  }

  return NextResponse.json({
    ok: true,
    matched: rows.length,
    dialed,
    skipped,
    dryRun,
    results,
  });
}
