/**
 * Reception-First Collect & Arrive State Helper (Wave 4 / v3 5B-01 foundation)
 *
 * One UI sheet may capture BOTH arrival and visit fee collection, while persisting
 * and validating each fact independently:
 * - Only confirmed visits can move to arrived.
 * - Offline fee collection uses a strict allowlist (never flips pending online,
 *   authorized, partially paid, refund, or free visits to paid).
 * - An already-paid visit is never double-charged.
 * - Collection defaults strictly to Reception/Staff; a doctor can collect an unpaid
 *   assigned visit ONLY when explicit Solo-Doctor opt-in is enabled.
 */

export type OfflineCollectionMethod = "cash" | "upi" | "none";

export interface CollectArrivePlanInput {
  appointmentStatus: string | null | undefined;
  paymentStatus: string | null | undefined;
  paymentMode: string | null | undefined;
  /** Fee in paise; `0` marks a complimentary/free visit so offline fee capture is blocked. */
  feePaise?: number | null;
  collectionMethod: OfflineCollectionMethod;
  actorRole: "member" | "admin" | "owner" | null;
  /** Optional explicit flag when a clinic doctor also holds a default `member` agent row. */
  isReceptionOrClinicStaff?: boolean;
  isAssignedDoctor: boolean;
  isSoloDoctorOptIn: boolean;
}

export interface CollectArrivePlanResult {
  allowed: boolean;
  reason:
    | "ok_mark_arrived_and_collect"
    | "ok_mark_arrived_only"
    | "already_paid_mark_arrived_only"
    | "free_visit_mark_arrived_only"
    | "online_payment_pending_requires_gateway"
    | "payment_status_not_collectible_offline"
    | "invalid_collection_method"
    | "appointment_not_arrivable"
    | "collection_not_permitted"
    | "invalid_actor";
  shouldMarkArrived: boolean;
  shouldRecordOfflinePayment: boolean;
  methodToRecord: "cash" | "upi" | null;
  operatorMessage: string;
}

const ARRIVABLE_STATUSES = new Set(["confirmed"]);
const PAID_STATUSES = new Set(["paid", "captured", "settled"]);
// In this schema, `appointments.payment_status = 'not_required'` means online prepayment is not required (pay at clinic).
const OFFLINE_COLLECTIBLE_STATUSES = new Set([
  "not_required",
  "unpaid",
  "pay_at_clinic",
  "pay_at_location",
  "failed",
  "expired",
]);
const PENDING_ONLINE_STATUSES = new Set([
  "pending",
  "payment_pending",
  "awaiting_payment",
  "pending_payment",
  "created",
  "authorized",
]);
const ONLINE_GATEWAY_MODES = new Set([
  "online",
  "full_online",
  "deposit_online",
  "online_and_offline",
  "upi",
  "razorpay",
  "cashfree",
  "payment_link",
  "upi_gateway",
  "direct_byo",
  "platform_split",
  "direct_upi",
]);
const VALID_METHODS = new Set<OfflineCollectionMethod>(["cash", "upi", "none"]);

export function evaluateCollectArrivePlan(
  input: CollectArrivePlanInput
): CollectArrivePlanResult {
  const status = String(input.appointmentStatus ?? "").trim().toLowerCase();
  const payStatus = String(input.paymentStatus ?? "").trim().toLowerCase();
  const payMode = String(input.paymentMode ?? "").trim().toLowerCase();
  const methodRaw = String(input.collectionMethod ?? "").trim().toLowerCase();

  const isStaff =
    input.isReceptionOrClinicStaff !== undefined
      ? input.isReceptionOrClinicStaff
      : input.actorRole === "member" ||
        input.actorRole === "admin" ||
        input.actorRole === "owner";

  if (!isStaff && !input.isAssignedDoctor) {
    return {
      allowed: false,
      reason: "invalid_actor",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: "Only clinic staff or the assigned doctor can update arrival.",
    };
  }

  if (!VALID_METHODS.has(methodRaw as OfflineCollectionMethod)) {
    return {
      allowed: false,
      reason: "invalid_collection_method",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: "Select Cash, UPI, or No Fee Collection.",
    };
  }
  const method = methodRaw as OfflineCollectionMethod;

  if (!ARRIVABLE_STATUSES.has(status)) {
    return {
      allowed: false,
      reason: "appointment_not_arrivable",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: `Cannot mark arrived from status '${status || "unknown"}'. Confirm the appointment first.`,
    };
  }

  // Arrival only (no offline payment capture requested)
  if (method === "none") {
    return {
      allowed: true,
      reason: "ok_mark_arrived_only",
      shouldMarkArrived: true,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: "Mark patient arrived without changing payment status.",
    };
  }

  // Enforce Reception-First collection + optional Solo-Doctor opt-in before checking fee states.
  const canCollect =
    isStaff || (input.isAssignedDoctor && input.isSoloDoctorOptIn);
  if (!canCollect) {
    return {
      allowed: false,
      reason: "collection_not_permitted",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage:
        "Visit fee collection is handled by Reception unless Solo-Doctor collection is enabled.",
    };
  }

  // Never double-charge already paid visits
  if (PAID_STATUSES.has(payStatus)) {
    return {
      allowed: true,
      reason: "already_paid_mark_arrived_only",
      shouldMarkArrived: true,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: "Visit is already paid. Marked arrived without recording a duplicate fee.",
    };
  }

  // Never override any online/gateway payment or pending gateway hold offline
  if (PENDING_ONLINE_STATUSES.has(payStatus) || ONLINE_GATEWAY_MODES.has(payMode)) {
    return {
      allowed: false,
      reason: "online_payment_pending_requires_gateway",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage:
        "An online payment is pending or linked to a payment gateway. Wait for webhook verification or mark arrived separately without recording offline payment.",
    };
  }

  // Block offline fee capture on complimentary ₹0 visits (still allow marking arrived).
  if (input.feePaise === 0) {
    return {
      allowed: true,
      reason: "free_visit_mark_arrived_only",
      shouldMarkArrived: true,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: "Complimentary (Rs 0) visit. Marked arrived without recording a fee.",
    };
  }

  // Strict allowlist for offline collection (blocks partially_paid, refund_pending, refunded, unknown)
  if (!OFFLINE_COLLECTIBLE_STATUSES.has(payStatus)) {
    return {
      allowed: false,
      reason: "payment_status_not_collectible_offline",
      shouldMarkArrived: false,
      shouldRecordOfflinePayment: false,
      methodToRecord: null,
      operatorMessage: `Payment status '${payStatus || "unknown"}' cannot be collected as an offline visit fee.`,
    };
  }

  return {
    allowed: true,
    reason: "ok_mark_arrived_and_collect",
    shouldMarkArrived: true,
    shouldRecordOfflinePayment: true,
    methodToRecord: method === "cash" ? "cash" : "upi",
    operatorMessage: `Record ${method.toUpperCase()} visit fee and mark patient arrived as two independent entries.`,
  };
}
