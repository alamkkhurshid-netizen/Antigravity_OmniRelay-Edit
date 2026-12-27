import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";

export async function sendCarePassInvite({
  admin,
  organizationId,
  clinicName,
  patientName = "there",
  phone,
  siteUrl,
  existingPortalToken,
}: {
  admin: SupabaseClient;
  organizationId: string;
  clinicName: string;
  patientName?: string;
  phone: string;
  siteUrl: string;
  existingPortalToken?: string | null;
}): Promise<boolean> {
  const clinicCreds = await resolveClinicWhatsAppCredentials(admin, organizationId).catch(() => null);
  const phoneId = clinicCreds?.phoneNumberId || process.env.WHATSAPP_PHONE_ID;
  const waToken = clinicCreds?.accessToken || process.env.WHATSAPP_SYSTEM_TOKEN;
  const graphVersion = clinicCreds?.graphVersion || "v21.0";
  if (!phoneId || !waToken || !organizationId || !phone) return false;

  let cleanPhone = phone.replace(/\D/g, "");
  if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
  if (cleanPhone.length === 11 && cleanPhone.startsWith("0")) cleanPhone = `91${cleanPhone.slice(1)}`;
  if (cleanPhone.length < 11) return false;

  try {
    let portalToken = String(existingPortalToken ?? "").trim();
    if (!/^[a-f0-9]{64}$/.test(portalToken)) {
      const { data: access, error } = await admin.rpc("create_patient_portal_session", {
        p_organization_id: organizationId,
        p_phone: cleanPhone,
        p_scope: "all",
      });
      portalToken = String((access as Record<string, unknown> | null)?.token ?? "");
      if (error || !portalToken) return false;
    }

    const cleanName = patientName.trim() || "there";
    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneId}/messages`;
    const headers = {
      Authorization: `Bearer ${waToken}`,
      "Content-Type": "application/json",
    };

    const base = siteUrl.replace(/\/$/, "");
    const portalUrl = `${base}/patient?token=${portalToken}`;

    // 1. Primary: Approved Meta utility template (handles 3-var Care Pass template or 2-var fallback cleanly)
    const templateResp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: cleanPhone,
        type: "template",
        template: {
          name: "synthycon_care_pass_invite",
          language: { code: "en" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: cleanName },
                { type: "text", text: clinicName },
                { type: "text", text: portalUrl },
              ],
            },
          ],
        },
      }),
    });
    if (templateResp.ok) return true;

    const templateErr = await templateResp.json().catch(() => ({}));
    const errCode = Number((templateErr as any)?.error?.code ?? 0);
    if (errCode === 132000 || /parameters/i.test(String((templateErr as any)?.error?.message || ""))) {
      const twoVarResp = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: cleanPhone,
          type: "template",
          template: {
            name: "synthycon_care_pass_invite",
            language: { code: "en" },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: cleanName },
                  { type: "text", text: clinicName },
                ],
              },
            ],
          },
        }),
      });
      if (twoVarResp.ok) {
        await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: cleanPhone,
            type: "text",
            text: { body: `Open & install your Synthycon Care Pass here: ${portalUrl}` },
          }),
        }).catch(() => null);
        return true;
      }
    }

    // 2. Fallback while template approval is pending (works inside 24h WhatsApp session)
    const bodyText = `Hi ${cleanName}, thank you for booking with ${clinicName}. As an exclusive complimentary privilege from our clinic, your personal Synthycon Care Pass is active — manage bookings, Rx & alarms: ${portalUrl}`;

    const textResp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: cleanPhone,
        type: "text",
        text: { body: bodyText },
      }),
    });
    return textResp.ok;
  } catch {
    return false;
  }
}
