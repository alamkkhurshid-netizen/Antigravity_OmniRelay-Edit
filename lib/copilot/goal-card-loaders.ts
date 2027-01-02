import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeLast10 } from "@/lib/agents/contact-guard";
import {
  computeBroadcastPreview,
  computeDoctorLeavePreview,
  isValidIstDateKey,
  matchDoctorForPreview,
  type BroadcastCampaignType,
  type BroadcastChannelChoice,
  type BroadcastPreviewResult,
  type BroadcastSegment,
  type DoctorLeavePreviewResult,
  type DoctorLite,
  type LeaveChannelChoice,
  type LeaveShift,
  type LocationLite,
  type RawBroadcastPatient,
  type RawLeaveAppointment,
  type RawOptOutRow,
} from "@/lib/copilot/goal-card-previews";

const PAGE_SIZE = 1000;
const MAX_OPT_OUT_ROWS = 10000;
const MAX_PATIENT_ROWS = 10000;
const MAX_APPOINTMENT_ROWS = 2000;
const MAX_RECENT_APPT_ROWS = 15000;

async function fetchAllOptOutsFailClosed(
  admin: SupabaseClient,
  organizationId: string
): Promise<{ rows: RawOptOutRow[]; failed: boolean; reason?: string }> {
  const rows: RawOptOutRow[] = [];
  for (let from = 0; from < MAX_OPT_OUT_ROWS; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error, count } = await admin
      .from("communication_opt_outs")
      .select("address, channel, scope", { count: "exact" })
      .eq("organization_id", organizationId)
      .in("channel", ["whatsapp", "voice", "all"])
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { rows: [], failed: true, reason: "Opt-out suppression list could not be loaded." };
    }
    const batch = (data ?? []) as RawOptOutRow[];
    rows.push(...batch);
    if (typeof count === "number") {
      if (count > MAX_OPT_OUT_ROWS) {
        return { rows: [], failed: true, reason: "Opt-out list exceeds safe preview cap." };
      }
      if (rows.length >= count) {
        return { rows, failed: false };
      }
    } else if (batch.length < PAGE_SIZE) {
      return { rows, failed: false };
    }
  }
  return { rows: [], failed: true, reason: "Opt-out list exceeded safe pagination limit." };
}

async function fetchAllPatientsFailClosed(
  admin: SupabaseClient,
  organizationId: string
): Promise<{ rows: RawBroadcastPatient[]; failed: boolean; reason?: string }> {
  const rows: RawBroadcastPatient[] = [];
  for (let from = 0; from < MAX_PATIENT_ROWS; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error, count } = await admin
      .from("patient_profiles")
      .select(
        "id, phone, health_concern, care_communications_consent, marketing_consent, last_seen_at",
        { count: "exact" }
      )
      .eq("organization_id", organizationId)
      .order("id", { ascending: true })
      .range(from, to);

    if (error) {
      return { rows: [], failed: true, reason: "Patient audience could not be loaded." };
    }
    const batch = (data ?? []) as RawBroadcastPatient[];
    rows.push(...batch);
    if (typeof count === "number") {
      if (count > MAX_PATIENT_ROWS) {
        return { rows: [], failed: true, reason: "Patient list exceeds safe preview cap (10,000)." };
      }
      if (rows.length >= count) {
        return { rows, failed: false };
      }
    } else if (batch.length < PAGE_SIZE) {
      return { rows, failed: false };
    }
  }
  return { rows: [], failed: true, reason: "Patient list exceeded safe pagination limit." };
}

async function fetchRecentAppointmentPatientIds(
  admin: SupabaseClient,
  organizationId: string,
  ninetyDaysAgoIso: string
): Promise<{ ids: Set<string>; failed: boolean }> {
  const ids = new Set<string>();
  for (let from = 0; from < MAX_RECENT_APPT_ROWS; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error, count } = await admin
      .from("appointments")
      .select("patient_id", { count: "exact" })
      .eq("organization_id", organizationId)
      .gte("starts_at", ninetyDaysAgoIso)
      .order("id", { ascending: true })
      .range(from, to);

    if (error) return { ids: new Set(), failed: true };
    const batch = (data ?? []) as Array<{ patient_id?: string | null }>;
    for (const row of batch) {
      if (row.patient_id) ids.add(String(row.patient_id));
    }
    if (typeof count === "number") {
      if (count > MAX_RECENT_APPT_ROWS) {
        return { ids: new Set(), failed: true };
      }
      if (from + batch.length >= count) {
        return { ids, failed: false };
      }
    } else if (batch.length < PAGE_SIZE) {
      return { ids, failed: false };
    }
  }
  return { ids: new Set(), failed: true };
}

