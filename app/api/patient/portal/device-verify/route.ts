import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CARE_DEVICE_COOKIE_NAME, NO_STORE_HEADERS, PATIENT_COOKIE_NAME } from "@/lib/patient/security";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";
import { dispatchSynthyconAuthOtp } from "@/lib/whatsapp/platform-otp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "request_otp" | "verify_otp";
      token?: string;
      otp?: string;
    };
    const linkToken = String(body.token ?? "").trim();
    if (!/^[a-f0-9]{64}$/.test(linkToken)) {
      return NextResponse.json({ error: "Invalid Care Pass link token." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const admin = createAdminClient();

    if (body.action === "request_otp") {
      const { data: otpRes, error } = await admin.rpc("request_care_pass_device_otp", { p_token: linkToken });
      if (error || !otpRes?.ok) {
        return NextResponse.json({ error: error?.message || "Could not send verification code." }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const orgId = String(otpRes.organization_id || "");
      const phone = String(otpRes.phone || "").replace(/\D/g, "");
      const toDigits = phone.length === 10 ? `91${phone}` : phone;
      const otpCode = String(otpRes.otp || "");
      const clinicName = String(otpRes.clinic_name || "Clinic");

      const creds = orgId ? await resolveClinicWhatsAppCredentials(admin, orgId).catch(() => null) : null;
      if (toDigits.length < 11) {
        return NextResponse.json(
          { error: "Valid WhatsApp mobile number is unavailable for OTP verification." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      let delivered = false;
      if (creds?.phoneNumberId && creds?.accessToken) {
        const tplResp = await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${creds.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: toDigits,
            type: "template",
            template: {
              name: "omnirelay_booking_otp",
              language: { code: "en" },
              components: [
                { type: "body", parameters: [{ type: "text", text: otpCode }] },
                { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otpCode }] },
              ],
            },
          }),
        }).catch(() => null);

        if (tplResp?.ok) {
          delivered = true;
        } else {
          const textResp = await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${creds.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: toDigits,
              type: "text",
              text: {
                body: `Your SynthyCon Care Pass verification OTP for ${clinicName} is *${otpCode}* (valid for 10 minutes). Do not share this code with anyone.`,
              },
            }),
          }).catch(() => null);
          if (textResp?.ok) delivered = true;
        }
      }

      // Fallback to SynthyCon official OTP gateway (+91 93304 83304 / synthycon_auth_otp) if clinic WABA is paused or pending
      if (!delivered) {
        const platformRes = await dispatchSynthyconAuthOtp({
          admin,
          toDigits,
          otpCode,
          purposeLabel: `${clinicName} Care Pass`,
        });
        delivered = platformRes.ok;
      }

      if (!delivered) {
        return NextResponse.json(
          { error: "Could not deliver WhatsApp OTP right now. Please try again in a moment." },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === "verify_otp") {
      const otpInput = String(body.otp ?? "").trim();
      if (!/^\d{6}$/.test(otpInput)) {
        return NextResponse.json({ error: "Enter the 6-digit OTP." }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const { data: verified, error } = await admin.rpc("verify_care_pass_device_otp", {
        p_token: linkToken,
        p_otp: otpInput,
      });
      if (error || !verified?.ok) {
        return NextResponse.json({ error: error?.message || "Invalid or expired OTP." }, { status: 401, headers: NO_STORE_HEADERS });
      }

      const response = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      const longExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      response.cookies.set(PATIENT_COOKIE_NAME, String(verified.access_token), {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        expires: longExpiry,
      });
      response.cookies.set(CARE_DEVICE_COOKIE_NAME, String(verified.device_token), {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        expires: longExpiry,
      });
      return response;
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400, headers: NO_STORE_HEADERS });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Verification failed." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
