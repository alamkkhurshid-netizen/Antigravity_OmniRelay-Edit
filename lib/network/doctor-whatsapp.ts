import type { SupabaseClient } from "@supabase/supabase-js";
import { canSendMessage, recordAndDeduct } from "@/lib/billing/deduction-engine";

export type DoctorWhatsAppEvent = "doctor_doc_id_welcome" | "doctor_daily_roster_summary" | "doctor_queue";

export async function dispatchMetaWhatsApp({
  admin,
  organizationId,
  phoneId,
  toDigits,
  templateName,
  languageCode,
  bodyParams,
  fallbackText,
}: {
  admin: SupabaseClient;
  organizationId: string;
  phoneId: string;
  toDigits: string;
  templateName?: string | null;
  languageCode?: string | null;
  bodyParams?: string[];
  fallbackText: string;
}): Promise<boolean> {
  let accessToken: string | null = null;
  try {
    const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
      p_organization_id: organizationId,
      p_phone_number_id: phoneId,
    });
    if (typeof vaultToken === "string" && vaultToken.trim()) {
      accessToken = vaultToken.trim();
    }
  } catch {
    // fallback below
  }
  if (!accessToken) {
    accessToken = process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || null;
  }
  if (!accessToken) return false;

  const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";
  const payload = templateName
    ? {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode || "en" },
          components: [
            {
              type: "body",
              parameters: (bodyParams ?? []).map((text) => ({ type: "text", text: String(text) })),
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toDigits,
        type: "text",
        text: { preview_url: false, body: fallbackText },
      };

  try {
    const category = templateName ? "utility" : "service";
    try {
      const check = await canSendMessage(organizationId, category, "whatsapp", "IN");
      if (check && check.allowed === false) {
        console.warn(`[WhatsAppMeter] Blocked ${category} send for org=${organizationId}: ${check.reason}`);
        return false;
      }
    } catch {
      // Fail open on missing wallet RPC in legacy test workspaces
    }

    const res = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const eventId = `wa_${organizationId.slice(0, 8)}_${toDigits}_${Date.now()}`;
      void recordAndDeduct(organizationId, eventId, category, "whatsapp", "IN", 1).catch((err) => {
        console.warn("[WhatsAppMeter] Non-blocking deduction skipped:", err);
      });
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function queueDoctorWhatsAppMessage({
  admin,
  organizationId,
  doctorName,
  doctorPhone,
  eventType,
  bodyParams,
  fallbackText,
  source,
}: {
  admin: SupabaseClient;
  organizationId: string;
  doctorName: string;
  doctorPhone: string | null | undefined;
  eventType: DoctorWhatsAppEvent;
  bodyParams: string[];
  fallbackText: string;
  source: string;
}): Promise<boolean> {
  const digits = String(doctorPhone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return false;
  const waDigits = digits.length === 10 ? `91${digits}` : digits.length === 11 && digits.startsWith("0") ? `91${digits.slice(1)}` : digits;

  const [{ data: waConn }, { data: tpl }] = await Promise.all([
    admin
      .from("channel_connections")
      .select("external_phone_number_id")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .eq("status", "active")
      .limit(1)
      .maybeSingle(),
    admin
      .from("channel_message_templates")
      .select("provider_template_name, language_code")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .eq("event_type", eventType)
      .eq("status", "approved")
      .limit(1)
      .maybeSingle(),
  ]);

  if (!waConn?.external_phone_number_id) return false;

  const phoneId = waConn.external_phone_number_id;
  const { data: conv } = await admin
    .from("conversations")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("service", "whatsapp")
    .eq("contact_address", waDigits)
    .limit(1)
    .maybeSingle();

  let convId = conv?.id;
  if (!convId) {
    const made = await admin
      .from("conversations")
      .insert({
        organization_id: organizationId,
        service: "whatsapp",
        organization_address: phoneId,
        contact_address: waDigits,
        name: `Dr. ${doctorName}`,
        status: "active",
        ai_paused: true,
        extra: { source },
      })
      .select("id")
      .single();
    convId = made.data?.id;
  }

  const delivered = await dispatchMetaWhatsApp({
    admin,
    organizationId,
    phoneId,
    toDigits: waDigits,
    templateName: tpl?.provider_template_name,
    languageCode: tpl?.language_code,
    bodyParams,
    fallbackText,
  });

  if (!convId) return delivered;

  const nowIso = new Date().toISOString();
  const content = tpl?.provider_template_name
    ? {
        version: "1",
        type: "data",
        kind: "template",
        text: fallbackText,
        data: {
          name: tpl.provider_template_name,
          language: { code: tpl.language_code || "en" },
          components: [
            {
              type: "body",
              parameters: bodyParams.map((text) => ({ type: "text", text: String(text) })),
            },
          ],
        },
      }
    : {
        version: "1",
        type: "text",
        text: fallbackText,
      };

  await admin.from("messages").insert({
    organization_id: organizationId,
    conversation_id: convId,
    service: "whatsapp",
    organization_address: phoneId,
    contact_address: waDigits,
    direction: "outgoing",
    type: tpl?.provider_template_name ? "template" : "text",
    content,
    timestamp: nowIso,
    status: delivered ? "sent" : "failed",
  });

  return delivered;
}
