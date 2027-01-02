import { NextResponse } from "next/server";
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
    admin
      .from("organizations")
      .select("extra")
      .eq("id", orgId)
      .maybeSingle(),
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

  // Resolve authoritative fee: coalesce(provider_location_services.price_paise, organization_services.price_paise).
  const serviceObj = Array.isArray(appt.service) ? appt.service[0] : appt.service;
  let authoritativeFeePaise: number | null =
    typeof (serviceObj as { price_paise?: unknown } | null)?.price_paise === "number"
      ? (serviceObj as { price_paise: number }).price_paise
      : null;

  if (appt.resource_id && appt.location_id && appt.service_id) {
    const { data: assignRow, error: assignErr } = await admin
      .from("provider_location_assignments")
      .select("id")
      .eq("organization_id", orgId)
      .eq("resource_id", appt.resource_id)
      .eq("location_id", appt.location_id)
      .limit(1)
      .maybeSingle();
    if (assignErr) {
      console.error("[collect-arrive] assignment price lookup failed:", assignErr.message);
      return NextResponse.json(
        { ok: false, error: "Unable to verify chamber fee configuration." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }
    if (assignRow?.id) {
      const { data: overrideRow, error: overrideErr } = await admin
        .from("provider_location_services")
        .select("price_paise")
        .eq("organization_id", orgId)
        .eq("assignment_id", assignRow.id)
        .eq("service_id", appt.service_id)
        .eq("active", true)
        .limit(1)
        .maybeSingle();
      if (overrideErr) {
        console.error("[collect-arrive] service override lookup failed:", overrideErr.message);
        return NextResponse.json(
          { ok: false, error: "Unable to verify chamber fee override." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      if (typeof overrideRow?.price_paise === "number") {
        authoritativeFeePaise = overrideRow.price_paise;
      }
    }
  }

  // Prioritize active/refund/deposit rows across ALL booking_payments (never mask older holds).
  const payments = (payRes.data ?? []) as Array<{
    payment_mode?: string | null;
    status?: string | null;
    amount_paise?: number | null;
  }>;
  let selectedPay: (typeof payments)[number] | null = null;
  for (const prio of PAYMENT_PRIORITY) {
    const hit = payments.find((p) => String(p.status ?? "").toLowerCase() === prio);
    if (hit) {
      selectedPay = hit;
      break;
    }
  }
  if (!selectedPay && payments.length > 0) {
    selectedPay = payments[0];
  }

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
