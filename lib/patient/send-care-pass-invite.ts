import type { SupabaseClient } from "@supabase/supabase-js";

export async function sendCarePassInvite({
  admin,
  organizationId,
  clinicName,
  phone,
  siteUrl,
}: {
  admin: SupabaseClient;
  organizationId: string;
  clinicName: string;
  phone: string;
  siteUrl: string;
}): Promise<boolean> {
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const waToken = process.env.WHATSAPP_SYSTEM_TOKEN;
  if (!phoneId || !waToken || !organizationId || !phone) return false;

  let cleanPhone = phone.replace(/\D/g, "");
  if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
  if (cleanPhone.length === 11 && cleanPhone.startsWith("0")) cleanPhone = `91${cleanPhone.slice(1)}`;
  if (cleanPhone.length < 11) return false;

  try {
    const { data: access, error } = await admin.rpc("create_patient_portal_session", {
      p_organization_id: organizationId,
      p_phone: cleanPhone,
      p_scope: "all",
    });
    const portalToken = String((access as Record<string, unknown> | null)?.token ?? "");
    if (error || !portalToken) return false;

    const base = siteUrl.replace(/\/$/, "");
    const portalUrl = `${base}/patient?token=${portalToken}`;
    const bodyText = `${clinicName} offers you Synthycon Care Pass to manage bookings, Rx & alarms — tap to open & install: ${portalUrl}`;

    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: cleanPhone,
        type: "text",
        text: { body: bodyText },
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
