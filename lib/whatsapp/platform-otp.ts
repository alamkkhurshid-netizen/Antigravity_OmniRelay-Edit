import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Frozen Platform SynthyCon WhatsApp OTP Sender:
 * +91 93304 83304 ("Synthycon", WABA 1652624973262109) -> template `synthycon_auth_otp`.
 * Falls back cleanly to legacy WHATSAPP_PHONE_ID only if primary sender hits payment/template blocks.
 */
export const PLATFORM_SYNTHYCON_PHONE_ID =
  process.env.PLATFORM_WHATSAPP_PHONE_ID || "1526178897240949";
export const PLATFORM_SYNTHYCON_ORG_ID =
  process.env.PLATFORM_WHATSAPP_ORG_ID || "b201c792-05f4-4554-8fc6-52fc7dfb186e";
export const PLATFORM_AUTH_OTP_TEMPLATE =
  process.env.PLATFORM_OTP_TEMPLATE_NAME || "synthycon_auth_otp";

export type PlatformOtpPurpose = "signup" | "forgot_password" | "patient_direct";

function getOtpSigningSecret(): string {
  const secret =
    process.env.SANDBOX_SIGNING_SECRET ||
    process.env.VOICE_PHONE_PSEUDONYM_SALT ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.VOICE_WEBHOOK_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production") {
    return crypto.createHash("sha256").update(`dev-otp:${process.cwd()}`).digest("hex");
  }
  throw new Error("Platform OTP signing secret is not configured.");
}

export function normalizePlatformWhatsappDigits(raw: string): {
  valid: boolean;
  digits: string;
  e164: string;
  masked: string;
} {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    digits = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    digits = `91${digits.slice(1)}`;
  }

  const valid =
    digits.startsWith("91")
      ? /^91[6-9]\d{9}$/.test(digits)
      : /^[1-9]\d{9,14}$/.test(digits);

  return {
    valid,
    digits,
    e164: valid ? `+${digits}` : "",
    masked: valid
      ? `+${digits.slice(0, 2)} ${digits.slice(2, 4)}••••${digits.slice(-4)}`
      : "",
  };
}

export function hashIpAddress(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  const ip = fwd ? fwd.split(",")[0]?.trim() || "0.0.0.0" : request.headers.get("x-real-ip") || "0.0.0.0";
  return crypto.createHmac("sha256", getOtpSigningSecret()).update(`ip:${ip}`).digest("hex");
}

function hashChallengeValue(tag: string, value: string): string {
  return crypto
    .createHmac("sha256", getOtpSigningSecret())
    .update(`${tag}:${value}`)
    .digest("hex");
}

async function resolvePlatformSenders(admin: SupabaseClient): Promise<
  Array<{ phoneId: string; accessToken: string; label: string; graphVersion: string }>
> {
  const senders: Array<{ phoneId: string; accessToken: string; label: string; graphVersion: string }> = [];
  const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";

  // 1. Primary: Synthycon (+91 93304 83304)
  let primaryToken = process.env.PLATFORM_WHATSAPP_SYSTEM_TOKEN || "";
  if (!primaryToken) {
    try {
      const { data: vaultTok } = await admin.rpc("get_whatsapp_access_token", {
        p_organization_id: PLATFORM_SYNTHYCON_ORG_ID,
        p_phone_number_id: PLATFORM_SYNTHYCON_PHONE_ID,
      });
      if (typeof vaultTok === "string" && vaultTok.trim()) {
        primaryToken = vaultTok.trim();
      }
    } catch {
      // Non-fatal fallback below
    }
  }
  if (PLATFORM_SYNTHYCON_PHONE_ID && primaryToken) {
    senders.push({
      phoneId: PLATFORM_SYNTHYCON_PHONE_ID,
      accessToken: primaryToken,
      label: "synthycon_9330483304",
      graphVersion,
    });
  }

  // 2. Fallback: Legacy platform WABA if configured and distinct
  const legacyPhoneId = process.env.WHATSAPP_PHONE_ID || "";
  const legacyToken = process.env.WHATSAPP_SYSTEM_TOKEN || "";
  if (legacyPhoneId && legacyToken && legacyPhoneId !== PLATFORM_SYNTHYCON_PHONE_ID) {
    senders.push({
      phoneId: legacyPhoneId,
      accessToken: legacyToken,
      label: "platform_legacy",
      graphVersion,
    });
  }

  return senders;
}

