import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getWorkspace } from "@/lib/workspace";
import { fetchActiveOrgScope } from "@/lib/workspace-scope";
import { createAdminClient } from "@/lib/supabase/admin";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";
import {
  evaluateCollectArrivePlan,
  type OfflineCollectionMethod,
} from "@/lib/appointments/collect-arrive";

export const dynamic = "force-dynamic";

const SAFE_UTR_RE = /^[A-Za-z0-9._-]{4,40}$/;

const PAYMENT_PRIORITY = [
  "refund_pending",
  "authorized",
  "created",
  "partially_refunded",
  "refunded",
  "paid",
] as const;

interface CollectArriveBody {
  appointmentId?: unknown;
  collectionMethod?: unknown;
  utrRef?: unknown;
}

interface BookingPayRow {
  payment_mode?: string | null;
  status?: string | null;
  amount_paise?: number | null;
}

function selectAuthoritativePayment(rows: BookingPayRow[]): BookingPayRow | null {
  for (const prio of PAYMENT_PRIORITY) {
    const hit = rows.find((p) => String(p.status ?? "").toLowerCase() === prio);
    if (hit) return hit;
  }
  return rows.length > 0 ? rows[0] : null;
}

async function resolveAuthoritativeFeePaise(params: {
  admin: SupabaseClient;
  orgId: string;
  resourceId: string | null;
  locationId: string | null;
  serviceId: string | null;
  baseServiceObj: unknown;
}): Promise<{ ok: true; feePaise: number | null } | { ok: false; error: string }> {
  const { admin, orgId, resourceId, locationId, serviceId, baseServiceObj } = params;
  const serviceObj = Array.isArray(baseServiceObj) ? baseServiceObj[0] : baseServiceObj;
  const rawBasePrice = (serviceObj as { price_paise?: unknown } | null)?.price_paise;
  let feePaise: number | null =
    typeof rawBasePrice === "number" && Number.isInteger(rawBasePrice) && rawBasePrice >= 0
      ? rawBasePrice
      : null;

  if (resourceId && locationId && serviceId) {
    const { data: assignRow, error: assignErr } = await admin
      .from("provider_location_assignments")
      .select("id")
      .eq("organization_id", orgId)
      .eq("resource_id", resourceId)
      .eq("location_id", locationId)
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (assignErr) {
      console.error("[collect-arrive] assignment price lookup failed:", assignErr.message);
      return { ok: false, error: "Unable to verify chamber fee configuration." };
    }
    if (assignRow?.id) {
      const { data: overrideRow, error: overrideErr } = await admin
        .from("provider_location_services")
        .select("price_paise")
        .eq("organization_id", orgId)
        .eq("assignment_id", assignRow.id)
        .eq("service_id", serviceId)
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (overrideErr) {
        console.error("[collect-arrive] service override lookup failed:", overrideErr.message);
        return { ok: false, error: "Unable to verify chamber fee override." };
      }
      if (
        typeof overrideRow?.price_paise === "number" &&
        Number.isInteger(overrideRow.price_paise) &&
        overrideRow.price_paise >= 0
      ) {
        feePaise = overrideRow.price_paise;
      }
    }
  }
  return { ok: true, feePaise };
}

