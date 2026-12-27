import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { isWithinTraiCallingHours } from "@/lib/encounters/followup-voice-cron";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";
import { resolveGoogleReviewUrl } from "@/lib/reviews/links";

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

function normalizePhoneDigits(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return d;
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(auth, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  // Target yesterday's completed consultations (18h to 42h ago)
  const fromIso = new Date(now.getTime() - 42 * 3600_000).toISOString();
  const toIso = new Date(now.getTime() - 18 * 3600_000).toISOString();
  const traiOk = isWithinTraiCallingHours(now);
  const voiceUrl = (process.env.VOICE_ENGINE_URL || "https://130.210.29.75.sslip.io").replace(/\/$/, "");
  const voiceKey = getVoiceEngineKey();
  const fallbackCallerId = (process.env.DEFAULT_OUTBOUND_CALLER_ID || process.env.EXOTEL_CALLER_ID || "").trim();

  const { data: completedAppts, error: apptErr } = await admin
    .from("appointments")
    .select(
      "id, organization_id, patient_id, resource_id, location_id, customer_name, customer_phone, starts_at, care_communications_consent, metadata, resource:booking_resources(name), location:business_locations(name, google_place_id, google_review_url, google_maps_url, review_cooldown_days), organization:organizations(name)"
    )
    .eq("status", "completed")
    .eq("care_communications_consent", true)
    .gte("starts_at", fromIso)
    .lte("starts_at", toIso)
    .limit(100);

  if (apptErr) {
    return NextResponse.json({ ok: false, error: apptErr.message }, { status: 500 });
  }

  let voiceDialed = 0;
  let whatsappFallbackSent = 0;
  let mergedWithMom = 0;
  let skipped = 0;

  for (const rawAppt of (completedAppts ?? []) as Array<Record<string, any>>) {
    const orgId = String(rawAppt.organization_id);
    const apptId = String(rawAppt.id);
    const phoneDigits = normalizePhoneDigits(String(rawAppt.customer_phone || ""));
    if (phoneDigits.length < 11) {
      skipped++;
      continue;
    }

    // Deduplicate against already captured Day+1 feedback or active check-in dispatch
    const meta = (rawAppt.metadata || {}) as Record<string, unknown>;
    if (meta.day1_experience_touched) {
      skipped++;
      continue;
    }
    const { data: existingFeedback } = await admin
      .from("patient_feedback")
      .select("id")
      .eq("organization_id", orgId)
      .eq("appointment_id", apptId)
      .limit(1)
      .maybeSingle();
    if (existingFeedback) {
      skipped++;
      continue;
    }

    // Check clinic Day+1 Experience setting
    const { data: waSettings } = await admin
      .from("whatsapp_booking_settings")
      .select("day1_experience_mode")
      .eq("organization_id", orgId)
      .maybeSingle();
    const mode = String(waSettings?.day1_experience_mode || "voice_with_wa_fallback");
    if (mode === "off") {
      skipped++;
      continue;
    }

    // Check if MoM clinical follow-up call is due in the next 24h -> merge instead of double-dialing
    if (rawAppt.patient_id) {
      const next24h = new Date(now.getTime() + 24 * 3600_000).toISOString();
      const { data: dueMom } = await admin
        .from("patient_followups")
        .select("id")
        .eq("organization_id", orgId)
        .eq("patient_id", rawAppt.patient_id)
        .eq("ai_call_enabled", true)
        .in("status", ["pending", "notified"])
        .lte("due_at", next24h)
        .limit(1)
        .maybeSingle();
      if (dueMom) {
        mergedWithMom++;
        await admin
          .from("appointments")
          .update({
            metadata: {
              ...meta,
              day1_experience_touched: true,
              day1_experience_channel: "merged_with_mom",
              day1_experience_at: now.toISOString(),
            },
          })
          .eq("id", apptId)
          .eq("organization_id", orgId);
        continue;
      }
    }

    // Atomically claim Day+1 slot before outbound I/O so overlapping runs cannot double-dial
    const { data: claimedAppt } = await admin
      .from("appointments")
      .update({
        metadata: {
          ...meta,
          day1_experience_touched: true,
          day1_experience_at: now.toISOString(),
        },
      })
      .eq("id", apptId)
      .eq("organization_id", orgId)
      .is("metadata->>day1_experience_touched", null)
      .select("id")
      .maybeSingle();
    if (!claimedAppt) {
      skipped++;
      continue;
    }

    // Conditional Care Pass check: only nudge install if patient hasn't opened their portal link yet
    const { data: portalRow } = rawAppt.patient_id
      ? await admin
          .schema("private")
          .from("patient_portal_sessions")
          .select("last_accessed_at, pwa_installed_at")
          .eq("organization_id", orgId)
          .eq("patient_id", rawAppt.patient_id)
          .not("last_accessed_at", "is", null)
          .limit(1)
          .maybeSingle()
      : { data: null };
    const care_pass_opened = Boolean(portalRow?.last_accessed_at || portalRow?.pwa_installed_at);

    const locObj = Array.isArray(rawAppt.location) ? rawAppt.location[0] : rawAppt.location;
    const docObj = Array.isArray(rawAppt.resource) ? rawAppt.resource[0] : rawAppt.resource;
    const orgObj = Array.isArray(rawAppt.organization) ? rawAppt.organization[0] : rawAppt.organization;
    const docName = String(docObj?.name || "Clinic Doctor");
    const clinicName = String(orgObj?.name || "Synthycon Clinic");
    const cooldownDays = Number(locObj?.review_cooldown_days ?? 60);
    const cutoffIso = new Date(now.getTime() - cooldownDays * 86400_000).toISOString();
    const { data: recentReview } = await admin
      .from("review_requests")
      .select("id")
      .eq("organization_id", orgId)
      .eq("customer_phone", phoneDigits)
      .gte("sent_at", cutoffIso)
      .limit(1)
      .maybeSingle();
    const reviewUrl = locObj ? resolveGoogleReviewUrl(locObj) : null;
    const reviewCooldownEligible = Boolean(reviewUrl) && !recentReview;

    // 1. Primary: Maya Day+1 Voice Call if mode allows, within TRAI hours, and quota/wallet active
    let dispatchedViaVoice = false;
    if (mode === "voice_with_wa_fallback" && traiOk && voiceKey) {
      const quota = await getVoiceQuotaStatus(orgId).catch(() => null);
      const hasCapacity = Boolean(
        quota && quota.allowed && (quota.remainingIncludedMinutes > 1 || quota.walletBalancePaise >= 600)
      );
      if (hasCapacity) {
        try {
          const dialRes = await fetch(`${voiceUrl}/api/voice/dial`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": voiceKey,
              Authorization: `Bearer ${voiceKey}`,
            },
            body: JSON.stringify({
              to_phone: `+${phoneDigits}`,
              patient_name: rawAppt.customer_name || "Patient",
              doctor_name: docName,
              appointment_time: "Yesterday's visit",
              appointment_id: apptId,
              caller_id: fallbackCallerId,
              campaign_type: "day1_experience",
              tenant_id: orgId,
              custom_context: {
                care_pass_opened,
                doctor_id: rawAppt.resource_id,
                google_review_url: reviewUrl || "",
                review_cooldown_eligible: reviewCooldownEligible,
              },
            }),
            signal: AbortSignal.timeout(10_000),
          });
          if (dialRes.ok) {
            dispatchedViaVoice = true;
            voiceDialed++;
          }
        } catch {
          dispatchedViaVoice = false;
        }
      }
    }

    // 2. Automatic 100%-Reach Guarantee Track: Interactive WhatsApp Check-In if voice disabled or capped
    if (!dispatchedViaVoice) {
      const creds = await resolveClinicWhatsAppCredentials(admin, orgId).catch(() => null);
      if (creds?.phoneNumberId && creds?.accessToken) {
        const waRes = await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${creds.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: phoneDigits,
            type: "template",
            template: {
              name: "omnirelay_day1_experience_check",
              language: { code: "en" },
              components: [
                {
                  type: "body",
                  parameters: [
                    { type: "text", text: rawAppt.customer_name || "Patient" },
                    { type: "text", text: docName.replace(/^Dr\.?\s+/i, "") },
                    { type: "text", text: clinicName },
                  ],
                },
              ],
            },
          }),
        }).catch(() => null);
        if (waRes?.ok) {
          whatsappFallbackSent++;
        } else {
          skipped++;
          continue;
        }
      } else {
        skipped++;
        continue;
      }
    }

    await admin
      .from("appointments")
      .update({
        metadata: {
          ...meta,
          day1_experience_touched: true,
          day1_experience_channel: dispatchedViaVoice ? "voice" : "whatsapp",
          day1_experience_at: now.toISOString(),
        },
      })
      .eq("id", apptId)
      .eq("organization_id", orgId);
  }

  return NextResponse.json({
    ok: true,
    matched: (completedAppts ?? []).length,
    voiceDialed,
    whatsappFallbackSent,
    mergedWithMom,
    skipped,
  });
}
