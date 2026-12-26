import type { SupabaseClient } from "@supabase/supabase-js";
import { runAdminScanForOrg } from "@/lib/agents/admin-scanner";
import { getClinicBookingUrl } from "@/lib/agents/draft-helpers";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { generateStructuredAiInsights } from "@/lib/analytics/ai-insights";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { getWalletBalance } from "@/lib/billing/wallet";
import { searchMasterKnowledge } from "@/lib/omni-relay-knowledge-corpus";
import {
  getQuickActionsContext,
  runQuickAction,
  todayIstDateKey,
  type QuickActionPreviewResult,
  type QuickActionType,
} from "@/lib/quick-actions/engine";
import { createKnowledgeEmbedding, vectorLiteral } from "@/lib/rag-embeddings";
import { fetchPeriodSummary, type ReportGranularity } from "@/lib/reports/period-summary";

export interface CopilotActorContext {
  admin: SupabaseClient;
  organizationId: string;
  organizationName: string;
  userId: string;
  memberRole: string | null;
  isVisitingDoctorOnly: boolean;
  doctorProfileId?: string | null;
}

export interface CopilotPendingProposal {
  id: string;
  actionType: QuickActionType;
  title: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  preview: QuickActionPreviewResult;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatIstTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function resolveDateKey(raw?: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return todayIstDateKey();
}

function istMonthStartIso(): string {
  const today = todayIstDateKey();
  const ym = today.slice(0, 7);
  return new Date(`${ym}-01T00:00:00+05:30`).toISOString();
}

function isOwnerOrAdmin(ctx: CopilotActorContext): boolean {
  return !ctx.isVisitingDoctorOnly && ["owner", "admin"].includes(String(ctx.memberRole ?? "").toLowerCase());
}

function matchDoctorId(
  doctors: Array<{ id: string; name: string }>,
  doctorQuery?: unknown
): { id: string; name: string } | null {
  const q = String(doctorQuery ?? "").trim().toLowerCase();
  if (!q) return null;
  const cleanQ = q.replace(/^dr\.?\s+/i, "");
  return (
    doctors.find((d) => d.id === doctorQuery) ||
    doctors.find((d) => d.name.toLowerCase().includes(cleanQ)) ||
    null
  );
}

/**
 * Gemini function declarations exposed to the authenticated Clinic/Hospital Copilot.
 * All read tools enforce server-side tenant & RBAC isolation.
 * All mutating tools ONLY stage a Preview Confirmation Card for explicit 1-tap approval.
 */
export const COPILOT_TOOL_DECLARATIONS = [
  // ---- READ & ANALYZE TOOLS ----
  {
    name: "get_clinic_day_snapshot",
    description:
      "Get live appointment counts (confirmed, arrived, waiting, completed, no_show, cancelled, rescheduling_required), per-doctor breakdown (for multi-doctor hospitals), walk-in queue count, active delays, and schedule blocks on a YYYY-MM-DD date (defaults to today IST).",
    parameters: {
      type: "OBJECT",
      properties: {
        date: { type: "STRING", description: "YYYY-MM-DD date in IST (defaults to today)." },
        doctorNameOrId: {
          type: "STRING",
          description: "Optional doctor name or ID (e.g., 'Doctor A' or 'Dr. Sen') to filter snapshot.",
        },
      },
    },
  },
  {
    name: "get_hospital_deep_profile",
    description:
      "Get full clinic/hospital details: organization profile, all branches/locations (with Google Maps URLs), all doctors and their weekly shift schedules (days + hours), services, tariffs, and booking URL.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_wallet_and_voice_balance",
    description:
      "Get prepaid wallet balance (INR & paise), low-balance alert thresholds, active SaaS plan, Voice AI included minutes used vs remaining, and overage rate (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_monthly_whatsapp_cost",
    description:
      "Get month-to-date WhatsApp messaging spend (INR) and message count broken down by Utility vs Marketing vs Free 24h Service window, plus current billing mode (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_clinic_analytics_and_recommendations",
    description:
      "Get weekly, monthly, or quarterly clinic performance metrics (completion rate, no-show rate, avg wait time, reminder delivery rate, booking revenue, GEO/AEO AI visibility) plus data-backed recommendations on what to improve.",
    parameters: {
      type: "OBJECT",
      properties: {
        granularity: {
          type: "STRING",
          description: "One of: weekly, monthly, quarterly (defaults to monthly).",
        },
      },
    },
  },
  {
    name: "get_action_centre_and_ops_summary",
    description:
      "Get Action Centre pending items: AI drafts waiting approval, WhatsApp booking requests, open care tasks, waitlist count, and unresolved missed/dropped call recovery alerts.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_vaccine_and_coldchain_alerts",
    description:
      "Check cold-chain vaccine lots (expiring within 30 days or low doses <= 5), active vaccination drives, and pending immunization schedule records.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "lookup_patient_appointments",
    description: "Search appointments in this clinic/hospital by patient name or mobile digits.",
    parameters: {
      type: "OBJECT",
      properties: {
        searchQuery: { type: "STRING", description: "Patient name or phone number." },
      },
      required: ["searchQuery"],
    },
  },
  {
    name: "search_clinic_custom_knowledge",
    description:
      "Search this clinic/hospital's custom uploaded Knowledge Base documents (/app/knowledge FAQs, hours, test prep, policies) and Synthycon platform capabilities.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Topic or question to search." },
      },
      required: ["query"],
    },
  },
  // ---- AGENT SCANNER TRIGGERS (SAFE QUEUEING TO ACTION CENTRE) ----
  {
    name: "run_copilot_executive_scan",
    description:
      "Run the Admin Agent watchdog (checks collisions, unconfirmed visits, missed calls, waitlist openings, unreviewed lab reports >24h) or Growth Officer scan (Day 14/30/90/180 recalls, Zero-PHI Google review replies, repeat labs) and queue drafts into Action Centre (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        agent: { type: "STRING", description: "admin or growth (default admin)." },
      },
      required: ["agent"],
    },
  },
  // ---- MUTATION PREVIEW TOOLS (ALWAYS STAGE 2-STEP CONFIRMATION CARD) ----
  {
    name: "propose_cancel_all_appointments",
    description:
      "Stage a PREVIEW card to cancel/mark-reschedule active appointments for a specific doctor in a multi-doctor hospital (e.g. Doctor A wants to cancel today) OR close the whole clinic/day/shift. Blocks Voice AI and calculates WhatsApp + phone callback counts.",
    parameters: {
      type: "OBJECT",
      properties: {
        date: { type: "STRING", description: "YYYY-MM-DD in IST (default today)." },
        shift: { type: "STRING", description: "full_day, morning, or evening (default full_day)." },
        scope: {
          type: "STRING",
          description: "single_doctor (when cancelling for a named doctor like Doctor A) or clinic_closure (whole clinic/hospital).",
        },
        doctorNameOrId: {
          type: "STRING",
          description: "Exact or partial doctor name/ID (e.g. 'Doctor A', 'Dr. Sen').",
        },
        reason: { type: "STRING", description: "Short patient-safe notice reason." },
      },
    },
  },
  {
    name: "propose_substitute_handover",
    description:
      "Stage a PREVIEW card to reassign a doctor's appointments on a date/shift to another covering doctor in a multi-doctor hospital (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        fromDoctorNameOrId: { type: "STRING", description: "Doctor stepping away (e.g. Doctor A)." },
        toDoctorNameOrId: { type: "STRING", description: "Covering substitute doctor (e.g. Doctor B)." },
        date: { type: "STRING", description: "YYYY-MM-DD in IST (default today)." },
        shift: { type: "STRING", description: "full_day, morning, or evening (default full_day)." },
      },
      required: ["fromDoctorNameOrId", "toDoctorNameOrId"],
    },
  },
  {
    name: "propose_opd_delay",
    description:
      "Stage a PREVIEW card to announce OPD delay (+10 to +180 minutes) for a doctor/clinic, notify upcoming patients, and warn incoming Voice AI callers.",
    parameters: {
      type: "OBJECT",
      properties: {
        delayMinutes: { type: "INTEGER", description: "Delay in minutes, e.g. 30." },
        reason: { type: "STRING", description: "Short reason, e.g. emergency case." },
        manualWalkinAhead: { type: "INTEGER", description: "Unlogged manual walk-ins ahead." },
        doctorNameOrId: { type: "STRING", description: "Target doctor name or ID in multi-doctor clinics." },
      },
      required: ["delayMinutes"],
    },
  },
  {
    name: "propose_open_extra_slots",
    description:
      "Stage a PREVIEW card to open extra consultation slots for a doctor and ping waiting-list patients automatically.",
    parameters: {
      type: "OBJECT",
      properties: {
        doctorNameOrId: { type: "STRING", description: "Target doctor name or ID." },
        date: { type: "STRING", description: "YYYY-MM-DD in IST (default today)." },
        startTime: { type: "STRING", description: "HH:mm 24h IST start time, e.g. 17:00." },
        endTime: { type: "STRING", description: "HH:mm 24h IST end time, e.g. 19:00." },
        slotIntervalMinutes: { type: "INTEGER", description: "Minutes per slot (default 15)." },
        notifyWaitlist: { type: "BOOLEAN", description: "Notify matching waitlist patients (default true)." },
      },
      required: ["startTime", "endTime"],
    },
  },
  {
    name: "propose_walk_in_token",
    description: "Stage a confirmation card to register a walk-in patient and issue a conflict-free queue token.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientName: { type: "STRING", description: "Walk-in patient full name." },
        patientPhone: { type: "STRING", description: "Optional 10-digit mobile." },
        doctorNameOrId: { type: "STRING", description: "Target doctor name or ID." },
      },
      required: ["patientName"],
    },
  },
  {
    name: "propose_queue_nudge",
    description: "Stage a PREVIEW card to update 'Now Serving #Token' and alert the next waiting patients.",
    parameters: {
      type: "OBJECT",
      properties: {
        nowServingToken: { type: "INTEGER", description: "Token currently inside chamber." },
        manualWalkinAhead: { type: "INTEGER", description: "Unlogged manual walk-ins ahead." },
        notifyCount: { type: "INTEGER", description: "Number of upcoming patients to alert (1-8, default 3)." },
        doctorNameOrId: { type: "STRING", description: "Target doctor name or ID." },
      },
      required: ["nowServingToken"],
    },
  },
  {
    name: "propose_health_camp_or_care_pass",
    description:
      "Stage a PREVIEW card either for a preventive Health Camp broadcast (Admin only) or End-of-Day Care Pass catch-up blast to today's visitors.",
    parameters: {
      type: "OBJECT",
      properties: {
        kind: { type: "STRING", description: "health_camp or care_pass_blast." },
        title: { type: "STRING", description: "Camp title if health_camp." },
        date: { type: "STRING", description: "Camp YYYY-MM-DD date if health_camp." },
        segment: { type: "STRING", description: "all_consented or recent_90d." },
        message: { type: "STRING", description: "Short camp announcement text." },
      },
      required: ["kind"],
    },
  },
];

