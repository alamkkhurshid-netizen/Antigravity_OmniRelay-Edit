import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveClinicWhatsAppCredentials } from "./meta-template-sync";
import {
  EXPRESS_BOOKING_FLOW_DEFINITION,
  EXPRESS_BOOKING_FLOW_NAME,
} from "./flow-crypto";

export * from "./flow-crypto";

export async function getOrCreatePlatformFlowKeys(
  admin: SupabaseClient
): Promise<{ publicKeyPem: string; privateKeyPem: string }> {
  const envPriv = (process.env.WHATSAPP_FLOW_RSA_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  const envPub = (process.env.WHATSAPP_FLOW_RSA_PUBLIC_KEY || "").replace(/\\n/g, "\n").trim();
  if (envPriv && envPub) {
    return { publicKeyPem: envPub, privateKeyPem: envPriv };
  }

  const { data: existing } = await admin.rpc("get_or_set_whatsapp_flow_keys", {});
  const row = (existing || {}) as { public_key_pem?: string; private_key_pem?: string };
  if (row.public_key_pem && row.private_key_pem) {
    return { publicKeyPem: row.public_key_pem, privateKeyPem: row.private_key_pem };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const { data: saved } = await admin.rpc("get_or_set_whatsapp_flow_keys", {
    p_public_key_pem: publicKey,
    p_private_key_pem: privateKey,
  });
  const savedRow = (saved || {}) as { public_key_pem?: string; private_key_pem?: string };
  return {
    publicKeyPem: savedRow.public_key_pem || publicKey,
    privateKeyPem: savedRow.private_key_pem || privateKey,
  };
}

/**
 * Registers encryption public key on the WABA phone + creates/publishes the
 * Express Booking Flow cleanly. Never throws/blocks onboarding on Meta restrictions.
 */
export async function provisionWhatsAppBookingFlowForOrg(
  admin: SupabaseClient,
  organizationId: string
): Promise<{ provisioned: boolean; flowId?: string; status: string; reason?: string }> {
  try {
    const creds = await resolveClinicWhatsAppCredentials(admin, organizationId);
    if (!creds) {
      return { provisioned: false, status: "not_connected", reason: "WhatsApp credentials unavailable" };
    }

    const { publicKeyPem } = await getOrCreatePlatformFlowKeys(admin);
    const appOrigin = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(
      /\/+$/,
      ""
    );
    const endpointUri = `${appOrigin}/api/whatsapp/flow-exchange`;

    // 1. Register encryption public key on the clinic phone number
    const encRes = await fetch(
      `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.phoneNumberId)}/whatsapp_business_encryption`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ business_public_key: publicKeyPem }),
      }
    );
    if (!encRes.ok) {
      const errJson = (await encRes.json().catch(() => ({}))) as { error?: { message?: string } };
      const reason = errJson?.error?.message || `Meta encryption upload failed (${encRes.status})`;
      await admin
        .from("whatsapp_booking_settings")
        .update({ whatsapp_flow_status: "fallback_interactive", updated_at: new Date().toISOString() })
        .eq("organization_id", organizationId);
      return { provisioned: false, status: "fallback_interactive", reason };
    }

    // 2. Check existing flows on WABA
    const listRes = await fetch(
      `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.wabaId)}/flows?fields=id,name,status`,
      { headers: { Authorization: `Bearer ${creds.accessToken}` } }
    );
    const listJson = (await listRes.json().catch(() => ({}))) as {
      data?: Array<{ id: string; name: string; status: string }>;
    };
    const existingFlow = (listJson.data || []).find((f) => f.name === EXPRESS_BOOKING_FLOW_NAME);

    let flowId = existingFlow?.id || "";
    let flowStatus = String(existingFlow?.status || "DRAFT").toUpperCase();

    if (!flowId) {
      const createRes = await fetch(
        `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.wabaId)}/flows`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${creds.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: EXPRESS_BOOKING_FLOW_NAME,
            categories: ["APPOINTMENT_BOOKING"],
            endpoint_uri: endpointUri,
          }),
        }
      );
      const createJson = (await createRes.json().catch(() => ({}))) as {
        id?: string;
        error?: { message?: string };
      };
      if (!createRes.ok || !createJson.id) {
        const reason = createJson?.error?.message || `Meta Flow create failed (${createRes.status})`;
        await admin
          .from("whatsapp_booking_settings")
          .update({ whatsapp_flow_status: "fallback_interactive", updated_at: new Date().toISOString() })
          .eq("organization_id", organizationId);
        return { provisioned: false, status: "fallback_interactive", reason };
      }
      flowId = createJson.id;
      flowStatus = "DRAFT";
    }

    // 3. Upload flow.json when DRAFT
    if (flowStatus === "DRAFT") {
      const formData = new FormData();
      formData.append("name", "flow.json");
      formData.append("asset_type", "FLOW_JSON");
      formData.append(
        "file",
        new Blob([JSON.stringify(EXPRESS_BOOKING_FLOW_DEFINITION)], { type: "application/json" }),
        "flow.json"
      );

      const assetRes = await fetch(
        `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(flowId)}/assets`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${creds.accessToken}` },
          body: formData,
        }
      );
      if (!assetRes.ok) {
        const errJson = (await assetRes.json().catch(() => ({}))) as { error?: { message?: string } };
        return {
          provisioned: false,
          flowId,
          status: "draft",
          reason: errJson?.error?.message || `Meta Flow asset upload failed (${assetRes.status})`,
        };
      }

      // 4. Publish Flow
      const pubRes = await fetch(
        `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(flowId)}/publish`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${creds.accessToken}` },
        }
      );
      if (pubRes.ok) {
        flowStatus = "PUBLISHED";
      }
    }

    const dbStatus = flowStatus === "PUBLISHED" ? "published" : "draft";
    await admin
      .from("whatsapp_booking_settings")
      .update({
        whatsapp_flow_id: flowId,
        whatsapp_flow_status: dbStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId);

    return {
      provisioned: dbStatus === "published",
      flowId,
      status: dbStatus,
    };
  } catch (err) {
    return {
      provisioned: false,
      status: "fallback_interactive",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
