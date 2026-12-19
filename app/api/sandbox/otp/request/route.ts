import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  SANDBOX_STANDARD_CLINIC,
  SANDBOX_STANDARD_DOCTOR,
  type SandboxMode,
  type SandboxVertical,
  getClientIp,
  hashIdentity,
  hashOtp,
  normalizeSandboxPhone,
  sendSandboxOtpWhatsApp,
  todayIstDateKey,
  verifyBotProtection,
} from "@/lib/sandbox/demo-engine";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      phone?: string;
      countryCode?: string;
      mode?: SandboxMode;
      vertical?: SandboxVertical;
      businessName?: string;
      doctorName?: string;
      workflowGoal?: string;
      challengeToken?: string;
      challengeAnswer?: string;
      turnstileToken?: string;
      company_website?: string;
    };

    const ip = getClientIp(request);
    const botCheck = await verifyBotProtection({
      challengeToken: body.challengeToken,
      challengeAnswer: body.challengeAnswer,
      turnstileToken: body.turnstileToken,
      honeypot: body.company_website,
      ip,
    });
    if (!botCheck.ok) {
      return NextResponse.json({ ok: false, error: botCheck.error }, { status: 400 });
    }

    const phoneInfo = normalizeSandboxPhone(body.phone || "", body.countryCode || "+91");
    if (!phoneInfo.valid) {
      return NextResponse.json(
        {
          ok: false,
          error:
            (body.countryCode || "+91") === "+91"
              ? "Please enter a valid 10-digit Indian mobile number (+91)."
              : "Please enter a valid WhatsApp mobile number with country code.",
        },
        { status: 400 }
      );
    }

    const mode: SandboxMode =
      body.mode === "custom_clinic" || body.mode === "custom_business"
        ? body.mode
        : "standard";
    const vertical: SandboxVertical =
      mode === "custom_business" &&
      (body.vertical === "hospitality" || body.vertical === "retail")
        ? body.vertical
        : "healthcare";
    const businessName =
      mode === "standard"
        ? SANDBOX_STANDARD_CLINIC
        : String(body.businessName || "").trim().slice(0, 60) || SANDBOX_STANDARD_CLINIC;
    const doctorName =
      mode === "standard"
        ? SANDBOX_STANDARD_DOCTOR
        : mode === "custom_clinic"
        ? String(body.doctorName || "").trim().slice(0, 60) || SANDBOX_STANDARD_DOCTOR
        : null;
    const workflowGoal = String(body.workflowGoal || "").trim().slice(0, 120) || null;

    const admin = createAdminClient();
    const phoneHash = hashIdentity("phone", phoneInfo.identityKey);
    const ipHash = hashIdentity("ip", ip);

    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const sixtySecsAgo = new Date(Date.now() - 60 * 1000).toISOString();

    const [{ count: ipRecent }, { data: lastPhoneReq }, { count: previousDialCount }] =
      await Promise.all([
        admin
          .from("sandbox_demo_runs")
          .select("id", { count: "exact", head: true })
          .eq("ip_hash", ipHash)
          .gte("created_at", fifteenMinsAgo),
        admin
          .from("sandbox_demo_runs")
          .select("id, created_at")
          .eq("phone_hash", phoneHash)
          .gte("created_at", sixtySecsAgo)
          .limit(1)
          .maybeSingle(),
        admin
          .from("sandbox_demo_runs")
          .select("id", { count: "exact", head: true })
          .eq("phone_hash", phoneHash)
          .eq("call_dispatched", true),
      ]);

    if ((ipRecent ?? 0) >= 5) {
      return NextResponse.json(
        { ok: false, error: "Too many demo verification attempts from this network. Try again in 15 minutes." },
        { status: 429 }
      );
    }
    if (lastPhoneReq) {
      return NextResponse.json(
        { ok: false, error: "Verification code already sent. Please wait 60 seconds before requesting another." },
        { status: 429 }
      );
    }

    const challengeId = crypto.randomUUID();
    const otpCode = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const waResult = await sendSandboxOtpWhatsApp({
      metaTo: phoneInfo.metaTo,
      otpCode,
      businessName,
      carePassButtonToken: "demo",
    });

    const { error: insErr } = await admin.from("sandbox_demo_runs").insert({
      id: challengeId,
      phone_hash: phoneHash,
      ip_hash: ipHash,
      mode,
      vertical,
      business_name: businessName,
      doctor_name: doctorName,
      workflow_goal: workflowGoal,
      otp_hash: hashOtp(challengeId, otpCode),
      otp_attempts: 0,
      otp_expires_at: expiresAt,
      whatsapp_sent: waResult.ok,
      created_day: todayIstDateKey(),
    });

    if (insErr) {
      console.error("[Sandbox OTP] Failed to record challenge:", insErr);
      return NextResponse.json(
        { ok: false, error: "Unable to initialize verification right now." },
        { status: 500 }
      );
    }

    if (!waResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            waResult.error ||
            "Could not deliver WhatsApp verification code to this number. Please check your WhatsApp number.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        challengeId,
        expiresIn: 300,
        maskedPhone: phoneInfo.masked,
        alreadyDialedBefore: (previousDialCount ?? 0) > 0,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Sandbox OTP Request Error]:", err);
    return NextResponse.json(
      { ok: false, error: "Unexpected error sending WhatsApp code." },
      { status: 500 }
    );
  }
}
