import crypto from "crypto";
import QRCode from "qrcode";

function getSigningSecret(): string {
  return (
    process.env.VACCINE_CERT_SECRET ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "synthycon-immunization-fallback-key"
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
}): string {
  const payload = [
    params.certificateCode,
    params.organizationId,
    params.patientId,
    params.vaccineName.toLowerCase().trim(),
    params.administeredDateIso.slice(0, 10),
  ].join("|");
  return crypto
    .createHmac("sha256", getSigningSecret())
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
}): boolean {
  const expected = signVaccineCertificate({
    certificateCode: params.certificateCode,
    organizationId: params.organizationId,
    patientId: params.patientId,
    vaccineName: params.vaccineName,
    administeredDateIso: params.administeredDateIso,
  });
  const a = Buffer.from(String(params.signature || ""), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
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
