import type { SupabaseClient } from "@supabase/supabase-js";
import * as log from "../_shared/logger.ts";
import { createUnsecureClient } from "../_shared/supabase_client.ts";
import { whatsappToMarkdown } from "../_shared/markdown.ts";
import type { MetaWebhookPayload } from "../_shared/types/whatsapp_webhook_payload_types.ts";

const VERIFY_TOKEN = Deno.env.get("WHATSAPP_VERIFY_TOKEN") || Deno.env.get("META_VERIFY_TOKEN");
const APP_SECRET = Deno.env.get("WHATSAPP_APP_SECRET") || Deno.env.get("META_APP_SECRET");
const MAX_PAYLOAD_BYTES = 1024 * 1024; // 1 MB payload bound

/**
 * Constant-time string equality check to prevent HMAC timing side-channels.
 */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Validates Meta GET webhook verification challenge.
 * Boundary 1: Meta GET verification
 */
function handleGetVerification(request: Request): Response {
  if (!VERIFY_TOKEN) {
    log.error("Meta webhook GET verification unavailable: verify token not configured");
    return new Response("Service Unavailable: Verify token not configured", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    });
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token && constantTimeEqual(token, VERIFY_TOKEN)) {
    log.info("Meta webhook GET verification challenge succeeded");
    return new Response(challenge || "", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  log.warn("Meta webhook GET verification failed: token or mode mismatch", {
    mode,
    hasToken: Boolean(token),
  });
  return new Response("Verification failed", { status: 403 });
}

/**
 * Validates the HMAC-SHA256 signature against the raw request body using constant-time comparison.
 * Boundary 2: HMAC verification against raw request
 */
async function verifyHmacSignature(
  rawBody: string,
  signatureHeader: string | null,
): Promise<boolean> {
  if (!APP_SECRET) {
    log.warn("META_APP_SECRET environment variable is not configured");
    return false;
  }

  if (!signatureHeader) {
    log.warn("Missing X-Hub-Signature-256 header on incoming webhook");
    return false;
  }

  const signatureValue = signatureHeader.replace(/^sha256=/, "").trim().toLowerCase();
  const secrets = APP_SECRET.split("|").map((s) => s.trim()).filter(Boolean);

  const encoder = new TextEncoder();
  const data = encoder.encode(rawBody);

  for (const secret of secrets) {
    try {
      const keyBytes = encoder.encode(secret);
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        keyBytes,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );

      const signatureBuffer = await crypto.subtle.sign(
        "HMAC",
        cryptoKey,
        data,
      );
      const expectedSignature = Array.from(new Uint8Array(signatureBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .toLowerCase();

      if (constantTimeEqual(expectedSignature, signatureValue)) {
        return true;
      }
    } catch (err) {
      log.error(
        "Error computing HMAC-SHA256 signature",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  log.warn("Invalid HMAC-SHA256 signature on incoming webhook");
  return false;
}

interface TenantResolution {
  organization_id: string;
  connection_id?: string;
  display_address?: string;
}

/**
 * Strict tenant resolution through channel_connections (primary),
 * with safe fallback to organizations_addresses only while reconciling legacy records.
 * Boundary 3 & 4: Recipient phone_number_id extraction & Tenant resolution
 */
async function resolveTenant(
  client: SupabaseClient,
  phoneNumberId: string,
  wabaId?: string,
): Promise<TenantResolution | null> {
  // 1. Strict primary lookup: channel_connections by external_phone_number_id
  const { data: conn } = await client
    .from("channel_connections")
    .select("id, organization_id, status, external_phone_number_id, display_address")
    .eq("channel", "whatsapp")
    .eq("external_phone_number_id", phoneNumberId)
    .in("status", ["live", "connected", "acceptance_testing", "test", "pending"])
    .maybeSingle();

  if (conn?.organization_id) {
    return {
      organization_id: conn.organization_id,
      connection_id: conn.id,
      display_address: conn.display_address || phoneNumberId,
    };
  }

  // 2. Safe secondary lookup: channel_connections by external_account_id (waba_id)
  if (wabaId) {
    const { data: wabaConn } = await client
      .from("channel_connections")
      .select("id, organization_id, status, external_phone_number_id, display_address")
      .eq("channel", "whatsapp")
      .eq("external_account_id", wabaId)
      .in("status", ["live", "connected", "acceptance_testing", "test", "pending"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (wabaConn?.organization_id) {
      return {
        organization_id: wabaConn.organization_id,
        connection_id: wabaConn.id,
        display_address: wabaConn.display_address || phoneNumberId,
      };
    }
  }

  // 3. Safe fallback only while reconciling legacy records: organizations_addresses
  const { data: orgAddr } = await client
    .from("organizations_addresses")
    .select("organization_id, address, status, extra")
    .eq("service", "whatsapp")
    .eq("address", phoneNumberId)
    .maybeSingle();

  if (orgAddr?.organization_id) {
    return {
      organization_id: orgAddr.organization_id,
      display_address: orgAddr.address,
    };
  }

  return null;
}

async function resolveWhatsAppAccessToken(
  client: SupabaseClient,
  organizationId: string,
  phoneNumberId: string,
): Promise<string | null> {
  try {
    const { data: vaultToken } = await client.rpc("get_whatsapp_access_token", {
      p_organization_id: organizationId,
      p_phone_number_id: phoneNumberId,
    });
    if (typeof vaultToken === "string" && vaultToken.trim()) return vaultToken.trim();
  } catch {
    // fallback below
  }
  return Deno.env.get("META_SYSTEM_USER_ACCESS_TOKEN") || Deno.env.get("WHATSAPP_SYSTEM_TOKEN") || null;
}

async function sendRelayText(
  accessToken: string,
  phoneNumberId: string,
  toDigits: string,
  body: string,
): Promise<boolean> {
  try {
    const graphVersion = Deno.env.get("WHATSAPP_CLOUD_API_VERSION") || "v24.0";
    const res = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "text",
        text: { preview_url: false, body },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Checks if an inbound WhatsApp message came from an active consultant doctor
 * replying to a Care App patient alert. If matched (by WhatsApp context.id OR
 * active 6h relay thread), inserts as an outgoing doctor reply into that patient's
 * Care App conversation so the doctor's personal phone remains private.
 */
async function tryRouteDoctorWhatsAppReply(params: {
  client: SupabaseClient;
  organizationId: string;
  phoneNumberId: string;
  providerMessageId: string;
  fromAddress: string;
  msg: Record<string, unknown>;
  parsedContent: { type: string; kind: string; text?: string; data?: unknown; file?: unknown };
  timestampIso: string;
}): Promise<boolean> {
  const {
    client,
    organizationId,
    phoneNumberId,
    providerMessageId,
    fromAddress,
    msg,
    parsedContent,
    timestampIso,
  } = params;

  const digits = fromAddress.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (last10.length < 10) return false;

  // Deduplicate Meta webhook retries and check doctor phone links in parallel
  const [{ data: dupMsg }, { data: docLinks }] = await Promise.all([
    client
      .from("messages")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("external_id", providerMessageId)
      .limit(1)
      .maybeSingle(),
    client
      .from("doctor_clinic_links")
      .select("doctor_id, doctor:network_doctors(id, full_name, phone_e164)")
      .eq("organization_id", organizationId)
      .eq("status", "active"),
  ]);
  if (dupMsg) return true;

  const matchedLink = (docLinks ?? []).find((row: Record<string, unknown>) => {
    const docObj = Array.isArray(row.doctor) ? row.doctor[0] : row.doctor;
    const docDigits = String((docObj as { phone_e164?: string } | null)?.phone_e164 ?? "").replace(/\D/g, "");
    return docDigits.length >= 10 && docDigits.slice(-10) === last10;
  });

  if (!matchedLink) return false;

  const docObj = Array.isArray(matchedLink.doctor) ? matchedLink.doctor[0] : matchedLink.doctor;
  const doctorId = String((docObj as { id?: string } | null)?.id ?? matchedLink.doctor_id ?? "");
  const cleanDocName = String((docObj as { full_name?: string } | null)?.full_name ?? "Doctor").replace(/^Dr\.\s*/i, "").trim();
  const doctorLabel = `Dr. ${cleanDocName}`;

  const replyToWamid = String((msg.context as { id?: string } | undefined)?.id ?? "").trim();

  let relayTarget: { patient_conversation_id: string; patient_name?: string | null } | null = null;
  if (replyToWamid) {
    const { data: byWamid } = await client
      .from("doctor_whatsapp_relay_map")
      .select("patient_conversation_id, patient_name")
      .eq("organization_id", organizationId)
      .eq("doctor_id", doctorId)
      .eq("outbound_wamid", replyToWamid)
      .limit(1)
      .maybeSingle();
    relayTarget = byWamid ?? null;
  }

  if (!relayTarget) {
    const sixHoursAgo = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
    const { data: recentRelay } = await client
      .from("doctor_whatsapp_relay_map")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("doctor_id", doctorId)
      .gte("created_at", sixHoursAgo)
      .limit(1)
      .maybeSingle();
    if (recentRelay) {
      const accessToken = await resolveWhatsAppAccessToken(client, organizationId, phoneNumberId);
      if (accessToken) {
        await sendRelayText(
          accessToken,
          phoneNumberId,
          digits,
          "Please use WhatsApp Swipe-Reply on the specific patient message alert so your reply reaches the exact patient thread.",
        );
      }
      return true;
    }
    return false;
  }

  if (!relayTarget?.patient_conversation_id) return false;

  const replyText = parsedContent.text?.trim() || "";
  if (!replyText && parsedContent.type === "text") return false;

  const { data: patientConv } = await client
    .from("conversations")
    .select("id, contact_address, network_doctor_id, chat_scope")
    .eq("id", relayTarget.patient_conversation_id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (
    !patientConv ||
    patientConv.network_doctor_id !== doctorId ||
    !["doctor_direct", "emergency"].includes(String(patientConv.chat_scope || ""))
  ) {
    return false;
  }

  const canonicalContent =
    parsedContent.type === "file"
      ? {
          version: "1",
          type: "file",
          kind: parsedContent.kind || "document",
          text: replyText || "Attachment from doctor",
          body: replyText || "Attachment from doctor",
          file: parsedContent.file,
          sender_role: "doctor",
          sender_label: doctorLabel,
        }
      : {
          version: "1",
          type: "text",
          kind: "text",
          text: replyText || "Message from doctor",
          body: replyText || "Message from doctor",
          sender_role: "doctor",
          sender_label: doctorLabel,
        };

  const { error: insErr } = await client.from("messages").insert({
    organization_id: organizationId,
    conversation_id: patientConv.id,
    service: "whatsapp",
    organization_address: phoneNumberId,
    contact_address: String(patientConv.contact_address || ""),
    direction: "outgoing",
    external_id: providerMessageId,
    content: canonicalContent,
    status: { sent: timestampIso },
    timestamp: timestampIso,
  });

  if (insErr) {
    log.error("Failed persisting doctor WhatsApp relay reply", { error: insErr.message });
    return false;
  }

  await client
    .from("conversations")
    .update({
      last_message_at: timestampIso,
      updated_at: timestampIso,
      ai_paused: true,
    })
    .eq("id", patientConv.id);

  // Best-effort: forward to patient's WhatsApp if within 24h session & acknowledge doctor
  const accessToken = await resolveWhatsAppAccessToken(client, organizationId, phoneNumberId);
  if (accessToken) {
    const patientDigits = String(patientConv.contact_address ?? "").replace(/\D/g, "");
    const outboundBody = replyText || "Doctor shared a clinical attachment on Synthycon Care App.";
    if (patientDigits.length >= 10) {
      const { data: latestPatientIn } = await client
        .from("messages")
        .select("timestamp")
        .eq("organization_id", organizationId)
        .eq("conversation_id", patientConv.id)
        .eq("direction", "incoming")
        .order("timestamp", { ascending: false })
        .limit(1)
        .maybeSingle();
      const inMs = latestPatientIn?.timestamp ? new Date(latestPatientIn.timestamp).getTime() : NaN;
      if (Number.isFinite(inMs) && Date.now() - inMs < 24 * 3600 * 1000) {
        await sendRelayText(accessToken, phoneNumberId, patientDigits, `${doctorLabel}: ${outboundBody}`);
      }
    }
    const targetName = relayTarget.patient_name || "patient";
    await sendRelayText(
      accessToken,
      phoneNumberId,
      digits,
      `✓ Sent to ${targetName}'s Synthycon Care App.`,
    );
  }

  log.info("Routed doctor WhatsApp reply directly to patient Care App thread", {
    organizationId,
    doctorId,
    conversationId: patientConv.id,
  });
  return true;
}

/**
 * Formats incoming WhatsApp webhook message to canonical content structure.
 * Note: Never log raw message content or customer identifiers.
 */
function parseMessageContent(msg: Record<string, unknown>): {
  type: string;
  kind: string;
  text?: string;
  data?: unknown;
  file?: unknown;
} {
  const type = String(msg.type || "text");

  switch (type) {
    case "text": {
      const textBody = (msg.text as { body?: string })?.body || "";
      return {
        type: "text",
        kind: "text",
        text: whatsappToMarkdown(textBody),
      };
    }

    case "interactive": {
      const interactive = msg.interactive as {
        type?: string;
        button_reply?: { title?: string; id?: string };
        list_reply?: { title?: string; id?: string };
        nfm_reply?: { response_json?: string; body?: string; name?: string };
      };
      if (interactive?.type === "nfm_reply" || interactive?.nfm_reply) {
        return {
          type: "data",
          kind: "nfm_reply",
          text: interactive?.nfm_reply?.body || "[WhatsApp Flow Completed]",
          data: interactive,
        };
      }
      const title =
        interactive?.button_reply?.title ||
        interactive?.list_reply?.title ||
        interactive?.button_reply?.id ||
        interactive?.list_reply?.id ||
        "";
      return {
        type: "data",
        kind: "interactive",
        text: title,
        data: interactive,
      };
    }

    case "button": {
      const button = msg.button as { text?: string; payload?: string };
      return {
        type: "data",
        kind: "button",
        text: button?.text || button?.payload || "",
        data: button,
      };
    }

    case "reaction": {
      const reaction = msg.reaction as { emoji?: string; message_id?: string };
      return {
        type: "text",
        kind: "reaction",
        text: reaction?.emoji || "",
        data: { message_id: reaction?.message_id },
      };
    }

    case "image": {
      const image = msg.image as {
        caption?: string;
        mime_type?: string;
        id?: string;
      };
      return {
        type: "file",
        kind: "image",
        text: image?.caption ? whatsappToMarkdown(image.caption) : undefined,
        file: {
          mime_type: image?.mime_type,
          uri: image?.id,
          size: 0,
        },
      };
    }

    case "audio": {
      const audio = msg.audio as { mime_type?: string; id?: string };
      return {
        type: "file",
        kind: "audio",
        file: {
          mime_type: audio?.mime_type,
          uri: audio?.id,
          size: 0,
        },
      };
    }

    case "video": {
      const video = msg.video as {
        caption?: string;
        mime_type?: string;
        id?: string;
      };
      return {
        type: "file",
        kind: "video",
        text: video?.caption ? whatsappToMarkdown(video.caption) : undefined,
        file: {
          mime_type: video?.mime_type,
          uri: video?.id,
          size: 0,
        },
      };
    }

    case "document": {
      const doc = msg.document as {
        caption?: string;
        filename?: string;
        mime_type?: string;
        id?: string;
      };
      return {
        type: "file",
        kind: "document",
        text: doc?.caption ? whatsappToMarkdown(doc.caption) : undefined,
        file: {
          name: doc?.filename,
          mime_type: doc?.mime_type,
          uri: doc?.id,
          size: 0,
        },
      };
    }

    case "location": {
      return {
        type: "data",
        kind: "location",
        data: msg.location,
      };
    }

    case "contacts": {
      return {
        type: "data",
        kind: "contacts",
        data: msg.contacts,
      };
    }

    default:
      return {
        type: "data",
        kind: "unsupported",
        data: msg,
      };
  }
}

/**
 * Idempotent delivery, read, and failure status reconciliation.
 * Boundary 7: Delivery/read/failure status reconciliation
 * Note: Never log raw recipient numbers or customer identifiers.
 */
async function processStatusReconciliation(
  client: SupabaseClient,
  statuses: Array<{
    id: string;
    status: string;
    timestamp: string;
    recipient_id?: string;
    errors?: Array<{ code: number; title: string; message: string }>;
  }>,
) {
  for (const st of statuses) {
    const timestampMs = parseInt(st.timestamp, 10) * 1000;
    const statusTimestamp = new Date(
      isNaN(timestampMs) ? Date.now() : timestampMs,
    ).toISOString();
    const providerStatus = st.status.toLowerCase();
    const providerMessageId = st.id;

    log.info("Idempotent status reconciliation", {
      providerMessageId,
      status: providerStatus,
    });

    // 1. Reconcile on messages table by merging status timestamps
    const statusPatch: Record<string, unknown> = {
      [providerStatus]: statusTimestamp,
    };
    if (st.errors) {
      statusPatch.errors = st.errors;
    }

    const { data: existingMsg } = await client
      .from("messages")
      .select("id, organization_id, status")
      .eq("external_id", providerMessageId)
      .limit(1)
      .maybeSingle();

    if (existingMsg) {
      const existingStatus =
        existingMsg.status && typeof existingMsg.status === "object" && !Array.isArray(existingMsg.status)
          ? (existingMsg.status as Record<string, unknown>)
          : {};
      await client
        .from("messages")
        .update({ status: { ...existingStatus, ...statusPatch } })
        .eq("id", existingMsg.id);

      // Canonical real-time wallet deduction & ledger logging on delivered/sent Meta webhook (idempotent on wamid)
      if ((providerStatus === "delivered" || providerStatus === "sent") && existingMsg.organization_id) {
        const msgCat = String(existingStatus.category || existingStatus.message_category || "utility").toLowerCase();
        const normCat = ["utility", "marketing", "authentication", "service"].includes(msgCat) ? msgCat : "utility";
        try {
          const { error: deductError } = await client
            .schema("billing")
            .rpc("record_and_deduct", {
              p_organization_id: existingMsg.organization_id,
              p_meta_message_id: providerMessageId,
              p_category: normCat,
              p_channel: "whatsapp",
              p_country_code: "IN",
              p_quantity: 1,
            });
          if (deductError) {
            console.warn("billing.record_and_deduct error", { code: deductError.code, message: deductError.message });
          }
        } catch (deductErr) {
          console.warn("billing.record_and_deduct exception", String(deductErr));
        }
      }

      // Flag Meta WABA billing failure (131042) immediately for dashboard & Integrations banners
      const errCode = Number(st.errors?.[0]?.code || 0);
      if (providerStatus === "failed" && errCode === 131042 && existingMsg.organization_id) {
        try {
          const { error: opEventError } = await client.from("operational_events").insert({
            organization_id: existingMsg.organization_id,
            event_source: "whatsapp_billing",
            severity: "critical",
            error_code: "META_131042_PAYMENT_ISSUE",
            safe_message: "Meta rejected WhatsApp delivery (131042): Please add a valid payment method in Meta Business Billing.",
            metadata: { provider_message_id: providerMessageId, meta_error: st.errors?.[0] || null },
          });
          if (opEventError) {
            console.warn("operational_events insert error", { code: opEventError.code, message: opEventError.message });
          }
        } catch (opEventErr) {
          console.warn("operational_events insert exception", String(opEventErr));
        }
      }
    }

    // 2. Reconcile on reminder_events
    const isFailure = providerStatus === "failed";
    const reminderStatus = isFailure ? "failed" : "sent";

    const reminderUpdate: Record<string, unknown> = {
      provider_message_id: providerMessageId,
      status: reminderStatus,
      updated_at: new Date().toISOString(),
    };

    if (providerStatus === "sent") {
      reminderUpdate.sent_at = statusTimestamp;
    } else if (providerStatus === "delivered") {
      reminderUpdate.delivered_at = statusTimestamp;
    } else if (providerStatus === "read") {
      reminderUpdate.read_at = statusTimestamp;
    } else if (isFailure) {
      reminderUpdate.failure_reason =
        st.errors?.[0]?.message || "WhatsApp delivery failed";
    }

    await client
      .from("reminder_events")
      .update(reminderUpdate)
      .eq("provider_message_id", providerMessageId);

    // 3. Reconcile on care_reminder_runs
    await client
      .from("care_reminder_runs")
      .update({
        status: isFailure ? "failed" : providerStatus,
        ...(providerStatus === "delivered"
          ? { delivered_at: statusTimestamp }
          : {}),
        ...(providerStatus === "read" ? { read_at: statusTimestamp } : {}),
        ...(isFailure
          ? {
            failure_reason:
              st.errors?.[0]?.message || "WhatsApp delivery failed",
          }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("provider_message_id", providerMessageId);

    // 4. Reconcile on doctor_queue_dispatches
    await client
      .from("doctor_queue_dispatches")
      .update({
        status: isFailure ? "failed" : providerStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("provider_message_id", providerMessageId);
  }
}

/**
 * Main Webhook Handler
 */
Deno.serve(async (request: Request) => {
  // Fail-closed guard: refuse processing and return 503 when secrets are absent
  if (!VERIFY_TOKEN || !APP_SECRET) {
    log.error("WhatsApp webhook service unavailable: WHATSAPP_VERIFY_TOKEN or WHATSAPP_APP_SECRET is not configured");
    return new Response("Service Unavailable: Webhook secrets not configured", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    });
  }

  // Boundary 1: Keep-warm health ping + Meta GET verification
  if (request.method === "GET") {
    const reqUrl = new URL(request.url);
    if (!reqUrl.searchParams.has("hub.mode")) {
      return new Response(JSON.stringify({ ok: true, service: "whatsapp-webhook" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return handleGetVerification(request);
  }

  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // Bounded payload size check
  const contentLength = parseInt(request.headers.get("content-length") || "0", 10);
  if (contentLength > MAX_PAYLOAD_BYTES) {
    log.warn("Webhook rejected: payload size exceeds 1 MB limit", { contentLength });
    return new Response("Payload Too Large", { status: 413 });
  }

  const rawBody = await request.text();
  if (rawBody.length > MAX_PAYLOAD_BYTES) {
    log.warn("Webhook rejected: raw body length exceeds 1 MB limit", { length: rawBody.length });
    return new Response("Payload Too Large", { status: 413 });
  }

  const signatureHeader = request.headers.get("X-Hub-Signature-256");

  // Boundary 2: Constant-time HMAC verification against the raw request
  const isValidSignature = await verifyHmacSignature(
    rawBody,
    signatureHeader,
  );
  if (!isValidSignature) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Explicit handling for malformed payloads
  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
    if (!payload || typeof payload !== "object") {
      throw new Error("Payload is not a valid JSON object");
    }
  } catch (err) {
    log.warn("Malformed Meta webhook JSON body rejected", {
      error: err instanceof Error ? err.message : String(err),
    });
    return new Response("Bad Request", { status: 400 });
  }

  if (payload.object !== "whatsapp_business_account") {
    return new Response("Ignored non-WABA object", { status: 200 });
  }

  const client = createUnsecureClient();

  for (const entry of payload.entry || []) {
    const wabaId = entry.id;

    for (const change of entry.changes || []) {
      const field = change.field;
      const val = change.value as Record<string, unknown> | undefined;

      if (!val || typeof val !== "object") {
        continue;
      }

      // Handle coexistence account updates
      if (field === "account_update") {
        const eventType = String(val.event || "");
        log.info("Received WhatsApp account_update event", {
          wabaId,
          event: eventType,
        });

        if (
          eventType === "PARTNER_REMOVED" ||
          eventType === "ACCOUNT_OFFBOARDED"
        ) {
          await client
            .from("channel_connections")
            .update({
              status: "disabled",
              last_error: `Account ${eventType}`,
              updated_at: new Date().toISOString(),
            })
            .eq("external_account_id", wabaId);

          await client
            .from("organizations_addresses")
            .update({ status: "disconnected" })
            .eq("extra->>waba_id", wabaId);
        } else if (eventType === "ACCOUNT_RECONNECTED") {
          await client
            .from("channel_connections")
            .update({
              status: "live",
              last_error: null,
              updated_at: new Date().toISOString(),
            })
            .eq("external_account_id", wabaId);

          await client
            .from("organizations_addresses")
            .update({ status: "connected" })
            .eq("extra->>waba_id", wabaId);
        }
        continue;
      }

      // Handle Meta template approval / rejection status updates in real time
      if (field === "message_template_status_update") {
        const metaEvent = String(val.event || "").trim().toUpperCase();
        const templateName = String(
          val.message_template_name ||
            (val.message_template as { name?: string } | undefined)?.name ||
            "",
        ).trim();
        const templateLang = String(
          val.message_template_language ||
            val.language ||
            (val.message_template as { language?: string } | undefined)?.language ||
            "",
        ).trim();
        const mappedStatus =
          metaEvent === "APPROVED"
            ? "approved"
            : metaEvent === "REJECTED" ||
                metaEvent === "DISABLED" ||
                metaEvent === "LIMIT_EXCEEDED"
              ? "rejected"
              : metaEvent === "PAUSED"
                ? "paused"
                : "submitted";

        log.info("Received WhatsApp message_template_status_update event", {
          wabaId,
          templateName,
          templateLang,
          metaEvent,
          mappedStatus,
        });

        if (templateName && wabaId) {
          const { data: wabaConns } = await client
            .from("channel_connections")
            .select("organization_id")
            .eq("external_account_id", wabaId)
            .eq("channel", "whatsapp");

          const orgIds = Array.from(
            new Set((wabaConns ?? []).map((c: { organization_id?: string }) => c.organization_id).filter(Boolean)),
          ) as string[];

          if (orgIds.length > 0) {
            let tplQuery = client
              .from("channel_message_templates")
              .update({
                status: mappedStatus,
                updated_at: new Date().toISOString(),
              })
              .in("organization_id", orgIds)
              .eq("channel", "whatsapp")
              .eq("provider_template_name", templateName);
            if (templateLang) {
              tplQuery = tplQuery.eq("language_code", templateLang);
            }
            await tplQuery;

            if (mappedStatus === "rejected") {
              await client.from("operational_events").insert(
                orgIds.map((orgId) => ({
                  organization_id: orgId,
                  event_source: "whatsapp_webhook",
                  severity: "warning",
                  error_code: "META_TEMPLATE_REJECTED",
                  safe_message: `Meta rejected WhatsApp template '${templateName}' (${String(val.reason || metaEvent)}).`,
                  metadata: {
                    waba_id: wabaId,
                    template_name: templateName,
                    language: templateLang || null,
                    reason: val.reason || null,
                    event: metaEvent,
                  },
                })),
              );
            }
          }
        }
        continue;
      }

      // Boundary 3: Recipient phone_number_id extraction
      const metadata = val.metadata as
        | { phone_number_id?: string; display_phone_number?: string }
        | undefined;
      const phoneNumberId = metadata?.phone_number_id;

      if (!phoneNumberId) {
        continue;
      }

      // Boundary 4: Strict tenant resolution through channel_connections (with legacy fallback)
      const tenant = await resolveTenant(client, phoneNumberId, wabaId);
      if (!tenant) {
        log.warn("Unresolved tenant for incoming WhatsApp webhook; logging operational event", {
          recipientPhoneNumberId: phoneNumberId,
          wabaId,
        });

        // Durable operational event for unmapped recipient IDs (nullable platform-level event)
        await client.from("operational_events").insert({
          organization_id: null,
          event_source: "whatsapp_webhook",
          severity: "warning",
          error_code: "ROUTING_UNMAPPED_RECIPIENT",
          safe_message: "Inbound WhatsApp webhook received for unmapped recipient phone_number_id.",
          metadata: {
            recipient_phone_number_id: phoneNumberId,
            waba_id: wabaId,
          },
        });
        continue;
      }

      // Boundary 7: Idempotent status reconciliation
      if (Array.isArray(val.statuses) && val.statuses.length > 0) {
        await processStatusReconciliation(client, val.statuses);
      }

      // Extract contact profile name mapping (sanitized, in-memory only)
      const contacts = (val.contacts as Array<{
        wa_id?: string;
        user_id?: string;
        profile?: { name?: string };
      }>) || [];

      const contactNameMap = new Map<string, string>();
      for (const c of contacts) {
        const addr = c.wa_id || c.user_id;
        if (addr && c.profile?.name) {
          contactNameMap.set(addr, c.profile.name);
        }
      }

      // Boundary 5 & 6: Atomic inbound message ingestion via PostgreSQL RPC
      // One message ID -> one row -> one concierge dispatch
      const incomingMessages = (val.messages as Array<
        Record<string, unknown>
      >) || [];

      for (const msg of incomingMessages) {
        const messageId = String(msg.id || "");
        if (!messageId) continue;

        const fromAddress = String(msg.from || "");
        const contactName = contactNameMap.get(fromAddress);
        const parsedContent = parseMessageContent(msg);

        const msgTimestamp = parseInt(String(msg.timestamp || ""), 10) * 1000;
        const timestampIso = new Date(
          isNaN(msgTimestamp) ? Date.now() : msgTimestamp,
        ).toISOString();

        // Check if sender is an active consultant doctor replying via WhatsApp relay
        const routedDoctorReply = await tryRouteDoctorWhatsAppReply({
          client,
          organizationId: tenant.organization_id,
          phoneNumberId,
          providerMessageId: messageId,
          fromAddress,
          msg,
          parsedContent,
          timestampIso,
        });
        if (routedDoctorReply) {
          continue;
        }

        // Atomic ingestion via service-role PostgreSQL RPC
        const { data: ingestResult, error: ingestError } = await client.rpc(
          "ingest_inbound_whatsapp_message",
          {
            p_phone_number_id: phoneNumberId,
            p_waba_id: wabaId,
            p_provider_message_id: messageId,
            p_sender_phone: fromAddress,
            p_sender_name: contactName || null,
            p_content: {
              version: "1",
              ...parsedContent,
            },
            p_occurred_at: timestampIso,
          },
        );

        if (ingestError) {
          // On transient database failure, return HTTP 500 so Meta retries
          log.error("Transient error during atomic message ingestion; returning 500 for Meta retry", {
            providerMessageId: messageId,
            error: ingestError.message,
          });
          return new Response("Database Error", { status: 500 });
        }

        if (ingestResult?.inserted) {
          log.info("Persisted canonical incoming WhatsApp message", {
            providerMessageId: messageId,
            organizationId: tenant.organization_id,
            messageType: parsedContent.type,
          });

          // Run live status updates, instant WhatsApp typing indicator, and booking concierge concurrently
          const edgeBaseUrl = Deno.env.get("SUPABASE_URL");
          const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

          const liveUpdatesPromise = tenant.connection_id
            ? Promise.allSettled([
                client
                  .from("channel_connections")
                  .update({
                    status: "live",
                    last_verified_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", tenant.connection_id)
                  .in("status", ["connected", "acceptance_testing"]),
                client
                  .from("whatsapp_onboarding_runs")
                  .update({
                    status: "live",
                    updated_at: new Date().toISOString(),
                  })
                  .eq("organization_id", tenant.organization_id)
                  .eq("phone_number_id", phoneNumberId)
                  .in("status", ["connected", "acceptance_testing"]),
              ])
            : Promise.resolve();

          const typingIndicatorPromise = (async () => {
            if (!messageId || !phoneNumberId) return;
            try {
              const { data: waToken } = await client.rpc("get_whatsapp_access_token", {
                p_organization_id: tenant.organization_id,
                p_phone_number_id: phoneNumberId,
              });
              if (typeof waToken === "string" && waToken.trim()) {
                const graphVer = Deno.env.get("WHATSAPP_CLOUD_API_VERSION") || "v24.0";
                await fetch(
                  `https://graph.facebook.com/${graphVer}/${encodeURIComponent(phoneNumberId)}/messages`,
                  {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${waToken.trim()}`,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      messaging_product: "whatsapp",
                      status: "read",
                      message_id: messageId,
                      typing_indicator: { type: "text" },
                    }),
                    signal: AbortSignal.timeout(3000),
                  },
                );
              }
            } catch {
              // Non-fatal typing indicator
            }
          })();

          const conciergePromise = (async () => {
            if (!edgeBaseUrl || !serviceRoleKey || !ingestResult.message_id) return;
            try {
              const conciergeRes = await fetch(
                `${edgeBaseUrl.replace(/\/+$/, "")}/functions/v1/whatsapp-booking-concierge`,
                {
                  method: "POST",
                  headers: {
                    Authorization: `Bearer ${serviceRoleKey}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ message_id: ingestResult.message_id }),
                  signal: AbortSignal.timeout(10000),
                },
              );
              if (!conciergeRes.ok) {
                const errText = await conciergeRes.text().catch(() => "");
                log.warn("Direct concierge invocation returned non-OK status", {
                  status: conciergeRes.status,
                  messageId: ingestResult.message_id,
                  organizationId: tenant.organization_id,
                  detail: errText.slice(0, 300),
                });
              }
            } catch (conciergeErr) {
              log.warn("Direct concierge invocation failed; DB retry queue will handle", {
                messageId: ingestResult.message_id,
                error: conciergeErr instanceof Error ? conciergeErr.message : String(conciergeErr),
              });
            }
          })();

          await Promise.allSettled([conciergePromise, typingIndicatorPromise, liveUpdatesPromise]);
        } else {
          log.info("Duplicate or existing incoming message skipped", {
            providerMessageId: messageId,
            reason: ingestResult?.reason,
          });
        }
      }
    }
  }

  return new Response("OK", { status: 200 });
});
