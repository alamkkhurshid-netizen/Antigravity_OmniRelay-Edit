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

const RETRY_COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3h cushion: 2:30 PM IST -> 6:30 PM IST retry
const WA_HEADSTART_MS = 2 * 60 * 60 * 1000; // Wait >=2h after Day N-1 morning WhatsApp before dialing non-critical calls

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

function getLast10Digits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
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
  const lookbackIso = new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString();
  const horizonIso = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString();

  // Fail closed if extended migration columns are missing — never bypass ai_call_enabled / attempts gates
  const queryRes = await admin
    .from("patient_followups")
    .select(
      "id,organization_id,patient_id,patient_name,patient_phone,doctor_name,followup_type,reason,priority,due_at,status,ai_call_enabled,ai_call_status,ai_call_attempts,preferred_language,recommended_tests,last_called_at",
    )
    .eq("ai_call_enabled", true)
    .in("status", ["pending", "notified"])
    .in("ai_call_status", ["pending", "retry_pending"])
    .lt("ai_call_attempts", 2)
    .gte("due_at", lookbackIso)
    .lte("due_at", horizonIso)
    .order("due_at", { ascending: true })
    .limit(25);

  if (queryRes.error) {
    console.error("[followup-voice-scheduler] Query blocked / migration required:", queryRes.error.message);
    return NextResponse.json(
      { ok: false, skipped: true, reason: "voice_migration_or_query_error", detail: queryRes.error.message },
      { status: 503 },
    );
  }

  const rows = (queryRes.data ?? []) as Array<Record<string, unknown>>;
  if (rows.length === 0) {
    return NextResponse.json({ ok: true, matched: 0, dialed: 0, skipped: 0, dryRun });
  }

  const voiceUrlRaw = (process.env.VOICE_ENGINE_URL || "").trim().replace(/\/$/, "");
  if (!voiceUrlRaw) {
    return NextResponse.json({ error: "VOICE_ENGINE_URL is not configured" }, { status: 503 });
  }
  const voiceUrl = voiceUrlRaw;
  const voiceKey = getVoiceEngineKey();
  const fallbackCallerId = (process.env.DEFAULT_OUTBOUND_CALLER_ID || process.env.EXOTEL_CALLER_ID || "").trim();

  const orgCache = new Map<string, { allowed: boolean; reason?: string; callerId: string }>();
  let dialed = 0;
  let skipped = 0;
  const results: Array<{ id: string; action: string; reason?: string }> = [];

  for (const row of rows) {
    const id = String(row.id);
    const orgId = String(row.organization_id);
    const phone = String(row.patient_phone || "").trim();
    const last10 = getLast10Digits(phone);
    const dueAtIso = String(row.due_at || "");
    const patientId = row.patient_id ? String(row.patient_id) : null;
    const priorAttempts = Number(row.ai_call_attempts ?? 0);
    const lastCalledAtMs = row.last_called_at ? Date.parse(String(row.last_called_at)) : Number.NaN;

    if (!last10 || last10.length < 10) {
      skipped++;
      results.push({ id, action: "skipped", reason: "missing_or_invalid_phone" });
      continue;
    }

    if (!Number.isNaN(lastCalledAtMs) && now.getTime() - lastCalledAtMs < RETRY_COOLDOWN_MS) {
      skipped++;
      results.push({ id, action: "skipped_retry_cooldown" });
      continue;
    }

    // Wait >=2h after an active Day N-1 morning WhatsApp reminder so patients can self-book before AI calls
    if (patientId && priorAttempts === 0 && String(row.priority || "") !== "critical") {
      const { data: recentWa } = await admin
        .from("care_reminders")
        .select("scheduled_for")
        .eq("organization_id", orgId)
        .eq("patient_id", patientId)
        .eq("reminder_type", "follow_up")
        .eq("status", "active")
        .gte("scheduled_for", new Date(now.getTime() - WA_HEADSTART_MS).toISOString())
        .lte("scheduled_for", now.toISOString())
        .limit(1);
      if (recentWa && recentWa.length > 0) {
        skipped++;
        results.push({ id, action: "skipped_waiting_whatsapp_window" });
        continue;
      }
    }

    // 1. Fail-closed Care Communications consent check scoped to org
    if (!patientId) {
      skipped++;
      results.push({ id, action: "skipped_no_patient_id_for_consent" });
      continue;
    }
    const { data: prof, error: profErr } = await admin
      .from("patient_profiles")
      .select("care_communications_consent")
      .eq("id", patientId)
      .eq("organization_id", orgId)
      .maybeSingle();

    if (profErr || !prof || prof.care_communications_consent !== true) {
      skipped++;
      results.push({ id, action: "skipped_consent_not_verified" });
      continue;
    }

    // 2. Normalized last-10-digit check for already-booked visit in target window
    const { data: appts } = await admin
      .from("appointments")
      .select("id,starts_at,status")
      .eq("organization_id", orgId)
      .ilike("customer_phone", `%${last10}%`)
      .gte("starts_at", now.toISOString())
      .limit(10);

    if (isAlreadyBookedForFollowupWindow((appts ?? []) as Array<{ starts_at?: string; status?: string }>, dueAtIso)) {
      if (!dryRun) {
        await admin
          .from("patient_followups")
          .update({
            status: "booked",
            ai_call_status: "booked",
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("organization_id", orgId);
      }
      skipped++;
      results.push({ id, action: "skipped_already_booked" });
      continue;
    }

    // 3. Fail-closed org entitlement, Voice AI kill switch, strict minute quota & virtual caller ID
    let orgGate = orgCache.get(orgId);
    if (!orgGate) {
      const [{ data: orgRow }, { data: voiceCfg }, ent] = await Promise.all([
        admin.from("organizations").select("extra").eq("id", orgId).maybeSingle(),
        admin
          .from("voice_agent_configs")
          .select("virtual_number")
          .eq("org_id", orgId)
          .maybeSingle(),
        checkFeatureEntitlement(orgId, "voice_ai_agent"),
      ]);
      const controls = parseServiceControls(orgRow?.extra);
      let quotaAllowed = false;
      let quotaReason = "quota_not_checked";
      if (ent.allowed && controls.outbound_voice_enabled) {
        try {
          const quota = await getVoiceQuotaStatus(orgId);
          quotaAllowed = quota.allowed === true;
          quotaReason = quota.reason || "quota_exhausted";
        } catch (qErr) {
          console.error("[followup-voice-scheduler] Quota check failed closed for org", orgId, qErr);
          quotaAllowed = false;
          quotaReason = "quota_check_failed";
        }
      }
      const orgCallerId = String(voiceCfg?.virtual_number || fallbackCallerId || "").trim();
      const allowed = Boolean(ent.allowed && controls.outbound_voice_enabled && quotaAllowed && voiceKey && orgCallerId);
      orgGate = {
        allowed,
        reason: !ent.allowed
          ? "not_on_voice_plan"
          : !controls.outbound_voice_enabled
            ? "outbound_voice_off"
            : !quotaAllowed
              ? quotaReason
              : !voiceKey
                ? "voice_key_missing"
                : !orgCallerId
                  ? "caller_id_missing"
                  : undefined,
        callerId: orgCallerId,
      };
      orgCache.set(orgId, orgGate);
    }

    if (!orgGate.allowed) {
      skipped++;
      results.push({ id, action: "skipped_voice_gate", reason: orgGate.reason });
      continue;
    }

    // 4. Recent Lab Report check
    const { data: docs } = await admin
      .from("patient_documents")
      .select("created_at,document_type")
      .eq("organization_id", orgId)
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false })
      .limit(5);
    const uploadedReports = hasRecentUploadedReport(
      (docs ?? []) as Array<{ created_at?: string; document_type?: string }>,
    );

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

    // 5. Atomic claim lease BEFORE external carrier dial to prevent race duplicates
    const attempts = priorAttempts + 1;
    const claimRes = await admin
      .from("patient_followups")
      .update({
        status: "notified",
        ai_call_status: "dialing",
        ai_call_attempts: attempts,
        last_called_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", orgId)
      .eq("ai_call_attempts", priorAttempts)
      .in("ai_call_status", ["pending", "retry_pending"])
      .select("id")
      .maybeSingle();

    if (claimRes.error || !claimRes.data) {
      skipped++;
      results.push({ id, action: "skipped_claim_conflict" });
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

      if (resp.ok) {
        dialed++;
        await admin
          .from("patient_followups")
          .update({
            last_call_sid: json.call_sid ?? null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("organization_id", orgId);
        results.push({ id, action: "dialed" });
      } else {
        skipped++;
        const nextAiStatus = attempts >= 2 ? "unreachable" : "retry_pending";
        await admin
          .from("patient_followups")
          .update({
            status: attempts >= 2 ? "notified" : "pending",
            ai_call_status: nextAiStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .eq("organization_id", orgId);

        if (
          attempts >= 2 &&
          (String(row.followup_type) === "post_procedure" || String(row.followup_type) === "critical_followup")
        ) {
          await admin.from("patient_care_tasks").insert({
            organization_id: orgId,
            patient_id: patientId,
            task_type: "call",
            title: `Manual ${String(row.followup_type).replaceAll("_", " ")} needed: ${String(row.patient_name)}`.slice(0, 155),
            details: `AI outbound booking call failed/unanswered twice (${String(json.detail ?? resp.status)}).`,
            priority: "high",
            status: "open",
          });
        }
        results.push({ id, action: "dial_failed", reason: `HTTP ${resp.status}` });
      }
    } catch (err) {
      skipped++;
      const errMsg = err instanceof Error ? err.message : "timeout";
      console.error("[followup-voice-scheduler] Dial fetch error:", orgId, id, errMsg);
      await admin
        .from("patient_followups")
        .update({
          status: attempts >= 2 ? "notified" : "pending",
          ai_call_status: attempts >= 2 ? "unreachable" : "retry_pending",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("organization_id", orgId);
      results.push({ id, action: "dial_error", reason: errMsg });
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