export async function dispatchSynthyconAuthOtp({
  admin,
  toDigits,
  otpCode,
  purposeLabel = "SynthyCon Verification",
}: {
  admin: SupabaseClient;
  toDigits: string;
  otpCode: string;
  purposeLabel?: string;
}): Promise<{ ok: boolean; sender?: string; templateUsed?: string; error?: string }> {
  const senders = await resolvePlatformSenders(admin);
  if (senders.length === 0) {
    return { ok: false, error: "SynthyCon WhatsApp OTP gateway is not configured." };
  }

  let lastError = "Could not deliver WhatsApp OTP.";

  for (const sender of senders) {
    const endpoint = `https://graph.facebook.com/${sender.graphVersion}/${encodeURIComponent(sender.phoneId)}/messages`;
    const headers = {
      Authorization: `Bearer ${sender.accessToken}`,
      "Content-Type": "application/json",
    };

    const attempts: Array<{ name: string; body: Record<string, unknown> }> = [
      {
        name: PLATFORM_AUTH_OTP_TEMPLATE,
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toDigits,
          type: "template",
          template: {
            name: PLATFORM_AUTH_OTP_TEMPLATE,
            language: { code: "en" },
            components: [
              { type: "body", parameters: [{ type: "text", text: otpCode }] },
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otpCode }] },
            ],
          },
        },
      },
      {
        name: "omnirelay_booking_otp",
        body: {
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
        },
      },
      {
        name: "synthycon_care_pass_invite",
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toDigits,
          type: "template",
          template: {
            name: "synthycon_care_pass_invite",
            language: { code: "en" },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: `OTP ${otpCode}` },
                  { type: "text", text: purposeLabel },
                ],
              },
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: "login" }],
              },
            ],
          },
        },
      },
    ];

    for (const attempt of attempts) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(attempt.body),
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json().catch(() => ({}))) as {
          messages?: Array<{ id?: string }>;
          error?: { message?: string; code?: number };
        };
        if (res.ok && json.messages?.[0]?.id) {
          return { ok: true, sender: sender.label, templateUsed: attempt.name };
        }
        const errCode = Number(json.error?.code ?? 0);
        lastError = json.error?.message || lastError;
        // Payment block on this WABA -> skip immediately to fallback sender
        if (errCode === 131042 || errCode === 141006) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : lastError;
      }
    }
  }

  return { ok: false, error: lastError };
}

export async function createAndSendPlatformOtp({
  admin,
  purpose,
  phoneDigits,
  emailLower,
  ipHash,
  purposeLabel,
}: {
  admin: SupabaseClient;
  purpose: PlatformOtpPurpose;
  phoneDigits: string;
  emailLower?: string | null;
  ipHash: string;
  purposeLabel?: string;
}): Promise<
  | { ok: true; challengeId: string; maskedPhone: string }
  | { ok: false; status: number; error: string }
> {
  const sixtySecAgo = new Date(Date.now() - 60 * 1000).toISOString();
  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const [{ data: recentPhone }, { count: recentIpCount }] = await Promise.all([
    admin
      .schema("private")
      .from("platform_whatsapp_otp_challenges")
      .select("id")
      .eq("purpose", purpose)
      .eq("phone_digits", phoneDigits)
      .gte("created_at", sixtySecAgo)
      .limit(1)
      .maybeSingle(),
    admin
      .schema("private")
      .from("platform_whatsapp_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", fifteenMinAgo),
  ]);

  if (recentPhone) {
    return {
      ok: false,
      status: 429,
      error: "Please wait 60 seconds before requesting another WhatsApp OTP.",
    };
  }
  if ((recentIpCount ?? 0) >= 8) {
    return {
      ok: false,
      status: 429,
      error: "Too many OTP requests from this network. Please retry after 15 minutes.",
    };
  }

  const challengeId = crypto.randomUUID();
  const otpCode = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashChallengeValue("otp", `${challengeId}:${otpCode}`);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { error: insertErr } = await admin
    .schema("private")
    .from("platform_whatsapp_otp_challenges")
    .insert({
      id: challengeId,
      purpose,
      phone_digits: phoneDigits,
      email_lower: emailLower ? emailLower.trim().toLowerCase() : null,
      ip_hash: ipHash,
      code_hash: codeHash,
      expires_at: expiresAt,
    });

  if (insertErr) {
    return { ok: false, status: 500, error: "Unable to initialize WhatsApp verification." };
  }

  const dispatch = await dispatchSynthyconAuthOtp({
    admin,
    toDigits: phoneDigits,
    otpCode,
    purposeLabel,
  });

  if (!dispatch.ok) {
    return {
      ok: false,
      status: 502,
      error: "Could not deliver WhatsApp OTP to this number. Ensure it is active on WhatsApp.",
    };
  }

  const norm = normalizePlatformWhatsappDigits(phoneDigits);
  return { ok: true, challengeId, maskedPhone: norm.masked };
}

