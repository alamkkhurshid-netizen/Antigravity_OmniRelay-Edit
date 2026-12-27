import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { consumeVoiceMinutes } from "@/lib/billing/voice-quota";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Replay cache to reject duplicate webhook event/request IDs within 10 minutes
const processedEventIds = new Map<string, number>();

function checkAndRecordReplay(eventId: string, now: number): boolean {
  for (const [id, ts] of processedEventIds.entries()) {
    if (now - ts > 600) processedEventIds.delete(id);
  }
  if (processedEventIds.has(eventId)) {
    return false;
  }
  processedEventIds.set(eventId, now);
  return true;
}

/**
 * Validates authentication strictly via:
 * 1. HMAC-SHA256 signature (X-OmniRelay-Signature, X-OmniRelay-Timestamp) using dedicated VOICE_WEBHOOK_SECRET
 * 2. Dedicated VOICE_ENGINE_API_KEY bearer credential
 * Fails closed if secrets are absent or mismatched.
 */
function verifyAuth(req: NextRequest, rawBody: string): { ok: boolean; eventId: string | null } {
  const webhookSecret = process.env.VOICE_WEBHOOK_SECRET;
  const signature = req.headers.get("x-omnirelay-signature");
  const timestampStr = req.headers.get("x-omnirelay-timestamp");
  const eventId = req.headers.get("x-omnirelay-event-id") || req.headers.get("x-omnirelay-request-id") || signature;

  const now = Math.floor(Date.now() / 1000);

  // 1. Check HMAC signature if present (NEVER record replay before HMAC succeeds)
  if (signature && timestampStr) {
    if (!webhookSecret) {
      console.error("[Voice Metering] VOICE_WEBHOOK_SECRET is not configured on server. Rejecting request.");
      return { ok: false, eventId: null };
    }

    const timestamp = parseInt(timestampStr, 10);
    if (isNaN(timestamp) || Math.abs(now - timestamp) > 300) {
      console.warn("[Voice Metering] Webhook timestamp expired or clock drifted:", timestamp);
      return { ok: false, eventId: null };
    }

    const toSign = `${timestamp}.${rawBody}`;
    const expectedSig = "v1=" + crypto.createHmac("sha256", webhookSecret).update(toSign).digest("hex");
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);

    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      if (eventId && !checkAndRecordReplay(eventId, now)) {
        console.warn("[Voice Metering] Replay detected for event/request ID:", eventId);
        return { ok: false, eventId: null };
      }
      return { ok: true, eventId: eventId || null };
    }
    console.warn("[Voice Metering] HMAC signature mismatch.");
    return { ok: false, eventId: null };
  }

  // 2. Dedicated Voice Engine API Key (strictly VOICE_ENGINE_API_KEY only)
  const authHeader = req.headers.get("authorization") || req.headers.get("x-api-key") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const dedicatedApiKey = process.env.VOICE_ENGINE_API_KEY;

  if (token && dedicatedApiKey) {
    const tokenBuf = Buffer.from(token);
    const keyBuf = Buffer.from(dedicatedApiKey);
    if (tokenBuf.length === keyBuf.length && crypto.timingSafeEqual(tokenBuf, keyBuf)) {
      return { ok: true, eventId: eventId || null };
    }
  }

  return { ok: false, eventId: null };
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();

    // 1. Authenticate Request
    const authResult = verifyAuth(req, rawBody);
    if (!authResult.ok) {
      return NextResponse.json(
        { error: "Unauthorized. Missing or invalid signature / service credential." },
        { status: 401 }
      );
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    // Support both Supabase Webhook format (payload.record) and direct JSON ({ call_id, log_id })
    const submittedId = payload?.record?.id || payload?.call_id || payload?.log_id || payload?.id;

    if (!submittedId) {
      return NextResponse.json({ error: "Missing call log ID in payload" }, { status: 400 });
    }

    const supabaseAdmin = createAdminClient();

    // 2. Load the call record from the DATABASE using its ID (NEVER trust caller's duration/org_id)
    const { data: trustedCall, error: fetchError } = await supabaseAdmin
      .from("voice_call_logs")
      .select("id, org_id, exotel_call_sid, duration_seconds, outcome, cost_inr, billing_deducted, created_at")
      .eq("id", submittedId)
      .maybeSingle();

    if (fetchError) {
      console.error("[Voice Metering] Database lookup failed:", fetchError);
      return NextResponse.json({ error: `Database error: ${fetchError.message}` }, { status: 500 });
    }

    if (!trustedCall) {
      return NextResponse.json({ error: `Call log record '${submittedId}' not found.` }, { status: 404 });
    }

    // Durable replay guard across serverless workers
    if (authResult.eventId && trustedCall.org_id) {
      const { data: nonceOk } = await supabaseAdmin.rpc("consume_voice_request_nonce", {
        p_request_id: `vm_${authResult.eventId}`,
        p_org_id: trustedCall.org_id,
        p_expires_at: new Date(Date.now() + 600_000).toISOString(),
      });
      if (nonceOk === false) {
        return NextResponse.json({ success: true, already_processed: true, log_id: trustedCall.id });
      }
    }

    // 3. Validate that the call has ended and is eligible for billing
    if (!trustedCall.org_id) {
      return NextResponse.json({ error: "Call record missing associated organization_id" }, { status: 422 });
    }

    if (["dnd_blocked", "failed", "rejected"].includes(String(trustedCall.outcome || "").toLowerCase())) {
      return NextResponse.json({ status: "skipped_outcome", billed_minutes: 0, cost_inr: 0 });
    }

    // Unconnected / 0s calls (immediate hangup before connect)
    const durationSeconds = trustedCall.duration_seconds || 0;
    if (durationSeconds <= 0) {
      return NextResponse.json({
        status: "zero_duration",
        message: "Call has 0 billable duration. No deduction necessary.",
        billed_minutes: 0,
        cost_inr: 0,
      });
    }

    // Unified canonical call idempotency key matching websocket.py & webhooks/voice/route.ts
    const rawSid = String(trustedCall.exotel_call_sid || "").trim();
    const canonicalCallId =
      rawSid && !["unknown", "exotel_call"].includes(rawSid.toLowerCase()) ? rawSid : String(trustedCall.id);

    // 4. Consume plan-included minutes first, then deduct overage minutes from prepaid wallet
    const deduction = await consumeVoiceMinutes(
      trustedCall.org_id,
      canonicalCallId,
      durationSeconds
    );

    if (!deduction.success) {
      return NextResponse.json(
        { success: false, error: "VOICE_DEDUCTION_REJECTED", deduction },
        { status: 402 }
      );
    }

    // 5. Update voice call log with verified cost and deduction confirmation
    const { error: updateError } = await supabaseAdmin
      .from("voice_call_logs")
      .update({
        cost_inr: deduction.overageInr,
        billing_deducted: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", trustedCall.id);

    if (updateError) {
      console.error("[Voice Metering] Failed to update call log deduction status:", updateError);
      return NextResponse.json(
        { error: `Deduction recorded, but call log update failed: ${updateError.message}` },
        { status: 500 }
      );
    }

    console.log(
      `[Voice Metering] Billed org ${trustedCall.org_id}: ${deduction.includedUsed}m included + ` +
      `${deduction.overageMinutes}m overage (₹${deduction.overageInr}) for call ${trustedCall.id}. ` +
      `Remaining included: ${deduction.remainingIncludedMinutes}m, Wallet: ₹${deduction.newBalanceInr}`
    );

    return NextResponse.json({
      success: true,
      log_id: trustedCall.id,
      already_billed: deduction.alreadyDeducted,
      billed_minutes: deduction.billedMinutes,
      included_minutes_used: deduction.includedUsed,
      overage_minutes: deduction.overageMinutes,
      remaining_included_minutes: deduction.remainingIncludedMinutes,
      cost_inr: deduction.overageInr,
      balance_remaining_inr: deduction.newBalanceInr,
      warning_triggered: deduction.warningTriggered,
      critical_triggered: deduction.criticalTriggered,
      quota_80_crossed: deduction.quota80Crossed,
      quota_100_crossed: deduction.quota100Crossed,
    });
  } catch (error: any) {
    console.error("[Voice Metering] Metering deduction failed:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