async function fetchCarePassOptOutPhones(
  admin: SupabaseClient,
  patients: RawBroadcastPatient[]
): Promise<{ phones: Set<string>; failed: boolean }> {
  const variants = Array.from(
    new Set(
      patients.flatMap((p) => {
        const d10 = normalizeLast10(p.phone);
        return d10 ? [d10, `91${d10}`, `+91${d10}`] : [];
      })
    )
  );
  const phones = new Set<string>();
  for (let i = 0; i < variants.length; i += 200) {
    const chunk = variants.slice(i, i + 200);
    const { data, error } = await admin
      .from("patient_accounts")
      .select("phone_e164, clinic_broadcast_opt_in")
      .in("phone_e164", chunk);
    if (error) {
      return { phones: new Set(), failed: true };
    }
    for (const acc of data ?? []) {
      if ((acc as { clinic_broadcast_opt_in?: boolean | null }).clinic_broadcast_opt_in === false) {
        const d10 = normalizeLast10((acc as { phone_e164?: string | null }).phone_e164);
        if (d10) phones.add(d10);
      }
    }
  }
  return { phones, failed: false };
}

/**
 * Read-only DB loader for P1 Doctor Leave Goal Card preview.
 * Performs zero writes. Resolves visiting-doctor link FIRST, scopes SQL by resource_id,
 * and fails closed on opt-out, metadata, or truncation errors.
 */
