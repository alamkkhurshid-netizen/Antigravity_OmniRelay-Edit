import type { SupabaseClient } from "@supabase/supabase-js";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";
import { renderReviewRequestEmail, resolveEmailSender, sendEmail, type EmailVertical } from "@/lib/email";
import { buildTopicPromptedReviewMessage } from "@/lib/geo/zero-phi-reply";
import { buildReviewLandingUrl, generateReviewShortCode, resolveGoogleReviewUrl } from "./links";

export interface ReviewDispatchSummary {
  swept: number;
  enqueued: number;
  dispatched: number;
  skipped_cooldown: number;
  failed: number;
}

const IST_OFFSET_MS = 330 * 60 * 1000;

export function isWithinIstQuietHours(now = new Date()): boolean {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const hour = ist.getUTCHours();
  return hour >= 9 && hour < 20;
}

export function clampToIstQuietHours(targetMs: number): string {
  const ist = new Date(targetMs + IST_OFFSET_MS);
  const hour = ist.getUTCHours();
  if (hour < 9) {
    ist.setUTCHours(9, 0, 0, 0);
  } else if (hour >= 20) {
    ist.setUTCDate(ist.getUTCDate() + 1);
    ist.setUTCHours(9, 0, 0, 0);
  }
  return new Date(ist.getTime() - IST_OFFSET_MS).toISOString();
}

function normalizePhoneForMeta(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  if (clean.startsWith("91") && clean.length === 12) return clean;
  if (clean.length === 10) return `91${clean}`;
  return clean;
}

async function sendWhatsAppReviewMessage(params: {
  admin: SupabaseClient;
  organizationId: string;
  phone: string;
  customerName: string;
  orgName: string;
  landingUrl: string;
}): Promise<{ success: boolean; wamid?: string; error?: string }> {
  const to = normalizePhoneForMeta(params.phone);
  if (!to) return { success: false, error: "Invalid recipient phone" };

  const last10 = to.slice(-10);
  if (last10.length === 10) {
    const { data: optOut } = await params.admin
      .from("communication_opt_outs")
      .select("id")
      .eq("organization_id", params.organizationId)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care", "marketing"])
      .ilike("address", `%${last10}`)
      .limit(1)
      .maybeSingle();
    if (optOut?.id) {
      return { success: false, error: "Recipient opted out of WhatsApp messages" };
    }
  }

  const clinicCreds = await resolveClinicWhatsAppCredentials(params.admin, params.organizationId).catch(() => null);
  const phoneId = clinicCreds?.phoneNumberId;
  const token = clinicCreds?.accessToken;
  const graphVersion = clinicCreds?.graphVersion || "v21.0";
  if (!phoneId || !token) {
    return { success: false, error: "Clinic WhatsApp credentials not connected" };
  }

  const templateName = process.env.WHATSAPP_REVIEW_TEMPLATE_NAME || "omnirelay_care_update";
  const bodyParams = process.env.WHATSAPP_REVIEW_TEMPLATE_NAME
    ? [
        { type: "text", text: params.customerName || "Valued Guest" },
        { type: "text", text: params.orgName },
        { type: "text", text: params.landingUrl },
      ]
    : [
        { type: "text", text: params.customerName || "Valued Guest" },
        { type: "text", text: params.orgName },
        {
          type: "text",
          text: `Thank you for visiting ${params.orgName}. Share your quick experience here: ${params.landingUrl}`,
        },
      ];

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: "en" },
      components: [{ type: "body", parameters: bodyParams }],
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.messages?.[0]?.id) {
      return { success: true, wamid: data.messages[0].id };
    }
    return { success: false, error: JSON.stringify(data) };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

/**
 * Sweeps recently ended appointments at review-enabled locations and queues
 * post-visit review requests respecting each location's delay & cooldown.
 */
