import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActorVoiceRole } from "@/lib/voice/security";
import { runVoiceAuditPipeline } from "@/lib/voice/audit-engine";
import { applyVoiceAuditSuggestion, rollbackVoiceAuditSuggestion } from "@/lib/voice/audit-apply";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createAdminClient();
    const [{ data: audits, error: auditErr }, { data: suggestions }] = await Promise.all([
      admin
        .from("voice_clinic_weekly_audits")
        .select("*")
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .limit(4),
      admin
        .from("voice_audit_suggestions")
        .select("id, audit_id, category, title, reason, evidence_count, proposed_patch, status, approved_via, applied_at, created_at")
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    if (auditErr && (auditErr.code === "42P01" || auditErr.code === "PGRST205")) {
      return NextResponse.json({ migrationRequired: true, latestAudit: null, suggestions: [] });
    }

    const { role, clinicRole } = await getActorVoiceRole(supabase, organization.id, user.id);
    const canApprove = role === "owner" || role === "admin" || clinicRole === "doctor";

    return NextResponse.json({
      migrationRequired: false,
      latestAudit: (audits || [])[0] || null,
      recentAudits: audits || [],
      suggestions: suggestions || [],
      canApprove,
    });
  } catch (err: any) {
    console.error("[VOICE_AUDIT_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { role, clinicRole } = await getActorVoiceRole(supabase, organization.id, user.id);
    if (role !== "owner" && role !== "admin" && clinicRole !== "doctor") {
      return NextResponse.json(
        { error: "Forbidden: Approving or triggering voice AI audits requires owner, admin, or doctor role." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = String(body?.action || "");

    if (action === "run_audit") {
      const res = await runVoiceAuditPipeline({
        scope: "manual_clinic",
        organizationId: organization.id,
        triggeredBy: user.id,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "approve") {
      const res = await applyVoiceAuditSuggestion({
        suggestionId: String(body?.suggestion_id || ""),
        organizationId: organization.id,
        approvedBy: user.id,
        approvedVia: "dashboard",
      });
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
      return NextResponse.json({ ok: true, suggestion: res.suggestion });
    }

    if (action === "dismiss") {
      const admin = createAdminClient();
      const { data, error } = await admin
        .from("voice_audit_suggestions")
        .update({ status: "dismissed" })
        .eq("id", String(body?.suggestion_id || ""))
        .eq("organization_id", organization.id)
        .eq("status", "pending")
        .select("*")
        .single();
      if (error || !data) return NextResponse.json({ error: "Pending suggestion not found" }, { status: 404 });
      return NextResponse.json({ ok: true, suggestion: data });
    }

    if (action === "rollback") {
      const res = await rollbackVoiceAuditSuggestion({
        suggestionId: String(body?.suggestion_id || ""),
        organizationId: organization.id,
      });
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
      return NextResponse.json({ ok: true, suggestion: res.suggestion });
    }

    return NextResponse.json({ error: "Unsupported audit action" }, { status: 400 });
  } catch (err: any) {
    console.error("[VOICE_AUDIT_POST] Error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