export async function verifyPlatformOtp({
  admin,
  challengeId,
  purpose,
  otp,
  expectedPhoneDigits,
  expectedEmailLower,
}: {
  admin: SupabaseClient;
  challengeId: string;
  purpose: PlatformOtpPurpose;
  otp: string;
  expectedPhoneDigits?: string;
  expectedEmailLower?: string;
}): Promise<
  | { ok: true; verificationToken: string; phoneDigits: string; emailLower: string | null }
  | { ok: false; status: number; error: string }
> {
  if (!/^[0-9a-f-]{36}$/i.test(challengeId)) {
    return { ok: false, status: 400, error: "Invalid OTP session." };
  }
  const cleanOtp = String(otp || "").trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: "Enter the 6-digit WhatsApp OTP." };
  }

  const { data: row } = await admin
    .schema("private")
    .from("platform_whatsapp_otp_challenges")
    .select("*")
    .eq("id", challengeId)
    .eq("purpose", purpose)
    .maybeSingle();

  if (!row || row.consumed_at) {
    return { ok: false, status: 400, error: "Verification code expired or already used." };
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 400, error: "Verification code expired. Request a new code." };
  }
  if (Number(row.attempt_count ?? 0) >= 5) {
    return { ok: false, status: 429, error: "Maximum OTP attempts reached. Request a new code." };
  }
  if (expectedPhoneDigits && row.phone_digits !== expectedPhoneDigits) {
    return { ok: false, status: 400, error: "Mobile number does not match the OTP request." };
  }
  if (expectedEmailLower && row.email_lower !== expectedEmailLower.trim().toLowerCase()) {
    return { ok: false, status: 400, error: "Email does not match the OTP request." };
  }

  const expectedHash = hashChallengeValue("otp", `${challengeId}:${cleanOtp}`);
  const a = Buffer.from(String(row.code_hash));
  const b = Buffer.from(expectedHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await admin
      .schema("private")
      .from("platform_whatsapp_otp_challenges")
      .update({ attempt_count: Number(row.attempt_count ?? 0) + 1 })
      .eq("id", challengeId);
    return { ok: false, status: 401, error: "Incorrect WhatsApp OTP. Please check your message." };
  }

  const verificationToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashChallengeValue("vtok", `${challengeId}:${verificationToken}`);

  await admin
    .schema("private")
    .from("platform_whatsapp_otp_challenges")
    .update({
      verified_at: new Date().toISOString(),
      verification_token_hash: tokenHash,
    })
    .eq("id", challengeId);

  return {
    ok: true,
    verificationToken,
    phoneDigits: String(row.phone_digits),
    emailLower: row.email_lower ? String(row.email_lower) : null,
  };
}

export async function consumePlatformOtp({
  admin,
  challengeId,
  verificationToken,
  purpose,
  expectedPhoneDigits,
  expectedEmailLower,
}: {
  admin: SupabaseClient;
  challengeId: string;
  verificationToken: string;
  purpose: PlatformOtpPurpose;
  expectedPhoneDigits?: string;
  expectedEmailLower?: string;
}): Promise<{ ok: true; phoneDigits: string; emailLower: string | null } | { ok: false; error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(challengeId) || !verificationToken) {
    return { ok: false, error: "WhatsApp OTP verification required." };
  }

  const expectedTokHash = hashChallengeValue("vtok", `${challengeId}:${verificationToken}`);
  const { data: row } = await admin
    .schema("private")
    .from("platform_whatsapp_otp_challenges")
    .select("*")
    .eq("id", challengeId)
    .eq("purpose", purpose)
    .maybeSingle();

  if (!row || !row.verified_at || row.consumed_at || new Date(row.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: "WhatsApp OTP session expired. Please verify again." };
  }
  if (expectedPhoneDigits && row.phone_digits !== expectedPhoneDigits) {
    return { ok: false, error: "Mobile number changed after OTP verification." };
  }
  if (expectedEmailLower && row.email_lower !== expectedEmailLower.trim().toLowerCase()) {
    return { ok: false, error: "Email changed after OTP verification." };
  }

  const a = Buffer.from(String(row.verification_token_hash || ""));
  const b = Buffer.from(expectedTokHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: "Invalid WhatsApp verification token." };
  }

  const { data: consumed } = await admin
    .schema("private")
    .from("platform_whatsapp_otp_challenges")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", challengeId)
    .is("consumed_at", null)
    .select("phone_digits, email_lower")
    .maybeSingle();

  if (!consumed) {
    return { ok: false, error: "WhatsApp verification already consumed." };
  }

  return {
    ok: true,
    phoneDigits: String(consumed.phone_digits),
    emailLower: consumed.email_lower ? String(consumed.email_lower) : null,
  };
}
