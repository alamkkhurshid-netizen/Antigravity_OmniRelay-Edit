import crypto from "node:crypto";

export type SandboxMode = "standard" | "custom_clinic" | "custom_business";
export type SandboxVertical = "healthcare" | "hospitality" | "retail";

export const SANDBOX_STANDARD_CLINIC = "Aurelia Medicity";
export const SANDBOX_STANDARD_DOCTOR = "Dr. Aarav Sengupta (MD)";
export const SANDBOX_DAILY_CALL_LIMIT = Math.max(
  1,
  Number(process.env.SANDBOX_DAILY_CALL_LIMIT || 15) || 15
);
export const SANDBOX_MAX_CALLS_PER_IP_DAY = 2;
export const SANDBOX_MAX_CALL_DURATION_SECONDS = 240;

function signingSecret(): string {
  const raw =
    process.env.SANDBOX_SIGNING_SECRET ||
    process.env.VOICE_PHONE_PSEUDONYM_SALT ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.INTERNAL_SERVICE_KEY;
  if (raw) return raw;
  const isDeployedRuntime =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.VERCEL_ENV === "preview";
  if (!isDeployedRuntime) {
    return crypto.createHash("sha256").update(`dev-sandbox:${process.cwd()}`).digest("hex");
  }
  throw new Error("Sandbox signing secret is not configured.");
}

export function normalizeIndianPhone(raw: string): {
  valid: boolean;
  digits10: string;
  e164: string;
  metaTo: string;
  masked: string;
} {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  const valid = /^[6-9]\d{9}$/.test(d);
  return {
    valid,
    digits10: d,
    e164: valid ? `+91${d}` : "",
    metaTo: valid ? `91${d}` : "",
    masked: valid ? `+91 ${d.slice(0, 2)}••••${d.slice(-4)}` : "",
  };
}

export function normalizeSandboxPhone(
  raw: string,
  countryCodeRaw = "+91"
): {
  valid: boolean;
  isIndia: boolean;
  identityKey: string;
  e164: string;
  metaTo: string;
  masked: string;
} {
  const ccDigits = String(countryCodeRaw || "+91").replace(/\D/g, "") || "91";
  if (ccDigits === "91" && !String(raw || "").trim().startsWith("+")) {
    const inRes = normalizeIndianPhone(raw);
    return {
      valid: inRes.valid,
      isIndia: true,
      identityKey: inRes.digits10,
      e164: inRes.e164,
      metaTo: inRes.metaTo,
      masked: inRes.masked,
    };
  }

  const trimmed = String(raw || "").trim();
  const digitsOnly = trimmed.replace(/\D/g, "");
  const fullDigits = trimmed.startsWith("+")
    ? digitsOnly
    : `${ccDigits}${digitsOnly.replace(/^0+/, "")}`;

  if (fullDigits.startsWith("91") && fullDigits.length === 12) {
    const inRes = normalizeIndianPhone(fullDigits);
    return {
      valid: inRes.valid,
      isIndia: true,
      identityKey: inRes.digits10,
      e164: inRes.e164,
      metaTo: inRes.metaTo,
      masked: inRes.masked,
    };
  }

  const valid = /^[1-9]\d{7,14}$/.test(fullDigits);
  return {
    valid,
    isIndia: false,
    identityKey: fullDigits,
    e164: valid ? `+${fullDigits}` : "",
    metaTo: valid ? fullDigits : "",
    masked: valid ? `+${fullDigits.slice(0, 3)}••••${fullDigits.slice(-4)}` : "",
  };
}

export function hashIdentity(prefix: string, value: string): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`${prefix}:${value}`)
    .digest("hex");
}

export function hashOtp(challengeId: string, code: string): string {
  return crypto
    .createHmac("sha256", signingSecret())
    .update(`otp:${challengeId}:${code.trim()}`)
    .digest("hex");
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim() || "0.0.0.0";
  return request.headers.get("x-real-ip") || "0.0.0.0";
}

export function todayIstDateKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function createHumanChallenge(): {
  token: string;
  question: string;
  a: number;
  b: number;
  turnstileSiteKey: string | null;
} {
  const a = crypto.randomInt(2, 9);
  const b = crypto.randomInt(1, 9);
  const answer = a + b;
  const ts = Date.now();
  const sig = crypto
    .createHmac("sha256", signingSecret())
    .update(`chal:${ts}:${answer}`)
    .digest("hex");
  return {
    token: `${ts}.${sig}`,
    question: `${a} + ${b} = ?`,
    a,
    b,
    turnstileSiteKey: null,
  };
}

