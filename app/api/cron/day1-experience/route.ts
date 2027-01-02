import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVoiceEngineUrl } from "@/lib/voice/config";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { isWithinTraiCallingHours } from "@/lib/encounters/followup-voice-cron";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";
import { resolveGoogleReviewUrl } from "@/lib/reviews/links";
import {
  isValidMetaPhoneNumberId,
  normalizeGraphVersion,
  sanitizeTemplateParamStrict,
  verifyTemplateForProtocol,
} from "@/lib/assurance/protocol-guard";
import { normalizeSafePhoneVariants } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 100;
const MAX_SCAN_PER_RUN = 500;
const MAX_DAY1_ATTEMPTS = 3;
const RETRY_COOLDOWN_MS = 60 * 60_000;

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
  const voiceUrl = getVoiceEngineUrl();
  const voiceKey = getVoiceEngineKey();
  const fallbackCallerId = (process.env.DEFAULT_OUTBOUND_CALLER_ID || process.env.EXOTEL_CALLER_ID || "").trim();

  // Paginate deterministically past 100 rows (bounded per run to respect serverless timeout).
  const completedAppts: Array<Record<string, any>> = [];
  let truncated = false;
  for (let offset = 0; offset < MAX_SCAN_PER_RUN; offset += PAGE_SIZE) {
    const { data: page, error: apptErr } = await admin
      .from("appointments")
      .select(
        "id, organization_id, patient_id, resource_id, location_id, customer_name, customer_phone, starts_at, care_communications_consent, metadata, resource:booking_resources(name), location:business_locations(name, google_place_id, google_review_url, google_maps_url, review_cooldown_days), organization:organizations(name)"
      )
      .eq("status", "completed")
      .eq("care_communications_consent", true)
      .gte("starts_at", fromIso)
      .lte("starts_at", toIso)
      .is("metadata->>day1_experience_touched", null)
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (apptErr) {
      console.error("[day1-experience] appointments query failed:", apptErr.message);
      return NextResponse.json({ ok: false, error: "Unable to query completed appointments." }, { status: 500 });
    }
    const rows = (page ?? []) as Array<Record<string, any>>;
    completedAppts.push(...rows);
    if (rows.length < PAGE_SIZE) break;
    if (offset + PAGE_SIZE >= MAX_SCAN_PER_RUN) truncated = true;
  }

  let voiceDialed = 0;
  let whatsappFallbackSent = 0;
  let mergedWithMom = 0;
  let heldTemplateMismatch = 0;
  let unverifiedTemplate = 0;
  let suppressedOptOut = 0;
  let deliveryFailed = 0;
  let skipped = 0;

  for (const rawAppt of completedAppts) {
    const orgId = String(rawAppt.organization_id);
    const apptId = String(rawAppt.id);
    const phoneDigits = normalizePhoneDigits(String(rawAppt.customer_phone || ""));
    if (phoneDigits.length < 11) {
      skipped++;
      continue;
    }

    // Deduplicate against already captured Day+1 feedback, retry caps, and cooldown
    const meta = (rawAppt.metadata || {}) as Record<string, unknown>;
    if (meta.day1_experience_touched) {
      skipped++;
      continue;
    }
    const priorAttempts = Number(meta.day1_experience_attempts ?? 0);
    if (Number.isFinite(priorAttempts) && priorAttempts >= MAX_DAY1_ATTEMPTS) {
      skipped++;
      continue;
    }
    const lastAttemptRaw = typeof meta.day1_experience_last_attempt_at === "string"
      ? Date.parse(meta.day1_experience_last_attempt_at)
      : NaN;
    if (Number.isFinite(lastAttemptRaw) && now.getTime() - lastAttemptRaw < RETRY_COOLDOWN_MS) {
      skipped++;
      continue;
    }

    const { data: existingFeedback, error: feedbackErr } = await admin
      .from("patient_feedback")
      .select("id")
      .eq("organization_id", orgId)
      .eq("appointment_id", apptId)
      .limit(1)
      .maybeSingle();
    if (feedbackErr) {
      console.error("[day1-experience] feedback lookup failed:", feedbackErr.message);
      skipped++;
      continue;
    }
    if (existingFeedback) {
      skipped++;
      continue;
    }

    // Check clinic Day+1 Experience setting (fail closed on DB error so "off" clinics are never contacted)
    const { data: waSettings, error: settingsErr } = await admin
      .from("whatsapp_booking_settings")
      .select("day1_experience_mode")
      .eq("organization_id", orgId)
      .maybeSingle();
    if (settingsErr) {
      console.error("[day1-experience] settings lookup failed:", settingsErr.message);
      skipped++;
      continue;
    }
    const mode = String(waSettings?.day1_experience_mode || "voice_with_wa_fallback");
    if (mode === "off") {
      skipped++;
      continue;
    }

    // Enforce communication opt-out parity using canonical column `address` + channel/scope filters
    const { variants: phoneVariants } = normalizeSafePhoneVariants(phoneDigits);
    const { data: optOutRows, error: optOutErr } = await admin
      .from("communication_opt_outs")
      .select("id, channel, scope")
      .eq("organization_id", orgId)
      .in("channel", ["voice", "whatsapp"])
      .in("scope", ["all", "care"])
      .in("address", phoneVariants.length > 0 ? phoneVariants : [phoneDigits]);
    if (optOutErr) {
      console.error("[day1-experience] opt-out check failed:", optOutErr.message);
      skipped++;
      continue;
    }
    const hasGlobalOptOut = (optOutRows ?? []).some(
      (row) => String((row as { scope?: unknown }).scope ?? "").toLowerCase() === "all"
    );
    const optedChannels = new Set(
      (optOutRows ?? []).map((row) => String((row as { channel?: unknown }).channel ?? "").toLowerCase())
    );
    // Any global STOP/opt-out (scope='all', e.g. WhatsApp STOP) suppresses BOTH voice and WhatsApp.
    const voiceOptedOut = hasGlobalOptOut || optedChannels.has("voice");
    const waOptedOut = hasGlobalOptOut || optedChannels.has("whatsapp");
    if (voiceOptedOut && waOptedOut) {
      suppressedOptOut++;
      skipped++;
      const { error: supErr } = await admin
        .from("appointments")
        .update({
          metadata: {
            ...meta,
            day1_experience_touched: true,
            day1_experience_status: "opt_out_suppressed",
            day1_experience_channel: "opt_out_suppressed",
            day1_experience_at: now.toISOString(),
          },
        })
        .eq("id", apptId)
        .eq("organization_id", orgId);
      if (supErr) console.error("[day1-experience] opt-out status update failed:", supErr.message);
      continue;
    }

    // Check if MoM clinical follow-up call is due in the next 24h -> merge instead of double-dialing
    if (rawAppt.patient_id) {
      const next24h = new Date(now.getTime() + 24 * 3600_000).toISOString();
      const { data: dueMom, error: momErr } = await admin
        .from("patient_followups")
        .select("id")
        .eq("organization_id", orgId)
        .eq("patient_id", rawAppt.patient_id)
        .eq("ai_call_enabled", true)
        .in("status", ["pending", "notified"])
        .lte("due_at", next24h)
        .limit(1)
        .maybeSingle();
      if (momErr) {
        console.error("[day1-experience] follow-up lookup failed:", momErr.message);
        skipped++;
        continue;
      }
      if (dueMom) {
        mergedWithMom++;
        const { error: mergeErr } = await admin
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
        if (mergeErr) console.error("[day1-experience] merge status update failed:", mergeErr.message);
        continue;
      }
    }

    // Atomically claim Day+1 slot before outbound I/O so overlapping runs cannot double-dial
    const claimIso = now.toISOString();
    const attemptCount = (Number.isFinite(priorAttempts) ? priorAttempts : 0) + 1;
    const { data: claimedAppt } = await admin
      .from("appointments")
      .update({
        metadata: {
          ...meta,
          day1_experience_touched: true,
          day1_experience_at: claimIso,
          day1_experience_attempts: attemptCount,
          day1_experience_last_attempt_at: claimIso,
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

    // 1. Primary: Maya Day+1 Voice Call if mode allows, not voice opted out, within TRAI hours, and quota/wallet active
    let dispatchedViaVoice = false;
    let voiceAcceptanceUnknown = false;
    if (mode === "voice_with_wa_fallback" && !voiceOptedOut && traiOk && voiceKey) {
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
              "Idempotency-Key": `day1:${apptId}`,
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
          } else {
            console.warn("[day1-experience] voice dial rejected with HTTP status:", dialRes.status);
          }
        } catch (err) {
          // Ambiguous timeout/network drop: do NOT release claim to avoid double-dialing the patient!
          const errName = (err as { name?: string })?.name ?? "";
          if (errName === "TimeoutError" || errName === "AbortError" || errName === "TypeError") {
            voiceAcceptanceUnknown = true;
          }
          console.warn("[day1-experience] voice dial error:", errName || "unknown");
          dispatchedViaVoice = false;
        }
      }
    }

    // Never double-send WhatsApp or release for auto-redial when voice acceptance is ambiguous.
    if (!dispatchedViaVoice && voiceAcceptanceUnknown) {
      deliveryFailed++;
      const { error: unkErr } = await admin
        .from("appointments")
        .update({
          metadata: {
            ...meta,
            day1_experience_touched: true,
            day1_experience_status: "voice_acceptance_unknown",
            day1_experience_channel: "voice_unknown",
            day1_experience_at: claimIso,
            day1_experience_attempts: attemptCount,
            day1_experience_last_attempt_at: claimIso,
          },
        })
        .eq("id", apptId)
        .eq("organization_id", orgId)
        .eq("metadata->>day1_experience_at", claimIso);
      if (unkErr) console.error("[day1-experience] unknown-voice status update failed:", unkErr.message);
      skipped++;
      continue;
    }

    // 2. Automatic 100%-Reach Guarantee Track: Protocol-guarded WhatsApp Check-In if voice disabled or capped
    if (!dispatchedViaVoice) {
      if (waOptedOut) {
        suppressedOptOut++;
        const { error: waOptErr } = await admin
          .from("appointments")
          .update({
            metadata: {
              ...meta,
              day1_experience_touched: true,
              day1_experience_status: "opt_out_suppressed",
              day1_experience_channel: "opt_out_suppressed",
              day1_experience_at: claimIso,
              day1_experience_attempts: attemptCount,
              day1_experience_last_attempt_at: claimIso,
            },
          })
          .eq("id", apptId)
          .eq("organization_id", orgId)
          .eq("metadata->>day1_experience_at", claimIso);
        if (waOptErr) console.error("[day1-experience] wa opt-out update failed:", waOptErr.message);
        skipped++;
        continue;
      }

      const creds = await resolveClinicWhatsAppCredentials(admin, orgId).catch(() => null);
      if (creds?.phoneNumberId && creds?.accessToken && isValidMetaPhoneNumberId(creds.phoneNumberId)) {
        const templateName = "omnirelay_day1_experience_check";
        const { data: tplRow, error: tplErr } = await admin
          .from("channel_message_templates")
          .select("status")
          .eq("organization_id", orgId)
          .eq("channel", "whatsapp")
          .eq("provider_template_name", templateName)
          .eq("language_code", "en")
          .limit(1)
          .maybeSingle();
        if (tplErr) {
          console.error("[day1-experience] template status lookup failed:", tplErr.message);
        }
        const safePatient = sanitizeTemplateParamStrict(rawAppt.customer_name, "Patient");
        const safeDoctor = sanitizeTemplateParamStrict(docName.replace(/^Dr\.?\s+/i, ""), "Doctor");
        const safeClinic = sanitizeTemplateParamStrict(clinicName, "Clinic");
        const bodyParams = [safePatient, safeDoctor, safeClinic];

        const guard = verifyTemplateForProtocol({
          protocolId: "post_visit_experience_check",
          templateName,
          bodyParams,
          templateStatus: tplErr ? "unknown" : tplRow ? String(tplRow.status ?? "unknown") : undefined,
        });
        if (!guard.allowed) {
          heldTemplateMismatch++;
          console.warn("[day1-experience] held WhatsApp send:", guard.mismatchType, guard.reason);
          const { error: holdErr } = await admin
            .from("appointments")
            .update({
              metadata: {
                ...meta,
                day1_experience_touched: attemptCount >= MAX_DAY1_ATTEMPTS ? true : null,
                day1_experience_status: tplErr ? "template_lookup_failed" : "held_template_mismatch",
                day1_experience_at: claimIso,
                day1_experience_attempts: attemptCount,
                day1_experience_last_attempt_at: claimIso,
              },
            })
            .eq("id", apptId)
            .eq("organization_id", orgId)
            .eq("metadata->>day1_experience_at", claimIso);
          if (holdErr) console.error("[day1-experience] hold update failed:", holdErr.message);
          skipped++;
          continue;
        }
        if (guard.severity === "warning") {
          unverifiedTemplate++;
        }

        const graphVersion = normalizeGraphVersion(creds.graphVersion);
        const waRes = await fetch(`https://graph.facebook.com/${graphVersion}/${creds.phoneNumberId.trim()}/messages`, {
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
              name: templateName,
              language: { code: "en" },
              components: [
                {
                  type: "body",
                  parameters: bodyParams.map((text) => ({ type: "text", text })),
                },
              ],
            },
          }),
          signal: AbortSignal.timeout(10_000),
        }).catch((err) => {
          console.warn("[day1-experience] Meta Graph fetch error:", (err as { name?: string })?.name || "unknown");
          return null;
        });
        if (waRes?.ok) {
          whatsappFallbackSent++;
        } else {
          if (waRes) console.warn("[day1-experience] Meta Graph rejected send with HTTP status:", waRes.status);
          deliveryFailed++;
          const { error: failErr } = await admin
            .from("appointments")
            .update({
              metadata: {
                ...meta,
                day1_experience_touched: attemptCount >= MAX_DAY1_ATTEMPTS ? true : null,
                day1_experience_status: "delivery_failed",
                day1_experience_at: claimIso,
                day1_experience_attempts: attemptCount,
                day1_experience_last_attempt_at: claimIso,
              },
            })
            .eq("id", apptId)
            .eq("organization_id", orgId)
            .eq("metadata->>day1_experience_at", claimIso);
          if (failErr) console.error("[day1-experience] failure status update failed:", failErr.message);
          skipped++;
          continue;
        }
      } else {
        deliveryFailed++;
        const statusReason = creds?.phoneNumberId && !isValidMetaPhoneNumberId(creds.phoneNumberId)
          ? "invalid_phone_number_id"
          : "missing_credentials";
        const { error: credErr } = await admin
          .from("appointments")
          .update({
            metadata: {
              ...meta,
              day1_experience_touched: attemptCount >= MAX_DAY1_ATTEMPTS ? true : null,
              day1_experience_status: statusReason,
              day1_experience_at: claimIso,
              day1_experience_attempts: attemptCount,
              day1_experience_last_attempt_at: claimIso,
            },
          })
          .eq("id", apptId)
          .eq("organization_id", orgId)
          .eq("metadata->>day1_experience_at", claimIso);
        if (credErr) console.error("[day1-experience] credentials status update failed:", credErr.message);
        skipped++;
        continue;
      }
    }

    const { error: doneErr } = await admin
      .from("appointments")
      .update({
        metadata: {
          ...meta,
          day1_experience_touched: true,
          day1_experience_status: "sent",
          day1_experience_channel: dispatchedViaVoice ? "voice" : "whatsapp",
          day1_experience_at: claimIso,
          day1_experience_attempts: attemptCount,
          day1_experience_last_attempt_at: claimIso,
        },
      })
      .eq("id", apptId)
      .eq("organization_id", orgId)
      .eq("metadata->>day1_experience_at", claimIso);
    if (doneErr) console.error("[day1-experience] completion update failed:", doneErr.message);
  }

  return NextResponse.json({
    ok: true,
    matched: completedAppts.length,
    truncated,
    voiceDialed,
    whatsappFallbackSent,
    mergedWithMom,
    heldTemplateMismatch,
    unverifiedTemplate,
    suppressedOptOut,
    deliveryFailed,
    skipped,
  });
}
