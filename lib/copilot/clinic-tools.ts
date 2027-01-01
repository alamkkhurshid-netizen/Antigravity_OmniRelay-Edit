import type { SupabaseClient } from "@supabase/supabase-js";
import { runAdminScanForOrg } from "@/lib/agents/admin-scanner";
import { getClinicBookingUrl } from "@/lib/agents/draft-helpers";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { generateStructuredAiInsights } from "@/lib/analytics/ai-insights";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { getWalletBalance, isBillingActive } from "@/lib/billing/wallet";
import { signCopilotProposal, type CopilotExecutableAction } from "@/lib/copilot/proposal-token";
import { searchMasterKnowledge } from "@/lib/omni-relay-knowledge-corpus";
import {
  runQuickAction,
  todayIstDateKey,
  type QuickActionPreviewResult,
} from "@/lib/quick-actions/engine";
import { createKnowledgeEmbedding, vectorLiteral } from "@/lib/rag-embeddings";
import { fetchPeriodSummary, type ReportGranularity } from "@/lib/reports/period-summary";
import {
  EXTENDED_COPILOT_TOOL_DECLARATIONS,
  EXTENDED_COPILOT_TOOL_NAMES,
  executeExtendedCopilotProposalTool,
} from "@/lib/copilot/extended-tools";
import { lookupKnownOperationalError } from "@/lib/copilot/error-explainer";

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
  actionType: CopilotExecutableAction;
  title: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  proposalToken: string;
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

function maskPhone(phone?: string | null): string | null {
  const raw = String(phone ?? "").trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 6) return "***";
  return `******${digits.slice(-4)}`;
}

function formatLocationAddress(addr: unknown): string | null {
  if (!addr) return null;
  if (typeof addr === "string") return addr.trim() || null;
  if (typeof addr === "object") {
    const obj = addr as Record<string, unknown>;
    const parts = [obj.line1, obj.line2, obj.street, obj.locality, obj.city, obj.state, obj.postal_code, obj.pincode]
      .map((p) => String(p ?? "").trim())
      .filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : JSON.stringify(obj);
  }
  return String(addr);
}

