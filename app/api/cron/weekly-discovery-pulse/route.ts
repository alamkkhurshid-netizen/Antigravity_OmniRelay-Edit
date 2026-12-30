import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWorkerPaused, recordWorkerPauseAudit } from "@/lib/runtime-controls";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { buildWeeklyDiscoveryPulseForOrg } from "@/lib/geo/weekly-pulse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const pauseCheck = await isWorkerPaused("weekly_discovery_pulse");
  if (pauseCheck.paused) {
    await recordWorkerPauseAudit("weekly_discovery_pulse", {
      controlKey: pauseCheck.controlKey || "WORKER_ENABLED",
      message: `Weekly discovery pulse skipped: ${pauseCheck.reason}`,
    });
    return NextResponse.json({ status: "paused", reason: pauseCheck.reason });
  }

  const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const waToken = process.env.WHATSAPP_SYSTEM_TOKEN;
  const templateName = process.env.WHATSAPP_WEEKLY_PULSE_TEMPLATE_NAME;
  const admin = createAdminClient();

  const { data: orgs, error: orgsErr } = await admin
    .from("organizations")
    .select("id, name, owner_whatsapp_phone, is_demo")
    .eq("is_demo", false)
    .order("created_at", { ascending: true })
    .limit(100);

  if (orgsErr) {
    return NextResponse.json({ error: orgsErr.message }, { status: 500 });
  }

  const results: Array<{ organizationId: string; status: string; clinicName: string }> = [];

  for (const org of (orgs ?? []) as Array<{ id: string; name: string; owner_whatsapp_phone?: string | null }>) {
    const pulse = await buildWeeklyDiscoveryPulseForOrg(admin, org);
    if (!pulse) continue;

    if (dryRun || !phoneId || !waToken || !templateName) {
      results.push({
        organizationId: org.id,
        clinicName: org.name,
        status: dryRun
          ? "dry_run"
          : !templateName
            ? "template_not_configured"
            : "whatsapp_not_configured",
      });
      continue;
    }

    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${waToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: pulse.recipientPhone,
          type: "template",
          template: {
            name: templateName,
            language: { code: "en" },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: pulse.clinicName },
                  { type: "text", text: String(pulse.aiMapBookings7d) },
                  { type: "text", text: String(pulse.reviewInvites7d) },
                  { type: "text", text: String(pulse.googleTaps7d) },
                ],
              },
            ],
          },
        }),
      });
      results.push({ organizationId: org.id, clinicName: org.name, status: res.ok ? "sent" : `failed_${res.status}` });
    } catch {
      results.push({ organizationId: org.id, clinicName: org.name, status: "error" });
    }
  }

  return NextResponse.json({ ok: true, processed: results.length, results });
}
