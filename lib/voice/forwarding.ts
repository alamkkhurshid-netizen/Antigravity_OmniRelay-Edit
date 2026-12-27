/**
 * Shared Plivo & clinic call-forwarding DID resolution.
 * Never returns legacy Exotel sandbox/demo numbers as a new clinic's forwarding DID.
 */
const LEGACY_EXOTEL_SANDBOX_DIDS = new Set([
  "08047283676",
  "+918047283676",
  "918047283676",
]);

export const DEFAULT_SHARED_PLIVO_DID = "08031008500";

export function normalizeIndianLandlineDid(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith("80")) {
    return `0${digits}`;
  }
  return raw.trim();
}

export function sanitizeClinicVirtualDid(raw?: string | null): string {
  const cleaned = String(raw || "").trim();
  if (!cleaned || LEGACY_EXOTEL_SANDBOX_DIDS.has(cleaned)) {
    return "";
  }
  return cleaned;
}

export function resolveSharedPlivoDid(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_MAYA_SHARED_DID,
    process.env.DEFAULT_VOICE_FORWARDING_DID,
    process.env.PLIVO_CALLER_ID,
  ];
  for (const cand of candidates) {
    const clean = sanitizeClinicVirtualDid(cand);
    if (clean) return normalizeIndianLandlineDid(clean);
  }
  return DEFAULT_SHARED_PLIVO_DID;
}

export function resolveClinicForwardingDid(voiceCfg?: {
  vmn_number?: string | null;
  virtual_number?: string | null;
} | null): { did: string; isDedicated: boolean } {
  const dedicatedVmn = sanitizeClinicVirtualDid(voiceCfg?.vmn_number);
  if (dedicatedVmn) {
    return { did: dedicatedVmn, isDedicated: true };
  }
  const virtualDid = sanitizeClinicVirtualDid(voiceCfg?.virtual_number);
  if (virtualDid) {
    return {
      did: virtualDid,
      isDedicated: normalizeIndianLandlineDid(virtualDid) !== resolveSharedPlivoDid(),
    };
  }
  return { did: resolveSharedPlivoDid(), isDedicated: false };
}
