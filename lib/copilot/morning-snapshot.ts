import type { SupabaseClient } from "@supabase/supabase-js";
import { lookupKnownOperationalError } from "@/lib/copilot/error-explainer";

export interface MorningDoctorRow {
  doctorName: string;
  booked: number;
  completed: number;
  onlinePaidCount: number;
  onlinePaidInr: number;
  payAtClinicCount: number;
  payAtClinicExpectedInr: number;
  collectedInClinicInr: number;
  pendingInr: number;
  refundedInr: number;
  estimatedTotalInr: number;
}

export interface MorningAttentionItem {
  id: string;
  severity: "critical" | "warning";
  kind: "wallet_low" | "whatsapp_not_live" | "ops_error" | "urgent_approvals";
  title: string;
  detail: string;
  count: number;
  href: string;
  ctaLabel: string;
  errorCode?: string;
  eventSource?: string;
}

export interface MorningCommandSnapshot {
  dateIst: string;
  greetingPrefix: string;
  totals: {
    booked: number;
    completed: number;
    onlinePaidCount: number;
    onlinePaidInr: number;
    payAtClinicCount: number;
    payAtClinicExpectedInr: number;
    collectedInClinicInr: number;
    pendingInr: number;
    refundedInr: number;
    estimatedTotalInr: number;
  };
  doctors: MorningDoctorRow[];
  attentionItems: MorningAttentionItem[];
  walletBalanceInr: number | null;
  walletThresholdInr: number;
  whatsappStatus: string | null;
  partialErrors: string[];
  generatedAtIso: string;
}

export interface RawMorningAppointment {
  id: string;
  status: string | null;
  payment_status: string | null;
  starts_at: string | null;
  resource?: { name?: string | null } | Array<{ name?: string | null }> | null;
  service?: { price_paise?: number | null } | Array<{ price_paise?: number | null }> | null;
  payment?: { payment_mode?: string | null; amount_paise?: number | null; status?: string | null } | Array<{ payment_mode?: string | null; amount_paise?: number | null; status?: string | null }> | null;
}

export interface RawOpsEvent {
  id: string;
  event_source: string | null;
  error_code: string | null;
  severity: string | null;
  safe_message: string | null;
}

