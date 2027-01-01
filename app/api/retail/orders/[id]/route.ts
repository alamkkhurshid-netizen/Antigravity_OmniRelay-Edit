import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import {
  isValidStatusTransition,
  appendOrderTimeline,
  buildWhatsAppOrderMessage,
  RetailOrderStatus,
  OrderTimelineEvent,
} from "@/lib/retail/orders";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }
    const gate = await requireClinicMember("member");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const { data: order, error } = await supabase
      .from("retail_orders")
      .select("*, retail_order_items(*)")
      .eq("id", id)
      .eq("organization_id", organization.id)
      .single();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ order });
  } catch (err: unknown) {
    console.error("[Retail Order GET]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const body = await request.json();
    const { status, carrier, tracking_number, tracking_url, notes, payment_status } = body;

    // Fetch existing order to check transition and append timeline
    const { data: existing, error: fetchErr } = await supabase
      .from("retail_orders")
      .select("*")
      .eq("id", id)
      .eq("organization_id", organization.id)
      .single();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (status && status !== existing.status) {
      const nextStatus = status as RetailOrderStatus;
      if (!isValidStatusTransition(existing.status as RetailOrderStatus, nextStatus)) {
        return NextResponse.json(
          {
            error: `Invalid status transition from '${existing.status}' to '${nextStatus}'`,
          },
          { status: 400 }
        );
      }

      updateData.status = nextStatus;
      const currentTimeline = (existing.timeline || []) as OrderTimelineEvent[];
      updateData.timeline = appendOrderTimeline(
        currentTimeline,
        nextStatus,
        notes || undefined,
        "operator"
      );

      // S7-07: WhatsApp notification trigger for key stages
      if (nextStatus === "confirmed" || nextStatus === "shipped" || nextStatus === "delivered") {
        const notification = buildWhatsAppOrderMessage(
          {
            id: existing.id,
            customer_name: existing.customer_name,
            total_amount: existing.total_amount,
            carrier: carrier || existing.carrier,
            tracking_number: tracking_number || existing.tracking_number,
            tracking_url: tracking_url || existing.tracking_url,
          },
          nextStatus
        );

        // Store notification record for dispatch
        updateData.last_notification = {
          stage: nextStatus,
          timestamp: new Date().toISOString(),
          content: notification,
        };
      }
    }

    if (carrier !== undefined) updateData.carrier = String(carrier).trim().slice(0, 80);
    if (tracking_number !== undefined) updateData.tracking_number = String(tracking_number).trim().slice(0, 120);
    if (tracking_url !== undefined) {
      const rawUrl = String(tracking_url).trim();
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
        return NextResponse.json({ error: "tracking_url must begin with https:// or http://." }, { status: 400 });
      }
      updateData.tracking_url = rawUrl.slice(0, 500);
    }
    if (notes !== undefined) updateData.notes = String(notes).slice(0, 1000);
    if (payment_status !== undefined) {
      const allowedPayStatuses = new Set(["pending", "paid", "failed", "refunded", "cod"]);
      const nextPay = String(payment_status).trim().toLowerCase();
      if (!allowedPayStatuses.has(nextPay)) {
        return NextResponse.json({ error: "Unsupported payment_status value." }, { status: 400 });
      }
      updateData.payment_status = nextPay;
    }

    const { data: updated, error: updateErr } = await supabase
      .from("retail_orders")
      .update(updateData)
      .eq("id", id)
      .eq("organization_id", organization.id)
      .select("*, retail_order_items(*)")
      .single();

    if (updateErr) {
      return NextResponse.json({ error: "Unable to update retail order." }, { status: 400 });
    }

    return NextResponse.json({ order: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
