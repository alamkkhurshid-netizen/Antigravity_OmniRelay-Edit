/**
 * Pure shared helpers for 90-day Copilot memory recall and safe deep links.
 * Browser-safe: zero Node imports.
 */

export const MEMORY_ENTITY_TYPES = [
  "patient",
  "doctor",
  "appointment",
  "campaign",
  "ops_incident",
] as const;

export type MemoryEntityType = (typeof MEMORY_ENTITY_TYPES)[number];

/**
 * Validates that a memory reopen link is a strict same-origin relative `/app` route.
 * Rejects protocol-relative URLs (`//`), backslash escapes (`/\`), dot segments (`..`),
 * percent-encoded separators (`%2e`, `%2f`, `%5c`), external origins, control chars,
 * and oversized strings (never truncates mid-escape).
 */
export function sanitizeMemoryHref(raw: unknown): string {
  if (typeof raw !== "string") return "/app";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 240) return "/app";
  if (!trimmed.startsWith("/app")) return "/app";
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\") || trimmed.includes("\\")) {
    return "/app";
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return "/app";
  if (trimmed.length > 4 && !["/", "?"].includes(trimmed[4])) {
    return "/app";
  }
  const pathPart = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (/(?:^|\/)\.\.(?:\/|$)/.test(pathPart) || /%(?:2e|2f|5c)/i.test(pathPart)) {
    return "/app";
  }
  try {
    const parsed = new URL(trimmed, "https://app.invalid");
    if (parsed.origin !== "https://app.invalid") return "/app";
    if (parsed.pathname !== "/app" && !parsed.pathname.startsWith("/app/")) return "/app";
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return "/app";
  }
}

/**
 * Sanitizes a user search string for in-memory matching (zero PostgREST filter injection).
 */
export function normalizeMemorySearchQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase().slice(0, 80);
}

/**
 * Maps an application role string into the strict `copilot_user_preferences.role_scope` enum.
 */
export function resolvePreferenceRoleScope(
  memberRole: string | null | undefined,
  isVisitingDoctorOnly: boolean
): "owner" | "admin" | "member" | "visiting_doctor" {
  if (isVisitingDoctorOnly) return "visiting_doctor";
  const r = String(memberRole ?? "member").toLowerCase();
  if (r === "owner") return "owner";
  if (r === "admin") return "admin";
  return "member";
}

/**
 * Returns the exact set of `allowed_min_role` values visible to a caller.
 */
export function allowedMemoryMinRolesForCaller(
  memberRole: string | null | undefined,
  isVisitingDoctorOnly: boolean
): Array<"member" | "admin" | "owner"> {
  if (isVisitingDoctorOnly) return ["member"];
  const r = String(memberRole ?? "member").toLowerCase();
  if (r === "owner") return ["member", "admin", "owner"];
  if (r === "admin") return ["member", "admin"];
  return ["member"];
}
