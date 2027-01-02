import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getClinicBookingUrl,
  hasActive24hWhatsappWindow,
  sendApprovedWhatsAppTemplate,
  sendSessionTextWhatsApp,
} from "@/lib/agents/draft-helpers";
import { sendCarePassInvite } from "@/lib/patient/send-care-pass-invite";
import { queueDoctorWhatsAppMessage } from "@/lib/network/doctor-whatsapp";

export type QuickActionType =
  | "opd_delay"
  | "emergency_leave"
  | "extra_slots_waitlist"
  | "substitute_doctor"
  | "clinic_closure"
  | "health_camp"
  | "queue_nudge"
  | "walk_in_token"
  | "care_pass_blast";

export type ClinicOperationalMode = "single_owner" | "multi_specialty";

export interface QuickActionCallbackRecipient {
  name: string;
  phone: string | null;
  timeLabel: string;
  reason: string;
}

export interface QuickActionPreviewResult {
  actionType: QuickActionType;
  clinicMode: ClinicOperationalMode;
  scopeSummary: string;
  totalAffected: number;
  whatsappReady: number;
  sessionFreeCount: number;
  templateRequiredCount: number;
  templateApproved: boolean;
  templateName: string | null;
  callbackNeededCount: number;
  callbacks: QuickActionCallbackRecipient[];
  warnings: string[];
  estimatedCostLabel: string;
}

export interface QuickActionExecuteResult extends QuickActionPreviewResult {
  ok: boolean;
  duplicateBlocked?: boolean;
  waSent: number;
  waFailed: number;
  calendarUpdated: boolean;
  liveQueueUpdated: boolean;
  walkInTokenNumber?: number | null;
  summaryText: string;
}

export const DOCTOR_ALLOWED_ACTIONS = new Set<QuickActionType>([
  "opd_delay",
  "emergency_leave",
  "extra_slots_waitlist",
  "queue_nudge",
  "walk_in_token",
  "care_pass_blast",
]);

export function todayIstDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatIstTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function formatIstDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function addMinutesIso(iso: string, mins: number): string {
  return new Date(new Date(iso).getTime() + mins * 60_000).toISOString();
}

function cleanDocName(name?: string | null): string {
  const s = String(name ?? "").replace(/^dr\.?\s+/i, "").trim();
  return s || "Attending Doctor";
}

function normalizePhone10(raw?: string | null): string {
  const d = String(raw ?? "").replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : "";
}

export function resolveShiftWindow(dateStr: string, shift: string): { startsAt: string; endsAt: string } {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayIstDateKey();
  if (shift === "morning") {
    return {
      startsAt: new Date(`${day}T06:00:00+05:30`).toISOString(),
      endsAt: new Date(`${day}T14:00:00+05:30`).toISOString(),
    };
  }
  if (shift === "evening") {
    return {
      startsAt: new Date(`${day}T14:00:00+05:30`).toISOString(),
      endsAt: new Date(`${day}T23:59:59+05:30`).toISOString(),
    };
  }
  return {
    startsAt: new Date(`${day}T00:00:00+05:30`).toISOString(),
    endsAt: new Date(`${day}T23:59:59+05:30`).toISOString(),
  };
}

