import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";

export interface ExpressPaymentLinkInput {
  organizationId: string;
  bookingReference: string;
  manageToken: string;
  amountPaise: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  doctorName?: string | null;
  paymentMode: string;
}

export interface ExpressPaymentLinkResult {
  paymentUrl: string;
  providerOrderId: string;
  gateway: string;
  isGatewayDirectLink: boolean;
}

/**
 * Generates a 1-tap Cashfree Payment Link (`/pg/links`) directly for WhatsApp reservations,
 * falling back cleanly to Synthycon's pre-authenticated `/booking/pay/[ref]?token=...` checkout
 * for split settlements, Razorpay, or direct UPI.
 */
export async function createExpressBookingPaymentLink(
  admin: SupabaseClient,
  input: ExpressPaymentLinkInput
): Promise<ExpressPaymentLinkResult> {
  const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
  const fallbackUrl = `${siteOrigin}/booking/pay/${encodeURIComponent(input.bookingReference)}?token=${encodeURIComponent(input.manageToken)}`;

  const { data: runtimeRaw } = await admin.rpc("get_clinic_payment_runtime_config", {
    p_organization_id: input.organizationId,
  });
  const runtime = (runtimeRaw || {}) as {
    configured?: boolean;
    provider?: string;
    settlement_mode?: string;
    status?: string;
    public_key_id?: string | null;
    secret_key?: string | null;
  };

  if (!runtime.configured) {
    return {
      paymentUrl: fallbackUrl,
      providerOrderId: input.bookingReference,
      gateway: "unconfigured",
      isGatewayDirectLink: false,
    };
  }

  if (runtime.provider === "cashfree" && runtime.settlement_mode !== "platform_split") {
    const appId = runtime.settlement_mode === "direct_byo" ? runtime.public_key_id : process.env.CASHFREE_APP_ID;
    const secretKey = runtime.settlement_mode === "direct_byo" ? runtime.secret_key : process.env.CASHFREE_SECRET_KEY;

    if (appId && secretKey) {
      const cfBase = runtime.status === "test" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
      const linkId = `LNK_${input.bookingReference}_${randomUUID().slice(0, 8)}`;
      const amountInr = Number((Math.max(100, input.amountPaise) / 100).toFixed(2));
      const cleanPhone = input.customerPhone.replace(/\D/g, "").slice(-10) || "9999999999";
      // Cashfree Links enforces minimum expiry ~16 min ahead cleanly across accounts
      const expiryIso = new Date(Date.now() + 18 * 60_000).toISOString();

      try {
        const res = await fetch(`${cfBase}/links`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-client-id": appId,
            "x-client-secret": secretKey,
            "x-api-version": "2023-08-01",
          },
          body: JSON.stringify({
            link_id: linkId,
            link_amount: amountInr,
            link_currency: "INR",
            link_purpose: `Consultation ${input.bookingReference}${input.doctorName ? ` with ${input.doctorName}` : ""}`.slice(0, 100),
            link_expiry_time: expiryIso,
            link_notify: { send_sms: false, send_email: false },
            customer_details: {
              customer_name: input.customerName.slice(0, 60) || "Patient",
              customer_phone: cleanPhone,
              customer_email:
                input.customerEmail && input.customerEmail.includes("@") ? input.customerEmail : "patient@synthycon.com",
            },
            link_meta: {
              notify_url: `${siteOrigin}/api/billing/webhook`,
              return_url: fallbackUrl,
            },
          }),
          signal: AbortSignal.timeout(10000),
        });
        const cfJson = (await res.json().catch(() => null)) as {
          link_url?: string;
          link_id?: string;
        } | null;

        if (res.ok && cfJson?.link_url) {
          const finalLinkId = cfJson.link_id || linkId;
          const { error: attachErr } = await admin.rpc("attach_public_payment_order", {
            p_booking_reference: input.bookingReference,
            p_manage_token: input.manageToken,
            p_provider_order_id: finalLinkId,
          });
          if (attachErr) {
            console.warn("[BookingPaymentLink] attach_public_payment_order failed; falling back:", attachErr.message);
            return {
              paymentUrl: fallbackUrl,
              providerOrderId: input.bookingReference,
              gateway: runtime.provider || "cashfree",
              isGatewayDirectLink: false,
            };
          }
          return {
            paymentUrl: cfJson.link_url,
            providerOrderId: finalLinkId,
            gateway: "cashfree",
            isGatewayDirectLink: true,
          };
        }
      } catch {
        // Fallback smoothly to pre-authenticated Synthycon Pay page
      }
    }
  }

  return {
    paymentUrl: fallbackUrl,
    providerOrderId: input.bookingReference,
    gateway: runtime.provider || "cashfree",
    isGatewayDirectLink: false,
  };
}

/**
 * Dispatches an outbound WhatsApp text/interactive message using the tenant's
 * verified Meta Cloud credentials and records it cleanly in public.messages.
 */
export async function dispatchWhatsAppMessageForOrg(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    recipientPhone: string;
    bodyText: string;
    buttons?: Array<{ id: string; title: string }>;
    footer?: string;
    source?: string;
  }
): Promise<boolean> {
  const creds = await resolveClinicWhatsAppCredentials(admin, params.organizationId);
  if (!creds) return false;

  const digits = params.recipientPhone.replace(/\D/g, "");
  const toPhone = digits.length === 10 ? `91${digits}` : digits;
  if (toPhone.length < 10) return false;

  const interactivePayload =
    params.buttons && params.buttons.length > 0
      ? {
          type: "button",
          body: { text: params.bodyText.slice(0, 1024) },
          ...(params.footer ? { footer: { text: params.footer.slice(0, 60) } } : {}),
          action: {
            buttons: params.buttons.slice(0, 3).map((b) => ({
              type: "reply",
              reply: { id: b.id, title: b.title.slice(0, 20) },
            })),
          },
        }
      : null;

  const graphUrl = `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.phoneNumberId)}/messages`;

  let res = await fetch(graphUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${creds.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(
      interactivePayload
        ? {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: toPhone,
            type: "interactive",
            interactive: interactivePayload,
          }
        : {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: toPhone,
            type: "text",
            text: { preview_url: false, body: params.bodyText },
          }
    ),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok && interactivePayload) {
    res = await fetch(graphUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "text",
        text: { preview_url: false, body: params.bodyText },
      }),
      signal: AbortSignal.timeout(10000),
    });
  }

  const metaJson = (await res.json().catch(() => ({}))) as { messages?: Array<{ id?: string }> };
  const wamid = metaJson?.messages?.[0]?.id || null;

  try {
    const { data: conv } = await admin
      .from("conversations")
      .select("id")
      .eq("organization_id", params.organizationId)
      .eq("service", "whatsapp")
      .eq("contact_address", toPhone)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (conv?.id) {
      const nowIso = new Date().toISOString();
      await admin.from("messages").insert({
        organization_id: params.organizationId,
        conversation_id: conv.id,
        organization_address: creds.phoneNumberId,
        contact_address: toPhone,
        service: "whatsapp",
        direction: "outgoing",
        external_id: wamid,
        content: interactivePayload
          ? { version: "1", type: "data", kind: "interactive", text: params.bodyText, data: interactivePayload }
          : { version: "1", type: "text", kind: "text", text: params.bodyText },
        status: {
          accepted: Boolean(wamid),
          sent: nowIso,
          source: params.source || "booking_concierge",
        },
        timestamp: nowIso,
      });
    }
  } catch {
    // Non-blocking audit log
  }

  return res.ok && Boolean(wamid);
}