export async function fetchDoctorLeavePreview(params: {
  admin: SupabaseClient;
  organizationId: string;
  isAdminOrOwner: boolean;
  isVisitingDoctorOnly: boolean;
  doctorProfileId: string | null;
  dateIst?: string | null;
  shift?: LeaveShift;
  channelChoice?: LeaveChannelChoice;
  doctorQuery?: string | null;
  locationId?: string | null;
}): Promise<DoctorLeavePreviewResult> {
  const partialErrors: string[] = [];

  // Resolve visiting doctor link BEFORE reading org doctors, branches, or template metadata
  let scopedResourceId: string | null = null;
  if (params.isVisitingDoctorOnly) {
    if (!params.doctorProfileId) {
      return computeDoctorLeavePreview({
        dateIst: params.dateIst,
        shift: params.shift,
        channelChoice: params.channelChoice,
        doctorQuery: null,
        locationId: null,
        doctors: [],
        locations: [],
        appointments: [],
        optOuts: [],
        walletBalancePaise: null,
        walletThresholdPaise: 50000,
        hasEmergencyTemplate: null,
        errorOverrideMessage: "Visiting doctor profile is missing. Cannot preview leave.",
      });
    }
    const { data: linkRow, error: linkErr } = await params.admin
      .from("doctor_clinic_links")
      .select("resource_id")
      .eq("organization_id", params.organizationId)
      .eq("doctor_id", params.doctorProfileId)
      .eq("status", "active")
      .maybeSingle();

    if (linkErr) {
      return computeDoctorLeavePreview({
        dateIst: params.dateIst,
        shift: params.shift,
        channelChoice: params.channelChoice,
        doctorQuery: null,
        locationId: null,
        doctors: [],
        locations: [],
        appointments: [],
        optOuts: [],
        walletBalancePaise: null,
        walletThresholdPaise: 50000,
        hasEmergencyTemplate: null,
        errorOverrideMessage: "Could not verify visiting doctor chamber link. Please retry.",
      });
    }
    if (!linkRow?.resource_id) {
      return computeDoctorLeavePreview({
        dateIst: params.dateIst,
        shift: params.shift,
        channelChoice: params.channelChoice,
        doctorQuery: null,
        locationId: null,
        doctors: [],
        locations: [],
        appointments: [],
        optOuts: [],
        walletBalancePaise: null,
        walletThresholdPaise: 50000,
        hasEmergencyTemplate: null,
        errorOverrideMessage: "Visiting doctor chamber link is not active in this clinic.",
      });
    }
    scopedResourceId = String(linkRow.resource_id);
  }

  const [docsRes, locsRes, tplRes, walletRes] = await Promise.all([
    params.admin
      .from("booking_resources")
      .select("id, name, active")
      .eq("organization_id", params.organizationId)
      .eq("active", true)
      .order("name", { ascending: true })
      .limit(200),
    params.admin
      .from("business_locations")
      .select("id, name, active")
      .eq("organization_id", params.organizationId)
      .eq("active", true)
      .order("name", { ascending: true })
      .limit(200),
    params.admin
      .from("channel_message_templates")
      .select("id")
      .eq("organization_id", params.organizationId)
      .eq("channel", "whatsapp")
      .eq("event_type", "emergency_notice")
      .eq("status", "approved")
      .limit(1)
      .maybeSingle(),
    params.isAdminOrOwner
      ? params.admin
          .schema("billing")
          .from("tenant_wallets")
          .select("balance_paise, warning_threshold_paise")
          .eq("organization_id", params.organizationId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (tplRes.error) partialErrors.push("Could not verify emergency WhatsApp template.");
  if (params.isAdminOrOwner && walletRes.error) partialErrors.push("Wallet balance unavailable.");

  const allDoctors: DoctorLite[] = (docsRes.data ?? []).map((d) => ({
    id: String(d.id),
    name: String(d.name || "Doctor"),
  }));
  const locations: LocationLite[] = (locsRes.data ?? []).map((l) => ({
    id: String(l.id),
    name: String(l.name || "Branch"),
  }));
  const doctors = params.isVisitingDoctorOnly
    ? allDoctors.filter((d) => d.id === scopedResourceId)
    : allDoctors;

  const walletBalancePaise =
    params.isAdminOrOwner && !walletRes.error && walletRes.data
      ? Number(walletRes.data.balance_paise ?? 0)
      : null;
  const walletThresholdPaise =
    params.isAdminOrOwner && !walletRes.error && walletRes.data
      ? Number(walletRes.data.warning_threshold_paise ?? 50000)
      : 50000;

  if (docsRes.error || locsRes.error || !isValidIstDateKey(params.dateIst)) {
    return computeDoctorLeavePreview({
      dateIst: params.dateIst,
      shift: params.shift,
      channelChoice: params.channelChoice,
      doctorQuery: params.isVisitingDoctorOnly ? scopedResourceId : params.doctorQuery,
      locationId: params.locationId,
      doctors,
      locations,
      appointments: [],
      optOuts: [],
      walletBalancePaise,
      walletThresholdPaise,
      hasEmergencyTemplate: tplRes.error ? null : Boolean(tplRes.data?.id),
      partialErrors,
      doctorsReadFailed: Boolean(docsRes.error),
      locationsReadFailed: Boolean(locsRes.error),
    });
  }

  // Validate branch ownership before querying appointments
  if (params.locationId && !locations.some((l) => l.id === params.locationId)) {
    return computeDoctorLeavePreview({
      dateIst: params.dateIst,
      shift: params.shift,
      channelChoice: params.channelChoice,
      doctorQuery: params.isVisitingDoctorOnly ? scopedResourceId : params.doctorQuery,
      locationId: params.locationId,
      doctors,
      locations,
      appointments: [],
      optOuts: [],
      walletBalancePaise,
      walletThresholdPaise,
      hasEmergencyTemplate: tplRes.error ? null : Boolean(tplRes.data?.id),
      partialErrors,
    });
  }

  // Resolve target doctor BEFORE scanning appointments so SQL filters strictly by resource_id
  const preMatch = matchDoctorForPreview(
    doctors,
    params.isVisitingDoctorOnly ? scopedResourceId : params.doctorQuery
  );
  if (!preMatch.matched) {
    return computeDoctorLeavePreview({
      dateIst: params.dateIst,
      shift: params.shift,
      channelChoice: params.channelChoice,
      doctorQuery: params.isVisitingDoctorOnly ? scopedResourceId : params.doctorQuery,
      locationId: params.locationId,
      doctors,
      locations,
      appointments: [],
      optOuts: [],
      walletBalancePaise,
      walletThresholdPaise,
      hasEmergencyTemplate: tplRes.error ? null : Boolean(tplRes.data?.id),
      partialErrors,
    });
  }

  const startIso = new Date(`${params.dateIst.trim()}T00:00:00+05:30`).toISOString();
  const endIso = new Date(`${params.dateIst.trim()}T23:59:59.999+05:30`).toISOString();

  const [apptRes, optRes] = await Promise.all([
    params.admin
      .from("appointments")
      .select(
        "id, patient_id, resource_id, location_id, customer_phone, starts_at, status, payment_status, care_communications_consent, payment:booking_payments(payment_mode, status)",
        { count: "exact" }
      )
      .eq("organization_id", params.organizationId)
      .eq("resource_id", preMatch.matched.id)
      .gte("starts_at", startIso)
      .lte("starts_at", endIso)
      .limit(MAX_APPOINTMENT_ROWS),
    fetchAllOptOutsFailClosed(params.admin, params.organizationId),
  ]);

  const apptTruncated =
    !apptRes.error &&
    (typeof apptRes.count === "number"
      ? apptRes.count > (apptRes.data?.length ?? 0)
      : (apptRes.data?.length ?? 0) >= MAX_APPOINTMENT_ROWS);
  if (apptTruncated) {
    partialErrors.push("Doctor appointments exceeded the safe preview cap (2,000). Narrow the scope.");
  }
  if (optRes.failed && optRes.reason) {
    partialErrors.push(optRes.reason);
  }

  return computeDoctorLeavePreview({
    dateIst: params.dateIst,
    shift: params.shift,
    channelChoice: params.channelChoice,
    doctorQuery: preMatch.matched.id,
    locationId: params.locationId,
    doctors,
    locations,
    appointments: (apptRes.data ?? []) as RawLeaveAppointment[],
    optOuts: optRes.rows,
    walletBalancePaise,
    walletThresholdPaise,
    hasEmergencyTemplate: tplRes.error ? null : Boolean(tplRes.data?.id),
    partialErrors,
    appointmentsReadFailed: Boolean(apptRes.error) || apptTruncated,
    optOutsReadFailed: optRes.failed,
  });
}

/**
 * Read-only DB loader for the 5-Step Broadcast preview.
 * Owner/Admin only. Zero writes, zero sends. Matches /app/campaigns suppression parity.
 */
export async function fetchBroadcastPreview(params: {
  admin: SupabaseClient;
  organizationId: string;
  campaignType?: BroadcastCampaignType;
  segment?: BroadcastSegment;
  keyword?: string;
  channelChoice?: BroadcastChannelChoice;
  messageNote?: string;
}): Promise<BroadcastPreviewResult> {
  const partialErrors: string[] = [];
  const campaignType: BroadcastCampaignType = params.campaignType === "marketing" ? "marketing" : "care";
  const segment: BroadcastSegment =
    params.segment === "dormant" || params.segment === "health" ? params.segment : "all";
  const eventType = campaignType === "marketing" ? "marketing_campaign" : "care_campaign";
  const ninetyDaysAgoIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const [patientsRes, optRes, tplRes, recentApptRes] = await Promise.all([
    fetchAllPatientsFailClosed(params.admin, params.organizationId),
    fetchAllOptOutsFailClosed(params.admin, params.organizationId),
    params.admin
      .from("channel_message_templates")
      .select("id")
      .eq("organization_id", params.organizationId)
      .eq("channel", "whatsapp")
      .eq("event_type", eventType)
      .eq("status", "approved")
      .limit(1)
      .maybeSingle(),
    segment === "dormant"
      ? fetchRecentAppointmentPatientIds(params.admin, params.organizationId, ninetyDaysAgoIso)
      : Promise.resolve(null),
  ]);

  if (patientsRes.failed && patientsRes.reason) partialErrors.push(patientsRes.reason);
  if (optRes.failed && optRes.reason) partialErrors.push(optRes.reason);
  if (tplRes.error) partialErrors.push("Could not verify approved WhatsApp template.");
  if (recentApptRes?.failed) partialErrors.push("Recent appointment history unavailable for dormant filter.");

  let carePassOptOutPhones: Set<string> | null = null;
  let carePassReadFailed = false;
  if (!patientsRes.failed && !optRes.failed && patientsRes.rows.length > 0) {
    const careRes = await fetchCarePassOptOutPhones(params.admin, patientsRes.rows);
    carePassOptOutPhones = careRes.phones;
    carePassReadFailed = careRes.failed;
    if (carePassReadFailed) {
      partialErrors.push("Care Pass broadcast opt-in state unavailable.");
    }
  }

  return computeBroadcastPreview({
    campaignType,
    segment,
    keyword: params.keyword,
    channelChoice: params.channelChoice,
    messageNote: params.messageNote,
    patients: patientsRes.rows,
    optOuts: optRes.rows,
    recentAppointmentPatientIds: recentApptRes && !recentApptRes.failed ? recentApptRes.ids : null,
    carePassOptOutPhones,
    hasApprovedTemplate: tplRes.error ? null : Boolean(tplRes.data?.id),
    partialErrors,
    patientsReadFailed: patientsRes.failed || Boolean(recentApptRes?.failed),
    optOutsReadFailed: optRes.failed,
    carePassReadFailed,
  });
}
