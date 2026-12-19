import QRCode from "qrcode";
import crypto from "node:crypto";

export interface ReviewLocationLinkInput {
  google_review_url?: string | null;
  google_place_id?: string | null;
  google_maps_url?: string | null;
}

/**
 * Resolves the direct Google Review URL for a location.
 * Priority: explicit google_review_url -> Google Place ID write-review URL -> google_maps_url fallback.
 */
export function resolveGoogleReviewUrl(loc: ReviewLocationLinkInput): string | null {
  const explicit = loc.google_review_url?.trim();
  if (explicit && /^https:\/\/\S+$/i.test(explicit)) return explicit;

  const placeId = loc.google_place_id?.trim();
  if (placeId) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
  }

  const maps = loc.google_maps_url?.trim();
  if (maps && /^https:\/\/\S+$/i.test(maps)) return maps;

  return null;
}

export function generateReviewShortCode(prefix = "rv"): string {
  const token = crypto.randomBytes(5).toString("hex");
  return `${prefix}_${token}`;
}

export function getPublicAppBaseUrl(requestOrigin?: string): string {
  const envUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "");
  const base = (envUrl || requestOrigin || "https://care.synthycon.com").replace(/\/+$/, "");
  return base;
}

export function buildReviewLandingUrl(shortCode: string, requestOrigin?: string): string {
  return `${getPublicAppBaseUrl(requestOrigin)}/r/${encodeURIComponent(shortCode)}`;
}

export function buildLocationQrLandingUrl(locationId: string, requestOrigin?: string): string {
  return `${getPublicAppBaseUrl(requestOrigin)}/r/loc-${encodeURIComponent(locationId)}`;
}

export async function generateQrSvg(targetUrl: string): Promise<string> {
  return QRCode.toString(targetUrl, {
    type: "svg",
    margin: 2,
    width: 320,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}

export async function generateQrDataUrl(targetUrl: string): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    margin: 2,
    width: 512,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}
