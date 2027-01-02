import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isMissingRelationOrRpcError,
  summarizeWorkflowRun,
} from "@/lib/copilot/workflow-engine";

export const dynamic = "force-dynamic";

/**
 * Read-only Mission Card endpoint.
 * Zero-PHI summary only. Gracefully returns `{ migrationReady: false, runs: [] }`
 * when Slice 3 tables have not been applied yet (handles 42P01, PGRST205, PGRST202).
 */
export async function GET() {
  try {
    const { user, organization, memberRole, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!organization) {
      return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });
    }

    const role = String(memberRole ?? "member").toLowerCase();
    const isAdminOrOwner = !isVisitingDoctorOnly && (role === "owner" || role === "admin");
    if (!isAdminOrOwner && !isVisitingDoctorOnly) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const admin = createAdminClient();
    let scopedResourceId: string | null = null;
    if (isVisitingDoctorOnly) {
      if (!doctorProfile?.id) {
        return NextResponse.json({ migrationReady: true, runs: [] });
      }
      const { data: linkRow, error: linkErr } = await admin
        .from("doctor_clinic_links")
        .select("resource_id")
        .eq("organization_id", organization.id)
        .eq("doctor_id", doctorProfile.id)
        .eq("status", "active")
        .maybeSingle();
      if (linkErr) {
        return NextResponse.json({ error: "Could not verify chamber link" }, { status: 503 });
      }
      if (!linkRow?.resource_id) {
        return NextResponse.json({ migrationReady: true, runs: [] });
      }
      scopedResourceId = String(linkRow.resource_id);
    }

    let runsQ = admin
      .from("copilot_workflow_runs")
      .select("id, playbook, status, snapshot_hash, policy_version, summary_json, created_at, updated_at")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (scopedResourceId) {
      runsQ = runsQ.eq("doctor_scope_id", scopedResourceId);
    }

    const { data: runs, error: runsErr } = await runsQ;
    if (runsErr) {
      if (isMissingRelationOrRpcError(runsErr)) {
        return NextResponse.json({ migrationReady: false, runs: [] });
      }
      console.error("[workflow-runs] query error:", runsErr.message);
      return NextResponse.json({ error: "Mission cards unavailable" }, { status: 500 });
    }

    const runList = runs ?? [];
    if (runList.length === 0) {
      return NextResponse.json({ migrationReady: true, runs: [] });
    }

    const formatted = await Promise.all(
      runList.map(async (r) => {
        const rid = String(r.id);
        const { data: steps, error: stepsErr } = await admin
          .from("copilot_workflow_steps")
          .select("step_type, appointment_id, status")
          .eq("organization_id", organization.id)
          .eq("run_id", rid)
          .limit(1000);

        if (stepsErr) {
          throw new Error("steps_query_failed");
        }

        const runSteps = (steps ?? []).map((s) => ({
          step_type: String(s.step_type),
          appointment_id: s.appointment_id ? String(s.appointment_id) : null,
          status: String(s.status),
        }));
        const rawSummary = r.summary_json as { expectedAppointmentsCount?: unknown } | null;
        const expectedCount =
          typeof rawSummary?.expectedAppointmentsCount === "number" &&
          Number.isFinite(rawSummary.expectedAppointmentsCount) &&
          rawSummary.expectedAppointmentsCount >= 0
            ? rawSummary.expectedAppointmentsCount
            : null;
        const summary = summarizeWorkflowRun(expectedCount, runSteps);
        return {
          id: rid,
          playbook: String(r.playbook),
          status: String(r.status),
          policyVersion: String(r.policy_version),
          snapshotHash: String(r.snapshot_hash),
          createdAt: String(r.created_at),
          updatedAt: String(r.updated_at),
          summary,
        };
      })
    );

    return NextResponse.json({ migrationReady: true, runs: formatted });
  } catch (err) {
    console.error("[workflow-runs] failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Mission cards unavailable" }, { status: 500 });
  }
}
