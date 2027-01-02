import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { parseServiceControls } from "@/lib/service-controls";
import { normalizeLast10 } from "@/lib/agents/contact-guard";
import { getIstDateKey } from "@/lib/copilot/morning-snapshot";
import { isWithinCallingWindowIst } from "@/lib/copilot/goal-card-previews";
import {
  evaluateVoiceStepEligibility,
  isMissingRelationOrRpcError,
} from "@/lib/copilot/workflow-engine";

export const dynamic = "force-dynamic";

interface ClaimedWorkflowStep {
  id: string;
  run_id: string;
  organization_id: string;
  step_type: string;
  patient_id: string | null;
  appointment_id: string | null;
  channel: string;
  attempts: number;
  max_attempts: number;
  idempotency_key: string;
}

function buildPhoneVariants(phone10: string): string[] {
  return [phone10, `91${phone10}`, `+91${phone10}`];
}

/**
 * Durable Copilot Workflow Worker (`CRON_SECRET` Bearer protected).
 * Fail-closed on missing appointments/orgs/wallets/phones, scoped opt-out queries,
 * WhatsApp STOP parity (`patient_profiles.care_communications_consent`),
 * budget reserved strictly AFTER eligibility checks, and safe rollout gate.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") || "";
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
  const token = bearerMatch ? bearerMatch[1].trim() : "";
  if (!cronSecret || !token || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dry_run") === "1";
  const liveDispatchEnabled = process.env.COPILOT_WORKFLOW_LIVE_DISPATCH === "true";
  const admin = createAdminClient();
  const now = new Date();
  const todayIst = getIstDateKey(now);
  const careWindow = isWithinCallingWindowIst(now, "care");

  if (dryRun || !liveDispatchEnabled) {
    const { count, error } = await admin
      .from("copilot_workflow_steps")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "held_quiet_hours"])
      .lte("scheduled_for", now.toISOString());

    if (error) {
      if (isMissingRelationOrRpcError(error)) {
        return NextResponse.json({
          ok: true,
          migrationReady: false,
          liveDispatchEnabled,
          duePending: 0,
        });
      }
      console.error("[copilot-workflow-worker] dry-run query error:", error.message);
      return NextResponse.json({ error: "Worker query unavailable" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      migrationReady: true,
      dryRun,
      liveDispatchEnabled,
      careWindowOpen: careWindow.allowed,
      duePending: count ?? 0,
      note: !liveDispatchEnabled
        ? "Live dispatch disabled (set COPILOT_WORKFLOW_LIVE_DISPATCH=true when ready)."
        : "Dry run complete; zero steps claimed or modified.",
    });
  }

  const workerId = `wf-worker-${Date.now().toString(36)}`;
  const { data: claimedRows, error: claimErr } = await admin.rpc("claim_copilot_workflow_steps", {
    p_worker_id: workerId,
    p_limit: 20,
  });

  if (claimErr) {
    if (isMissingRelationOrRpcError(claimErr)) {
      return NextResponse.json({
        ok: true,
        migrationReady: false,
        liveDispatchEnabled,
        claimed: 0,
      });
    }
    console.error("[copilot-workflow-worker] claim error:", claimErr.message);
    return NextResponse.json({ error: "Failed to claim workflow steps" }, { status: 500 });
  }

  const steps = (claimedRows ?? []) as ClaimedWorkflowStep[];
  const stats = {
    claimed: steps.length,
    queuedForProvider: 0,
    skipped: 0,
    held: 0,
    failed: 0,
    errors: 0,
  };

  async function failOrRetryStep(step: ClaimedWorkflowStep, errorCode: string, reason: string) {
    const terminal = step.attempts >= step.max_attempts;
    const { error } = await admin
      .from("copilot_workflow_steps")
      .update({
        status: terminal ? "failed" : "pending",
        next_attempt_at: terminal ? undefined : new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        last_error_code: errorCode,
        skip_reason: reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", step.id)
      .eq("organization_id", step.organization_id);
    if (error) {
      console.error("[copilot-workflow-worker] failOrRetry update error:", error.message);
      stats.errors += 1;
      return;
    }
    if (terminal) stats.failed += 1;
    else stats.errors += 1;
  }

  for (const step of steps) {
    let voiceBudgetReserved = false;
    try {
      if (step.step_type === "desk_task") {
        const { error } = await admin
          .from("copilot_workflow_steps")
          .update({ status: "queued", updated_at: new Date().toISOString() })
          .eq("id", step.id)
          .eq("organization_id", step.organization_id);
        if (error) {
          await failOrRetryStep(step, "update_failed", error.message);
          continue;
        }
        stats.queuedForProvider += 1;
        continue;
      }

      // All non-desk steps require an appointment and live safety verification
      if (!step.appointment_id) {
        const { error } = await admin
          .from("copilot_workflow_steps")
          .update({ status: "skipped", skip_reason: "appointment_not_found", updated_at: new Date().toISOString() })
          .eq("id", step.id)
          .eq("organization_id", step.organization_id);
        if (error) {
          await failOrRetryStep(step, "update_failed", error.message);
          continue;
        }
        stats.skipped += 1;
        continue;
      }

      const [apptRes, orgRes, walletRes, patientRes] = await Promise.all([
        admin
          .from("appointments")
          .select("status, customer_phone, care_communications_consent, patient_id")
          .eq("organization_id", step.organization_id)
          .eq("id", step.appointment_id)
          .maybeSingle(),
        admin
          .from("organizations")
          .select("extra")
          .eq("id", step.organization_id)
          .maybeSingle(),
        admin
          .schema("billing")
          .from("tenant_wallets")
          .select("balance_paise")
          .eq("organization_id", step.organization_id)
          .maybeSingle(),
        step.patient_id
          ? admin
              .from("patient_profiles")
              .select("care_communications_consent")
              .eq("organization_id", step.organization_id)
              .eq("id", step.patient_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (apptRes.error || orgRes.error || walletRes.error || patientRes.error) {
        await failOrRetryStep(step, "recheck_read_error", "Transient read error during pre-dispatch check.");
        continue;
      }

      const apptRow = apptRes.data as {
        status?: string | null;
        customer_phone?: string | null;
        care_communications_consent?: boolean | null;
        patient_id?: string | null;
      } | null;
      if (!apptRow) {
        const { error } = await admin
          .from("copilot_workflow_steps")
          .update({ status: "skipped", skip_reason: "appointment_not_found", updated_at: new Date().toISOString() })
          .eq("id", step.id)
          .eq("organization_id", step.organization_id);
        if (error) {
          await failOrRetryStep(step, "update_failed", error.message);
          continue;
        }
        stats.skipped += 1;
        continue;
      }

      const phone10 = normalizeLast10(apptRow.customer_phone);
      if (!phone10) {
        const { error } = await admin
          .from("copilot_workflow_steps")
          .update({ status: "skipped", skip_reason: "missing_phone", updated_at: new Date().toISOString() })
          .eq("id", step.id)
          .eq("organization_id", step.organization_id);
        if (error) {
          await failOrRetryStep(step, "update_failed", error.message);
          continue;
        }
        stats.skipped += 1;
        continue;
      }

      if (!orgRes.data) {
        const { error } = await admin
          .from("copilot_workflow_steps")
          .update({ status: "paused_by_kill_switch", skip_reason: "organization_not_found", updated_at: new Date().toISOString() })
          .eq("id", step.id)
          .eq("organization_id", step.organization_id);
        if (error) {
          await failOrRetryStep(step, "update_failed", error.message);
          continue;
        }
        stats.held += 1;
        continue;
      }

      // Scoped opt-out check by exact normalized phone variants (no 1,000-row org truncation!)
      const variants = buildPhoneVariants(phone10);
      const { data: optRows, error: optErr } = await admin
        .from("communication_opt_outs")
        .select("channel, scope")
        .eq("organization_id", step.organization_id)
        .in("address", variants)
        .in("scope", ["all", "care"]);

      if (optErr) {
        await failOrRetryStep(step, "opt_out_read_error", "Could not verify opt-out status.");
        continue;
      }

      const optedOutList = (optRows ?? []) as Array<{ channel?: string | null; scope?: string | null }>;
      const waOptedOut = optedOutList.some((o) => {
        const ch = String(o.channel ?? "").toLowerCase();
        return ch === "whatsapp" || ch === "all";
      });
      const voiceOptedOut = optedOutList.some((o) => {
        const ch = String(o.channel ?? "").toLowerCase();
        return ch === "voice" || ch === "all";
      });

      const effectivePatientId = step.patient_id || (apptRow.patient_id ? String(apptRow.patient_id) : null);
      let profileConsentData = patientRes.data as { care_communications_consent?: boolean | null } | null;
      if (!step.patient_id && effectivePatientId) {
        const { data: fallbackProfile, error: fallbackProfileErr } = await admin
          .from("patient_profiles")
          .select("care_communications_consent")
          .eq("organization_id", step.organization_id)
          .eq("id", effectivePatientId)
          .maybeSingle();
        if (fallbackProfileErr) {
          await failOrRetryStep(step, "recheck_read_error", "Could not verify patient profile consent.");
          continue;
        }
        profileConsentData = fallbackProfile as { care_communications_consent?: boolean | null } | null;
      }

      const apptConsent = apptRow.care_communications_consent !== false;
      const profileConsent =
        !profileConsentData || profileConsentData.care_communications_consent !== false;
      const effectiveCareConsent = apptConsent && profileConsent;
      const controls = parseServiceControls((orgRes.data as { extra?: Record<string, unknown> | null }).extra);
      const walletBalanceInr = walletRes.data
        ? Number((walletRes.data as { balance_paise?: number | null }).balance_paise) / 100
        : null;

      if (step.step_type === "voice_call" || step.channel === "voice") {
        // Check eligibility FIRST (before reserving clinic daily budget!)
        const preCheck = evaluateVoiceStepEligibility({
          now,
          appointmentStatus: apptRow.status ?? null,
          careConsent: effectiveCareConsent,
          voiceOptedOut,
          outboundVoiceEnabled: controls.outbound_voice_enabled,
          walletBalanceInr,
          budgetAvailable: true,
        });
        if (preCheck.action !== "proceed") {
          const { error } = await admin
            .from("copilot_workflow_steps")
            .update({
              status: preCheck.status,
              skip_reason: preCheck.reason,
              scheduled_for: preCheck.action === "hold" && preCheck.retryAtIso ? preCheck.retryAtIso : undefined,
              updated_at: new Date().toISOString(),
            })
            .eq("id", step.id)
            .eq("organization_id", step.organization_id);
          if (error) {
            await failOrRetryStep(step, "update_failed", error.message);
            continue;
          }
          if (preCheck.action === "skip") stats.skipped += 1;
          else stats.held += 1;
          continue;
        }

        const { data: budgetOk, error: budgetErr } = await admin.rpc("reserve_copilot_clinic_budget", {
          p_organization_id: step.organization_id,
          p_usage_date: todayIst,
          p_llm_delta: 0,
          p_voice_delta: 1,
          p_default_llm_limit: 300,
          p_default_voice_limit: 50,
        });
        if (budgetErr || budgetOk !== true) {
          const { error } = await admin
            .from("copilot_workflow_steps")
            .update({
              status: "held_budget_cap",
              skip_reason: "Daily clinic voice budget reached or unavailable.",
              updated_at: new Date().toISOString(),
            })
            .eq("id", step.id)
            .eq("organization_id", step.organization_id);
          if (error) {
            await failOrRetryStep(step, "update_failed", error.message);
            continue;
          }
          stats.held += 1;
          continue;
        }
        voiceBudgetReserved = true;
      } else {
        // Non-voice outbound steps (whatsapp_notice, rebook_followup, email_report)
        const apptStatus = String(apptRow.status ?? "").toLowerCase();
        if (["confirmed", "arrived", "in_consultation", "completed", "cancelled", "no_show"].includes(apptStatus)) {
          const { error } = await admin
            .from("copilot_workflow_steps")
            .update({ status: "skipped", skip_reason: "appointment_not_rescheduling", updated_at: new Date().toISOString() })
            .eq("id", step.id)
            .eq("organization_id", step.organization_id);
          if (error) {
            await failOrRetryStep(step, "update_failed", error.message);
            continue;
          }
          stats.skipped += 1;
          continue;
        }
        if (!effectiveCareConsent || (step.channel === "whatsapp" && waOptedOut)) {
          const { error } = await admin
            .from("copilot_workflow_steps")
            .update({ status: "skipped", skip_reason: "consent_withdrawn_or_opted_out", updated_at: new Date().toISOString() })
            .eq("id", step.id)
            .eq("organization_id", step.organization_id);
          if (error) {
            await failOrRetryStep(step, "update_failed", error.message);
            continue;
          }
          stats.skipped += 1;
          continue;
        }
        if (step.channel === "whatsapp" && !controls.whatsapp_enabled) {
          const { error } = await admin
            .from("copilot_workflow_steps")
            .update({ status: "paused_by_kill_switch", skip_reason: "WhatsApp kill-switch is paused.", updated_at: new Date().toISOString() })
            .eq("id", step.id)
            .eq("organization_id", step.organization_id);
          if (error) {
            await failOrRetryStep(step, "update_failed", error.message);
            continue;
          }
          stats.held += 1;
          continue;
        }
      }

      const { error: queueErr } = await admin
        .from("copilot_workflow_steps")
        .update({ status: "queued", updated_at: new Date().toISOString() })
        .eq("id", step.id)
        .eq("organization_id", step.organization_id);

      if (queueErr) {
        if (voiceBudgetReserved) {
          const { error: relErr } = await admin.rpc("release_copilot_clinic_budget", {
            p_organization_id: step.organization_id,
            p_usage_date: todayIst,
            p_llm_refund: 0,
            p_voice_refund: 1,
          });
          if (relErr) console.error("[copilot-workflow-worker] budget release failed:", relErr.message);
          voiceBudgetReserved = false;
        }
        await failOrRetryStep(step, "queue_update_failed", queueErr.message);
        continue;
      }

      stats.queuedForProvider += 1;
    } catch (err) {
      if (voiceBudgetReserved) {
        const { error: relErr } = await admin.rpc("release_copilot_clinic_budget", {
          p_organization_id: step.organization_id,
          p_usage_date: todayIst,
          p_llm_refund: 0,
          p_voice_refund: 1,
        });
        if (relErr) console.error("[copilot-workflow-worker] catch budget release failed:", relErr.message);
      }
      await failOrRetryStep(step, "worker_exception", err instanceof Error ? err.message : "unknown");
    }
  }

  return NextResponse.json({ ok: true, ...stats });
}