export function getIstDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function getIstGreetingPrefix(now: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number(hourStr);
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Pure deterministic calculator transforming raw DB rows into a Morning Command snapshot.
 * Explicitly separates online paid, pay-at-clinic expected, collected, pending, and refunded.
 * Groups duplicate operational events by (event_source, error_code) to eliminate noisy repeats.
 */
export function computeMorningSnapshot(params: {
  now?: Date;
  appointments: RawMorningAppointment[];
  walletBalancePaise: number | null;
  walletThresholdPaise: number;
  whatsappStatus: string | null;
  operationalEvents: RawOpsEvent[];
  pendingApprovalsCount: number | null;
  partialErrors?: string[];
  isAdminOrOwner: boolean;
}): MorningCommandSnapshot {
  const now = params.now ?? new Date();
  const dateIst = getIstDateKey(now);
  const doctorMap = new Map<string, MorningDoctorRow>();

  const totals = {
    booked: 0,
    completed: 0,
    onlinePaidCount: 0,
    onlinePaidInr: 0,
    payAtClinicCount: 0,
    payAtClinicExpectedInr: 0,
    collectedInClinicInr: 0,
    pendingInr: 0,
    refundedInr: 0,
    estimatedTotalInr: 0,
  };

  for (const appt of params.appointments) {
    if (!appt.starts_at) continue;
    if (getIstDateKey(new Date(appt.starts_at)) !== dateIst) continue;
    const status = String(appt.status ?? "").toLowerCase();
    if (status === "cancelled" || status === "no_show") continue;

    const resObj = Array.isArray(appt.resource) ? appt.resource[0] : appt.resource;
    const svcObj = Array.isArray(appt.service) ? appt.service[0] : appt.service;
    const payObj = Array.isArray(appt.payment) ? appt.payment[0] : appt.payment;

    const doctorName = String(resObj?.name ?? "Clinic OPD").trim() || "Clinic OPD";
    const row = doctorMap.get(doctorName) ?? {
      doctorName,
      booked: 0,
      completed: 0,
      onlinePaidCount: 0,
      onlinePaidInr: 0,
      payAtClinicCount: 0,
      payAtClinicExpectedInr: 0,
      collectedInClinicInr: 0,
      pendingInr: 0,
      refundedInr: 0,
      estimatedTotalInr: 0,
    };

    const svcInr = Math.max(0, Math.round(Number(svcObj?.price_paise ?? 0) / 100));
    const payInr = Math.max(0, Math.round(Number(payObj?.amount_paise ?? 0) / 100));
    const feeInr = payInr > 0 ? payInr : svcInr;
    const payStatus = String(payObj?.status ?? appt.payment_status ?? "").toLowerCase();
    const payMode = String(payObj?.payment_mode ?? "").toLowerCase();

    row.booked += 1;
    totals.booked += 1;

    if (status === "completed") {
      row.completed += 1;
      totals.completed += 1;
    }

    if (payStatus === "refunded") {
      if (params.isAdminOrOwner) {
        row.refundedInr += feeInr;
        totals.refundedInr += feeInr;
      }
    } else if (payStatus === "paid" && payMode !== "pay_at_clinic" && payMode !== "cash") {
      row.onlinePaidCount += 1;
      totals.onlinePaidCount += 1;
      if (params.isAdminOrOwner) {
        row.onlinePaidInr += feeInr;
        totals.onlinePaidInr += feeInr;
      }
    } else {
      row.payAtClinicCount += 1;
      totals.payAtClinicCount += 1;
      if (params.isAdminOrOwner) {
        row.payAtClinicExpectedInr += feeInr;
        totals.payAtClinicExpectedInr += feeInr;
        if (status === "completed" || payStatus === "paid") {
          row.collectedInClinicInr += feeInr;
          totals.collectedInClinicInr += feeInr;
        } else {
          row.pendingInr += feeInr;
          totals.pendingInr += feeInr;
        }
      }
    }

    row.estimatedTotalInr = params.isAdminOrOwner ? row.onlinePaidInr + row.payAtClinicExpectedInr : 0;
    doctorMap.set(doctorName, row);
  }

  totals.estimatedTotalInr = params.isAdminOrOwner ? totals.onlinePaidInr + totals.payAtClinicExpectedInr : 0;
  const doctors = Array.from(doctorMap.values()).sort((a, b) => b.booked - a.booked || a.doctorName.localeCompare(b.doctorName));

  const walletThresholdInr = params.isAdminOrOwner ? Math.max(0, Math.round(params.walletThresholdPaise / 100)) : 0;
  const walletBalanceInr = params.isAdminOrOwner && params.walletBalancePaise !== null ? Math.round((params.walletBalancePaise / 100) * 100) / 100 : null;
  const attentionItems: MorningAttentionItem[] = [];

  if (params.isAdminOrOwner) {
    if (walletBalanceInr !== null && walletBalanceInr < walletThresholdInr) {
      const isZero = walletBalanceInr <= 0;
      attentionItems.push({
        id: "wallet-low",
        severity: isZero ? "critical" : "warning",
        kind: "wallet_low",
        title: isZero ? "Wallet balance is ₹0" : `Wallet balance is low (₹${walletBalanceInr.toLocaleString("en-IN")})`,
        detail: isZero
          ? "Voice AI and metered outbound calls may pause until recharged."
          : `Below your ₹${walletThresholdInr.toLocaleString("en-IN")} alert threshold.`,
        count: 1,
        href: "/app/billing?action=topup&amount=1000&source=copilot",
        ctaLabel: "Recharge ₹1,000",
        errorCode: "wallet_low",
        eventSource: "billing_wallet",
      });
    }

    if (params.whatsappStatus !== null && params.whatsappStatus !== "live" && params.whatsappStatus !== "test") {
      attentionItems.push({
        id: "wa-not-live",
        severity: "warning",
        kind: "whatsapp_not_live",
        title: `WhatsApp channel is '${params.whatsappStatus}' (not live)`,
        detail: "Automated confirmations and reminders stay paused until switched to live.",
        count: 1,
        href: "/app/integrations",
        ctaLabel: "Check WhatsApp",
        errorCode: "whatsapp_not_live",
        eventSource: "whatsapp_connection",
      });
    }

    const groupedOps = new Map<string, { eventSource: string; errorCode: string; count: number; message: string; severity: string }>();
    for (const ev of params.operationalEvents) {
      const src = String(ev.event_source ?? "system").trim();
      const code = String(ev.error_code ?? "alert").trim();
      const key = `${src}::${code}`;
      const existing = groupedOps.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        groupedOps.set(key, {
          eventSource: src,
          errorCode: code,
          count: 1,
          message: String(ev.safe_message ?? `${src} reported ${code}`).trim(),
          severity: String(ev.severity ?? "warning"),
        });
      }
    }

    for (const grp of Array.from(groupedOps.values()).slice(0, 4)) {
      const known = lookupKnownOperationalError(grp.eventSource, grp.errorCode);
      const href = grp.eventSource.includes("whatsapp")
        ? "/app/operations"
        : grp.eventSource.includes("billing") || grp.eventSource.includes("wallet")
          ? "/app/billing"
          : "/app/team";
      attentionItems.push({
        id: `ops-${grp.eventSource}-${grp.errorCode}`,
        severity: grp.severity === "critical" || grp.errorCode === "190" ? "critical" : "warning",
        kind: "ops_error",
        title: known ? known.title : grp.message,
        detail: `${grp.count} unresolved (${grp.eventSource} · ${grp.errorCode})`,
        count: grp.count,
        href,
        ctaLabel: "View details",
        errorCode: grp.errorCode,
        eventSource: grp.eventSource,
      });
    }
  }

  if (params.pendingApprovalsCount !== null && params.pendingApprovalsCount > 0) {
    attentionItems.push({
      id: "urgent-approvals",
      severity: "warning",
      kind: "urgent_approvals",
      title: `${params.pendingApprovalsCount} pending approval${params.pendingApprovalsCount === 1 ? "" : "s"} in Action Centre`,
      detail: "AI drafts, waitlists, or follow-up exceptions waiting for review.",
      count: params.pendingApprovalsCount,
      href: "/app/action-centre",
      ctaLabel: "Open Action Centre",
    });
  }

  return {
    dateIst,
    greetingPrefix: getIstGreetingPrefix(now),
    totals,
    doctors,
    attentionItems,
    walletBalanceInr,
    walletThresholdInr,
    whatsappStatus: params.isAdminOrOwner ? params.whatsappStatus : null,
    partialErrors: params.partialErrors ?? [],
    generatedAtIso: now.toISOString(),
  };
}

