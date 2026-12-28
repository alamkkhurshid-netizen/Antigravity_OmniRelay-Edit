import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export const ACTIVE_BRANCH_COOKIE = "synthycon_branch_id";

export interface WorkspaceBranchSummary {
  id: string;
  name: string;
  location_type: string;
  parent_branch_id: string | null;
}

export interface ActiveBranchContext {
  activeBranchId: string | null;
  defaultBranchId: string | null;
  activeBranchName: string | null;
  branches: WorkspaceBranchSummary[];
  /** Physical branch ID plus every child OPD chamber belonging to that branch (null when viewing All Branches). */
  expandedLocationIds: string[] | null;
}

/**
 * Resolves the active branch strictly within the user's organization.
 * Cookie `synthycon_branch_id` wins ("all" -> null/All Branches), falling back to
 * `onboarding_profiles.default_branch_id` when unset, and always validates org ownership.
 */
export async function resolveActiveBranch(
  organizationId: string,
  supabase: SupabaseClient
): Promise<ActiveBranchContext> {
  const cookieStore = await cookies();
  const cookieRaw = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value?.trim() || "";

  const [{ data: allLocations }, { data: profileRow }] = await Promise.all([
    supabase
      .from("business_locations")
      .select("id, name, location_type, parent_branch_id")
      .eq("organization_id", organizationId)
      .eq("active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("onboarding_profiles")
      .select("default_branch_id")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const locs = (allLocations ?? []) as WorkspaceBranchSummary[];
  const branches = locs.filter((l) => String(l.location_type || "clinic") !== "chamber");
  const defaultBranchId =
    profileRow?.default_branch_id && branches.some((b) => b.id === profileRow.default_branch_id)
      ? String(profileRow.default_branch_id)
      : null;

  let activeBranchId: string | null = null;
  if (cookieRaw === "all") {
    activeBranchId = null;
  } else if (cookieRaw && branches.some((b) => b.id === cookieRaw)) {
    activeBranchId = cookieRaw;
  } else if (!cookieRaw && defaultBranchId) {
    activeBranchId = defaultBranchId;
  } else if (branches.length === 1) {
    activeBranchId = branches[0].id;
  }

  const activeBranch = activeBranchId ? branches.find((b) => b.id === activeBranchId) ?? null : null;

  let expandedLocationIds: string[] | null = null;
  if (activeBranchId) {
    const childChambers = locs
      .filter((l) => l.location_type === "chamber" && l.parent_branch_id === activeBranchId)
      .map((l) => l.id);
    expandedLocationIds = [activeBranchId, ...childChambers];
  }

  return {
    activeBranchId,
    defaultBranchId,
    activeBranchName: activeBranch?.name ?? null,
    branches,
    expandedLocationIds,
  };
}
