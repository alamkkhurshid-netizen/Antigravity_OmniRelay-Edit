import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CARE_DEVICE_COOKIE_NAME, NO_STORE_HEADERS, PATIENT_COOKIE_NAME } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

function readCookie(request: Request, name: string): string {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { shortCode?: string };
    const shortCode = String(body.shortCode ?? "").trim();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(shortCode)) {
      return NextResponse.json(
        { error: "Invalid short booking link." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const deviceToken = readCookie(request, CARE_DEVICE_COOKIE_NAME);
    const admin = createAdminClient();

    const { data: resRaw, error } = await admin.rpc("exchange_patient_short_link", {
      p_short_code: shortCode,
      p_device_token: deviceToken || null,
    });

    const res = (resRaw || {}) as Record<string, unknown>;
    if (error || !res.ok) {
      return NextResponse.json(
        { error: String(res.error || error?.message || "This Care Pass link is invalid or expired.") },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (res.requires_otp) {
      return NextResponse.json(
        {
          ok: true,
          requiresOtp: true,
          maskedPhone: String(res.masked_phone || ""),
          clinicName: String(res.clinic_name || "Clinic"),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const accessToken = String(res.access_token || "");
    if (!/^[a-f0-9]{64}$/.test(accessToken)) {
      return NextResponse.json(
        { error: "Could not initialize booking session." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const response = NextResponse.json(
      { ok: true, requiresOtp: false, redirectTo: "/patient" },
      { headers: NO_STORE_HEADERS }
    );
    const expiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    response.cookies.set(PATIENT_COOKIE_NAME, accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      expires: expiry,
    });
    if (typeof res.device_token === "string" && res.device_token.length >= 32) {
      response.cookies.set(CARE_DEVICE_COOKIE_NAME, res.device_token, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        expires: expiry,
      });
    }
    return response;
  } catch (err) {
    console.error("[ShortLinkExchange] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to open Care Pass right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
