import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";

export const PATIENT_COOKIE_NAME = "omnirelay_patient_session";
export const CARE_DEVICE_COOKIE_NAME = "omnirelay_care_device";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
} as const;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createServiceAdminClient(): SupabaseClient | null {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function readPatientCookie(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${PATIENT_COOKIE_NAME}=`));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(PATIENT_COOKIE_NAME.length + 1));
  } catch {
    return "";
  }
}

export function readCareDeviceCookie(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${CARE_DEVICE_COOKIE_NAME}=`));
  if (!match) return "";
  try {
    return decodeURIComponent(match.slice(CARE_DEVICE_COOKIE_NAME.length + 1));
  } catch {
    return "";
  }
}

export async function verifyPatientPortalSession(
  request: Request,
  admin: SupabaseClient,
  requiredScopes?: ReadonlySet<string>
) {
  const sessionToken = readPatientCookie(request);
  if (!/^[a-f0-9]{64}$/.test(sessionToken)) return null;

  const { data: portalData, error } = await admin.rpc("get_patient_portal", {
    p_token: sessionToken,
  });
  if (error || !portalData || typeof portalData !== "object") return null;

  const data = portalData as Record<string, any>;
  const scope = String(data.scope ?? "all");
  if (requiredScopes && !requiredScopes.has(scope)) {
    return { forbiddenScope: true as const, scope };
  }

  const patientObj = (data.patient ?? {}) as Record<string, unknown>;
  const patientId = String(patientObj.id ?? "").trim();
  if (!UUID_RE.test(patientId)) return null;

  const { data: patientProfile } = await admin
    .from("patient_profiles")
    .select("id, organization_id, full_name, phone, email, identity_status")
    .eq("id", patientId)
    .maybeSingle();

  if (!patientProfile) return null;

  return {
    forbiddenScope: false as const,
    sessionToken,
    scope,
    portalData: data,
    patient: patientProfile,
    organizationId: String(patientProfile.organization_id),
    businessName: String(data.business ?? "Clinic"),
    primaryDoctor: String(data.primary_doctor ?? "Doctor"),
  };
}

export function normalizeCanonicalPhone(rawPhone?: string | null): {
  e164: string;
  digits: string;
  last10: string;
} {
  const digits = String(rawPhone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return { e164: "", digits: "", last10: "" };
  const last10 = digits.slice(-10);
  const canonicalDigits =
    digits.length === 10
      ? `91${digits}`
      : digits.length === 11 && digits.startsWith("0")
        ? `91${digits.slice(1)}`
        : digits;
  return {
    e164: `+${canonicalDigits}`,
    digits: canonicalDigits,
    last10,
  };
}

export function sanitizeExternalHttpsUrl(rawUrl?: string | null): string | null {
  const clean = String(rawUrl ?? "").trim();
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function sniffMedicalFile(
  buffer: Buffer,
  declaredMime: string
): { valid: boolean; mime: string; ext: string } {
  if (buffer.length < 8) return { valid: false, mime: "", ext: "" };

  // PDF: %PDF-
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return { valid: true, mime: "application/pdf", ext: "pdf" };
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mime: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, mime: "image/png", ext: "png" };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { valid: true, mime: "image/webp", ext: "webp" };
  }
  // HEIC / HEIF ISO-BMFF ftyp box
  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString("ascii") === "ftyp" &&
    ["heic", "heix", "hevc", "mif1", "msf1"].includes(
      buffer.subarray(8, 12).toString("ascii").toLowerCase()
    )
  ) {
    return {
      valid: true,
      mime: declaredMime === "image/heif" ? "image/heif" : "image/heic",
      ext: "heic",
    };
  }

  return { valid: false, mime: "", ext: "" };
}

export function getIstDateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function escapeIcsText(value: string): string {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/[\r\n\u2028\u2029\u0085]+/g, " ")
    .trim();
}
