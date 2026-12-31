/**
 * Normalizes a doctor's Medical Council Registration Number into their canonical Synthycon Doctor ID.
 * Example: " wbmc 58412 " -> "WBMC-58412"
 */
export function normalizeDoctorRegId(raw?: string | null): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9\-/]/g, "");
}

export function isTemporaryDoctorId(code?: string | null): boolean {
  return Boolean(code && /^TEMP-/i.test(code));
}
