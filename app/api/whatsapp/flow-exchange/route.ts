import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  decryptFlowRequest,
  encryptFlowResponse,
  getOrCreatePlatformFlowKeys,
  verifyFlowToken,
  verifyMetaFlowSignature,
} from "@/lib/whatsapp/flows";
import {
  createExpressBookingPaymentLink,
  dispatchWhatsAppMessageForOrg,
} from "@/lib/billing/booking-payment-link";

type SnapshotBranch = {
  id: string;
  name: string;
  address?: Record<string, string> | null;
  google_maps_url?: string | null;
};

type SnapshotDept = {
  id: string;
  name: string;
};

type SnapshotDoctor = {
  resource_id: string;
  doctor_name: string;
  qualifications?: string | null;
  specialization?: string | null;
  location_id: string;
  location_name?: string | null;
  service_id: string;
  service_name?: string | null;
  fee_paise: number;
  effective_fee_paise: number;
  is_followup?: boolean;
  deposit_paise?: number;
  payment_mode: "PAY_ONLINE" | "PAY_AT_CLINIC" | "HYBRID";
  allowed_payment_modes?: string[];
  next_slot_starts_at: string;
  next_slot_label: string;
};

type SnapshotResponse = {
  ok: boolean;
  organization_id: string;
  clinic_name: string;
  express_lead_minutes: number;
  token_mode_enabled: boolean;
  patient?: { id: string; full_name?: string | null; age?: number | null } | null;
  branches: SnapshotBranch[];
  departments: SnapshotDept[];
  doctors: SnapshotDoctor[];
};

function formatInr(paise: number): string {
  const rs = Math.round((Number(paise || 0) / 100) * 100) / 100;
  return `₹${rs}`;
}

function formatFullSlot(iso: string, timeZone = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(new Date(iso));
}

function branchAddrSummary(addr?: Record<string, string> | null): string {
  if (!addr || typeof addr !== "object") return "";
  return [addr.line1, addr.city].filter(Boolean).join(", ");
}

function encodeDoctorKey(doc: SnapshotDoctor): string {
  return `${doc.resource_id}::${doc.location_id}::${doc.service_id}::${doc.next_slot_starts_at}`;
}

function parseDoctorKey(key: string): {
  resourceId: string;
  locationId: string;
  serviceId: string;
  startsAt: string;
} | null {
  const parts = String(key || "").split("::");
  if (parts.length < 4) return null;
  return {
    resourceId: parts[0],
    locationId: parts[1],
    serviceId: parts[2],
    startsAt: parts.slice(3).join("::"),
  };
}