/**
 * Fetches live SQL morning snapshot with explicit partialError reporting (never masks failed reads as 0).
 */
export async function fetchMorningCommandSnapshot(params: {
  supabase: SupabaseClient;
  organizationId: string;
  isAdminOrOwner: boolean;
  todayAppts: RawMorningAppointment[];
  appointmentsReadFailed: boolean;
  whatsappStatus: string | null;
  pendingApprovalsCount: number | null;
}): Promise<MorningCommandSnapshot> {
  const partialErrors: string[] = [];
  if (params.appointmentsReadFailed) {
    partialErrors.push("Could not load today's appointments.");
  }
  if (params.pendingApprovalsCount === null) {
    partialErrors.push("Pending approvals count unavailable.");
  }

  let walletBalancePaise: number | null = null;
  let walletThresholdPaise = 50000;
  let operationalEvents: RawOpsEvent[] = [];

  if (params.isAdminOrOwner) {
    const [walletRes, opsRes] = await Promise.all([
      params.supabase
        .schema("billing")
        .from("tenant_wallets")
        .select("balance_paise,warning_threshold_paise")
        .eq("organization_id", params.organizationId)
        .maybeSingle(),
      params.supabase
        .from("operational_events")
        .select("id,event_source,error_code,severity,safe_message")
        .eq("organization_id", params.organizationId)
        .is("resolved_at", null)
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    if (walletRes.error) {
      partialErrors.push("Wallet balance unavailable.");
    } else if (walletRes.data) {
      walletBalancePaise = Number(walletRes.data.balance_paise ?? 0);
      walletThresholdPaise = Number(walletRes.data.warning_threshold_paise ?? 50000);
    }

    if (opsRes.error) {
      partialErrors.push("Operational alerts unavailable.");
    } else {
      operationalEvents = (opsRes.data ?? []) as RawOpsEvent[];
    }
  }

  return computeMorningSnapshot({
    appointments: params.todayAppts,
    walletBalancePaise,
    walletThresholdPaise,
    whatsappStatus: params.whatsappStatus,
    operationalEvents,
    pendingApprovalsCount: params.pendingApprovalsCount,
    partialErrors,
    isAdminOrOwner: params.isAdminOrOwner,
  });
}
