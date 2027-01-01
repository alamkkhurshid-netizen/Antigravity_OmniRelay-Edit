"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";
import { revalidatePath } from "next/cache";
import {
  formatIstShort,
  sendApprovedWhatsAppTemplate,
} from "@/lib/agents/draft-helpers";
import {
  createExecutionReceipt,
  formatReceiptSummary,
  loadOrgContactSuppression,
  recordFailure,
  recordSkip,
  type ExecutionReceipt,
} from "@/lib/agents/contact-guard";
import { validateZeroPhiReviewReply } from "@/lib/geo/zero-phi-reply";
import { dispatchPatientVaultWhatsapp } from "@/lib/patient/send-rx-whatsapp";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

async function recordTouchbaseSafe(
  admin: ReturnType<typeof createAdminClient>,
  row: {
    organization_id: string;
    patient_id: string | null;
    patient_phone: string;
    source_type: string;
    source_id: string;
    stage: string;
    draft_id: string;
    status: "sent" | "failed";
  }
) {
  await admin
    .from("patient_touchbase_logs")
    .delete()
    .eq("organization_id", row.organization_id)
    .eq("source_id", row.source_id)
    .eq("stage", row.stage)
    .eq("status", "failed");

  const { error } = await admin.from("patient_touchbase_logs").insert(row);
  if (error && !/duplicate|23505/i.test(error.message || "")) {
    console.warn("[TouchbaseLog] Insert warning:", error.message);
  }
}

