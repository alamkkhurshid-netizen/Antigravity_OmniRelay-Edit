import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";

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

    if (!body.locationId || !UUID_RE.test(body.locationId) || !body.organizationId || !UUID_RE.test(body.organizationId)) {
      return NextResponse.json({ error: "Missing valid location context." }, { status: 400 });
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

    const reqId = typeof body.reviewRequestId === "string" ? body.reviewRequestId.trim() : "";
    let validReviewRequestId: string | null = null;
    if (reqId) {
      if (!UUID_RE.test(reqId)) {
        return NextResponse.json({ error: "Invalid review request reference." }, { status: 400 });
      }
      const { data: ownedReq } = await admin
        .from("review_requests")
        .select("id")
        .eq("id", reqId)
        .eq("organization_id", location.organization_id)
        .eq("location_id", location.id)
        .maybeSingle();
      if (!ownedReq) {
        return NextResponse.json({ error: "Review request does not match location." }, { status: 403 });
      }
      validReviewRequestId = ownedReq.id;
    }

    const { error } = await admin.from("private_feedback").insert({
      organization_id: location.organization_id,
      location_id: location.id,
      review_request_id: validReviewRequestId,
      rating,
      comment,
      customer_name: body.customerName?.trim().slice(0, 120) || null,
      customer_contact: body.customerContact?.trim().slice(0, 120) || null,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (validReviewRequestId) {
      await admin
        .from("review_requests")
        .update({
          status: "feedback_submitted",
          updated_at: new Date().toISOString(),
        })
        .eq("id", validReviewRequestId)
        .eq("organization_id", location.organization_id);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