async function resolveSessionClaims(
  admin: ReturnType<typeof createAdminClient>,
  flowToken: string
): Promise<{
  orgId: string;
  phone: string;
  conversationId?: string;
  branchId?: string;
  departmentId?: string;
} | null> {
  const signed = verifyFlowToken(flowToken);
  if (signed) return signed;

  const { data: session } = await admin
    .from("whatsapp_booking_sessions")
    .select("organization_id, conversation_id, contact_address, context, expires_at")
    .filter("context->>flow_token", "eq", flowToken)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session?.organization_id) return null;
  const ctx = (session.context || {}) as Record<string, unknown>;
  return {
    orgId: session.organization_id,
    phone: session.contact_address,
    conversationId: session.conversation_id,
    branchId: typeof ctx.flow_branch_id === "string" ? ctx.flow_branch_id : undefined,
    departmentId: typeof ctx.flow_department_id === "string" ? ctx.flow_department_id : undefined,
  };
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-hub-signature-256");

    if (!verifyMetaFlowSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 432 });
    }

    const encryptedEnvelope = JSON.parse(rawBody) as {
      encrypted_aes_key?: string;
      encrypted_flow_data?: string;
      initial_vector?: string;
    };

    if (
      !encryptedEnvelope.encrypted_aes_key ||
      !encryptedEnvelope.encrypted_flow_data ||
      !encryptedEnvelope.initial_vector
    ) {
      return NextResponse.json({ error: "Malformed encrypted payload" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { privateKeyPem } = await getOrCreatePlatformFlowKeys(admin);

    let decrypted: Record<string, unknown>;
    let aesKey: Buffer;
    let iv: Buffer;
    try {
      const out = decryptFlowRequest(
        {
          encrypted_aes_key: encryptedEnvelope.encrypted_aes_key,
          encrypted_flow_data: encryptedEnvelope.encrypted_flow_data,
          initial_vector: encryptedEnvelope.initial_vector,
        },
        privateKeyPem
      );
      decrypted = out.decryptedBody;
      aesKey = out.aesKeyBuffer;
      iv = out.initialVectorBuffer;
    } catch {
      // Meta expects HTTP 421 if encryption key validation fails so it refreshes public key
      return NextResponse.json({ error: "Decryption failed" }, { status: 421 });
    }

    const action = String(decrypted.action || "").toLowerCase();
    const flowToken = String(decrypted.flow_token || "");
    const data = (decrypted.data || {}) as Record<string, unknown>;

    // 1. Meta Health Check Ping
    if (action === "ping") {
      const enc = encryptFlowResponse({ data: { status: "active" } }, aesKey, iv);
      return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    const claims = await resolveSessionClaims(admin, flowToken);
    if (!claims) {
      const errEnc = encryptFlowResponse(
        {
          screen: "SELECT_DOCTOR",
          data: {
            error_message: "Your booking session expired. Reply MENU in WhatsApp to restart.",
          },
        },
        aesKey,
        iv
      );
      return new NextResponse(errEnc, { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    // Helper: Build Screen 1 (SELECT_DOCTOR) data payload
    const buildSelectScreenData = async (branchId?: string, departmentId?: string) => {
      const { data: snapRaw } = await admin.rpc("express_booking_snapshot", {
        p_organization_id: claims.orgId,
        p_branch_id: branchId || null,
        p_department_id: departmentId || null,
        p_patient_phone: claims.phone,
      });
      const snap = snapRaw as SnapshotResponse;
      const branches = snap?.branches || [];
      const departments = snap?.departments || [];
      const chosenDeptId = departmentId || departments[0]?.id || "";
      const chosenBranchId = branchId || branches[0]?.id || "";

      let doctors = snap?.doctors || [];
      if (chosenDeptId && !departmentId) {
        const { data: deptSnapRaw } = await admin.rpc("express_booking_snapshot", {
          p_organization_id: claims.orgId,
          p_branch_id: chosenBranchId || null,
          p_department_id: chosenDeptId,
          p_patient_phone: claims.phone,
        });
        doctors = ((deptSnapRaw as SnapshotResponse)?.doctors || []) as SnapshotDoctor[];
      }

      const doctorOptions = doctors.slice(0, 20).map((doc) => {
        const qual = doc.qualifications || doc.specialization || "Specialist";
        const feeText = doc.effective_fee_paise > 0 ? formatInr(doc.effective_fee_paise) : "Consult";
        const followTag = doc.is_followup ? " (Follow-up)" : "";
        return {
          id: encodeDoctorKey(doc),
          title: String(doc.doctor_name).replace(/^dr\.?\s*/i, "Dr. ").slice(0, 30),
          description: `${qual} • ${feeText}${followTag} • ${doc.next_slot_label}`.slice(0, 72),
        };
      });

      const branchOptions = branches.slice(0, 20).map((b) => ({
        id: b.id,
        title: b.name.slice(0, 30),
        description: branchAddrSummary(b.address).slice(0, 72) || "Clinic Branch",
      }));

      const deptOptions = departments.slice(0, 50).map((d) => ({
        id: d.id,
        title: d.name.slice(0, 30),
      }));

      return {
        snap,
        payload: {
          branches: branchOptions.length ? branchOptions : [{ id: "default", title: snap?.clinic_name || "Main Clinic", description: "" }],
          departments: deptOptions.length ? deptOptions : [{ id: "default", title: "General Consultation" }],
          doctors: doctorOptions.length
            ? doctorOptions
            : [{ id: "none", title: "No live slots right now", description: "Try another speciality or branch" }],
          show_branches: branches.length > 1,
          selected_branch_id: chosenBranchId || "default",
          selected_department_id: chosenDeptId || "default",
          selected_doctor_key: doctorOptions[0]?.id || "none",
          helper_note:
            doctorOptions.length > 0
              ? `Next slots require ≥${snap?.express_lead_minutes ?? 30} min notice. Doctors on leave are hidden.`
              : "No open slots in this speciality right now — choose another speciality above.",
        },
      };
    };

    const flowSubAction = String(data.action || "").toUpperCase();

    // 2. INIT or FILTER on Screen 1
    if (action === "init" || (action === "data_exchange" && flowSubAction === "FILTER")) {
      const reqBranchId =
        typeof data.branch_id === "string" && data.branch_id !== "default"
          ? data.branch_id
          : claims.branchId;
      const reqDeptId =
        typeof data.department_id === "string" && data.department_id !== "default"
          ? data.department_id
          : claims.departmentId;

      const { payload: screenData } = await buildSelectScreenData(reqBranchId, reqDeptId);
      const enc = encryptFlowResponse({ screen: "SELECT_DOCTOR", data: screenData }, aesKey, iv);
      return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    // 3. PREVIEW Screen 1 -> Screen 2 (CONFIRM_DETAILS)
    if (action === "data_exchange" && flowSubAction === "PREVIEW") {
      const reqBranchId = typeof data.branch_id === "string" && data.branch_id !== "default" ? data.branch_id : claims.branchId;
      const reqDeptId = typeof data.department_id === "string" && data.department_id !== "default" ? data.department_id : claims.departmentId;
      const docKey = String(data.doctor_key || "");
      const parsed = parseDoctorKey(docKey);

      if (!parsed || docKey === "none") {
        const { payload: screenData } = await buildSelectScreenData(reqBranchId, reqDeptId);
        const enc = encryptFlowResponse(
          {
            screen: "SELECT_DOCTOR",
            data: { ...screenData, error_message: "Please select an available doctor with an open slot." },
          },
          aesKey,
          iv
        );
        return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
      }

      const { snap } = await buildSelectScreenData(reqBranchId, reqDeptId);
      const matchedDoc = snap.doctors.find((d) => d.resource_id === parsed.resourceId);
      if (!matchedDoc) {
        const { payload: screenData } = await buildSelectScreenData(reqBranchId, reqDeptId);
        const enc = encryptFlowResponse(
          {
            screen: "SELECT_DOCTOR",
            data: { ...screenData, error_message: "That slot was just taken. Please pick a refreshed doctor slot." },
          },
          aesKey,
          iv
        );
        return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
      }

      const cleanDoc = String(matchedDoc.doctor_name).replace(/^dr\.?\s*/i, "Dr. ");
      const feeText = matchedDoc.effective_fee_paise > 0 ? formatInr(matchedDoc.effective_fee_paise) : "Confirmed at Clinic";
      const followText = matchedDoc.is_followup ? " (Follow-up rate applied)" : "";
      const tokenText = snap.token_mode_enabled ? "\nOPD Token # will be assigned on confirmation." : "";
      const showHybrid = matchedDoc.payment_mode === "HYBRID";
      const defaultPayChoice =
        matchedDoc.payment_mode === "PAY_ONLINE" ? "full_online" : "pay_at_location";

      const paymentNote =
        matchedDoc.payment_mode === "PAY_ONLINE"
          ? `Online checkout link (${feeText}) will be sent immediately after confirmation.`
          : matchedDoc.payment_mode === "HYBRID"
            ? "Choose Pay Online Now to lock via instant payment, or Pay at Clinic desk."
            : `${feeText} payable at clinic desk upon arrival.`;

      const enc = encryptFlowResponse(
        {
          screen: "CONFIRM_DETAILS",
          data: {
            branch_id: reqBranchId || "default",
            doctor_key: encodeDoctorKey(matchedDoc),
            doctor_summary: `${cleanDoc}${matchedDoc.qualifications ? ` · ${matchedDoc.qualifications}` : ""}`,
            slot_preview: `Slot: ${matchedDoc.next_slot_label}\nFee: ${feeText}${followText}${tokenText}`,
            patient_name_default: snap.patient?.full_name || "",
            patient_age_default: snap.patient?.age ? String(snap.patient.age) : "",
            patient_type_default: "self",
            show_payment_choice: showHybrid,
            payment_choice_default: defaultPayChoice,
            payment_note: paymentNote,
            patient_types: [
              { id: "self", title: snap.patient?.full_name ? `Self (${snap.patient.full_name})` : "Self" },
              { id: "other", title: "Family / Dependant" },
            ],
            payment_choices: [
              { id: "full_online", title: `Pay Online Now (${feeText})` },
              { id: "pay_at_location", title: `Pay at Clinic (${feeText})` },
            ],
          },
        },
        aesKey,
        iv
      );
      return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    // 4. BOOK Screen 2 submission (`book_express_slot` atomic lock)
    if (action === "data_exchange" && flowSubAction === "BOOK") {
      const parsed = parseDoctorKey(String(data.doctor_key || ""));
      if (!parsed) {
        return NextResponse.json({ error: "Invalid doctor selection" }, { status: 400 });
      }

      const branchId = typeof data.branch_id === "string" && data.branch_id !== "default" ? data.branch_id : claims.branchId || null;
      const patientName = String(data.patient_name || "").trim();
      const patientAgeNum = Number(data.patient_age);
      const patientAge = Number.isFinite(patientAgeNum) && patientAgeNum >= 0 && patientAgeNum <= 120 ? Math.round(patientAgeNum) : null;
      const patientType = String(data.patient_type || "self").toLowerCase() === "self" ? "self" : "other";
      const paymentChoice = String(data.payment_choice || "pay_at_location");

      const { data: bookRaw, error: bookErr } = await admin.rpc("book_express_slot", {
        p_organization_id: claims.orgId,
        p_branch_id: branchId,
        p_resource_id: parsed.resourceId,
        p_location_id: parsed.locationId,
        p_service_id: parsed.serviceId,
        p_starts_at: parsed.startsAt,
        p_customer_name: patientName,
        p_customer_phone: claims.phone,
        p_customer_age: patientAge,
        p_patient_relationship: patientType,
        p_payment_mode: paymentChoice,
        p_conversation_id: claims.conversationId || null,
        p_allow_fall_forward: true,
        p_source: "whatsapp",
      });

      const booked = (bookRaw || {}) as Record<string, any>;
      if (bookErr || !booked.ok) {
        const enc = encryptFlowResponse(
          {
            screen: "CONFIRM_DETAILS",
            data: {
              error_message: booked?.message || bookErr?.message || "Could not reserve slot. Please try again.",
            },
          },
          aesKey,
          iv
        );
        return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
      }

      const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
      const docLabel = String(booked.doctor_name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
      const timeLabel = formatFullSlot(String(booked.starts_at), String(booked.timezone || "Asia/Kolkata"));
      const branchLine = booked.branch_name ? `\nBranch: ${booked.branch_name}` : "";
      const chamberLine = booked.chamber_name && booked.chamber_name !== booked.branch_name ? `\nChamber: ${booked.chamber_name}` : "";
      const addrLine = booked.branch_address ? `\nAddress: ${booked.branch_address}` : "";
      const mapsLine = booked.google_maps_url ? `\nGoogle Location: ${booked.google_maps_url}` : "";
      const careLine = booked.care_pass_token ? `\n\nView Booking & Care Pass: ${siteOrigin}/patient?token=${booked.care_pass_token}` : "";
      const tokenLine = booked.token_number ? `\nOPD Token: #${booked.token_number}` : "";
      const fallFwdNote = booked.fell_forward ? "\n_(Earlier slot was just taken — assigned the very next available slot automatically.)_" : "";

      if (booked.status === "payment_pending") {
        const linkRes = await createExpressBookingPaymentLink(admin, {
          organizationId: claims.orgId,
          bookingReference: String(booked.booking_reference),
          manageToken: String(booked.manage_token),
          amountPaise: Number(booked.amount_paise || 0),
          customerName: patientName,
          customerPhone: claims.phone,
          doctorName: docLabel,
          paymentMode: String(booked.payment_mode || "full_online"),
        });

        await dispatchWhatsAppMessageForOrg(admin, {
          organizationId: claims.orgId,
          recipientPhone: claims.phone,
          bodyText: `⏳ *Slot Reserved for 15 Mins* — ${patientName}\n${timeLabel}${tokenLine}\n${docLabel}${branchLine}${chamberLine}${addrLine}${mapsLine}\nRef: ${booked.booking_reference}\nAmount: ${formatInr(Number(booked.amount_paise || 0))}${fallFwdNote}\n\nTap below to complete secure payment:\n${linkRes.paymentUrl}\n\nConfirmation card & Care Pass will arrive automatically once paid.`,
          source: "whatsapp_flow_hold",
        });
      } else {
        await dispatchWhatsAppMessageForOrg(admin, {
          organizationId: claims.orgId,
          recipientPhone: claims.phone,
          bodyText: `✅ *Booking Confirmed* — ${patientName}\n${timeLabel}${tokenLine}\n${docLabel}${branchLine}${chamberLine}${addrLine}${mapsLine}\nBooking reference: ${booked.booking_reference}\nPayment: *PAY AT CLINIC* (${formatInr(Number(booked.fee_paise || 0))})${fallFwdNote}${careLine}\n\nPlease arrive 10 minutes early.`,
          buttons: [
            { id: "manage_bookings", title: "Change Time / Cancel" },
            { id: "main_menu", title: "Main Menu" },
          ],
          footer: "Reply MENU anytime",
          source: "whatsapp_flow_confirmed",
        });
      }

      const enc = encryptFlowResponse(
        {
          screen: "SUCCESS",
          data: {
            extension_message_response: {
              params: {
                booking_reference: String(booked.booking_reference || ""),
                status: String(booked.status || "confirmed"),
              },
            },
            booking_reference: String(booked.booking_reference || ""),
          },
        },
        aesKey,
        iv
      );
      return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
    }

    const enc = encryptFlowResponse({ data: { acknowledged: true } }, aesKey, iv);
    return new NextResponse(enc, { status: 200, headers: { "Content-Type": "text/plain" } });
  } catch (err) {
    console.error("[WhatsApp Flow Exchange] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
