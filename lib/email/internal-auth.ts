import crypto from "node:crypto";
import { timingSafeTokenEqual } from "@/lib/voice/security";

/**
 * Verifies server-to-server requests from Supabase Edge Functions (e.g. whatsapp-booking-concierge)
 * using HMAC-SHA256 over `${ts}.${organizationId}.${appointmentId}` with a +/- 5 minute window.
 */
export function verifyInternalEdgeRequest(
  request: Request,
  organizationId?: string,
  appointmentId?: string
): boolean {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && token && timingSafeTokenEqual(token, cronSecret)) {
    return true;
  }

  const tsRaw = request.headers.get("x-omnirelay-notify-ts") || "";
  const sigRaw = (request.headers.get("x-omnirelay-notify-sig") || "").trim().toLowerCase();
  if (!tsRaw || !sigRaw || !organizationId || !appointmentId) {
    return false;
  }

  const tsSec = Number(tsRaw);
  if (!Number.isFinite(tsSec)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsSec) > 300) {
    return false;
  }

  const secrets = [
    process.env.WHATSAPP_APP_SECRET || "",
    process.env.META_APP_SECRET || "",
    cronSecret || "",
  ]
    .flatMap((s) => s.split("|"))
    .map((s) => s.trim())
    .filter(Boolean);

  if (secrets.length === 0) return false;
  const msg = `${tsRaw}.${organizationId}.${appointmentId}`;
  for (const sec of secrets) {
    const expected = crypto.createHmac("sha256", sec).update(msg, "utf8").digest("hex").toLowerCase();
    if (timingSafeTokenEqual(sigRaw, expected)) {
      return true;
    }
  }
  return false;
}
