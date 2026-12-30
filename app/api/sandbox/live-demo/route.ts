import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml, sendEmail } from "@/lib/email";
import {
  SANDBOX_DAILY_CALL_LIMIT,
  SANDBOX_MAX_CALLS_PER_IP_DAY,
  SANDBOX_MAX_CALL_DURATION_SECONDS,
  SANDBOX_STANDARD_CLINIC,
  SANDBOX_STANDARD_DOCTOR,
  buildDemoCarePassUrl,
  getClientIp,
  hashIdentity,
  hashOtp,
  normalizeSandboxPhone,
  sendSandboxTemplateBundleWhatsApp,
  todayIstDateKey,
} from "@/lib/sandbox/demo-engine";
import { verifySignedEngagement } from "@/lib/sandbox/engagement";
import type { DemoLanguageId, WorkflowId } from "@/lib/sandbox/cached-workflows";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      challengeId?: string;
      otpCode?: string;
      phone?: string;
      countryCode?: string;
      visitorName?: string;
      workflow?: WorkflowId;
      language?: DemoLanguageId;
      engagementToken?: string;
      interactionCount?: number;
    };

    const challengeId = String(body.challengeId || "").trim();
    const otpCode = String(body.otpCode || "").trim();
    const phoneInfo = normalizeSandboxPhone(body.phone || "", body.countryCode || "+91");
    const visitorName = String(body.visitorName || "").trim().slice(0, 48) || "Guest";
    const workflow: WorkflowId =
      body.workflow === "reminder" ||
      body.workflow === "followup" ||
      body.workflow === "broadcast"
        ? body.workflow
        : "booking";
    const language = String(body.language || "en-IN").trim().slice(0, 16) as DemoLanguageId;

    if (!challengeId || !/^\d{6}$/.test(otpCode) || !phoneInfo.valid) {
      return NextResponse.json(
        { ok: false, error: "Enter the 6-digit verification code received on WhatsApp." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const phoneHash = hashIdentity("phone", phoneInfo.identityKey);
    const ipHash = hashIdentity("ip", getClientIp(request));

    const { data: run, error: fetchErr } = await admin
      .from("sandbox_demo_runs")
      .select("*")
      .eq("id", challengeId)
      .maybeSingle();

    if (fetchErr || !run) {
      return NextResponse.json(
        { ok: false, error: "Verification session not found. Please request a fresh code." },
        { status: 404 }
      );
    }
    if (run.phone_hash !== phoneHash) {
      return NextResponse.json({ ok: false, error: "Phone number mismatch." }, { status: 400 });
    }
    if (run.verified_at) {
      return NextResponse.json(
        { ok: false, error: "This verification code has already been used." },
        { status: 400 }
      );
    }
    if (run.otp_expires_at && new Date(run.otp_expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { ok: false, error: "Verification code expired. Please request a new one." },
        { status: 400 }
      );
    }
    if ((run.otp_attempts ?? 0) >= 5) {
      return NextResponse.json(
        { ok: false, error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 }
      );
    }

    if (run.otp_hash !== hashOtp(challengeId, otpCode)) {
      await admin
        .from("sandbox_demo_runs")
        .update({ otp_attempts: (run.otp_attempts ?? 0) + 1 })
        .eq("id", challengeId);
      const remaining = Math.max(0, 4 - (run.otp_attempts ?? 0));
      return NextResponse.json(
        {
          ok: false,
          error: `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        },
        { status: 400 }
      );
    }

    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://care.synthycon.com";
    const carePassUrl = buildDemoCarePassUrl({
      siteUrl,
      businessName: run.business_name || SANDBOX_STANDARD_CLINIC,
      doctorName: run.doctor_name || SANDBOX_STANDARD_DOCTOR,
      vertical: run.vertical || "healthcare",
      workflowGoal: run.workflow_goal,
      visitorName,
    });

    // Check lifetime call lock + IP/daily caps BEFORE dialing
    const todayIst = todayIstDateKey();
    const [{ count: phoneUsed }, { count: ipUsedToday }, { count: globalToday }] =
      await Promise.all([
        admin
          .from("sandbox_demo_runs")
          .select("id", { count: "exact", head: true })
          .eq("phone_hash", phoneHash)
          .eq("call_dispatched", true),
        admin
          .from("sandbox_demo_runs")
          .select("id", { count: "exact", head: true })
          .eq("ip_hash", ipHash)
          .eq("created_day", todayIst)
          .eq("call_dispatched", true),
        admin
          .from("sandbox_demo_runs")
          .select("id", { count: "exact", head: true })
          .eq("created_day", todayIst)
          .eq("call_dispatched", true),
      ]);

    await admin
      .from("sandbox_demo_runs")
      .update({ verified_at: new Date().toISOString() })
      .eq("id", challengeId);

    const dwellCheck = verifySignedEngagement({
      token: body.engagementToken,
      ipHash,
      interactionCount: body.interactionCount,
    });

    let fallbackReason: string | null = null;
    if (!phoneInfo.isIndia) {
      fallbackReason = "global_browser_preview";
    } else if (!dwellCheck.qualified) {
      fallbackReason = "dwell_gate_pending";
    } else if ((phoneUsed ?? 0) > 0) {
      fallbackReason = "already_used";
    } else if ((ipUsedToday ?? 0) >= SANDBOX_MAX_CALLS_PER_IP_DAY) {
      fallbackReason = "ip_limit_reached";
    } else if ((globalToday ?? 0) >= SANDBOX_DAILY_CALL_LIMIT) {
      fallbackReason = "daily_limit_reached";
    }

    let templateBundleDelivered = false;
    if (dwellCheck.qualified && run.whatsapp_sent) {
      const bundleRes = await sendSandboxTemplateBundleWhatsApp({
        metaTo: phoneInfo.metaTo,
        businessName: run.business_name || SANDBOX_STANDARD_CLINIC,
        doctorName: run.doctor_name || SANDBOX_STANDARD_DOCTOR,
        workflowLabel: `${workflow.toUpperCase()} · ${language}`,
        carePassUrl,
      });
      templateBundleDelivered = bundleRes.ok;
    }

    let callDispatched = false;
    let callSid: string | null = null;
    let sessionId: string | null = null;
    let callOutcome = fallbackReason || "preview_only";

    if (!fallbackReason) {
      const voiceUrl = process.env.VOICE_ENGINE_URL;
      const voiceApiKey = process.env.VOICE_ENGINE_API_KEY;
      if (!voiceUrl || !voiceApiKey) {
        fallbackReason = "voice_unavailable";
        callOutcome = "voice_unavailable";
      } else {
        try {
          const dialRes = await fetch(`${voiceUrl.replace(/\/$/, "")}/dial`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": voiceApiKey,
              "x-voice-api-key": voiceApiKey,
            },
            body: JSON.stringify({
              to_phone: phoneInfo.e164,
              patient_name: visitorName,
              doctor_name: run.doctor_name || SANDBOX_STANDARD_DOCTOR,
              appointment_time: "Tomorrow at 10:30 AM",
              caller_id: process.env.SANDBOX_CALLER_ID || process.env.PLIVO_CALLER_ID || "08047291019",
              campaign_type: "sandbox_demo",
              tenant_id: "clinic_default",
              custom_context: {
                sandbox_demo: true,
                sandbox_mode: run.mode,
                clinic_name: run.business_name || SANDBOX_STANDARD_CLINIC,
                doctor_name: run.doctor_name || SANDBOX_STANDARD_DOCTOR,
                business_vertical: run.vertical || "healthcare",
                workflow_goal: run.workflow_goal,
                workflow_type: workflow,
                demo_language: language,
                myna_model: "Myna In-House Indic Language Model",
                use_cached_tts: true,
                enable_voice_rag: true,
                kb_scope: "synthycon_product",
                max_duration_seconds: SANDBOX_MAX_CALL_DURATION_SECONDS,
              },
            }),
          });
          const dialJson = (await dialRes.json().catch(() => ({}))) as {
            call_sid?: string;
            session_id?: string;
            status?: string;
            detail?: { status?: string; reason?: string } | string;
          };

          if (dialRes.ok && dialJson.call_sid) {
            callDispatched = true;
            callSid = dialJson.call_sid;
            sessionId = dialJson.session_id || null;
            callOutcome = "dialing";
          } else if (dialRes.status === 403) {
            fallbackReason = "dnd_blocked";
            callOutcome = "dnd_blocked";
          } else {
            fallbackReason = "carrier_busy";
            callOutcome = "carrier_busy";
          }
        } catch (dialErr) {
          console.error("[Sandbox Live Demo] Voice dial failed:", dialErr);
          fallbackReason = "voice_unavailable";
          callOutcome = "voice_unavailable";
        }
      }
    }

    await admin
      .from("sandbox_demo_runs")
      .update({
        call_dispatched: callDispatched,
        call_session_id: sessionId || callSid,
        call_outcome: callOutcome,
      })
      .eq("id", challengeId);

    const founderEmail = process.env.FOUNDER_ALERT_EMAIL || "connect@synthycon.com";
    void sendEmail({
      to: [founderEmail],
      subject: `[Verified Live Sandbox Demo] ${run.business_name || SANDBOX_STANDARD_CLINIC} (${visitorName})`,
      templateId: "support_ticket",
      html: `
        <div style="font-family: sans-serif; max-width: 560px; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #4f46e5;">Verified Sandbox Call Launched</div>
          <h2 style="margin: 8px 0 12px; color: #071426;">${escapeHtml(visitorName)} · ${escapeHtml(phoneInfo.e164)}</h2>
          <p><strong>Clinic / Business:</strong> ${escapeHtml(String(run.business_name || SANDBOX_STANDARD_CLINIC))}</p>
          <p><strong>Vertical:</strong> ${escapeHtml(String(run.vertical || "healthcare"))} · <strong>Call Outcome:</strong> ${escapeHtml(callOutcome)}</p>
          ${run.workflow_goal ? `<p><strong>Workflow Goal:</strong> ${escapeHtml(String(run.workflow_goal))}</p>` : ""}
        </div>
      `,
    }).catch((err) => console.warn("[Sandbox Live Demo Alert] Email failed:", err));

    return NextResponse.json(
      {
        ok: true,
        verified: true,
        callDispatched,
        callSid,
        sessionId,
        fallbackReason,
        remainingDwellSeconds: dwellCheck.remainingSeconds,
        carePassUrl,
        whatsappDelivered: Boolean(run.whatsapp_sent),
        templateBundleDelivered,
        businessName: run.business_name,
        doctorName: run.doctor_name,
        vertical: run.vertical,
        workflowGoal: run.workflow_goal,
        mode: run.mode,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Sandbox Live Demo Error]:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to launch live demo right now." },
      { status: 500 }
    );
  }
}
