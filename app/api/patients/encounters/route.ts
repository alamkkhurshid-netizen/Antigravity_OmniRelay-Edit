import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { normalizeMomSummary } from "@/lib/encounters/mom-types";
import {
  scheduleFollowUpAutomationFromEncounter,
  type EncounterAutomationPlanInput,
} from "@/lib/encounters/followup-automation";

type Payload = {
  id?: string;
  patientId?: string;
  appointmentId?: string | null;
  encounterType?: string;
  occurredAt?: string;
  diagnosis?: string;
  clinicalNote?: string;
  treatmentPlan?: string;
  doctorName?: string | null;
  followUpAt?: string | null;
  followUpStatus?: string;
  momSummary?: unknown;
  transcriptText?: string | null;
  transcriptDurationSec?: number | null;
  shareMomWithPatient?: boolean;
  automationPlan?: EncounterAutomationPlanInput | null;
};

const clean = (value: unknown) =>
  typeof value === "string" ? value.trim() || null : null;

function parseIstAwareTimestamp(raw: string | null): string | null {
  if (!raw) return null;
  // Naive HTML datetime-local strings ("YYYY-MM-DDTHH:mm") represent Asia/Kolkata clinic time
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)
    ? `${raw}+05:30`
    : raw;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

const allowedTypes = new Set([
  "consultation",
  "follow_up",
  "procedure",
  "vaccination",
  "other",
]);

const BASE_ENCOUNTER_COLS =
  "id,patient_id,appointment_id,encounter_type,occurred_at,diagnosis,clinical_note,treatment_plan,follow_up_at,follow_up_status,created_at";

