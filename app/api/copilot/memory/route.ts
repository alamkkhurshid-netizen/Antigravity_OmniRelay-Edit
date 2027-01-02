import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingRelationOrRpcError } from "@/lib/copilot/workflow-engine";
import {
  MEMORY_ENTITY_TYPES,
  allowedMemoryMinRolesForCaller,
  normalizeMemorySearchQuery,
  sanitizeMemoryHref,
} from "@/lib/copilot/memory-helpers";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 200;
const MAX_SCAN_ROWS = 1000;

/**
 * GET /api/copilot/memory?q=...&entityType=...
 * Returns strictly non-expired (expires_at > now()) role-scoped 90-day memory items
 * with re-authorized relative `/app` deep links.
 * Dual-role safe: active-org visiting doctors (`!memberRole && doctorProfile?.id`)
 * are strictly locked to their own `doctor_scope_id` resource(s).
 */
export async function GET(request: Request) {
  try {
    const { user, organization, memberRole, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!organization) return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });

    const isVisitingInActiveOrg = isVisitingDoctorOnly || (!memberRole && Boolean(doctorProfile?.id));
    if (!memberRole && !isVisitingInActiveOrg) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const q = normalizeMemorySearchQuery(searchParams.get("q"));
    const rawType = searchParams.get("entityType");
    if (rawType && !(MEMORY_ENTITY_TYPES as readonly string[]).includes(rawType)) {
      return NextResponse.json({ error: "Invalid entityType" }, { status: 400 });
    }

    const admin = createAdminClient();
    const allowedMinRoles = allowedMemoryMinRolesForCaller(memberRole, isVisitingInActiveOrg);
    const nowIso = new Date().toISOString();

    let scopedResourceIds: string[] | null = null;
    if (isVisitingInActiveOrg) {
      if (!doctorProfile?.id) {
        return NextResponse.json({ migrationReady: true, items: [] });
      }
      const { data: linkRows, error: linkErr } = await admin
        .from("doctor_clinic_links")
        .select("resource_id")
        .eq("organization_id", organization.id)
        .eq("doctor_id", doctorProfile.id)
        .eq("status", "active");
      if (linkErr) {
        return NextResponse.json({ error: "Could not verify chamber link" }, { status: 503 });
      }
      const ids = Array.from(
        new Set((linkRows ?? []).map((r) => String(r.resource_id ?? "")).filter(Boolean))
      );
      if (ids.length === 0) {
        return NextResponse.json({ migrationReady: true, items: [] });
      }
      scopedResourceIds = ids;
    }

    const matches: Array<{
      id: string;
      entityType: string;
      entityId: string;
      summaryText: string;
      sourceHref: string;
      createdAt: string;
      expiresAt: string;
    }> = [];

    const maxToScan = q ? MAX_SCAN_ROWS : 100;
    for (let from = 0; from < maxToScan && matches.length < 30; from += PAGE_SIZE) {
      const to = Math.min(from + PAGE_SIZE - 1, maxToScan - 1);
      let query = admin
        .from("copilot_memory_items")
        .select("id, entity_type, entity_id, summary_text, source_href, created_at, expires_at")
        .eq("organization_id", organization.id)
        .gt("expires_at", nowIso)
        .in("allowed_min_role", allowedMinRoles)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to);

      if (rawType) {
        query = query.eq("entity_type", rawType);
      }
      if (scopedResourceIds) {
        query = query.in("doctor_scope_id", scopedResourceIds);
      }

      const { data, error } = await query;
      if (error) {
        if (isMissingRelationOrRpcError(error)) {
          return NextResponse.json({ migrationReady: false, items: [] });
        }
        console.error("[copilot-memory] GET error:", error.message);
        return NextResponse.json({ error: "Memory recall unavailable" }, { status: 500 });
      }

      const batch = data ?? [];
      for (const row of batch) {
        const entityType = String(row.entity_type);
        const summaryText = String(row.summary_text ?? "").slice(0, 400);
        if (q && !summaryText.toLowerCase().includes(q) && !entityType.includes(q)) continue;
        matches.push({
          id: String(row.id),
          entityType,
          entityId: String(row.entity_id),
          summaryText,
          sourceHref: sanitizeMemoryHref(row.source_href),
          createdAt: String(row.created_at),
          expiresAt: String(row.expires_at),
        });
        if (matches.length >= 30) break;
      }
      if (batch.length < PAGE_SIZE) break;
    }

    return NextResponse.json({ migrationReady: true, items: matches });
  } catch (err) {
    console.error("[copilot-memory] GET failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Memory recall unavailable" }, { status: 500 });
  }
}

/**
 * DELETE /api/copilot/memory?id=<uuid>
 * Owner/Admin DPDP erasure action deleting a specific memory item inside the caller's org.
 */
export async function DELETE(request: Request) {
  try {
    const { user, organization, memberRole, isVisitingDoctorOnly } = await getWorkspace();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!organization) return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });

    const role = String(memberRole ?? "member").toLowerCase();
    const isAdminOrOwner = !isVisitingDoctorOnly && (role === "owner" || role === "admin");
    if (!isAdminOrOwner) {
      return NextResponse.json({ error: "Only clinic owners and admins can erase memory items." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Valid memory item id is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: deletedRows, error } = await admin
      .from("copilot_memory_items")
      .delete()
      .eq("id", id)
      .eq("organization_id", organization.id)
      .select("id");

    if (error) {
      if (isMissingRelationOrRpcError(error)) {
        return NextResponse.json({ migrationReady: false, deleted: false }, { status: 404 });
      }
      console.error("[copilot-memory] DELETE error:", error.message);
      return NextResponse.json({ error: "Could not erase memory item" }, { status: 500 });
    }

    if (!deletedRows || deletedRows.length === 0) {
      return NextResponse.json({ ok: false, deleted: false, error: "Memory item not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deleted: true });
  } catch (err) {
    console.error("[copilot-memory] DELETE failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Could not erase memory item" }, { status: 500 });
  }
}