export async function GET(request: Request) {
  const { supabase, user, organization, doctorProfile } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (!organization?.id) {
    return NextResponse.json({ ok: false, error: "Active organization is required." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  let scope;
  try {
    scope = await fetchActiveOrgScope({
      supabase,
      userId: user.id,
      doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
      requestedOrgId: String(organization.id),
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to verify workspace permissions right now." }, { status: 503, headers: NO_STORE_HEADERS });
  }
  if (!scope.ok || !scope.activeOrgId) {
    return NextResponse.json({ ok: false, error: "Access denied for the active clinic." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const appointmentId = (new URL(request.url).searchParams.get("appointmentId") || "").trim();
  if (!UUID_RE.test(appointmentId)) {
    return NextResponse.json({ ok: false, error: "Valid appointmentId is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const orgId = scope.activeOrgId;
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json({ ok: false, error: "Database service unavailable right now." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const [orgRes, apptRes, payRes] = await Promise.all([
    admin.from("organizations").select("extra").eq("id", orgId).maybeSingle(),
    admin
      .from("appointments")
      .select("id, resource_id, location_id, service_id, payment_status, service:organization_services(price_paise)")
      .eq("organization_id", orgId)
      .eq("id", appointmentId)
      .maybeSingle(),
    admin
      .from("booking_payments")
      .select("payment_mode, status, amount_paise")
      .eq("organization_id", orgId)
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: false }),
  ]);

  if (orgRes.error || apptRes.error || payRes.error) {
    console.error("[collect-arrive][GET] lookup failed:", orgRes.error?.message || apptRes.error?.message || payRes.error?.message);
    return NextResponse.json({ ok: false, error: "Unable to load visit fee details." }, { status: 500, headers: NO_STORE_HEADERS });
  }
  const appt = apptRes.data;
  if (!appt) {
    return NextResponse.json({ ok: false, error: "Appointment not found in active clinic." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const apptResourceId = appt.resource_id ? String(appt.resource_id).trim().toLowerCase() : null;
  const isAssignedDoctor = Boolean(
    apptResourceId && scope.activeDoctorResourceIds.some((id) => id.trim().toLowerCase() === apptResourceId)
  );
  const isSoloDoctorOptIn = ((orgRes.data?.extra ?? {}) as Record<string, unknown>).solo_doctor_collection_enabled === true;
  if (!scope.hasActiveStaffRoleInActiveOrg && !isAssignedDoctor) {
    return NextResponse.json({ ok: false, error: "Access denied for this appointment." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const canCollect = scope.hasActiveStaffRoleInActiveOrg || (isAssignedDoctor && isSoloDoctorOptIn);
  if (!canCollect) {
    return NextResponse.json(
      {
        ok: true,
        feePaise: null,
        canCollect: false,
        paymentStatus: null,
        depositPaidBalanceDue: false,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  const feeRes = await resolveAuthoritativeFeePaise({
    admin,
    orgId,
    resourceId: appt.resource_id ? String(appt.resource_id) : null,
    locationId: appt.location_id ? String(appt.location_id) : null,
    serviceId: appt.service_id ? String(appt.service_id) : null,
    baseServiceObj: appt.service,
  });
  if (!feeRes.ok) {
    return NextResponse.json({ ok: false, error: feeRes.error }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const selectedPay = selectAuthoritativePayment((payRes.data ?? []) as BookingPayRow[]);
  const depositPaidBalanceDue = Boolean(
    selectedPay &&
      String(selectedPay.payment_mode ?? "").toLowerCase() === "deposit_online" &&
      String(selectedPay.status ?? "").toLowerCase() === "paid"
  );
  const selStatus = String(selectedPay?.status ?? "").toLowerCase();
  const paymentStatus =
    selectedPay && (PAYMENT_PRIORITY as readonly string[]).includes(selStatus)
      ? selStatus
      : String(appt.payment_status ?? "");

  return NextResponse.json(
    {
      ok: true,
      feePaise: feeRes.feePaise,
      canCollect: true,
      paymentStatus,
      depositPaidBalanceDue,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const { supabase, user, organization, doctorProfile } = await getWorkspace();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
  if (!organization?.id) {
    return NextResponse.json(
      { ok: false, error: "Active organization is required." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  let scope;
  try {
    scope = await fetchActiveOrgScope({
      supabase,
      userId: user.id,
      doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
      requestedOrgId: String(organization.id),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to verify workspace permissions right now." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
  if (!scope.ok || !scope.activeOrgId) {
    return NextResponse.json(
      { ok: false, error: "Access denied for the active clinic." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const body = (rawBody && typeof rawBody === "object" ? rawBody : {}) as CollectArriveBody;
  const appointmentId = typeof body.appointmentId === "string" ? body.appointmentId.trim() : "";
  if (!UUID_RE.test(appointmentId)) {
    return NextResponse.json(
      { ok: false, error: "Valid appointmentId is required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const methodRaw = typeof body.collectionMethod === "string"
    ? body.collectionMethod.trim().toLowerCase()
    : "";
  if (methodRaw !== "cash" && methodRaw !== "upi" && methodRaw !== "none") {
    return NextResponse.json(
      { ok: false, error: "collectionMethod must be cash, upi, or none." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const collectionMethod = methodRaw as OfflineCollectionMethod;

  const utrRaw = typeof body.utrRef === "string" ? body.utrRef.trim() : "";
  if (utrRaw && !SAFE_UTR_RE.test(utrRaw)) {
    return NextResponse.json(
      { ok: false, error: "UPI reference must be 4 to 40 letters, digits, dots, underscores, or hyphens." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const orgId = scope.activeOrgId;
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Database service unavailable right now." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const writeAudit = async (details: Record<string, unknown>, action = "appointment.collect_arrive") => {
    const { error: auditErr } = await admin.from("audit_logs").insert({
      organization_id: orgId,
      actor_id: user.id,
      action,
      details,
    });
    if (auditErr) {
      console.error("[collect-arrive] audit_logs insert failed:", auditErr.message);
    }
  };

  // Fetch fresh organization setting, appointment, and ALL booking_payments rows for this visit.
  const [orgRes, apptRes, payRes] = await Promise.all([
    admin.from("organizations").select("extra").eq("id", orgId).maybeSingle(),
    admin
      .from("appointments")
      .select(
        "id, organization_id, resource_id, location_id, service_id, status, payment_status, metadata, service:organization_services(price_paise)"
      )
      .eq("organization_id", orgId)
      .eq("id", appointmentId)
      .maybeSingle(),
    admin
      .from("booking_payments")
      .select("payment_mode, status, amount_paise")
      .eq("organization_id", orgId)
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: false }),
  ]);

  if (orgRes.error || apptRes.error || payRes.error) {
    console.error(
      "[collect-arrive] lookup failed:",
      orgRes.error?.message || apptRes.error?.message || payRes.error?.message
    );
    return NextResponse.json(
      { ok: false, error: "Unable to verify appointment and payment details right now." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  const appt = apptRes.data;
  if (!appt) {
    return NextResponse.json(
      { ok: false, error: "Appointment not found in active clinic." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const orgExtra = (orgRes.data?.extra ?? {}) as Record<string, unknown>;
  const isSoloDoctorOptIn = orgExtra.solo_doctor_collection_enabled === true;

  const apptResourceId = appt.resource_id ? String(appt.resource_id).trim().toLowerCase() : null;
  const isAssignedDoctor = Boolean(
    apptResourceId &&
      scope.activeDoctorResourceIds.some((id) => id.trim().toLowerCase() === apptResourceId)
  );

  // Enforce actor & collection RBAC BEFORE business 409 checks (prevents leaking fee/deposit state).
  if (!scope.hasActiveStaffRoleInActiveOrg && !isAssignedDoctor) {
    return NextResponse.json(
      {
        ok: false,
        reason: "invalid_actor",
        error: "Only clinic staff or the assigned doctor can update arrival.",
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  if (
    collectionMethod !== "none" &&
    !scope.hasActiveStaffRoleInActiveOrg &&
    !(isAssignedDoctor && isSoloDoctorOptIn)
  ) {
    return NextResponse.json(
      {
        ok: false,
        reason: "collection_not_permitted",
        error: "Visit fee collection is handled by Reception unless Solo-Doctor collection is enabled.",
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const feeRes = await resolveAuthoritativeFeePaise({
    admin,
    orgId,
    resourceId: appt.resource_id ? String(appt.resource_id) : null,
    locationId: appt.location_id ? String(appt.location_id) : null,
    serviceId: appt.service_id ? String(appt.service_id) : null,
    baseServiceObj: appt.service,
  });
  if (!feeRes.ok) {
    return NextResponse.json(
      { ok: false, error: feeRes.error },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  const authoritativeFeePaise = feeRes.feePaise;

  const selectedPay = selectAuthoritativePayment((payRes.data ?? []) as BookingPayRow[]);

  // Never collapse a paid deposit into fully paid; surface deposit-paid balance due honestly.
  if (
    collectionMethod !== "none" &&
    selectedPay &&
    String(selectedPay.payment_mode ?? "").toLowerCase() === "deposit_online" &&
    String(selectedPay.status ?? "").toLowerCase() === "paid"
  ) {
    return NextResponse.json(
      {
        ok: false,
        reason: "deposit_paid_balance_due",
        error: "An online deposit was already paid. Collect the remaining balance separately or choose Arrive Only.",
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const selStatus = String(selectedPay?.status ?? "").toLowerCase();
  const effectivePaymentStatus =
    selectedPay && (PAYMENT_PRIORITY as readonly string[]).includes(selStatus)
      ? selStatus
      : String(appt.payment_status ?? "");
  const effectivePaymentMode = selectedPay?.payment_mode ? String(selectedPay.payment_mode) : null;

  // Fail closed when collecting offline on an unpriced (null) service.
  if (
    collectionMethod !== "none" &&
    authoritativeFeePaise === null &&
    effectivePaymentStatus !== "paid"
  ) {
    return NextResponse.json(
      {
        ok: false,
        reason: "fee_not_configured",
        error: "No visit fee is configured for this service. Set a fee in Settings before recording payment, or choose Arrive Only.",
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  const plan = evaluateCollectArrivePlan({
    appointmentStatus: appt.status ? String(appt.status) : null,
    paymentStatus: effectivePaymentStatus,
    paymentMode: effectivePaymentMode,
    feePaise: authoritativeFeePaise,
    collectionMethod,
    actorRole: scope.roleInActiveOrg,
    isReceptionOrClinicStaff: scope.hasActiveStaffRoleInActiveOrg,
    isAssignedDoctor,
    isSoloDoctorOptIn,
  });

  if (!plan.allowed) {
    const statusCode =
      plan.reason === "invalid_actor" || plan.reason === "collection_not_permitted"
        ? 403
        : 409;
    return NextResponse.json(
      {
        ok: false,
        reason: plan.reason,
        error: plan.operatorMessage,
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: statusCode, headers: NO_STORE_HEADERS }
    );
  }

  const nowIso = new Date().toISOString();
  const prevMeta = (appt.metadata ?? {}) as Record<string, unknown>;
  let paymentRecorded = false;
  let arrivalUpdated = false;
  let paymentConflict = false;

  // 1. Offline fee receipt recorded strictly via CAS (status='confirmed' + no prior receipt).
  if (plan.shouldRecordOfflinePayment && plan.methodToRecord) {
    const nextMeta = {
      ...prevMeta,
      offline_receipt: {
        method: plan.methodToRecord,
        amount_paise: authoritativeFeePaise,
        utr_ref: plan.methodToRecord === "upi" && utrRaw ? utrRaw : null,
        collected_by_user_id: user.id,
        collected_at: nowIso,
      },
    };
    const { data: paidRow, error: payUpdErr } = await admin
      .from("appointments")
      .update({
        payment_status: "paid",
        metadata: nextMeta,
        updated_at: nowIso,
      })
      .eq("organization_id", orgId)
      .eq("id", appointmentId)
      .eq("status", "confirmed")
      .eq("payment_status", String(appt.payment_status ?? "not_required"))
      .is("metadata->>offline_receipt", null)
      .select("id")
      .maybeSingle();

    if (payUpdErr) {
      console.error("[collect-arrive] offline payment update failed:", payUpdErr.message);
      return NextResponse.json(
        {
          ok: false,
          error: "Could not record offline fee payment. Arrival was not updated.",
          arrivalUpdated: false,
          paymentRecorded: false,
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    if (!paidRow?.id) {
      paymentConflict = true;
    } else {
      paymentRecorded = true;
    }
  }

  // 2. Arrival transition runs independently so each outcome is truthfully reported.
  if (plan.shouldMarkArrived && !paymentConflict) {
    const { data: arrRow, error: arrUpdErr } = await admin
      .from("appointments")
      .update({
        status: "arrived",
        updated_at: nowIso,
      })
      .eq("organization_id", orgId)
      .eq("id", appointmentId)
      .eq("status", "confirmed")
      .select("id")
      .maybeSingle();

    if (arrUpdErr) {
      console.error("[collect-arrive] arrival update failed:", arrUpdErr.message);
      if (paymentRecorded) {
        await writeAudit(
          {
            entity_type: "appointment",
            entity_id: appointmentId,
            reason: plan.reason,
            method: plan.methodToRecord,
            amount_paise: authoritativeFeePaise,
            arrivalUpdated: false,
            paymentRecorded: true,
            partialError: "arrival_update_failed",
          },
          "appointment.collect_arrive.partial"
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: paymentRecorded
            ? "Offline fee was recorded, but marking arrived failed. Refresh and tap Mark Arrived."
            : "Could not mark patient arrived. Please try again.",
          arrivalUpdated: false,
          paymentRecorded,
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    arrivalUpdated = Boolean(arrRow?.id);
  }

  if (paymentConflict) {
    return NextResponse.json(
      {
        ok: false,
        reason: "payment_already_recorded_or_changed",
        error: "Appointment or payment state changed concurrently. Refresh before retrying so the patient is not charged twice.",
        arrivalUpdated: false,
        paymentRecorded: false,
      },
      { status: 409, headers: NO_STORE_HEADERS }
    );
  }

  await writeAudit({
    entity_type: "appointment",
    entity_id: appointmentId,
    reason: plan.reason,
    method: plan.methodToRecord,
    amount_paise: paymentRecorded ? authoritativeFeePaise : null,
    arrivalUpdated,
    paymentRecorded,
  });

  return NextResponse.json(
    {
      ok: true,
      reason: plan.reason,
      arrivalUpdated,
      paymentRecorded,
      method: plan.methodToRecord,
      amountPaise: paymentRecorded ? authoritativeFeePaise : null,
      message:
        paymentRecorded && arrivalUpdated
          ? `Recorded ${plan.methodToRecord?.toUpperCase()} fee and marked patient arrived.`
          : paymentRecorded && !arrivalUpdated
            ? `Recorded ${plan.methodToRecord?.toUpperCase()} fee. Appointment was already updated; refresh queue.`
            : arrivalUpdated
              ? "Marked patient arrived."
              : "Appointment status was already updated; refresh queue.",
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
