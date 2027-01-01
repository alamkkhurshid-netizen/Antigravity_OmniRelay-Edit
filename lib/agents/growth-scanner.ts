import type { SupabaseClient } from "@supabase/supabase-js";
import { validateZeroPhiReviewReply } from "@/lib/geo/zero-phi-reply";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import {
  getClinicBookingUrl,
  istDateKey,
  upsertDedupedAgentDraft,
} from "./draft-helpers";

export interface GrowthScanResult {
  organizationId: string;
  draftsQueued: number;
  scenarios: string[];
}

export async function runGrowthScanForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<GrowthScanResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIst = istDateKey(now);
  const weekKey = `${now.getUTCFullYear()}-W${Math.ceil(now.getUTCDate() / 7)}-${now.getUTCMonth() + 1}`;
  const cutoff200d = new Date(now.getTime() - 200 * 86400000).toISOString();
  const cutoff14d = new Date(now.getTime() - 14 * 86400000).toISOString();
  const cutoff72h = new Date(now.getTime() - 72 * 3600 * 1000).toISOString();

  const { data: org } = await admin
    .from("organizations")
    .select("id, name")
    .eq("id", organizationId)
    .maybeSingle();

  const clinicName = org?.name || "Synthycon Clinic";
  const bookingUrl = await getClinicBookingUrl(admin, organizationId);

  let draftsQueued = 0;
  const scenarios: string[] = [];

  // Pull upcoming bookings so active patients are NEVER double-messaged
  const [{ data: futureAppts }, { data: recentTouchbases }, { data: optOutRows }] = await Promise.all([
    admin
      .from("appointments")
      .select("patient_id, customer_phone")
      .eq("organization_id", organizationId)
      .in("status", ["pending", "payment_pending", "confirmed"])
      .gte("starts_at", nowIso),
    admin
      .from("patient_touchbase_logs")
      .select("patient_id, patient_phone, stage, source_id, created_at")
      .eq("organization_id", organizationId)
      .gte("created_at", cutoff200d),
    admin
      .from("communication_opt_outs")
      .select("address")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp"),
  ]);

  const upcomingPatientIds = new Set(
    (futureAppts ?? []).map((a) => a.patient_id).filter(Boolean) as string[]
  );
  const upcomingPhones = new Set(
    (futureAppts ?? [])
      .map((a) => String(a.customer_phone ?? "").replace(/\D/g, "").slice(-10))
      .filter((d) => d.length >= 10)
  );
  const optOutDigits = new Set(
    (optOutRows ?? [])
      .map((o) => String(o.address ?? "").replace(/\D/g, "").slice(-10))
      .filter((d) => d.length >= 10)
  );
  const recentlyTouchedDigits = new Set(
    (recentTouchbases ?? [])
      .filter((t) => String(t.created_at) >= cutoff72h)
      .map((t) => String(t.patient_phone ?? "").replace(/\D/g, "").slice(-10))
      .filter((d) => d.length >= 10)
  );
  const sentStageKeys = new Set(
    (recentTouchbases ?? []).map((t) => `${t.stage}:${t.source_id}:${t.patient_id || t.patient_phone || ""}`)
  );

  // =========================================================================
  // GRW-1: POST-VISIT LONGITUDINAL TOUCHBASE LADDER (Day 14 / 30 / 90 / 180)
  // =========================================================================
  const { data: completedVisits } = await admin
    .from("appointments")
    .select("id, patient_id, customer_name, customer_phone, starts_at, resource:booking_resources(name), patient:patient_profiles(care_communications_consent, marketing_consent)")
    .eq("organization_id", organizationId)
    .eq("status", "completed")
    .gte("starts_at", cutoff200d)
    .order("starts_at", { ascending: false })
    .limit(400);

  type CohortEntry = {
    source_id: string;
    patient_id: string | null;
    patient_name: string;
    patient_phone: string;
    doctor_name: string;
    stage: "day_14" | "day_30" | "day_90" | "day_180";
    visit_date: string;
  };

  const ladderCohorts: CohortEntry[] = [];
  const seenPhoneForLadder = new Set<string>();

  for (const visit of (completedVisits ?? []) as any[]) {
    const digits = String(visit.customer_phone ?? "").replace(/\D/g, "").slice(-10);
    if (!digits || seenPhoneForLadder.has(digits)) continue;
    if (optOutDigits.has(digits) || recentlyTouchedDigits.has(digits)) continue;
    if ((visit.patient_id && upcomingPatientIds.has(visit.patient_id)) || upcomingPhones.has(digits)) continue;

    const pProfile = Array.isArray(visit.patient) ? visit.patient[0] : visit.patient;
    const hasCare = pProfile ? Boolean(pProfile.care_communications_consent) : true;
    const hasMarketing = pProfile ? Boolean(pProfile.marketing_consent) : false;

    const ageDays = Math.floor((now.getTime() - new Date(visit.starts_at).getTime()) / 86400000);
    let stage: CohortEntry["stage"] | null = null;
    if (ageDays >= 165 && ageDays <= 200 && hasMarketing) stage = "day_180";
    else if (ageDays >= 80 && ageDays <= 115 && (hasCare || hasMarketing)) stage = "day_90";
    else if (ageDays >= 28 && ageDays <= 45 && hasMarketing) stage = "day_30";
    else if (ageDays >= 13 && ageDays <= 21 && hasCare) stage = "day_14";

    if (!stage) continue;

    const dedupeCheck = `${stage}:${visit.id}:${visit.patient_id || visit.customer_phone}`;
    if (sentStageKeys.has(dedupeCheck)) continue;

    seenPhoneForLadder.add(digits);
    const doc = Array.isArray(visit.resource) ? visit.resource[0] : visit.resource;
    ladderCohorts.push({
      source_id: visit.id,
      patient_id: visit.patient_id ?? null,
      patient_name: visit.customer_name || "Patient",
      patient_phone: String(visit.customer_phone),
      doctor_name: String(doc?.name ?? "your doctor"),
      stage,
      visit_date: String(visit.starts_at).slice(0, 10),
    });
  }

  if (ladderCohorts.length > 0) {
    const counts = {
      day_14: ladderCohorts.filter((c) => c.stage === "day_14").length,
      day_30: ladderCohorts.filter((c) => c.stage === "day_30").length,
      day_90: ladderCohorts.filter((c) => c.stage === "day_90").length,
      day_180: ladderCohorts.filter((c) => c.stage === "day_180").length,
    };
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "growth_officer",
      contextSource: `touchbase_ladder:${weekKey}`,
      proposedAction: "growth_post_visit_ladder",
      dedupeKey: `grw_touchbase_${todayIst}`,
      draftPayload: {
        text: `Post-visit lifecycle batch ready for ${ladderCohorts.length} consented patient(s): ${counts.day_30} monthly check-ins (Day 30), ${counts.day_90} chronic recalls (Day 90), ${counts.day_14} recovery checks (Day 14), ${counts.day_180} preventive family checks (Day 180). Zero already-booked patients included.`,
        clinic_name: clinicName,
        booking_url: bookingUrl,
        cohorts: ladderCohorts.slice(0, 100),
      },
      impactSummary: {
        count: ladderCohorts.length,
        category: "growth",
        headline: `${ladderCohorts.length} post-visit Day 14/30/90/180 check-ins ready`,
        templateName: "omnirelay_patient_news",
        highlights: [
          `Day 30 monthly check-in: ${counts.day_30}`,
          `Day 90 chronic recall: ${counts.day_90}`,
          `Day 14/180 cohorts: ${counts.day_14 + counts.day_180}`,
        ],
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("GRW-1");
    }
  }

  // =========================================================================
  // GRW-2: MISSED / CANCELLED VISIT WIN-BACK (5–14 Days Old)
  // =========================================================================
  const { data: missedAppts } = await admin
    .from("appointments")
    .select("id, patient_id, customer_name, customer_phone, starts_at, status, resource:booking_resources(name)")
    .eq("organization_id", organizationId)
    .in("status", ["no_show", "cancelled"])
    .gte("starts_at", cutoff14d)
    .lt("starts_at", cutoff72h)
    .limit(100);

  const winbackList: Array<{
    source_id: string;
    patient_id: string | null;
    patient_name: string;
    patient_phone: string;
    doctor_name: string;
    missed_date: string;
  }> = [];

  const seenWinbackPhones = new Set<string>();
  for (const appt of (missedAppts ?? []) as any[]) {
    const digits = String(appt.customer_phone ?? "").replace(/\D/g, "").slice(-10);
    if (!digits || seenWinbackPhones.has(digits) || optOutDigits.has(digits) || recentlyTouchedDigits.has(digits) || upcomingPhones.has(digits)) continue;
    const dedupeCheck = `missed_winback:${appt.id}:${appt.patient_id || appt.customer_phone}`;
    if (sentStageKeys.has(dedupeCheck)) continue;
    seenWinbackPhones.add(digits);

    const doc = Array.isArray(appt.resource) ? appt.resource[0] : appt.resource;
    winbackList.push({
      source_id: appt.id,
      patient_id: appt.patient_id ?? null,
      patient_name: appt.customer_name || "Patient",
      patient_phone: String(appt.customer_phone),
      doctor_name: String(doc?.name ?? "Clinic Doctor"),
      missed_date: String(appt.starts_at).slice(0, 10),
    });
  }

  if (winbackList.length > 0) {
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "growth_officer",
      contextSource: `missed_winback:${todayIst}`,
      proposedAction: "growth_missed_visit_winback",
      dedupeKey: `grw_winback_${todayIst}`,
      draftPayload: {
        text: `${winbackList.length} missed/cancelled patient(s) from the past 14 days have not rebooked. Approve to send a gentle slot-rebooking check-in.`,
        clinic_name: clinicName,
        booking_url: bookingUrl,
        recipients: winbackList.slice(0, 50),
      },
      impactSummary: {
        count: winbackList.length,
        category: "growth",
        headline: `${winbackList.length} missed/cancelled visits ready to rebook`,
        templateName: "omnirelay_booking_resume",
        highlights: winbackList.slice(0, 3).map((w) => `${w.patient_name} (${w.doctor_name})`),
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("GRW-2");
    }
  }

  // =========================================================================
  // GRW-3: UN-REPLIED GOOGLE REVIEWS (gbp_reviews) -> ZERO-PHI REPLIES
  // Strictly gated to clinics with `geo_ai_growth` entitlement.
  // =========================================================================
  const geoEnt = await checkFeatureEntitlement(organizationId, "geo_ai_growth").catch(() => null);
  const { data: unRepliedReviews } = geoEnt?.allowed
    ? await admin
        .from("gbp_reviews")
        .select("id, external_review_id, reviewer_name, rating, review_text, ai_reply_draft")
        .eq("organization_id", organizationId)
        .in("reply_state", ["NONE", "DRAFT"])
        .order("review_created_at", { ascending: false })
        .limit(20)
    : { data: [] };

  if (unRepliedReviews && unRepliedReviews.length > 0) {
    const preparedReviews = unRepliedReviews.map((rev) => {
      const firstName = String(rev.reviewer_name || "Patient").split(/\s+/)[0];
      const baseDraft =
        rev.ai_reply_draft ||
        (rev.rating >= 4
          ? `Thank you for sharing your kind feedback, ${firstName}. Our team at ${clinicName} appreciates your trust and continues working to keep wait times smooth.`
          : `Thank you for sharing this feedback, ${firstName}. We take clinic experience and waiting times seriously—please reach out to our front desk team so we can assist you offline.`);

      const validation = validateZeroPhiReviewReply(baseDraft);
      const safeReply = validation.safe
        ? baseDraft
        : `Thank you for your feedback on ${clinicName}. Our clinic administration desk appreciates every review and works continually to improve patient experience.`;

      return {
        review_id: rev.id,
        reviewer_name: rev.reviewer_name,
        rating: rev.rating,
        reply_text: safeReply,
      };
    });

    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "growth_officer",
      contextSource: `gbp_reviews:${todayIst}`,
      proposedAction: "growth_gbp_review_replies",
      dedupeKey: `grw_reviews_${todayIst}`,
      draftPayload: {
        text: `${preparedReviews.length} un-replied Google review(s) have policy-safe Zero-PHI replies pre-drafted. Approve to publish / record replies cleanly.`,
        reviews: preparedReviews,
      },
      impactSummary: {
        count: preparedReviews.length,
        category: "growth",
        headline: `${preparedReviews.length} Google review replies pre-drafted (Zero-PHI)`,
        highlights: preparedReviews.slice(0, 3).map((r) => `${r.rating}★ ${r.reviewer_name}`),
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("GRW-3");
    }
  }

  // =========================================================================
  // GRW-4: WEEKLY AI SEARCH DRIFT (ai_visibility_audits -> GBP POST DRAFT)
  // Strictly gated to clinics with `geo_ai_growth` entitlement.
  // =========================================================================
  if (geoEnt?.allowed) {
    const { data: latestAudit } = await admin
      .from("ai_visibility_audits")
      .select("id, overall_mention_rate, readiness_score, city, specialty, summary_text, created_at")
      .eq("organization_id", organizationId)
      .eq("is_prospect", false)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestAudit && (Number(latestAudit.overall_mention_rate ?? 100) < 60 || Number(latestAudit.readiness_score ?? 100) < 75)) {
      const res = await upsertDedupedAgentDraft(admin, {
        organizationId,
        agentRole: "growth_officer",
        contextSource: `geo_audit:${latestAudit.id}`,
        proposedAction: "growth_geo_visibility_post",
        dedupeKey: `grw_geo_post_${weekKey}`,
        draftPayload: {
          text: `Weekly AI Visibility Radar scored ${latestAudit.overall_mention_rate ?? 0}% mention rate in ${latestAudit.city || "your city"}. Approve to queue a fresh Schema-friendly Google Business Profile clinic update post with direct Book Slot link.`,
          post_summary: `${clinicName} — OPD & Specialist Consultations in ${latestAudit.city || "your area"}. Instant WhatsApp & online slot confirmation available.`,
          cta_url: bookingUrl,
          audit_id: latestAudit.id,
        },
        impactSummary: {
          count: 1,
          category: "growth",
          headline: `GEO AI visibility boost draft (${latestAudit.overall_mention_rate ?? 0}% mention rate)`,
        },
      });
      if (res.action === "created") {
        draftsQueued++;
        scenarios.push("GRW-4");
      }
    }
  }

  // =========================================================================
  // GRW-5: 90-DAY REPEAT LAB RECALL (Abnormal OCR Markers Without Re-Test)
  // =========================================================================
  const labMinIso = new Date(now.getTime() - 115 * 86400000).toISOString();
  const labMaxIso = new Date(now.getTime() - 80 * 86400000).toISOString();

  const { data: oldAbnormalLabs } = await admin
    .from("patient_documents")
    .select("id, patient_id, title, created_at, abnormal_count, parsed_summary, patient:patient_profiles(full_name, phone, care_communications_consent)")
    .eq("organization_id", organizationId)
    .gt("abnormal_count", 0)
    .gte("created_at", labMinIso)
    .lte("created_at", labMaxIso)
    .limit(50);

  const labCandidateIds = Array.from(
    new Set((oldAbnormalLabs ?? []).map((d: any) => String(d.patient_id)).filter(Boolean))
  );
  const { data: recentRetests } = labCandidateIds.length
    ? await admin
        .from("patient_documents")
        .select("patient_id")
        .eq("organization_id", organizationId)
        .in("patient_id", labCandidateIds)
        .gt("created_at", labMaxIso)
    : { data: [] };
  const retestedPatientIds = new Set((recentRetests ?? []).map((r) => String(r.patient_id)));

  const labRecallList: Array<{
    source_id: string;
    patient_id: string;
    patient_name: string;
    patient_phone: string;
    report_title: string;
    report_date: string;
  }> = [];
  const seenLabPhones = new Set<string>();

  for (const doc of (oldAbnormalLabs ?? []) as any[]) {
    if (retestedPatientIds.has(String(doc.patient_id))) continue;
    const pat = Array.isArray(doc.patient) ? doc.patient[0] : doc.patient;
    const digits = String(pat?.phone ?? "").replace(/\D/g, "").slice(-10);
    if (!digits || pat?.care_communications_consent === false || optOutDigits.has(digits)) continue;
    if (upcomingPatientIds.has(doc.patient_id) || upcomingPhones.has(digits)) continue;
    if (seenLabPhones.has(digits) || recentlyTouchedDigits.has(digits)) continue;
    const dedupeCheck = `lab_90:${doc.id}:${doc.patient_id}`;
    if (sentStageKeys.has(dedupeCheck)) continue;
    seenLabPhones.add(digits);

    labRecallList.push({
      source_id: doc.id,
      patient_id: doc.patient_id,
      patient_name: String(pat?.full_name || "Patient"),
      patient_phone: String(pat?.phone),
      report_title: String(doc.title || "Lab Report"),
      report_date: String(doc.created_at).slice(0, 10),
    });
  }

  if (labRecallList.length > 0) {
    const res = await upsertDedupedAgentDraft(admin, {
      organizationId,
      agentRole: "growth_officer",
      contextSource: `repeat_lab_recall:${weekKey}`,
      proposedAction: "growth_repeat_lab_recall",
      dedupeKey: `grw_lab_recall_${todayIst}`,
      draftPayload: {
        text: `${labRecallList.length} patient(s) uploaded reports with out-of-range markers ~90 days ago and have not uploaded a fresh re-test or booked follow-up. Approve to send a non-diagnostic Care Update reminder.`,
        clinic_name: clinicName,
        booking_url: bookingUrl,
        recipients: labRecallList,
      },
      impactSummary: {
        count: labRecallList.length,
        category: "growth",
        headline: `${labRecallList.length} 90-day repeat lab / review recalls`,
        templateName: "omnirelay_care_update",
        highlights: labRecallList.slice(0, 3).map((l) => `${l.patient_name} (${l.report_title})`),
      },
    });
    if (res.action === "created") {
      draftsQueued++;
      scenarios.push("GRW-5");
    }
  }

  // =========================================================================
  // GRW-6: BETWEEN-VISIT VITALS TRACKING COMPLIANCE NUDGE (14-30d Inactivity)
  // =========================================================================
  const { data: activePlans } = await admin
    .from("patient_care_plans")
    .select("id, patient_id, title, goal, patient:patient_profiles(full_name, phone, care_communications_consent)")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .limit(60);

  if (activePlans && activePlans.length > 0) {
    const phones = Array.from(
      new Set(
        (activePlans as any[])
          .map((p) => {
            const prof = Array.isArray(p.patient) ? p.patient[0] : p.patient;
            return String(prof?.phone ?? "").replace(/\D/g, "").slice(-10);
          })
          .filter((d) => d.length >= 10)
      )
    );

    const { data: accounts } = phones.length
      ? await admin
          .from("patient_accounts")
          .select("id, phone_e164")
          .or(phones.map((d) => `phone_e164.ilike.%${d}`).join(","))
      : { data: [] };

    const accountByDigits = new Map<string, string>();
    for (const acc of accounts ?? []) {
      const d = String(acc.phone_e164 ?? "").replace(/\D/g, "").slice(-10);
      if (d) accountByDigits.set(d, acc.id);
    }

    const accountIds = Array.from(accountByDigits.values());
    const { data: recentVitals } = accountIds.length
      ? await admin
          .from("patient_vitals_logs")
          .select("account_id")
          .in("account_id", accountIds)
          .gte("recorded_at", cutoff14d)
      : { data: [] };

    const activeAccountSet = new Set((recentVitals ?? []).map((v) => String(v.account_id)));
    const vitalsNudgeList: Array<{
      source_id: string;
      patient_id: string;
      patient_name: string;
      patient_phone: string;
      goal_title: string;
    }> = [];

    const seenVitalsPhones = new Set<string>();
    for (const plan of activePlans as any[]) {
      const prof = Array.isArray(plan.patient) ? plan.patient[0] : plan.patient;
      const digits = String(prof?.phone ?? "").replace(/\D/g, "").slice(-10);
      if (!digits || seenVitalsPhones.has(digits) || prof?.care_communications_consent === false || optOutDigits.has(digits)) continue;
      if (recentlyTouchedDigits.has(digits) || upcomingPatientIds.has(plan.patient_id) || upcomingPhones.has(digits)) continue;
      const accId = accountByDigits.get(digits);
      if (accId && activeAccountSet.has(accId)) continue;
      const dedupeCheck = `vitals_nudge:${plan.id}:${plan.patient_id}`;
      if (sentStageKeys.has(dedupeCheck)) continue;
      seenVitalsPhones.add(digits);

      vitalsNudgeList.push({
        source_id: plan.id,
        patient_id: plan.patient_id,
        patient_name: String(prof?.full_name || "Patient"),
        patient_phone: String(prof?.phone),
        goal_title: String(plan.goal || plan.title || "BP / Sugar / Weight monitoring"),
      });
    }

    if (vitalsNudgeList.length > 0) {
      const res = await upsertDedupedAgentDraft(admin, {
        organizationId,
        agentRole: "growth_officer",
        contextSource: `vitals_inactivity:${todayIst}`,
        proposedAction: "growth_vitals_inactivity",
        dedupeKey: `grw_vitals_${todayIst}`,
        draftPayload: {
          text: `${vitalsNudgeList.length} care-plan patient(s) have logged 0 BP/Sugar/Weight readings over the last 14 days. Approve to remind them that tracking keeps their Care Pass ready for their next doctor review.`,
          clinic_name: clinicName,
          booking_url: bookingUrl,
          recipients: vitalsNudgeList.slice(0, 40),
        },
        impactSummary: {
          count: vitalsNudgeList.length,
          category: "growth",
          headline: `${vitalsNudgeList.length} Care Pass vitals tracking reminders`,
          templateName: "omnirelay_care_update",
          highlights: vitalsNudgeList.slice(0, 3).map((v) => `${v.patient_name} · ${v.goal_title}`),
        },
      });
      if (res.action === "created") {
        draftsQueued++;
        scenarios.push("GRW-6");
      }
    }
  }

  await admin
    .from("organizations")
    .update({ last_growth_scan_at: nowIso })
    .eq("id", organizationId);

  return {
    organizationId,
    draftsQueued,
    scenarios,
  };
}
