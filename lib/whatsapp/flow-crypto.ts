import crypto from "node:crypto";

export const EXPRESS_BOOKING_FLOW_NAME = "synthycon_express_booking_v2";

export interface FlowTokenClaims {
  orgId: string;
  phone: string;
  conversationId?: string;
  branchId?: string;
  departmentId?: string;
  exp: number;
}

function getFlowSigningSecret(): string {
  return (
    process.env.WHATSAPP_FLOW_TOKEN_SECRET ||
    process.env.META_APP_SECRET ||
    process.env.WHATSAPP_APP_SECRET ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "synthycon-flow-fallback-secret"
  );
}

export function signFlowToken(claims: Omit<FlowTokenClaims, "exp">, ttlSeconds = 3600): string {
  const payload: FlowTokenClaims = {
    ...claims,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getFlowSigningSecret()).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

export function verifyFlowToken(token: string): FlowTokenClaims | null {
  try {
    const [b64, sig] = String(token || "").split(".");
    if (!b64 || !sig) return null;
    const expected = crypto.createHmac("sha256", getFlowSigningSecret()).update(b64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as FlowTokenClaims;
    if (!parsed?.orgId || !parsed?.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyMetaFlowSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecretRaw = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || "";
  if (!appSecretRaw) {
    return process.env.NODE_ENV !== "production";
  }
  if (!signatureHeader) return false;
  const sigVal = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  const secrets = appSecretRaw.split("|").map((s) => s.trim()).filter(Boolean);
  for (const sec of secrets) {
    const expected = crypto.createHmac("sha256", sec).update(rawBody, "utf8").digest("hex").toLowerCase();
    const a = Buffer.from(sigVal);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

export function decryptFlowRequest(
  body: {
    encrypted_aes_key: string;
    encrypted_flow_data: string;
    initial_vector: string;
  },
  privateKeyPem: string
): {
  decryptedBody: Record<string, unknown>;
  aesKeyBuffer: Buffer;
  initialVectorBuffer: Buffer;
} {
  const encryptedAesKey = Buffer.from(body.encrypted_aes_key, "base64");
  const aesKeyBuffer = crypto.privateDecrypt(
    {
      key: crypto.createPrivateKey(privateKeyPem),
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    encryptedAesKey
  );

  const flowDataBuffer = Buffer.from(body.encrypted_flow_data, "base64");
  const initialVectorBuffer = Buffer.from(body.initial_vector, "base64");
  const TAG_LENGTH = 16;
  const encryptedBody = flowDataBuffer.subarray(0, -TAG_LENGTH);
  const authTag = flowDataBuffer.subarray(-TAG_LENGTH);

  const decipher = crypto.createDecipheriv("aes-128-gcm", aesKeyBuffer, initialVectorBuffer);
  decipher.setAuthTag(authTag);

  const decryptedUtf8 = Buffer.concat([decipher.update(encryptedBody), decipher.final()]).toString("utf8");
  return {
    decryptedBody: JSON.parse(decryptedUtf8) as Record<string, unknown>,
    aesKeyBuffer,
    initialVectorBuffer,
  };
}

export function encryptFlowResponse(
  responsePayload: Record<string, unknown>,
  aesKeyBuffer: Buffer,
  initialVectorBuffer: Buffer
): string {
  const flippedIv = Buffer.from(initialVectorBuffer.map((b) => ~b & 0xff));
  const cipher = crypto.createCipheriv("aes-128-gcm", aesKeyBuffer, flippedIv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(responsePayload), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return encrypted.toString("base64");
}

/**
 * Single Universal WhatsApp Flow JSON (v6.0) with Dynamic Auto-Collapse:
 * - Solo doctor clinics skip SELECT_DOCTOR entirely on INIT -> CONFIRM_DETAILS
 * - Polyclinics hide Branch selector (`show_branch = false`)
 * - 1-Speciality or Symptom-triaged chats hide Speciality selector (`show_speciality = false`)
 * - CONFIRM_DETAILS is terminal: closes seamlessly on SUBMIT_BOOKING into chat card
 */
export const EXPRESS_BOOKING_FLOW_DEFINITION = {
  version: "6.0",
  data_api_version: "3.0",
  routing_model: {
    SELECT_DOCTOR: ["CONFIRM_DETAILS"],
    CONFIRM_DETAILS: [],
  },
  screens: [
    {
      id: "SELECT_DOCTOR",
      title: "Express Booking",
      data: {
        show_branch: { type: "boolean", __example__: true },
        branches: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
            },
          },
          __example__: [{ id: "br_1", title: "Branch 1", description: "Kolkata" }],
        },
        selected_branch: { type: "string", __example__: "br_1" },

        show_date_selector: { type: "boolean", __example__: true },
        date_options: {
          type: "array",
          items: {
            type: "object",
            properties: { id: { type: "string" }, title: { type: "string" } },
          },
          __example__: [
            { id: "2026-12-28", title: "Today (28 Dec)" },
            { id: "2026-12-29", title: "Tomorrow (29 Dec)" },
          ],
        },
        selected_date: { type: "string", __example__: "2026-12-28" },

        show_speciality: { type: "boolean", __example__: true },
        specialities: {
          type: "array",
          items: {
            type: "object",
            properties: { id: { type: "string" }, title: { type: "string" } },
          },
          __example__: [{ id: "ent", title: "ENT" }],
        },
        selected_speciality: { type: "string", __example__: "ent" },

        show_doctors: { type: "boolean", __example__: true },
        doctors: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
            },
          },
          __example__: [
            { id: "doc_1", title: "Dr. Alam", description: "MD, DM • ₹1,000 • Today 4:20 PM" },
          ],
        },
        selected_doctor: { type: "string", __example__: "doc_1" },
        helper_note: { type: "string", __example__: "Only live available doctors & earliest slots are shown." },
        has_error: { type: "boolean", __example__: false },
        error_message: { type: "string", __example__: "" },
      },
      layout: {
        type: "SingleColumnLayout",
        children: [
          {
            type: "Form",
            name: "select_doctor_form",
            children: [
              { type: "TextBody", text: "${data.error_message}", visible: "${data.has_error}" },
              {
                type: "RadioButtonsGroup",
                name: "branch_id",
                label: "Select Branch",
                visible: "${data.show_branch}",
                required: "${data.show_branch}",
                "init-value": "${data.selected_branch}",
                "data-source": "${data.branches}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "FILTER_CHANGED",
                    branch_id: "${form.branch_id}",
                    fallback_branch_id: "${data.selected_branch}",
                    booking_date: "${form.booking_date}",
                    fallback_date: "${data.selected_date}",
                    speciality_id: "${form.speciality_id}",
                    fallback_speciality_id: "${data.selected_speciality}",
                  },
                },
              },
              {
                type: "Dropdown",
                name: "booking_date",
                label: "Visit Date (Today / Tomorrow / Week)",
                visible: "${data.show_date_selector}",
                required: "${data.show_date_selector}",
                "init-value": "${data.selected_date}",
                "data-source": "${data.date_options}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "FILTER_CHANGED",
                    branch_id: "${form.branch_id}",
                    fallback_branch_id: "${data.selected_branch}",
                    booking_date: "${form.booking_date}",
                    fallback_date: "${data.selected_date}",
                    speciality_id: "${form.speciality_id}",
                    fallback_speciality_id: "${data.selected_speciality}",
                  },
                },
              },
              {
                type: "Dropdown",
                name: "speciality_id",
                label: "Select Department",
                visible: "${data.show_speciality}",
                required: "${data.show_speciality}",
                "init-value": "${data.selected_speciality}",
                "data-source": "${data.specialities}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "FILTER_CHANGED",
                    branch_id: "${form.branch_id}",
                    fallback_branch_id: "${data.selected_branch}",
                    booking_date: "${form.booking_date}",
                    fallback_date: "${data.selected_date}",
                    speciality_id: "${form.speciality_id}",
                    fallback_speciality_id: "${data.selected_speciality}",
                  },
                },
              },
              {
                type: "RadioButtonsGroup",
                name: "doctor_id",
                label: "Choose Doctor (Earliest Slot Booked)",
                visible: "${data.show_doctors}",
                required: "${data.show_doctors}",
                "init-value": "${data.selected_doctor}",
                "data-source": "${data.doctors}",
              },
              { type: "TextCaption", text: "${data.helper_note}" },
              {
                type: "Footer",
                label: "Continue to Patient Details",
                "on-click-action": {
                  name: "data_exchange",
                  payload: {
                    action: "PROCEED_TO_CONFIRM",
                    branch_id: "${form.branch_id}",
                    fallback_branch_id: "${data.selected_branch}",
                    booking_date: "${form.booking_date}",
                    fallback_date: "${data.selected_date}",
                    speciality_id: "${form.speciality_id}",
                    fallback_speciality_id: "${data.selected_speciality}",
                    doctor_id: "${form.doctor_id}",
                  },
                },
              },
            ],
          },
        ],
      },
    },
    {
      id: "CONFIRM_DETAILS",
      title: "Patient & Confirm Slot",
      terminal: true,
      data: {
        branch_id: { type: "string", __example__: "br_1" },
        doctor_id: { type: "string", __example__: "doc_1" },
        show_date_picker: { type: "boolean", __example__: true },
        date_options: {
          type: "array",
          items: {
            type: "object",
            properties: { id: { type: "string" }, title: { type: "string" } },
          },
          __example__: [
            { id: "2026-12-28", title: "Today (28 Dec)" },
            { id: "2026-12-29", title: "Tomorrow (29 Dec)" },
          ],
        },
        selected_date: { type: "string", __example__: "2026-12-28" },
        summary_heading: { type: "string", __example__: "Dr. Alam — Cardiology" },
        summary_body: {
          type: "string",
          __example__: "Earliest Slot: Today 4:20 PM\nChamber 4 • Fee: ₹1,000",
        },
        default_patient_name: { type: "string", __example__: "Khurshid Alam" },
        default_patient_age: { type: "string", __example__: "38" },
        show_payment_choice: { type: "boolean", __example__: true },
        default_payment_choice: { type: "string", __example__: "PAY_AT_CLINIC" },
        payment_options: {
          type: "array",
          items: { type: "object", properties: { id: { type: "string" }, title: { type: "string" } } },
          __example__: [
            { id: "PAY_ONLINE", title: "Pay Online Now (UPI / Card)" },
            { id: "PAY_AT_CLINIC", title: "Pay at Clinic Counter" },
          ],
        },
        fee_note: {
          type: "string",
          __example__: "Pay at clinic 15 mins before slot.",
        },
        submit_label: { type: "string", __example__: "Confirm Booking" },
        has_error: { type: "boolean", __example__: false },
        error_message: { type: "string", __example__: "" },
      },
      layout: {
        type: "SingleColumnLayout",
        children: [
          {
            type: "Form",
            name: "confirm_form",
            children: [
              { type: "TextBody", text: "${data.error_message}", visible: "${data.has_error}" },
              {
                type: "Dropdown",
                name: "booking_date",
                label: "Visit Date (Today / Tomorrow / Week)",
                visible: "${data.show_date_picker}",
                required: "${data.show_date_picker}",
                "init-value": "${data.selected_date}",
                "data-source": "${data.date_options}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "DATE_CHANGED",
                    branch_id: "${data.branch_id}",
                    doctor_id: "${data.doctor_id}",
                    booking_date: "${form.booking_date}",
                  },
                },
              },
              { type: "TextHeading", text: "${data.summary_heading}" },
              { type: "TextBody", text: "${data.summary_body}" },
              {
                type: "TextInput",
                name: "patient_name",
                label: "Patient Full Name",
                required: true,
                "init-value": "${data.default_patient_name}",
              },
              {
                type: "TextInput",
                name: "patient_age",
                label: "Patient Age (Years)",
                "input-type": "number",
                required: true,
                "init-value": "${data.default_patient_age}",
              },
              {
                type: "RadioButtonsGroup",
                name: "payment_choice",
                label: "Payment Method",
                visible: "${data.show_payment_choice}",
                required: "${data.show_payment_choice}",
                "init-value": "${data.default_payment_choice}",
                "data-source": "${data.payment_options}",
              },
              { type: "TextCaption", text: "${data.fee_note}" },
              {
                type: "Footer",
                label: "${data.submit_label}",
                "on-click-action": {
                  name: "data_exchange",
                  payload: {
                    action: "SUBMIT_BOOKING",
                    branch_id: "${data.branch_id}",
                    doctor_id: "${data.doctor_id}",
                    patient_name: "${form.patient_name}",
                    patient_age: "${form.patient_age}",
                    payment_choice: "${form.payment_choice}",
                    fallback_payment_choice: "${data.default_payment_choice}",
                  },
                },
              },
            ],
          },
        ],
      },
    },
  ],
};
