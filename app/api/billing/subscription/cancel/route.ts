import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { cancelCashfreeSubscription } from "@/lib/billing/cashfree";
import { cancelRazorpaySubscription } from "@/lib/billing/razorpay";

export async function POST(request: Request) {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Only a workspace owner or admin can cancel a subscription or trial." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { reason?: string };
  const admin = createAdminClient();

  const { data: ent } = await admin
    .from("entitlements")
    .select("status, plan_id, mandate_gateway, mandate_subscription_id, mandate_status")
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (!ent) {
    return NextResponse.json({ error: "No active entitlement found." }, { status: 404 });
  }

  // Cancel recurring mandate at payment gateway if linked
  if (ent.mandate_subscription_id && ent.mandate_status !== "cancelled") {
    try {
      if (ent.mandate_gateway === "cashfree") {
        await cancelCashfreeSubscription(ent.mandate_subscription_id);
      } else if (ent.mandate_gateway === "razorpay") {
        await cancelRazorpaySubscription(ent.mandate_subscription_id, ent.status !== "trialing");
      }
    } catch (gwErr) {
      const msg = gwErr instanceof Error ? gwErr.message : "Payment gateway cancellation failed";
      // Surface warning unless mandate was already cancelled remotely
      if (!/already\s*cancel|cancelled/i.test(msg)) {
        return NextResponse.json({ error: `Could not revoke auto-debit mandate with gateway: ${msg}` }, { status: 502 });
      }
    }
  }

  const { data, error } = await admin.rpc("cancel_trial_or_subscription", {
    p_organization_id: organization.id,
    p_reason: body.reason ? String(body.reason).slice(0, 300) : "owner_cancelled_via_billing",
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