const FULL_ENCOUNTER_COLS =
  `${BASE_ENCOUNTER_COLS},mom_summary,transcript_text,transcript_duration_sec,share_mom_with_patient`;

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization, user } = gate;

  const payload = (await request.json().catch(() => ({}))) as Payload;
  const patientId = clean(payload.patientId);
  const clinicalNote = clean(payload.clinicalNote)?.slice(0, 4000) ?? null;
  const diagnosis = clean(payload.diagnosis)?.slice(0, 500) ?? null;
  const treatmentPlan = clean(payload.treatmentPlan)?.slice(0, 3000) ?? null;
  const encounterType = clean(payload.encounterType) ?? "consultation";
  const occurredAtRaw = clean(payload.occurredAt);
  const occurredAt = occurredAtRaw ? parseIstAwareTimestamp(occurredAtRaw) : new Date().toISOString();
  const followUpRaw = clean(payload.followUpAt);
  const followUpAt = followUpRaw ? parseIstAwareTimestamp(followUpRaw) : null;

  if (!patientId || !clinicalNote) {
    return NextResponse.json(
      { error: "Patient and clinical note are required." },
      { status: 400 },
    );
  }
  if (!allowedTypes.has(encounterType)) {
    return NextResponse.json({ error: "Invalid encounter type." }, { status: 400 });
  }
  if (!occurredAt) {
    return NextResponse.json({ error: "Enter a valid visit date." }, { status: 400 });
  }
  if (followUpRaw && !followUpAt) {
    return NextResponse.json({ error: "Enter a valid follow-up date." }, { status: 400 });
  }

  const { data: patient } = await supabase
    .from("patient_profiles")
    .select("id,full_name,phone,care_communications_consent")
    .eq("id", patientId)
    .eq("organization_id", organization.id)
    .maybeSingle();
  if (!patient) {
    return NextResponse.json({ error: "Patient not found." }, { status: 404 });
  }

  let linkedDoctorName = clean(payload.doctorName);
  const appointmentId = clean(payload.appointmentId);
  if (appointmentId) {
    const { data: appointment } = await supabase
      .from("appointments")
      .select("id,resource:booking_resources(name)")
      .eq("id", appointmentId)
      .eq("patient_id", patientId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!appointment) {
      return NextResponse.json(
        { error: "The selected appointment does not belong to this patient." },
        { status: 400 },
      );
    }
    if (!linkedDoctorName) {
      const resObj = Array.isArray((appointment as Record<string, unknown>).resource)
        ? ((appointment as Record<string, unknown>).resource as Array<Record<string, unknown>>)[0]
        : ((appointment as Record<string, unknown>).resource as Record<string, unknown> | null);
      if (resObj?.name) linkedDoctorName = String(resObj.name);
    }
  }

  const hasMomPayload = Boolean(payload.momSummary && typeof payload.momSummary === "object");
  const normalizedMom = hasMomPayload ? normalizeMomSummary(payload.momSummary) : null;
  const transcriptText = clean(payload.transcriptText)?.slice(0, 40_000) ?? null;
  const durRaw = Number(payload.transcriptDurationSec);
  const transcriptDurationSec =
    Number.isFinite(durRaw) && durRaw >= 0 && durRaw <= 7200 ? Math.round(durRaw) : null;
  const shareMomWithPatient = Boolean(payload.shareMomWithPatient);

  const baseRow = {
    organization_id: organization.id,
    patient_id: patientId,
    appointment_id: appointmentId,
    encounter_type: encounterType,
    occurred_at: occurredAt,
    diagnosis,
    clinical_note: clinicalNote,
    treatment_plan: treatmentPlan,
    follow_up_at: followUpAt,
    follow_up_status: followUpAt ? "scheduled" : "not_required",
    created_by: user.id,
  };

  let encounterRes = await supabase
    .from("patient_encounters")
    .insert({
      ...baseRow,
      mom_summary: normalizedMom,
      transcript_text: transcriptText,
      transcript_duration_sec: transcriptDurationSec,
      share_mom_with_patient: shareMomWithPatient,
    })
    .select(FULL_ENCOUNTER_COLS)
    .single();

  let schemaFallbackUsed = false;
  if (encounterRes.error && /column|schema cache/i.test(encounterRes.error.message || "")) {
    schemaFallbackUsed = true;
    encounterRes = (await supabase
      .from("patient_encounters")
      .insert(baseRow)
      .select(BASE_ENCOUNTER_COLS)
      .single()) as typeof encounterRes;
  }

  const { data: encounter, error } = encounterRes;
  if (error || !encounter) {
    return NextResponse.json(
      { error: error?.message ?? "Clinical record could not be saved." },
      { status: 400 },
    );
  }

  const warningParts: string[] = [];
  if (schemaFallbackUsed) {
    warningParts.push(
      "Encounter saved, but MOM voice columns need SQL migration 20261224160000_consultation_mom_scribe.sql in Supabase.",
    );
  }

  const autoRes = await scheduleFollowUpAutomationFromEncounter({
    supabase,
    organizationId: organization.id,
    userId: user.id,
    patientId,
    patientName: patient.full_name,
    patientPhone: patient.phone,
    careConsent: patient.care_communications_consent,
    encounterId: encounter.id,
    doctorName: linkedDoctorName,
    followUpAt,
    momSummary: normalizedMom,
    plan: payload.automationPlan ?? null,
  });

  if (autoRes.warnings.length > 0) {
    warningParts.push(...autoRes.warnings);
  } else if (followUpAt && !patient.care_communications_consent) {
    warningParts.push("The follow-up was scheduled, but delivery remains blocked until care consent is recorded.");
  }
  const warning = warningParts.length > 0 ? warningParts.join(" ") : null;

  let appointmentCompleted = false;
  let carePassUrl: string | null = null;
  if (appointmentId) {
    try {
      const { data: apptRow } = await supabase
        .from("appointments")
        .select("id,status")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (apptRow && ["pending", "confirmed", "arrived", "in_consultation"].includes(apptRow.status)) {
        const { error: statusErr } = await supabase.rpc("update_appointment_status", {
          p_organization_id: organization.id,
          p_appointment_id: appointmentId,
          p_next_status: "completed",
        });
        if (!statusErr) {
          appointmentCompleted = true;
        }
      } else if (apptRow?.status === "completed") {
        appointmentCompleted = true;
      }
    } catch {
      // Non-fatal appointment completion
    }

    if (patient.phone && patient.care_communications_consent) {
      try {
        const { data: careAccess } = await supabase.rpc("create_patient_portal_session", {
          p_organization_id: organization.id,
          p_phone: patient.phone,
          p_conversation_id: null,
          p_scope: "all",
        });
        if (careAccess?.token) {
          const base = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").trim().replace(/\/+$/, "");
          carePassUrl = `${base}/patient/v3?token=${careAccess.token}`;
        }
      } catch {
        // Non-fatal Care Pass session generation
      }
    }
  }

  return NextResponse.json({
    encounter,
    appointmentCompleted,
    carePassUrl,
    reminderCreated: autoRes.reminderCreated,
    labReminderCreated: autoRes.labReminderCreated,
    followupId: autoRes.followupId,
    followupDeduplicated: autoRes.followupDeduplicated,
    careTaskCreated: autoRes.careTaskCreated,
    warning,
  });
}

