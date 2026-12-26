import crypto from "crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ALLOWED_GOOGLE_REVIEW_HOSTS = ["g.page", "google.com", "goo.gl", "maps.app.goo.gl"];
const RECORDING_REL_PATH_RE = /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+\.mp3$/;

export function timingSafeTokenEqual(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validates that a Google Review redirect target uses HTTPS and belongs to Google/g.page.
 * Returns normalized URL if valid, null otherwise.
 */
export function sanitizeGoogleReviewUrl(rawUrl?: string | null): string | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === "https:" &&
      host &&
      ALLOWED_GOOGLE_REVIEW_HOSTS.some((d) => host === d || host.endsWith(`.${d}`))
    ) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Strict validator for relative recording paths ({org_id}/{filename}.mp3).
 */
export function isValidRecordingRelPath(relPath: string, expectedOrgId: string): boolean {
  if (!relPath || !RECORDING_REL_PATH_RE.test(relPath) || relPath.includes("..")) {
    return false;
  }
  const [pathOrg] = relPath.split("/");
  return pathOrg === expectedOrgId;
}

export function escapeIlikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export async function getActorVoiceRole(
  supabase: any,
  organizationId: string,
  userId: string
): Promise<{ role: string | null; clinicRole: string | null; canViewTranscripts: boolean; canLaunchOutbound: boolean }> {
  const { data: actor } = await supabase
    .from("agents")
    .select("extra")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("ai", false)
    .maybeSingle();

  const extra = (actor?.extra as Record<string, unknown>) || {};
  const role = typeof extra.role === "string" ? extra.role.toLowerCase() : null;
  const clinicRole = typeof extra.clinic_role === "string" ? extra.clinic_role.toLowerCase() : null;

  const canViewTranscripts = role === "owner" || clinicRole === "doctor";
  const canLaunchOutbound = role === "owner" || role === "admin" || clinicRole === "doctor" || clinicRole === "receptionist" || role === "member";
  return { role, clinicRole, canViewTranscripts, canLaunchOutbound };
}

/**
 * Inserts append-only compliance audit entries when transcripts or audio recordings are accessed.
 */
export async function recordVoiceTranscriptAccessAudit(
  organizationId: string,
  userId: string,
  callLogIds: string[],
  request: Request | NextRequest
): Promise<void> {
  if (!callLogIds.length) return;
  try {
    const admin = createAdminClient();
    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const userAgent = request.headers.get("user-agent") || "unknown";
    const nowIso = new Date().toISOString();

    const auditRows = callLogIds.map((callLogId) => ({
      call_log_id: String(callLogId),
      organization_id: organizationId,
      accessed_by: userId,
      accessed_at: nowIso,
      client_ip: clientIp,
      user_agent: userAgent,
    }));

    await admin.from("voice_transcript_access_audits").insert(auditRows);
    await admin
      .from("voice_call_logs")
      .update({
        transcript_accessed_at: nowIso,
        transcript_accessed_by: userId,
      })
      .in("id", callLogIds);
  } catch (err) {
    console.warn("[VoiceAudit] Non-blocking audit write failed:", err);
  }
}

/**
 * Resolves the authorized outbound caller ID for a workspace from voice_agent_configs or approved defaults.
 */
export async function resolveAuthorizedCallerId(
  supabase: any,
  organizationId: string,
  requestedCallerId?: string | null
): Promise<{ callerId: string; authorized: boolean }> {
  const defaultSystemDids = new Set(
    [
      process.env.SANDBOX_CALLER_ID,
      process.env.PLIVO_CALLER_ID,
      process.env.DEFAULT_VOICE_DID,
    ]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim())
  );
  const cleanReq = (requestedCallerId || "").trim();

  const { data: cfg } = await supabase
    .from("voice_agent_configs")
    .select("virtual_number, vmn_number, forwarding_phone_number")
    .eq("org_id", organizationId)
    .maybeSingle();

  const orgDids = new Set<string>(defaultSystemDids);
  if (cfg?.virtual_number) orgDids.add(String(cfg.virtual_number).trim());
  if (cfg?.vmn_number) orgDids.add(String(cfg.vmn_number).trim());
  if (cfg?.forwarding_phone_number) orgDids.add(String(cfg.forwarding_phone_number).trim());

  if (!cleanReq) {
    return {
      callerId: cfg?.vmn_number || cfg?.virtual_number || cfg?.forwarding_phone_number || process.env.PLIVO_CALLER_ID || "",
      authorized: true,
    };
  }

  return {
    callerId: cleanReq,
    authorized: orgDids.has(cleanReq),
  };
}
