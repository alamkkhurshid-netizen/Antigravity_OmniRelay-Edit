/**
 * Lean Protocol Assurance Guard (Wave 2 — v3 F4 / 0D-01 & 0D-02 minimal)
 *
 * Pure, deterministic guard that verifies a WhatsApp template matches the
 * intended business protocol BEFORE any provider API call leaves the system.
 * Blocks wrong-purpose templates, mismatched parameter counts, empty params,
 * and unapproved template states without depending on the template selector.
 */

export type AssuranceProtocolId =
  | "post_visit_experience_check"
  | "public_review_request";

export interface ProtocolContract {
  id: AssuranceProtocolId;
  purpose: "experience_checkin" | "review_request";
  allowedTemplates: readonly string[];
  preferredTemplate: string;
  bodyParamCount: number;
  allowGenericFallback: boolean;
}

export const PROTOCOL_CONTRACTS: Readonly<Record<AssuranceProtocolId, ProtocolContract>> = Object.freeze({
  post_visit_experience_check: Object.freeze({
    id: "post_visit_experience_check",
    purpose: "experience_checkin",
    preferredTemplate: "omnirelay_day1_experience_check",
    allowedTemplates: Object.freeze(["omnirelay_day1_experience_check"]),
    bodyParamCount: 3,
    allowGenericFallback: false,
  }),
  public_review_request: Object.freeze({
    id: "public_review_request",
    purpose: "review_request",
    preferredTemplate: "omnirelay_review_request",
    allowedTemplates: Object.freeze(["omnirelay_review_request", "omnirelay_care_update"]),
    bodyParamCount: 3,
    allowGenericFallback: true,
  }),
});

export interface ProtocolGuardResult {
  allowed: boolean;
  severity: "ok" | "warning" | "blocked";
  reason: string;
  mismatchType?:
    | "unknown_protocol"
    | "wrong_template_purpose"
    | "template_not_approved"
    | "invalid_param_count"
    | "empty_param";
}

export function normalizeGraphVersion(raw: unknown): string {
  const clean = typeof raw === "string" ? raw.trim() : "";
  return /^v\d{1,2}\.\d{1,2}$/.test(clean) ? clean : "v24.0";
}

export function isValidMetaPhoneNumberId(raw: unknown): boolean {
  return typeof raw === "string" && /^\d{5,30}$/.test(raw.trim());
}

export function sanitizeTemplateParamStrict(raw: unknown, fallback: string, maxLen = 200): string {
  const cleanStr = (input: unknown): string => {
    if (typeof input !== "string" && !(typeof input === "number" && Number.isFinite(input))) return "";
    return String(input)
      .replace(/[\u0000-\u001F\u007F]+/g, " ")
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]+/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  };
  const safeFallback = cleanStr(fallback) || "Valued Guest";
  const value = cleanStr(raw) || safeFallback;
  return value.length > maxLen ? value.slice(0, maxLen).trim() : value;
}

/**
 * Verifies an outbound WhatsApp template payload against the approved protocol contract.
 * Fails closed on unknown protocols, wrong-purpose templates, explicitly unapproved status,
 * or malformed body parameter arrays. Missing synced status returns a warning when
 * `requireExplicitApproval` is false (preserving legacy Meta-approved clinics) or blocks
 * when `requireExplicitApproval` is true.
 */
export function verifyTemplateForProtocol(params: {
  protocolId: AssuranceProtocolId;
  templateName: unknown;
  bodyParams: readonly unknown[];
  templateStatus?: string | null;
  requireExplicitApproval?: boolean;
}): ProtocolGuardResult {
  if (
    typeof params.protocolId !== "string" ||
    !Object.prototype.hasOwnProperty.call(PROTOCOL_CONTRACTS, params.protocolId)
  ) {
    return {
      allowed: false,
      severity: "blocked",
      mismatchType: "unknown_protocol",
      reason: "Unknown outbound protocol contract.",
    };
  }
  const contract = PROTOCOL_CONTRACTS[params.protocolId];

  const cleanName = typeof params.templateName === "string" ? params.templateName.trim() : "";
  if (!cleanName || !contract.allowedTemplates.includes(cleanName)) {
    return {
      allowed: false,
      severity: "blocked",
      mismatchType: "wrong_template_purpose",
      reason: `Template '${cleanName || "missing"}' is not permitted for protocol '${contract.id}'.`,
    };
  }

  let statusUnverified = false;
  if (params.templateStatus !== undefined && params.templateStatus !== null) {
    if (typeof params.templateStatus !== "string") {
      return {
        allowed: false,
        severity: "blocked",
        mismatchType: "template_not_approved",
        reason: `Template '${cleanName}' status value is invalid (must be approved).`,
      };
    }
    const status = params.templateStatus.trim().toLowerCase();
    if (status !== "approved") {
      return {
        allowed: false,
        severity: "blocked",
        mismatchType: "template_not_approved",
        reason: `Template '${cleanName}' status is '${status || "unknown"}' (must be approved).`,
      };
    }
  } else if (params.requireExplicitApproval) {
    return {
      allowed: false,
      severity: "blocked",
      mismatchType: "template_not_approved",
      reason: `Template '${cleanName}' has no verified approved status for protocol '${contract.id}'.`,
    };
  } else {
    statusUnverified = true;
  }

  if (!Array.isArray(params.bodyParams) || params.bodyParams.length !== contract.bodyParamCount) {
    return {
      allowed: false,
      severity: "blocked",
      mismatchType: "invalid_param_count",
      reason: `Protocol '${contract.id}' requires exactly ${contract.bodyParamCount} body params.`,
    };
  }

  for (let i = 0; i < params.bodyParams.length; i++) {
    const val = params.bodyParams[i];
    if (typeof val !== "string" || val.trim().length === 0) {
      return {
        allowed: false,
        severity: "blocked",
        mismatchType: "empty_param",
        reason: `Body parameter #${i + 1} is empty or invalid for protocol '${contract.id}'.`,
      };
    }
  }

  if (cleanName !== contract.preferredTemplate) {
    if (!contract.allowGenericFallback) {
      return {
        allowed: false,
        severity: "blocked",
        mismatchType: "wrong_template_purpose",
        reason: `Fallback template '${cleanName}' is not allowed for protocol '${contract.id}'.`,
      };
    }
    return {
      allowed: true,
      severity: "warning",
      reason: `Using fallback template '${cleanName}' instead of preferred '${contract.preferredTemplate}'.`,
    };
  }

  if (statusUnverified) {
    return {
      allowed: true,
      severity: "warning",
      reason: `Template '${cleanName}' status unverified (no synced status row).`,
    };
  }

  return {
    allowed: true,
    severity: "ok",
    reason: `Verified template '${cleanName}' matches protocol '${contract.id}'.`,
  };
}
