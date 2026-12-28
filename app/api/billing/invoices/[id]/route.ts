import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildGstInvoiceData, renderInvoiceHtml } from "@/lib/billing/invoice";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const admin = createAdminClient();

    // Find transaction in billing.wallet_transactions
    let tx = null;
    if (id === "latest") {
      const { getWorkspace } = await import("@/lib/workspace");
      const { organization } = await getWorkspace().catch(() => ({ organization: null }));
      if (organization) {
        const { data: latestTx } = await admin
          .schema("billing")
          .from("wallet_transactions")
          .select("id, organization_id, amount_paise, gst_amount_paise, razorpay_payment_id, razorpay_order_id, invoice_number, status, created_at, metadata")
          .eq("organization_id", organization.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        tx = latestTx;
      }
    } else {
      if (!/^[a-zA-Z0-9_-]{4,80}$/.test(id)) {
        return NextResponse.json({ error: "Invalid invoice identifier format." }, { status: 400 });
      }
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
      const walletOrFilter = isUuid
        ? `id.eq.${id},invoice_number.eq.${id},razorpay_order_id.eq.${id},razorpay_payment_id.eq.${id}`
        : `invoice_number.eq.${id},razorpay_order_id.eq.${id},razorpay_payment_id.eq.${id}`;
      const { data: foundTx } = await admin
        .schema("billing")
        .from("wallet_transactions")
        .select("id, organization_id, amount_paise, gst_amount_paise, razorpay_payment_id, razorpay_order_id, invoice_number, status, created_at, metadata")
        .eq("status", "completed")
        .or(walletOrFilter)
        .maybeSingle();
      tx = foundTx;

      // Also support SaaS subscription order IDs from saas_billing_orders (zero extra storage)
      if (!tx) {
        const saasOrFilter = isUuid ? `id.eq.${id},provider_order_id.eq.${id}` : `provider_order_id.eq.${id}`;
        const { data: saasOrder } = await admin
          .from("saas_billing_orders")
          .select("id, organization_id, plan_id, amount_paise, base_amount_paise, gst_amount_paise, customer_gstin, provider_order_id, provider_payment_id, status, paid_at, created_at")
          .eq("status", "paid")
          .or(saasOrFilter)
          .maybeSingle();
        if (saasOrder) {
          const totalPaise = saasOrder.amount_paise || 0;
          const basePaise = saasOrder.base_amount_paise ?? Math.round(totalPaise / 1.18);
          const gstPaise = saasOrder.gst_amount_paise ?? (totalPaise - basePaise);
          tx = {
            id: saasOrder.id,
            organization_id: saasOrder.organization_id,
            amount_paise: basePaise,
            gst_amount_paise: gstPaise,
            razorpay_payment_id: saasOrder.provider_payment_id || saasOrder.id,
            razorpay_order_id: saasOrder.provider_order_id,
            invoice_number: `SYN-${new Date(saasOrder.paid_at || saasOrder.created_at).getFullYear()}-${saasOrder.id.slice(0, 8).toUpperCase()}`,
            status: saasOrder.status,
            created_at: saasOrder.paid_at || saasOrder.created_at,
            metadata: {
              customer_gstin: saasOrder.customer_gstin,
              plan_id: saasOrder.plan_id,
              description: `Synthycon SaaS Subscription — ${String(saasOrder.plan_id || "Plan").replaceAll("_", " ").toUpperCase()}`,
              sac_code: "998314",
            },
          };
        }
      }
    }

    if (!tx) {
      return NextResponse.json({ error: "No completed invoice found" }, { status: 404 });
    }

    // Verify user authorization: member of tenant or platform operator
    const { data: isOperator } = await supabase.rpc("is_oem_operator");
    const { data: isMember, error: memberError } = await supabase.rpc("is_organization_member", {
      target_organization_id: tx.organization_id,
      minimum_role: "member",
    });

    if (memberError && !isOperator) {
      console.error("[Billing Invoice] Authorization check failed:", memberError);
      return NextResponse.json({ error: "Authorization service unavailable" }, { status: 503 });
    }

    if (!isOperator && !isMember) {
      return NextResponse.json({ error: "Forbidden: You do not have access to this invoice" }, { status: 403 });
    }

    // Fetch organization info for recipient details
    const { data: org } = await admin
      .from("organizations")
      .select("id, name, extra")
      .eq("id", tx.organization_id)
      .single();

    const extra = (org?.extra || {}) as Record<string, unknown>;
    const billingMeta = (extra.billing || {}) as Record<string, string>;

    const txMeta = (tx.metadata || {}) as Record<string, string>;
    const invoiceData = buildGstInvoiceData({
      invoiceNumber: tx.invoice_number || `INV-${new Date(tx.created_at).getFullYear()}-${(tx.razorpay_payment_id || tx.id).slice(-8).toUpperCase()}`,
      organizationId: tx.organization_id,
      organizationName: org?.name || "Clinic",
      amountPaise: tx.amount_paise,
      gstAmountPaise: tx.gst_amount_paise,
      razorpayPaymentId: tx.razorpay_payment_id || tx.id,
      razorpayOrderId: tx.razorpay_order_id,
      customerStateCode: billingMeta.state_code || "19",
      customerGstin: txMeta.customer_gstin || billingMeta.gstin,
      customerAddress: billingMeta.address,
      description: txMeta.description,
      sacCode: txMeta.sac_code,
      issuedAt: new Date(tx.created_at).toISOString().split("T")[0],
    });

    const url = new URL(request.url);
    if (url.searchParams.get("format") === "json") {
      return NextResponse.json({ invoice: invoiceData });
    }

    const html = renderInvoiceHtml(invoiceData);
    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
