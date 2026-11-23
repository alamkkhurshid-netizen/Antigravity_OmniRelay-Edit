import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const payload = await request.json().catch(() => ({})) as {
      appointmentId?: string;
      phone?: string;
      patientName?: string;
      doctorName?: string;
    };

    let rawPhone = payload.phone?.trim() || "";
    const appointmentId = payload.appointmentId?.trim() || "";
    let patientName = payload.patientName?.trim() || "";
    let doctorName = payload.doctorName?.trim() || "";

    const admin = createAdminClient();

    // If appointmentId is supplied, retrieve phone & doctor if missing
    if (appointmentId && (!rawPhone || !doctorName || !patientName)) {
      const { data: appt } = await admin
        .from("appointments")
        .select("customer_name, customer_phone, resource:booking_resources(name)")
        .eq("id", appointmentId)
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (appt) {
        if (!rawPhone && appt.customer_phone) rawPhone = appt.customer_phone;
        if (!patientName && appt.customer_name) patientName = appt.customer_name;
        if (!doctorName && (appt.resource as any)?.name) doctorName = (appt.resource as any).name;
      }
    }

    if (!rawPhone) {
      return NextResponse.json({ error: "Patient phone number is required." }, { status: 400 });
    }

    let cleanPhone = rawPhone.replace(/\D/g, "");
    if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
    if (cleanPhone.length === 11 && cleanPhone.startsWith("0")) cleanPhone = `91${cleanPhone.slice(1)}`;

    // Create secure patient portal session
    const { data: access, error: accessErr } = await admin.rpc("create_patient_portal_session", {
      p_organization_id: organization.id,
      p_phone: cleanPhone,
      p_scope: "all",
    });

    if (accessErr) {
      return NextResponse.json({ error: accessErr.message }, { status: 500 });
    }

    if (!access?.token) {
      return NextResponse.json({ error: "Failed to generate patient portal token." }, { status: 500 });
    }

    // Determine Base URL
    const { data: settings } = await admin
      .from("whatsapp_booking_settings")
      .select("patient_portal_base_url")
      .eq("organization_id", organization.id)
      .maybeSingle();

    let baseUrl = settings?.patient_portal_base_url?.replace(/\/$/, "");
    if (!baseUrl) {
      baseUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin || "https://app.omnirelay.in";
    }

    const portalUrl = `${baseUrl}/patient?token=${access.token}`;
    const docDisplay = doctorName ? `Dr. ${doctorName}` : "your doctor";

    const text = `Hello ${patientName || "Patient"}, ${docDisplay} has updated your clinical records. Access your personal Digital Health Vault to view your prescription, reports, and connect for urgent follow-up care:\n\n${portalUrl}\n\n💡 Tip: Tap "Install App / Add to Home Screen" to keep your health records easily accessible on your phone.`;

    // Attempt WhatsApp delivery
    let deliveryStatus = "queued";
    let deliveryMode = "direct";
    let errorDetail: string | null = null;

    try {
      const { data: connection } = await admin
        .from("channel_connections")
        .select("external_phone_number_id,status,display_address")
        .eq("organization_id", organization.id)
        .eq("channel", "whatsapp")
        .maybeSingle();

      if (connection?.external_phone_number_id) {
        const phoneId = connection.external_phone_number_id;
        let accessToken: string | null = null;

        try {
          const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
            p_organization_id: organization.id,
            p_phone_number_id: phoneId,
          });
          if (typeof vaultToken === "string" && vaultToken.length > 0) accessToken = vaultToken;
        } catch {}

        if (!accessToken) {
          accessToken = process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || null;
        }

        if (accessToken) {
          // Send via Meta Graph API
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

          const metaRes = await res.json();
          if (res.ok && metaRes.messages?.[0]?.id) {
            deliveryStatus = "sent";
          } else {
            deliveryMode = "template_required";
            errorDetail = metaRes?.error?.message || "Delivery requires template or closed window.";
          }
        }
      }
    } catch (sendErr: any) {
      errorDetail = sendErr?.message || "WhatsApp send exception";
    }

    return NextResponse.json({
      ok: true,
      portalUrl,
      token: access.token,
      phone: cleanPhone,
      deliveryStatus,
      deliveryMode,
      errorDetail,
      message: text,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to dispatch portal link" }, { status: 500 });
  }
}
