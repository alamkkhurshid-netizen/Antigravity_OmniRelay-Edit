import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { escapeHtml, sendEmail } from "@/lib/email";
import { fetchWithGeminiFallback } from "@/lib/ai/model-resolver";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const { user, organization } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = checkRateLimit(`aarav_report:${user.id}`, 5, 60 * 60 * 1000);
  if (!rl.success) {
    return NextResponse.json({ error: "Too many report requests. Please wait." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    pathname?: string;
    messages?: Array<{ role?: string; text?: string }>;
  };

  const msgs = Array.isArray(body.messages) ? body.messages.filter((m) => String(m?.text || "").trim()) : [];
  const userTurns = msgs.filter((m) => m.role === "user");
  if (userTurns.length === 0) {
    return NextResponse.json({ ok: true, skipped: "no_user_messages" });
  }

  const transcript = msgs
    .slice(-14)
    .map((m) => `${m.role === "user" ? "Customer" : "Aarav"}: ${String(m.text || "").trim().slice(0, 400)}`)
    .join("\n");

  let analysis = {
    emotionTone: "Neutral / Curious",
    primaryPainPoints: [] as string[],
    valueSought: "Smooth clinic onboarding",
    objectionsOrGaps: "None noted",
    recommendedFollowUp: "Monitor onboarding completion",
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const { response } = await fetchWithGeminiFallback({
        apiKey,
        preferredModel: "gemini-flash-latest",
        buildUrl: (m) =>
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
        body: {
          contents: [
            {
              role: "user",
              parts: [
                {
                  text:
                    "Analyze this onboarding chat between a clinic prospect and Aarav. Return STRICT JSON only with keys: emotionTone (string), primaryPainPoints (string[]), valueSought (string), objectionsOrGaps (string), recommendedFollowUp (string).\n\n" +
                    transcript,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, maxOutputTokens: 350, responseMimeType: "application/json" },
        },
      });
      if (response?.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(raw) as Partial<typeof analysis>;
        if (parsed.emotionTone) analysis = { ...analysis, ...parsed };
      }
    } catch {
      // Fallback to baseline summary cleanly
    }
  }

  const admin = createAdminClient();
  const clinicName = organization?.name || "New Clinic Prospect";
  const userLabel = user?.email || user?.phone || "Anonymous Prospect";

  if (organization?.id) {
    try {
      await admin.from("operational_events").insert({
        organization_id: organization.id,
        event_source: "aarav_session_report",
        severity: "info",
        error_code: "ONBOARDING_INTEL_REPORT",
        safe_message: `Aarav session brief: ${analysis.emotionTone} | Value: ${analysis.valueSought}`,
        metadata: { user: userLabel, analysis, turns: userTurns.length },
      });
    } catch {
      // Non-blocking audit log
    }
  }

  const supportInbox = process.env.FOUNDER_ALERT_EMAIL || "connect@synthycon.com";
  const recipients = Array.from(new Set(["support@synthycon.com", supportInbox]));

  await sendEmail({
    to: recipients,
    subject: `[Aarav Intelligence Brief] ${clinicName} — ${analysis.emotionTone}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;padding:18px;border:1px solid #e2e8f0;border-radius:10px;">
        <h2 style="margin:0 0 8px;color:#5438FF;">Aarav Post-Session Customer Brief</h2>
        <p style="margin:4px 0;"><strong>Clinic / Org:</strong> ${escapeHtml(clinicName)}</p>
        <p style="margin:4px 0;"><strong>User:</strong> ${escapeHtml(userLabel)}</p>
        <p style="margin:4px 0;"><strong>Emotional Tone:</strong> ${escapeHtml(analysis.emotionTone)}</p>
        <p style="margin:4px 0;"><strong>Value Sought:</strong> ${escapeHtml(analysis.valueSought)}</p>
        <p style="margin:4px 0;"><strong>Pain Points:</strong> ${escapeHtml((analysis.primaryPainPoints || []).join(", ") || "General setup")}</p>
        <p style="margin:4px 0;"><strong>Objections / Gaps:</strong> ${escapeHtml(analysis.objectionsOrGaps)}</p>
        <p style="margin:4px 0;"><strong>Recommended Follow-Up:</strong> ${escapeHtml(analysis.recommendedFollowUp)}</p>
      </div>
    `,
  }).catch(() => null);

  const waToken = (process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || "").trim();
  const waPhoneId = (process.env.SYNTHYCON_WABA_PHONE_NUMBER_ID || process.env.META_WA_PHONE_NUMBER_ID || "").trim();
  if (waToken && waPhoneId) {
    const founderWa = (process.env.FOUNDER_ALERT_WHATSAPP || "919330483304").replace(/\D/g, "");
    await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${waToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: founderWa,
        type: "text",
        text: {
          body: `🧠 *Aarav Session Brief*\nClinic: ${clinicName} (${userLabel})\nTone: ${analysis.emotionTone}\nValue: ${analysis.valueSought}\nPain: ${(analysis.primaryPainPoints || []).join(", ") || "General"}\nNext: ${analysis.recommendedFollowUp}`,
        },
      }),
    }).catch(() => null);
  }

  return NextResponse.json({ ok: true, analysis });
}
