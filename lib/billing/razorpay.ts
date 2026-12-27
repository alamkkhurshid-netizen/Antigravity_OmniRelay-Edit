export interface RazorpaySubscriptionParams {
  planName: string;
  amountPaise: number;
  currency?: string;
  notes?: Record<string, string>;
  startAtUnix?: number | null;
}

export interface RazorpaySubscriptionResult {
  subscriptionId: string;
  planId: string;
  shortUrl?: string;
  status: string;
}

function getRazorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error("Razorpay billing credentials are not configured.");
  }
  return `Basic ${btoa(`${keyId}:${keySecret}`)}`;
}

/**
 * Creates a monthly Razorpay Plan + Subscription supporting UPI AutoPay & Card e-Mandate.
 * Pass `startAtUnix` (+7 days) to run a 7-day free trial before first debit.
 */
export async function createRazorpaySubscription(
  params: RazorpaySubscriptionParams
): Promise<RazorpaySubscriptionResult> {
  const auth = getRazorpayAuthHeader();
  const currency = (params.currency || "INR").toUpperCase();

  const planRes = await fetch("https://api.razorpay.com/v1/plans", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({
      period: "monthly",
      interval: 1,
      item: {
        name: params.planName.slice(0, 80),
        amount: Math.round(params.amountPaise),
        currency,
        description: `${params.planName} Monthly Subscription`,
      },
      notes: params.notes || undefined,
    }),
  });
  const planData = (await planRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { description?: string };
  };
  if (!planRes.ok || !planData.id) {
    throw new Error(planData.error?.description || "Could not create Razorpay recurring plan.");
  }

  const subRes = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({
      plan_id: planData.id,
      total_count: 120,
      quantity: 1,
      customer_notify: 1,
      ...(params.startAtUnix ? { start_at: params.startAtUnix } : {}),
      notes: params.notes || undefined,
    }),
  });
  const subData = (await subRes.json().catch(() => ({}))) as {
    id?: string;
    short_url?: string;
    status?: string;
    error?: { description?: string };
  };
  if (!subRes.ok || !subData.id) {
    throw new Error(subData.error?.description || "Could not create Razorpay subscription mandate.");
  }

  return {
    subscriptionId: subData.id,
    planId: planData.id,
    shortUrl: subData.short_url,
    status: subData.status || "created",
  };
}

export async function getRazorpaySubscription(subscriptionId: string): Promise<Record<string, unknown>> {
  const auth = getRazorpayAuthHeader();
  const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    headers: { Authorization: auth },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: { description?: string } })?.error?.description || "Razorpay subscription lookup failed.");
  }
  return data;
}

export async function cancelRazorpaySubscription(
  subscriptionId: string,
  cancelAtCycleEnd = false
): Promise<Record<string, unknown>> {
  const auth = getRazorpayAuthHeader();
  const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({ cancel_at_cycle_end: cancelAtCycleEnd }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: { description?: string } })?.error?.description || "Razorpay subscription cancel failed.");
  }
  return data;
}
