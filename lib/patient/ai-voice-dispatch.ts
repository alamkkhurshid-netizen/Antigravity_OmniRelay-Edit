import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildPersonalAiReminderScript,
  type AiReminderCategory,
  type AiReminderTone,
} from "@/lib/patient/ai-voice-reminders";
import { getVoiceEngineUrl } from "@/lib/voice/config";

export function isLivePatientVoiceCallsEnabled(): boolean {
  const mode = (process.env.PATIENT_VOICE_CALLS_MODE || "sandbox").trim().toLowerCase();
  return mode === "live" && Boolean(getVoiceEngineKey());
}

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

function isWithinTraiWindowIst(): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const total = hh * 60 + mm;
  // Stricter unified window matching abandoned-recovery.ts: 09:00-20:30 IST
  return total >= 9 * 60 && total < 20 * 60 + 30;
}

async function updateCallRunMerged(
  admin: SupabaseClient,
  callRunId: string,
  baseMetadata: Record<string, unknown>,
  patch: {
    status?: string;
    session_id?: string;
    provider_call_sid?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<boolean> {
  const nextMetadata = patch.metadata
    ? { ...baseMetadata, ...patch.metadata }
    : baseMetadata;
  Object.assign(baseMetadata, nextMetadata);

  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.session_id !== undefined) payload.session_id = patch.session_id;
  if (patch.provider_call_sid !== undefined) payload.provider_call_sid = patch.provider_call_sid;
  if (patch.metadata !== undefined) payload.metadata = nextMetadata;

  const { error: updateErr } = await admin
    .from("patient_ai_voice_call_runs")
    .update(payload)
    .eq("id", callRunId);
  if (updateErr) {
    console.error("[ai-voice-dispatch] call run update failed", {
      callRunId,
      status: patch.status,
      error: updateErr.message,
    });
    return false;
  }
  return true;
}

export async function dispatchPatientVoiceCallRun(params: {
  admin: SupabaseClient;
  callRunId: string;
  accountId: string;
  phoneE164: string;
  reminder: {
    id: string;
    active?: boolean;
    deleted_at?: string | null;
    call_2_enabled?: boolean;
    caller_display_name: string;
    title: string;
    category: AiReminderCategory;
    tone_style: AiReminderTone;
    custom_script: string;
    call_2_delay_minutes: number;
    opt_in_consent_at: string;
    target_family_member_id?: string | null;
    target_phone_e164?: string | null;
  };
  callStage: 1 | 2;
  simulateSandbox?: boolean;
  ownerDisplayName?: string | null;
  existingMetadata?: Record<string, unknown> | null;
}): Promise<{
  ok: boolean;
  mode: "live" | "sandbox";
  status: string;
  callSid?: string | null;
  detail?: string;
}> {
  const { admin, callRunId, accountId, phoneE164, reminder, callStage } = params;
  const isFamilyTarget = Boolean(reminder.target_family_member_id && reminder.target_phone_e164);

  const baseMetadata: Record<string, unknown> = params.existingMetadata
    ? { ...params.existingMetadata }
    : {};
  if (!params.existingMetadata) {
    const { data: runRow, error: runReadErr } = await admin
      .from("patient_ai_voice_call_runs")
      .select("metadata")
      .eq("id", callRunId)
      .maybeSingle();
    if (runReadErr) {
      console.error("[ai-voice-dispatch] failed reading existing metadata", {
        callRunId,
        error: runReadErr.message,
      });
    } else if (runRow?.metadata && typeof runRow.metadata === "object") {
      Object.assign(baseMetadata, runRow.metadata as Record<string, unknown>);
    }
  }

  if (
    reminder.active === false ||
    Boolean(reminder.deleted_at) ||
    (callStage === 2 && reminder.call_2_enabled === false)
  ) {
    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "skipped_inactive",
    });
    return {
      ok: false,
      mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
      status: "skipped_inactive",
      detail: "Reminder is inactive, deleted, or Call 2 is disabled.",
    };
  }

  if (isFamilyTarget) {
    const { data: fam, error: famErr } = await admin
      .from("patient_family_members")
      .select("opted_out_at, phone_verified_at")
      .eq("id", reminder.target_family_member_id!)
      .eq("account_id", accountId)
      .maybeSingle();
    if (famErr || !fam || !fam.phone_verified_at || fam.opted_out_at) {
      if (famErr) {
        console.error("[ai-voice-dispatch] family consent check failed", {
          callRunId,
          error: famErr.message,
        });
      }
      await updateCallRunMerged(admin, callRunId, baseMetadata, {
        status: "skipped_opted_out",
      });
      return {
        ok: false,
        mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
        status: "skipped_opted_out",
        detail: "Family member is unverified or opted out of AI calls.",
      };
    }
    if (isLivePatientVoiceCallsEnabled() && !params.simulateSandbox && !isWithinTraiWindowIst()) {
      await updateCallRunMerged(admin, callRunId, baseMetadata, {
        status: "skipped_trai_window",
      });
      return {
        ok: false,
        mode: "live",
        status: "skipped_trai_window",
        detail: "Family AI calls are only allowed between 09:00 and 20:30 IST.",
      };
    }
  }

  const { data: walletData, error: walletErr } = await admin.rpc("ensure_patient_voice_wallet", {
    p_account_id: accountId,
    p_grant_bonus: false,
  });
  if (walletErr) {
    console.error("[ai-voice-dispatch] wallet check failed", {
      callRunId,
      accountId,
      error: walletErr.message,
    });
    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "failed",
      metadata: { error: `wallet_check_failed: ${walletErr.message}` },
    });
    return {
      ok: false,
      mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
      status: "failed",
      detail: "Could not verify wallet balance.",
    };
  }

  const wallet = walletData as { balance_paise: number; active_rate_per_min_paise: number } | null;
  const minPulsePaise = Math.ceil(Number(wallet?.active_rate_per_min_paise ?? 399) / 2);

  if (!wallet || wallet.balance_paise < minPulsePaise) {
    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "skipped_low_balance",
    });
    return {
      ok: false,
      mode: isLivePatientVoiceCallsEnabled() ? "live" : "sandbox",
      status: "skipped_low_balance",
      detail: "Insufficient wallet balance for a 30-second pulse.",
    };
  }

  const script = buildPersonalAiReminderScript({
    callerName: reminder.caller_display_name,
    customScript: reminder.custom_script,
    title: reminder.title,
    category: reminder.category,
    tone: reminder.tone_style,
    callStage,
    delayMinutes: reminder.call_2_delay_minutes,
    ownerDisplayName: params.ownerDisplayName,
  });

  const sessionId = `pv_${crypto.randomBytes(6).toString("hex")}`;
  const liveReady = isLivePatientVoiceCallsEnabled() && !params.simulateSandbox;

  if (!liveReady) {
    // Sandbox dry-run: NEVER debit real wallet funds and NEVER auto-schedule Call 2
    const saved = await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "dry_run",
      session_id: sessionId,
      provider_call_sid: `sandbox_${sessionId}`,
      metadata: { script, tone: reminder.tone_style, mode: "sandbox" },
    });

    if (!saved) {
      return {
        ok: false,
        mode: "sandbox",
        status: "failed",
        detail: "Failed to persist sandbox dry-run state.",
      };
    }

    return {
      ok: true,
      mode: "sandbox",
      status: "dry_run",
      callSid: `sandbox_${sessionId}`,
      detail: `Sandbox dry-run recorded (no wallet debit, no Call 2 scheduled). Current balance: ₹${(Number(wallet.balance_paise) / 100).toFixed(2)}.`,
    };
  }

  const callerId = process.env.DEFAULT_OUTBOUND_CALLER_ID || "08047283676";
  const claimedDial = await updateCallRunMerged(admin, callRunId, baseMetadata, {
    status: "dialing",
    session_id: sessionId,
    metadata: { script, tone: reminder.tone_style, mode: "live" },
  });
  if (!claimedDial) {
    return {
      ok: false,
      mode: "live",
      status: "failed",
      detail: "Failed to transition call run to dialing.",
    };
  }

  const voiceEngineUrl = getVoiceEngineUrl();
  if (!voiceEngineUrl) {
    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "failed",
      metadata: { script, error: "VOICE_ENGINE_URL not configured" },
    });
    return { ok: false, mode: "live", status: "failed", detail: "VOICE_ENGINE_URL is not configured." };
  }

  try {
    const resp = await fetch(`${voiceEngineUrl}/api/voice/dial`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": getVoiceEngineKey(),
        Authorization: `Bearer ${getVoiceEngineKey()}`,
        "Idempotency-Key": callRunId,
      },
      body: JSON.stringify({
        to_phone: phoneE164,
        patient_name: reminder.caller_display_name,
        doctor_name: "Synthycon AI Coach",
        appointment_time: reminder.title,
        appointment_id: callRunId,
        caller_id: callerId,
        campaign_type: "personal_ai_reminder",
        tenant_id: "patient_b2c",
        custom_context: {
          patient_call_run_id: callRunId,
          reminder_id: reminder.id,
          call_stage: callStage,
          tone_style: reminder.tone_style,
          script,
          user_opt_in_at: reminder.opt_in_consent_at,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    const json = (await resp.json().catch(() => ({}))) as { call_sid?: string; detail?: any };
    if (!resp.ok) {
      await updateCallRunMerged(admin, callRunId, baseMetadata, {
        status: "failed",
        metadata: { script, error: json?.detail || `HTTP ${resp.status}` },
      });
      return {
        ok: false,
        mode: "live",
        status: "failed",
        detail: String(json?.detail?.message || json?.detail?.reason || `Dial HTTP ${resp.status}`),
      };
    }

    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      provider_call_sid: json.call_sid || sessionId,
    });

    return { ok: true, mode: "live", status: "dialing", callSid: json.call_sid || sessionId };
  } catch (err) {
    await updateCallRunMerged(admin, callRunId, baseMetadata, {
      status: "failed",
      metadata: { script, error: err instanceof Error ? err.message : "Network error" },
    });
    return { ok: false, mode: "live", status: "failed", detail: "Voice engine temporarily unreachable." };
  }
}
