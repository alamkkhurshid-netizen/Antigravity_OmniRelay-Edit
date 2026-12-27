import { NextResponse } from "next/server";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import {
  consumePlatformOtp,
  createAndSendPlatformOtp,
  hashIpAddress,
  normalizePlatformWhatsappDigits,
  verifyPlatformOtp,
} from "@/lib/whatsapp/platform-otp";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" } as const;

function resolveTrustedOrigin(request: Request): string {
  const fallback = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/$/, "");
  const rawOrigin = request.headers.get("origin") || "";
  if (!rawOrigin) return fallback;
  try {
    const parsed = new URL(rawOrigin);
    if (
      parsed.hostname === "synthycon.com" ||
      parsed.hostname.endsWith(".synthycon.com") ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // ignore malformed origin
  }
  return fallback;
}

function sanitizeNextPath(raw: string | null | undefined, fallback = "/onboarding"): string {
  const val = String(raw || "").trim();
  if (!val.startsWith("/") || val.startsWith("//") || val.startsWith("/\\") || /[\r\n\0]/.test(val)) {
    return fallback;
  }
  return val;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?:
        | "request_signup_otp"
        | "verify_signup_otp"
        | "complete_signup"
        | "request_forgot_otp"
        | "verify_forgot_otp";
      email?: string;
      password?: string;
      phone?: string;
      website?: string;
      next?: string;
      challengeId?: string;
      otp?: string;
      verificationToken?: string;
      company_website?: string;
    };

    if (String(body.company_website || "").trim()) {
      return NextResponse.json({ error: "Verification rejected." }, { status: 400, headers: NO_STORE });
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid work email address." }, { status: 400, headers: NO_STORE });
    }

    const admin = createAdminClient();
    const ipHash = hashIpAddress(request);

    if (body.action === "request_signup_otp") {
      const phoneNorm = normalizePlatformWhatsappDigits(body.phone || "");
      if (!phoneNorm.valid) {
        return NextResponse.json(
          { error: "Enter a valid active WhatsApp mobile number." },
          { status: 400, headers: NO_STORE }
        );
      }
      const sent = await createAndSendPlatformOtp({
        admin,
        purpose: "signup",
        phoneDigits: phoneNorm.digits,
        emailLower: email,
        ipHash,
        purposeLabel: "SynthyCon Workspace Signup",
      });
      if (!sent.ok) {
        return NextResponse.json({ error: sent.error }, { status: sent.status, headers: NO_STORE });
      }
      return NextResponse.json(
        { ok: true, challengeId: sent.challengeId, maskedPhone: sent.maskedPhone },
        { headers: NO_STORE }
      );
    }

    if (body.action === "verify_signup_otp") {
      const phoneNorm = normalizePlatformWhatsappDigits(body.phone || "");
      if (!phoneNorm.valid) {
        return NextResponse.json({ error: "Invalid mobile number." }, { status: 400, headers: NO_STORE });
      }
      const verified = await verifyPlatformOtp({
        admin,
        challengeId: String(body.challengeId ?? ""),
        purpose: "signup",
        otp: String(body.otp ?? ""),
        expectedPhoneDigits: phoneNorm.digits,
        expectedEmailLower: email,
      });
      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: verified.status, headers: NO_STORE });
      }
      return NextResponse.json(
        { ok: true, verificationToken: verified.verificationToken },
        { headers: NO_STORE }
      );
    }

    if (body.action === "complete_signup") {
      const password = String(body.password ?? "");
      if (password.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters." },
          { status: 400, headers: NO_STORE }
        );
      }
      const phoneNorm = normalizePlatformWhatsappDigits(body.phone || "");
      if (!phoneNorm.valid) {
        return NextResponse.json({ error: "Invalid WhatsApp mobile number." }, { status: 400, headers: NO_STORE });
      }

      const consumed = await consumePlatformOtp({
        admin,
        challengeId: String(body.challengeId ?? ""),
        verificationToken: String(body.verificationToken ?? ""),
        purpose: "signup",
        expectedPhoneDigits: phoneNorm.digits,
        expectedEmailLower: email,
      });
      if (!consumed.ok) {
        return NextResponse.json({ error: consumed.error }, { status: 401, headers: NO_STORE });
      }

      const origin = resolveTrustedOrigin(request);
      const nextPath = sanitizeNextPath(body.next, "/onboarding");
      const publicClient = createPublicClient(supabaseUrl, supabasePublishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data, error } = await publicClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          data: {
            phone: phoneNorm.e164,
            website: String(body.website ?? "").trim() || null,
            whatsapp_otp_verified: true,
            whatsapp_verified_at: new Date().toISOString(),
          },
        },
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
      }

      return NextResponse.json(
        {
          ok: true,
          access_token: data.session?.access_token ?? null,
          refresh_token: data.session?.refresh_token ?? null,
          needsEmailConfirmation: !data.session,
        },
        { headers: NO_STORE }
      );
    }

    if (body.action === "request_forgot_otp") {
      const { data: recovery, error: recErr } = await admin.rpc("resolve_account_recovery_phone", {
        p_email: email,
      });
      if (recErr) {
        return NextResponse.json(
          { error: "Unable to verify account WhatsApp details right now." },
          { status: 500, headers: NO_STORE }
        );
      }
      if (!recovery?.found) {
        return NextResponse.json(
          { error: "No SynthyCon account found for this work email." },
          { status: 404, headers: NO_STORE }
        );
      }
      if (!recovery?.has_phone || !recovery?.phone_digits) {
        return NextResponse.json(
          {
            error:
              "No registered WhatsApp number found on this account for Step-1 verification. Contact SynthyCon support to verify ownership.",
          },
          { status: 400, headers: NO_STORE }
        );
      }

      const sent = await createAndSendPlatformOtp({
        admin,
        purpose: "forgot_password",
        phoneDigits: String(recovery.phone_digits),
        emailLower: email,
        ipHash,
        purposeLabel: "SynthyCon Password Reset",
      });
      if (!sent.ok) {
        return NextResponse.json({ error: sent.error }, { status: sent.status, headers: NO_STORE });
      }

      return NextResponse.json(
        { ok: true, challengeId: sent.challengeId, maskedPhone: String(recovery.masked_phone || sent.maskedPhone) },
        { headers: NO_STORE }
      );
    }

    if (body.action === "verify_forgot_otp") {
      const challengeId = String(body.challengeId ?? "");
      const verified = await verifyPlatformOtp({
        admin,
        challengeId,
        purpose: "forgot_password",
        otp: String(body.otp ?? ""),
        expectedEmailLower: email,
      });
      if (!verified.ok) {
        return NextResponse.json({ error: verified.error }, { status: verified.status, headers: NO_STORE });
      }

      const consumed = await consumePlatformOtp({
        admin,
        challengeId,
        verificationToken: verified.verificationToken,
        purpose: "forgot_password",
        expectedEmailLower: email,
      });
      if (!consumed.ok) {
        return NextResponse.json({ error: consumed.error }, { status: 400, headers: NO_STORE });
      }

      const origin = resolveTrustedOrigin(request);
      const publicClient = createPublicClient(supabaseUrl, supabasePublishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: resetErr } = await publicClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/auth/confirm?type=recovery&next=/auth/reset-password`,
      });
      if (resetErr) {
        return NextResponse.json({ error: resetErr.message }, { status: 400, headers: NO_STORE });
      }

      return NextResponse.json({ ok: true, recoverySent: true }, { headers: NO_STORE });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400, headers: NO_STORE });
  } catch (err) {
    console.error("[Auth WhatsApp OTP] Error:", err);
    return NextResponse.json(
      { error: "WhatsApp verification service unavailable." },
      { status: 500, headers: NO_STORE }
    );
  }
}
