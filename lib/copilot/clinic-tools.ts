import type { SupabaseClient } from "@supabase/supabase-js";
import { getClinicBookingUrl } from "@/lib/agents/draft-helpers";
import { searchMasterKnowledge } from "@/lib/omni-relay-knowledge-corpus";
import {
  getQuickActionsContext,
  runQuickAction,
  todayIstDateKey,
  type QuickActionPreviewResult,
  type QuickActionType,
} from "@/lib/quick-actions/engine";
import { createKnowledgeEmbedding, vectorLiteral } from "@/lib/rag-embeddings";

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

function matchDoctorId(
  doctors: Array<{ id: string; name: string }>,
  doctorQuery?: unknown
): { id: string; name: string } | null {
  const q = String(doctorQuery ?? "").trim().toLowerCase();
  if (!q) return doctors[0] ?? null;
  const cleanQ = q.replace(/^dr\.?\s+/i, "");
  return (
    doctors.find((d) => d.id === doctorQuery) ||
    doctors.find((d) => d.name.toLowerCase().includes(cleanQ)) ||
    null
  );
}

/**
 * Gemini function declarations exposed to the authenticated Clinic Copilot.
 * Mutating calls ONLY stage a preview proposal for 1-tap human confirmation.
 */
export const COPILOT_TOOL_DECLARATIONS = [
  {
    name: "get_clinic_day_snapshot",
    description:
      "Get real live appointment counts (confirmed, arrived, waiting, completed, no_show, cancelled, rescheduling_required), walk-in queue count, active delays, schedule blocks, and patient list for Clinic X on a given YYYY-MM-DD date (defaults to today IST).",
    parameters: {
      type: "OBJECT",
      properties: {
        date: {
          type: "STRING",
          description: "Target date in YYYY-MM-DD format (IST). Defaults to today if omitted.",
        },
      },
    },
  },
  {
    name: "list_clinic_doctors_and_locations",
    description:
      "List active doctors, branches/locations (with Google Maps links), consultation services, fees, and the clinic booking URL.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "get_action_centre_and_ops_summary",
    description:
      "Get pending Action Centre counts: AI agent drafts waiting approval, WhatsApp booking requests, overdue care tasks, waitlist count, and missed/dropped call recovery events.",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "lookup_patient_appointments",
    description:
      "Search bookings in this clinic by patient name or mobile number digits.",
    parameters: {
      type: "OBJECT",
      properties: {
        searchQuery: {
          type: "STRING",
          description: "Patient full/partial name or 10-digit phone number.",
        },
      },
      required: ["searchQuery"],
    },
  },
  {
    name: "search_clinic_custom_knowledge",
    description:
      "Search both Clinic X's uploaded custom FAQs/knowledge base documents (timings, lab prep, policies) and Synthycon platform capabilities.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Question or keywords to search Clinic X knowledge and Synthycon guides.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "propose_cancel_all_appointments",
    description:
      "Stage a safe PREVIEW (does NOT execute yet) to cancel/mark-reschedule active appointments for a clinic day, morning/evening shift, or single doctor due to closure or emergency leave. Blocks Voice AI and booking slots and calculates WhatsApp + manual callback counts.",
    parameters: {
      type: "OBJECT",
      properties: {
        date: {
          type: "STRING",
          description: "Date in YYYY-MM-DD (defaults to today IST).",
        },
        shift: {
          type: "STRING",
          description: "One of: full_day, morning, evening (default full_day).",
        },
        scope: {
          type: "STRING",
          description: "clinic_closure (whole clinic) or single_doctor (specific doctor leave).",
        },
        doctorNameOrId: {
          type: "STRING",
          description: "Doctor name or ID when cancelling for a specific doctor.",
        },
        reason: {
          type: "STRING",
          description: "Short patient-safe reason (e.g. Clinic closed today due to emergency).",
        },
      },
    },
  },
  {
    name: "propose_opd_delay",
    description:
      "Stage a PREVIEW to announce OPD delay (+15 to +180 minutes), warn Voice AI callers, and alert upcoming booked patients.",
    parameters: {
      type: "OBJECT",
      properties: {
        delayMinutes: {
          type: "INTEGER",
          description: "Delay in minutes, e.g. 30.",
        },
        reason: {
          type: "STRING",
          description: "Short reason, e.g. ongoing clinical emergency.",
        },
        manualWalkinAhead: {
          type: "INTEGER",
          description: "Optional number of unlogged counter walk-ins ahead.",
        },
        doctorNameOrId: {
          type: "STRING",
          description: "Doctor name or ID in multi-doctor clinics.",
        },
      },
      required: ["delayMinutes"],
    },
  },
  {
    name: "propose_walk_in_token",
    description:
      "Stage a confirmation card to register a counter walk-in patient and issue a conflict-free live queue token.",
    parameters: {
      type: "OBJECT",
      properties: {
        patientName: { type: "STRING", description: "Walk-in patient full name." },
        patientPhone: { type: "STRING", description: "Optional 10-digit mobile number." },
        doctorNameOrId: { type: "STRING", description: "Doctor name or ID." },
      },
      required: ["patientName"],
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
  // READ TOOL 1: Live Clinic Day Snapshot
  // =========================================================================
  if (toolName === "get_clinic_day_snapshot") {
    const dateKey = resolveDateKey(args.date);
    const startIso = new Date(`${dateKey}T00:00:00+05:30`).toISOString();
    const endIso = new Date(`${dateKey}T23:59:59+05:30`).toISOString();

    let apptQ = ctx.admin
      .from("appointments")
      .select(
        "id, resource_id, customer_name, customer_phone, starts_at, status, source, resource:booking_resources(name), service:organization_services(name)"
      )
      .eq("organization_id", ctx.organizationId)
      .gte("starts_at", startIso)
      .lte("starts_at", endIso)
      .order("starts_at", { ascending: true })
      .limit(200);

    if (ctx.isVisitingDoctorOnly && quickCtx.scopedResourceId) {
      apptQ = apptQ.eq("resource_id", quickCtx.scopedResourceId);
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

    for (const r of rows) {
      const st = String(r.status ?? "pending");
      statusCounts[st] = (statusCounts[st] ?? 0) + 1;
    }

    const activeTotal =
      statusCounts.confirmed +
      statusCounts.pending +
      statusCounts.payment_pending +
      statusCounts.arrived +
      statusCounts.in_consultation +
      statusCounts.completed;

    const samplePatients = rows.slice(0, 15).map((r) => {
      const resObj = Array.isArray(r.resource) ? r.resource[0] : (r.resource as { name?: string } | null);
      const svcObj = Array.isArray(r.service) ? r.service[0] : (r.service as { name?: string } | null);
      return {
        name: r.customer_name || "Patient",
        time: formatIstTime(String(r.starts_at)),
        doctor: resObj?.name || "Doctor",
        service: svcObj?.name || "Consultation",
        status: r.status,
        source: r.source || "crm",
      };
    });

    return {
      output: {
        clinicName: ctx.organizationName,
        date: dateKey,
        roleScope: quickCtx.roleScope,
        totalRows: rows.length,
        activeAndCompletedPatients: activeTotal,
        statusBreakdown: statusCounts,
        waitlistWaitingCount: quickCtx.waitingCount,
        activeBlocks: exceptions ?? [],
        liveQueueDelays: liveStates ?? [],
        appointmentsPreview: samplePatients,
      },
    };
  }

  // =========================================================================
  // READ TOOL 2: Doctors, Locations & Services
  // =========================================================================
  if (toolName === "list_clinic_doctors_and_locations") {
    const [locsRes, bookingUrl] = await Promise.all([
      ctx.admin
        .from("business_locations")
        .select("id, name, address, extra")
        .eq("organization_id", ctx.organizationId)
        .eq("active", true),
      getClinicBookingUrl(ctx.admin, ctx.organizationId),
    ]);

    return {
      output: {
        clinicName: ctx.organizationName,
        clinicMode: quickCtx.clinicMode,
        bookingUrl,
        doctors: quickCtx.doctors,
        locations: (locsRes.data ?? []).map((l: Record<string, unknown>) => ({
          id: l.id,
          name: l.name,
          address: l.address,
          mapsUrl: (l.extra as Record<string, unknown> | null)?.google_maps_url ?? null,
        })),
        services: quickCtx.services,
      },
    };
  }

  // =========================================================================
  // READ TOOL 3: Action Centre & Ops Summary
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
  // READ TOOL 4: Lookup Patient Appointments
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
  // READ TOOL 5: Clinic Custom Knowledge RAG + Platform Docs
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
        // Non-blocking fallback to text documents table if vector RPC unavailable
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
  // WRITE STAGE 1: Preview Cancel All / Clinic Closure / Emergency Leave
  // =========================================================================
  if (toolName === "propose_cancel_all_appointments") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot cancel clinic appointments." } };
    }

    const dateKey = resolveDateKey(args.date);
    const shift = ["morning", "evening", "full_day"].includes(String(args.shift))
      ? String(args.shift)
      : "full_day";
    const reqScope = String(args.scope ?? "clinic_closure");
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId);

    const actionType: QuickActionType =
      ctx.isVisitingDoctorOnly || reqScope === "single_doctor"
        ? "emergency_leave"
        : "clinic_closure";

    if (ctx.isVisitingDoctorOnly && reqScope === "clinic_closure" && quickCtx.clinicMode === "multi_specialty") {
      return {
        output: {
          denied: true,
          reason:
            "As a Visiting Doctor, you can cancel/block only your own chamber appointments—clinic-wide closures require Clinic Admin access.",
        },
      };
    }

    const reason =
      String(args.reason ?? "").trim() ||
      (actionType === "clinic_closure"
        ? "Clinic closed / all appointments cancelled by management"
        : "Doctor unavailable for scheduled session");

    const payload: Record<string, unknown> = {
      date: dateKey,
      shift,
      reason,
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
            ? `Confirm Clinic Closure & Cancel Bookings (${dateKey})`
            : `Confirm Doctor Leave & Reschedule (${doctor?.name || "Doctor"}, ${dateKey})`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // WRITE STAGE 2: Preview OPD Delay
  // =========================================================================
  if (toolName === "propose_opd_delay") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot modify clinic schedule." } };
    }
    const delayMinutes = Math.max(10, Math.min(240, Number(args.delayMinutes ?? 30) || 30));
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId);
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
        title: `Confirm +${delayMinutes}m OPD Delay & Patient Alerts`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  // =========================================================================
  // WRITE STAGE 3: Preview Walk-In Token
  // =========================================================================
  if (toolName === "propose_walk_in_token") {
    if (ctx.memberRole === "viewer") {
      return { output: { denied: true, reason: "Viewer role cannot issue walk-in tokens." } };
    }
    const patientName = String(args.patientName ?? "").trim();
    if (!patientName) return { output: { error: "Patient name is required." } };
    const doctor = matchDoctorId(quickCtx.doctors, args.doctorNameOrId);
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
        title: `Confirm Walk-In Token for ${patientName}`,
        payload,
        idempotencyKey,
        preview,
      },
    };
  }

  return { output: { error: `Unknown tool: ${toolName}` } };
}