export async function sweepCompletedAppointmentsForReviews(
  admin: SupabaseClient,
  summary: ReviewDispatchSummary
): Promise<void> {
  const { data: enabledLocations } = await admin
    .from("business_locations")
    .select("id, organization_id, name, google_place_id, google_review_url, google_maps_url, review_delay_minutes, review_cooldown_days")
    .eq("review_automation_enabled", true)
    .eq("active", true);

  if (!enabledLocations?.length) return;

  const validLocations = enabledLocations.filter((loc) => Boolean(resolveGoogleReviewUrl(loc)));
  if (!validLocations.length) return;

  const locationMap = new Map(validLocations.map((l) => [l.id, l]));
  const locationIds = validLocations.map((l) => l.id);

  // Skip blind Day-0 review blasts for orgs using Maya Day+1 Sentiment-Gated Experience Protocol
  const orgIds = Array.from(new Set(validLocations.map((l) => String(l.organization_id))));
  const { data: day1Settings } = await admin
    .from("whatsapp_booking_settings")
    .select("organization_id, day1_experience_mode, skip_blind_day0_reviews")
    .in("organization_id", orgIds);
  const skippedDay0Orgs = new Set(
    (day1Settings ?? [])
      .filter((s: any) => s.skip_blind_day0_reviews !== false && s.day1_experience_mode !== "off")
      .map((s: any) => String(s.organization_id))
  );

  const now = Date.now();
  const windowStart = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const windowEnd = new Date(now).toISOString();

  const { data: recentAppts } = await admin
    .from("appointments")
    .select("id, organization_id, location_id, customer_name, customer_phone, customer_email, ends_at, status")
    .in("location_id", locationIds)
    .eq("status", "completed")
    .gte("ends_at", windowStart)
    .lte("ends_at", windowEnd)
    .limit(100);

  if (!recentAppts?.length) return;
  summary.swept += recentAppts.length;

  const apptIds = recentAppts.map((a) => a.id);
  const { data: existingRows } = await admin
    .from("review_requests")
    .select("appointment_id")
    .in("appointment_id", apptIds);

  const alreadyQueued = new Set((existingRows || []).map((r) => r.appointment_id));
  const reviewOrgAllowedCache = new Map<string, boolean>();

  for (const appt of recentAppts) {
    if (skippedDay0Orgs.has(String(appt.organization_id))) continue;
    if (alreadyQueued.has(appt.id)) continue;
    if (!appt.customer_phone && !appt.customer_email) continue;

    let orgAllowed = reviewOrgAllowedCache.get(appt.organization_id);
    if (orgAllowed === undefined) {
      const ent = await checkFeatureEntitlement(appt.organization_id, "google_reviews_enabled").catch(() => null);
      orgAllowed = Boolean(ent?.allowed);
      reviewOrgAllowedCache.set(appt.organization_id, orgAllowed);
    }
    if (!orgAllowed) continue;

    const loc = locationMap.get(appt.location_id);
    if (!loc) continue;

    // Enforce per-customer cooldown
    const cooldownDays = loc.review_cooldown_days ?? 90;
    const cooldownCutoff = new Date(now - cooldownDays * 24 * 60 * 60 * 1000).toISOString();
    if (appt.customer_phone) {
      const { data: recentSent } = await admin
        .from("review_requests")
        .select("id")
        .eq("organization_id", appt.organization_id)
        .eq("customer_phone", appt.customer_phone)
        .in("status", ["sent", "clicked", "feedback_submitted", "queued"])
        .gte("created_at", cooldownCutoff)
        .limit(1);
      if (recentSent?.length) {
        summary.skipped_cooldown++;
        continue;
      }
    }

    const delayMs = (loc.review_delay_minutes ?? 120) * 60 * 1000;
    const scheduledFor = clampToIstQuietHours(new Date(appt.ends_at).getTime() + delayMs);
    const channel =
      appt.customer_phone && appt.customer_email
        ? "whatsapp_and_email"
        : appt.customer_phone
          ? "whatsapp"
          : "email";

    const { error } = await admin.from("review_requests").insert({
      organization_id: appt.organization_id,
      location_id: appt.location_id,
      appointment_id: appt.id,
      customer_name: appt.customer_name || "",
      customer_phone: appt.customer_phone || null,
      customer_email: appt.customer_email || null,
      channel,
      status: "queued",
      short_code: generateReviewShortCode("rv"),
      scheduled_for: scheduledFor,
    });

    if (!error) summary.enqueued++;
  }
}