export async function executeCopilotTool(
  ctx: CopilotActorContext,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ output: unknown; pendingProposal?: CopilotPendingProposal }> {
  const quickCtx = await getQuickActionsContext({
    admin: ctx.admin,
    organizationId: ctx.organizationId,
    organizationName: ctx.organizationName,
    isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
    doctorProfileId: ctx.doctorProfileId,
  });

  // =========================================================================
  // 1. LIVE CLINIC / HOSPITAL DAY SNAPSHOT (+ Per-Doctor Breakdown)
  // =========================================================================
  if (toolName === "get_clinic_day_snapshot") {
    const dateKey = resolveDateKey(args.date);
    const startIso = new Date(`${dateKey}T00:00:00+05:30`).toISOString();
    const endIso = new Date(`${dateKey}T23:59:59+05:30`).toISOString();
    const requestedDoc = matchDoctorId(quickCtx.doctors, args.doctorNameOrId);

    if (args.doctorNameOrId && !requestedDoc) {
      return {
        output: {
          notFound: true,
          message: `No active doctor matching "${String(args.doctorNameOrId)}" found in ${ctx.organizationName}.`,
          availableDoctors: quickCtx.doctors.map((d) => d.name),
        },
      };
    }

    let apptQ = ctx.admin
      .from("appointments")
      .select(
        "id, resource_id, customer_name, customer_phone, starts_at, status, source, resource:booking_resources(name), service:organization_services(name)"
      )
      .eq("organization_id", ctx.organizationId)
      .gte("starts_at", startIso)
      .lte("starts_at", endIso)
      .order("starts_at", { ascending: true })
      .limit(300);

    if (ctx.isVisitingDoctorOnly && quickCtx.scopedResourceId) {
      apptQ = apptQ.eq("resource_id", quickCtx.scopedResourceId);
    } else if (requestedDoc) {
      apptQ = apptQ.eq("resource_id", requestedDoc.id);
    }

    const [{ data: appts }, { data: exceptions }, { data: liveStates }] = await Promise.all([
      apptQ,
      ctx.admin
        .from("schedule_exceptions")
        .select("id, exception_type, reason, starts_at, ends_at, resource_id")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "active")
        .lt("starts_at", endIso)
        .gt("ends_at", startIso),
      ctx.admin
        .from("live_queue_state")
        .select("resource_id, now_serving_token, delay_minutes, delay_reason, manual_walkin_ahead")
        .eq("organization_id", ctx.organizationId)
        .eq("queue_date", dateKey),
    ]);

    const rows = (appts ?? []) as Array<Record<string, unknown>>;
    const statusCounts: Record<string, number> = {
      confirmed: 0,
      pending: 0,
      payment_pending: 0,
      arrived: 0,
      in_consultation: 0,
      completed: 0,
      no_show: 0,
      cancelled: 0,
      rescheduling_required: 0,
    };

    const byDoctor: Record<
      string,
      { doctorName: string; activeCount: number; completed: number; cancelledOrReschedule: number }
    > = {};

    for (const r of rows) {
      const st = String(r.status ?? "pending");
      statusCounts[st] = (statusCounts[st] ?? 0) + 1;
      const rId = String(r.resource_id ?? "unassigned");
      const resObj = Array.isArray(r.resource) ? r.resource[0] : (r.resource as { name?: string } | null);
      const dName = String(resObj?.name || "Attending Doctor");
      if (!byDoctor[rId]) {
        byDoctor[rId] = { doctorName: dName, activeCount: 0, completed: 0, cancelledOrReschedule: 0 };
      }
      if (["confirmed", "pending", "payment_pending", "arrived", "in_consultation"].includes(st)) {
        byDoctor[rId].activeCount++;
      } else if (st === "completed") {
        byDoctor[rId].completed++;
      } else if (st === "cancelled" || st === "rescheduling_required") {
        byDoctor[rId].cancelledOrReschedule++;
      }
    }

    const activeAndCompleted =
      statusCounts.confirmed +
      statusCounts.pending +
      statusCounts.payment_pending +
      statusCounts.arrived +
      statusCounts.in_consultation +
      statusCounts.completed;

    return {
      output: {
        clinicName: ctx.organizationName,
        clinicMode: quickCtx.clinicMode,
        date: dateKey,
        filteredDoctor: requestedDoc?.name ?? (ctx.isVisitingDoctorOnly ? quickCtx.doctors[0]?.name : "All Doctors"),
        totalRows: rows.length,
        activeAndCompletedPatients: activeAndCompleted,
        statusBreakdown: statusCounts,
        perDoctorBreakdown: Object.values(byDoctor),
        waitlistWaitingCount: quickCtx.waitingCount,
        activeBlocks: exceptions ?? [],
        liveQueueDelays: liveStates ?? [],
        appointmentsPreview: rows.slice(0, 15).map((r) => {
          const resObj = Array.isArray(r.resource) ? r.resource[0] : (r.resource as { name?: string } | null);
          const svcObj = Array.isArray(r.service) ? r.service[0] : (r.service as { name?: string } | null);
          return {
            name: r.customer_name || "Patient",
            time: formatIstTime(String(r.starts_at)),
            doctor: resObj?.name || "Doctor",
            service: svcObj?.name || "Consultation",
            status: r.status,
          };
        }),
      },
    };
  }

  // =========================================================================
  // 2. HOSPITAL DEEP PROFILE (Locations, All Doctors, Weekly Shifts, Services)
  // =========================================================================
  if (toolName === "get_hospital_deep_profile") {
    const [orgRes, locsRes, rulesRes, bookingUrl] = await Promise.all([
      ctx.admin.from("organizations").select("id, name, vertical, category, extra").eq("id", ctx.organizationId).maybeSingle(),
      ctx.admin
        .from("business_locations")
        .select("id, name, address, phone, extra")
        .eq("organization_id", ctx.organizationId)
        .eq("active", true),
      ctx.admin
        .from("availability_rules")
        .select("resource_id, location_id, weekday, start_time, end_time")
        .eq("organization_id", ctx.organizationId)
        .order("weekday")
        .order("start_time"),
      getClinicBookingUrl(ctx.admin, ctx.organizationId),
    ]);

    const rulesByDoc = new Map<string, string[]>();
    for (const r of (rulesRes.data ?? []) as Array<Record<string, unknown>>) {
      const rId = String(r.resource_id ?? "");
      const wd = WEEKDAY_NAMES[Number(r.weekday ?? 0)] ?? `Day ${r.weekday}`;
      const slot = `${wd} ${String(r.start_time ?? "").slice(0, 5)}-${String(r.end_time ?? "").slice(0, 5)}`;
      const list = rulesByDoc.get(rId) ?? [];
      list.push(slot);
      rulesByDoc.set(rId, list);
    }

    return {
      output: {
        organization: {
          name: orgRes.data?.name ?? ctx.organizationName,
          category: orgRes.data?.category ?? orgRes.data?.vertical ?? "healthcare",
        },
        clinicMode: quickCtx.clinicMode,
        totalActiveDoctors: quickCtx.doctors.length,
        bookingUrl,
        doctors: quickCtx.doctors.map((d) => ({
          id: d.id,
          name: d.name,
          weeklyShifts: rulesByDoc.get(d.id) ?? [],
        })),
        locations: (locsRes.data ?? []).map((l: Record<string, unknown>) => ({
          name: l.name,
          address: l.address,
          phone: l.phone,
          googleMapsUrl: (l.extra as Record<string, unknown> | null)?.google_maps_url ?? null,
        })),
        services: quickCtx.services.map((s) => ({
          name: s.name,
          durationMinutes: s.durationMinutes,
        })),
      },
    };
  }

  // =========================================================================
  // 3. WALLET BALANCE & VOICE AI REMAINING QUOTA (Owner/Admin Only)
  // =========================================================================
  if (toolName === "get_wallet_and_voice_balance") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Prepaid wallet balance and Voice AI billing quotas are visible to Clinic Owners and Admins only.",
        },
      };
    }

    const [wallet, voiceQuota, entRes, tierRes] = await Promise.all([
      getWalletBalance(ctx.organizationId),
      getVoiceQuotaStatus(ctx.organizationId),
      ctx.admin
        .from("entitlements")
        .select("plan_id, status, trial_ends_at, current_period_end, conversations_quota")
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
      ctx.admin
        .schema("billing")
        .from("tenant_pricing_tiers")
        .select("tier_name, markup_percentage")
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
    ]);

    return {
      output: {
        clinicName: ctx.organizationName,
        wallet: {
          balanceInr: wallet.balanceInr,
          balancePaise: wallet.balancePaise,
          currency: wallet.currency,
          isLowWarning: wallet.isWarning,
          isCritical: wallet.isCritical,
          warningThresholdInr: wallet.warningThresholdPaise / 100,
        },
        voice: {
          planId: voiceQuota.planId,
          aiVoiceEnabled: voiceQuota.aiVoiceEnabled,
          includedQuotaMinutes: voiceQuota.quotaMinutes,
          minutesUsed: voiceQuota.minutesUsed,
          remainingIncludedMinutes: voiceQuota.remainingIncludedMinutes,
          overageRateInrPerMin: voiceQuota.overageRateInr,
          statusReason: voiceQuota.reason,
        },
        subscription: {
          status: entRes.data?.status ?? "trial",
          trialEndsAt: entRes.data?.trial_ends_at ?? null,
          currentPeriodEnd: entRes.data?.current_period_end ?? null,
          conversationsQuota: entRes.data?.conversations_quota ?? null,
          metaApiMarkupPercentage: tierRes.data?.markup_percentage ?? 0,
        },
      },
    };
  }

  // =========================================================================
  // 4. MONTHLY WHATSAPP COST BREAKDOWN (Owner/Admin Only)
  // =========================================================================
  if (toolName === "get_monthly_whatsapp_cost") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Monthly WhatsApp billing costs are visible to Clinic Owners and Admins only.",
        },
      };
    }

    const monthStart = istMonthStartIso();
    const [{ data: usageRows }, { data: orgBilling }] = await Promise.all([
      ctx.admin
        .from("operational_usage_events")
        .select("message_category, delivery_status, estimated_total_paise, source_type, occurred_at")
        .eq("organization_id", ctx.organizationId)
        .gte("occurred_at", monthStart)
        .limit(1000),
      ctx.admin
        .from("organizations")
        .select("extra")
        .eq("id", ctx.organizationId)
        .maybeSingle(),
    ]);

    const rows = (usageRows ?? []) as Array<Record<string, unknown>>;
    let totalPaise = 0;
    let utilityPaise = 0;
    let marketingPaise = 0;
    let utilityCount = 0;
    let marketingCount = 0;
    let serviceFreeCount = 0;
    let deliveredCount = 0;
    let failedCount = 0;

    for (const r of rows) {
      const cat = String(r.message_category ?? "utility").toLowerCase();
      const paise = Number(r.estimated_total_paise ?? 0) || 0;
      const status = String(r.delivery_status ?? "").toLowerCase();
      totalPaise += paise;
      if (status === "delivered" || status === "read" || status === "sent") deliveredCount++;
      else if (status === "failed") failedCount++;

      if (cat === "marketing") {
        marketingCount++;
        marketingPaise += paise;
      } else if (cat === "service" || paise === 0) {
        serviceFreeCount++;
      } else {
        utilityCount++;
        utilityPaise += paise;
      }
    }

    const extra = (orgBilling?.extra as Record<string, unknown> | null) ?? {};
    return {
      output: {
        clinicName: ctx.organizationName,
        monthStartIst: monthStart.slice(0, 10),
        totalMessagesTracked: rows.length,
        deliveredOrSentCount: deliveredCount,
        failedCount,
        totalEstimatedCostInr: Number((totalPaise / 100).toFixed(2)),
        breakdown: {
          utility: { count: utilityCount, costInr: Number((utilityPaise / 100).toFixed(2)) },
          marketing: { count: marketingCount, costInr: Number((marketingPaise / 100).toFixed(2)) },
          service24hWindowFree: { count: serviceFreeCount, costInr: 0 },
        },
        billingMode: Boolean(extra.operational_billing_enabled) ? "Live Operational Wallet" : "Shadow Pilot Mode (Evidence Tracking)",
      },
    };
  }

  // =========================================================================
  // 5. CLINIC ANALYTICS, FUNNEL & DATA-BACKED "WHAT TO IMPROVE" ADVISOR
  // =========================================================================
  if (toolName === "get_clinic_analytics_and_recommendations") {
    const rawGran = String(args.granularity ?? "monthly").toLowerCase();
    const granularity: ReportGranularity =
      rawGran === "weekly" || rawGran === "quarterly" ? rawGran : "monthly";

    if (ctx.isVisitingDoctorOnly) {
      const startIso = istMonthStartIso();
      let q = ctx.admin
        .from("appointments")
        .select("status")
        .eq("organization_id", ctx.organizationId)
        .gte("starts_at", startIso);
      if (quickCtx.scopedResourceId) q = q.eq("resource_id", quickCtx.scopedResourceId);
      const { data } = await q;
      const list = data ?? [];
      const completed = list.filter((a) => a.status === "completed").length;
      const noShow = list.filter((a) => a.status === "no_show").length;
      return {
        output: {
          scope: "Visiting Doctor Chamber Summary (Month-to-date)",
          totalBooked: list.length,
          completed,
          noShow,
          noShowRatePct: list.length > 0 ? Math.round((noShow / list.length) * 100) : 0,
          tip:
            noShow > 0
              ? "Your chamber has missed visits this month — ask clinic admin to verify 2h WhatsApp reminders are enabled."
              : "Keep marking arrivals and completions cleanly on My Chambers for accurate tracking.",
        },
      };
    }

    const report = await fetchPeriodSummary(ctx.admin, ctx.organizationId, granularity);
    const m = report.metrics;
    const insights = generateStructuredAiInsights({
      funnel: {
        booked: m.funnel.booked,
        confirmed: m.funnel.confirmed,
        arrived: m.funnel.completed,
        completed: m.funnel.completed,
        noShow: m.funnel.noShow,
        cancelled: m.funnel.cancelled,
        completionRate: m.funnel.completionRate,
        noShowRate: m.funnel.noShowRate,
        cancellationRate: m.funnel.booked > 0 ? Math.round((m.funnel.cancelled / m.funnel.booked) * 100) : 0,
      },
      queue: {
        avgWaitTimeMinutes: m.operations.avgWaitMinutes ?? 0,
        maxWaitTimeMinutes: m.operations.maxWaitMinutes ?? 0,
        longWaitCount: (m.operations.avgWaitMinutes ?? 0) > 20 ? 3 : 0,
      },
      automation: {
        deliveryRate: m.automation.deliveryRate,
        readRate: m.automation.dispatched > 0 ? Math.round((m.automation.delivered / m.automation.dispatched) * 100) : 100,
        staffHoursSaved: m.automation.staffHoursSaved,
      },
      doctorUtilizationRate: m.operations.doctorUtilizationRate,
    });

    return {
      output: {
        granularity,
        periodLabel: report.periodLabel,
        funnel: m.funnel,
        automation: m.automation,
        avgWaitMinutes: m.operations.avgWaitMinutes,
        financialsInr: isOwnerOrAdmin(ctx)
          ? {
              grossRevenueInr: Math.round(m.financials.grossRevenuePaise / 100),
              onlineUpiInr: Math.round(m.financials.onlineRevenuePaise / 100),
              payAtClinicInr: Math.round(m.financials.clinicPayRevenuePaise / 100),
            }
          : undefined,
        geoAeo: report.geoAeo,
        topAchievements: m.topAchievements,
        operationalRecommendations: m.operationalRecommendations,
        aiDetectedAnomalies: insights.anomalies,
        dropOffAlerts: insights.dropOffAlerts,
        capacityRecommendations: insights.capacityRecommendations,
      },
    };
  }

  // =========================================================================
  // 6. ACTION CENTRE & OPS SUMMARY
  // =========================================================================
  if (toolName === "get_action_centre_and_ops_summary") {
    const [{ count: draftsCount }, { count: bookingReqCount }, { count: tasksCount }, { count: missedCallCount }] =
      await Promise.all([
        ctx.admin
          .from("ai_agent_drafts")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", ctx.organizationId)
          .eq("status", "pending_approval"),
        ctx.admin
          .from("whatsapp_booking_requests")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", ctx.organizationId)
          .eq("status", "pending_approval"),
        ctx.admin
          .from("patient_care_tasks")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", ctx.organizationId)
          .in("status", ["open", "in_progress"]),
        ctx.admin
          .from("operational_events")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", ctx.organizationId)
          .eq("event_source", "voice_carrier_recovery")
          .is("resolved_at", null),
      ]);

    return {
      output: {
        clinicName: ctx.organizationName,
        pendingAgentDrafts: draftsCount ?? 0,
        pendingWhatsappBookings: bookingReqCount ?? 0,
        openCareTasks: tasksCount ?? 0,
        unresolvedMissedCalls: missedCallCount ?? 0,
        waitlistWaiting: quickCtx.waitingCount,
      },
    };
  }

  // =========================================================================
  // 7. VACCINES & COLD-CHAIN STOCK ALERTS
  // =========================================================================
  if (toolName === "get_vaccine_and_coldchain_alerts") {
    const in30Days = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const [{ data: lots }, { data: drives }, { count: pendingDoses }] = await Promise.all([
      ctx.admin
        .from("vaccine_inventory_lots")
        .select("id, vaccine_name, lot_number, expiry_date, remaining_doses")
        .eq("organization_id", ctx.organizationId)
        .eq("active", true)
        .order("expiry_date", { ascending: true })
        .limit(50),
      ctx.admin
        .from("vaccine_drives")
        .select("id, title, drive_date, status")
        .eq("organization_id", ctx.organizationId)
        .order("drive_date", { ascending: false })
        .limit(5),
      ctx.admin
        .from("immunization_records")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.organizationId)
        .eq("status", "pending"),
    ]);

    const lotRows = (lots ?? []) as Array<Record<string, unknown>>;
    const expiringOrLow = lotRows.filter(
      (l) => String(l.expiry_date ?? "") <= in30Days || Number(l.remaining_doses ?? 0) <= 5
    );

    return {
      output: {
        activeLotsCount: lotRows.length,
        expiringWithin30dOrLowStock: expiringOrLow,
        recentDrives: drives ?? [],
        pendingScheduledDoses: pendingDoses ?? 0,
      },
    };
  }

  // =========================================================================
  // 8. PATIENT APPOINTMENT LOOKUP
  // =========================================================================
  if (toolName === "lookup_patient_appointments") {
    const raw = String(args.searchQuery ?? "").trim().slice(0, 80);
    if (!raw) return { output: { matches: [], note: "Empty search query." } };
    const safeLike = `%${raw.replace(/[%_]/g, "")}%`;

    let q = ctx.admin
      .from("appointments")
      .select("id, customer_name, customer_phone, starts_at, status, resource_id, resource:booking_resources(name)")
      .eq("organization_id", ctx.organizationId)
      .or(`customer_name.ilike.${safeLike},customer_phone.ilike.${safeLike}`)
      .order("starts_at", { ascending: false })
      .limit(10);

    if (ctx.isVisitingDoctorOnly && quickCtx.scopedResourceId) {
      q = q.eq("resource_id", quickCtx.scopedResourceId);
    }

    const { data } = await q;
    return {
      output: {
        matches: (data ?? []).map((m: Record<string, unknown>) => {
          const resObj = Array.isArray(m.resource) ? m.resource[0] : (m.resource as { name?: string } | null);
          return {
            name: m.customer_name,
            phone: m.customer_phone,
            startsAtIst: `${String(m.starts_at).slice(0, 10)} ${formatIstTime(String(m.starts_at))}`,
            doctor: resObj?.name || "Doctor",
            status: m.status,
          };
        }),
      },
    };
  }

  // =========================================================================
  // 9. CLINIC CUSTOM KNOWLEDGE RAG + SYNTHYCON FEATURE DOCS
  // =========================================================================
  if (toolName === "search_clinic_custom_knowledge") {
    const q = String(args.query ?? "").trim();
    const tenantDocs: Array<{ title: string; content: string }> = [];

    if (q) {
      try {
        const embedding = await createKnowledgeEmbedding(q, "QUESTION_ANSWERING");
        const { data: matchedDocs } = await ctx.admin.rpc("match_rag_knowledge_chunks", {
          query_embedding: vectorLiteral(embedding),
          match_threshold: 0.52,
          match_count: 4,
          p_organization_id: ctx.organizationId,
        });
        for (const d of matchedDocs ?? []) {
          tenantDocs.push({
            title: String(d.title || "Clinic Document"),
            content: String(d.content || "").slice(0, 700),
          });
        }
      } catch {
        // Non-blocking fallback
      }

      if (tenantDocs.length === 0) {
        const { data: rawDocs } = await ctx.admin
          .from("rag_knowledge_sources")
          .select("title, content")
          .eq("organization_id", ctx.organizationId)
          .limit(5);
        for (const d of rawDocs ?? []) {
          tenantDocs.push({
            title: String(d.title || "Clinic FAQ"),
            content: String(d.content || "").slice(0, 500),
          });
        }
      }
    }

    const platformCards = searchMasterKnowledge(q).slice(0, 2).map((c) => ({
      title: c.title,
      summary: c.what,
      how: c.how.slice(0, 3),
    }));

    return {
      output: {
        clinicCustomKnowledge: tenantDocs,
        synthyconFeatures: platformCards,
      },
    };
  }

  // =========================================================================
  // 10. EXECUTIVE AGENT SCANS (Admin Watchdog & Growth Officer)
  // =========================================================================
  if (toolName === "run_copilot_executive_scan") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Running Admin Agent or Growth Officer clinic-wide scans requires Clinic Owner or Admin access.",
        },
      };
    }
    const agent = String(args.agent ?? "admin").toLowerCase();
    if (agent === "growth") {
      const res = await runGrowthScanForOrg(ctx.admin, ctx.organizationId);
      return {
        output: {
          agent: "Growth Officer",
          draftsQueuedInActionCentre: res.draftsQueued,
          scenariosDetected: res.scenarios,
          nextStep: "Open /app/action-centre to review and approve drafted recalls or review replies.",
        },
      };
    }
    const res = await runAdminScanForOrg(ctx.admin, ctx.organizationId, {
      runSilentMaintenance: true,
      sendMorningBrief: false,
    });
    return {
      output: {
        agent: "Admin Agent Watchdog",
        silentRetriedReminders: res.silentRetriedReminders,
        draftsQueuedInActionCentre: res.draftsQueued,
        scenariosDetected: res.scenarios,
        nextStep: "Open /app/action-centre to review and click Approve on queued drafts.",
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 1: CANCEL APPOINTMENTS (Single Doctor A..J OR Whole Clinic)
  // =========================================================================
  if (toolName === "propose_cancel_all_appointments") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot cancel clinic appointments." } };
    }

    const dateKey = resolveDateKey(args.date);
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift))
      ? String(args.shift)
      : "full_day";
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId);

    if (args.doctorNameOrId && !doctor) {
      return {
        output: {
          error: `Could not match doctor "${String(args.doctorNameOrId)}". Available doctors: ${quickCtx.doctors.map((d) => d.name).join(", ")}.`,
        },
      };
    }

    const wantsSingleDoctor =
      ctx.isVisitingDoctorOnly ||
      String(args.scope ?? "") === "single_doctor" ||
      (Boolean(doctor) && quickCtx.clinicMode === "multi_specialty");

    const actionType: QuickActionType = wantsSingleDoctor ? "emergency_leave" : "clinic_closure";

    if (ctx.isVisitingDoctorOnly && String(args.scope ?? "") === "clinic_closure" && quickCtx.clinicMode === "multi_specialty") {
      return {
        output: {
          denied: true,
          reason:
            "As a Visiting Doctor, you can cancel/block only your own chamber appointments—whole-hospital closures require Clinic Admin access.",
        },
      };
    }

    const targetDoctor = doctor ?? quickCtx.doctors[0];
    const reason =
      String(args.reason ?? "").trim() ||
      (actionType === "clinic_closure"
        ? "Clinic closed / all appointments cancelled by management"
        : `Dr. ${targetDoctor?.name || "Doctor"} unavailable for scheduled session`);

    const payload: Record<string, unknown> = {
      date: dateKey,
      shift,
      reason,
      resourceId: targetDoctor?.id ?? "",
      locationId: quickCtx.locations[0]?.id ?? "",
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType,
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_${actionType}_${dateKey}_${shift}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType,
        title:
          actionType === "clinic_closure"
            ? `Confirm Whole-Clinic Closure (${dateKey})`
            : `Confirm Cancellation/Leave for ${targetDoctor?.name || "Doctor"} (${dateKey})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 2: SUBSTITUTE DOCTOR HANDOVER (Hospital Multi-Doctor)
  // =========================================================================
  if (toolName === "propose_substitute_handover") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Reassigning patients between hospital doctors requires Clinic Owner or Admin access.",
        },
      };
    }
    const fromDoc = matchDoctorId(quickCtx.doctors, args.fromDoctorNameOrId);
    const toDoc = matchDoctorId(quickCtx.allDoctors, args.toDoctorNameOrId);
    if (!fromDoc || !toDoc || fromDoc.id === toDoc.id) {
      return {
        output: {
          error: `Please provide two distinct active doctors. Available doctors: ${quickCtx.allDoctors.map((d) => d.name).join(", ")}.`,
        },
      };
    }
    const dateKey = resolveDateKey(args.date);
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift))
      ? String(args.shift)
      : "full_day";

    const payload: Record<string, unknown> = {
      resourceId: fromDoc.id,
      substituteResourceId: toDoc.id,
      date: dateKey,
      shift,
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: "substitute_doctor",
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_sub_${fromDoc.id}_${toDoc.id}_${dateKey}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: "substitute_doctor",
        title: `Reassign ${fromDoc.name} -> ${toDoc.name} (${dateKey})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 3: OPD DELAY
  // =========================================================================
  if (toolName === "propose_opd_delay") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot modify clinic schedule." } };
    }
    const delayMinutes = Math.max(10, Math.min(240, Number(args.delayMinutes ?? 30) || 30));
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId) ?? quickCtx.doctors[0];
    const payload: Record<string, unknown> = {
      resourceId: doctor?.id ?? "",
      locationId: quickCtx.locations[0]?.id ?? "",
      delayMinutes,
      manualWalkinAhead: Number(args.manualWalkinAhead ?? 0) || 0,
      reason: String(args.reason ?? "ongoing clinical session").trim(),
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: "opd_delay",
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_delay_${delayMinutes}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: "opd_delay",
        title: `Confirm +${delayMinutes}m OPD Delay (${doctor?.name || "Clinic"})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 4: OPEN EXTRA SLOTS + WAITLIST BACKFILL
  // =========================================================================
  if (toolName === "propose_open_extra_slots") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot open slots." } };
    }
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId) ?? quickCtx.doctors[0];
    const dateKey = resolveDateKey(args.date);
    const startTime = /^\d{2}:\d{2}$/.test(String(args.startTime ?? "")) ? String(args.startTime) : "17:00";
    const endTime = /^\d{2}:\d{2}$/.test(String(args.endTime ?? "")) ? String(args.endTime) : "19:00";
    const payload: Record<string, unknown> = {
      resourceId: doctor?.id ?? "",
      locationId: quickCtx.locations[0]?.id ?? "",
      date: dateKey,
      startTime,
      endTime,
      slotIntervalMinutes: Number(args.slotIntervalMinutes ?? 15) || 15,
      notifyWaitlist: args.notifyWaitlist !== false,
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: "extra_slots_waitlist",
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_extra_${dateKey}_${startTime}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: "extra_slots_waitlist",
        title: `Open Extra Slots (${doctor?.name || "Doctor"} · ${startTime}-${endTime})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 5: WALK-IN TOKEN
  // =========================================================================
  if (toolName === "propose_walk_in_token") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot issue walk-in tokens." } };
    }
    const patientName = String(args.patientName ?? "").trim();
    if (!patientName) return { output: { error: "Patient name is required." } };
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId) ?? quickCtx.doctors[0];
    const payload: Record<string, unknown> = {
      patientName,
      patientPhone: String(args.patientPhone ?? "").trim(),
      resourceId: doctor?.id ?? "",
      locationId: quickCtx.locations[0]?.id ?? "",
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: "walk_in_token",
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_walkin_${patientName}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: "walk_in_token",
        title: `Issue Walk-In Token for ${patientName} (${doctor?.name || "OPD"})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 6: LIVE QUEUE NUDGE
  // =========================================================================
  if (toolName === "propose_queue_nudge") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot update live queue." } };
    }
    const nowServingToken = Math.max(1, Number(args.nowServingToken ?? 1) || 1);
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId) ?? quickCtx.doctors[0];
    const payload: Record<string, unknown> = {
      resourceId: doctor?.id ?? "",
      locationId: quickCtx.locations[0]?.id ?? "",
      nowServingToken,
      manualWalkinAhead: Number(args.manualWalkinAhead ?? 0) || 0,
      notifyCount: Math.max(1, Math.min(8, Number(args.notifyCount ?? 3) || 3)),
    };

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: "queue_nudge",
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_nudge_${nowServingToken}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: "queue_nudge",
        title: `Update Now Serving #${nowServingToken} & Nudge (${doctor?.name || "OPD"})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // MUTATION STAGE 7: HEALTH CAMP / CARE PASS CATCH-UP
  // =========================================================================
  if (toolName === "propose_health_camp_or_care_pass") {
    const kind = String(args.kind ?? "") === "health_camp" ? "health_camp" : "care_pass_blast";
    if (kind === "health_camp" && !isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Health camp broadcasts require Clinic Owner or Admin access.",
        },
      };
    }
    const dateKey = resolveDateKey(args.date);
    const payload: Record<string, unknown> =
      kind === "health_camp"
        ? {
            title: String(args.title ?? "Preventive Health Checkup Camp").trim(),
            date: dateKey,
            segment: String(args.segment ?? "all_consented"),
            message: String(args.message ?? "").trim(),
          }
        : {};

    const preview = await runQuickAction({
      admin: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      userId: ctx.userId,
      isVisitingDoctorOnly: ctx.isVisitingDoctorOnly,
      doctorProfileId: ctx.doctorProfileId,
      actionType: kind,
      mode: "preview",
      payload,
    });

    const idempotencyKey = `copilot_${kind}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: {
        id: idempotencyKey,
        actionType: kind,
        title:
          kind === "health_camp"
            ? `Confirm Health Camp Broadcast (${String(payload.title)})`
            : "Confirm Care Pass Catch-Up Blast (Today's Visitors)",
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  return { output: { error: `Unknown tool: ${toolName}` } };
}