async function sendWhatsAppMessage(orgId: string, recipientPhone: string, messageText: string) {
  try {
    const { canSendMessage } = await import("@/lib/billing/deduction-engine");
    const preflight = await canSendMessage(orgId, "utility");
    if (!preflight.allowed) {
      return { success: false, error: `Outbound blocked: Insufficient wallet balance (${preflight.reason})` };
    }
  } catch (err) {
    console.error("[Billing Preflight Check Error]:", err);
  }

  const supabase = await createClient();
  const { data: connection } = await supabase
    .from("channel_connections")
    .select("external_phone_number_id, status")
    .eq("organization_id", orgId)
    .eq("channel", "whatsapp")
    .in("status", ["live", "test"])
    .maybeSingle();

  if (!connection?.external_phone_number_id) {
    return { success: false, error: "WhatsApp credentials not configured" };
  }

  const adminClient = createAdminClient();
  const { data: addressRow } = await adminClient
    .from("organizations_addresses")
    .select("extra")
    .eq("organization_id", orgId)
    .eq("address", connection.external_phone_number_id)
    .eq("service", "whatsapp")
    .maybeSingle();

  const extra = addressRow?.extra as { access_token?: string } | null;
  const accessToken = extra?.access_token || process.env.META_SYSTEM_USER_ACCESS_TOKEN;

  if (!accessToken) {
    return { success: false, error: "WhatsApp credentials not configured" };
  }

  const response = await fetch(`https://graph.facebook.com/v21.0/${connection.external_phone_number_id}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipientPhone,
      type: "text",
      text: { body: messageText },
    }),
  });

  const result = await response.json();
  if (!response.ok) {
    return { success: false, error: result.error?.message || "Send failed" };
  }

  const metaMessageId = result.messages?.[0]?.id;
  if (metaMessageId) {
    try {
      const { recordAndDeduct } = await import("@/lib/billing/deduction-engine");
      await recordAndDeduct(orgId, metaMessageId, "utility");
    } catch (deductErr) {
      console.error("[Billing] Failed to record deduction:", deductErr);
    }
  }

  return { success: true, messageId: metaMessageId };
}

export async function resolveAgentDraft(
  draftId: string,
  action: "approve" | "reject" | "edit",
  feedback?: string
) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return { success: false, error: gate.error };
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  // Handle reject / edit immediately
  if (action === "reject" || action === "edit") {
    const { data: updatedDraft, error } = await admin
      .from("ai_agent_drafts")
      .update({
        status: "rejected",
        human_feedback: feedback || null,
        updated_at: nowIso,
      })
      .eq("id", draftId)
      .eq("organization_id", gate.organization.id)
      .eq("status", "pending_approval")
      .select("id, organization_id, context_source")
      .maybeSingle();

    if (error || !updatedDraft) {
      return { success: false, error: "Draft was already processed or not found." };
    }

    const hermesUrl = process.env.HERMES_AGENT_URL || null;
    const hermesSecret = process.env.HERMES_AGENT_SECRET || null;
    if (hermesUrl && hermesSecret) {
      const redactedFeedback = String(feedback || "").replace(/\+?\d[\d\s-]{8,14}\d/g, "[REDACTED_PHONE]");
      const aiMessage =
        action === "edit"
          ? `Revise non-PHI workflow draft structure. Feedback: "${redactedFeedback}".`
          : `Record draft rejection pattern (de-identified). Reason: "${redactedFeedback}".`;
      try {
        await fetch(hermesUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${hermesSecret}`,
          },
          body: JSON.stringify({
            user_id: gate.user.id,
            session_id: `${updatedDraft.organization_id}-${updatedDraft.context_source}`,
            message: aiMessage,
            context: {
              workspace_id: updatedDraft.organization_id,
              payload_type: updatedDraft.context_source,
            },
          }),
          signal: AbortSignal.timeout(5000),
        });
      } catch (err) {
        console.warn("[Hermes Feedback Error]:", err);
      }
    }

    revalidatePath("/app/action-centre");
    revalidatePath("/app/agents");
    return { success: true, message: action === "edit" ? "Revision requested." : "Draft rejected and recorded." };
  }

  // ATOMIC CLAIM LOCK: prevents double execution on concurrent clicks
  const { data: draft, error: claimError } = await admin
    .from("ai_agent_drafts")
    .update({
      status: "processing",
      approved_by: gate.user.id,
      human_feedback: feedback || null,
      updated_at: nowIso,
    })
    .eq("id", draftId)
    .eq("organization_id", gate.organization.id)
    .eq("status", "pending_approval")
    .select("*, organizations(is_demo, name)")
    .maybeSingle();

  if (claimError || !draft) {
    return { success: false, error: "This draft is already being executed or was resolved by a colleague." };
  }

  const orgRel = Array.isArray(draft.organizations) ? draft.organizations[0] : draft.organizations;
  const isDemo = Boolean(orgRel?.is_demo);
  const clinicName = String(draft.draft_payload?.clinic_name || orgRel?.name || "Synthycon Clinic");
  const payload = (draft.draft_payload ?? {}) as Record<string, any>;
  let summaryMessage = "Action approved and executed.";
  let executionReceipt: ExecutionReceipt | null = null;

  const rollbackDraft = async (errMsg: string) => {
    await admin
      .from("ai_agent_drafts")
      .update({ status: "pending_approval", updated_at: new Date().toISOString() })
      .eq("id", draft.id);
    return { success: false, error: errMsg };
  };

  if (isDemo) {
    await admin
      .from("ai_agent_drafts")
      .update({ status: "approved", executed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", draft.id);
    revalidatePath("/app/action-centre");
    revalidatePath("/app/agents");
    return { success: true, sandbox: true, message: "Sandbox execution simulated cleanly." };
  }

  try {
    // -----------------------------------------------------------------------
    // 1. SUPPORT LEAD WHATSAPP REPLY (24h Window Checked + Template Fallback)
    // -----------------------------------------------------------------------
    if (draft.proposed_action === "send_whatsapp_message") {
      const recipientPhone = String(payload?.recipient_phone || payload?.metadata?.customer_phone || "").trim();
      const messageText = String(payload?.text || "").trim();

      if (recipientPhone && messageText) {
        const lastDigits = recipientPhone.replace(/\D/g, "").slice(-10);
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const { data: recentInbound } = await admin
          .from("messages")
          .select("id")
          .eq("organization_id", draft.organization_id)
          .eq("direction", "incoming")
          .ilike("contact_address", `%${lastDigits}`)
          .gte("timestamp", twentyFourHoursAgo)
          .limit(1);

        if (recentInbound && recentInbound.length > 0) {
          const sendResult = await sendWhatsAppMessage(draft.organization_id, recipientPhone, messageText);
          if (!sendResult.success) return await rollbackDraft(`WhatsApp send failed: ${sendResult.error}`);
        } else {
          const tplResult = await sendApprovedWhatsAppTemplate({
            admin,
            organizationId: draft.organization_id,
            recipientPhone,
            templateName: "omnirelay_care_update",
            bodyParams: [String(payload?.patient_name || "Patient"), clinicName, messageText],
            category: "utility",
          });
          if (!tplResult.success) return await rollbackDraft(`Template fallback failed: ${tplResult.error}`);
        }
      }
    }

    // -----------------------------------------------------------------------
    // 2. GROWTH OFFICER / META CAMPAIGN PAUSE
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "pause_meta_campaign") {
      const campaignId = payload?.campaign_id;
      if (campaignId) {
        const { error: updateError } = await admin
          .from("marketing_campaigns")
          .update({ status: "paused" })
          .eq("id", campaignId)
          .eq("organization_id", draft.organization_id);
        if (updateError) return await rollbackDraft(`Failed to pause campaign: ${updateError.message}`);
        summaryMessage = "Low-ROAS campaign paused.";
      }
    }

    // -----------------------------------------------------------------------
    // 3. ADM-1: SCHEDULE COLLISION EMERGENCY RESCHEDULE (with reception fallback)
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "admin_collision_reschedule") {
      const list = Array.isArray(payload.affected_patients) ? payload.affected_patients : [];
      const suppression = await loadOrgContactSuppression(admin, draft.organization_id);
      const receipt = createExecutionReceipt();
      let callbackTasks = 0;

      for (const item of list) {
        if (item?.appointment_id) {
          const { data: liveAppt } = await admin
            .from("appointments")
            .select("status, patient_id")
            .eq("id", item.appointment_id)
            .eq("organization_id", draft.organization_id)
            .maybeSingle();
          if (!liveAppt || !["pending", "payment_pending", "confirmed"].includes(String(liveAppt.status))) {
            recordSkip(receipt, "appointment_resolved");
            continue;
          }
          if (!item.patient_id && liveAppt.patient_id) {
            item.patient_id = liveAppt.patient_id;
          }
        }

        const optedOutNow =
          Boolean(item?.patient_phone) &&
          suppression.isSuppressed(String(item.patient_phone), {
            skipBooked: true,
            skipAutoRecovered: true,
            skipBackfill: true,
          }) !== null;

        if (!item?.whatsapp_ready || !item?.patient_phone || optedOutNow) {
          const safeTitle = `Call to reschedule: ${String(item.patient_name || "Patient")}`.slice(0, 160);
          let createdCareTask = false;
          if (item?.patient_id) {
            const { error: taskErr } = await admin.from("patient_care_tasks").insert({
              organization_id: draft.organization_id,
              patient_id: item.patient_id,
              appointment_id: item.appointment_id || null,
              task_type: "call",
              title: safeTitle,
              details: `${item.doctor_name || "Doctor"} (${item.reason || "Schedule update"}) · ${formatIstShort(String(item.starts_at))} · Phone: ${item.patient_phone || "Missing"}`,
              priority: "high",
              status: "open",
              created_by: gate.user.id,
            });
            if (!taskErr) {
              createdCareTask = true;
              callbackTasks++;
            } else {
              console.warn("[ADM-1] patient_care_tasks insert error:", taskErr.message);
            }
          }
          if (!createdCareTask) {
            const { error: evErr } = await admin.from("operational_events").insert({
              organization_id: draft.organization_id,
              event_source: "admin_agent_callback",
              severity: "warning",
              error_code: "non_whatsapp_collision_callback",
              safe_message: `Call to reschedule ${String(item.patient_name || "Patient")} (${item.patient_phone || "no phone"}) for ${item.doctor_name || "Doctor"}.`.slice(0, 480),
              metadata: { appointment_id: item.appointment_id || null },
            });
            if (!evErr) callbackTasks++;
          }
          recordSkip(receipt, optedOutNow ? "opted_out_routed_to_callback" : "routed_to_reception_callback");
          continue;
        }

        receipt.attempted++;
        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: String(item.patient_phone),
          templateName: "omnirelay_emergency_notice",
          bodyParams: [
            String(item.patient_name || "Patient"),
            clinicName,
            `${item.doctor_name || "Doctor"} (${item.reason || "Schedule update"})`,
            formatIstShort(String(item.starts_at)),
          ],
          category: "utility",
        });
        if (r.success) receipt.sent++;
        else recordFailure(receipt, r.error);
      }

      if (receipt.attempted > 0 && receipt.sent === 0 && callbackTasks === 0) {
        return await rollbackDraft("No emergency WhatsApp notices could be delivered. Check WABA credentials/wallet.");
      }
      receipt.extra = { callback_tasks_created: callbackTasks };
      executionReceipt = receipt;
      summaryMessage = formatReceiptSummary(
        "Emergency reschedule",
        receipt,
        callbackTasks > 0 ? `${callbackTasks} non-WhatsApp patient(s) queued for reception callback.` : undefined
      );
    }

    // -----------------------------------------------------------------------
    // 4. ADM-2: SAME-DAY UNCONFIRMED / UNPAID SLOT NUDGE (live status re-check)
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "admin_same_day_nudge") {
      const list = Array.isArray(payload.recipients) ? payload.recipients : [];
      const receipt = createExecutionReceipt();
      for (const item of list) {
        if (!item?.patient_phone) {
          recordSkip(receipt, "missing_phone");
          continue;
        }
        if (item.appointment_id) {
          const { data: liveAppt } = await admin
            .from("appointments")
            .select("status")
            .eq("id", item.appointment_id)
            .eq("organization_id", draft.organization_id)
            .maybeSingle();
          if (!liveAppt || !["pending", "payment_pending"].includes(String(liveAppt.status))) {
            recordSkip(receipt, "already_confirmed_or_closed");
            continue;
          }
        }
        const dt = new Date(String(item.starts_at));
        const dateLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(dt);
        const timeLabel = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(dt);
        receipt.attempted++;
        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: String(item.patient_phone),
          templateName: "omnirelay_appointment_reminder",
          bodyParams: [
            String(item.patient_name || "Patient"),
            String(item.doctor_name || "Doctor"),
            dateLabel,
            timeLabel,
            clinicName,
            String(item.appointment_id || "OPD").slice(0, 8).toUpperCase(),
          ],
          category: "utility",
        });
        if (r.success) receipt.sent++;
        else recordFailure(receipt, r.error);
      }
      if (receipt.attempted > 0 && receipt.sent === 0) {
        return await rollbackDraft("Could not dispatch same-day confirmation nudges. Check WhatsApp credentials/wallet.");
      }
      executionReceipt = receipt;
      summaryMessage = formatReceiptSummary("Same-day nudges", receipt);
    }

    // -----------------------------------------------------------------------
    // 5. ADM-3 & GRW-2: BOOKING RESUME / MISSED VISIT WIN-BACK (suppression re-check)
    // -----------------------------------------------------------------------
    else if (
      draft.proposed_action === "admin_unbooked_inquiry_recovery" ||
      draft.proposed_action === "growth_missed_visit_winback"
    ) {
      const rawList =
        draft.proposed_action === "admin_unbooked_inquiry_recovery"
          ? payload.leads
          : payload.recipients;
      const list = Array.isArray(rawList) ? rawList : [];
      const suppression = await loadOrgContactSuppression(admin, draft.organization_id);
      const receipt = createExecutionReceipt();
      for (const item of list) {
        const phone = String(item?.phone || item?.patient_phone || "").trim();
        if (!phone) {
          recordSkip(receipt, "missing_phone");
          continue;
        }
        const reason = suppression.isSuppressed(phone, {
          skipAutoRecovered: draft.proposed_action !== "admin_unbooked_inquiry_recovery",
        });
        if (reason) {
          recordSkip(receipt, reason);
          continue;
        }
        receipt.attempted++;
        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: phone,
          templateName: "omnirelay_booking_resume",
          bodyParams: [String(item?.name || item?.patient_name || "Patient"), clinicName],
          category: "utility",
        });
        if (r.success) {
          receipt.sent++;
          if (draft.proposed_action === "growth_missed_visit_winback" && item?.source_id) {
            await recordTouchbaseSafe(admin, {
              organization_id: draft.organization_id,
              patient_id: item.patient_id || null,
              patient_phone: phone,
              source_type: "missed_visit",
              source_id: String(item.source_id),
              stage: "missed_winback",
              draft_id: draft.id,
              status: "sent",
            });
          }
        } else {
          recordFailure(receipt, r.error);
        }
      }
      if (receipt.attempted > 0 && receipt.sent === 0) {
        return await rollbackDraft("Failed to deliver booking-resume templates.");
      }
      executionReceipt = receipt;
      summaryMessage = formatReceiptSummary("Booking recovery", receipt);
    }

    // -----------------------------------------------------------------------
    // 6. ADM-4: WAITLIST SLOT OFFER (live empty-slot & waiting re-check)
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "admin_waitlist_fill") {
      const matches = Array.isArray(payload.matches) ? payload.matches : [];
      const bookingUrlStr = String(payload.booking_url || "");
      const bookingSlug = bookingUrlStr.includes("/book/")
        ? bookingUrlStr.split("/book/")[1]?.split(/[?#]/)[0]?.trim() || ""
        : "";
      const receipt = createExecutionReceipt();
      for (const m of matches) {
        if (!m?.patient_phone) {
          recordSkip(receipt, "missing_phone");
          continue;
        }
        if (m.waitlist_id) {
          const { data: liveWl } = await admin
            .from("appointment_waitlist")
            .select("status")
            .eq("id", m.waitlist_id)
            .maybeSingle();
          if (liveWl && liveWl.status !== "waiting") {
            recordSkip(receipt, "waitlist_already_handled");
            continue;
          }
        }
        if (m.resource_id && m.slot_starts_at) {
          const { data: taken } = await admin
            .from("appointments")
            .select("id")
            .eq("organization_id", draft.organization_id)
            .eq("resource_id", m.resource_id)
            .eq("starts_at", m.slot_starts_at)
            .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
            .limit(1)
            .maybeSingle();
          if (taken?.id) {
            recordSkip(receipt, "slot_already_rebooked");
            continue;
          }
        }
        const dueDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(String(m.slot_starts_at)));
        receipt.attempted++;
        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: String(m.patient_phone),
          templateName: "omnirelay_express_followup_reminder",
          bodyParams: [
            String(m.patient_name || "Patient"),
            clinicName,
            "Open waitlist slot",
            String(m.doctor_name || "Doctor"),
            dueDate,
          ],
          buttonUrlParam: bookingSlug || undefined,
          category: "utility",
        });
        if (r.success) {
          receipt.sent++;
          if (m.waitlist_id) {
            await admin
              .from("appointment_waitlist")
              .update({ status: "offered", offer_expires_at: new Date(Date.now() + 30 * 60000).toISOString() })
              .eq("id", m.waitlist_id);
          }
        } else {
          recordFailure(receipt, r.error);
        }
      }
      if (receipt.attempted > 0 && receipt.sent === 0) {
        return await rollbackDraft("Failed to deliver waitlist slot offers. Check WABA credentials/wallet.");
      }
      executionReceipt = receipt;
      summaryMessage = formatReceiptSummary("Waitlist offers", receipt);
    }

    // -----------------------------------------------------------------------
    // 7. ADM-5: CLINICAL BACKLOG (RELEASE DUE VACCINE RECALLS)
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "admin_clinical_backlog") {
      const dueVaccines = Array.isArray(payload.due_vaccines) ? payload.due_vaccines : [];
      const bookingUrl = String(payload.booking_url || "https://synthycon.com/patient");
      const receipt = createExecutionReceipt();
      for (const fu of dueVaccines) {
        if (!fu?.patient_phone) {
          recordSkip(receipt, "missing_phone");
          continue;
        }
        if (fu.id) {
          const { data: liveFu } = await admin
            .from("patient_followups")
            .select("last_notified_at, status")
            .eq("id", fu.id)
            .maybeSingle();
          if (liveFu && (liveFu.last_notified_at || liveFu.status !== "pending")) {
            recordSkip(receipt, "already_notified");
            continue;
          }
        }
        receipt.attempted++;
        const wa = await dispatchPatientVaultWhatsapp({
          admin,
          organizationId: draft.organization_id,
          organizationName: clinicName,
          patientName: fu.patient_name,
          rawPhone: String(fu.patient_phone),
          customMessage: `${clinicName} Care Reminder: ${fu.patient_name}'s ${fu.vaccine_name || "vaccination"} is due on ${String(fu.due_at).slice(0, 10)}. Book slot: ${bookingUrl}`,
        }).catch(() => null);

        if (wa?.deliveryStatus === "sent" || wa?.deliveryStatus === "queued") {
          receipt.sent++;
          await admin
            .from("patient_followups")
            .update({ last_notified_at: new Date().toISOString() })
            .eq("id", fu.id);
        } else {
          recordFailure(receipt, wa?.deliveryStatus || "whatsapp_failed");
        }
      }
      const unreviewed = Number(payload.unreviewed_count ?? 0);
      const overdueTasks = Number(payload.overdue_tasks ?? 0);
      receipt.extra = { reports_awaiting_doctor: unreviewed, overdue_tasks: overdueTasks };
      executionReceipt = receipt;
      summaryMessage = formatReceiptSummary(
        "Vaccine recalls",
        receipt,
        `Manual review still required: ${unreviewed} unreviewed report(s), ${overdueTasks} overdue care task(s).`
      );
    }

    // -----------------------------------------------------------------------
    // 7b. ADM-6: CHANNEL, TEMPLATE & WALLET GUARD ACKNOWLEDGMENT
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "admin_channel_wallet_guard") {
      const alerts = Array.isArray(payload.alerts) ? payload.alerts : [];
      await admin.from("operational_events").insert({
        organization_id: draft.organization_id,
        event_source: "admin_agent_infra_ack",
        severity: "warning",
        error_code: "infra_guard_acknowledged",
        safe_message: `Admin acknowledged ${alerts.length} infra/wallet alert(s): ${alerts.join(" ")}`.slice(0, 480),
        resolved_at: new Date().toISOString(),
        metadata: { draft_id: draft.id, missing_templates: payload.missing_templates ?? [] },
      });
      summaryMessage =
        "Alert acknowledged. Complete fixes in Integrations (/app/integrations) or Billing (/app/billing).";
    }

    // -----------------------------------------------------------------------
    // 8. GRW-1: POST-VISIT TOUCHBASE LADDER (DAY 14 / 30 / 90 / 180)
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "growth_post_visit_ladder") {
      const growthAccess = await canRunAgentForOrg(admin, draft.organization_id, "growth_officer_agent");
      if (!growthAccess.allowed) {
        return await rollbackDraft("Growth Officer Agent entitlement is inactive or paused.");
      }
      const cohorts = Array.isArray(payload.cohorts) ? payload.cohorts : [];
      const suppression = await loadOrgContactSuppression(admin, draft.organization_id);
      const bookingUrl = String(payload.booking_url || "https://synthycon.com/patient");
      let sent = 0;
      for (const c of cohorts) {
        if (!c?.patient_phone) continue;
        const last10 = String(c.patient_phone).replace(/\D/g, "").slice(-10);
        if (last10.length < 10 || suppression.optedOut.has(last10)) continue;
        const isMarketing = c.stage === "day_30" || c.stage === "day_180";
        const msgCopy =
          c.stage === "day_30"
            ? `Hope you are keeping well after visiting ${c.doctor_name}. Need a follow-up check or fresh appointment? Book in 10s: ${bookingUrl}`
            : c.stage === "day_90"
              ? `It has been ~90 days since your consultation with ${c.doctor_name}. Regular periodic checkups help keep care on track: ${bookingUrl}`
              : c.stage === "day_180"
                ? `Six-month wellness check from ${clinicName}: book a preventive checkup for yourself or your family anytime: ${bookingUrl}`
                : `Checking how you are recovering after visiting ${c.doctor_name}. Upload any test reports or book a quick review here: ${bookingUrl}`;

        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: String(c.patient_phone),
          templateName: isMarketing ? "omnirelay_patient_news" : "omnirelay_care_update",
          bodyParams: [String(c.patient_name || "Patient"), clinicName, msgCopy],
          category: isMarketing ? "marketing" : "utility",
        });

        await recordTouchbaseSafe(admin, {
          organization_id: draft.organization_id,
          patient_id: c.patient_id || null,
          patient_phone: String(c.patient_phone),
          source_type: "visit",
          source_id: String(c.source_id),
          stage: c.stage,
          draft_id: draft.id,
          status: r.success ? "sent" : "failed",
        });
        if (r.success) sent++;
      }
      if (cohorts.length > 0 && sent === 0) {
        return await rollbackDraft("No post-visit check-ins could be sent. Verify Marketing/Care Meta templates & wallet.");
      }
      summaryMessage = `Sent ${sent}/${cohorts.length} longitudinal post-visit check-in(s).`;
    }

    // -----------------------------------------------------------------------
    // 9. GRW-5 & GRW-6: REPEAT LAB RECALL & VITALS INACTIVITY NUDGE
    // -----------------------------------------------------------------------
    else if (
      draft.proposed_action === "growth_repeat_lab_recall" ||
      draft.proposed_action === "growth_vitals_inactivity"
    ) {
      const growthAccess = await canRunAgentForOrg(admin, draft.organization_id, "growth_officer_agent");
      if (!growthAccess.allowed) {
        return await rollbackDraft("Growth Officer Agent entitlement is inactive or paused.");
      }
      const recipients = Array.isArray(payload.recipients) ? payload.recipients : [];
      const suppression = await loadOrgContactSuppression(admin, draft.organization_id);
      const bookingUrl = String(payload.booking_url || "https://synthycon.com/patient");
      const isLab = draft.proposed_action === "growth_repeat_lab_recall";
      let sent = 0;

      for (const item of recipients) {
        if (!item?.patient_phone) continue;
        const last10 = String(item.patient_phone).replace(/\D/g, "").slice(-10);
        if (last10.length < 10 || suppression.optedOut.has(last10)) continue;
        const msg = isLab
          ? `It has been ~90 days since your ${item.report_title || "lab report"} was uploaded. Upload fresh tests or book a follow-up in Care Pass: ${bookingUrl}`
          : `Our clinic monitors your logged ${item.goal_title || "BP / Sugar / Weight"} trend before visits. Please update a quick reading in Care Pass: ${bookingUrl}`;

        const r = await sendApprovedWhatsAppTemplate({
          admin,
          organizationId: draft.organization_id,
          recipientPhone: String(item.patient_phone),
          templateName: "omnirelay_care_update",
          bodyParams: [String(item.patient_name || "Patient"), clinicName, msg],
          category: "utility",
        });

        await recordTouchbaseSafe(admin, {
          organization_id: draft.organization_id,
          patient_id: item.patient_id || null,
          patient_phone: String(item.patient_phone),
          source_type: isLab ? "lab" : "vitals",
          source_id: String(item.source_id),
          stage: isLab ? "lab_90" : "vitals_nudge",
          draft_id: draft.id,
          status: r.success ? "sent" : "failed",
        });
        if (r.success) sent++;
      }
      if (recipients.length > 0 && sent === 0) {
        return await rollbackDraft("Failed to deliver care reminders. Check WABA status.");
      }
      summaryMessage = `Sent ${sent} Care Pass tracking / repeat-lab prompt(s).`;
    }

    // -----------------------------------------------------------------------
    // 10. GRW-3: ZERO-PHI GOOGLE REVIEW REPLIES
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "growth_gbp_review_replies") {
      const geoEnt = await checkFeatureEntitlement(draft.organization_id, "geo_ai_growth").catch(() => null);
      if (!geoEnt?.allowed) {
        return await rollbackDraft("GEO & AI Growth entitlement is required to approve Google Business Profile review replies.");
      }
      const reviews = Array.isArray(payload.reviews) ? payload.reviews : [];
      const { data: gbpConns } = await admin
        .from("gbp_connections")
        .select("location_id, api_status, qpm_limit")
        .eq("organization_id", draft.organization_id);
      const apiReadyLocations = new Set(
        (gbpConns ?? [])
          .filter((c) => c.api_status === "connected" && Number(c.qpm_limit ?? 0) > 0)
          .map((c) => String(c.location_id))
      );

      let queuedCount = 0;
      let savedDraftCount = 0;
      for (const r of reviews) {
        if (!r?.review_id || !r?.reply_text) continue;
        const replyText = String(r.reply_text).trim().slice(0, 1500);
        const phiCheck = validateZeroPhiReviewReply(replyText);
        if (!phiCheck.safe) continue;

        const { data: revRow } = await admin
          .from("gbp_reviews")
          .select("id, location_id")
          .eq("id", r.review_id)
          .eq("organization_id", draft.organization_id)
          .maybeSingle();
        if (!revRow) continue;

        const apiReady = apiReadyLocations.has(String(revRow.location_id));
        const { error: revErr } = await admin
          .from("gbp_reviews")
          .update({
            reply_text: replyText,
            reply_state: apiReady ? "PENDING" : "DRAFT",
            phi_guard_passed: true,
            policy_violation_reason: apiReady
              ? null
              : "Approved in Action Centre: awaiting Google GBP API QPM approval & OAuth connection.",
            updated_at: new Date().toISOString(),
          })
          .eq("id", revRow.id)
          .eq("organization_id", draft.organization_id);
        if (!revErr) {
          if (apiReady) queuedCount++;
          else savedDraftCount++;
        }
      }
      summaryMessage =
        queuedCount > 0
          ? `Approved & queued ${queuedCount} Zero-PHI Google review reply(ies) for GBP API sync${savedDraftCount > 0 ? ` (${savedDraftCount} saved as draft awaiting GBP OAuth)` : ""}.`
          : `Approved & saved ${savedDraftCount} Zero-PHI reply draft(s); connect Google Business Profile OAuth in Reviews & GEO to publish.`;
    }

    // -----------------------------------------------------------------------
    // 11. GRW-4: GEO VISIBILITY GBP POST SCHEDULE
    // -----------------------------------------------------------------------
    else if (draft.proposed_action === "growth_geo_visibility_post") {
      const geoEnt = await checkFeatureEntitlement(draft.organization_id, "geo_ai_growth").catch(() => null);
      if (!geoEnt?.allowed) {
        return await rollbackDraft("GEO & AI Growth entitlement is required to schedule Google Business Profile posts.");
      }
      const { data: loc } = await admin
        .from("business_locations")
        .select("id")
        .eq("organization_id", draft.organization_id)
        .eq("active", true)
        .limit(1)
        .maybeSingle();

      if (!loc?.id || !payload.post_summary) {
        return await rollbackDraft("No active clinic location or post summary available to schedule GBP post.");
      }
      const { error: postErr } = await admin.from("gbp_local_posts").insert({
        organization_id: draft.organization_id,
        location_id: loc.id,
        topic_type: "STANDARD",
        summary: String(payload.post_summary),
        call_to_action_type: "BOOK",
        call_to_action_url: String(payload.cta_url || "https://synthycon.com"),
        scheduled_for: new Date().toISOString(),
        status: "scheduled",
        created_by: gate.user.id,
      });
      if (postErr) {
        return await rollbackDraft(`Could not schedule GBP post: ${postErr.message}`);
      }
      summaryMessage = "Scheduled Google Business Profile visibility update post.";
    }

    // Log partial failures explicitly to operational_events
    if (executionReceipt && executionReceipt.failed > 0) {
      await admin.from("operational_events").insert({
        organization_id: draft.organization_id,
        event_source: "admin_agent_execution",
        severity: "warning",
        error_code: `${draft.proposed_action}_partial_failure`,
        safe_message: `${draft.proposed_action}: ${executionReceipt.sent} sent, ${executionReceipt.skipped} skipped, ${executionReceipt.failed} failed.`,
        metadata: {
          draft_id: draft.id,
          receipt: executionReceipt,
        },
      });
    }

    // Mark draft approved & executed cleanly (persisting execution_receipt inside draft_payload)
    await admin
      .from("ai_agent_drafts")
      .update({
        status: "approved",
        ...(executionReceipt
          ? { draft_payload: { ...payload, execution_receipt: executionReceipt } }
          : {}),
        executed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", draft.id);

    revalidatePath("/app/action-centre");
    revalidatePath("/app/agents");
    revalidatePath("/app/reviews");
    return { success: true, message: summaryMessage, receipt: executionReceipt };
  } catch (execErr) {
    console.error("[resolveAgentDraft Execution Error]:", execErr);
    return await rollbackDraft(execErr instanceof Error ? execErr.message : "Execution error");
  }
}

export async function resolveEmergencyContact(recipientId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("campaign_recipients")
    .update({
      status: "delivered",
      failure_reason: "Resolved manually by clinic staff",
      delivered_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", recipientId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/app/action-centre");
  return { success: true };
}

export async function resolveDisruption(disruptionId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("schedule_exceptions")
    .update({
      status: "cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", disruptionId);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidatePath("/app/action-centre");
  revalidatePath("/app/appointments");
  return { success: true };
}
