import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const ALLOWED_GOOGLE_MAPS_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "share.google",
  "g.page",
  "google.com",
  "www.google.com",
  "maps.google.com",
  "google.co.in",
  "www.google.co.in",
  "maps.google.co.in",
  "search.google.com",
]);

/**
 * Validates that a branch maps/review URL is an HTTPS link targeting an official Google Maps domain.
 * Prevents open-redirect abuse through `/m/[branchId]`.
 */
export function isSafeGoogleMapsUrl(rawUrl: string | null | undefined): boolean {
  const clean = String(rawUrl ?? "").trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_GOOGLE_MAPS_HOSTS.has(host)) return false;
    if (host === "goo.gl" && !parsed.pathname.toLowerCase().startsWith("/maps")) return false;
    if ((host === "google.com" || host === "www.google.com" || host === "google.co.in" || host === "www.google.co.in") && !parsed.pathname.toLowerCase().startsWith("/maps")) {
      return false;
    }
    if (host === "search.google.com" && !parsed.pathname.toLowerCase().startsWith("/local/")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Formats clinic branch address into compact locality + city + PIN for patient WhatsApp confirmations.
 * Example: "Santoshpur, Kolkata - 700066"
 */
export function formatCompactBranchAddress(address: unknown): string {
  if (!address) return "";
  if (typeof address === "string") {
    return address
      .replace(/,\s*(west bengal|maharashtra|karnataka|delhi|tamil nadu|telangana|gujarat|kerala|india)\b/gi, "")
      .trim()
      .slice(0, 64);
  }
  if (typeof address === "object" && address !== null) {
    const obj = address as Record<string, unknown>;
    const line1 = String(obj.line1 ?? obj.area ?? obj.street ?? "").trim();
    const city = String(obj.city ?? "").trim();
    const pin = String(obj.postal_code ?? obj.postalCode ?? obj.pincode ?? obj.pin ?? "").trim();
    const areaChunk = line1
      ? line1
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(-1)[0] || line1
      : "";
    const parts = [areaChunk, city].filter((v, idx, arr) => v && arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === idx);
    const base = parts.join(", ");
    if (!base && !pin) return "";
    return pin ? `${base}${base ? " - " : ""}${pin}`.slice(0, 64) : base.slice(0, 64);
  }
  return "";
}

/**
 * Formats fee text for WhatsApp confirmations without triggering WhatsApp's automatic
 * currency-amount UPI Pay deep link (`₹700`) on Pay-at-Clinic bookings.
 */
export function formatWhatsappFeeLine(params: {
  feePaise?: number | null;
  status?: string | null;
  paymentMode?: string | null;
}): string {
  const rs = Math.max(0, Math.round(Number(params.feePaise ?? 0) / 100));
  const mode = String(params.paymentMode ?? "").toLowerCase();
  const st = String(params.status ?? "").toLowerCase();
  const isPaidOnline =
    st === "paid" || (mode !== "pay_at_location" && mode !== "pay_at_clinic" && mode !== "" && st === "confirmed_paid");

  if (isPaidOnline) {
    const amtText = rs > 0 ? `${rs}/- Paid Online` : "Paid Online";
    return `Fee: ${amtText}\nFree cancellation & automatic refund up to 4 hrs before slot.`;
  }

  if (rs > 0) {
    return `Fee: ${rs}/- (*PAY AT CLINIC*)`;
  }
  return "Payment: *PAY AT CLINIC*";
}

export function generateShortCode(): { rawCode: string; codeHashHex: string } {
  const rawCode = crypto.randomBytes(16).toString("base64url");
  const codeHashHex = "\\x" + crypto.createHash("sha256").update(rawCode, "utf8").digest("hex");
  return { rawCode, codeHashHex };
}

export async function createShortCarePassLink(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    phone: string;
    conversationId?: string | null;
    scope?: "bookings" | "records" | "all";
  }
): Promise<string | null> {
  const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
  const cleanPhone = String(params.phone || "").replace(/\D/g, "");
  if (cleanPhone.length < 10) return null;

  const { data } = await admin.rpc("create_patient_portal_session", {
    p_organization_id: params.organizationId,
    p_phone: cleanPhone,
    p_conversation_id: params.conversationId || null,
    p_scope: params.scope || "bookings",
  });

  const shortCode = (data as { short_code?: string; token?: string } | null)?.short_code;
  if (shortCode) {
    return `${siteOrigin}/p/${encodeURIComponent(shortCode)}`;
  }
  const fallbackToken = (data as { token?: string } | null)?.token;
  return fallbackToken ? `${siteOrigin}/patient?token=${fallbackToken}` : null;
}
