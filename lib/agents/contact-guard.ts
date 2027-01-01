import type { SupabaseClient } from "@supabase/supabase-js";

export function normalizeLast10(phone?: string | null): string {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export interface ContactSuppressionSet {
  optedOut: Set<string>;
  recentlyBooked: Set<string>;
  recentBackfillOffered: Set<string>;
  recentAutoRecovered: Set<string>;
  isSuppressed: (phone?: string | null, opts?: { skipBooked?: boolean; skipAutoRecovered?: boolean; skipBackfill?: boolean }) => string | null;
}

/**
 * Loads global suppression sets for an organization across:
 * - communication_opt_outs (whatsapp / all)
 * - appointments booked in the last 24h (active statuses)
 * - slot_backfill_offers sent in the last 12h
 * - real-time abandoned-recovery touches (voice_call_logs.dropoff_recovery_stage >= 1
 *   and whatsapp_booking_sessions.abandoned_followup_stage >= 1) in the last 24h
 */
export async function loadOrgContactSuppression(
  admin: SupabaseClient,
  organizationId: string,
  now = new Date()
): Promise<ContactSuppressionSet> {
  const cutoff24h = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const cutoff12h = new Date(now.getTime() - 12 * 3600_000).toISOString();

  const [optOutsRes, bookedRes, backfillRes, voiceDropRes, waAbandRes] = await Promise.all([
    admin
      .from("communication_opt_outs")
      .select("address")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care"]),
    admin
      .from("appointments")
      .select("customer_phone")
      .eq("organization_id", organizationId)
      .in("status", ["pending", "payment_pending", "confirmed", "arrived", "completed"])
      .gte("created_at", cutoff24h),
    admin
      .from("slot_backfill_offers")
      .select("patient_phone")
      .eq("organization_id", organizationId)
      .gte("created_at", cutoff12h),
    admin
      .from("voice_call_logs")
      .select("contact_phone")
      .eq("org_id", organizationId)
      .gte("dropoff_recovery_stage", 1)
      .gte("created_at", cutoff24h),
    admin
      .from("whatsapp_booking_sessions")
      .select("conversation:conversations(contact_address)")
      .eq("organization_id", organizationId)
      .gte("abandoned_followup_stage", 1)
      .gte("updated_at", cutoff24h),
  ]);

  if (optOutsRes.error) console.warn("[contact-guard] optOuts error:", optOutsRes.error.message);
  if (bookedRes.error) console.warn("[contact-guard] booked error:", bookedRes.error.message);
  if (backfillRes.error) console.warn("[contact-guard] backfill error:", backfillRes.error.message);
  if (voiceDropRes.error) console.warn("[contact-guard] voiceDrop error:", voiceDropRes.error.message);
  if (waAbandRes.error) console.warn("[contact-guard] waAband error:", waAbandRes.error.message);

  const optedOut = new Set<string>();
  for (const r of optOutsRes.data ?? []) {
    const k = normalizeLast10((r as { address?: string }).address);
    if (k) optedOut.add(k);
  }

  const recentlyBooked = new Set<string>();
  for (const r of bookedRes.data ?? []) {
    const k = normalizeLast10((r as { customer_phone?: string }).customer_phone);
    if (k) recentlyBooked.add(k);
  }

  const recentBackfillOffered = new Set<string>();
  for (const r of backfillRes.data ?? []) {
    const k = normalizeLast10((r as { patient_phone?: string }).patient_phone);
    if (k) recentBackfillOffered.add(k);
  }

  const recentAutoRecovered = new Set<string>();
  for (const r of voiceDropRes.data ?? []) {
    const k = normalizeLast10((r as { contact_phone?: string }).contact_phone);
    if (k) recentAutoRecovered.add(k);
  }
  for (const r of waAbandRes.data ?? []) {
    const conv = (r as { conversation?: { contact_address?: string } | Array<{ contact_address?: string }> | null }).conversation;
    const addr = Array.isArray(conv) ? conv[0]?.contact_address : conv?.contact_address;
    const k = normalizeLast10(addr);
    if (k) recentAutoRecovered.add(k);
  }

  return {
    optedOut,
    recentlyBooked,
    recentBackfillOffered,
    recentAutoRecovered,
    isSuppressed(phone, opts = {}) {
      const k = normalizeLast10(phone);
      if (!k) return "invalid_phone";
      if (optedOut.has(k)) return "opted_out";
      if (!opts.skipBooked && recentlyBooked.has(k)) return "already_booked";
      if (!opts.skipBackfill && recentBackfillOffered.has(k)) return "recent_backfill_offer";
      if (!opts.skipAutoRecovered && recentAutoRecovered.has(k)) return "already_auto_recovered";
      return null;
    },
  };
}

export interface ExecutionReceipt {
  attempted: number;
  sent: number;
  skipped: number;
  failed: number;
  skipReasons: Record<string, number>;
  errors: string[];
  extra?: Record<string, number | string>;
}

export function createExecutionReceipt(): ExecutionReceipt {
  return { attempted: 0, sent: 0, skipped: 0, failed: 0, skipReasons: {}, errors: [] };
}

export function recordSkip(receipt: ExecutionReceipt, reason: string): void {
  receipt.skipped += 1;
  receipt.skipReasons[reason] = (receipt.skipReasons[reason] ?? 0) + 1;
}

export function recordFailure(receipt: ExecutionReceipt, error?: string | null): void {
  receipt.failed += 1;
  if (error && receipt.errors.length < 5) {
    receipt.errors.push(String(error).slice(0, 180));
  }
}

export function formatReceiptSummary(label: string, receipt: ExecutionReceipt, extraNote?: string): string {
  const parts = [`${label}: ${receipt.sent} sent`];
  if (receipt.skipped > 0) parts.push(`${receipt.skipped} skipped`);
  if (receipt.failed > 0) parts.push(`${receipt.failed} failed (logged)`);
  let msg = parts.join(" · ") + ".";
  if (extraNote) msg += ` ${extraNote}`;
  return msg;
}
