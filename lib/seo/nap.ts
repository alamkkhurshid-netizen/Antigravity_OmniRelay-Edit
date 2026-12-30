export function toEntitySlug(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeIndianPhoneE164(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return `+${digits}`;
}

export interface NapRecord {
  name: string;
  address: string;
  phone: string;
}

export interface NapDriftReport {
  consistent: boolean;
  mismatches: Array<"name" | "address" | "phone">;
  canonical: NapRecord;
}

function normText(v: string): string {
  return v.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function detectNapDrift(canonical: NapRecord, external: Partial<NapRecord>): NapDriftReport {
  const mismatches: Array<"name" | "address" | "phone"> = [];
  if (external.name && normText(external.name) !== normText(canonical.name)) {
    mismatches.push("name");
  }
  if (external.address && normText(external.address) !== normText(canonical.address)) {
    mismatches.push("address");
  }
  if (
    external.phone &&
    normalizeIndianPhoneE164(external.phone) !== normalizeIndianPhoneE164(canonical.phone)
  ) {
    mismatches.push("phone");
  }
  return {
    consistent: mismatches.length === 0,
    mismatches,
    canonical: {
      name: canonical.name.trim(),
      address: canonical.address.trim(),
      phone: normalizeIndianPhoneE164(canonical.phone) || canonical.phone.trim(),
    },
  };
}
