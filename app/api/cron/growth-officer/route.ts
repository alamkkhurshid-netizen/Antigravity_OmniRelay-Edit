import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isWorkerPaused, recordWorkerPauseAudit } from "@/lib/runtime-controls";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { runAiVisibilityAudit } from "@/lib/geo/audit-engine";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

export async function GET(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Check Runtime Worker Kill Switch
    const pauseCheck = await isWorkerPaused("growth_officer");
    if (pauseCheck.paused) {
      console.warn(`[Growth Officer] Job paused via ${pauseCheck.controlKey}: ${pauseCheck.reason}`);
      await recordWorkerPauseAudit("growth_officer", {
        controlKey: pauseCheck.controlKey || "WORKER_ENABLED",
        message: `Growth officer weekly report skipped: ${pauseCheck.reason}`,
      });
      return NextResponse.json(
        { status: "paused", reason: pauseCheck.reason, controlKey: pauseCheck.controlKey },
        { status: 200 }
      );
    }

    const systemToken = process.env.WHATSAPP_SYSTEM_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_ID;
    const founderNumber = process.env.FOUNDER_WHATSAPP_NUMBER;
    const supabaseKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    const apiKey = process.env.GEMINI_API_KEY || "";

    if (!supabaseKey) {
      return NextResponse.json({ error: "Missing Supabase config" }, { status: 500 });
    }

    const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || "", supabaseKey);
    const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400000).toISOString();

    console.log("[Growth Officer] Commencing weekly analytics aggregation...");

    // 2. Aggregate Weekly Data Metrics (last 7 days)
    const { count: ctoFixesCount } = await supabase
      .from('ai_governance_queue')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'approved')
      .gte('created_at', sevenDaysAgoIso);

    const { count: supportDraftsCount } = await supabase
      .from('ai_agent_drafts')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgoIso);

    // 2.5 Weekly AI Visibility Radar Sweep for Geo-Audit Enabled Clinics (skip recently audited in last 6 days)
    let geoClinicsAudited = 0;
    try {
      const sixDaysAgo = new Date(Date.now() - 6 * 86400000).toISOString();
      // Paginate through all geo_audit_enabled orgs (capped at 200/sweep) so orgs #26+ aren't starved
      const dueGeoOrgs: Array<{ id: string; name: string; category: string | null }> = [];
      for (let offset = 0; offset < 200 && dueGeoOrgs.length < 25; offset += 50) {
        const { data: geoPage } = await supabase
          .from("organizations")
          .select("id, name, category")
          .eq("geo_audit_enabled", true)
          .order("created_at", { ascending: true })
          .range(offset, offset + 49);
        if (!geoPage || geoPage.length === 0) break;

        for (const gOrg of geoPage) {
          if (dueGeoOrgs.length >= 25) break;
          const geoEnt = await checkFeatureEntitlement(String(gOrg.id), "geo_ai_growth").catch(() => null);
          if (!geoEnt?.allowed) continue;

          const { count: recentCount } = await supabase
            .from("ai_visibility_audits")
            .select("*", { count: "exact", head: true })
            .eq("organization_id", gOrg.id)
            .eq("is_prospect", false)
            .gte("created_at", sixDaysAgo);
          if ((recentCount ?? 0) > 0) continue;
          dueGeoOrgs.push(gOrg as { id: string; name: string; category: string | null });
        }
        if (geoPage.length < 50) break;
      }

      for (const gOrg of dueGeoOrgs) {
        const { data: loc } = await supabase
          .from("business_locations")
          .select("address, phone")
          .eq("organization_id", gOrg.id)
          .eq("active", true)
          .limit(1)
          .maybeSingle();

        const addr = (loc?.address as Record<string, string> | null) ?? {};
        if (!addr.city?.trim()) continue;
        const report = await runAiVisibilityAudit({
          clinicName: String(gOrg.name),
          city: addr.city.trim(),
          locality: addr.line1 || "",
          specialty: String(gOrg.category || "Specialty Clinic"),
          competitors: [],
          targetPhone: loc?.phone ? String(loc.phone) : null,
          maxPrompts: 5,
        });

        const { error: auditErr } = await supabase.from("ai_visibility_audits").insert({
          share_code: report.shareCode,
          organization_id: gOrg.id,
          is_prospect: false,
          clinic_name: report.clinicName,
          city: report.city,
          locality: report.locality,
          specialty: report.specialty,
          competitors: report.competitors,
          prompts_run: report.prompts,
          overall_mention_rate: report.overallMentionRate,
          gemini_score: report.geminiScore,
          openai_score: report.openaiScore,
          perplexity_score: report.perplexityScore,
          maps_score: report.mapsScore,
          readiness_score: report.readinessScore,
          technical_checks: report.technicalChecks,
          citations: report.topCitations,
          fact_drift_alerts: report.factDriftAlerts,
          engine_status: report.engineStatus,
          summary_text: report.summaryText,
        });
        if (auditErr) {
          console.warn("[Growth Officer] Failed inserting ai_visibility_audits:", gOrg.id, auditErr.message);
          continue;
        }
        const growthAccess = await canRunAgentForOrg(supabase, String(gOrg.id), "growth_officer_agent");
        if (growthAccess.allowed) {
          await runGrowthScanForOrg(supabase, String(gOrg.id)).catch(() => null);
        }
        geoClinicsAudited += 1;
      }
    } catch (geoErr) {
      console.warn("[Growth Officer] Weekly GEO sweep skipped:", geoErr);
    }

    // 3. Optional Founder Weekly Brief (skip cleanly if WA/Gemini env vars are unset)
    if (!systemToken || !phoneNumberId || !founderNumber || !apiKey) {
      return NextResponse.json({
        status: "success",
        geoClinicsAudited,
        founderBriefSkipped: "Missing FOUNDER_WHATSAPP_NUMBER / WHATSAPP / GEMINI env vars",
      });
    }

    const { fetchWithGeminiFallback } = await import("@/lib/ai/model-resolver");
    const prompt = `
      You are the Synthycon "Growth & Strategy Officer" Agent.
      It is Monday morning. You are preparing a concise, high-impact weekly WhatsApp brief for the Founder.
      
      Weekly Metrics:
      - Super CTO Autonomous Code Fixes Approved: ${ctoFixesCount || 0}
      - Support Lead Customer Drafts Generated: ${supportDraftsCount || 0}
      - Weekly GEO AI Visibility Audits Completed: ${geoClinicsAudited}
      
      Task:
      Write a short, professional, and encouraging WhatsApp message to the founder summarizing these metrics. 
      Point out how much time the multi-agent system saved them this week. 
      Keep it under 100 words. Do not use Markdown, just plain text with emojis.
    `;

    const { response: llmRes } = await fetchWithGeminiFallback({
      apiKey,
      preferredModel: "gemini-2.5-flash",
      buildUrl: (model) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      body: {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4 },
      },
    });
    const llmData = llmRes?.ok ? await llmRes.json().catch(() => null) : null;
    const brief =
      llmData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      `Weekly Summary: ${ctoFixesCount || 0} CTO updates approved, ${supportDraftsCount || 0} support drafts reviewed, ${geoClinicsAudited} GEO clinic audits completed.`;

    console.log("[Growth Officer] Strategy Brief generated. Sending to Founder...");

    // 4. Send the Strategic Brief via WhatsApp
    const messageText = `📈 *Growth Officer Weekly Brief* 📈\n\n${brief}`;
    
    await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${systemToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: founderNumber,
        type: "text",
        text: { body: messageText }
      })
    });

    return NextResponse.json({ status: "success", brief: messageText });

  } catch (error: any) {
    console.error("[Growth Officer] Internal Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
