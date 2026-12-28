import crypto from "node:crypto";

export const EXPRESS_BOOKING_FLOW_NAME = "synthycon_express_booking_v1";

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

export const EXPRESS_BOOKING_FLOW_DEFINITION = {
  version: "6.0",
  data_api_version: "3.0",
  routing_model: {
    SELECT_DOCTOR: ["CONFIRM_DETAILS"],
    CONFIRM_DETAILS: ["SUCCESS"],
    SUCCESS: [],
  },
  screens: [
    {
      id: "SELECT_DOCTOR",
      title: "Book Appointment",
      data: {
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
          __example__: [{ id: "b1", title: "Main Branch", description: "Kolkata" }],
        },
        departments: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
            },
          },
          __example__: [{ id: "d1", title: "ENT" }],
        },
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
          __example__: [{ id: "doc1", title: "Dr. Basu", description: "ENT • ₹750 • Next: Today 4:20 PM" }],
        },
        show_branches: { type: "boolean", __example__: true },
        selected_branch_id: { type: "string", __example__: "b1" },
        selected_department_id: { type: "string", __example__: "d1" },
        selected_doctor_key: { type: "string", __example__: "doc1" },
        helper_note: { type: "string", __example__: "Only live available doctors & earliest slots are shown." },
      },
      layout: {
        type: "SingleColumnLayout",
        children: [
          {
            type: "Form",
            name: "select_doctor_form",
            "init-values": {
              branch_id: "${data.selected_branch_id}",
              department_id: "${data.selected_department_id}",
              doctor_key: "${data.selected_doctor_key}",
            },
            children: [
              {
                type: "RadioButtonsGroup",
                name: "branch_id",
                label: "Clinic Branch",
                required: false,
                visible: "${data.show_branches}",
                "data-source": "${data.branches}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "FILTER",
                    branch_id: "${form.branch_id}",
                    department_id: "${form.department_id}",
                  },
                },
              },
              {
                type: "Dropdown",
                name: "department_id",
                label: "Speciality",
                required: true,
                "data-source": "${data.departments}",
                "on-select-action": {
                  name: "data_exchange",
                  payload: {
                    action: "FILTER",
                    branch_id: "${form.branch_id}",
                    department_id: "${form.department_id}",
                  },
                },
              },
              {
                type: "RadioButtonsGroup",
                name: "doctor_key",
                label: "Available Doctors",
                required: true,
                "data-source": "${data.doctors}",
              },
              { type: "TextCaption", text: "${data.helper_note}" },
              {
                type: "Footer",
                label: "Continue",
                "on-click-action": {
                  name: "data_exchange",
                  payload: {
                    action: "PREVIEW",
                    branch_id: "${form.branch_id}",
                    department_id: "${form.department_id}",
                    doctor_key: "${form.doctor_key}",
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
      title: "Confirm Express Booking",
      data: {
        branch_id: { type: "string", __example__: "b1" },
        doctor_key: { type: "string", __example__: "doc1" },
        doctor_summary: { type: "string", __example__: "Dr. Basu (ENT)" },
        slot_preview: { type: "string", __example__: "Next Slot: Tomorrow 2:30 PM • Fee: ₹750" },
        patient_name_default: { type: "string", __example__: "Khurshid Alam" },
        patient_age_default: { type: "string", __example__: "38" },
        patient_type_default: { type: "string", __example__: "self" },
        show_payment_choice: { type: "boolean", __example__: true },
        payment_choice_default: { type: "string", __example__: "pay_at_location" },
        payment_note: { type: "string", __example__: "Payable at clinic desk" },
        patient_types: {
          type: "array",
          items: { type: "object", properties: { id: { type: "string" }, title: { type: "string" } } },
          __example__: [
            { id: "self", title: "Self" },
            { id: "other", title: "Family / Dependant" },
          ],
        },
        payment_choices: {
          type: "array",
          items: { type: "object", properties: { id: { type: "string" }, title: { type: "string" } } },
          __example__: [
            { id: "full_online", title: "Pay Online Now" },
            { id: "pay_at_location", title: "Pay at Clinic" },
          ],
        },
      },
      layout: {
        type: "SingleColumnLayout",
        children: [
          {
            type: "Form",
            name: "confirm_booking_form",
            "init-values": {
              patient_type: "${data.patient_type_default}",
              patient_name: "${data.patient_name_default}",
              patient_age: "${data.patient_age_default}",
              payment_choice: "${data.payment_choice_default}",
            },
            children: [
              { type: "TextHeading", text: "${data.doctor_summary}" },
              { type: "TextBody", text: "${data.slot_preview}" },
              {
                type: "RadioButtonsGroup",
                name: "patient_type",
                label: "Booking For",
                required: true,
                "data-source": "${data.patient_types}",
              },
              {
                type: "TextInput",
                name: "patient_name",
                label: "Patient Full Name",
                required: true,
                "input-type": "text",
              },
              {
                type: "TextInput",
                name: "patient_age",
                label: "Age (years, optional)",
                required: false,
                "input-type": "number",
              },
              {
                type: "RadioButtonsGroup",
                name: "payment_choice",
                label: "Payment Option",
                required: false,
                visible: "${data.show_payment_choice}",
                "data-source": "${data.payment_choices}",
              },
              { type: "TextCaption", text: "${data.payment_note}" },
              {
                type: "Footer",
                label: "Confirm Express Booking",
                "on-click-action": {
                  name: "data_exchange",
                  payload: {
                    action: "BOOK",
                    branch_id: "${data.branch_id}",
                    doctor_key: "${data.doctor_key}",
                    patient_type: "${form.patient_type}",
                    patient_name: "${form.patient_name}",
                    patient_age: "${form.patient_age}",
                    payment_choice: "${form.payment_choice}",
                  },
                },
              },
            ],
          },
        ],
      },
    },
    {
      id: "SUCCESS",
      title: "Booking Sent",
      terminal: true,
      success: true,
      data: {
        booking_reference: { type: "string", __example__: "OMNI-12345678" },
      },
      layout: {
        type: "SingleColumnLayout",
        children: [
          { type: "TextHeading", text: "Request Confirmed" },
          { type: "TextBody", text: "Check your WhatsApp chat for your Care Pass & Clinic Google Location." },
          {
            type: "Footer",
            label: "Done",
            "on-click-action": {
              name: "complete",
              payload: { booking_reference: "${data.booking_reference}" },
            },
          },
        ],
      },
    },
  ],
};