export async function getQuickActionsContext(params: {
  admin: SupabaseClient;
  organizationId: string;
  organizationName: string;
  isVisitingDoctorOnly: boolean;
  doctorProfileId?: string | null;
}) {
  const { admin, organizationId, isVisitingDoctorOnly, doctorProfileId } = params;
  const todayIst = todayIstDateKey();
  const dayStartIso = new Date(`${todayIst}T00:00:00+05:30`).toISOString();
  const dayEndIso = new Date(`${todayIst}T23:59:59+05:30`).toISOString();

  const [
    doctorsRes,
    locationsRes,
    servicesRes,
    deptLinksRes,
    deptsRes,
    todayApptsRes,
    queueRes,
    waitlistRes,
    tplRes,
    bookingUrl,
    liveQueueRes,
    runsRes,
    doctorLinkRes,
  ] = await Promise.all([
    admin
      .from("booking_resources")
      .select("id, name, active")
      .eq("organization_id", organizationId)
      .eq("active", true)
      .order("name", { ascending: true }),
    admin
      .from("business_locations")
      .select("id, name, address, active")
      .eq("organization_id", organizationId)
      .eq("active", true)
      .order("name", { ascending: true }),
    admin
      .from("organization_services")
      .select("id, name, duration_minutes, price_paise, booking_enabled")
      .eq("organization_id", organizationId)
      .eq("active", true)
      .eq("booking_enabled", true)
      .limit(40),
    admin
      .from("provider_departments")
      .select("resource_id, department_id")
      .eq("organization_id", organizationId),
    admin
      .from("clinic_departments")
      .select("id, name")
      .eq("organization_id", organizationId),
    admin
      .from("appointments")
      .select("id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status, source, care_communications_consent")
      .eq("organization_id", organizationId)
      .gte("starts_at", dayStartIso)
      .lte("starts_at", dayEndIso)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived", "in_consultation", "completed", "rescheduling_required"])
      .order("starts_at", { ascending: true })
      .limit(250),
    admin
      .from("appointment_queue_entries")
      .select("appointment_id, resource_id, location_id, queue_date, token_number, queue_status")
      .eq("organization_id", organizationId)
      .eq("queue_date", todayIst)
      .order("token_number", { ascending: true }),
    admin
      .from("appointment_waitlist")
      .select("id, resource_id, patient_name, patient_phone, preferred_date, status")
      .eq("organization_id", organizationId)
      .eq("status", "waiting")
      .limit(100),
    admin
      .from("channel_message_templates")
      .select("event_type, provider_template_name, status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp"),
    getClinicBookingUrl(admin, organizationId),
    admin
      .from("live_queue_state")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("queue_date", todayIst),
    admin
      .from("quick_action_runs")
      .select("id, action_type, scope, affected_count, wa_sent_count, callback_count, result_summary, created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(12),
    isVisitingDoctorOnly && doctorProfileId
      ? admin
          .from("doctor_clinic_links")
          .select("resource_id")
          .eq("organization_id", organizationId)
          .eq("doctor_id", doctorProfileId)
          .eq("status", "active")
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const allDoctors = (doctorsRes.data ?? []).map((d: any) => ({
    id: String(d.id),
    name: String(d.name || "Doctor"),
  }));
  const clinicMode: ClinicOperationalMode = allDoctors.length <= 1 ? "single_owner" : "multi_specialty";
  const scopedResourceId = doctorLinkRes?.data?.resource_id ? String(doctorLinkRes.data.resource_id) : null;
  const doctors = isVisitingDoctorOnly
    ? scopedResourceId
      ? allDoctors.filter((d) => d.id === scopedResourceId)
      : []
    : allDoctors;

  const tplMap: Record<string, { name: string; approved: boolean }> = {};
  for (const t of tplRes.data ?? []) {
    tplMap[String(t.event_type)] = {
      name: String(t.provider_template_name),
      approved: t.status === "approved",
    };
  }

  return {
    todayIst,
    clinicMode,
    roleScope: isVisitingDoctorOnly ? "visiting_doctor" : "clinic_admin",
    scopedResourceId,
    allowedActions: isVisitingDoctorOnly ? Array.from(DOCTOR_ALLOWED_ACTIONS) : [
      "opd_delay",
      "emergency_leave",
      "extra_slots_waitlist",
      "substitute_doctor",
      "clinic_closure",
      "health_camp",
      "queue_nudge",
      "walk_in_token",
      "care_pass_blast",
    ],
    doctors,
    allDoctors,
    locations: (locationsRes.data ?? []).map((l: any) => ({ id: String(l.id), name: String(l.name) })),
    services: (servicesRes.data ?? []).map((s: any) => ({
      id: String(s.id),
      name: String(s.name),
      durationMinutes: Number(s.duration_minutes ?? 15),
      pricePaise: Number(s.price_paise ?? 0),
    })),
    departments: (deptsRes.data ?? []).map((d: any) => ({ id: String(d.id), name: String(d.name) })),
    providerDepartments: deptLinksRes.data ?? [],
    todayAppointments: (todayApptsRes.data ?? []).filter((a: any) =>
      isVisitingDoctorOnly ? Boolean(scopedResourceId && String(a.resource_id) === scopedResourceId) : true
    ),
    queueEntries: (queueRes.data ?? []).filter((q: any) =>
      isVisitingDoctorOnly ? Boolean(scopedResourceId && String(q.resource_id) === scopedResourceId) : true
    ),
    waitingCount: isVisitingDoctorOnly
      ? (waitlistRes.data ?? []).filter((w: any) => Boolean(scopedResourceId && String(w.resource_id) === scopedResourceId)).length
      : (waitlistRes.data ?? []).length,
    liveQueueStates: liveQueueRes.error ? [] : (liveQueueRes.data ?? []),
    recentRuns: runsRes.error ? [] : (runsRes.data ?? []),
    templates: tplMap,
    bookingUrl,
    migrationReady: !liveQueueRes.error && !runsRes.error,
  };
}

async function resolveOptedOutDigits(
  admin: SupabaseClient,
  organizationId: string,
  scope: "care" | "marketing"
): Promise<Set<string>> {
  const { data } = await admin
    .from("communication_opt_outs")
    .select("address, scope")
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp");
  const set = new Set<string>();
  for (const row of data ?? []) {
    if (row.scope === "all" || row.scope === scope) {
      const d = normalizePhone10(row.address);
      if (d) set.add(d);
    }
  }
  return set;
}

async function checkTemplateApproved(
  admin: SupabaseClient,
  organizationId: string,
  eventType: string
): Promise<{ approved: boolean; name: string | null }> {
  const { data } = await admin
    .from("channel_message_templates")
    .select("provider_template_name, status")
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp")
    .eq("event_type", eventType)
    .eq("status", "approved")
    .limit(1)
    .maybeSingle();
  return {
    approved: Boolean(data?.provider_template_name),
    name: data?.provider_template_name ? String(data.provider_template_name) : null,
  };
}

export async function runQuickAction(params: {
  mode: "preview" | "execute";
  actionType: QuickActionType;
  payload: Record<string, unknown>;
  admin: SupabaseClient;
  organizationId: string;
  organizationName: string;
  userId: string;
  isVisitingDoctorOnly: boolean;
  doctorProfileId?: string | null;
}): Promise<QuickActionPreviewResult | QuickActionExecuteResult> {
  const {
    mode,
    actionType,
    payload,
    admin,
    organizationId,
    organizationName,
    userId,
    isVisitingDoctorOnly,
    doctorProfileId,
  } = params;

  const ctx = await getQuickActionsContext({
    admin,
    organizationId,
    organizationName,
    isVisitingDoctorOnly,
    doctorProfileId,
  });

  if (isVisitingDoctorOnly && !DOCTOR_ALLOWED_ACTIONS.has(actionType)) {
    throw new Error("Only clinic administrators can run facility-wide or doctor-reassignment actions.");
  }

  if (isVisitingDoctorOnly && !ctx.scopedResourceId) {
    throw new Error("Visiting doctor chamber link is missing; cannot execute Quick Actions safely.");
  }

  const todayIst = ctx.todayIst;
  const bookingUrl = ctx.bookingUrl;
  const defaultDoc = ctx.doctors[0];
  const defaultLoc = ctx.locations[0];
  const defaultService = ctx.services[0];

  const requestedResourceId = String(payload.resourceId ?? defaultDoc?.id ?? "").trim();
  const targetResourceId =
    isVisitingDoctorOnly && ctx.scopedResourceId ? ctx.scopedResourceId : requestedResourceId;
  if (
    isVisitingDoctorOnly &&
    ctx.scopedResourceId &&
    requestedResourceId &&
    requestedResourceId !== ctx.scopedResourceId
  ) {
    throw new Error("You can only run Quick Actions for your own chamber schedule.");
  }
  const targetDoctor =
    ctx.allDoctors.find((d) => d.id === targetResourceId) ||
    defaultDoc || { id: "", name: "Clinic Doctor" };

  const hasExplicitLocationKey = Object.prototype.hasOwnProperty.call(payload, "locationId");
  const targetLocationId = hasExplicitLocationKey
    ? String(payload.locationId ?? "").trim()
    : String(defaultLoc?.id ?? "").trim();
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.date ?? ""))
    ? String(payload.date)
    : todayIst;

  // Idempotency check on execute (60-second bucket per org/action/parameters)
  const bucket60s = Math.floor(Date.now() / 60_000);
  const idempotencyKey =
    String(payload.idempotencyKey ?? "").trim() ||
    `${actionType}:${targetResourceId || "all"}:${targetDate}:${bucket60s}`;

  if (mode === "execute" && ctx.migrationReady) {
    const { data: existingRun } = await admin
      .from("quick_action_runs")
      .select("id, result_summary")
      .eq("organization_id", organizationId)
      .eq("idempotency_key", idempotencyKey)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingRun?.id) {
      const priorSummary = existingRun.result_summary as
        | { ok?: unknown; calendarUpdated?: unknown }
        | null
        | undefined;
      const priorPartialAfterCalendar =
        priorSummary?.calendarUpdated === true && priorSummary?.ok === false;
      if (priorSummary?.ok !== false || priorSummary?.calendarUpdated === true) {
        return {
          ok: !priorPartialAfterCalendar,
          duplicateBlocked: true,
          actionType,
          clinicMode: ctx.clinicMode,
          scopeSummary: `${targetDoctor.name} · ${targetDate}`,
          totalAffected: 0,
          whatsappReady: 0,
          sessionFreeCount: 0,
          templateRequiredCount: 0,
          templateApproved: true,
          templateName: null,
          callbackNeededCount: 0,
          callbacks: [],
          warnings: [
            priorPartialAfterCalendar
              ? "Prior run already blocked booking slots and updated appointments, but reminder cancellation failed. Review pending reminders manually instead of re-running."
              : "This exact Quick Action was already applied less than 60 seconds ago.",
          ],
          estimatedCostLabel: "₹0 (Duplicate guarded)",
          waSent: 0,
          waFailed: 0,
          calendarUpdated: Boolean(priorSummary?.calendarUpdated),
          liveQueueUpdated: false,
          summaryText: priorPartialAfterCalendar
            ? "Duplicate halted: prior run partially completed after blocking slots. Cancel pending reminders manually."
            : "Duplicate action skipped within 60-second safety window.",
        };
      }
    }
  }

  const recordRunAudit = async (res: QuickActionExecuteResult) => {
    try {
      if (ctx.migrationReady) {
        await admin.from("quick_action_runs").insert({
          organization_id: organizationId,
          actor_user_id: userId,
          action_type: actionType,
          scope:
            actionType === "clinic_closure" || actionType === "health_camp"
              ? "clinic"
              : "single_doctor",
          idempotency_key: idempotencyKey,
          request_payload: payload,
          result_summary: {
            ok: res.ok,
            summaryText: res.summaryText,
            warnings: res.warnings,
            calendarUpdated: res.calendarUpdated,
          },
          affected_count: res.totalAffected,
          wa_sent_count: res.waSent,
          callback_count: res.callbackNeededCount,
        });
      }
      await admin.from("activity_logs").insert({
        organization_id: organizationId,
        actor_user_id: userId,
        action: `quick_action.${actionType}`,
        entity_type: "quick_action",
        details: {
          summary: res.summaryText,
          affected: res.totalAffected,
          wa_sent: res.waSent,
          callbacks: res.callbackNeededCount,
        },
      });
    } catch {
      // Non-blocking audit logging
    }
  };

  // Helper to classify appointments into 24h-session vs template vs manual-callback
  const classifyContacts = async (
    rows: Array<{ id: string; name: string; phone: string | null; timeLabel: string; consent: boolean }>,
    optOutDigits: Set<string>,
    templateApproved: boolean,
    allowSessionFallback: boolean
  ) => {
    const ready24h: typeof rows = [];
    const readyTpl: typeof rows = [];
    const callbacks: QuickActionCallbackRecipient[] = [];

    const eligiblePhones = allowSessionFallback
      ? rows
          .filter((r) => {
            const d10 = normalizePhone10(r.phone);
            return Boolean(d10 && r.consent && !optOutDigits.has(d10));
          })
          .map((r) => r.phone)
      : [];
    const { getActive24hWhatsappPhoneSet } = await import("@/lib/agents/draft-helpers");
    const active24hSet =
      eligiblePhones.length > 0
        ? await getActive24hWhatsappPhoneSet(admin, organizationId, eligiblePhones)
        : new Set<string>();

    for (const r of rows) {
      const d10 = normalizePhone10(r.phone);
      if (!d10) {
        callbacks.push({ name: r.name, phone: null, timeLabel: r.timeLabel, reason: "Walk-in / no mobile number" });
        continue;
      }
      if (!r.consent || optOutDigits.has(d10)) {
        callbacks.push({ name: r.name, phone: r.phone, timeLabel: r.timeLabel, reason: "No WhatsApp consent / opted out" });
        continue;
      }
      const in24h = allowSessionFallback && active24hSet.has(d10);
      if (in24h) {
        ready24h.push(r);
      } else if (templateApproved) {
        readyTpl.push(r);
      } else {
        callbacks.push({
          name: r.name,
          phone: r.phone,
          timeLabel: r.timeLabel,
          reason: "Outside 24h chat & template awaiting Meta approval",
        });
      }
    }
    return { ready24h, readyTpl, callbacks };
  };

  // =========================================================================
  // 1. QA-1: OPD RUNNING LATE / QUEUE DELAY
  // =========================================================================
  if (actionType === "opd_delay") {
    const delayMinutes = Math.max(10, Math.min(240, Number(payload.delayMinutes ?? 30) || 30));
    const manualAhead = Math.max(0, Math.min(200, Number(payload.manualWalkinAhead ?? 0) || 0));
    const reason = String(payload.reason ?? "ongoing clinical case").trim().slice(0, 120) || "ongoing clinical case";

    const nowMs = Date.now();
    const horizonIso = new Date(nowMs + 4 * 3600 * 1000).toISOString();
    const windowStartIso = new Date(nowMs - 45 * 60_000).toISOString();

    const { data: upcomingRows } = await admin
      .from("appointments")
      .select("id, customer_name, customer_phone, starts_at, care_communications_consent")
      .eq("organization_id", organizationId)
      .eq("resource_id", targetDoctor.id)
      .gte("starts_at", windowStartIso)
      .lte("starts_at", horizonIso)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
      .order("starts_at", { ascending: true });

    const [optOuts, tpl] = await Promise.all([
      resolveOptedOutDigits(admin, organizationId, "care"),
      checkTemplateApproved(admin, organizationId, "opd_delay_notice"),
    ]);

    const mapped = (upcomingRows ?? []).map((a: any) => ({
      id: String(a.id),
      name: String(a.customer_name || "Patient"),
      phone: a.customer_phone ? String(a.customer_phone) : null,
      startsAt: String(a.starts_at),
      timeLabel: formatIstTime(String(a.starts_at)),
      consent: a.care_communications_consent !== false,
    }));

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, true);
    const warnings: string[] = [];
    if (!tpl.approved) {
      warnings.push("Meta utility template 'omnirelay_opd_delay_notice' is awaiting approval; patients with active 24h chats will still get instant free WhatsApp updates, others are listed for front-desk call.");
    }

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${targetDoctor.name} · +${delayMinutes} min delay${manualAhead ? ` · ${manualAhead} walk-ins ahead` : ""}`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: ready24h.length,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_opd_delay_notice",
      callbackNeededCount: callbacks.length,
      callbacks,
      warnings,
      estimatedCostLabel: readyTpl.length > 0 ? `${readyTpl.length} Utility msg(s)` : "₹0 (24h Session + Voice Sync)",
    };

    if (mode === "preview") return preview;

    let liveQueueUpdated = false;
    if (ctx.migrationReady && targetDoctor.id) {
      const { error: lqErr } = await admin.from("live_queue_state").upsert(
        {
          organization_id: organizationId,
          resource_id: targetDoctor.id,
          location_id: targetLocationId || null,
          queue_date: todayIst,
          delay_minutes: delayMinutes,
          delay_reason: reason,
          manual_walkin_ahead: manualAhead,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,resource_id,queue_date,location_key" }
      );
      liveQueueUpdated = !lqErr;
    }

    let waSent = 0;
    let waFailed = 0;

    for (const r of ready24h) {
      const orig = mapped.find((m) => m.id === r.id);
      const revised = orig ? formatIstTime(addMinutesIso(orig.startsAt, delayMinutes)) : "";
      const walkNote = manualAhead > 0 ? ` (${manualAhead} patients currently ahead in chamber)` : "";
      const msg = `Hello ${r.name}, quick update from ${organizationName}: ${targetDoctor.name} is running ~${delayMinutes} min late due to ${reason}${walkNote}. Revised expected time: ${revised}.`;
      const res = await sendSessionTextWhatsApp({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        messageText: msg,
      });
      if (res.success) waSent++;
      else waFailed++;
    }

    for (const r of readyTpl) {
      const orig = mapped.find((m) => m.id === r.id);
      const revised = orig ? formatIstTime(addMinutesIso(orig.startsAt, delayMinutes)) : "Updated shortly";
      const res = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        templateName: tpl.name || "omnirelay_opd_delay_notice",
        bodyParams: [
          r.name,
          cleanDocName(targetDoctor.name),
          organizationName,
          `${delayMinutes} minutes`,
          reason,
          revised,
        ],
        category: "utility",
      });
      if (res.success) waSent++;
      else waFailed++;
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed,
      calendarUpdated: false,
      liveQueueUpdated,
      summaryText: `Saved +${delayMinutes} min live delay for ${targetDoctor.name} (Voice AI Maya synced). Sent ${waSent} WhatsApp notice(s); ${callbacks.length} patient(s) queued for desk call.`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 2. QA-2: EMERGENCY LEAVE & QA-5: CLINIC CLOSURE
  // =========================================================================
  if (actionType === "emergency_leave" || actionType === "clinic_closure") {
    const isWholeClinic = actionType === "clinic_closure" || ctx.clinicMode === "single_owner";
    const shift = String(payload.shift ?? "full_day");
    const reason =
      String(payload.reason ?? (actionType === "clinic_closure" ? "Clinic holiday / revised hours" : "Doctor emergency unavailability"))
        .trim()
        .slice(0, 140);
    const { startsAt, endsAt } = resolveShiftWindow(targetDate, shift);

    let apptQuery = admin
      .from("appointments")
      .select("id, customer_name, customer_phone, starts_at, ends_at, care_communications_consent, resource:booking_resources(name)")
      .eq("organization_id", organizationId)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
      .lt("starts_at", endsAt)
      .gt("ends_at", startsAt)
      .order("starts_at", { ascending: true });

    if (!isWholeClinic && targetDoctor.id) {
      apptQuery = apptQuery.eq("resource_id", targetDoctor.id);
    }
    if (actionType === "clinic_closure" && payload.locationId) {
      apptQuery = apptQuery.eq("location_id", String(payload.locationId));
    }

    const [{ data: affectedRows }, optOuts, tpl] = await Promise.all([
      apptQuery,
      resolveOptedOutDigits(admin, organizationId, "care"),
      checkTemplateApproved(admin, organizationId, "emergency_notice"),
    ]);

    const mapped = (affectedRows ?? []).map((a: any) => {
      const rObj = Array.isArray(a.resource) ? a.resource[0] : a.resource;
      return {
        id: String(a.id),
        name: String(a.customer_name || "Patient"),
        phone: a.customer_phone ? String(a.customer_phone) : null,
        startsAt: String(a.starts_at),
        doctorName: String(rObj?.name || targetDoctor.name),
        timeLabel: `${formatIstDate(String(a.starts_at))}, ${formatIstTime(String(a.starts_at))}`,
        consent: a.care_communications_consent !== false,
      };
    });

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, true);
    const warnings: string[] = [];
    if (!tpl.approved) {
      warnings.push("Meta template 'omnirelay_emergency_notice' is not synced as approved; only 24h open-chat patients will get automatic WhatsApp notices while others appear on the callback list.");
    }

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${isWholeClinic ? organizationName : targetDoctor.name} · ${targetDate} (${shift.replace("_", " ")})`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: ready24h.length,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_emergency_notice",
      callbackNeededCount: callbacks.length,
      callbacks,
      warnings,
      estimatedCostLabel: `${readyTpl.length} Utility msg(s)`,
    };

    if (mode === "preview") return preview;

    const exResourceId = isWholeClinic && ctx.clinicMode === "multi_specialty" ? null : targetDoctor.id || null;
    const exLocationId =
      actionType === "clinic_closure"
        ? targetLocationId || null
        : targetLocationId || defaultLoc?.id || null;
    let calendarUpdated = false;
    if (exResourceId || exLocationId) {
      const { error: exErr } = await admin.from("schedule_exceptions").insert({
        organization_id: organizationId,
        resource_id: exResourceId,
        location_id: exLocationId,
        starts_at: startsAt,
        ends_at: endsAt,
        exception_type: actionType === "clinic_closure" ? "holiday" : "emergency",
        reason,
        status: "active",
        created_by: userId,
      });
      calendarUpdated = !exErr;
      if (exErr) {
        console.error("[quick-actions] schedule_exceptions insert failed:", exErr.message);
      }
    } else if (actionType === "clinic_closure") {
      // Multi-branch closure with no single branch: insert one holiday exception per active branch
      const exRows = ctx.locations.map((loc) => ({
        organization_id: organizationId,
        resource_id: null,
        location_id: loc.id,
        starts_at: startsAt,
        ends_at: endsAt,
        exception_type: "holiday",
        reason,
        status: "active",
        created_by: userId,
      }));
      if (exRows.length > 0) {
        const { error: exErr } = await admin.from("schedule_exceptions").insert(exRows);
        calendarUpdated = !exErr;
        if (exErr) {
          console.error("[quick-actions] multi-branch schedule_exceptions insert failed:", exErr.message);
        }
      }
    }

    const scopeLabel = `${isWholeClinic ? "clinic" : targetDoctor.name} on ${targetDate} (${shift.replace("_", " ")})`;
    const actionWarnings = [...warnings];

    // Fail closed BEFORE mutating appointments, cancelling reminders, or sending WhatsApp notices.
    if (!calendarUpdated) {
      actionWarnings.push(
        "Calendar block could not be saved. No appointments were changed, no reminders were cancelled, and no WhatsApp notices were sent. Please retry or check schedule exceptions."
      );
      const failResult: QuickActionExecuteResult = {
        ...preview,
        warnings: actionWarnings,
        ok: false,
        waSent: 0,
        waFailed: 0,
        calendarUpdated: false,
        liveQueueUpdated: false,
        summaryText: `Action halted: could NOT block booking slots for ${scopeLabel}. No appointments, reminders, or WhatsApp messages were changed.`,
      };
      try {
        await admin.from("activity_logs").insert({
          organization_id: organizationId,
          actor_user_id: userId,
          action: `quick_action.${actionType}.blocked_calendar_failed`,
          entity_type: "quick_action",
          details: { ok: false, summary: failResult.summaryText },
        });
      } catch {
        // Non-blocking audit log failure on halted action
      }
      return failResult;
    }

    const affectedIds = mapped.map((m) => m.id);
    let reminderCancelFailed = false;
    if (affectedIds.length > 0) {
      // Update appointments FIRST so a failed appointment write never cancels active reminders.
      const { error: updErr } = await admin
        .from("appointments")
        .update({ status: "rescheduling_required", updated_at: new Date().toISOString() })
        .eq("organization_id", organizationId)
        .in("id", affectedIds);
      if (updErr) {
        throw new Error("Failed to update affected appointments.");
      }

      const { error: remErr } = await admin
        .from("reminder_events")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("organization_id", organizationId)
        .in("appointment_id", affectedIds)
        .eq("status", "scheduled");
      if (remErr) {
        reminderCancelFailed = true;
        console.error("[quick-actions] reminder_events cancel failed:", remErr.message);
      }
    }

    if (reminderCancelFailed) {
      actionWarnings.push(
        "Scheduled reminders could not be cancelled automatically. Review pending reminders for the affected appointments immediately."
      );
    }

    const isDryRun = process.env.COPILOT_QUICK_ACTION_DRY_RUN === "true";
    let waSent = 0;
    let waFailed = 0;
    if (isDryRun) {
      actionWarnings.push("Dry-run mode active: WhatsApp patient notices were skipped.");
    } else {
      for (const r of ready24h) {
        const item = mapped.find((m) => m.id === r.id);
        const msg = `Important update from ${organizationName}: ${item?.doctorName || targetDoctor.name} schedule on ${r.timeLabel} needs rescheduling (${reason}). Rebook conveniently: ${bookingUrl}`;
        const res = await sendSessionTextWhatsApp({
          admin,
          organizationId,
          recipientPhone: String(r.phone),
          messageText: msg,
        });
        if (res.success) waSent++;
        else waFailed++;
      }
      for (const r of readyTpl) {
        const item = mapped.find((m) => m.id === r.id);
        const res = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId,
          recipientPhone: String(r.phone),
          templateName: tpl.name || "omnirelay_emergency_notice",
          bodyParams: [
            r.name,
            organizationName,
            `${item?.doctorName || targetDoctor.name} (${reason})`,
            `${r.timeLabel}. Rebook: ${bookingUrl}`,
          ],
          category: "utility",
        });
        if (res.success) waSent++;
        else waFailed++;
      }
      if (waFailed > 0) {
        actionWarnings.push(`${waFailed} WhatsApp notice(s) failed to send. Follow up manually from the callback list.`);
      }
    }

    const waSummary = isDryRun
      ? "WhatsApp notices skipped (dry-run mode)"
      : `notified ${waSent} via WhatsApp${waFailed > 0 ? ` (${waFailed} failed)` : ""}`;
    const summaryText = reminderCancelFailed
      ? `Partial failure: blocked booking slots for ${scopeLabel} and marked ${affectedIds.length} booking(s) for reschedule, ${waSummary}, but failed to cancel old reminders. Check reminders manually.`
      : `Blocked booking slots for ${scopeLabel}. Marked ${affectedIds.length} booking(s) for reschedule, ${waSummary}; ${callbacks.length} need callback.`;

    const result: QuickActionExecuteResult = {
      ...preview,
      warnings: actionWarnings,
      ok: !reminderCancelFailed,
      waSent,
      waFailed,
      calendarUpdated,
      liveQueueUpdated: false,
      summaryText,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 3. QA-3: EXTRA SLOTS + WAITLIST BACKFILL
  // =========================================================================
  if (actionType === "extra_slots_waitlist") {
    const startTime = /^\d{2}:\d{2}$/.test(String(payload.startTime ?? "")) ? String(payload.startTime) : "10:00";
    const endTime = /^\d{2}:\d{2}$/.test(String(payload.endTime ?? "")) ? String(payload.endTime) : "13:00";
    const intervalMins = Math.max(5, Math.min(60, Number(payload.slotIntervalMinutes ?? 15) || 15));
    const notifyWaitlist = payload.notifyWaitlist !== false;

    const [{ data: waitingRows }, optOuts, tpl] = await Promise.all([
      notifyWaitlist
        ? admin
            .from("appointment_waitlist")
            .select("id, patient_name, patient_phone, preferred_date")
            .eq("organization_id", organizationId)
            .eq("status", "waiting")
            .or(`resource_id.is.null,resource_id.eq.${targetDoctor.id}`)
            .limit(25)
        : Promise.resolve({ data: [] as any[] }),
      resolveOptedOutDigits(admin, organizationId, "care"),
      checkTemplateApproved(admin, organizationId, "express_followup_reminder"),
    ]);

    const mapped = (waitingRows ?? []).map((w: any) => ({
      id: String(w.id),
      name: String(w.patient_name || "Patient"),
      phone: w.patient_phone ? String(w.patient_phone) : null,
      timeLabel: `${targetDate}, ${startTime}–${endTime}`,
      consent: true,
    }));

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, true);
    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${targetDoctor.name} · ${targetDate} ${startTime}–${endTime} (${intervalMins}m)`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: ready24h.length,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_express_followup_reminder",
      callbackNeededCount: callbacks.length,
      callbacks,
      warnings: [],
      estimatedCostLabel: readyTpl.length > 0 ? `${readyTpl.length} Utility msg(s)` : "₹0",
    };

    if (mode === "preview") return preview;

    let calendarUpdated = false;
    const weekday = new Date(`${targetDate}T12:00:00+05:30`).getUTCDay();
    if (targetDoctor.id) {
      const { error: ruleErr } = await admin.from("availability_rules").insert({
        organization_id: organizationId,
        resource_id: targetDoctor.id,
        location_id: targetLocationId || null,
        weekday,
        start_time: `${startTime}:00`,
        end_time: `${endTime}:00`,
        slot_interval_minutes: intervalMins,
        effective_from: targetDate,
        effective_to: targetDate,
        active: true,
      });
      if (ruleErr) {
        throw new Error(`Could not save extra schedule hours (${ruleErr.message}); waitlist patients were not messaged.`);
      }
      calendarUpdated = true;
    }

    const bookingSlug = bookingUrl.includes("/book/")
      ? bookingUrl.split("/book/")[1]?.split(/[?#]/)[0]?.trim() || ""
      : "";
    let waSent = 0;
    let waFailed = 0;

    for (const r of ready24h) {
      const msg = `Hello ${r.name}, extra consultation slots just opened with ${targetDoctor.name} at ${organizationName} on ${targetDate} (${startTime}–${endTime}). Book in 10 seconds: ${bookingUrl}`;
      const res = await sendSessionTextWhatsApp({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        messageText: msg,
      });
      if (res.success) {
        waSent++;
        await admin
          .from("appointment_waitlist")
          .update({ status: "offered", offer_expires_at: new Date(Date.now() + 60 * 60_000).toISOString() })
          .eq("id", r.id);
      } else {
        waFailed++;
      }
    }

    for (const r of readyTpl) {
      const res = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        templateName: tpl.name || "omnirelay_express_followup_reminder",
        bodyParams: [
          r.name,
          organizationName,
          "extra OPD slot",
          cleanDocName(targetDoctor.name),
          `${targetDate} (${startTime})`,
        ],
        buttonUrlParam: bookingSlug || undefined,
        category: "utility",
      });
      if (res.success) {
        waSent++;
        await admin
          .from("appointment_waitlist")
          .update({ status: "offered", offer_expires_at: new Date(Date.now() + 60 * 60_000).toISOString() })
          .eq("id", r.id);
      } else {
        waFailed++;
      }
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed,
      calendarUpdated,
      liveQueueUpdated: false,
      summaryText: `Opened extra slots on ${targetDate} (${startTime}–${endTime}) for ${targetDoctor.name}. Notified ${waSent} waitlist patient(s).`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 4. QA-4: SUBSTITUTE / COVERING DOCTOR HANDOVER (Multi-Specialty Only)
  // =========================================================================
  if (actionType === "substitute_doctor") {
    const toResourceId = String(payload.substituteResourceId ?? "").trim();
    if (!targetDoctor.id || !toResourceId || toResourceId === targetDoctor.id) {
      throw new Error("Select a different covering doctor for handover.");
    }
    const coveringDoc = ctx.allDoctors.find((d) => d.id === toResourceId);
    if (!coveringDoc) {
      throw new Error("Covering doctor was not found in this clinic.");
    }
    const shift = String(payload.shift ?? "full_day");
    const { startsAt, endsAt } = resolveShiftWindow(targetDate, shift);

    const [{ data: affectedRows }, optOuts, tpl] = await Promise.all([
      admin
        .from("appointments")
        .select("id, customer_name, customer_phone, starts_at, care_communications_consent, location:business_locations(name)")
        .eq("organization_id", organizationId)
        .eq("resource_id", targetDoctor.id)
        .in("status", ["pending", "payment_pending", "confirmed", "arrived", "rescheduling_required"])
        .lt("starts_at", endsAt)
        .gt("ends_at", startsAt)
        .order("starts_at", { ascending: true }),
      resolveOptedOutDigits(admin, organizationId, "care"),
      checkTemplateApproved(admin, organizationId, "reschedule"),
    ]);

    const mapped = (affectedRows ?? []).map((a: any) => {
      const locObj = Array.isArray(a.location) ? a.location[0] : a.location;
      return {
        id: String(a.id),
        name: String(a.customer_name || "Patient"),
        phone: a.customer_phone ? String(a.customer_phone) : null,
        startsAt: String(a.starts_at),
        chamber: String(locObj?.name || defaultLoc?.name || "OPD Chamber"),
        timeLabel: `${formatIstDate(String(a.starts_at))}, ${formatIstTime(String(a.starts_at))}`,
        consent: a.care_communications_consent !== false,
      };
    });

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, false);

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${targetDoctor.name} → ${coveringDoc.name} (${targetDate})`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: ready24h.length,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_booking_rescheduled",
      callbackNeededCount: callbacks.length,
      callbacks,
      warnings: [],
      estimatedCostLabel: `${readyTpl.length} Utility msg(s)`,
    };

    if (mode === "preview") return preview;

    const affectedIds = mapped.map((m) => m.id);
    let calendarUpdated = false;
    if (affectedIds.length > 0) {
      const { error: updErr } = await admin
        .from("appointments")
        .update({ resource_id: coveringDoc.id, status: "confirmed", updated_at: new Date().toISOString() })
        .in("id", affectedIds);
      calendarUpdated = !updErr;
    }

    let waSent = 0;
    let waFailed = 0;
    for (const r of readyTpl) {
      const item = mapped.find((m) => m.id === r.id);
      const res = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        templateName: tpl.name || "omnirelay_booking_rescheduled",
        bodyParams: [
          r.name,
          `${cleanDocName(coveringDoc.name)} (covering for Dr. ${cleanDocName(targetDoctor.name)})`,
          item ? formatIstDate(item.startsAt) : targetDate,
          item ? formatIstTime(item.startsAt) : "Scheduled time",
          item?.chamber || "Clinic Chamber",
          `OR-${r.id.slice(0, 6).toUpperCase()}`,
        ],
        category: "utility",
      });
      if (res.success) waSent++;
      else waFailed++;
    }

    // Notify covering doctor on WhatsApp if contact exists
    const { data: netDoc } = await admin
      .from("doctor_clinic_links")
      .select("doctor:network_doctors(phone_e164)")
      .eq("organization_id", organizationId)
      .eq("resource_id", coveringDoc.id)
      .eq("status", "active")
      .maybeSingle();
    const dObj = netDoc?.doctor ? (Array.isArray(netDoc.doctor) ? netDoc.doctor[0] : netDoc.doctor) : null;
    if ((dObj as any)?.phone_e164 && mapped.length > 0) {
      await queueDoctorWhatsAppMessage({
        admin,
        organizationId,
        doctorName: coveringDoc.name,
        doctorPhone: String((dObj as any).phone_e164),
        eventType: "doctor_queue",
        bodyParams: [
          cleanDocName(coveringDoc.name),
          organizationName,
          `${targetDate} (${shift.replace("_", " ")})`,
          `${mapped.length} handed over from ${targetDoctor.name}`,
        ],
        fallbackText: `Hello Dr. ${cleanDocName(coveringDoc.name)}, ${mapped.length} appointment(s) on ${targetDate} have been reassigned from ${targetDoctor.name} to your OPD at ${organizationName}.`,
        source: "quick_action_substitute",
      }).catch(() => {});
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed,
      calendarUpdated,
      liveQueueUpdated: false,
      summaryText: `Transferred ${affectedIds.length} booking(s) from ${targetDoctor.name} to ${coveringDoc.name}. Sent ${waSent} patient update(s) and alerted covering doctor.`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 5. QA-6: FAST HEALTH CAMP / PREVENTIVE RECALL BROADCAST
  // =========================================================================
  if (actionType === "health_camp") {
    const campTitle = String(payload.title ?? "Preventive Health Checkup Camp").trim().slice(0, 120);
    const segment = String(payload.segment ?? "all_consented");
    const campDetails = String(payload.message ?? "").trim().slice(0, 600);

    const [{ data: patients }, optOuts, tpl] = await Promise.all([
      admin
        .from("patient_profiles")
        .select("id, full_name, phone, care_communications_consent, marketing_consent, health_concern, updated_at, created_at")
        .eq("organization_id", organizationId)
        .eq("marketing_consent", true)
        .limit(200),
      resolveOptedOutDigits(admin, organizationId, "marketing"),
      checkTemplateApproved(admin, organizationId, "marketing_campaign"),
    ]);

    const cutoff90Iso = new Date(Date.now() - 90 * 86400_000).toISOString();
    const filtered = (patients ?? []).filter((p: any) => {
      if (!p.phone || !p.marketing_consent) return false;
      if (segment === "chronic") {
        return /bp|hyper|diabet|sugar|thyroid|cardiac|asthma/i.test(String(p.health_concern ?? ""));
      }
      if (segment === "recent_90d") {
        const lastTouch = String(p.updated_at || p.created_at || "");
        return lastTouch >= cutoff90Iso;
      }
      return true;
    });

    const mapped = filtered.map((p: any) => ({
      id: String(p.id),
      name: String(p.full_name || "Patient"),
      phone: String(p.phone),
      timeLabel: targetDate,
      consent: true,
    }));

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, false);
    const warnings: string[] = [];
    if (!tpl.approved) {
      warnings.push("Marketing broadcast template 'omnirelay_patient_news' is awaiting Meta approval before bulk out-of-window camp dispatch can start.");
    }

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${campTitle} · ${segment.replace("_", " ")}`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: 0,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_patient_news",
      callbackNeededCount: callbacks.length,
      callbacks: callbacks.slice(0, 15),
      warnings,
      estimatedCostLabel: `${readyTpl.length} Marketing msg(s)`,
    };

    if (mode === "preview") return preview;
    if (!tpl.approved) {
      throw new Error("Marketing template 'omnirelay_patient_news' must be approved by Meta first.");
    }

    let waSent = 0;
    let waFailed = 0;
    const msgBody = campDetails || `${campTitle} on ${targetDate} at ${organizationName}. Book at ${bookingUrl}`;
    for (const r of readyTpl.slice(0, 100)) {
      const res = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        templateName: tpl.name || "omnirelay_patient_news",
        bodyParams: [r.name, organizationName, msgBody],
        category: "marketing",
      });
      if (res.success) waSent++;
      else waFailed++;
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed,
      calendarUpdated: false,
      liveQueueUpdated: false,
      summaryText: `Dispatched ${campTitle} invite to ${waSent} consented patient(s).`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 6. QA-7: WALK-IN QUICK TOKEN (EXCLUSION-SAFE)
  // =========================================================================
  if (actionType === "walk_in_token") {
    const patientName = String(payload.patientName ?? "").trim().slice(0, 120);
    const patientPhone = String(payload.patientPhone ?? "").trim().slice(0, 30);
    if (patientName.length < 2) {
      throw new Error("Enter the walk-in patient's full name.");
    }
    if (!targetDoctor.id || !defaultLoc?.id || !defaultService?.id) {
      throw new Error("Ensure at least one active doctor, chamber, and service exist in Clinic Setup.");
    }

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `Walk-In Token · ${patientName} (${targetDoctor.name})`,
      totalAffected: 1,
      whatsappReady: normalizePhone10(patientPhone) ? 1 : 0,
      sessionFreeCount: normalizePhone10(patientPhone) ? 1 : 0,
      templateRequiredCount: 0,
      templateApproved: true,
      templateName: null,
      callbackNeededCount: 0,
      callbacks: [],
      warnings: [],
      estimatedCostLabel: "₹0 (Instant Queue Entry)",
    };

    if (mode === "preview") return preview;

    const nowIso = new Date().toISOString();
    const endIso = addMinutesIso(nowIso, defaultService.durationMinutes || 15);
    const { data: appt, error: apptErr } = await admin
      .from("appointments")
      .insert({
        organization_id: organizationId,
        resource_id: targetDoctor.id,
        location_id: targetLocationId || defaultLoc.id,
        service_id: defaultService.id,
        customer_name: patientName,
        customer_phone: patientPhone || null,
        starts_at: nowIso,
        ends_at: endIso,
        status: "arrived",
        source: "walk_in",
        notes: "Walk-in added via Quick Actions",
        care_communications_consent: Boolean(patientPhone),
        created_by: userId,
      })
      .select("id")
      .single();

    if (apptErr || !appt?.id) {
      throw new Error(apptErr?.message || "Could not create walk-in visit.");
    }

    const { data: maxRow } = await admin
      .from("appointment_queue_entries")
      .select("token_number")
      .eq("organization_id", organizationId)
      .eq("resource_id", targetDoctor.id)
      .eq("location_id", targetLocationId || defaultLoc.id)
      .eq("queue_date", todayIst)
      .order("token_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    let nextToken = Number(maxRow?.token_number ?? 0) + 1;
    let queueErr = null as { message?: string } | null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await admin.from("appointment_queue_entries").insert({
        organization_id: organizationId,
        appointment_id: appt.id,
        resource_id: targetDoctor.id,
        location_id: targetLocationId || defaultLoc.id,
        queue_date: todayIst,
        token_number: nextToken,
        queue_status: "waiting",
        created_by: userId,
      });
      if (!error) {
        queueErr = null;
        break;
      }
      queueErr = error;
      nextToken++;
    }
    if (queueErr) {
      throw new Error(queueErr.message || "Could not insert walk-in token into live queue.");
    }

    let waSent = 0;
    if (normalizePhone10(patientPhone)) {
      const in24h = await hasActive24hWhatsappWindow(admin, organizationId, patientPhone);
      if (in24h) {
        const sendRes = await sendSessionTextWhatsApp({
          admin,
          organizationId,
          recipientPhone: patientPhone,
          messageText: `Welcome to ${organizationName}! Your walk-in queue token with ${targetDoctor.name} is #${nextToken}.`,
        });
        if (sendRes.success) waSent = 1;
      }
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed: 0,
      calendarUpdated: true,
      liveQueueUpdated: true,
      walkInTokenNumber: nextToken,
      summaryText: `Assigned Token #${nextToken} to walk-in patient ${patientName} under ${targetDoctor.name}.`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 7. QA-8: LIVE QUEUE PACE NUDGE ("NOW SERVING #N" + NEXT K PATIENTS)
  // =========================================================================
  if (actionType === "queue_nudge") {
    const nowServingToken = Math.max(0, Number(payload.nowServingToken ?? 1) || 1);
    const manualAhead = Math.max(0, Number(payload.manualWalkinAhead ?? 0) || 0);
    const notifyCount = Math.max(1, Math.min(8, Number(payload.notifyCount ?? 3) || 3));
    const paceNote = String(payload.paceNote ?? "").trim().slice(0, 140);

    const waitingQueue = ctx.queueEntries
      .filter((q: any) => q.resource_id === targetDoctor.id && q.token_number > nowServingToken && q.queue_status === "waiting")
      .slice(0, notifyCount);

    const apptById = new Map(ctx.todayAppointments.map((a: any) => [String(a.id), a]));
    const mapped = waitingQueue
      .map((q: any) => {
        const a = apptById.get(String(q.appointment_id));
        if (!a) return null;
        return {
          id: String(a.id),
          tokenNumber: Number(q.token_number),
          name: String(a.customer_name || "Patient"),
          phone: a.customer_phone ? String(a.customer_phone) : null,
          timeLabel: `Token #${q.token_number}`,
          consent: a.care_communications_consent !== false,
        };
      })
      .filter(Boolean) as Array<{ id: string; tokenNumber: number; name: string; phone: string | null; timeLabel: string; consent: boolean }>;

    const [optOuts, tpl] = await Promise.all([
      resolveOptedOutDigits(admin, organizationId, "care"),
      checkTemplateApproved(admin, organizationId, "queue_turn_alert"),
    ]);

    const { ready24h, readyTpl, callbacks } = await classifyContacts(mapped, optOuts, tpl.approved, true);
    const warnings: string[] = [];
    if (!tpl.approved) {
      warnings.push("Meta utility template 'omnirelay_queue_turn_alert' is awaiting approval; patients with active 24h WhatsApp chats still get live turn updates.");
    }

    const preview: QuickActionPreviewResult = {
      actionType,
      clinicMode: ctx.clinicMode,
      scopeSummary: `${targetDoctor.name} · Now Serving #${nowServingToken} · Next ${mapped.length}`,
      totalAffected: mapped.length,
      whatsappReady: ready24h.length + readyTpl.length,
      sessionFreeCount: ready24h.length,
      templateRequiredCount: readyTpl.length,
      templateApproved: tpl.approved,
      templateName: tpl.name || "omnirelay_queue_turn_alert",
      callbackNeededCount: callbacks.length,
      callbacks,
      warnings,
      estimatedCostLabel: readyTpl.length > 0 ? `${readyTpl.length} Utility msg(s)` : "₹0",
    };

    if (mode === "preview") return preview;

    let liveQueueUpdated = false;
    if (ctx.migrationReady && targetDoctor.id) {
      const { error: lqErr } = await admin.from("live_queue_state").upsert(
        {
          organization_id: organizationId,
          resource_id: targetDoctor.id,
          location_id: targetLocationId || null,
          queue_date: todayIst,
          now_serving_token: nowServingToken,
          manual_walkin_ahead: manualAhead,
          pace_note: paceNote || null,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id,resource_id,queue_date,location_key" }
      );
      liveQueueUpdated = !lqErr;
    }

    let waSent = 0;
    let waFailed = 0;
    for (const r of ready24h) {
      const m = mapped.find((x) => x.id === r.id);
      const ahead = Math.max(1, (m?.tokenNumber ?? nowServingToken + 1) - nowServingToken + manualAhead);
      const estMins = ahead * 10;
      const msg = `Hello ${r.name}, live queue at ${organizationName} (${targetDoctor.name}): currently serving Token #${nowServingToken}. Your Token #${m?.tokenNumber} is expected in ~${estMins} mins.${paceNote ? ` Note: ${paceNote}` : ""}`;
      const res = await sendSessionTextWhatsApp({ admin, organizationId, recipientPhone: String(r.phone), messageText: msg });
      if (res.success) waSent++;
      else waFailed++;
    }

    for (const r of readyTpl) {
      const m = mapped.find((x) => x.id === r.id);
      const ahead = Math.max(1, (m?.tokenNumber ?? nowServingToken + 1) - nowServingToken + manualAhead);
      const estMins = `${ahead * 10} minutes`;
      const res = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: String(r.phone),
        templateName: tpl.name || "omnirelay_queue_turn_alert",
        bodyParams: [
          r.name,
          organizationName,
          cleanDocName(targetDoctor.name),
          String(nowServingToken),
          String(m?.tokenNumber ?? nowServingToken + 1),
          estMins,
        ],
        category: "utility",
      });
      if (res.success) waSent++;
      else waFailed++;
    }

    const result: QuickActionExecuteResult = {
      ...preview,
      ok: true,
      waSent,
      waFailed,
      calendarUpdated: false,
      liveQueueUpdated,
      summaryText: `Updated live queue (Now Serving #${nowServingToken}) for ${targetDoctor.name}. Sent ${waSent} turn alert(s).`,
    };
    await recordRunAudit(result);
    return result;
  }

  // =========================================================================
  // 8. QA-9: END-OF-DAY CARE PASS WALK-IN CATCH-UP BLAST
  // =========================================================================
  const todayVisitors = ctx.todayAppointments.filter(
    (a: any) => ["arrived", "completed", "in_consultation", "confirmed"].includes(a.status) && a.customer_phone
  );
  const optOuts = await resolveOptedOutDigits(admin, organizationId, "care");
  const tplCarePass = await checkTemplateApproved(admin, organizationId, "care_pass_invite");

  const uniqueByPhone = new Map<string, { id: string; name: string; phone: string; timeLabel: string; consent: boolean }>();
  for (const a of todayVisitors as any[]) {
    const d10 = normalizePhone10(a.customer_phone);
    if (!d10 || uniqueByPhone.has(d10)) continue;
    uniqueByPhone.set(d10, {
      id: String(a.id),
      name: String(a.customer_name || "Patient"),
      phone: String(a.customer_phone),
      timeLabel: formatIstTime(String(a.starts_at)),
      consent: a.care_communications_consent !== false,
    });
  }

  const careRows = Array.from(uniqueByPhone.values());
  const { readyTpl, callbacks } = await classifyContacts(careRows, optOuts, tplCarePass.approved, false);

  const carePreview: QuickActionPreviewResult = {
    actionType,
    clinicMode: ctx.clinicMode,
    scopeSummary: `Today's Visitors Care Pass Invite · ${organizationName}`,
    totalAffected: careRows.length,
    whatsappReady: readyTpl.length,
    sessionFreeCount: 0,
    templateRequiredCount: readyTpl.length,
    templateApproved: tplCarePass.approved,
    templateName: tplCarePass.name || "synthycon_care_pass_invite",
    callbackNeededCount: callbacks.length,
    callbacks,
    warnings: tplCarePass.approved ? [] : ["synthycon_care_pass_invite template is not marked approved for this clinic."],
    estimatedCostLabel: `${readyTpl.length} Care Pass Invite(s)`,
  };

  if (mode === "preview") return carePreview;
  if (!tplCarePass.approved) {
    throw new Error("Care Pass invite template 'synthycon_care_pass_invite' must be approved by Meta first.");
  }

  let waSent = 0;
  let waFailed = 0;
  for (const r of readyTpl.slice(0, 60)) {
    const ok = await sendCarePassInvite({
      admin,
      organizationId,
      clinicName: organizationName,
      patientName: r.name,
      phone: r.phone || "",
      siteUrl: bookingUrl.replace(/\/book\/.*$/, ""),
    });
    if (ok) waSent++;
    else waFailed++;
  }

  const careResult: QuickActionExecuteResult = {
    ...carePreview,
    ok: true,
    waSent,
    waFailed,
    calendarUpdated: false,
    liveQueueUpdated: false,
    summaryText: `Dispatched Synthycon Care Pass & Vault app links to ${waSent} today's patient(s).`,
  };
  await recordRunAudit(careResult);
  return careResult;
}
