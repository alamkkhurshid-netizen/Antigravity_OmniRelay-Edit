import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      locationId?: string;
      organizationId?: string;
      reviewRequestId?: string | null;
      rating?: number;
      comment?: string;
      customerName?: string;
      customerContact?: string;
    };

    const rating = Number(body.rating);
    const comment = (body.comment || "").trim();

    if (!body.locationId || !body.organizationId) {
      return NextResponse.json({ error: "Missing location context." }, { status: 400 });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Please select a rating between 1 and 5." }, { status: 400 });
    }
    if (comment.length < 3 || comment.length > 2000) {
      return NextResponse.json({ error: "Please enter a brief comment (3–2000 characters)." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: location } = await admin
      .from("business_locations")
      .select("id, organization_id")
      .eq("id", body.locationId)
      .eq("organization_id", body.organizationId)
      .maybeSingle();

    if (!location) {
      return NextResponse.json({ error: "Invalid location." }, { status: 404 });
    }

    const { error } = await admin.from("private_feedback").insert({
      organization_id: location.organization_id,
      location_id: location.id,
      review_request_id: body.reviewRequestId || null,
      rating,
      comment,
      customer_name: body.customerName?.trim().slice(0, 120) || null,
      customer_contact: body.customerContact?.trim().slice(0, 120) || null,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (body.reviewRequestId) {
      await admin
        .from("review_requests")
        .update({
          status: "feedback_submitted",
          updated_at: new Date().toISOString(),
        })
        .eq("id", body.reviewRequestId);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