function sanitizePostgrestFilterText(raw: string): string {
  return raw.replace(/[%_,().*'"\\]/g, " ").trim().slice(0, 80);
}

function resolveDateKey(raw?: unknown): string {
  const s = String(raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return todayIstDateKey();
}

function istMonthStartIso(): string {
  const today = todayIstDateKey();
  return new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`).toISOString();
}

function isOwnerOrAdmin(ctx: CopilotActorContext): boolean {
  return !ctx.isVisitingDoctorOnly && ["owner", "admin"].includes(String(ctx.memberRole ?? "").toLowerCase());
}

function matchDoctorStrict(
  doctors: Array<{ id: string; name: string }>,
  doctorQuery?: unknown
): {
  matched: { id: string; name: string } | null;
  ambiguous?: Array<{ id: string; name: string }>;
  emptyQueryError?: boolean;
} {
  if (doctorQuery === undefined || doctorQuery === null || String(doctorQuery).trim() === "") {
    return { matched: null };
  }
  const q = String(doctorQuery).trim().toLowerCase();
  const exactId = doctors.find((d) => d.id === String(doctorQuery).trim());
  if (exactId) return { matched: exactId };

  const cleanQ = q.replace(/^dr\.?\s*/i, "").trim();
  if (cleanQ.length < 1) {
    return { matched: null, emptyQueryError: true };
  }

  const exactName = doctors.find((d) => d.name.replace(/^dr\.?\s*/i, "").trim().toLowerCase() === cleanQ);
  if (exactName) return { matched: exactName };

  const partial = doctors.filter((d) => d.name.toLowerCase().includes(cleanQ));
  if (partial.length === 1) return { matched: partial[0] };
  if (partial.length > 1) return { matched: null, ambiguous: partial };
  return { matched: null };
}

function resolveLocationSelection(
  locations: Array<{ id: string; name: string }>,
  locationQuery: unknown,
  allowAllBranches: boolean
): {
  locationId: string | null;
  locationLabel: string;
  needsBranchClarification?: Array<{ id: string; name: string }>;
  notFound?: boolean;
} {
  const raw = String(locationQuery ?? "").trim();
  if (raw.toLowerCase() === "all" && allowAllBranches) {
    return { locationId: null, locationLabel: "All Hospital Branches" };
  }
  if (raw) {
    const byId = locations.find((l) => l.id === raw);
    if (byId) return { locationId: byId.id, locationLabel: byId.name };
    const partial = locations.filter((l) => l.name.toLowerCase().includes(raw.toLowerCase()));
    if (partial.length === 1) return { locationId: partial[0].id, locationLabel: partial[0].name };
    if (partial.length > 1) {
      return { locationId: null, locationLabel: raw, needsBranchClarification: partial };
    }
    return { locationId: null, locationLabel: raw, notFound: true };
  }

  if (locations.length <= 1) {
    return {
      locationId: locations[0]?.id ?? null,
      locationLabel: locations[0]?.name ?? "Primary Clinic",
    };
  }
  if (allowAllBranches) {
    return { locationId: null, locationLabel: `All ${locations.length} Branches` };
  }
  return {
    locationId: locations[0]?.id ?? null,
    locationLabel: locations[0]?.name ?? "Branch 1",
    needsBranchClarification: locations,
  };
}

async function resolveScopedClinicEntities(ctx: CopilotActorContext) {
  const [docsRes, locsRes, linkRes] = await Promise.all([
    ctx.admin
      .from("booking_resources")
      .select("id, name, active")
      .eq("organization_id", ctx.organizationId)
      .eq("active", true)
      .order("name", { ascending: true }),
    ctx.admin
      .from("business_locations")
      .select("id, name, address, phone, google_maps_url, active")
      .eq("organization_id", ctx.organizationId)
      .eq("active", true)
      .order("name", { ascending: true }),
    ctx.isVisitingDoctorOnly && ctx.doctorProfileId
      ? ctx.admin
          .from("doctor_clinic_links")
          .select("resource_id")
          .eq("organization_id", ctx.organizationId)
          .eq("doctor_id", ctx.doctorProfileId)
          .eq("status", "active")
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (docsRes.error) throw new Error(`Failed to fetch active doctors: ${docsRes.error.message}`);
  if (locsRes.error) throw new Error(`Failed to fetch clinic locations: ${locsRes.error.message}`);

  const allDoctors = (docsRes.data ?? []).map((d) => ({
    id: String(d.id),
    name: String(d.name || "Doctor"),
  }));
  const scopedResourceId = linkRes?.data?.resource_id ? String(linkRes.data.resource_id) : null;

  // Fail-closed: unlinked visiting doctor sees zero doctors
  const doctors = ctx.isVisitingDoctorOnly
    ? scopedResourceId
      ? allDoctors.filter((d) => d.id === scopedResourceId)
      : []
    : allDoctors;

  const locations = (locsRes.data ?? []).map((l) => ({
    id: String(l.id),
    name: String(l.name || "Clinic Branch"),
    address: formatLocationAddress(l.address),
    phone: l.phone ? String(l.phone) : null,
    googleMapsUrl: l.google_maps_url ? String(l.google_maps_url) : null,
  }));

  return {
    allDoctors,
    doctors,
    locations,
    scopedResourceId,
    clinicMode: allDoctors.length <= 1 ? ("single_owner" as const) : ("multi_specialty" as const),
  };
}

function buildProposal(
  ctx: CopilotActorContext,
  actionType: CopilotExecutableAction,
  title: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  preview: QuickActionPreviewResult
): CopilotPendingProposal {
  const proposalToken = signCopilotProposal({
    organizationId: ctx.organizationId,
    userId: ctx.userId,
    actionType,
    payload,
    idempotencyKey,
  });
  return {
    id: idempotencyKey,
    actionType,
    title,
    payload,
    idempotencyKey,
    proposalToken,
    preview,
  };
}

export const COPILOT_TOOL_DECLARATIONS = [
  // ---- READ & ANALYZE TOOLS ----
  {
    name: "get_clinic_day_snapshot",
    description:
      "Get live appointment counts (confirmed, arrived, in_consultation, completed, no_show, cancelled, rescheduling_required), per-doctor breakdown for multi-doctor hospitals, waitlist count, schedule blocks, and queue delays for YYYY-MM-DD (defaults to today IST).",
    parameters: {
      type: "OBJECT",
      properties: {
        date: { type: "STRING", description: "YYYY-MM-DD date in IST (default today)." },
        doctorNameOrId: { type: "STRING", description: "Optional doctor name/ID (e.g. 'Doctor A')." },
        locationNameOrId: { type: "STRING", description: "Optional branch name/ID." },
      },
    },
  },
  {
    name: "get_hospital_deep_profile",
    description:
      "Get clinic/hospital branches (address, phone, Google Maps link), named doctors & active weekly shifts, services with INR prices/durations, and booking URL.",
  },
  {
    name: "get_wallet_and_voice_balance",
    description:
      "Get prepaid wallet balance (INR & paise), low-balance thresholds, active SaaS plan, Voice AI included minutes vs used/remaining, and overage rate (Owner/Admin only).",
  },
  {
    name: "get_monthly_whatsapp_cost",
    description:
      "Get month-to-date WhatsApp messaging count & cost (INR) broken down by Utility, Marketing, Free 24h Window, and unconfigured-rate items, plus live vs shadow billing status (Owner/Admin only).",
  },
  {
    name: "get_clinic_analytics_and_recommendations",
    description:
      "Get weekly, monthly, or quarterly clinic performance metrics (completion %, no-show %, queue wait, delivery rate, revenue split, GEO/AEO visibility) plus quantified recommendations on what to improve.",
    parameters: {
      type: "OBJECT",
      properties: {
        granularity: { type: "STRING", description: "weekly, monthly, or quarterly (default monthly)." },
      },
    },
  },
  {
    name: "get_action_centre_and_ops_summary",
    description:
      "Inspect pending Action Centre items: AI drafts (with IDs/headlines), WhatsApp booking requests, open/overdue care tasks, missed-call logs & caller details, and failed reminders.",
  },
  {
    name: "get_reviews_and_geo_details",
    description:
      "Inspect synced Google Business Profile reviews (ratings & comments), GBP connection status, private patient feedback, and latest GEO/AEO AI Search visibility audit scores (Owner/Admin only).",
  },
  {
    name: "get_campaigns_and_waitlist_summary",
    description:
      "Inspect recent WhatsApp/Marketing campaigns (status, sent/delivered/failed counts), active Care Plans count, and waiting patients on the appointment waitlist.",
  },
  {
    name: "get_vaccine_and_coldchain_alerts",
    description:
      "Check active cold-chain vaccine lots (expiring <=30d or low doses_remaining <=5), recent vaccination drives, and due/scheduled/overdue immunization records.",
  },
  {
    name: "lookup_patient_appointments",
    description: "Search appointments by patient name or mobile number digits (returns masked phone for safety + appointment ID).",
    parameters: {
      type: "OBJECT",
      properties: {
        searchQuery: { type: "STRING", description: "Patient full/partial name or mobile digits." },
      },
      required: ["searchQuery"],
    },
  },
  {
    name: "search_clinic_custom_knowledge",
    description:
      "Search this clinic/hospital's approved custom Knowledge Base items (/app/knowledge) and Synthycon platform capabilities.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: { type: "STRING", description: "Topic or question." },
      },
      required: ["query"],
    },
  },
  // ---- EXECUTIVE SCAN TRIGGERS ----
  {
    name: "run_copilot_executive_scan",
    description:
      "Run Admin Agent watchdog or Growth Officer scan to surface prioritized action drafts in Action Centre without mutating reminders automatically (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        agent: { type: "STRING", description: "admin or growth (default admin)." },
      },
      required: ["agent"],
    },
  },
  // ---- MUTATION PREVIEW TOOLS (ALL REQUIRE SIGNED CONFIRM CARD) ----
  {
    name: "propose_cancel_all_appointments",
    description:
      "Stage a signed PREVIEW card to block & reschedule/cancel bookings for a single doctor (e.g. Doctor A wants to cancel today) OR close the clinic/branch. Checks multi-doctor & multi-branch ambiguity before creating preview.",
    parameters: {
      type: "OBJECT",
      properties: {
        date: { type: "STRING", description: "YYYY-MM-DD in IST (default today)." },
        shift: { type: "STRING", description: "full_day, morning, or evening (default full_day)." },
        scope: { type: "STRING", description: "single_doctor or clinic_closure." },
        doctorNameOrId: { type: "STRING", description: "Doctor name/ID (e.g. 'Doctor A')." },
        locationNameOrId: { type: "STRING", description: "Branch name/ID or 'ALL' for all branches." },
        reason: { type: "STRING", description: "Patient-safe notice reason." },
      },
    },
  },
  {
    name: "propose_single_appointment_action",
    description:
      "Stage a signed PREVIEW card to cancel or reschedule ONE specific patient's appointment by appointmentId (look up via lookup_patient_appointments first).",
    parameters: {
      type: "OBJECT",
      properties: {
        appointmentId: { type: "STRING", description: "Exact appointment UUID." },
        operation: { type: "STRING", description: "cancel or reschedule." },
        newStartsAtIso: { type: "STRING", description: "New ISO start timestamp when rescheduling." },
        reason: { type: "STRING", description: "Short reason." },
      },
      required: ["appointmentId", "operation"],
    },
  },
  {
    name: "propose_substitute_handover",
    description: "Stage a signed PREVIEW card to move appointments from one doctor to a covering doctor (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        fromDoctorNameOrId: { type: "STRING", description: "Doctor stepping away." },
        toDoctorNameOrId: { type: "STRING", description: "Covering substitute doctor." },
        date: { type: "STRING", description: "YYYY-MM-DD in IST (default today)." },
        shift: { type: "STRING", description: "full_day, morning, or evening (default full_day)." },
      },
      required: ["fromDoctorNameOrId", "toDoctorNameOrId"],
    },
  },
  {
    name: "propose_opd_delay",
    description: "Stage a signed PREVIEW card for OPD delay (+10..240 mins), Voice AI warning, and patient alerts.",
    parameters: {
      type: "OBJECT",
      properties: {
        delayMinutes: { type: "INTEGER", description: "Delay minutes." },
        reason: { type: "STRING", description: "Short reason." },
        manualWalkinAhead: { type: "INTEGER", description: "Manual walk-ins ahead." },
        doctorNameOrId: { type: "STRING", description: "Target doctor name/ID." },
        locationNameOrId: { type: "STRING", description: "Target branch name/ID." },
      },
      required: ["delayMinutes"],
    },
  },
  {
    name: "propose_open_extra_slots",
    description: "Stage a signed PREVIEW card to open extra doctor hours and ping waiting-list patients.",
    parameters: {
      type: "OBJECT",
      properties: {
        doctorNameOrId: { type: "STRING", description: "Doctor name/ID." },
        locationNameOrId: { type: "STRING", description: "Branch name/ID." },
        date: { type: "STRING", description: "YYYY-MM-DD IST." },
        startTime: { type: "STRING", description: "HH:mm 24h IST." },
        endTime: { type: "STRING", description: "HH:mm 24h IST." },
        slotIntervalMinutes: { type: "INTEGER", description: "Slot length in minutes." },
        notifyWaitlist: { type: "BOOLEAN", description: "Ping waiting list (default true)." },
      },
      required: ["startTime", "endTime"],
    },
  },
  {
    name: "propose_walk_in_token",
    description: "Stage a signed confirmation card to create a conflict-free walk-in patient queue token.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientName: { type: "STRING", description: "Walk-in patient full name." },
        patientPhone: { type: "STRING", description: "Optional mobile digits." },
        doctorNameOrId: { type: "STRING", description: "Doctor name/ID." },
        locationNameOrId: { type: "STRING", description: "Branch name/ID." },
      },
      required: ["patientName"],
    },
  },
  {
    name: "propose_queue_nudge",
    description: "Stage a signed PREVIEW card to update 'Now Serving #' and alert next waiting patients.",
    parameters: {
      type: "OBJECT",
      properties: {
        nowServingToken: { type: "INTEGER", description: "Current token being served." },
        manualWalkinAhead: { type: "INTEGER", description: "Manual walk-ins ahead." },
        notifyCount: { type: "INTEGER", description: "How many next patients to notify (1-8)." },
        doctorNameOrId: { type: "STRING", description: "Doctor name/ID." },
      },
      required: ["nowServingToken"],
    },
  },
  {
    name: "propose_health_camp_or_care_pass",
    description: "Stage a signed PREVIEW card for Health Camp broadcast (Owner/Admin) or End-of-Day Care Pass catch-up.",
    parameters: {
      type: "OBJECT",
      properties: {
        kind: { type: "STRING", description: "health_camp or care_pass_blast." },
        title: { type: "STRING", description: "Camp title." },
        date: { type: "STRING", description: "Camp YYYY-MM-DD date." },
        segment: { type: "STRING", description: "all_consented, recent_90d, or chronic." },
        message: { type: "STRING", description: "Custom camp details." },
      },
      required: ["kind"],
    },
  },
  {
    name: "propose_approve_or_reject_draft",
    description: "Stage a signed confirmation card to approve or reject a specific pending AI Agent draft by draftId (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        draftId: { type: "STRING", description: "Exact ai_agent_drafts UUID." },
        decision: { type: "STRING", description: "approve or reject." },
        reason: { type: "STRING", description: "Optional feedback note." },
      },
      required: ["draftId", "decision"],
    },
  },
  {
    name: "propose_roster_dispatch",
    description: "Stage a signed confirmation card to preview & send daily schedule rosters to opted-in doctors (Owner/Admin only).",
    parameters: {
      type: "OBJECT",
      properties: {
        date: { type: "STRING", description: "YYYY-MM-DD IST (default today)." },
      },
    },
  },
  {
    name: "get_patient_mom_and_followups",
    description:
      "Read a patient's latest Consultation MoM summary (follow_up_plan, suggested_follow_up_days, recommended_tests, vitals_to_monitor) and active scheduled AI Voice/WhatsApp follow-ups by patient name or mobile digits.",
    parameters: {
      type: "OBJECT",
      properties: {
        searchQuery: { type: "STRING", description: "Patient full/partial name or mobile digits." },
      },
      required: ["searchQuery"],
    },
  },
  {
    name: "propose_schedule_followup_from_mom",
    description:
      "Stage a signed confirmation card to schedule an automated Day N-1 AI Voice Booking Call + WhatsApp reminder + optional pre-visit Lab Prep reminder for a patient based on doctor's instructions or latest MoM.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientId: { type: "STRING", description: "Patient UUID from patient_profiles." },
        followUpDays: { type: "NUMBER", description: "Days from today for target review visit (e.g. 10)." },
        doctorName: { type: "STRING", description: "Optional doctor name." },
        reason: { type: "STRING", description: "Reason or tests advised before review." },
        preferredLanguage: { type: "STRING", description: "Optional language code (en, hi, bn, mr, ta, te, kn, ml, gu, pa, ur)." },
        enableVoiceCall: { type: "BOOLEAN", description: "Schedule Day N-1 outbound Maya booking call (default true)." },
      },
      required: ["patientId", "followUpDays"],
    },
  },
  ...EXTENDED_COPILOT_TOOL_DECLARATIONS,
];

export async function executeCopilotTool(
  ctx: CopilotActorContext,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ output: unknown; pendingProposal?: CopilotPendingProposal }> {
  // Fail-closed guard for unlinked Visiting Doctors across ALL Copilot tools
  const entities = await resolveScopedClinicEntities(ctx);
  if (ctx.isVisitingDoctorOnly && !entities.scopedResourceId) {
    return {
      output: {
        denied: true,
        reason:
          "Your Visiting Doctor profile does not have an active chamber link in doctor_clinic_links. Contact Clinic Admin.",
      },
    };
  }

  // =========================================================================
  // 1. LIVE CLINIC / HOSPITAL DAY SNAPSHOT
  // =========================================================================
  if (toolName === "get_clinic_day_snapshot") {
    const dateKey = resolveDateKey(args.date);
    const startIso = new Date(`${dateKey}T00:00:00+05:30`).toISOString();
    const endIso = new Date(`${dateKey}T23:59:59+05:30`).toISOString();

    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.emptyQueryError) {
      return { output: { error: "Provide a specific doctor name.", availableDoctors: entities.doctors.map((d) => d.name) } };
    }
    if (docMatch.ambiguous) {
      return {
        output: {
          ambiguousDoctor: true,
          message: "Multiple doctors matched. Ask the user to clarify which doctor.",
          candidates: docMatch.ambiguous.map((d) => d.name),
        },
      };
    }
    if (args.doctorNameOrId && !docMatch.matched) {
      return {
        output: {
          notFound: true,
          message: `No active doctor matching "${String(args.doctorNameOrId)}" in ${ctx.organizationName}.`,
          availableDoctors: entities.doctors.map((d) => d.name),
        },
      };
    }

    const locChoice = resolveLocationSelection(entities.locations, args.locationNameOrId, true);
    if (locChoice.notFound) {
      return {
        output: {
          notFound: true,
          message: `No branch matching "${locChoice.locationLabel}" found.`,
          availableLocations: entities.locations.map((l) => l.name),
        },
      };
    }

    let apptQ = ctx.admin
      .from("appointments")
      .select(
        "id, resource_id, location_id, customer_name, starts_at, status, source, resource:booking_resources(name), service:organization_services(name)"
      )
      .eq("organization_id", ctx.organizationId)
      .gte("starts_at", startIso)
      .lte("starts_at", endIso)
      .order("starts_at", { ascending: true })
      .limit(500);

    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      apptQ = apptQ.eq("resource_id", entities.scopedResourceId);
    } else if (docMatch.matched) {
      apptQ = apptQ.eq("resource_id", docMatch.matched.id);
    }
    if (locChoice.locationId) {
      apptQ = apptQ.eq("location_id", locChoice.locationId);
    }

    let waitQ = ctx.admin
      .from("appointment_waitlist")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.organizationId)
      .eq("status", "waiting");
    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      waitQ = waitQ.eq("resource_id", entities.scopedResourceId);
    }

    const [apptRes, excRes, liveRes, waitRes] = await Promise.all([
      apptQ,
      ctx.admin
        .from("schedule_exceptions")
        .select("id, exception_type, reason, starts_at, ends_at, resource_id, location_id")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "active")
        .lt("starts_at", endIso)
        .gt("ends_at", startIso),
      ctx.admin
        .from("live_queue_state")
        .select("resource_id, now_serving_token, delay_minutes, delay_reason, manual_walkin_ahead")
        .eq("organization_id", ctx.organizationId)
        .eq("queue_date", dateKey),
      waitQ,
    ]);

    if (apptRes.error) throw new Error(`Failed reading appointments snapshot: ${apptRes.error.message}`);

    const rows = (apptRes.data ?? []) as Array<Record<string, unknown>>;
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
        clinicMode: entities.clinicMode,
        date: dateKey,
        branchFilter: locChoice.locationLabel,
        filteredDoctor: docMatch.matched?.name ?? (ctx.isVisitingDoctorOnly ? entities.doctors[0]?.name : "All Doctors"),
        totalRows: rows.length,
        truncatedAt500: rows.length >= 500,
        activeAndCompletedPatients: activeAndCompleted,
        statusBreakdown: statusCounts,
        perDoctorBreakdown: Object.values(byDoctor),
        waitlistWaitingCount: waitRes.count ?? 0,
        activeBlocks: excRes.data ?? [],
        liveQueueDelays: liveRes.data ?? [],
        appointmentsPreview: rows.slice(0, 15).map((r) => {
          const resObj = Array.isArray(r.resource) ? r.resource[0] : (r.resource as { name?: string } | null);
          const svcObj = Array.isArray(r.service) ? r.service[0] : (r.service as { name?: string } | null);
          return {
            appointmentId: r.id,
            patientName: r.customer_name || "Patient",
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
  // 2. HOSPITAL DEEP PROFILE (Fixed schema: google_maps_url, price_paise, active rules)
  // =========================================================================
  if (toolName === "get_hospital_deep_profile") {
    const today = todayIstDateKey();
    let rulesQ = ctx.admin
      .from("availability_rules")
      .select("resource_id, location_id, weekday, start_time, end_time, effective_from, effective_to")
      .eq("organization_id", ctx.organizationId)
      .eq("active", true)
      .order("weekday")
      .order("start_time");

    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      rulesQ = rulesQ.eq("resource_id", entities.scopedResourceId);
    }

    const [orgRes, rulesRes, svcRes, bookingUrl] = await Promise.all([
      ctx.admin.from("organizations").select("id, name, extra").eq("id", ctx.organizationId).maybeSingle(),
      rulesQ,
      ctx.admin
        .from("organization_services")
        .select("id, name, duration_minutes, price_paise")
        .eq("organization_id", ctx.organizationId)
        .eq("active", true)
        .eq("booking_enabled", true)
        .limit(50),
      getClinicBookingUrl(ctx.admin, ctx.organizationId),
    ]);

    if (orgRes.error) throw new Error(`Failed loading organization profile: ${orgRes.error.message}`);
    if (rulesRes.error) throw new Error(`Failed loading doctor schedules: ${rulesRes.error.message}`);

    const rulesByDoc = new Map<string, string[]>();
    for (const r of (rulesRes.data ?? []) as Array<Record<string, unknown>>) {
      const effTo = r.effective_to ? String(r.effective_to) : null;
      if (effTo && effTo < today) continue;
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
        },
        clinicMode: entities.clinicMode,
        totalActiveDoctors: entities.doctors.length,
        bookingUrl,
        doctors: entities.doctors.map((d) => ({
          id: d.id,
          name: d.name,
          weeklyShifts: rulesByDoc.get(d.id) ?? [],
        })),
        locations: entities.locations,
        services: (svcRes.data ?? []).map((s) => ({
          name: s.name,
          durationMinutes: Number(s.duration_minutes ?? 15),
          priceInr: Number(((Number(s.price_paise ?? 0) || 0) / 100).toFixed(2)),
        })),
      },
    };
  }

  // =========================================================================
  // 3. WALLET BALANCE & VOICE QUOTA (Owner/Admin Only)
  // =========================================================================
  if (toolName === "get_wallet_and_voice_balance") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Prepaid wallet balance and Voice AI billing quotas require Clinic Owner or Admin access.",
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
          aiVoiceEnabled: voiceQuota.reason !== "PLAN_VOICE_DISABLED",
          includedQuotaMinutes: voiceQuota.quotaMinutes,
          minutesUsed: voiceQuota.minutesUsed,
          remainingIncludedMinutes: voiceQuota.remainingIncludedMinutes,
          overageRateInrPerMin: voiceQuota.overageRateInr,
          statusReason: voiceQuota.reason,
        },
        subscription: {
          planId: entRes.data?.plan_id ?? voiceQuota.planId,
          status: entRes.data?.status ?? "trialing",
          trialEndsAt: entRes.data?.trial_ends_at ?? null,
          currentPeriodEnd: entRes.data?.current_period_end ?? null,
          conversationsQuota: entRes.data?.conversations_quota ?? null,
          pricingTier: tierRes.data?.tier_name ?? "standard",
          metaApiMarkupPercentage: tierRes.data?.markup_percentage ?? 0,
        },
      },
    };
  }

  // =========================================================================
  // 4. MONTHLY WHATSAPP COST (Accurate Billing Mode & Zero-Rate Separation)
  // =========================================================================
  if (toolName === "get_monthly_whatsapp_cost") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Monthly WhatsApp billing costs require Clinic Owner or Admin access.",
        },
      };
    }

    const monthStart = istMonthStartIso();
    const [usageRes, activeBilling] = await Promise.all([
      ctx.admin
        .from("operational_usage_events")
        .select("message_category, delivery_status, estimated_total_paise, source_type, occurred_at")
        .eq("organization_id", ctx.organizationId)
        .gte("occurred_at", monthStart)
        .limit(5000),
      isBillingActive(ctx.organizationId),
    ]);

    if (usageRes.error) {
      throw new Error(`Failed reading WhatsApp usage ledger: ${usageRes.error.message}`);
    }

    const rows = (usageRes.data ?? []) as Array<Record<string, unknown>>;
    let totalPaise = 0;
    let utilityPaise = 0;
    let marketingPaise = 0;
    let utilityCount = 0;
    let marketingCount = 0;
    let serviceFreeCount = 0;
    let unconfiguredRateCount = 0;
    let deliveredOrSentCount = 0;
    let failedCount = 0;

    for (const r of rows) {
      const cat = String(r.message_category ?? "utility").toLowerCase();
      const paise = Number(r.estimated_total_paise ?? 0) || 0;
      const status = String(r.delivery_status ?? "").toLowerCase();
      if (status === "failed") {
        failedCount++;
        continue;
      }
      if (status === "delivered" || status === "read" || status === "sent") {
        deliveredOrSentCount++;
      }
      totalPaise += paise;
      if (cat === "service") {
        serviceFreeCount++;
      } else if (cat === "marketing") {
        marketingCount++;
        marketingPaise += paise;
        if (paise === 0) unconfiguredRateCount++;
      } else {
        utilityCount++;
        utilityPaise += paise;
        if (paise === 0) unconfiguredRateCount++;
      }
    }

    return {
      output: {
        clinicName: ctx.organizationName,
        monthStartIst: monthStart.slice(0, 10),
        totalEventsTracked: rows.length,
        truncatedAt5000: rows.length >= 5000,
        deliveredOrSentCount,
        failedCount,
        totalEstimatedCostInr: Number((totalPaise / 100).toFixed(2)),
        breakdown: {
          utility: { count: utilityCount, costInr: Number((utilityPaise / 100).toFixed(2)) },
          marketing: { count: marketingCount, costInr: Number((marketingPaise / 100).toFixed(2)) },
          service24hWindowFree: { count: serviceFreeCount, costInr: 0 },
          unconfiguredRateCardMessages: unconfiguredRateCount,
        },
        billingMode: activeBilling ? "Live Operational Wallet Active" : "Shadow Pilot Mode (Evidence Tracking)",
      },
    };
  }

  // =========================================================================
  // 5. CLINIC ANALYTICS & RECOMMENDATIONS (Fixed params object + Real Metrics)
  // =========================================================================
  if (toolName === "get_clinic_analytics_and_recommendations") {
    const rawGran = String(args.granularity ?? "monthly").toLowerCase();
    const granularity: ReportGranularity =
      rawGran === "weekly" || rawGran === "quarterly" ? rawGran : "monthly";

    if (ctx.isVisitingDoctorOnly) {
      const startIso = istMonthStartIso();
      const { data, error } = await ctx.admin
        .from("appointments")
        .select("status")
        .eq("organization_id", ctx.organizationId)
        .eq("resource_id", entities.scopedResourceId!)
        .gte("starts_at", startIso);
      if (error) throw new Error(`Failed reading chamber analytics: ${error.message}`);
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
              ? "Your chamber has missed visits this month — ask Clinic Admin to verify 2h interactive WhatsApp reminders are enabled."
              : "Mark patient arrivals and completions on My Chambers consistently for accurate trends.",
        },
      };
    }

    const report = await fetchPeriodSummary({
      supabase: ctx.admin,
      organizationId: ctx.organizationId,
      organizationName: ctx.organizationName,
      granularity,
    });
    const m = report.metrics;
    const realReadRate =
      m.automation.dispatched > 0
        ? Math.round((m.automation.read / m.automation.dispatched) * 100)
        : 0;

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
        longWaitCount: 0,
      },
      automation: {
        deliveryRate: m.automation.deliveryRate,
        readRate: realReadRate,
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
  // 6. ACTION CENTRE, DRAFTS & MISSED CALLS (Stage 2 Detailed Inspection)
  // =========================================================================
  if (toolName === "get_action_centre_and_ops_summary") {
    if (ctx.isVisitingDoctorOnly) {
      const { count } = await ctx.admin
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.organizationId)
        .eq("resource_id", entities.scopedResourceId!)
        .eq("status", "rescheduling_required");
      return {
        output: {
          scope: "Visiting Doctor Action Items",
          reschedulingRequiredCount: count ?? 0,
          note: "Hospital-wide Action Centre drafts and missed-call queues are restricted to Clinic Staff/Admins.",
        },
      };
    }

    const [draftsRes, bookingReqRes, tasksRes, missedEventsRes, allOpsEventsRes, voiceLogsRes, failedRemRes] = await Promise.all([
      ctx.admin
        .from("ai_agent_drafts")
        .select("id, agent_role, proposed_action, impact_summary, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "pending_approval")
        .order("created_at", { ascending: false })
        .limit(10),
      ctx.admin
        .from("whatsapp_booking_requests")
        .select("id, patient_name, starts_at, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "pending_approval")
        .order("created_at", { ascending: false })
        .limit(10),
      ctx.admin
        .from("patient_care_tasks")
        .select("id, title, priority, due_at, status")
        .eq("organization_id", ctx.organizationId)
        .in("status", ["open", "in_progress"])
        .order("due_at", { ascending: true })
        .limit(10),
      ctx.admin
        .from("operational_events")
        .select("id, safe_message, severity, error_code, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("event_source", "voice_carrier_recovery")
        .is("resolved_at", null)
        .order("created_at", { ascending: false })
        .limit(10),
      isOwnerOrAdmin(ctx)
        ? ctx.admin
            .from("operational_events")
            .select("id, event_source, severity, error_code, safe_message, created_at")
            .eq("organization_id", ctx.organizationId)
            .is("resolved_at", null)
            .order("created_at", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [], error: null }),
      ctx.admin
        .from("voice_call_logs")
        .select("id, contact_phone, outcome, duration_seconds, summary, created_at")
        .eq("org_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(8),
      ctx.admin
        .from("reminder_events")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.organizationId)
        .eq("status", "failed"),
    ]);

    if (draftsRes.error) console.error("[Copilot drafts error]:", draftsRes.error.message);
    if (bookingReqRes.error) console.error("[Copilot bookingReq error]:", bookingReqRes.error.message);
    if (allOpsEventsRes.error) console.error("[Copilot opsEvents error]:", allOpsEventsRes.error.message);
    if (voiceLogsRes.error) console.error("[Copilot voiceLogs error]:", voiceLogsRes.error.message);

    const enrichedOpsEvents = (allOpsEventsRes.data ?? []).map((ev) => {
      const known = lookupKnownOperationalError(String(ev.event_source ?? ""), String(ev.error_code ?? ""));
      return {
        id: ev.id,
        eventSource: ev.event_source,
        severity: ev.severity,
        errorCode: ev.error_code,
        safeMessage: ev.safe_message,
        createdAt: ev.created_at,
        ...(known ? { knownExplanation: `${known.title}: ${known.meaning} Action: ${known.steps[0]}` } : {}),
      };
    });

    return {
      output: {
        clinicName: ctx.organizationName,
        pendingAiDrafts: (draftsRes.data ?? []).map((d) => ({
          draftId: d.id,
          role: d.agent_role,
          action: d.proposed_action,
          headline: (d.impact_summary as Record<string, unknown> | null)?.headline ?? d.proposed_action,
        })),
        pendingWhatsappBookings: (bookingReqRes.data ?? []).map((b) => ({
          id: b.id,
          patientName: b.patient_name,
          requestedSlot: b.starts_at,
        })),
        openCareTasks: tasksRes.data ?? [],
        unresolvedMissedCallEvents: missedEventsRes.data ?? [],
        unresolvedOperationalEvents: enrichedOpsEvents,
        recentVoiceCalls: (voiceLogsRes.data ?? []).map((v) => ({
          id: v.id,
          caller: maskPhone(v.contact_phone ? String(v.contact_phone) : null),
          outcome: v.outcome,
          durationSec: v.duration_seconds,
          summary: v.summary ? String(v.summary).slice(0, 140) : null,
        })),
        failedRemindersCount: failedRemRes.count ?? 0,
      },
    };
  }

  // =========================================================================
  // 7. REVIEWS & GEO DETAILS (Stage 2)
  // =========================================================================
  if (toolName === "get_reviews_and_geo_details") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Google Business Profile reviews and GEO visibility audits are Admin/Owner views.",
        },
      };
    }

    const [gbpConnRes, gbpRevRes, auditsRes, privRes] = await Promise.all([
      ctx.admin
        .from("gbp_connections")
        .select("gbp_location_name, api_status, last_synced_at")
        .eq("organization_id", ctx.organizationId),
      ctx.admin
        .from("gbp_reviews")
        .select("id, reviewer_name, rating, review_text, reply_text, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(8),
      ctx.admin
        .from("ai_visibility_audits")
        .select("overall_mention_rate, gemini_score, openai_score, perplexity_score, readiness_score, summary_text, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(3),
      ctx.admin
        .from("private_feedback")
        .select("id, rating, comment, resolved, created_at")
        .eq("organization_id", ctx.organizationId)
        .eq("resolved", false)
        .limit(5),
    ]);

    if (gbpRevRes.error) console.error("[Copilot gbp_reviews error]:", gbpRevRes.error.message);
    if (auditsRes.error) console.error("[Copilot ai_visibility_audits error]:", auditsRes.error.message);

    return {
      output: {
        gbpConnections: gbpConnRes.data ?? [],
        recentGoogleReviews: gbpRevRes.data ?? [],
        unresolvedPrivateFeedback: privRes.data ?? [],
        latestGeoAudits: auditsRes.data ?? [],
      },
    };
  }

  // =========================================================================
  // 8. CAMPAIGNS, CARE PLANS & WAITLIST SUMMARY (Stage 2)
  // =========================================================================
  if (toolName === "get_campaigns_and_waitlist_summary") {
    if (ctx.isVisitingDoctorOnly) {
      const { data: docWait } = await ctx.admin
        .from("appointment_waitlist")
        .select("id, patient_name, preferred_date, status")
        .eq("organization_id", ctx.organizationId)
        .eq("resource_id", entities.scopedResourceId!)
        .eq("status", "waiting")
        .limit(20);
      return { output: { chamberWaitlist: docWait ?? [] } };
    }

    const [campRes, mktCampRes, waitRes, carePlansRes] = await Promise.all([
      ctx.admin
        .from("campaigns")
        .select("id, name, campaign_type, status, sent_count, delivered_count, failed_count, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(6),
      ctx.admin
        .from("marketing_campaigns")
        .select("id, campaign_name, status, created_at")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false })
        .limit(5),
      ctx.admin
        .from("appointment_waitlist")
        .select("id, patient_name, preferred_date, status, resource:booking_resources(name)")
        .eq("organization_id", ctx.organizationId)
        .eq("status", "waiting")
        .limit(20),
      ctx.admin
        .from("patient_care_plans")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", ctx.organizationId)
        .eq("status", "active"),
    ]);

    if (campRes.error) console.error("[Copilot campaigns error]:", campRes.error.message);
    if (mktCampRes.error) console.error("[Copilot marketing_campaigns error]:", mktCampRes.error.message);

    return {
      output: {
        recentCampaigns: campRes.data ?? [],
        marketingCampaigns: mktCampRes.data ?? [],
        activeCarePlansCount: carePlansRes.count ?? 0,
        waitingList: (waitRes.data ?? []).map((w) => ({
          id: w.id,
          patientName: w.patient_name,
          preferredDate: w.preferred_date,
          doctor: Array.isArray(w.resource) ? w.resource[0]?.name : (w.resource as { name?: string } | null)?.name,
        })),
      },
    };
  }

  // =========================================================================
  // 9. VACCINES & COLD-CHAIN STOCK ALERTS (Fixed columns: batch_lot_number, doses_remaining, status)
  // =========================================================================
  if (toolName === "get_vaccine_and_coldchain_alerts") {
    const in30Days = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
    const [lotsRes, drivesRes, pendingRes] = await Promise.all([
      ctx.admin
        .from("vaccine_inventory_lots")
        .select("id, vaccine_name, batch_lot_number, expiry_date, doses_remaining")
        .eq("organization_id", ctx.organizationId)
        .eq("active", true)
        .order("expiry_date", { ascending: true })
        .limit(80),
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
        .in("status", ["due", "scheduled", "overdue"]),
    ]);

    if (lotsRes.error) throw new Error(`Failed reading vaccine lots: ${lotsRes.error.message}`);

    const lotRows = (lotsRes.data ?? []) as Array<Record<string, unknown>>;
    const expiringOrLow = lotRows.filter(
      (l) => String(l.expiry_date ?? "") <= in30Days || Number(l.doses_remaining ?? 0) <= 5
    );

    return {
      output: {
        activeLotsCount: lotRows.length,
        expiringWithin30dOrLowStock: expiringOrLow,
        recentDrives: drivesRes.data ?? [],
        pendingDueOrOverdueDoses: pendingRes.count ?? 0,
      },
    };
  }

  // =========================================================================
  // 10. PATIENT APPOINTMENT LOOKUP (Filter-injection safe + Phone masked)
  // =========================================================================
  if (toolName === "lookup_patient_appointments") {
    const clean = sanitizePostgrestFilterText(String(args.searchQuery ?? ""));
    if (!clean) return { output: { matches: [], note: "Provide a valid patient name or phone digits." } };
    const safeLike = `%${clean}%`;

    let q = ctx.admin
      .from("appointments")
      .select("id, customer_name, customer_phone, starts_at, ends_at, status, resource_id, resource:booking_resources(name)")
      .eq("organization_id", ctx.organizationId)
      .or(`customer_name.ilike.${safeLike},customer_phone.ilike.${safeLike}`)
      .order("starts_at", { ascending: false })
      .limit(12);

    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      q = q.eq("resource_id", entities.scopedResourceId);
    }

    const { data, error } = await q;
    if (error) throw new Error(`Failed looking up appointments: ${error.message}`);

    return {
      output: {
        matches: (data ?? []).map((m: Record<string, unknown>) => {
          const resObj = Array.isArray(m.resource) ? m.resource[0] : (m.resource as { name?: string } | null);
          return {
            appointmentId: m.id,
            patientName: m.customer_name,
            phoneMasked: maskPhone(m.customer_phone ? String(m.customer_phone) : null),
            dateIst: String(m.starts_at).slice(0, 10),
            timeIst: formatIstTime(String(m.starts_at)),
            doctor: resObj?.name || "Doctor",
            status: m.status,
          };
        }),
      },
    };
  }

  // =========================================================================
  // 11. CLINIC KNOWLEDGE RAG (Fixed table: rag_knowledge_items + status='approved')
  // =========================================================================
  if (toolName === "search_clinic_custom_knowledge") {
    const q = String(args.query ?? "").trim();
    const tenantDocs: Array<{ title: string; content: string }> = [];

    if (q) {
      try {
        const embedding = await createKnowledgeEmbedding(q, "QUESTION_ANSWERING");
        const { data: matchedDocs, error: rpcErr } = await ctx.admin.rpc("match_rag_knowledge_chunks", {
          query_embedding: vectorLiteral(embedding),
          match_threshold: 0.52,
          match_count: 4,
          p_organization_id: ctx.organizationId,
        });
        if (!rpcErr && Array.isArray(matchedDocs)) {
          for (const d of matchedDocs) {
            tenantDocs.push({
              title: String(d.title || "Clinic FAQ"),
              content: String(d.content || "").slice(0, 700),
            });
          }
        }
      } catch {
        // Fallback below
      }

      if (tenantDocs.length === 0) {
        const safeQ = sanitizePostgrestFilterText(q);
        let fallbackQ = ctx.admin
          .from("rag_knowledge_items")
          .select("title, content")
          .eq("organization_id", ctx.organizationId)
          .eq("status", "approved")
          .limit(5);
        if (safeQ) {
          fallbackQ = fallbackQ.or(`title.ilike.%${safeQ}%,content.ilike.%${safeQ}%`);
        }
        const { data: rawDocs } = await fallbackQ;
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
  // 12. EXECUTIVE SCANS (No silent side-effects: queues drafts only)
  // =========================================================================
  if (toolName === "run_copilot_executive_scan") {
    if (!isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Running clinic-wide Admin Agent or Growth Officer scans requires Clinic Owner or Admin access.",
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
          nextStep: "Ask Copilot to list Action Centre drafts or open /app/action-centre to approve.",
        },
      };
    }
    const res = await runAdminScanForOrg(ctx.admin, ctx.organizationId, {
      runSilentMaintenance: false,
      sendMorningBrief: false,
    });
    return {
      output: {
        agent: "Admin Agent Watchdog",
        draftsQueuedInActionCentre: res.draftsQueued,
        scenariosDetected: res.scenarios,
        nextStep: "Ask Copilot to list Action Centre drafts or open /app/action-centre to approve.",
      },
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 1: CANCEL / CLOSURE / DOCTOR LEAVE
  // =========================================================================
  if (toolName === "propose_cancel_all_appointments") {
    if (ctx.isVisitingDoctorOnly && !entities.scopedResourceId) {
      return { output: { denied: true, reason: "Chamber link missing." } };
    }

    const dateKey = resolveDateKey(args.date);
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift))
      ? String(args.shift)
      : "full_day";

    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.emptyQueryError) {
      return { output: { error: "Provide a complete doctor name.", availableDoctors: entities.doctors.map((d) => d.name) } };
    }
    if (docMatch.ambiguous) {
      return {
        output: {
          ambiguousDoctor: true,
          message: "Multiple doctors matched. Clarify which exact doctor before cancelling appointments:",
          candidates: docMatch.ambiguous.map((d) => d.name),
        },
      };
    }
    if (args.doctorNameOrId && !docMatch.matched) {
      return {
        output: {
          error: `No active doctor matching "${String(args.doctorNameOrId)}". Available: ${entities.doctors.map((d) => d.name).join(", ")}.`,
        },
      };
    }

    const wantsSingleDoctor =
      ctx.isVisitingDoctorOnly ||
      String(args.scope ?? "") === "single_doctor" ||
      (Boolean(docMatch.matched) && entities.clinicMode === "multi_specialty");

    const actionType = wantsSingleDoctor ? "emergency_leave" : "clinic_closure";

    if (actionType === "clinic_closure" && !isOwnerOrAdmin(ctx)) {
      return {
        output: {
          denied: true,
          reason: "Clinic-wide closure requires Clinic Owner or Admin role. Specify your own doctor chamber if cancelling your appointments.",
        },
      };
    }

    const locChoice = resolveLocationSelection(
      entities.locations,
      args.locationNameOrId,
      actionType === "clinic_closure"
    );
    if (locChoice.notFound) {
      return {
        output: {
          error: `No branch matching "${locChoice.locationLabel}". Branches: ${entities.locations.map((l) => l.name).join(", ")}.`,
        },
      };
    }
    if (locChoice.needsBranchClarification && actionType !== "clinic_closure") {
      return {
        output: {
          ambiguousLocation: true,
          message: "Multiple clinic branches exist. Clarify which branch:",
          candidates: locChoice.needsBranchClarification.map((l) => l.name),
        },
      };
    }

    const targetDoctor = docMatch.matched ?? entities.doctors[0];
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
      locationId: locChoice.locationId,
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
      pendingProposal: buildProposal(
        ctx,
        actionType,
        actionType === "clinic_closure"
          ? `Confirm Clinic Closure (${locChoice.locationLabel} · ${dateKey})`
          : `Confirm Leave & Reschedule for ${targetDoctor?.name || "Doctor"} (${dateKey})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 2: SINGLE PATIENT CANCEL / RESCHEDULE (Stage 2)
  // =========================================================================
  if (toolName === "propose_single_appointment_action") {
    const apptId = String(args.appointmentId ?? "").trim();
    const op = String(args.operation ?? "") === "reschedule" ? "reschedule" : "cancel";
    if (!apptId) return { output: { error: "appointmentId is required. Call lookup_patient_appointments first." } };

    let q = ctx.admin
      .from("appointments")
      .select("id, resource_id, customer_name, starts_at, ends_at, status, resource:booking_resources(name)")
      .eq("organization_id", ctx.organizationId)
      .eq("id", apptId);
    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      q = q.eq("resource_id", entities.scopedResourceId);
    }
    const { data: appt, error } = await q.maybeSingle();
    if (error || !appt) {
      return { output: { error: "Appointment not found in your allowed workspace scope." } };
    }

    const resObj = Array.isArray(appt.resource) ? appt.resource[0] : (appt.resource as { name?: string } | null);
    const docName = String(resObj?.name || "Doctor");
    const newIso = String(args.newStartsAtIso ?? "").trim();
    if (op === "reschedule" && Number.isNaN(Date.parse(newIso))) {
      return { output: { error: "Provide a valid ISO timestamp in newStartsAtIso to reschedule." } };
    }

    const actionType: CopilotExecutableAction =
      op === "reschedule" ? "single_appointment_reschedule" : "single_appointment_cancel";
    const idempotencyKey = `copilot_${actionType}_${apptId}_${Date.now()}`;
    const payload: Record<string, unknown> = {
      appointmentId: appt.id,
      newStartsAtIso: op === "reschedule" ? newIso : undefined,
      reason: String(args.reason ?? `Updated via Clinic Copilot`).trim(),
    };

    const preview: QuickActionPreviewResult = {
      actionType: "emergency_leave",
      clinicMode: entities.clinicMode,
      scopeSummary: `${op === "reschedule" ? "Reschedule" : "Cancel"} ${appt.customer_name} (${docName} · ${formatIstTime(String(appt.starts_at))})`,
      totalAffected: 1,
      whatsappReady: 1,
      sessionFreeCount: 1,
      templateRequiredCount: 0,
      templateApproved: true,
      templateName: null,
      callbackNeededCount: 0,
      callbacks: [],
      warnings: op === "cancel" ? ["Patient's pending automated reminders for this slot will be cancelled."] : [],
      estimatedCostLabel: "Single Booking Update",
    };

    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        actionType,
        `${op === "reschedule" ? "Reschedule" : "Cancel"} Appointment — ${appt.customer_name}`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 3: SUBSTITUTE HANDOVER
  // =========================================================================
  if (toolName === "propose_substitute_handover") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Substitute doctor handover requires Owner or Admin access." } };
    }
    const fromMatch = matchDoctorStrict(entities.doctors, args.fromDoctorNameOrId);
    const toMatch = matchDoctorStrict(entities.allDoctors, args.toDoctorNameOrId);
    if (fromMatch.ambiguous || toMatch.ambiguous) {
      return {
        output: {
          ambiguousDoctor: true,
          fromCandidates: fromMatch.ambiguous?.map((d) => d.name),
          toCandidates: toMatch.ambiguous?.map((d) => d.name),
        },
      };
    }
    if (!fromMatch.matched || !toMatch.matched || fromMatch.matched.id === toMatch.matched.id) {
      return {
        output: {
          error: `Specify two distinct active doctors. Available: ${entities.allDoctors.map((d) => d.name).join(", ")}.`,
        },
      };
    }

    const dateKey = resolveDateKey(args.date);
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift))
      ? String(args.shift)
      : "full_day";
    const payload: Record<string, unknown> = {
      resourceId: fromMatch.matched.id,
      substituteResourceId: toMatch.matched.id,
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

    const idempotencyKey = `copilot_sub_${fromMatch.matched.id}_${toMatch.matched.id}_${dateKey}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "substitute_doctor",
        `Reassign ${fromMatch.matched.name} -> ${toMatch.matched.name} (${dateKey})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 4: OPD DELAY
  // =========================================================================
  if (toolName === "propose_opd_delay") {
    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    const targetDoc = docMatch.matched ?? entities.doctors[0];
    if (!targetDoc) return { output: { error: "No active doctor found." } };

    const locChoice = resolveLocationSelection(entities.locations, args.locationNameOrId, false);
    if (locChoice.notFound) {
      return { output: { error: `No branch matching "${locChoice.locationLabel}" found.`, availableLocations: entities.locations.map((l) => l.name) } };
    }
    if (locChoice.needsBranchClarification) {
      return {
        output: {
          ambiguousLocation: true,
          message: "Multiple clinic branches exist. Clarify which branch:",
          candidates: locChoice.needsBranchClarification.map((l) => l.name),
        },
      };
    }
    const delayMinutes = Math.max(10, Math.min(240, Number(args.delayMinutes ?? 30) || 30));
    const payload: Record<string, unknown> = {
      resourceId: targetDoc.id,
      locationId: locChoice.locationId ?? entities.locations[0]?.id ?? "",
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

    const idempotencyKey = `copilot_delay_${targetDoc.id}_${delayMinutes}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "opd_delay",
        `Confirm +${delayMinutes}m OPD Delay (${targetDoc.name})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 5: EXTRA SLOTS + WAITLIST BACKFILL
  // =========================================================================
  if (toolName === "propose_open_extra_slots") {
    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    const targetDoc = docMatch.matched ?? entities.doctors[0];
    if (!targetDoc) return { output: { error: "No active doctor found." } };

    const locChoice = resolveLocationSelection(entities.locations, args.locationNameOrId, false);
    if (locChoice.needsBranchClarification) {
      return {
        output: {
          ambiguousLocation: true,
          message: "Multiple clinic branches exist. Clarify which branch to open extra hours at:",
          candidates: locChoice.needsBranchClarification.map((l) => l.name),
        },
      };
    }

    const dateKey = resolveDateKey(args.date);
    const startTime = /^\d{2}:\d{2}$/.test(String(args.startTime ?? "")) ? String(args.startTime) : "17:00";
    const endTime = /^\d{2}:\d{2}$/.test(String(args.endTime ?? "")) ? String(args.endTime) : "19:00";
    const payload: Record<string, unknown> = {
      resourceId: targetDoc.id,
      locationId: locChoice.locationId ?? entities.locations[0]?.id ?? "",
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

    const idempotencyKey = `copilot_extra_${targetDoc.id}_${dateKey}_${startTime}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "extra_slots_waitlist",
        `Open Extra Slots (${targetDoc.name} · ${startTime}-${endTime})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 6: WALK-IN TOKEN
  // =========================================================================
  if (toolName === "propose_walk_in_token") {
    const patientName = String(args.patientName ?? "").trim();
    if (patientName.length < 2) return { output: { error: "Walk-in patient name is required." } };
    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    const targetDoc = docMatch.matched ?? entities.doctors[0];
    if (!targetDoc) return { output: { error: "No active doctor found." } };

    const locChoice = resolveLocationSelection(entities.locations, args.locationNameOrId, false);
    if (locChoice.notFound) {
      return { output: { error: `No branch matching "${locChoice.locationLabel}" found.`, availableLocations: entities.locations.map((l) => l.name) } };
    }
    if (locChoice.needsBranchClarification) {
      return {
        output: {
          ambiguousLocation: true,
          message: "Multiple clinic branches exist. Clarify which branch:",
          candidates: locChoice.needsBranchClarification.map((l) => l.name),
        },
      };
    }
    const payload: Record<string, unknown> = {
      patientName,
      patientPhone: String(args.patientPhone ?? "").trim(),
      resourceId: targetDoc.id,
      locationId: locChoice.locationId ?? entities.locations[0]?.id ?? "",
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

    const idempotencyKey = `copilot_walkin_${targetDoc.id}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "walk_in_token",
        `Issue Walk-In Token for ${patientName} (${targetDoc.name})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 7: QUEUE NUDGE
  // =========================================================================
  if (toolName === "propose_queue_nudge") {
    const docMatch = matchDoctorStrict(entities.doctors, args.doctorNameOrId);
    if (docMatch.ambiguous) {
      return { output: { ambiguousDoctor: true, candidates: docMatch.ambiguous.map((d) => d.name) } };
    }
    const targetDoc = docMatch.matched ?? entities.doctors[0];
    if (!targetDoc) return { output: { error: "No active doctor found." } };

    const locChoice = resolveLocationSelection(entities.locations, args.locationNameOrId, false);
    if (locChoice.notFound) {
      return { output: { error: `No branch matching "${locChoice.locationLabel}" found.`, availableLocations: entities.locations.map((l) => l.name) } };
    }
    if (locChoice.needsBranchClarification) {
      return {
        output: {
          ambiguousLocation: true,
          message: "Multiple clinic branches exist. Clarify which branch:",
          candidates: locChoice.needsBranchClarification.map((l) => l.name),
        },
      };
    }
    const nowServingToken = Math.max(1, Number(args.nowServingToken ?? 1) || 1);
    const payload: Record<string, unknown> = {
      resourceId: targetDoc.id,
      locationId: locChoice.locationId ?? entities.locations[0]?.id ?? "",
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

    const idempotencyKey = `copilot_nudge_${targetDoc.id}_${nowServingToken}_${Date.now()}`;
    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "queue_nudge",
        `Update Now Serving #${nowServingToken} & Nudge (${targetDoc.name})`,
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 8: HEALTH CAMP / CARE PASS CATCH-UP
  // =========================================================================
  if (toolName === "propose_health_camp_or_care_pass") {
    const kind = String(args.kind ?? "") === "health_camp" ? "health_camp" : "care_pass_blast";
    if (kind === "health_camp" && !isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Health camp broadcasts require Owner or Admin access." } };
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
      pendingProposal: buildProposal(
        ctx,
        kind,
        kind === "health_camp"
          ? `Confirm Health Camp Broadcast (${String(payload.title)})`
          : "Confirm Care Pass Catch-Up Blast (Today's Visitors)",
        payload,
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 9: APPROVE / REJECT AI AGENT DRAFT (Stage 2)
  // =========================================================================
  if (toolName === "propose_approve_or_reject_draft") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Approving or rejecting Action Centre AI drafts requires Owner or Admin access." } };
    }
    const draftId = String(args.draftId ?? "").trim();
    const decision = String(args.decision ?? "approve") === "reject" ? "reject" : "approve";
    if (!draftId) return { output: { error: "draftId is required. Inspect Action Centre first." } };

    const { data: draft } = await ctx.admin
      .from("ai_agent_drafts")
      .select("id, agent_role, proposed_action, impact_summary, status")
      .eq("organization_id", ctx.organizationId)
      .eq("id", draftId)
      .eq("status", "pending_approval")
      .maybeSingle();

    if (!draft) {
      return { output: { error: "Pending AI draft not found or already resolved." } };
    }

    const headline = String((draft.impact_summary as Record<string, unknown> | null)?.headline || draft.proposed_action);
    const affectedCount = Number((draft.impact_summary as Record<string, unknown> | null)?.count ?? 1) || 1;
    const actionType: CopilotExecutableAction =
      decision === "reject" ? "reject_agent_draft" : "approve_agent_draft";
    const idempotencyKey = `copilot_${actionType}_${draftId}_${Date.now()}`;

    const preview: QuickActionPreviewResult = {
      actionType: "care_pass_blast",
      clinicMode: entities.clinicMode,
      scopeSummary: `${decision === "approve" ? "Approve" : "Reject"} ${draft.agent_role} Draft: ${headline}`,
      totalAffected: affectedCount,
      whatsappReady: decision === "approve" ? affectedCount : 0,
      sessionFreeCount: 0,
      templateRequiredCount: decision === "approve" ? affectedCount : 0,
      templateApproved: true,
      templateName: null,
      callbackNeededCount: 0,
      callbacks: [],
      warnings: [],
      estimatedCostLabel: decision === "approve" ? `Dispatch ${affectedCount} draft item(s)` : "Dismiss Draft",
    };

    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        actionType,
        `${decision === "approve" ? "Approve" : "Reject"} Action Centre Draft`,
        { draftId, feedback: String(args.reason ?? "").trim() },
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // MUTATION PREVIEW 10: DAILY DOCTOR ROSTER DISPATCH (Stage 2)
  // =========================================================================
  if (toolName === "propose_roster_dispatch") {
    if (!isOwnerOrAdmin(ctx)) {
      return { output: { denied: true, reason: "Dispatching hospital-wide doctor rosters requires Owner or Admin access." } };
    }
    const dateKey = resolveDateKey(args.date);
    const idempotencyKey = `copilot_roster_${dateKey}_${Date.now()}`;
    const preview: QuickActionPreviewResult = {
      actionType: "queue_nudge",
      clinicMode: entities.clinicMode,
      scopeSummary: `Daily Doctor Roster Summary (${entities.doctors.length} Active Doctors · ${dateKey})`,
      totalAffected: entities.doctors.length,
      whatsappReady: entities.doctors.length,
      sessionFreeCount: 0,
      templateRequiredCount: entities.doctors.length,
      templateApproved: true,
      templateName: "doctor_daily_roster_summary",
      callbackNeededCount: 0,
      callbacks: [],
      warnings: [],
      estimatedCostLabel: `${entities.doctors.length} Doctor Roster Msg(s)`,
    };

    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "dispatch_doctor_roster",
        `Dispatch Doctor Daily Rosters (${dateKey})`,
        { date: dateKey },
        idempotencyKey,
        preview
      ),
    };
  }

  // =========================================================================
  // 11. PATIENT MOM + SCHEDULED FOLLOW-UPS READ & PROPOSAL
  // =========================================================================
  if (toolName === "get_patient_mom_and_followups") {
    const rawQ = sanitizePostgrestFilterText(String(args.searchQuery ?? ""));
    const digits = rawQ.replace(/\D/g, "");
    if (digits.length > 0 && digits.length < 10) {
      return { output: { error: "Provide full 10-digit mobile number or at least 3 characters of the patient name." } };
    }
    if (digits.length === 0 && rawQ.length < 3) {
      return { output: { error: "Provide at least 3 characters of the patient name or full 10-digit mobile number." } };
    }

    let pQuery = ctx.admin
      .from("patient_profiles")
      .select("id,full_name,phone,care_communications_consent")
      .eq("organization_id", ctx.organizationId)
      .limit(5);

    if (digits.length >= 10) {
      pQuery = pQuery.ilike("phone", `%${digits.slice(-10)}%`);
    } else {
      pQuery = pQuery.ilike("full_name", `%${rawQ}%`);
    }

    const { data: patients } = await pQuery;
    let rows = patients ?? [];
    if (rows.length === 0) {
      return { output: { patientsFound: 0, matches: [] } };
    }

    // Chamber-scoped Visiting Doctor check: restrict matches to patients who have an appointment with scopedResourceId
    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      const candidateIds = rows.map((p) => String(p.id));
      const { data: ownAppts } = await ctx.admin
        .from("appointments")
        .select("patient_id")
        .eq("organization_id", ctx.organizationId)
        .eq("resource_id", entities.scopedResourceId)
        .in("patient_id", candidateIds);
      const allowedSet = new Set((ownAppts ?? []).map((a) => String(a.patient_id ?? "")));
      rows = rows.filter((p) => allowedSet.has(String(p.id)));
      if (rows.length === 0) {
        return {
          output: {
            denied: true,
            reason: "No linked consultations found under your chamber for this patient query.",
          },
        };
      }
    }

    const patientIds = rows.map((p) => String(p.id));
    const last10List = Array.from(
      new Set(
        rows
          .map((p) => String(p.phone ?? "").replace(/\D/g, "").slice(-10))
          .filter((d) => d.length >= 10),
      ),
    );

    const [{ data: encounters }, { data: followupsById }, { data: followupsByPhone }] = await Promise.all([
      ctx.admin
        .from("patient_encounters")
        .select("id,patient_id,occurred_at,diagnosis,follow_up_at,follow_up_status,mom_summary")
        .eq("organization_id", ctx.organizationId)
        .in("patient_id", patientIds)
        .order("occurred_at", { ascending: false })
        .limit(8),
      ctx.admin
        .from("patient_followups")
        .select("id,patient_id,patient_name,patient_phone,doctor_name,followup_type,reason,due_at,status,preferred_language,ai_call_enabled,ai_call_status")
        .eq("organization_id", ctx.organizationId)
        .in("patient_id", patientIds)
        .order("due_at", { ascending: true })
        .limit(8),
      last10List.length > 0
        ? ctx.admin
            .from("patient_followups")
            .select("id,patient_id,patient_name,patient_phone,doctor_name,followup_type,reason,due_at,status,preferred_language,ai_call_enabled,ai_call_status")
            .eq("organization_id", ctx.organizationId)
            .or(last10List.map((d) => `patient_phone.ilike.%${d}%`).join(","))
            .order("due_at", { ascending: true })
            .limit(8)
        : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    ]);

    const mergedFollowupsMap = new Map<string, Record<string, unknown>>();
    for (const f of [...(followupsById ?? []), ...(followupsByPhone ?? [])]) {
      mergedFollowupsMap.set(String(f.id), f as Record<string, unknown>);
    }

    return {
      output: {
        patientsFound: rows.length,
        matches: rows.map((p) => ({
          patientId: p.id,
          patientName: p.full_name,
          phoneMasked: maskPhone(p.phone) ?? "none",
          careConsent: p.care_communications_consent,
          recentEncounters: (encounters ?? [])
            .filter((e) => e.patient_id === p.id)
            .slice(0, 3)
            .map((e) => ({
              encounterId: e.id,
              occurredAt: e.occurred_at,
              diagnosis: e.diagnosis,
              followUpAt: e.follow_up_at,
              followUpStatus: e.follow_up_status,
              momSummary: e.mom_summary ?? null,
            })),
        })),
        activeFollowUps: Array.from(mergedFollowupsMap.values()).map((f) => ({
          id: f.id,
          patientName: f.patient_name,
          doctorName: f.doctor_name,
          type: f.followup_type,
          reason: f.reason,
          dueAt: f.due_at,
          status: f.status,
          preferredLanguage: f.preferred_language,
          aiCallEnabled: f.ai_call_enabled,
          aiCallStatus: f.ai_call_status,
        })),
      },
    };
  }

  if (toolName === "propose_schedule_followup_from_mom") {
    const patientId = String(args.patientId ?? "").trim();
    const rawDays = Number(args.followUpDays);
    const followUpDays = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.round(rawDays) : 0;
    if (!patientId || followUpDays < 1) {
      return { output: { error: "Valid patientId and followUpDays (1-365) are required." } };
    }
    const { data: patient } = await ctx.admin
      .from("patient_profiles")
      .select("id,full_name,phone,care_communications_consent")
      .eq("organization_id", ctx.organizationId)
      .eq("id", patientId)
      .maybeSingle();

    if (!patient) {
      return { output: { error: "Patient record not found in this clinic workspace." } };
    }

    if (ctx.isVisitingDoctorOnly && entities.scopedResourceId) {
      const { data: ownAppt } = await ctx.admin
        .from("appointments")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("resource_id", entities.scopedResourceId)
        .eq("patient_id", patientId)
        .limit(1)
        .maybeSingle();
      if (!ownAppt) {
        return {
          output: {
            denied: true,
            reason: "Visiting doctors can only schedule follow-ups for patients seen in their chamber.",
          },
        };
      }
    }

    const { data: latestEnc } = await ctx.admin
      .from("patient_encounters")
      .select("id,diagnosis,mom_summary")
      .eq("organization_id", ctx.organizationId)
      .eq("patient_id", patientId)
      .order("occurred_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const targetDate = new Date(Date.now() + followUpDays * 24 * 60 * 60_000);
    targetDate.setUTCHours(4, 30, 0, 0); // 10:00 AM IST
    const followUpAtIso = targetDate.toISOString();
    const enableVoiceCall = args.enableVoiceCall !== false && Boolean(patient.care_communications_consent && patient.phone);
    const preferredLanguage = String(
      args.preferredLanguage ?? (latestEnc?.mom_summary as Record<string, unknown> | null)?.patient_spoken_language ?? "",
    ).trim();

    const idempotencyKey = `copilot_followup_${patientId}_${followUpDays}_${Date.now()}`;
    const preview: QuickActionPreviewResult = {
      actionType: "queue_nudge",
      clinicMode: entities.clinicMode,
      scopeSummary: `Follow-up for ${patient.full_name} in ${followUpDays}d (${targetDate.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })})`,
      totalAffected: 1,
      whatsappReady: patient.care_communications_consent && patient.phone ? 1 : 0,
      sessionFreeCount: 0,
      templateRequiredCount: 1,
      templateApproved: true,
      templateName: "omnirelay_express_followup_reminder",
      callbackNeededCount: enableVoiceCall ? 1 : 0,
      callbacks: [],
      warnings: patient.care_communications_consent ? [] : ["Patient opted out of care communications."],
      estimatedCostLabel: enableVoiceCall ? "1 AI Call (Day N-1) + 1 WA Reminder" : "1 WA Reminder Only",
    };

    return {
      output: { previewReady: true, preview },
      pendingProposal: buildProposal(
        ctx,
        "schedule_patient_followup",
        `Schedule Follow-Up & AI Call (${patient.full_name} · +${followUpDays}d)`,
        {
          patientId: patient.id,
          encounterId: latestEnc?.id ?? null,
          followUpAtIso,
          doctorName: args.doctorName ? String(args.doctorName).trim() : null,
          reason: args.reason ? String(args.reason).trim() : latestEnc?.diagnosis ?? null,
          preferredLanguage,
          enableVoiceCall,
        },
        idempotencyKey,
        preview
      ),
    };
  }

  if (EXTENDED_COPILOT_TOOL_NAMES.has(toolName)) {
    return executeExtendedCopilotProposalTool(ctx, entities, toolName, args);
  }

  return { output: { error: `Unknown tool: ${toolName}` } };
}
