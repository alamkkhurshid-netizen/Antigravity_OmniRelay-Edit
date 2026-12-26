import type { SupabaseClient } from "@supabase/supabase-js";
import {
  formatIstShort,
  getClinicBookingUrl,
  istDateKey,
  sendApprovedWhatsAppTemplate,
  upsertDedupedAgentDraft,
} from "./draft-helpers";

export interface AdminScanResult {
  organizationId: string;
  silentRetriedReminders: number;
  draftsQueued: number;
  scenarios: string[];
  morningBriefSent: boolean;
}

const PERMANENT_META_ERRORS = ["131050", "132001", "131026", "opt-out", "unsubscribe", "invalid"];

function isTransientFailure(reason: string | null): boolean {
  if (!reason) return true;
  const lower = reason.toLowerCase();
  return !PERMANENT_META_ERRORS.some((code) => lower.includes(code));
}

export async function runAdminScanForOrg(
  admin: SupabaseClient,
  organizationId: string,
  opts: { runSilentMaintenance?: boolean; sendMorningBrief?: boolean } = {}
): Promise<AdminScanResult> {
  const now = new Date();
  const todayIst = istDateKey(now);
  const nowIso = now.toISOString();
  const yesterdayIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoHoursAgoIso = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const sixHoursAheadIso = new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString();
  const sevenDaysAheadIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: org } = await admin
    .from("organizations")
    .select("id, name, extra, morning_brief_enabled, owner_whatsapp_phone, premium_admin_agent_active")
    .eq("id", organizationId)
    .maybeSingle();

  const clinicName = org?.name || "Synthycon Clinic";
  const bookingUrl = await getClinicBookingUrl(admin, organizationId);

  let silentRetriedReminders = 0;
  let draftsQueued = 0;
  const scenarios: string[] = [];

  // =========================================================================
  // LAYER A: SILENT ZERO-CLICK BACKGROUND MAINTENANCE
  // =========================================================================
  if (opts.runSilentMaintenance) {
    const { data: failedReminders } = await admin
      .from("reminder_events")
      .select("id, attempts, failure_reason")
      .eq("organization_id", organizationId)
      .eq("status", "failed")
      .lt("attempts", 2)
      .gte("scheduled_for", yesterdayIso)
      .limit(20);

    const retryIds = (failedReminders ?? [])
      .filter((r) => isTransientFailure(r.failure_reason))
      .map((r) => r.id);

    if (retryIds.length > 0) {
      const { error } = await admin
        .from("reminder_events")
        .update({
          status: "scheduled",
          next_attempt_at: nowIso,
          failure_reason: null,
          updated_at: nowIso,
        })
        .in("id", retryIds);
      if (!error) {
        silentRetriedReminders = retryIds.length;
      }
    }

    if (silentRetriedReminders > 0) {
      await admin.from("operational_events").insert({
        organization_id: organizationId,
        event_source: "admin_agent_maintenance",
        severity: "warning",
        error_code: "transient_reminder_retry",
        safe_message: `Admin Agent silently queued 1x transient retry for ${silentRetriedReminders} reminder(s).`,
        resolved_at: nowIso,
        metadata: { retried_count: silentRetriedReminders, date: todayIst },
      });
    }
  }

  // =========================================================================
  // LAYER B: 6 EXECUTIVE SCENARIOS (QUEUED IN 5-MINUTE APPROVAL DESK)
  // =========================================================================

  // --- ADM-1: Doctor Leave / Schedule Exception Collisions ---
  const { data: activeExceptions } = await admin
    .from("schedule_exceptions")
    .select("id, resource_id, location_id, starts_at, ends_at, reason, resource:booking_resources(name)")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .gte("ends_at", nowIso)
    .limit(10);

  if (activeExceptions && activeExceptions.length > 0) {
    const { data: upcomingAppts } = await admin
      .from("appointments")
      .select("id, customer_name, customer_phone, resource_id, starts_at, status, care_communications_consent")
      .eq("organization_id", organizationId)
      .in("status", ["pending", "payment_pending", "confirmed"])
      .gte("starts_at", nowIso)
      .limit(200);

    const collidedPatients: Array<{
      appointment_id: string;
      patient_name: string;
      patient_phone: string | null;
      starts_at: string;
      reason: string;
      doctor_name: string;
      whatsapp_ready: boolean;
    }> = [];

    for (const exc of activeExceptions as any[]) {
      const excStart = new Date(exc.starts_at).getTime();
      const excEnd = new Date(exc.ends_at).getTime();
      const resObj = Array.isArray(exc.resource) ? exc.resource[0] : exc.resource;
      const docName = String(resObj?.name ?? "Attending Doctor");

      for (const appt of upcomingAppts ?? []) {
        if (exc.resource_id && appt.resource_id !== exc.resource_id) continue;
        const apptMs = new Date(appt.starts_at).getTime();
        if (apptMs >= excStart && apptMs <= excEnd) {
          collidedPatients.push({
            appointment_id: appt.id,
            patient_name: appt.customer_name,
            patient_phone: appt.customer_phone,
            starts_at: appt.starts_at,
            reason: exc.reason || "Doctor schedule adjustment",
            doctor_name: docName,
            whatsapp_ready: Boolean(appt.customer_phone && appt.care_communications_consent !== false),
          });
        }
      }
    }

    if (collidedPatients.length > 0) {
      const waReady = collidedPatients.filter((p) => p.whatsapp_ready).length;
      const res = await upsertDedupedAgentDraft(admin, {
        organizationId,
        agentRole: "admin_agent",
        contextSource: `schedule_collision:${todayIst}`,
        proposedAction: "admin_collision_reschedule",
        dedupeKey: `adm_collision_${todayIst}`,
        draftPayload: {
          text: `${collidedPatients.length} booked patient(s) overlap with an active doctor block (${waReady} WhatsApp-ready, ${collidedPatients.length - waReady} need phone callback). Approve to dispatch reschedule notices & update booking link.`,
          booking_url: bookingUrl,
          clinic_name: clinicName,
          affected_patients: collidedPatients.slice(0, 50),
        },
        impactSummary: {
          count: collidedPatients.length,
          category: "admin",
          headline: `${collidedPatients.length} patients collide with doctor block`,
          templateName: "omnirelay_emergency_notice",
          highlights: collidedPatients.slice(0, 3).map((p) => `${p.patient_name} (${formatIstShort(p.starts_at)})`),
        },
      });
      if (res.action === "created") {
        draftsQueued++;
        scenarios.push("ADM-1");
      }
    }
  }

  // --- ADM-2: Same-Day High No-Show Risk (pending / payment_pending within 6h) ---
  const { data: riskySlots } = await admin
    .from("appointments")
    .select("id, customer_name, customer_phone, starts_at, status, resource:booking_resources(name), service:organization_services(price_paise)")
    .eq("organization_id", organizationId)
    .in("status", ["pending", "payment_pending"])
    .gte("starts_at", nowIso)
    .lte("starts_at", sixHoursAheadIso)
    .limit(50);

  if (riskySlots && riskySlots.length > 0) {
    const revenueAtRiskInr = riskySlots.reduce((sum, a: any) => {
      const svc = Array.isArray(a.service) ? a.service[0] : a.service;
      return sum + Math.round(Number(svc?.price_paise ?? 80000) / 100);
    }, 0);

    const recipients = riskySlots
      .filter((r) => Boolean(r.customer_phone))
      .map((r: any) => {
        const doc = Array.isArray(r.resource) ? r.resource[0] : r.resource;
        return {
          appointment_id: r.id,
          patient_name: r.customer_name,
          patient_phone: r.customer_phone,
          starts_at: r.starts_at,
          status: r.status,
          doctor_name: String(doc?.name ?? "Clinic Doctor"),
        };
      });

    if (recipients.length > 0) {
      const res = await upsertDedupedAgentDraft(admin, {
        organizationId,
        agentRole: "admin_agent",
        contextSource: `same_day_nudge:${todayIst}`,
        proposedAction: "admin_same_day_nudge",
        dedupeKey: `adm_same_day_nudge_${todayIst}`,
        draftPayload: {
          text: `${recipients.length} same-day appointment(s) within 6 hours are still unconfirmed/unpaid (₹${revenueAtRiskInr.toLocaleString("en-IN")} at risk). Approve to fire instant confirmation nudges.`,
          booking_url: bookingUrl,
          clinic_name: clinicName,
          recipients,
        },
        impactSummary: {
          count: recipients.length,
          revenueAtRiskInr,
          category: "admin",
          headline: `${recipients.length} unconfirmed today slots (₹${revenueAtRiskInr.toLocaleString("en-IN")} risk)`,
          templateName: "omnirelay_appointment_reminder",
          highlights: recipients.slice(0, 3).map((r) => `${r.patient_name} · ${formatIstShort(r.starts_at)}`),
        },
      });
      if (res.action === "created") {
        draftsQueued++;
        scenarios.push("ADM-2");
      }
    }
  }

  // --- ADM-3: Unbooked Voice Drop-Offs & AI-Paused WhatsApp Handoffs (Last 24h) ---
  const [{ data: recentCalls }, { data: pausedChats }, { data: recentApptPhones }] = await Promise.all([
    admin
      .from("voice_call_logs")
      .select("id, contact_phone, outcome, summary, created_at")
      .eq("org_id", organizationId)
      .eq("direction", "inbound")
      .gte("created_at", yesterdayIso)
      .limit(40),
    admin
      .from("conversations")
      .select("id, contact_address, name, paused_at")
      .eq("organization_id", organizationId)
      .eq("service", "whatsapp")
      .eq("ai_paused", true)
      .lt("updated_at", twoHoursAgoIso)
      .gte("updated_at", yesterdayIso)
      .limit(25),
    admin
      .from("appointments")
      .select("customer_phone")
      .eq("organization_id", organizationId)
      .gte("created_at", yesterdayIso),
  ]);

  const bookedDigits = new Set(
    (recentApptPhones ?? [])
      .map((a) => String(a.customer_phone ?? "").replace(/\D/g, "").slice(-10))
      .filter((d) => d.length >= 10)
  );

  const droppedLeadsMap = new Map<string, { phone: string; name: string; channel: string }>();
  for (const call of recentCalls ?? []) {
    const digits = String(call.contact_phone ?? "").replace(/\D/g, "").slice(-10);
    if (!digits || bookedDigits.has(digits)) continue;
    if (["booked", "appointment_booked", "completed_booking"].includes(String(call.outcome ?? "").toLowerCase())) {
      continue;
    }
    if (!droppedLeadsMap.has(digits)) {
      const isPreConnect =
        String(call.outcome) === "missed_pre_connect" ||
        String(call.summary ?? "").includes("[missed_pre_connect]");
      droppedLeadsMap.set(digits, {
        phone: String(call.contact_phone),
        name: "Caller",
        channel: isPreConnect ? "Missed Ring (Pre-Connect)" : "Voice AI Drop-Off",
      });
    }
  }
  for (const chat of pausedChats ?? []) {
    const digits = String(chat.contact_address ?? "").replace(/\D/g, "").slice(-10);
    if (!digits || bookedDigits.has(digits)) continue;
    if (!droppedLeadsMap.has(digits)) {
      droppedLeadsMap.set(digits, {
        phone: String(chat.contact_address),
        name: String(chat.name || "Patient"),
        channel: "WhatsApp Handoff (Paused)",
      });
    }
  }

  const droppedLeads = Array.from(droppedLeadsMap.values());
  if (droppedLeads.length > 0) {
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "admin_agent",
      contextSource: `inquiry_recovery:${todayIst}`,
      proposedAction: "admin_unbooked_inquiry_recovery",
      dedupeKey: `adm_inquiry_recovery_${todayIst}`,
      draftPayload: {
        text: `${droppedLeads.length} unbooked inquiry lead(s) detected over the last 24h (dropped calls + paused WhatsApp handoffs). Approve to send quick self-booking link via omnirelay_booking_resume.`,
        booking_url: bookingUrl,
        clinic_name: clinicName,
        leads: droppedLeads.slice(0, 30),
      },
      impactSummary: {
        count: droppedLeads.length,
        category: "admin",
        headline: `${droppedLeads.length} dropped calls / paused chats to recover`,
        templateName: "omnirelay_booking_resume",
        highlights: droppedLeads.slice(0, 3).map((l) => `${l.name} (${l.channel})`),
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("ADM-3");
    }
  }

  // --- ADM-4: Cancelled Slot -> Waitlist Recovery ---
  const [{ data: waitingList }, { data: recentCancels }] = await Promise.all([
    admin
      .from("appointment_waitlist")
      .select("id, patient_name, patient_phone, resource_id, service_id, preferred_date")
      .eq("organization_id", organizationId)
      .eq("status", "waiting")
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(20),
    admin
      .from("appointments")
      .select("id, resource_id, service_id, starts_at, ends_at, resource:booking_resources(name)")
      .eq("organization_id", organizationId)
      .eq("status", "cancelled")
      .gte("starts_at", nowIso)
      .limit(20),
  ]);

  if (waitingList?.length && recentCancels?.length) {
    const matches: Array<{
      waitlist_id: string;
      patient_name: string;
      patient_phone: string;
      slot_starts_at: string;
      doctor_name: string;
    }> = [];

    for (const cancelAppt of recentCancels as any[]) {
      const candidate = waitingList.find(
        (w) =>
          w.patient_phone &&
          (!w.resource_id || w.resource_id === cancelAppt.resource_id) &&
          (!w.preferred_date || w.preferred_date === String(cancelAppt.starts_at).slice(0, 10))
      );
      if (candidate) {
        const doc = Array.isArray(cancelAppt.resource) ? cancelAppt.resource[0] : cancelAppt.resource;
        matches.push({
          waitlist_id: candidate.id,
          patient_name: candidate.patient_name,
          patient_phone: candidate.patient_phone,
          slot_starts_at: cancelAppt.starts_at,
          doctor_name: String(doc?.name ?? "Doctor"),
        });
      }
    }

    if (matches.length > 0) {
      const res = await upsertDedupedAgentDraft(admin, {
        organizationId,
        agentRole: "admin_agent",
        contextSource: `waitlist_fill:${todayIst}`,
        proposedAction: "admin_waitlist_fill",
        dedupeKey: `adm_waitlist_fill_${todayIst}`,
        draftPayload: {
          text: `${matches.length} newly opened slot(s) match active waitlist patients. Approve to send priority slot offer via WhatsApp.`,
          booking_url: bookingUrl,
          clinic_name: clinicName,
          matches,
        },
        impactSummary: {
          count: matches.length,
          category: "admin",
          headline: `${matches.length} waitlist patient(s) matched to cancelled slots`,
          templateName: "omnirelay_express_followup_reminder",
          highlights: matches.slice(0, 3).map((m) => `${m.patient_name} -> ${m.doctor_name} (${formatIstShort(m.slot_starts_at)})`),
        },
      });
      if (res.action === "created") {
        draftsQueued++;
        scenarios.push("ADM-4");
      }
    }
  }

  // --- ADM-5: Clinical Backlog (Unreviewed Reports > 24h, Overdue Tasks, Due Vaccines) ---
  const [{ count: unreviewedCount }, { count: criticalUnreviewed }, { count: overdueTasksCount }, { data: dueVaccines }] =
    await Promise.all([
      admin
        .from("patient_documents")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .is("reviewed_at", null)
        .lt("created_at", yesterdayIso),
      admin
        .from("patient_documents")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .is("reviewed_at", null)
        .gt("abnormal_count", 0),
      admin
        .from("patient_care_tasks")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .in("status", ["open", "in_progress"])
        .lt("due_at", nowIso),
      admin
        .from("patient_followups")
        .select("id, patient_name, patient_phone, doctor_name, vaccine_name, due_at")
        .eq("organization_id", organizationId)
        .eq("followup_type", "vaccination")
        .eq("status", "pending")
        .lte("due_at", sevenDaysAheadIso)
        .is("last_notified_at", null)
        .limit(25),
    ]);

  const totalClinicalItems =
    (unreviewedCount ?? 0) + (overdueTasksCount ?? 0) + (dueVaccines?.length ?? 0);

  if (totalClinicalItems > 0) {
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "admin_agent",
      contextSource: `clinical_backlog:${todayIst}`,
      proposedAction: "admin_clinical_backlog",
      dedupeKey: `adm_clinical_backlog_${todayIst}`,
      draftPayload: {
        text: `Backlog audit: ${unreviewedCount ?? 0} unreviewed report(s) >24h (${criticalUnreviewed ?? 0} with abnormal lab markers), ${overdueTasksCount ?? 0} overdue care task(s), and ${dueVaccines?.length ?? 0} due vaccine reminder(s) waiting release.`,
        unreviewed_count: unreviewedCount ?? 0,
        critical_unreviewed: criticalUnreviewed ?? 0,
        overdue_tasks: overdueTasksCount ?? 0,
        due_vaccines: dueVaccines ?? [],
        booking_url: bookingUrl,
        clinic_name: clinicName,
      },
      impactSummary: {
        count: totalClinicalItems,
        category: "admin",
        headline: `${unreviewedCount ?? 0} stale reports · ${overdueTasksCount ?? 0} overdue tasks · ${dueVaccines?.length ?? 0} due vaccines`,
        templateName: "omnirelay_express_followup_reminder",
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("ADM-5");
    }
  }

  // --- ADM-6: Channel, Meta Template & Wallet Guard ---
  const [{ data: waConn }, { data: templates }, { data: wallet }] = await Promise.all([
    admin
      .from("channel_connections")
      .select("status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .maybeSingle(),
    admin
      .from("channel_message_templates")
      .select("event_type, status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp"),
    admin
      .schema("billing")
      .from("tenant_wallets")
      .select("balance_paise, warning_threshold_paise")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const infraAlerts: string[] = [];
  if (waConn && waConn.status !== "live") {
    infraAlerts.push(`WhatsApp channel mode is '${waConn.status}' (not live).`);
  }
  const approvedSet = new Set((templates ?? []).filter((t) => t.status === "approved").map((t) => t.event_type));
  const missingTemplates = ["confirmation", "reminder_24h", "follow_up", "emergency_notice"].filter(
    (t) => !approvedSet.has(t)
  );
  if (missingTemplates.length > 0) {
    infraAlerts.push(`${missingTemplates.length} core WhatsApp template(s) not approved (${missingTemplates.join(", ")}).`);
  }
  const walletBalance = Number(wallet?.balance_paise ?? 0);
  const walletThreshold = Number(wallet?.warning_threshold_paise ?? 50000);
  if (wallet && walletBalance < walletThreshold) {
    infraAlerts.push(
      `Wallet balance ₹${(walletBalance / 100).toFixed(0)} is below alert threshold ₹${(walletThreshold / 100).toFixed(0)}.`
    );
  }

  if (infraAlerts.length > 0) {
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "admin_agent",
      contextSource: `infra_guard:${todayIst}`,
      proposedAction: "admin_channel_wallet_guard",
      dedupeKey: `adm_infra_guard_${todayIst}`,
      draftPayload: {
        text: `Infrastructure & Balance Guard flagged ${infraAlerts.length} issue(s): ${infraAlerts.join(" ")}`,
        alerts: infraAlerts,
        missing_templates: missingTemplates,
        wallet_balance_paise: walletBalance,
      },
      impactSummary: {
        count: infraAlerts.length,
        category: "admin",
        headline: `${infraAlerts.length} channel / template / wallet alert(s)`,
        highlights: infraAlerts,
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("ADM-6");
    }
  }

  await admin
    .from("organizations")
    .update({ last_admin_scan_at: nowIso })
    .eq("id", organizationId);

  // =========================================================================
  // OPTIONAL 08:00 AM OWNER MORNING WHATSAPP BRIEF
  // =========================================================================
  let morningBriefSent = false;
  if (opts.sendMorningBrief && org?.morning_brief_enabled !== false) {
    const extraObj = (org?.extra as Record<string, unknown> | null) ?? {};
    const ownerPhone = String(org?.owner_whatsapp_phone || extraObj.phone || "").trim();
    if (ownerPhone) {
      const { count: todayVisitsCount } = await admin
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .in("status", ["pending", "payment_pending", "confirmed"])
        .gte("starts_at", `${todayIst}T00:00:00+05:30`)
        .lte("starts_at", `${todayIst}T23:59:59+05:30`);

      const { count: pendingApprovals } = await admin
        .from("ai_agent_drafts")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .eq("status", "pending_approval");

      const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
      const summaryLine = `${todayVisitsCount ?? 0} visits today, ${pendingApprovals ?? 0} Admin/Growth approvals waiting (approx 3 min). Review & approve: ${siteBase}/app/action-centre`;

      const briefRes = await sendApprovedWhatsAppTemplate({
        admin,
        organizationId,
        recipientPhone: ownerPhone,
        templateName: "omnirelay_care_update",
        bodyParams: ["Clinic Admin", clinicName, summaryLine],
        category: "utility",
      });
      morningBriefSent = briefRes.success;
    }
  }

  return {
    organizationId,
    silentRetriedReminders,
    draftsQueued,
    scenarios,
    morningBriefSent,
  };
}
