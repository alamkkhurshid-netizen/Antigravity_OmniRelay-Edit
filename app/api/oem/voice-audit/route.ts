import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runVoiceAuditPipeline } from "@/lib/voice/audit-engine";

export const dynamic = "force-dynamic";

async function requireOemOperator() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, status: 401, user: null };
  const { data: isOperator } = await supabase.rpc("is_oem_operator");
  if (!isOperator) return { ok: false as const, status: 403, user };
  return { ok: true as const, status: 200, user };
}

export async function GET() {
  try {
    const auth = await requireOemOperator();
    if (!auth.ok) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });

    const admin = createAdminClient();
    const [{ data: runs }, { data: clinicAudits, error }, { data: globalProposals }, { data: platformRules }] =
      await Promise.all([
        admin.from("voice_audit_runs").select("*").order("created_at", { ascending: false }).limit(5),
        admin
          .from("voice_clinic_weekly_audits")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
        admin
          .from("voice_audit_global_proposals")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
        admin.from("platform_voice_rules").select("*").order("rule_key"),
      ]);

    if (error && (error.code === "42P01" || error.code === "PGRST205")) {
      return NextResponse.json({ migrationRequired: true, clinicAudits: [], globalProposals: [], platformRules: [] });
    }

    // Deduplicate latest audit per clinic
    const latestByClinic = new Map<string, any>();
    for (const row of clinicAudits || []) {
      if (!latestByClinic.has(row.organization_id)) latestByClinic.set(row.organization_id, row);
    }
    const leaderboard = Array.from(latestByClinic.values()).sort((a, b) => a.quality_score - b.quality_score);

    return NextResponse.json({
      migrationRequired: false,
      runs: runs || [],
      clinicLeaderboard: leaderboard,
      globalProposals: globalProposals || [],
      platformRules: platformRules || [],
    });
  } catch (err: any) {
    console.error("[OEM_VOICE_AUDIT_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireOemOperator();
    if (!auth.ok || !auth.user) return NextResponse.json({ error: "Forbidden" }, { status: auth.status });

    const body = await req.json();
    const action = String(body?.action || "");
    const admin = createAdminClient();

    if (action === "run_fleet_audit") {
      const res = await runVoiceAuditPipeline({
        scope: "manual_oem",
        triggeredBy: auth.user.id,
      });
      return NextResponse.json({ ok: true, ...res });
    }

    if (action === "deploy_global_rule") {
      const proposalId = String(body?.proposal_id || "");
      const { data: prop } = await admin
        .from("voice_audit_global_proposals")
        .select("*")
        .eq("id", proposalId)
        .maybeSingle();

      if (!prop || prop.proposal_type !== "global_config") {
        return NextResponse.json({ error: "Global config proposal not found" }, { status: 404 });
      }

      const patch = prop.proposed_rule_patch || {};
      if (Array.isArray(patch.add_terms) && patch.add_terms.length > 0) {
        const { data: existingKt } = await admin
          .from("platform_voice_rules")
          .select("rule_value, version")
          .eq("rule_key", "global_keyterms")
          .maybeSingle();
        const prevTerms = Array.isArray(existingKt?.rule_value) ? existingKt.rule_value : [];
        const merged = Array.from(new Set([...prevTerms, ...patch.add_terms])).slice(0, 120);
        await admin.from("platform_voice_rules").upsert(
          {
            rule_key: "global_keyterms",
            rule_value: merged,
            version: (existingKt?.version || 0) + 1,
            updated_by: auth.user.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "rule_key" }
        );
      }

      if (typeof patch.global_prompt_addenda === "string" && patch.global_prompt_addenda.trim()) {
        const { data: existingPr } = await admin
          .from("platform_voice_rules")
          .select("rule_value, version")
          .eq("rule_key", "global_prompt_addenda")
          .maybeSingle();
        const prevLines = Array.isArray(existingPr?.rule_value) ? existingPr.rule_value : [];
        const mergedLines = Array.from(new Set([...prevLines, patch.global_prompt_addenda.trim()])).slice(0, 30);
        await admin.from("platform_voice_rules").upsert(
          {
            rule_key: "global_prompt_addenda",
            rule_value: mergedLines,
            version: (existingPr?.version || 0) + 1,
            updated_by: auth.user.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "rule_key" }
        );
      }

      const { data: updated } = await admin
        .from("voice_audit_global_proposals")
        .update({
          status: "approved_deployed",
          approved_by: auth.user.id,
          deployed_at: new Date().toISOString(),
        })
        .eq("id", proposalId)
        .select("*")
        .single();

      await admin.from("oem_audit_events").insert({
        actor_user_id: auth.user.id,
        event_type: "voice_global_rule_deployed",
        metadata: { proposal_id: proposalId, title: prop.title },
      });

      return NextResponse.json({ ok: true, proposal: updated });
    }

    if (action === "mark_exported" || action === "dismiss_global") {
      const status = action === "mark_exported" ? "exported" : "dismissed";
      const { data: updated } = await admin
        .from("voice_audit_global_proposals")
        .update({ status })
        .eq("id", String(body?.proposal_id || ""))
        .select("*")
        .single();
      return NextResponse.json({ ok: true, proposal: updated });
    }

    return NextResponse.json({ error: "Unsupported OEM audit action" }, { status: 400 });
  } catch (err: any) {
    console.error("[OEM_VOICE_AUDIT_POST] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
