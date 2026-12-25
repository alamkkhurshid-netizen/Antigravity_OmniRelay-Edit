/**
 * Normalizes doctor display names and honorific prefixes so "Dr. Dr. Name"
 * or "Dr Name" duplication never leaks into WhatsApp templates or CRM headers.
 */
export function stripDoctorHonorific(raw: string | null | undefined, fallback = "Doctor"): string {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/^(?:dr\.?\s+)+/i, "")
    .trim();
  return cleaned || fallback;
}

export function formatDoctorName(raw: string | null | undefined, fallback = "Doctor"): string {
  return `Dr. ${stripDoctorHonorific(raw, fallback)}`;
}
