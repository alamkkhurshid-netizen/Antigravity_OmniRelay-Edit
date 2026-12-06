import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";

export async function sendWeeklyAuditDigests(runId: string) {
  const admin = createAdminClient();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/$/, "");

  const { data: audits } = await admin
    .from("voice_clinic_weekly_audits")
    .select("*")
    .eq("run_id", runId)
    .is("digest_sent_at", null);

  let sentCount = 0;
  for (const audit of audits || []) {
    try {
      const [{ data: suggestions }, { data: owners }] = await Promise.all([
        admin
          .from("voice_audit_suggestions")
          .select("id, title, reason, evidence_count, approval_token")
          .eq("audit_id", audit.id)
          .eq("status", "pending")
          .limit(3),
        admin
          .from("agents")
          .select("extra, name")
          .eq("organization_id", audit.organization_id)
          .eq("ai", false)
          .limit(5),
      ]);

      const ownerEmail = (owners || [])
        .map((o: any) => o?.extra?.email)
        .find((e: any) => typeof e === "string" && e.includes("@"));

      if (ownerEmail) {
        const itemsHtml = (suggestions || [])
          .map((s: any) => {
            const approveUrl = `${appUrl}/voice-audit/approve?token=${encodeURIComponent(s.approval_token)}&via=email_link`;
            return `<li style="margin-bottom:12px;">
              <strong>${s.title}</strong> (${s.evidence_count} call(s))<br/>
              <span style="color:#475569;font-size:13px;">${s.reason}</span><br/>
              <a href="${approveUrl}" style="display:inline-block;margin-top:6px;padding:6px 12px;background:#0f766e;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;">Review &amp; Push Live</a>
            </li>`;
          })
          .join("");

        await sendEmail({
          to: ownerEmail,
          subject: `Synthycon Weekly Voice Audit (${audit.quality_score}/100) — ${audit.clinic_name}`,
          html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
            <h2>Weekly Voice Quality Report: ${audit.clinic_name}</h2>
            <p><strong>Score:</strong> ${audit.quality_score}/100 (${String(audit.risk_tier).toUpperCase()}) • <strong>Calls:</strong> ${audit.total_calls}</p>
            <p>${audit.summary}</p>
            ${itemsHtml ? `<h3>Recommended Live Improvements</h3><ul>${itemsHtml}</ul>` : `<p>Your voice agent performed smoothly this week — no urgent changes needed.</p>`}
            <p style="font-size:12px;color:#64748b;">Or manage all suggestions inside <a href="${appUrl}/app/agents">Synthycon Voice Analytics</a>.</p>
          </div>`,
          tags: [{ name: "category", value: "voice_weekly_audit" }],
        });
      }

      await admin
        .from("voice_clinic_weekly_audits")
        .update({ digest_sent_at: new Date().toISOString() })
        .eq("id", audit.id);
      sentCount += 1;
    } catch (err) {
      console.warn(`[VoiceAuditDigest] Failed digest for org ${audit.organization_id}:`, err);
    }
  }

  return { sentCount };
}
