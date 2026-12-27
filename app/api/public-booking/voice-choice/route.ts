import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      booking_reference?: string;
      manage_token?: string;
      handoff_token?: string;
      choice?: string;
    };
    const ref = String(body.booking_reference ?? "").trim().toUpperCase();
    const admin = createAdminClient();

    let authorized = false;
    if (body.manage_token) {
      const { data } = await admin.rpc("get_customer_booking", {
        p_booking_reference: ref,
        p_manage_token: String(body.manage_token),
      });
      authorized = Boolean(data?.appointment_id);
    } else if (body.handoff_token) {
      const { data: hRow } = await admin
        .from("whatsapp_booking_handoffs")
        .select("context, expires_at")
        .eq("token", String(body.handoff_token))
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      authorized = String((hRow?.context as Record<string, unknown> | null)?.voice_booking_reference ?? "").toUpperCase() === ref;
    }

    if (!authorized) {
      return NextResponse.json({ error: "Invalid booking verification token." }, { status: 403 });
    }

    const { data: resolved, error } = await admin.rpc("resolve_voice_booking_choice", {
      p_booking_reference: ref,
      p_choice: String(body.choice ?? "pay_at_clinic"),
    });
    if (error || !resolved?.ok) {
      return NextResponse.json({ error: resolved?.error || error?.message || "Unable to update payment choice." }, { status: 400 });
    }
    return NextResponse.json(resolved, { headers: { "Cache-Control": "no-store" } });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Bad request" }, { status: 400 });
  }
}
