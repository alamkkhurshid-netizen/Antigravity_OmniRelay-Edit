import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function POST() {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: conn }, { data: billingEvents }] = await Promise.all([
    admin
      .from("channel_connections")
      .select("external_account_id, external_phone_number_id, status, capabilities, updated_at")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .eq("provider", "meta_cloud")
      .maybeSingle(),
    admin
      .from("operational_events")
      .select("id, error_code, safe_message, occurred_at")
      .eq("organization_id", organization.id)
      .eq("error_code", "META_131042_PAYMENT_ISSUE")
      .order("occurred_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!conn?.external_account_id || !conn?.external_phone_number_id) {
    return NextResponse.json({
      connected: false,
      billingReady: false,
      has131042: false,
      wabaId: null,
      billingHubUrl: "https://business.facebook.com/billing_hub/payment_settings",
    });
  }

  const wabaId = String(conn.external_account_id);
  const phoneId = String(conn.external_phone_number_id);
  const billingHubUrl = `https://business.facebook.com/billing_hub/payment_settings?asset_id=${encodeURIComponent(wabaId)}`;
  const waManagerBillingUrl = `https://business.facebook.com/wa/manage/home/?waba_id=${encodeURIComponent(wabaId)}`;

  let accountReviewStatus = "";
  let ownershipType = "";
  let hasCreditLine = false;
  let hasHealthPaymentBlock = false;
  let wabaHealthAvailable = false;
  let canSendHealth = "";

  let vaultToken: string | null = null;
  try {
    const rpcRes = await admin.rpc("get_whatsapp_access_token", {
      p_organization_id: organization.id,
      p_phone_number_id: phoneId,
    });
    if (typeof rpcRes.data === "string" && rpcRes.data.trim()) {
      vaultToken = rpcRes.data.trim();
    }
  } catch {
    vaultToken = null;
  }

  if (vaultToken) {
    try {
      const metaRes = await fetch(
        `https://graph.facebook.com/v24.0/${encodeURIComponent(wabaId)}?fields=id,name,ownership_type,account_review_status`,
        {
          headers: { Authorization: `Bearer ${vaultToken}` },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (metaRes.ok) {
        const metaJson = (await metaRes.json().catch(() => ({}))) as Record<string, unknown>;
        accountReviewStatus = String(metaJson.account_review_status || "");
        ownershipType = String(metaJson.ownership_type || "");
      }
      const [creditRes, healthRes] = await Promise.all([
        fetch(
          `https://graph.facebook.com/v24.0/${encodeURIComponent(wabaId)}?fields=extended_credit_line`,
          {
            headers: { Authorization: `Bearer ${vaultToken}` },
            signal: AbortSignal.timeout(4000),
          }
        ).catch(() => null),
        fetch(
          `https://graph.facebook.com/v24.0/${encodeURIComponent(phoneId)}?fields=health_status`,
          {
            headers: { Authorization: `Bearer ${vaultToken}` },
            signal: AbortSignal.timeout(4000),
          }
        ).catch(() => null),
      ]);
      if (creditRes?.ok) {
        const cJson = (await creditRes.json().catch(() => ({}))) as Record<string, unknown>;
        hasCreditLine = Boolean(cJson.extended_credit_line);
      }
      if (healthRes?.ok) {
        const hJson = (await healthRes.json().catch(() => ({}))) as {
          health_status?: {
            can_send_message?: string;
            entities?: Array<{
              entity_type?: string;
              can_send_message?: string;
              errors?: Array<{ error_code?: number }>;
            }>;
          };
        };
        canSendHealth = String(hJson.health_status?.can_send_message || "");
        const entities = hJson.health_status?.entities || [];
        hasHealthPaymentBlock = entities.some(
          (ent) =>
            (ent.errors || []).some((er) => Number(er.error_code) === 141006 || Number(er.error_code) === 131042) ||
            (ent.entity_type === "WABA" && ent.can_send_message === "BLOCKED")
        );
        wabaHealthAvailable = entities.some(
          (ent) => ent.entity_type === "WABA" && ent.can_send_message === "AVAILABLE"
        );
      }
    } catch {
      // Non-fatal Graph API probe
    }
  }

  const caps = (conn.capabilities || {}) as Record<string, unknown>;
  const has131042 = Boolean(billingEvents) || hasHealthPaymentBlock;
  const autoVerifiedByMeta = !has131042 && wabaHealthAvailable;
  const confirmedByOwner = hasHealthPaymentBlock ? false : Boolean(caps.meta_billing_confirmed) || autoVerifiedByMeta;

  const nextCaps = {
    ...caps,
    meta_ownership_type: ownershipType || caps.meta_ownership_type || null,
    meta_account_review_status: accountReviewStatus || caps.meta_account_review_status || null,
    meta_credit_line_attached: hasCreditLine,
    meta_health_can_send: canSendHealth || null,
    meta_payment_blocked_141006: hasHealthPaymentBlock,
    meta_billing_confirmed: confirmedByOwner,
    meta_billing_checked_at: new Date().toISOString(),
  };

  await admin
    .from("channel_connections")
    .update({ capabilities: nextCaps })
    .eq("organization_id", organization.id)
    .eq("channel", "whatsapp")
    .eq("provider", "meta_cloud");

  return NextResponse.json({
    connected: true,
    wabaId,
    ownershipType,
    accountReviewStatus,
    hasCreditLine,
    confirmedByOwner,
    has131042,
    billingReady: !has131042 && (hasCreditLine || confirmedByOwner),
    billingHubUrl,
    waManagerBillingUrl,
    last131042At: billingEvents?.occurred_at || null,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH() {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const admin = createAdminClient();
  const { data: conn } = await admin
    .from("channel_connections")
    .select("capabilities")
    .eq("organization_id", organization.id)
    .eq("channel", "whatsapp")
    .eq("provider", "meta_cloud")
    .maybeSingle();

  const nextCaps = {
    ...((conn?.capabilities || {}) as Record<string, unknown>),
    meta_billing_confirmed: true,
    meta_billing_confirmed_at: new Date().toISOString(),
  };

  await admin
    .from("channel_connections")
    .update({ capabilities: nextCaps })
    .eq("organization_id", organization.id)
    .eq("channel", "whatsapp")
    .eq("provider", "meta_cloud");

  return NextResponse.json({ ok: true, billingReady: true });
}
