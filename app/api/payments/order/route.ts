import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildCashfreeReturnBridgeUrl } from "@/lib/billing/cashfree";

type PaymentIntent = {
  organization_id: string;
  booking_reference: string;
  manage_token: string;
  amount_paise: number;
  currency: string;
  expires_at: string;
  starts_at: string;
  ends_at: string;
  payment_mode: string;
};

type ClinicPaymentRuntime = {
  configured?: boolean;
  provider?: "razorpay" | "cashfree" | "upi_direct";
  settlement_mode?: "direct_byo" | "platform_split" | "direct_upi";
  status?: "test" | "live";
  public_key_id?: string | null;
  secret_key?: string | null;
  split_account_id?: string | null;
  platform_fee_bps?: number;
  upi_vpa?: string | null;
  upi_merchant_name?: string | null;
};

async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAdminClient().rpc(name, body);
  if (error) throw new Error(error.message || "Unable to reserve this appointment");
  return data as T;
}

export async function POST(request: Request) {
  try {
    const admin = createAdminClient();
    const input = (await request.json()) as Record<string, unknown>;
    const resourceId = String(input.resource_id ?? "").trim();
    if (resourceId) {
      const { data: visitingLink } = await admin
        .from("doctor_clinic_links")
        .select("id")
        .eq("resource_id", resourceId)
        .eq("status", "active")
        .eq("payment_mode", "pay_at_clinic")
        .limit(1)
        .maybeSingle();
      if (visitingLink) {
        return NextResponse.json(
          { error: "Visiting doctor consultations are Pay at Clinic only. Please select Pay at Clinic." },
          { status: 403 }
        );
      }
    }

    const intentArgs = {
      p_slug: String(input.slug ?? ""),
      p_resource_id: String(input.resource_id ?? ""),
      p_location_id: String(input.location_id ?? ""),
      p_service_id: String(input.service_id ?? ""),
      p_customer_name: String(input.customer_name ?? "").slice(0, 120),
      p_customer_phone: String(input.customer_phone ?? "").slice(0, 40),
      p_customer_email: String(input.customer_email ?? "").slice(0, 180),
      p_starts_at: String(input.starts_at ?? ""),
      p_notes: String(input.notes ?? "").slice(0, 500),
      p_selected_payment_mode: String(input.selected_payment_mode ?? ""),
      p_intake: {
        age: String(input.age ?? "").slice(0, 3),
        health_concern: String(input.health_concern ?? "").slice(0, 240),
        locality: String(input.locality ?? "").slice(0, 120),
        pincode: String(input.pincode ?? "").slice(0, 6),
        summary: String(input.summary ?? "").slice(0, 800),
        care_communications_consent: input.care_communications_consent === true,
        marketing_consent: input.marketing_consent === true,
      },
    };

    const existingRef = String(input.existing_booking_reference ?? "").trim().toUpperCase();
    const existingManageToken = String(input.existing_manage_token ?? "").trim();
    const voiceHandoffToken = String(input.voice_handoff_token ?? "").trim();
    let intent: PaymentIntent | null = null;

    if (existingRef && (existingManageToken || voiceHandoffToken)) {
      let apptRow: Record<string, any> | null = null;
      let resolvedManageToken = existingManageToken;

      if (existingManageToken) {
        const { data: booking } = await admin.rpc("get_customer_booking", {
          p_booking_reference: existingRef,
          p_manage_token: existingManageToken,
        });
        if (booking?.appointment_id) {
          const { data: row } = await admin
            .from("appointments")
            .select("id, organization_id, resource_id, location_id, service_id, starts_at, ends_at, status, hold_expires_at, metadata")
            .eq("id", String(booking.appointment_id))
            .maybeSingle();
          apptRow = row;
        }
      } else if (voiceHandoffToken) {
        const { data: hRow } = await admin.rpc("resolve_voice_payment_handoff", {
          p_token: voiceHandoffToken,
          p_booking_reference: existingRef,
        });
        const hObj = (hRow || {}) as Record<string, unknown>;
        const apptId = hObj.valid === true ? String(hObj.appointment_id ?? "") : "";
        if (apptId) {
          const { data: row } = await admin
            .from("appointments")
            .select("id, organization_id, resource_id, location_id, service_id, starts_at, ends_at, status, hold_expires_at, metadata")
            .eq("id", apptId)
            .eq("organization_id", String(hObj.organization_id ?? ""))
            .maybeSingle();
          if (row) {
            apptRow = row;
            // Issue fresh verified manage token bound strictly to this verified appointment_id
            const bytes = new Uint8Array(24);
            crypto.getRandomValues(bytes);
            resolvedManageToken = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
            const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(resolvedManageToken));
            const hashHex = `\\x${Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
            await admin
              .schema("private")
              .from("customer_booking_access")
              .update({ token_hash: hashHex } as any)
              .eq("appointment_id", row.id)
              .eq("booking_reference", existingRef);
          }
        }
      }

      if (!apptRow || apptRow.status !== "payment_pending") {
        return NextResponse.json({ error: "Voice slot hold has expired or is already confirmed." }, { status: 409 });
      }

      if (apptRow.resource_id && apptRow.organization_id) {
        const { data: visitingApptLink } = await admin
          .from("doctor_clinic_links")
          .select("id")
          .eq("organization_id", apptRow.organization_id)
          .eq("resource_id", apptRow.resource_id)
          .eq("status", "active")
          .eq("payment_mode", "pay_at_clinic")
          .limit(1)
          .maybeSingle();
        if (visitingApptLink) {
          return NextResponse.json(
            { error: "Visiting doctor consultations are Pay at Clinic only. Please select Pay at Clinic." },
            { status: 403 }
          );
        }
      }

      const mode = String(input.selected_payment_mode ?? "full_online") === "deposit_online" ? "deposit_online" : "full_online";
      const meta = (apptRow.metadata || {}) as Record<string, unknown>;
      const feePaise = Number(meta.fee_paise ?? 0);
      const depositPaise = Number(meta.deposit_paise ?? 0);
      const amountPaise = mode === "deposit_online" && depositPaise > 0 ? depositPaise : feePaise;
      if (!amountPaise || amountPaise <= 0) {
        return NextResponse.json({ error: "Consultation fee not configured for online checkout." }, { status: 400 });
      }

      const extendedExpiry = new Date(Math.max(Date.parse(String(apptRow.hold_expires_at || 0)), Date.now() + 10 * 60_000)).toISOString();
      await admin.from("appointments").update({ hold_expires_at: extendedExpiry, updated_at: new Date().toISOString() }).eq("id", apptRow.id);

      const { data: gw } = await admin
        .from("payment_gateway_connections")
        .select("provider, settlement_mode, split_account_id, upi_vpa")
        .eq("organization_id", apptRow.organization_id)
        .in("provider", ["razorpay", "cashfree", "upi_direct"])
        .in("status", ["test", "live"])
        .limit(1)
        .maybeSingle();

      await admin
        .from("booking_payments")
        .upsert(
          {
            organization_id: apptRow.organization_id,
            appointment_id: apptRow.id,
            provider: gw?.provider || "cashfree",
            settlement_mode: gw?.settlement_mode || "direct_byo",
            settled_to_account: gw?.split_account_id || gw?.upi_vpa || "clinic_direct",
            payment_mode: mode,
            amount_paise: amountPaise,
            status: "created",
            expires_at: extendedExpiry,
          } as any,
          { onConflict: "appointment_id" }
        );

      intent = {
        organization_id: String(apptRow.organization_id),
        booking_reference: existingRef,
        manage_token: resolvedManageToken,
        amount_paise: amountPaise,
        currency: "INR",
        expires_at: extendedExpiry,
        starts_at: String(apptRow.starts_at),
        ends_at: String(apptRow.ends_at),
        payment_mode: mode,
      };
    }

    const handoffToken = String(input.handoff_token ?? "");
    if (!intent) {
      intent = handoffToken
        ? ((
            await admin.rpc("create_whatsapp_handoff_payment_intent", {
              ...intentArgs,
              p_handoff_token: handoffToken,
              p_booking_contact_name: String(input.booking_contact_name ?? "").slice(0, 120),
              p_booking_contact_phone: String(input.booking_contact_phone ?? "").slice(0, 40),
              p_patient_relationship: String(input.patient_relationship ?? "self"),
              p_patient_date_of_birth: input.patient_date_of_birth || null,
            })
          ).data as PaymentIntent)
        : await rpc<PaymentIntent>("create_public_payment_intent_v3", intentArgs);
    }

    if (!intent) throw new Error("Unable to reserve this appointment");

    let orgId = intent.organization_id;
    if (!orgId) {
      const { data: bp } = await admin
        .from("booking_pages")
        .select("organization_id")
        .eq("slug", String(input.slug ?? "").trim().toLowerCase())
        .maybeSingle();
      orgId = String(bp?.organization_id ?? "");
    }

    const { data: runtimeRaw } = orgId
      ? await admin.rpc("get_clinic_payment_runtime_config", { p_organization_id: orgId })
      : { data: null };
    const runtime = (runtimeRaw || {}) as ClinicPaymentRuntime;

    if (!runtime.configured) {
      return NextResponse.json(
        { error: "Clinic online payment settlement is not connected yet." },
        { status: 503 }
      );
    }

    // --- PATH A: DIRECT CLINIC UPI (0% fee QR + Intent + UTR) ---
    if (runtime.provider === "upi_direct" && runtime.upi_vpa) {
      const amountInr = (intent.amount_paise / 100).toFixed(2);
      const pn = encodeURIComponent(runtime.upi_merchant_name || "Clinic Consultation");
      const pa = encodeURIComponent(runtime.upi_vpa);
      const tr = encodeURIComponent(intent.booking_reference);
      const tn = encodeURIComponent(`Consultation ${intent.booking_reference}`);
      const upiUri = `upi://pay?pa=${pa}&pn=${pn}&am=${amountInr}&cu=INR&tr=${tr}&tn=${tn}`;

      await rpc<void>("attach_public_payment_order", {
        p_booking_reference: intent.booking_reference,
        p_manage_token: intent.manage_token,
        p_provider_order_id: `UPI_${intent.booking_reference}`,
      });

      return NextResponse.json(
        {
          gateway: "upi_direct",
          upi_uri: upiUri,
          upi_vpa: runtime.upi_vpa,
          upi_merchant_name: runtime.upi_merchant_name || "Clinic",
          order_id: `UPI_${intent.booking_reference}`,
          amount: intent.amount_paise,
          currency: intent.currency,
          booking_reference: intent.booking_reference,
          manage_token: intent.manage_token,
          expires_at: intent.expires_at,
          starts_at: intent.starts_at,
          ends_at: intent.ends_at,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // --- PATH B: CASHFREE (Direct BYO Clinic Keys OR Platform Easy Split) ---
    if (runtime.provider === "cashfree") {
      const appId =
        runtime.settlement_mode === "direct_byo" ? runtime.public_key_id : process.env.CASHFREE_APP_ID;
      const secretKey =
        runtime.settlement_mode === "direct_byo" ? runtime.secret_key : process.env.CASHFREE_SECRET_KEY;

      if (!appId || !secretKey) {
        return NextResponse.json({ error: "Hospital Cashfree credentials are incomplete." }, { status: 503 });
      }
      if (runtime.settlement_mode === "platform_split" && !runtime.split_account_id) {
        return NextResponse.json({ error: "Cashfree Split Vendor ID missing." }, { status: 503 });
      }

      const cfBase = runtime.status === "test" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
      const orderId = `CF_${intent.booking_reference}_${Date.now().toString(36).slice(-4)}`;
      const amountInr = Number((intent.amount_paise / 100).toFixed(2));
      const feeBps = Math.max(0, Number(runtime.platform_fee_bps ?? 0));
      const splitAmountInr = Number(((intent.amount_paise * (10000 - feeBps)) / 10000 / 100).toFixed(2));

      const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
      const cfPayload: Record<string, unknown> = {
        order_id: orderId,
        order_amount: amountInr,
        order_currency: "INR",
        customer_details: {
          customer_id: intent.booking_reference,
          customer_name: String(input.customer_name ?? "Patient").slice(0, 60) || "Patient",
          customer_phone: String(input.customer_phone ?? "").replace(/\D/g, "").slice(-10) || "9999999999",
          customer_email: String(input.customer_email ?? "").includes("@")
            ? String(input.customer_email)
            : "patient@synthycon.com",
        },
        order_meta: {
          return_url: buildCashfreeReturnBridgeUrl(`${siteOrigin}/booking/pay/${encodeURIComponent(intent.booking_reference)}?token=${encodeURIComponent(intent.manage_token)}`),
          notify_url: `${siteOrigin}/api/billing/webhook`,
        },
        ...(runtime.settlement_mode === "platform_split" && runtime.split_account_id
          ? { order_splits: [{ vendor_id: runtime.split_account_id, amount: splitAmountInr }] }
          : {}),
        order_note: `Booking ${intent.booking_reference}`,
      };

      const cfRes = await fetch(`${cfBase}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-id": appId,
          "x-client-secret": secretKey,
          "x-api-version": "2023-08-01",
        },
        body: JSON.stringify(cfPayload),
      });
      const cfJson = (await cfRes.json().catch(() => null)) as {
        payment_session_id?: string;
        order_id?: string;
        message?: string;
      } | null;
      if (!cfRes.ok || !cfJson?.payment_session_id) {
        throw new Error(cfJson?.message || "Cashfree could not create the payment order");
      }

      await rpc<void>("attach_public_payment_order", {
        p_booking_reference: intent.booking_reference,
        p_manage_token: intent.manage_token,
        p_provider_order_id: orderId,
      });

      return NextResponse.json(
        {
          gateway: "cashfree",
          mode: runtime.status === "test" ? "sandbox" : "production",
          payment_session_id: cfJson.payment_session_id,
          order_id: orderId,
          amount: intent.amount_paise,
          currency: intent.currency,
          booking_reference: intent.booking_reference,
          manage_token: intent.manage_token,
          expires_at: intent.expires_at,
          starts_at: intent.starts_at,
          ends_at: intent.ends_at,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // --- PATH C: RAZORPAY (Direct BYO Clinic Keys OR Platform Razorpay Route Transfers) ---
    const isDirectByo = runtime.settlement_mode === "direct_byo";
    const keyId = isDirectByo ? runtime.public_key_id : process.env.RAZORPAY_KEY_ID;
    const keySecret = isDirectByo ? runtime.secret_key : process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Online payment credentials are not configured." }, { status: 503 });
    }
    if (!isDirectByo && (!runtime.split_account_id || !runtime.split_account_id.startsWith("acc_"))) {
      return NextResponse.json(
        { error: "Clinic settlement account is required so patient funds settle directly to the hospital." },
        { status: 503 }
      );
    }

    const feeBps = Math.max(0, Number(runtime.platform_fee_bps ?? 0));
    const transferAmount = Math.max(100, intent.amount_paise - Math.round((intent.amount_paise * feeBps) / 10000));

    const orderBody: Record<string, unknown> = {
      amount: intent.amount_paise,
      currency: intent.currency,
      receipt: intent.booking_reference,
      notes: { booking_reference: intent.booking_reference, source: "Synthycon", organization_id: orgId },
      ...(!isDirectByo && runtime.split_account_id
        ? {
            transfers: [
              {
                account: runtime.split_account_id,
                amount: transferAmount,
                currency: intent.currency,
                on_hold: 0,
                notes: { booking_reference: intent.booking_reference, clinic_org_id: orgId },
              },
            ],
          }
        : {}),
    };

    const orderResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      },
      body: JSON.stringify(orderBody),
    });
    const orderData = (await orderResponse.json().catch(() => null)) as {
      id: string;
      amount: number;
      currency: string;
      error?: { description?: string };
    } | null;
    if (!orderResponse.ok || !orderData?.id) {
      throw new Error(orderData?.error?.description || "Razorpay could not create the payment order");
    }

    await rpc<void>("attach_public_payment_order", {
      p_booking_reference: intent.booking_reference,
      p_manage_token: intent.manage_token,
      p_provider_order_id: orderData.id,
    });

    return NextResponse.json(
      {
        gateway: "razorpay",
        settlement_mode: runtime.settlement_mode,
        key_id: keyId,
        order_id: orderData.id,
        amount: intent.amount_paise,
        currency: intent.currency,
        booking_reference: intent.booking_reference,
        manage_token: intent.manage_token,
        expires_at: intent.expires_at,
        starts_at: intent.starts_at,
        ends_at: intent.ends_at,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to start payment" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
