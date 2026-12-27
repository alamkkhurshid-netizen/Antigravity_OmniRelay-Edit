import type { SupabaseClient } from "@supabase/supabase-js";
import {
  computeLabPrepReminderIso,
  deriveDayBeforeVoiceCallAt,
  isWithinWindowMs,
  mapCaseTypeToDbFollowUpType,
  normalizeConsultationLanguageCode,
  normalizeIndianPhoneOrNull,
  normalizeRecommendedTests,
  type ConsultationMomSummary,
  type RecommendedTestItem,
} from "./mom-types";

export { computeLabPrepReminderIso, isWithinWindowMs, normalizeIndianPhoneOrNull };

export type EncounterAutomationPlanInput = {
  enableFollowupCall?: boolean;
  enableFollowupWhatsapp?: boolean;
  enableLabPrepReminders?: boolean;
  preferredLanguage?: string;
  selectedTests?: RecommendedTestItem[];
};

export type ScheduleFollowUpAutomationParams = {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  patientId: string;
  patientName: string;
  patientPhone: string | null;
  careConsent: boolean;
  encounterId: string | null;
  doctorName?: string | null;
  followUpAt: string | null;
  momSummary: ConsultationMomSummary | null;
  plan?: EncounterAutomationPlanInput | null;
};

export type ScheduleFollowUpAutomationResult = {
  followupId: string | null;
  followupDeduplicated: boolean;
  reminderCreated: boolean;
  labReminderCreated: boolean;
  careTaskCreated: boolean;
  warnings: string[];
};

