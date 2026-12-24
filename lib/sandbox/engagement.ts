import crypto from "node:crypto";

export const SANDBOX_MIN_DWELL_SECONDS = Math.max(
  30,
  Number(process.env.SANDBOX_MIN_DWELL_SECONDS || 180) || 180
);
export const SANDBOX_EARLY_DWELL_SECONDS = Math.max(
  30,
  Number(process.env.SANDBOX_EARLY_DWELL_SECONDS || 90) || 90
);
export const SANDBOX_EARLY_MIN_INTERACTIONS = 2;

function engagementSecret(): string {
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
    return crypto.createHash("sha256").update(`dev-engage:${process.cwd()}`).digest("hex");
  }
  throw new Error("Sandbox engagement signing secret is not configured.");
}

export function issueSignedEngagementToken(ipHash: string): {
  token: string;
  issuedAt: number;
  minDwellSeconds: number;
  earlyDwellSeconds: number;
  earlyMinInteractions: number;
} {
  const issuedAt = Date.now();
  const sig = crypto
    .createHmac("sha256", engagementSecret())
    .update(`engage:${issuedAt}:${ipHash}`)
    .digest("hex");

  return {
    token: `${issuedAt}.${sig}`,
    issuedAt,
    minDwellSeconds: SANDBOX_MIN_DWELL_SECONDS,
    earlyDwellSeconds: SANDBOX_EARLY_DWELL_SECONDS,
    earlyMinInteractions: SANDBOX_EARLY_MIN_INTERACTIONS,
  };
}

export function verifySignedEngagement({
  token,
  ipHash,
  interactionCount = 0,
}: {
  token?: string | null;
  ipHash: string;
  interactionCount?: number;
}): {
  qualified: boolean;
  elapsedSeconds: number;
  remainingSeconds: number;
  reason?: string;
} {
  const raw = String(token || "").trim();
  const parts = raw.split(".");
  if (parts.length !== 2) {
    return {
      qualified: false,
      elapsedSeconds: 0,
      remainingSeconds: SANDBOX_MIN_DWELL_SECONDS,
      reason: "dwell_session_missing",
    };
  }

  const issuedAt = Number(parts[0]);
  const sig = parts[1];
  if (!Number.isFinite(issuedAt) || issuedAt <= 0 || sig.length < 32) {
    return {
      qualified: false,
      elapsedSeconds: 0,
      remainingSeconds: SANDBOX_MIN_DWELL_SECONDS,
      reason: "dwell_session_invalid",
    };
  }

  const expected = crypto
    .createHmac("sha256", engagementSecret())
    .update(`engage:${issuedAt}:${ipHash}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const sigBuf = Buffer.from(sig, "utf8");
  if (expectedBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expectedBuf, sigBuf)) {
    return {
      qualified: false,
      elapsedSeconds: 0,
      remainingSeconds: SANDBOX_MIN_DWELL_SECONDS,
      reason: "dwell_signature_mismatch",
    };
  }

  const elapsedSeconds = Math.max(0, Math.floor((Date.now() - issuedAt) / 1000));
  if (elapsedSeconds > 24 * 60 * 60) {
    return {
      qualified: false,
      elapsedSeconds,
      remainingSeconds: SANDBOX_MIN_DWELL_SECONDS,
      reason: "dwell_session_expired",
    };
  }

  const safeInteractions = Math.max(0, Math.floor(Number(interactionCount) || 0));
  const fullDwellOk = elapsedSeconds >= SANDBOX_MIN_DWELL_SECONDS;
  const smartIntentOk =
    elapsedSeconds >= SANDBOX_EARLY_DWELL_SECONDS &&
    safeInteractions >= SANDBOX_EARLY_MIN_INTERACTIONS;

  if (fullDwellOk || smartIntentOk) {
    return {
      qualified: true,
      elapsedSeconds,
      remainingSeconds: 0,
    };
  }

  const targetSeconds =
    safeInteractions >= SANDBOX_EARLY_MIN_INTERACTIONS
      ? SANDBOX_EARLY_DWELL_SECONDS
      : SANDBOX_MIN_DWELL_SECONDS;
  return {
    qualified: false,
    elapsedSeconds,
    remainingSeconds: Math.max(1, targetSeconds - elapsedSeconds),
    reason: "dwell_gate_pending",
  };
}
