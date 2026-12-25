const TEST_CLINIC_PATTERN =
  /(?:apollo[-_\s]?c[il]nic|b201c7|^demo[-_]|[-_]demo$|^test[-_]|[-_]test$|sandbox|dummy)/i;

/**
 * Shared completeness and trademark/test-stub gate controlling whether a
 * public clinic entity profile (`/clinics/[slug]` and `/book/[slug]`) is
 * eligible for Google indexation, `sitemap.xml`, and `llms.txt`.
 */
export function isEligiblePublicClinicEntity(params: {
  slug?: string | null;
  name?: string | null;
  isDemo?: boolean | null;
  activeDoctorCount?: number;
  activeLocationCount?: number;
}): boolean {
  const slug = String(params.slug ?? "").trim();
  const name = String(params.name ?? "").trim();
  if (!slug || params.isDemo) return false;
  if (TEST_CLINIC_PATTERN.test(slug) || TEST_CLINIC_PATTERN.test(name)) {
    return false;
  }
  if ((params.activeDoctorCount ?? 0) < 1) return false;
  if ((params.activeLocationCount ?? 0) < 1) return false;
  return true;
}
