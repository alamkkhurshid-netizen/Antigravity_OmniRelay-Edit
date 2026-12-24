import crypto from "crypto";
import QRCode from "qrcode";

function getSigningKey(purpose = "vaccine-cert-v1"): string {
  const dedicated = process.env.VACCINE_CERT_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) return dedicated;

  // Domain-separated key derivation so master DB secret is never used directly in QR HMACs.
  // Never fall back to NEXT_PUBLIC_* keys or hardcoded literals in preview/production.
  const serverSecret =
    process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serverSecret) {
    return crypto.createHmac("sha256", serverSecret).update(`synthycon:${purpose}`).digest("hex");
  }

  const isDeployedRuntime =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.VERCEL_ENV === "preview";
  if (!isDeployedRuntime) {
    return crypto.createHash("sha256").update(`dev-only:${purpose}:${process.cwd()}`).digest("hex");
  }
  throw new Error("VACCINE_CERT_SECRET (or server secret) must be configured in production.");
}

function getLegacyFallbackSecret(): string | null {
  return (
    process.env.VACCINE_CERT_SECRET?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    null
  );
}

export function generateCertificateCode(): string {
  const token = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `SYN-VAC-${token}`;
}

export function signVaccineCertificate(params: {
  certificateCode: string;
  organizationId: string;
  patientId: string;
  vaccineName: string;
  administeredDateIso: string;
  doseLabel?: string | null;
  batchLotNumber?: string | null;
}): string {
  const payload = [
    params.certificateCode,
    params.organizationId,
    params.patientId,
    params.vaccineName.toLowerCase().trim(),
    params.administeredDateIso.slice(0, 10),
    (params.doseLabel ?? "").toLowerCase().trim(),
    (params.batchLotNumber ?? "").toLowerCase().trim(),
  ].join("|");
  return crypto
    .createHmac("sha256", getSigningKey())
    .update(payload, "utf8")
    .digest("hex")
    .slice(0, 32);
}

export function verifyVaccineCertificateSignature(params: {
  certificateCode: string;
  signature: string;
  organizationId: string;
  patientId: string;
  vaccineName: string;
  administeredDateIso: string;
  doseLabel?: string | null;
  batchLotNumber?: string | null;
}): boolean {
  const sig = String(params.signature || "");
  if (!sig) return false;

  const checkEq = (expected: string) => {
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(sig, "utf8");
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  };

  const expected = signVaccineCertificate({
    certificateCode: params.certificateCode,
    organizationId: params.organizationId,
    patientId: params.patientId,
    vaccineName: params.vaccineName,
    administeredDateIso: params.administeredDateIso,
    doseLabel: params.doseLabel,
    batchLotNumber: params.batchLotNumber,
  });
  if (checkEq(expected)) return true;

  // Backward-compatible verification for previously issued QR certificates
  const legacySecret = getLegacyFallbackSecret();
  if (legacySecret) {
    const legacyPayload = [
      params.certificateCode,
      params.organizationId,
      params.patientId,
      params.vaccineName.toLowerCase().trim(),
      params.administeredDateIso.slice(0, 10),
    ].join("|");
    const legacyExpected = crypto
      .createHmac("sha256", legacySecret)
      .update(legacyPayload, "utf8")
      .digest("hex")
      .slice(0, 32);
    if (checkEq(legacyExpected)) return true;
  }
  return false;
}

export async function renderVaccineQrDataUrl(verifyUrl: string): Promise<string> {
  return QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: {
      dark: "#071426",
      light: "#FFFFFF",
    },
  });
}

export function maskRecipientName(fullName: string): string {
  const clean = String(fullName || "Patient").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return clean.length > 2 ? `${clean.slice(0, 2)}***` : clean;
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1].slice(0, 1).toUpperCase();
  return `${first} ${lastInitial}.`;
}