export async function PATCH(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { supabase, organization } = gate;

  const payload = (await request.json().catch(() => ({}))) as Payload;
  const id = clean(payload.id);
  const followUpStatus = clean(payload.followUpStatus);
  const followUpRaw = clean(payload.followUpAt);
  const followUpAt = followUpRaw ? parseIstAwareTimestamp(followUpRaw) : null;
  const hasShareToggle = typeof payload.shareMomWithPatient === "boolean";

  if (!id) {
    return NextResponse.json({ error: "Encounter ID is required." }, { status: 400 });
  }

  if (
    !hasShareToggle &&
    (!followUpStatus || !["scheduled", "due", "completed", "cancelled"].includes(followUpStatus))
  ) {
    return NextResponse.json({ error: "A valid encounter update action is required." }, { status: 400 });
  }
  if (followUpRaw && !followUpAt) {
    return NextResponse.json({ error: "Enter a valid follow-up date." }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (followUpStatus && ["scheduled", "due", "completed", "cancelled"].includes(followUpStatus)) {
    values.follow_up_status = followUpStatus;
  }
  if (followUpAt) values.follow_up_at = followUpAt;
  if (hasShareToggle) values.share_mom_with_patient = Boolean(payload.shareMomWithPatient);

  let updateRes = await supabase
    .from("patient_encounters")
    .update(values)
    .eq("id", id)
    .eq("organization_id", organization.id)
    .select(FULL_ENCOUNTER_COLS)
    .single();

  if (updateRes.error && /column|schema cache/i.test(updateRes.error.message || "")) {
    if (hasShareToggle && Object.keys(values).length === 1) {
      return NextResponse.json(
        { error: "MOM sharing requires migration 20261224160000_consultation_mom_scribe.sql in Supabase." },
        { status: 409 },
      );
    }
    delete values.share_mom_with_patient;
    updateRes = (await supabase
      .from("patient_encounters")
      .update(values)
      .eq("id", id)
      .eq("organization_id", organization.id)
      .select(BASE_ENCOUNTER_COLS)
      .single()) as typeof updateRes;
  }

  const { data: encounter, error } = updateRes;
  if (error || !encounter) {
    return NextResponse.json({ error: error?.message ?? "Encounter could not be updated." }, { status: 400 });
  }

  if (followUpStatus) {
    const reminderValues: Record<string, string> = {
      status: followUpStatus === "completed" ? "completed" : followUpStatus === "cancelled" ? "cancelled" : "active",
    };
    if (followUpAt) {
      const followUpTime = new Date(followUpAt).getTime();
      const reminderTime = new Date(Math.max(Date.now() + 5 * 60_000, followUpTime - 24 * 60 * 60_000));
      reminderValues.scheduled_for = reminderTime.toISOString();
      reminderValues.next_run_at = reminderTime.toISOString();
    }
    const [{ error: reminderError }] = await Promise.all([
      supabase
        .from("care_reminders")
        .update(reminderValues)
        .eq("encounter_id", id)
        .eq("organization_id", organization.id),
      supabase
        .from("patient_followups")
        .update({
          status:
            followUpStatus === "completed"
              ? "completed"
              : followUpStatus === "cancelled"
                ? "cancelled"
                : "pending",
          ...(followUpStatus === "completed" || followUpStatus === "cancelled"
            ? { ai_call_enabled: false, ai_call_status: followUpStatus }
            : {}),
          ...(followUpAt ? { due_at: followUpAt } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("source_encounter_id", id)
        .eq("organization_id", organization.id),
    ]);

    return NextResponse.json({
      encounter,
      warning: reminderError ? "The follow-up was updated, but its reminder could not be synchronized." : null,
    });
  }

  return NextResponse.json({ encounter, warning: null });
}
