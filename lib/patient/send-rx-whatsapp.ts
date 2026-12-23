import type { SupabaseClient } from "@supabase/supabase-js";
import { sendCarePassInvite } from "./send-care-pass-invite";

export function normalizeIndianWhatsAppPhone(raw: string): string {
  let clean = (raw || "").replace(/\D/g, "");
  if (clean.length === 10) clean = `91${clean}`;
  if (clean.length === 11 && clean.startsWith("0")) clean = `91${clean.slice(1)}`;
  return clean;
}

export async function dispatchPatientVaultWhatsapp({
  admin,
  organizationId,
  organizationName,
  patientName,
  rawPhone,
  doctorName,
  siteUrlFallback,
  rxNumber,
  medicinesSummary,
  customMessage,
}: {
  admin: SupabaseClient;
  organizationId: string;
  organizationName: string;
  patientName?: string | null;
  rawPhone: string;
  doctorName?: string | null;
  siteUrlFallback?: string;
  rxNumber?: string | null;
  medicinesSummary?: string | null;
  customMessage?: string | null;
}): Promise<{
  ok: boolean;
  portalUrl?: string;
  token?: string;
  phone?: string;
  deliveryStatus: "sent" | "queued";
  deliveryMode: "direct" | "template_care_pass_invite" | "template_required";
  errorDetail: string | null;
  message?: string;
}> {
  const cleanPhone = normalizeIndianWhatsAppPhone(rawPhone);
  if (cleanPhone.length < 10) {
    return {
      ok: false,
      deliveryStatus: "queued",
      deliveryMode: "template_required",
      errorDetail: "Valid patient phone number is required.",
    };
  }

  const { data: access, error: accessErr } = await admin.rpc("create_patient_portal_session", {
    p_organization_id: organizationId,
    p_phone: cleanPhone,
    p_scope: "all",
  });

  if (accessErr || !access?.token) {
    return {
      ok: false,
      deliveryStatus: "queued",
      deliveryMode: "template_required",
      errorDetail: accessErr?.message || "Failed to generate patient portal token.",
    };
  }

  const { data: settings } = await admin
    .from("whatsapp_booking_settings")
    .select("patient_portal_base_url")
    .eq("organization_id", organizationId)
    .maybeSingle();

  const baseUrl = (
    settings?.patient_portal_base_url?.replace(/\/$/, "") ||
    process.env.NEXT_PUBLIC_APP_URL ||
    siteUrlFallback ||
    "https://care.synthycon.com"
  ).replace(/\/$/, "");

  const portalUrl = `${baseUrl}/patient?token=${access.token}`;
  const cleanPatient = (patientName || "").trim() || "Patient";
  const docDisplay = doctorName?.trim()
    ? `Dr. ${doctorName.trim().replace(/^dr\.?\s+/i, "")}`
    : "your doctor";

  let text: string;
  if (customMessage?.trim()) {
    text = `${customMessage.trim()}\n\nView full Digital Rx & medicine alarms:\n${portalUrl}`;
  } else if (rxNumber && medicinesSummary) {
    text =
      `*Digital Prescription — ${organizationName}*\n` +
      `Rx ID: *${rxNumber}* · ${docDisplay}\n` +
      `Patient: ${cleanPatient}\n\n` +
      `*Medicines:*\n${medicinesSummary}\n\n` +
      `View your full 2-page Digital Rx, schedule & daily medicine alarms:\n${portalUrl}`;
  } else {
    text = `Hello ${cleanPatient}, ${docDisplay} has updated your clinical records. Access your personal Digital Health Vault to view your prescription, reports, and connect for urgent follow-up care:\n\n${portalUrl}\n\n💡 Tip: Tap "Install App / Add to Home Screen" to keep your health records easily accessible on your phone.`;
  }

  let deliveryStatus: "sent" | "queued" = "queued";
  let deliveryMode: "direct" | "template_care_pass_invite" | "template_required" = "direct";
  let errorDetail: string | null = null;

  try {
    const { data: connection } = await admin
      .from("channel_connections")
      .select("external_phone_number_id,status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .maybeSingle();

    const phoneId = connection?.external_phone_number_id || process.env.WHATSAPP_PHONE_ID || "";
    if (phoneId) {
      let accessToken: string | null = null;
      try {
        const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
          p_organization_id: organizationId,
          p_phone_number_id: phoneId,
        });
        if (typeof vaultToken === "string" && vaultToken.length > 0) accessToken = vaultToken;
      } catch {}

      if (!accessToken) {
        accessToken = process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || null;
      }

      if (accessToken) {
        const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";
        const res = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: cleanPhone,
            type: "text",
            text: { preview_url: false, body: text },
          }),
        });

        const metaRes = await res.json().catch(() => ({}));
        if (res.ok && metaRes.messages?.[0]?.id) {
          deliveryStatus = "sent";
        } else {
          // Outside 24h Meta session window: fall back to approved Care Pass template
          const templateSent = await sendCarePassInvite({
            admin,
            organizationId,
            clinicName: organizationName || "Synthycon Clinic",
            patientName: cleanPatient,
            phone: cleanPhone,
            siteUrl: baseUrl,
            existingPortalToken: String(access.token),
          });
          if (templateSent) {
            deliveryStatus = "sent";
            deliveryMode = "template_care_pass_invite";
          } else {
            deliveryMode = "template_required";
            errorDetail = metaRes?.error?.message || "Delivery requires template or active 24h session.";
          }
        }
      } else {
        errorDetail = "WhatsApp access token not configured for clinic.";
      }
    } else {
      errorDetail = "WhatsApp channel phone number is not connected.";
    }
  } catch (err: any) {
    errorDetail = err?.message || "WhatsApp send exception";
  }

  return {
    ok: true,
    portalUrl,
    token: access.token,
    phone: cleanPhone,
    deliveryStatus,
    deliveryMode,
    errorDetail,
    message: text,
  };
}