export async function verifyBotProtection({
  challengeToken,
  challengeAnswer,
  turnstileToken,
  honeypot,
  ip,
}: {
  challengeToken?: string;
  challengeAnswer?: string;
  turnstileToken?: string;
  honeypot?: string;
  ip: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (honeypot && honeypot.trim().length > 0) {
    return { ok: false, error: "Bot validation rejected." };
  }

  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret && turnstileToken) {
    try {
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: turnstileSecret,
          response: turnstileToken,
          remoteip: ip,
        }),
      });
      const data = (await res.json()) as { success?: boolean };
      if (!data.success) {
        return { ok: false, error: "Human verification failed. Please retry." };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: "Verification service unreachable." };
    }
  }

  const parts = String(challengeToken || "").split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Security check expired. Refresh the page and retry." };
  }
  const ts = Number(parts[0]);
  const sig = parts[1];
  const ansNum = Number(String(challengeAnswer || "").trim());
  if (!Number.isFinite(ts) || !Number.isFinite(ansNum)) {
    return { ok: false, error: "Please solve the quick human math check." };
  }
  const ageMs = Date.now() - ts;
  if (ageMs < 1500) {
    return { ok: false, error: "Submitted too quickly. Please try again." };
  }
  if (ageMs > 15 * 60 * 1000) {
    return { ok: false, error: "Verification check timed out. Refresh and retry." };
  }
  const expected = crypto
    .createHmac("sha256", signingSecret())
    .update(`chal:${ts}:${ansNum}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const sigBuf = Buffer.from(sig, "utf8");
  if (expectedBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expectedBuf, sigBuf)) {
    return { ok: false, error: "Incorrect security math answer." };
  }
  return { ok: true };
}

export function buildDemoCarePassUrl(params: {
  siteUrl: string;
  businessName: string;
  doctorName?: string | null;
  vertical?: string;
  workflowGoal?: string | null;
  visitorName?: string | null;
}): string {
  const base = params.siteUrl.replace(/\/$/, "");
  const sp = new URLSearchParams({
    demo: "1",
    clinic: params.businessName || SANDBOX_STANDARD_CLINIC,
    doctor: params.doctorName || SANDBOX_STANDARD_DOCTOR,
    vertical: params.vertical || "healthcare",
  });
  if (params.workflowGoal) sp.set("goal", params.workflowGoal);
  if (params.visitorName) sp.set("name", params.visitorName);
  return `${base}/patient?${sp.toString()}`;
}

export async function sendSandboxOtpWhatsApp({
  metaTo,
  otpCode,
  businessName,
  carePassButtonToken,
}: {
  metaTo: string;
  otpCode: string;
  businessName: string;
  carePassButtonToken: string;
}): Promise<{ ok: boolean; error?: string }> {
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const waToken = process.env.WHATSAPP_SYSTEM_TOKEN;
  if (!phoneId || !waToken) {
    return { ok: false, error: "WhatsApp Cloud API credentials not configured." };
  }

  try {
    const candidates = [
      {
        name: "synthycon_care_pass_invite",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: `Demo Code ${otpCode}` },
              { type: "text", text: `${businessName} (Synthycon Live Demo)` },
            ],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: carePassButtonToken }],
          },
        ],
      },
      {
        name: "synthycon_care_pass_invite",
        language: { code: "en_US" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: `Demo Code ${otpCode}` },
              { type: "text", text: `${businessName} (Synthycon Live Demo)` },
            ],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: carePassButtonToken }],
          },
        ],
      },
      {
        name: "omnirelay_booking_otp",
        language: { code: "en_US" },
        components: [
          { type: "body", parameters: [{ type: "text", text: otpCode }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otpCode }] },
        ],
      },
      {
        name: "omnirelay_booking_otp",
        language: { code: "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: otpCode }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otpCode }] },
        ],
      },
    ];

    let lastErr = "WhatsApp dispatch failed.";
    for (const template of candidates) {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${waToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: metaTo,
          type: "template",
          template,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (res.ok && body.messages?.[0]?.id) {
        return { ok: true };
      }
      lastErr = body.error?.message || lastErr;
    }
    return { ok: false, error: lastErr };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "WhatsApp error" };
  }
}

export async function sendSandboxTemplateBundleWhatsApp({
  metaTo,
  businessName,
  doctorName,
  workflowLabel,
  carePassUrl,
}: {
  metaTo: string;
  businessName: string;
  doctorName: string;
  workflowLabel: string;
  carePassUrl: string;
}): Promise<{ ok: boolean }> {
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const waToken = process.env.WHATSAPP_SYSTEM_TOKEN;
  if (!phoneId || !waToken) {
    return { ok: false };
  }

  const previewText = [
    `*${businessName} · Synthycon WhatsApp Templates Showcase*`,
    `Powered by *Myna* (Synthycon In-House Language Model) · 0% Meta API Markup`,
    ``,
    `1️⃣ *Booking Confirmation:* Token #14 locked with ${doctorName} (Tomorrow 11:30 AM).`,
    `2️⃣ *24h / 2h OPD Reminder:* Automated arrival prompt (Reply 1 Confirm / 2 Reschedule).`,
    `3️⃣ *2-Page Digital Rx & Care Pass:* ${carePassUrl}`,
    `4️⃣ *Post-Visit 5★ Review & Recall:* Day-after care check-in + priority escalation.`,
    ``,
    `Active Sandbox Flow: *${workflowLabel}*`,
  ].join("\n");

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
        to: metaTo,
        type: "text",
        text: {
          preview_url: true,
          body: previewText,
        },
      }),
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}
