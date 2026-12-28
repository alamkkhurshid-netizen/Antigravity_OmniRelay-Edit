import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { ACTIVE_BRANCH_COOKIE } from "@/lib/workspace-branch";

export async function POST(request: Request) {
  const { supabase, organization, user } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!organization) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 409 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    branchId?: string | null;
    persistDefault?: boolean;
  };

  const rawBranchId = body.branchId === null || body.branchId === "all" || body.branchId === ""
    ? null
    : String(body.branchId || "").trim();

  if (rawBranchId !== null) {
    const { data: loc } = await supabase
      .from("business_locations")
      .select("id, location_type")
      .eq("id", rawBranchId)
      .eq("organization_id", organization.id)
      .eq("active", true)
      .maybeSingle();

    if (!loc || String(loc.location_type || "clinic") === "chamber") {
      return NextResponse.json({ error: "Branch does not belong to this workspace." }, { status: 403 });
    }
  }

  if (body.persistDefault) {
    const { data: rpcRes, error: rpcErr } = await supabase.rpc("set_default_workspace_branch", {
      p_organization_id: organization.id,
      p_branch_id: rawBranchId,
    });
    if (rpcErr || (rpcRes && rpcRes.ok === false)) {
      return NextResponse.json(
        { error: rpcErr?.message || (rpcRes as { error?: string } | null)?.error || "Failed to save default branch." },
        { status: 400 }
      );
    }
  }

  const response = NextResponse.json({ ok: true, branchId: rawBranchId ?? "all" });
  response.cookies.set(ACTIVE_BRANCH_COOKIE, rawBranchId ?? "all", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 90 * 24 * 60 * 60,
  });
  return response;
}