/**
 * Dispatches due review requests via WhatsApp and/or Email.
 * Scoped to organizationId when triggered by a tenant action, and gated to
 * 09:00-20:00 IST quiet hours for automated background sweeps.
 */
export async function dispatchDueReviewRequests(
  admin: SupabaseClient,
  summary: ReviewDispatchSummary,
  organizationId?: string
): Promise<void> {
  if (!organizationId && !isWithinIstQuietHours()) {
    return;
  }

  const nowIso = new Date().toISOString();
  let query = admin
    .from("review_requests")
    .select(`
      id, organization_id, location_id, customer_name, customer_phone, customer_email, channel, short_code,
      location:business_locations(name),
      organization:organizations(name, extra)
    `)
    .eq("status", "queued")
    .lte("scheduled_for", nowIso)
    .order("scheduled_for", { ascending: true })
    .limit(25);

  if (organizationId) {
    query = query.eq("organization_id", organizationId);
  }

  const { data: dueRequests, error: dueErr } = await query;
  if (dueErr) {
    console.error("[ReviewDispatcher] Failed loading due review_requests:", dueErr.message);
    return;
  }

  if (!dueRequests?.length) return;

  const dispatchAllowedCache = new Map<string, boolean>();

  for (const req of dueRequests) {
    let orgAllowed = dispatchAllowedCache.get(req.organization_id);
    if (orgAllowed === undefined) {
      const ent = await checkFeatureEntitlement(req.organization_id, "google_reviews_enabled").catch(() => null);
      orgAllowed = Boolean(ent?.allowed);
      dispatchAllowedCache.set(req.organization_id, orgAllowed);
    }
    if (!orgAllowed) {
      await admin
        .from("review_requests")
        .update({ status: "failed", failure_reason: "Google Review automation requires Pro Growth Suite or GEO Add-On" })
        .eq("id", req.id);
      continue;
    }

    const org = (Array.isArray(req.organization) ? req.organization[0] : req.organization) as
      | { name?: string; extra?: Record<string, unknown> | null }
      | null;
    const loc = (Array.isArray(req.location) ? req.location[0] : req.location) as { name?: string } | null;

    const orgName = org?.name || "Our Clinic";
    const landingUrl = buildReviewLandingUrl(req.short_code);

    let anySuccess = false;
    const errors: string[] = [];

    if (req.customer_phone && (req.channel === "whatsapp" || req.channel === "whatsapp_and_email")) {
      const wa = await sendWhatsAppReviewMessage({
        admin,
        organizationId: req.organization_id,
        phone: req.customer_phone,
        customerName: req.customer_name,
        orgName,
        landingUrl,
      });
      if (wa.success) anySuccess = true;
      else if (wa.error) errors.push(`wa:${wa.error}`);
    }

    if (req.customer_email && (req.channel === "email" || req.channel === "whatsapp_and_email")) {
      const vertical = ((org?.extra?.vertical as EmailVertical | undefined) || "clinic");
      const rendered = renderReviewRequestEmail({
        vertical,
        orgName,
        locationName: loc?.name,
        customerName: req.customer_name,
        reviewLandingUrl: landingUrl,
      });
      const sender = resolveEmailSender({ orgName, orgExtra: org?.extra ?? null });
      const mail = await sendEmail({
        to: req.customer_email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        from: sender.from,
        replyTo: sender.replyTo,
        organizationId: req.organization_id,
        vertical,
        templateId: "review_request",
      });
      if (mail.success) anySuccess = true;
      else if (mail.error) errors.push(`email:${mail.error}`);
    }

    if (anySuccess) {
      await admin
        .from("review_requests")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          failure_reason: errors.length ? errors.join(" | ") : null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", req.id);
      summary.dispatched++;
    } else {
      await admin
        .from("review_requests")
        .update({
          status: "failed",
          failure_reason: errors.join(" | ") || "No valid delivery channel",
          updated_at: new Date().toISOString(),
        })
        .eq("id", req.id);
      summary.failed++;
    }
  }
}
