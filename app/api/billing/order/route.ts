import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getWorkspace } from "@/lib/workspace";
import { supabaseUrl } from "@/lib/supabase/config";
import { consumeRateLimit } from "@/lib/operations";
import { isCashfreeConfigured, createCashfreeOrder, createCashfreeSubscription, cancelCashfreeSubscription } from "@/lib/billing/cashfree";
import { createRazorpaySubscription, cancelRazorpaySubscription } from "@/lib/billing/razorpay";
import { calculateGeoBundleQuote } from "@/lib/billing/subscription";

export async function POST(request: Request) {
  const gateway = (process.env.PAYMENT_GATEWAY || (isCashfreeConfigured() ? "cashfree" : "razorpay")).toLowerCase();
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Billing database service is not configured." }, { status: 503 });

  const { supabase, organization } = await getWorkspace();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });
  if (!await consumeRateLimit(supabase,"billing_order",10,3600)) {
    return NextResponse.json({ error: "Too many billing attempts. Please try again later." }, { status: 429 });
  }

  const { data: agent } = await supabase.from("agents").select("id,extra").eq("organization_id", organization.id).eq("user_id", user.id).eq("ai", false).maybeSingle();
  const role = String((agent?.extra as Record<string, unknown> | null)?.role ?? "member");
  if (!agent || !["owner", "admin"].includes(role)) {
    return NextResponse.json({ error: "Only a workspace owner or admin can manage billing." }, { status: 403 });
  }

  const input = await request.json().catch(() => ({})) as {
    plan_id?: string;
    billing_mode?: "monthly" | "autopay";
    is_trial?: boolean;
    return_url?: string;
    gstin?: string;
    include_geo_addon?: boolean;
    branch_count?: number;
  };
  const isTrialMandate = Boolean(input.is_trial);
  const billingMode = isTrialMandate ? "autopay" : (input.billing_mode || "monthly");
  const firstChargeDate = isTrialMandate ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : null;

  // Keep return_url on the same allowlisted origin the clinic owner signed in on so
  // Supabase host-only auth cookies remain valid across Cashfree redirect return.
  let appBaseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
  try {
    const reqOrigin = new URL(request.url).origin;
    const reqHost = new URL(reqOrigin).hostname.toLowerCase();
    if (
      reqHost === "synthycon.com" ||
      reqHost === "www.synthycon.com" ||
      reqHost === "care.synthycon.com" ||
      reqHost === "localhost" ||
      reqHost === "127.0.0.1" ||
      reqHost.endsWith(".vercel.app")
    ) {
      appBaseUrl = reqOrigin;
    }
  } catch {
    // keep env default
  }

  const safeReturnUrl =
    typeof input.return_url === "string" && input.return_url.startsWith("/") && !input.return_url.startsWith("//")
      ? `${appBaseUrl}${input.return_url}`
      : `${appBaseUrl}/app/billing?subscription_id={subscription_id}`;
  const customerGstin = input.gstin?.trim().toUpperCase().slice(0, 20) || null;
  const admin = createAdminClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const [{ data: plan }, { data: ownerProfile }, { data: existingEnt }] = await Promise.all([
    admin.from("saas_plans").select("id,name,monthly_price_paise,currency,conversations_quota").eq("id", String(input.plan_id ?? "")).eq("active", true).maybeSingle(),
    admin.from("onboarding_profiles").select("primary_phone").eq("organization_id", organization.id).maybeSingle(),
    admin.from("entitlements").select("mandate_subscription_id,mandate_gateway,mandate_status").eq("organization_id", organization.id).maybeSingle(),
  ]);
  const priorMandateId =
    existingEnt?.mandate_subscription_id && existingEnt?.mandate_status !== "cancelled"
      ? String(existingEnt.mandate_subscription_id)
      : null;
  const priorMandateGateway = existingEnt?.mandate_gateway ? String(existingEnt.mandate_gateway) : null;
  const ownerPhone = ownerProfile?.primary_phone || undefined;
  if (!plan) return NextResponse.json({ error: "Select an available plan." }, { status: 400 });

  const quote = calculateGeoBundleQuote({
    planId: plan.id,
    planBasePaise: plan.monthly_price_paise,
    includeGeoAddon: Boolean(input.include_geo_addon),
    branchCount: Number(input.branch_count ?? 1),
  });

  // Free Hook Tier (₹0/mo — revoke any active AutoPay mandate first, then clear paid/GEO flags atomically via RPC)
  if (quote.totalBasePaise === 0) {
    const { data: currentEnt } = await admin
      .from("entitlements")
      .select("mandate_gateway, mandate_subscription_id, mandate_status, status")
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (currentEnt?.mandate_subscription_id && currentEnt.mandate_status !== "cancelled") {
      try {
        if (currentEnt.mandate_gateway === "cashfree") {
          await cancelCashfreeSubscription(currentEnt.mandate_subscription_id);
        } else if (currentEnt.mandate_gateway === "razorpay") {
          await cancelRazorpaySubscription(currentEnt.mandate_subscription_id, currentEnt.status !== "trialing");
        }
      } catch (cancelErr) {
        const msg = cancelErr instanceof Error ? cancelErr.message : "Could not cancel active AutoPay mandate.";
        if (!/already\s*cancel|cancelled/i.test(msg)) {
          return NextResponse.json({ error: `Cannot switch to Free until active AutoPay mandate is cancelled: ${msg}` }, { status: 502 });
        }
      }
    }

    const { error: freeErr } = await admin.rpc("activate_free_saas_plan", {
      p_organization_id: organization.id,
    });
    if (freeErr) {
      return NextResponse.json({ error: freeErr.message }, { status: 400 });
    }
    return NextResponse.json({ free_activated: true, plan_id: plan.id });
  }

  const baseAmountPaise = quote.totalBasePaise;
  const gstAmountPaise = Math.round(baseAmountPaise * 0.18);
  const totalAmountPaise = baseAmountPaise + gstAmountPaise;
  const checkoutPlanLabel = quote.includeGeoAddon && !quote.geoIncludedNatively
    ? `${plan.name} + AI Search (GEO/AEO)${quote.branchCount > 1 ? ` (${quote.branchCount} branches)` : ""}`
    : `${plan.name}${quote.branchCount > quote.includedBranches ? ` (${quote.branchCount} branches)` : ""}`;

  const receipt = `OR-${organization.id.slice(0, 8)}-${Date.now().toString(36)}`.slice(0, 40);
  const { data: billingOrder, error: insertError } = await admin.from("saas_billing_orders").insert({
    organization_id: organization.id,
    plan_id: plan.id,
    provider: gateway === "cashfree" ? "cashfree" : "razorpay",
    created_by: user.id,
    amount_paise: totalAmountPaise,
    base_amount_paise: baseAmountPaise,
    gst_amount_paise: gstAmountPaise,
    customer_gstin: customerGstin,
    currency: plan.currency,
    receipt,
    metadata: {
      source: isTrialMandate ? "onboarding_trial_mandate" : "workspace_checkout",
      gateway,
      billing_mode: billingMode,
      trial_mandate: isTrialMandate,
      first_charge_at: firstChargeDate ? firstChargeDate.toISOString() : null,
      gst_rate: 0.18,
      include_geo_addon: quote.includeGeoAddon,
      branch_count: quote.branchCount,
      plan_base_paise: quote.planBasePaise,
      geo_addon_paise: quote.geoAddonPaise,
      extra_branch_paise: quote.extraBranchPaise,
      bundle_savings_paise: quote.bundleSavingsPaise,
      replaces_subscription_id: priorMandateId,
      replaces_gateway: priorMandateGateway,
    },
  }).select("id").single();

  if (insertError || !billingOrder) {
    return NextResponse.json({ error: insertError?.message ?? "Could not create billing order." }, { status: 400 });
  }

  // --- BRANCH A: CASHFREE GATEWAY ---
  let cashfreeSubError: string | null = null;
  if (gateway === "cashfree") {
    // If client requested Autopay (or 7-day trial mandate), use Cashfree Subscriptions
    if (billingMode === "autopay") {
      try {
        const subId = `sub_${billingOrder.id.replace(/-/g, "").slice(0, 32)}`;
        const cfReturnUrl = safeReturnUrl.includes("{subscription_id}")
          ? safeReturnUrl.replaceAll("{subscription_id}", encodeURIComponent(subId))
          : `${safeReturnUrl}${safeReturnUrl.includes("?") ? "&" : "?"}subscription_id=${encodeURIComponent(subId)}`;

        const subResult = await createCashfreeSubscription({
          subscriptionId: subId,
          planName: checkoutPlanLabel,
          amountInr: totalAmountPaise / 100,
          customerId: user.id,
          customerName: organization.name || "Clinic Owner",
          customerEmail: user.email || "billing@synthycon.com",
          customerPhone: ownerPhone,
          returnUrl: cfReturnUrl,
          firstChargeAt: firstChargeDate ? firstChargeDate.toISOString() : null,
        });

        if (!subResult.authLink && !subResult.subscriptionSessionId) {
          throw new Error("Cashfree did not return a subscription session or authorization link for AutoPay mandate.");
        }

        await admin
          .from("saas_billing_orders")
          .update({
            provider_order_id: subResult.subscriptionId,
            metadata: {
              source: isTrialMandate ? "onboarding_trial_mandate" : "workspace_checkout",
              gateway,
              billing_mode: billingMode,
              trial_mandate: isTrialMandate,
              first_charge_at: firstChargeDate ? firstChargeDate.toISOString() : null,
              subscription_id: subResult.subscriptionId,
              subscription_session_id: subResult.subscriptionSessionId || null,
              gst_rate: 0.18,
              include_geo_addon: quote.includeGeoAddon,
              branch_count: quote.branchCount,
              plan_base_paise: quote.planBasePaise,
              geo_addon_paise: quote.geoAddonPaise,
              extra_branch_paise: quote.extraBranchPaise,
              bundle_savings_paise: quote.bundleSavingsPaise,
              replaces_subscription_id: priorMandateId,
              replaces_gateway: priorMandateGateway,
            },
          })
          .eq("id", billingOrder.id);

        return NextResponse.json({
          gateway: "cashfree_subscription",
          mode: (process.env.CASHFREE_MODE || "production").toLowerCase(),
          subscription_id: subResult.subscriptionId,
          subscription_session_id: subResult.subscriptionSessionId || null,
          auth_link: subResult.authLink || null,
          amount: totalAmountPaise,
          currency: plan.currency,
          plan_name: checkoutPlanLabel,
          billing_order_id: billingOrder.id,
          billing_mode: "autopay",
          is_trial: isTrialMandate,
          first_charge_at: firstChargeDate ? firstChargeDate.toISOString() : null,
        }, { headers: { "Cache-Control": "no-store" } });
      } catch (subErr: any) {
        cashfreeSubError = subErr instanceof Error ? subErr.message : String(subErr?.message || "Cashfree Subscriptions unavailable");
        if (isTrialMandate) {
          // Enforce Cashfree-only when PAYMENT_GATEWAY=cashfree; NEVER silently fall back to Day-0 full-price charge.
          const isInactiveProfile = /profile is inactive/i.test(cashfreeSubError);
          const errMsg = isInactiveProfile
            ? "Cashfree Subscriptions / AutoPay is not activated yet on your Cashfree merchant profile (Profile is inactive). Activate Subscriptions in your Cashfree Merchant Dashboard, or select Direct Plan (Start Cycle Today) to pay with live Cashfree PG."
            : cashfreeSubError || "Cashfree Card / UPI AutoPay trial mandate could not be initialized.";
          await admin.from("saas_billing_orders").update({ status: "failed", failure_reason: errMsg }).eq("id", billingOrder.id);
          return NextResponse.json(
            { error: errMsg, code: isInactiveProfile ? "AUTOPAY_PROFILE_INACTIVE" : undefined },
            { status: 502 }
          );
        } else {
          console.warn("[Cashfree Subscriptions] Mandate creation unavailable on merchant profile, falling back to standard 1-month order:", cashfreeSubError);
        }
      }
    }

    if (!isTrialMandate) {
      try {
        const cfOrder = await createCashfreeOrder({
          orderId: `cf_${billingOrder.id.replace(/-/g, "").slice(0, 32)}`,
          amountInr: totalAmountPaise / 100,
          customerId: user.id,
          customerEmail: user.email || "billing@synthycon.com",
          customerPhone: ownerPhone,
          customerName: organization.name || "Clinic Owner",
        notes: {
          billing_order_id: billingOrder.id,
          organization_id: organization.id,
          plan_id: plan.id,
          billing_mode: billingMode,
        },
      });

      await admin.from("saas_billing_orders").update({ provider_order_id: cfOrder.orderId }).eq("id", billingOrder.id);

      return NextResponse.json({
        gateway: "cashfree",
        mode: (process.env.CASHFREE_MODE || "production").toLowerCase(),
        order_id: cfOrder.orderId,
        payment_session_id: cfOrder.paymentSessionId,
        amount: totalAmountPaise,
        currency: plan.currency,
        plan_name: checkoutPlanLabel,
        billing_order_id: billingOrder.id,
        billing_mode: "monthly",
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (cfErr) {
      const message = cfErr instanceof Error ? cfErr.message : "Cashfree order creation failed";
      await admin.from("saas_billing_orders").update({ status: "failed", failure_reason: message }).eq("id", billingOrder.id);
      return NextResponse.json({ error: message }, { status: 502 });
    }
    } else {
      return NextResponse.json({ error: "7-day trial requires Cashfree AutoPay mandate mode." }, { status: 400 });
    }
  }

  // --- BRANCH B: RAZORPAY GATEWAY ---
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return NextResponse.json({ error: "Razorpay billing checkout is not configured." }, { status: 503 });
  }

  if (billingMode === "autopay") {
    try {
      const rzpSub = await createRazorpaySubscription({
        planName: checkoutPlanLabel,
        amountPaise: totalAmountPaise,
        currency: plan.currency,
        startAtUnix: firstChargeDate ? Math.floor(firstChargeDate.getTime() / 1000) : null,
        notes: {
          billing_order_id: billingOrder.id,
          organization_id: organization.id,
          plan_id: plan.id,
          trial_mandate: isTrialMandate ? "true" : "false",
          source: isTrialMandate ? "onboarding_trial_mandate" : "Synthycon SaaS",
        },
      });

      await admin
        .from("saas_billing_orders")
        .update({
          provider: "razorpay",
          provider_order_id: rzpSub.subscriptionId,
          metadata: {
            source: isTrialMandate ? "onboarding_trial_mandate" : "workspace_checkout",
            gateway: "razorpay",
            billing_mode: billingMode,
            trial_mandate: isTrialMandate,
            first_charge_at: firstChargeDate ? firstChargeDate.toISOString() : null,
            subscription_id: rzpSub.subscriptionId,
            razorpay_plan_id: rzpSub.planId,
            gst_rate: 0.18,
            include_geo_addon: quote.includeGeoAddon,
            branch_count: quote.branchCount,
            plan_base_paise: quote.planBasePaise,
            geo_addon_paise: quote.geoAddonPaise,
            extra_branch_paise: quote.extraBranchPaise,
            bundle_savings_paise: quote.bundleSavingsPaise,
            replaces_subscription_id: priorMandateId,
            replaces_gateway: priorMandateGateway,
          },
        })
        .eq("id", billingOrder.id);

      return NextResponse.json({
        gateway: "razorpay_subscription",
        key_id: keyId,
        subscription_id: rzpSub.subscriptionId,
        short_url: rzpSub.shortUrl,
        amount: totalAmountPaise,
        currency: plan.currency,
        plan_name: checkoutPlanLabel,
        billing_order_id: billingOrder.id,
        billing_mode: "autopay",
        is_trial: isTrialMandate,
        first_charge_at: firstChargeDate ? firstChargeDate.toISOString() : null,
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (rzpSubErr) {
      if (isTrialMandate) {
        const rawRzpMsg = rzpSubErr instanceof Error ? rzpSubErr.message : "Razorpay trial subscription mandate failed.";
        const isRzpAuthErr = /authentication failed/i.test(rawRzpMsg);
        const isCfInactive = Boolean(cashfreeSubError && /profile is inactive/i.test(cashfreeSubError));
        let msg = rawRzpMsg;
        if (cashfreeSubError) {
          if (isCfInactive) {
            msg = isRzpAuthErr
              ? "7-Day AutoPay mandate cannot start yet: Cashfree Subscriptions is not activated on this merchant profile (Profile is inactive), and fallback Razorpay credentials failed authentication. Enable Subscriptions in Cashfree Dashboard (or update live Razorpay keys in Vercel), or choose Direct Plan (Start Cycle Today) to pay now via live Cashfree PG."
              : `Cashfree AutoPay unavailable (${cashfreeSubError}); Razorpay fallback failed: ${rawRzpMsg}`;
          } else {
            msg = `AutoPay mandate failed — Cashfree: ${cashfreeSubError}; Razorpay fallback: ${rawRzpMsg}`;
          }
        } else if (isRzpAuthErr) {
          msg = "Razorpay API authentication failed. Please verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel Production.";
        }
        await admin.from("saas_billing_orders").update({ status: "failed", failure_reason: msg }).eq("id", billingOrder.id);
        return NextResponse.json(
          { error: msg, code: isCfInactive ? "AUTOPAY_PROFILE_INACTIVE" : undefined },
          { status: 502 }
        );
      }
      // Standard monthly fallback continues to 1-time order below
    }
  }

  if (isTrialMandate) {
    return NextResponse.json({ error: "7-day trial requires AutoPay mandate mode." }, { status: 400 });
  }

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
    body: JSON.stringify({ amount: totalAmountPaise, currency: plan.currency, receipt, notes: { billing_order_id: billingOrder.id, organization_id: organization.id, plan_id: plan.id, source: "Synthycon SaaS" } }),
  });
  const result = await response.json().catch(() => null) as { id?: string; error?: { description?: string } } | null;
  if (!response.ok || !result?.id) {
    await admin.from("saas_billing_orders").update({ status: "failed", failure_reason: result?.error?.description ?? "Provider order failed" }).eq("id", billingOrder.id);
    return NextResponse.json({ error: result?.error?.description ?? "Razorpay could not create this order." }, { status: 400 });
  }
  await admin.from("saas_billing_orders").update({ provider_order_id: result.id }).eq("id", billingOrder.id);
  return NextResponse.json({
    gateway: "razorpay",
    key_id: keyId,
    order_id: result.id,
    amount: totalAmountPaise,
    currency: plan.currency,
    plan_name: checkoutPlanLabel,
    billing_order_id: billingOrder.id,
  }, { headers: { "Cache-Control": "no-store" } });
}