const TWO_DAYS_MS = 48 * 60 * 60 * 1000;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export async function scheduleFollowUpAutomationFromEncounter(
  params: ScheduleFollowUpAutomationParams,
): Promise<ScheduleFollowUpAutomationResult> {
  const {
    supabase,
    organizationId,
    userId,
    patientId,
    patientName,
    patientPhone,
    careConsent,
    encounterId,
    doctorName,
    followUpAt,
    momSummary,
    plan,
  } = params;

  const warnings: string[] = [];
  let followupId: string | null = null;
  let followupDeduplicated = false;
  let reminderCreated = false;
  let labReminderCreated = false;
  let careTaskCreated = false;

  const normalizedPhone = normalizeIndianPhoneOrNull(patientPhone);
  const enableWa = plan?.enableFollowupWhatsapp ?? true;
  const enableVoiceCall = plan?.enableFollowupCall ?? Boolean(careConsent && normalizedPhone);
  const enableLabPrep = plan?.enableLabPrepReminders ?? true;
  const tests = normalizeRecommendedTests(
    plan?.selectedTests && plan.selectedTests.length > 0
      ? plan.selectedTests
      : momSummary?.recommended_tests ?? [],
    5,
  );
  const preferredLanguage =
    normalizeConsultationLanguageCode(plan?.preferredLanguage || momSummary?.patient_spoken_language || "") ||
    null;

  const caseType = momSummary?.follow_up_case_type ?? (tests.length > 0 ? "lab_review" : "routine_followup");
  const dbFollowupType = mapCaseTypeToDbFollowUpType(caseType);

  // Determine target anchor timestamp for patient_followups (followUpAt OR next-day urgent safety check)
  let targetFollowUpIso =
    followUpAt ??
    (caseType === "critical_followup" || caseType === "post_procedure"
      ? new Date(Date.now() + 24 * 60 * 60_000).toISOString()
      : null);

  // Snap MoM target follow-up date past clinic holidays & doctor off-duty weekdays
  if (targetFollowUpIso) {
    try {
      const targetDateIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
        new Date(targetFollowUpIso),
      );
      let doctorResourceId: string | null = null;
      if (doctorName) {
        const cleanDoc = doctorName.replace(/^Dr\.?\s+/i, "").trim();
        const { data: docMatch } = await supabase
          .from("booking_resources")
          .select("id")
          .eq("organization_id", organizationId)
          .ilike("name", `%${cleanDoc}%`)
          .eq("active", true)
          .limit(1)
          .maybeSingle();
        doctorResourceId = docMatch?.id ?? null;
      }
      const { data: snappedDate } = await supabase.rpc("snap_followup_to_working_day", {
        p_organization_id: organizationId,
        p_resource_id: doctorResourceId,
        p_target_date: targetDateIst,
      });
      if (typeof snappedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(snappedDate) && snappedDate !== targetDateIst) {
        const timePart = targetFollowUpIso.includes("T") ? targetFollowUpIso.slice(10) : "T10:00:00+05:30";
        targetFollowUpIso = `${snappedDate}${timePart}`;
      }
    } catch {
      // Keep original followUpAt cleanly if RPC unavailable
    }
  }

  // 1. Auto-create deduplicated patient_followups row across ALL follow-up types within +-48h
  if (targetFollowUpIso && normalizedPhone) {
    const windowStartIso = new Date(Date.parse(targetFollowUpIso) - TWO_DAYS_MS).toISOString();
    const windowEndIso = new Date(Date.parse(targetFollowUpIso) + TWO_DAYS_MS).toISOString();
    const { data: existingRows } = await supabase
      .from("patient_followups")
      .select("id,due_at,status,recommended_tests,reason,ai_call_enabled,priority")
      .eq("organization_id", organizationId)
      .ilike("patient_phone", `%${normalizedPhone.replace(/\D/g, "").slice(-10)}%`)
      .in("status", ["pending", "notified", "booked"])
      .gte("due_at", windowStartIso)
      .lte("due_at", windowEndIso)
      .limit(3);

    const existing = (existingRows ?? []).find((r) =>
      isWithinWindowMs(String(r.due_at ?? ""), targetFollowUpIso, TWO_DAYS_MS),
    );

    if (existing) {
      followupId = String(existing.id);
      followupDeduplicated = true;
      // Merge newly prescribed tests into existing follow-up without spawning a second AI call
      if (tests.length > 0) {
        const mergedTests = normalizeRecommendedTests(
          [...(Array.isArray(existing.recommended_tests) ? existing.recommended_tests : []), ...tests],
          5,
        );
        await supabase
          .from("patient_followups")
          .update({
            recommended_tests: mergedTests,
            preferred_language: preferredLanguage ?? undefined,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .eq("organization_id", organizationId);
      }
    } else {
      const priority: "normal" | "high" | "critical" =
        caseType === "critical_followup"
          ? "critical"
          : caseType === "post_procedure" || caseType === "lab_review"
            ? "high"
            : "normal";

      const reasonSummary = [
        momSummary?.follow_up_plan || momSummary?.chief_complaint || "Doctor advised follow-up consultation",
        tests.length > 0 ? `Tests: ${tests.map((t) => t.test_name).join(", ")}` : "",
        caseType === "referral" ? "[Referral]" : caseType === "elective_counseling" ? "[Procedure Counseling]" : "",
      ]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 360);

      const baseInsert = {
        organization_id: organizationId,
        patient_name: patientName.slice(0, 120),
        patient_phone: normalizedPhone,
        doctor_name: doctorName ? doctorName.slice(0, 120) : null,
        followup_type: dbFollowupType,
        reason: reasonSummary || "Follow-up visit",
        due_at: targetFollowUpIso,
        priority,
        status: "pending" as const,
      };

      const extendedInsert = {
        ...baseInsert,
        patient_id: patientId,
        source_encounter_id: encounterId,
        preferred_language: preferredLanguage,
        ai_call_enabled: Boolean(enableVoiceCall && careConsent),
        ai_call_status: enableVoiceCall && careConsent ? "pending" : "none",
        recommended_tests: tests,
        sos_condition: momSummary?.sos_condition ?? null,
      };

      let fuRes = await supabase
        .from("patient_followups")
        .insert(extendedInsert)
        .select("id")
        .single();

      if (fuRes.error && /column|schema cache/i.test(fuRes.error.message || "")) {
        warnings.push(
          "Extended follow-up voice columns need migration 20261226210000_mom_followup_voice_automation.sql in Supabase; core follow-up saved.",
        );
        fuRes = await supabase
          .from("patient_followups")
          .insert(baseInsert)
          .select("id")
          .single();
      }

      if (fuRes.data?.id) {
        followupId = String(fuRes.data.id);
      } else if (fuRes.error) {
        warnings.push(`Follow-up queue insert skipped: ${fuRes.error.message}`);
      }
    }
  }

  // Helper to prevent duplicate care_reminders inside ±12 hours
  async function insertCareReminderIfNew(row: {
    reminder_type: "follow_up" | "test" | "care";
    title: string;
    instructions: string;
    scheduled_for: string;
  }): Promise<boolean> {
    const startIso = new Date(Date.parse(row.scheduled_for) - TWELVE_HOURS_MS).toISOString();
    const endIso = new Date(Date.parse(row.scheduled_for) + TWELVE_HOURS_MS).toISOString();
    const { data: dup } = await supabase
      .from("care_reminders")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("patient_id", patientId)
      .eq("reminder_type", row.reminder_type)
      .in("status", ["active", "paused"])
      .gte("scheduled_for", startIso)
      .lte("scheduled_for", endIso)
      .limit(1);

    if (dup && dup.length > 0) return false;

    const { error: remErr } = await supabase.from("care_reminders").insert({
      organization_id: organizationId,
      patient_id: patientId,
      encounter_id: encounterId,
      reminder_type: row.reminder_type,
      title: row.title.slice(0, 140),
      instructions: row.instructions.slice(0, 600),
      schedule_kind: "one_time",
      scheduled_for: row.scheduled_for,
      timezone: "Asia/Kolkata",
      channel: "whatsapp",
      approval_mode: careConsent ? "automatic" : "manual",
      status: careConsent ? "active" : "paused",
      consent_snapshot: careConsent,
      next_run_at: row.scheduled_for,
      created_by: userId,
    });
    if (remErr) {
      warnings.push(`Reminder (${row.reminder_type}) could not be scheduled automatically.`);
      return false;
    }
    return true;
  }

  // 2. WhatsApp Day N-1 visit confirmation reminder (replaces raw inline insert in encounters route)
  if (followUpAt && enableWa) {
    const reminderIso = deriveDayBeforeVoiceCallAt(followUpAt);
    const title = tests.length > 0 ? "Pre-visit follow-up & report reminder" : "Follow-up visit reminder";
    const instructions =
      tests.length > 0
        ? `Reminder for your follow-up consultation${doctorName ? ` with ${doctorName}` : ""}. Please keep your ${tests.map((t) => t.test_name).join(", ")} reports ready.`
        : `Please confirm or reschedule your upcoming follow-up visit${doctorName ? ` with ${doctorName}` : ""}.`;
    reminderCreated = await insertCareReminderIfNew({
      reminder_type: "follow_up",
      title,
      instructions,
      scheduled_for: reminderIso,
    });
  }

  // 3. Consolidated Pre-Visit Lab Prep reminder (reminder_type = "test")
  if (followUpAt && enableLabPrep && tests.length > 0) {
    const labScheduledIso = computeLabPrepReminderIso(followUpAt, tests);
    const testDetails = tests
      .map((t) => (t.prep_note ? `${t.test_name} (${t.prep_note})` : t.test_name))
      .join("; ");
    labReminderCreated = await insertCareReminderIfNew({
      reminder_type: "test",
      title: `Complete tests before visit: ${tests[0].test_name}${tests.length > 1 ? ` +${tests.length - 1}` : ""}`,
      instructions: `Doctor advised completing before your next visit: ${testDetails}. Upload reports on your Synthycon Care Pass once ready.`,
      scheduled_for: labScheduledIso,
    });
  }

  // 4. Staff / Care Task for Post-Procedure recovery or Referral / Elective follow-through
  if (
    caseType === "post_procedure" ||
    caseType === "critical_followup" ||
    caseType === "referral" ||
    caseType === "elective_counseling" ||
    (momSummary?.vitals_to_monitor?.length ?? 0) > 0
  ) {
    const isUrgent = caseType === "critical_followup" || caseType === "post_procedure";
    const vitalsList = momSummary?.vitals_to_monitor ?? [];
    const taskTitle =
      caseType === "post_procedure"
        ? `Post-procedure check: ${patientName}`
        : caseType === "critical_followup"
          ? `SOS red-flag check: ${patientName}`
          : caseType === "referral"
            ? `Verify specialist referral: ${patientName}`
            : caseType === "elective_counseling"
              ? `Elective procedure follow-up: ${patientName}`
              : `Monitor Care Pass vitals (${vitalsList.slice(0, 2).join(", ")})`;

    const { error: taskErr } = await supabase.from("patient_care_tasks").insert({
      organization_id: organizationId,
      patient_id: patientId,
      encounter_id: encounterId,
      task_type: isUrgent ? "call" : "follow_up",
      title: taskTitle.slice(0, 155),
      details: [
        momSummary?.follow_up_plan || "",
        momSummary?.sos_condition ? `SOS criteria: ${momSummary.sos_condition}` : "",
        vitalsList.length > 0 ? `Vitals advised: ${vitalsList.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1800),
      due_at: targetFollowUpIso ?? new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString(),
      priority: isUrgent ? "high" : "normal",
      status: "open",
      created_by: userId,
    });
    careTaskCreated = !taskErr;
    if (taskErr) {
      warnings.push("Follow-up care task could not be created automatically.");
    }
  }

  return {
    followupId,
    followupDeduplicated,
    reminderCreated,
    labReminderCreated,
    careTaskCreated,
    warnings,
  };
}
