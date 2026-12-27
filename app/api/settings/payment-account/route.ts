import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireClinicMember } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const UPI_VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const ROUTE_ACC_RE = /^acc_[A-Za-z0-9]{6,32}$/;

async function verifyRazorpayCredentials(keyId: string, keySecret: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("https://api.razorpay.com/v1/orders?count=1", {
      headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` },
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
    return { ok: false, error: body?.error?.description || "Razorpay rejected these API keys." };
  } catch {
    return { ok: false, error: "Unable to reach Razorpay verification API." };
  }
}

async function verifyCashfreeCredentials(
  appId: string,
  secretKey: string,
  mode: "test" | "live"
): Promise<{ ok: boolean; error?: string }> {
  try {
    const base = mode === "test" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
    const res = await fetch(`${base}/orders/verify_ping_probe_000`, {
      headers: {
        "x-client-id": appId,
        "x-client-secret": secretKey,
        "x-api-version": "2023-08-01",
      },
    });
    // 404 (order not found) proves valid auth; 401/403 proves bad credentials
    if (res.ok || res.status === 404 || res.status === 400) return { ok: true };
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return { ok: false, error: body?.message || "Cashfree rejected these API credentials." };
  } catch {
    return { ok: false, error: "Unable to reach Cashfree verification API." };
  }
}

export async function GET() {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  const admin = createAdminClient();
  const { data } = await admin
    .from("payment_gateway_connections")
    .select(
      "provider, settlement_mode, status, account_label, public_key_id, split_account_id, platform_fee_bps, upi_vpa, upi_merchant_name, settlement_bank_last4, settlement_ifsc, last_verified_at, vault_secret_id"
    )
    .eq("organization_id", gate.organization.id)
    .order("updated_at", { ascending: false });

  const rows = (data ?? []).map((row) => ({
    provider: row.provider,
    settlement_mode: row.settlement_mode,
    status: row.status,
    account_label: row.account_label,
    public_key_id: row.public_key_id,
    split_account_id: row.split_account_id,
    platform_fee_bps: row.platform_fee_bps,
    upi_vpa: row.upi_vpa,
    upi_merchant_name: row.upi_merchant_name,
    settlement_bank_last4: row.settlement_bank_last4,
    settlement_ifsc: row.settlement_ifsc,
    has_secret_stored: Boolean(row.vault_secret_id),
    last_verified_at: row.last_verified_at,
  }));

  const active = rows.find((r) => r.status === "live" || r.status === "test") ?? null;
  return NextResponse.json({ active, connections: rows });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("owner");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  const body = (await request.json().catch(() => ({}))) as {
    provider?: string;
    settlementMode?: string;
    accountLabel?: string;
    publicKeyId?: string;
    secretKey?: string;
    splitAccountId?: string;
    platformFeeBps?: number;
    mode?: "test" | "live";
    upiVpa?: string;
    upiMerchantName?: string;
    bankLast4?: string;
    ifsc?: string;
    allowPayAtClinic?: boolean;
    payAtClinicOnly?: boolean;
  };

  const allowPayAtClinic = body.allowPayAtClinic !== false;
  const admin = createAdminClient();

  if (body.payAtClinicOnly || String(body.provider ?? "").toLowerCase() === "pay_at_clinic") {
    const [{ error: disableErr }, { error: svcErr }] = await Promise.all([
      admin
        .from("payment_gateway_connections")
        .update({ status: "disabled", updated_at: new Date().toISOString() })
        .eq("organization_id", gate.organization.id)
        .in("status", ["test", "live"]),
      admin
        .from("provider_location_services")
        .update({
          payment_mode: "pay_at_location",
          allowed_payment_modes: ["pay_at_location"],
          deposit_paise: null,
        })
        .eq("organization_id", gate.organization.id),
    ]);
    if (disableErr || svcErr) {
      return NextResponse.json(
        { error: disableErr?.message || svcErr?.message || "Could not update Pay at Clinic mode." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true, pay_at_clinic_only: true, allowed_payment_modes: ["pay_at_location"] });
  }

  // Allow updating "also allow Pay at Clinic" toggle on an already active gateway/UPI without requiring secrets again
  if ((body as { updatePayAtClinicOnly?: boolean }).updatePayAtClinicOnly) {
    const nextModes = allowPayAtClinic ? ["pay_at_location", "full_online"] : ["full_online"];
    const { error: svcErr } = await admin
      .from("provider_location_services")
      .update({
        payment_mode: allowPayAtClinic ? "pay_at_location" : "full_online",
        allowed_payment_modes: nextModes,
        deposit_paise: null,
      })
      .eq("organization_id", gate.organization.id);
    if (svcErr) {
      return NextResponse.json({ error: svcErr.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, allowed_payment_modes: nextModes });
  }

  const provider = String(body.provider ?? "").trim().toLowerCase();
  const settlementMode = String(body.settlementMode ?? "").trim().toLowerCase();

  if (!["razorpay", "cashfree", "upi_direct"].includes(provider)) {
    return NextResponse.json({ error: "Select Razorpay, Cashfree, or Direct Clinic UPI." }, { status: 400 });
  }
  if (!["direct_byo", "platform_split", "direct_upi"].includes(settlementMode)) {
    return NextResponse.json({ error: "Select Direct Gateway, Platform Split, or Direct UPI mode." }, { status: 400 });
  }
  let status: "test" | "live" = body.mode === "test" ? "test" : "live";
  let cleanPublicKey = String(body.publicKeyId ?? "").trim();
  const cleanSecret = String(body.secretKey ?? "").trim();
  const cleanSplitAcc = String(body.splitAccountId ?? "").trim();
  const cleanUpiVpa = String(body.upiVpa ?? "").trim();
  const cleanMerchantName = String(body.upiMerchantName ?? gate.organization.name ?? "Clinic").trim().slice(0, 80);
  const feeBps = settlementMode === "platform_split" ? Number(process.env.SYNTHYCON_SPLIT_FEE_BPS ?? 200) : 0;
  const bankLast4 = String(body.bankLast4 ?? "").replace(/\D/g, "").slice(-4);
  const ifsc = String(body.ifsc ?? "").trim().toUpperCase().slice(0, 11);

  if (settlementMode === "direct_upi") {
    if (!UPI_VPA_RE.test(cleanUpiVpa)) {
      return NextResponse.json({ error: "Enter a valid Clinic/Hospital UPI ID (e.g. hospitalname@icici)." }, { status: 400 });
    }
    status = "live";
  } else if (settlementMode === "direct_byo") {
    if (!cleanPublicKey) {
      return NextResponse.json({ error: "Public Key ID / App ID is required." }, { status: 400 });
    }
    let secretToVerify = cleanSecret;
    if (!secretToVerify) {
      const { data: runtime } = await admin.rpc("get_clinic_payment_runtime_config", {
        p_organization_id: gate.organization.id,
      });
      if (runtime?.provider === provider && runtime?.secret_key) {
        secretToVerify = String(runtime.secret_key);
      }
    }
    if (!secretToVerify) {
      return NextResponse.json({ error: "API Secret Key is required to verify live connection." }, { status: 400 });
    }
    if (provider === "razorpay") {
      if (!/^rzp_(test|live)_/.test(cleanPublicKey)) {
        return NextResponse.json({ error: "Razorpay Key ID must start with rzp_live_ or rzp_test_." }, { status: 400 });
      }
      status = cleanPublicKey.startsWith("rzp_test_") ? "test" : "live";
      const check = await verifyRazorpayCredentials(cleanPublicKey, secretToVerify);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    } else if (provider === "cashfree") {
      const check = await verifyCashfreeCredentials(cleanPublicKey, secretToVerify, status);
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    }
  } else if (settlementMode === "platform_split") {
    if (provider === "razorpay") {
      if (!ROUTE_ACC_RE.test(cleanSplitAcc)) {
        return NextResponse.json(
          { error: "Razorpay Route Linked Account ID must look like acc_XXXXXXXXXXXXXX." },
          { status: 400 }
        );
      }
      const platKey = process.env.RAZORPAY_KEY_ID;
      const platSecret = process.env.RAZORPAY_KEY_SECRET;
      if (!platKey || !platSecret) {
        return NextResponse.json(
          { error: "Platform Razorpay Route credentials are not configured. Use BYO Direct Gateway instead." },
          { status: 503 }
        );
      }
      // Verify the linked account ID exists on Razorpay Route before saving
      try {
        const accRes = await fetch(`https://api.razorpay.com/v2/accounts/${encodeURIComponent(cleanSplitAcc)}`, {
          headers: { Authorization: `Basic ${btoa(`${platKey}:${platSecret}`)}` },
        });
        if (!accRes.ok) {
          const accErr = (await accRes.json().catch(() => null)) as { error?: { description?: string } } | null;
          return NextResponse.json(
            { error: accErr?.error?.description || `Razorpay Route account '${cleanSplitAcc}' was not found or is inactive.` },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json({ error: "Unable to verify Razorpay Route account right now." }, { status: 503 });
      }
      status = platKey.startsWith("rzp_test_") ? "test" : "live";
      cleanPublicKey = platKey;
    } else if (provider === "cashfree") {
      if (cleanSplitAcc.length < 3) {
        return NextResponse.json({ error: "Enter a valid Cashfree Easy Split Vendor ID." }, { status: 400 });
      }
      const cfApp = process.env.CASHFREE_APP_ID;
      const cfSec = process.env.CASHFREE_SECRET_KEY;
      if (!cfApp || !cfSec) {
        return NextResponse.json(
          { error: "Platform Cashfree Split is not configured. Use BYO Direct Gateway instead." },
          { status: 503 }
        );
      }
      status = (process.env.CASHFREE_MODE || "production").toLowerCase() === "sandbox" ? "test" : "live";
      cleanPublicKey = cfApp;
    }
  }

  const label =
    String(body.accountLabel ?? "").trim() ||
    (settlementMode === "direct_upi"
      ? `Direct UPI (${cleanUpiVpa})`
      : settlementMode === "platform_split"
        ? `${provider === "razorpay" ? "Razorpay Route" : "Cashfree Split"} (${cleanSplitAcc})`
        : `${provider === "razorpay" ? "Own Razorpay" : "Own Cashfree"} (${cleanPublicKey.slice(0, 12)}…)`);

  const { data: saved, error } = await admin.rpc("upsert_clinic_payment_account", {
    p_organization_id: gate.organization.id,
    p_provider: provider,
    p_settlement_mode: settlementMode,
    p_status: status,
    p_account_label: label,
    p_public_key_id: cleanPublicKey || null,
    p_secret_key: cleanSecret || null,
    p_split_account_id: cleanSplitAcc || null,
    p_platform_fee_bps: feeBps,
    p_upi_vpa: cleanUpiVpa || null,
    p_upi_merchant_name: cleanMerchantName || null,
    p_settlement_bank_last4: bankLast4 || null,
    p_settlement_ifsc: ifsc || null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const nextModes = allowPayAtClinic ? ["pay_at_location", "full_online"] : ["full_online"];
  const { error: svcUpdateErr } = await admin
    .from("provider_location_services")
    .update({
      payment_mode: allowPayAtClinic ? "pay_at_location" : "full_online",
      allowed_payment_modes: nextModes,
      deposit_paise: null,
    })
    .eq("organization_id", gate.organization.id);
  if (svcUpdateErr) {
    return NextResponse.json({ error: svcUpdateErr.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, connection: saved, allowed_payment_modes: nextModes });
}

export async function DELETE() {
  const gate = await requireClinicMember("owner");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  const admin = createAdminClient();
  const { error } = await admin
    .from("payment_gateway_connections")
    .update({ status: "disabled", updated_at: new Date().toISOString() })
    .eq("organization_id", gate.organization.id)
    .in("status", ["test", "live"]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
