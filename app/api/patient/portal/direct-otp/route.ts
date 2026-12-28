import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CARE_DEVICE_COOKIE_NAME, NO_STORE_HEADERS, PATIENT_COOKIE_NAME } from "@/lib/patient/security";
import {
  consumePlatformOtp,
  createAndSendPlatformOtp,
  hashIpAddress,
  normalizePlatformWhatsappDigits,
  verifyPlatformOtp,
} from "@/lib/whatsapp/platform-otp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "request_otp" | "verify_otp";
      phone?: string;
      challengeId?: string;
      otp?: string;
      company_website?: string;
    };

    if (String(body.company_website || "").trim()) {
      return NextResponse.json({ error: "Verification rejected." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const phoneNorm = normalizePlatformWhatsappDigits(body.phone || "");
    if (!phoneNorm.valid) {
      return NextResponse.json(
        { error: "Enter a valid WhatsApp mobile number (10 digits for India or with country code)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const last10 = phoneNorm.digits.slice(-10);
    const admin = createAdminClient();

    if (body.action === "request_otp") {
      // Check if phone has any Care Pass record (profile or appointment) before dispatching OTP
      const [{ data: profileHit }, { data: apptHit }] = await Promise.all([
        admin
          .from("patient_profiles")
          .select("id")
          .or(`phone.ilike.%${last10},primary_contact_phone.ilike.%${last10}`)
          .limit(1)
          .maybeSingle(),
        admin
          .from("appointments")
          .select("id")
          .ilike("customer_phone", `%${last10}`)
          .limit(1)
          .maybeSingle(),
      ]);

      if (!profileHit?.id && !apptHit?.id) {
        const tail4 = phoneNorm.digits.slice(-4);
        const masked = `+${phoneNorm.digits.slice(0, 2)} ••••••${tail4}`;
        return NextResponse.json(
          { ok: true, challengeId: crypto.randomUUID(), maskedPhone: masked },
          { headers: NO_STORE_HEADERS }
        );
      }

      const sent = await createAndSendPlatformOtp({
        admin,
        purpose: "patient_direct",
        phoneDigits: phoneNorm.digits,
        ipHash: hashIpAddress(request),
        purposeLabel: "SynthyCon Care Pass Login",
      });

      if (!sent.ok) {
        return NextResponse.json({ error: sent.error }, { status: sent.status, headers: NO_STORE_HEADERS });
      }

      return NextResponse.json(
        { ok: true, challengeId: sent.challengeId, maskedPhone: sent.maskedPhone },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === "verify_otp") {
      const challengeId = String(body.challengeId ?? "").trim();
      const verified = await verifyPlatformOtp({
        admin,
        challengeId,
        purpose: "patient_direct",
        otp: String(body.otp ?? ""),
        expectedPhoneDigits: phoneNorm.digits,
      });

      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: verified.status, headers: NO_STORE_HEADERS });
      }

      const consumed = await consumePlatformOtp({
        admin,
        challengeId,
        verificationToken: verified.verificationToken,
        purpose: "patient_direct",
        expectedPhoneDigits: phoneNorm.digits,
      });
      if (!consumed.ok) {
        return NextResponse.json({ error: consumed.error }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const { data: passRes, error: passErr } = await admin.rpc("find_patient_direct_care_pass", {
        p_phone_digits: phoneNorm.digits,
      });

      if (passErr || !passRes?.found || !passRes?.token) {
        return NextResponse.json(
          { error: "Unable to open Care Pass for this number. Please use your clinic WhatsApp invite link." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const response = NextResponse.json(
        { ok: true },
        { headers: NO_STORE_HEADERS }
      );
      const sessionExpiry = passRes.expires_at
        ? new Date(String(passRes.expires_at))
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      response.cookies.set(PATIENT_COOKIE_NAME, String(passRes.token), {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        expires: sessionExpiry,
      });
      if (passRes.device_token) {
        response.cookies.set(CARE_DEVICE_COOKIE_NAME, String(passRes.device_token), {
          httpOnly: true,
          secure: true,
          sameSite: "strict",
          path: "/",
          expires: sessionExpiry,
        });
      }
      return response;
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[Patient Direct OTP] Error:", err);
    return NextResponse.json(
      { error: "Care Pass WhatsApp verification failed." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
