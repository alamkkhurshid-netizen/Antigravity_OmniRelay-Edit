import type { SupabaseClient } from "@supabase/supabase-js";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

export interface WeeklyDiscoveryPulsePayload {
  organizationId: string;
  clinicName: string;
  recipientPhone: string;
  reviewInvites7d: number;
  googleTaps7d: number;
  aiMapBookings7d: number;
  estimatedRevenueInr: number;
  aiMentionRate: number | null;
  messageBody: string;
}

const DISCOVERY_SOURCES = new Set([
  "google_maps",
  "google_search",
  "ai_search",
  "gbp_post",
  "clinic_entity_page",
  "branch_page",
  "doctor_page",
]);

function isDiscoveryAttributed(meta: Record<string, unknown> | null | undefined): boolean {
  if (!meta) return false;
  const src = String(meta.source || meta.channel_group || "").toLowerCase();
  const utm = String(meta.utm_source || "").toLowerCase();
  return (
    DISCOVERY_SOURCES.has(src) ||
    /google|chatgpt|perplexity|gemini|bing|ai_search/.test(utm) ||
    /google|ai_search|maps/.test(src)
  );
}

function normalizePhoneForMeta(phone: string): string {
  const clean = phone.replace(/\D/g, "");
  if (clean.startsWith("91") && clean.length === 12) return clean;
  if (clean.length === 10) return `91${clean}`;
  return clean;
}

export async function buildWeeklyDiscoveryPulseForOrg(
  admin: SupabaseClient,
  org: { id: string; name: string; owner_whatsapp_phone?: string | null }
): Promise<WeeklyDiscoveryPulsePayload | null> {
  const ent = await checkFeatureEntitlement(org.id, "google_reviews_enabled").catch(() => null);
  if (!ent?.allowed) return null;

  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();

  const [{ data: locs }, { count: reviewInvites7d }, { count: googleTaps7d }, { data: appts }, { data: svcs }, { data: latestAudit }] =
    await Promise.all([
      admin
        .from("business_locations")
        .select("phone")
        .eq("organization_id", org.id)
        .eq("active", true)
        .limit(3),
      admin
        .from("review_requests")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .gte("created_at", sevenDaysAgo)
        .in("status", ["sent", "clicked", "feedback_submitted"]),
      admin
        .from("review_requests")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .gte("created_at", sevenDaysAgo)
        .not("metadata->>google_cta_clicked_at", "is", null),
      admin
        .from("appointments")
        .select("id, status, service_id, attribution_metadata")
        .eq("organization_id", org.id)
        .not("attribution_metadata", "is", null)
        .gte("created_at", sevenDaysAgo)
        .limit(300),
      admin
        .from("organization_services")
        .select("id, price_paise")
        .eq("organization_id", org.id)
        .limit(100),
      admin
        .from("ai_visibility_audits")
        .select("overall_mention_rate")
        .eq("organization_id", org.id)
        .eq("is_prospect", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const recipientPhone = normalizePhoneForMeta(
    org.owner_whatsapp_phone || (locs ?? []).find((l: any) => Boolean(l.phone))?.phone || ""
  );
  if (!recipientPhone || recipientPhone.length < 10) return null;

  const svcPriceMap = new Map<string, number>();
  for (const s of (svcs ?? []) as Array<{ id: string; price_paise?: number | null }>) {
    if (typeof s.price_paise === "number" && s.price_paise > 0) {
      svcPriceMap.set(String(s.id), s.price_paise);
    }
  }

  const validAppts = ((appts ?? []) as any[]).filter(
    (a) => a.status !== "cancelled" && isDiscoveryAttributed(a.attribution_metadata)
  );
  const aiMapBookings7d = validAppts.length;
  const totalPaise = validAppts.reduce(
    (sum, a) => sum + (a.service_id ? svcPriceMap.get(String(a.service_id)) || 0 : 0),
    0
  );
  const estimatedRevenueInr = totalPaise > 0 ? Math.round(totalPaise / 100) : 0;
  const aiMentionRate =
    typeof latestAudit?.overall_mention_rate === "number" ? latestAudit.overall_mention_rate : null;

  const revenueText = estimatedRevenueInr > 0 ? ` (~₹${estimatedRevenueInr.toLocaleString("en-IN")})` : "";
  const lines = [
    `*Synthycon Weekly Pulse — ${org.name}*`,
    `• *Google & AI Bookings (7d):* ${aiMapBookings7d} confirmed OPD slots${revenueText}`,
    `• *Google Review Invites / Taps:* ${reviewInvites7d ?? 0} sent · ${googleTaps7d ?? 0} Google Maps taps`,
    ...(aiMentionRate !== null ? [`• *AI Search Mention Share:* ${aiMentionRate}% across ChatGPT/Gemini/Perplexity`] : []),
    `• *Zero Practo Commission:* Direct bookings into your clinic calendar.`,
  ];

  return {
    organizationId: org.id,
    clinicName: org.name,
    recipientPhone,
    reviewInvites7d: reviewInvites7d ?? 0,
    googleTaps7d: googleTaps7d ?? 0,
    aiMapBookings7d,
    estimatedRevenueInr,
    aiMentionRate,
    messageBody: lines.join("\n"),
  };
}
