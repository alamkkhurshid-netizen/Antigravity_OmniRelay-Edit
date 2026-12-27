import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeIndianWhatsAppPhone } from "@/lib/patient/send-rx-whatsapp";

export interface DraftImpactSummary {
  count: number;
  revenueAtRiskInr?: number;
  category: "admin" | "growth";
  headline: string;
  templateName?: string;
  highlights?: string[];
}

export async function getClinicBookingUrl(
  admin: SupabaseClient,
  organizationId: string
): Promise<string> {
  const { data: bookingPage } = await admin
    .from("booking_pages")
    .select("slug")
    .eq("organization_id", organizationId)
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
  return bookingPage?.slug ? `${siteBase}/book/${bookingPage.slug}` : `${siteBase}/patient`;
}

/**
 * Inserts or refreshes an `ai_agent_drafts` card using a deterministic `dedupe_key`
 * so repeated cron runs update counts instead of stacking duplicate cards.
 */
export async function upsertDedupedAgentDraft(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    agentRole: "admin_agent" | "growth_officer" | "Customer Support" | "meta_intelligence";
    contextSource: string;
    proposedAction: string;
    dedupeKey: string;
    draftPayload: Record<string, unknown>;
    impactSummary: DraftImpactSummary;
  }
): Promise<{ id: string | null; action: "created" | "updated" | "skipped" }> {
  const { data: existing } = await admin
    .from("ai_agent_drafts")
    .select("id, status")
    .eq("organization_id", params.organizationId)
    .eq("dedupe_key", params.dedupeKey)
    .in("status", ["pending_approval", "processing"])
    .maybeSingle();

  if (existing?.status === "processing") {
    return { id: existing.id, action: "skipped" };
  }

  if (existing?.id) {
    const { error } = await admin
      .from("ai_agent_drafts")
      .update({
        draft_payload: params.draftPayload,
        impact_summary: params.impactSummary,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    return { id: error ? null : existing.id, action: error ? "skipped" : "updated" };
  }

  const { data: inserted, error } = await admin
    .from("ai_agent_drafts")
    .insert({
      organization_id: params.organizationId,
      agent_role: params.agentRole,
      context_source: params.contextSource,
      proposed_action: params.proposedAction,
      dedupe_key: params.dedupeKey,
      draft_payload: params.draftPayload,
      impact_summary: params.impactSummary,
      status: "pending_approval",
    })
    .select("id")
    .single();

  if (error || !inserted?.id) {
    console.warn("[AgentDraft] Insert warning:", error?.message);
    return { id: null, action: "skipped" };
  }

  return { id: inserted.id, action: "created" };
}

/**
 * Sends a pre-approved Meta WhatsApp template safely (24h-window compliant).
 * Resolves tenant WABA credentials first, falling back to platform sender credentials.
 */
export async function sendApprovedWhatsAppTemplate(params: {
  admin: SupabaseClient;
  organizationId: string;
  recipientPhone: string;
  templateName: string;
  languageCode?: string;
  bodyParams: string[];
  buttonUrlParam?: string;
  category?: "utility" | "marketing";
}): Promise<{ success: boolean; wamid?: string; error?: string }> {
  const normalizedPhone = normalizeIndianWhatsAppPhone(params.recipientPhone);
  if (normalizedPhone.length < 10) {
    return { success: false, error: "Invalid patient mobile number" };
  }

  const category = params.category ?? "utility";

  try {
    const { canSendMessage } = await import("@/lib/billing/deduction-engine");
    const preflight = await canSendMessage(params.organizationId, category);
    if (!preflight.allowed) {
      return {
        success: false,
        error: `Wallet preflight blocked (${category}): ${preflight.reason}`,
      };
    }
  } catch (err) {
    console.warn("[TemplateDispatch] Billing preflight check error:", err);
  }

  const { data: connection } = await params.admin
    .from("channel_connections")
    .select("external_phone_number_id, status")
    .eq("organization_id", params.organizationId)
    .eq("channel", "whatsapp")
    .in("status", ["live", "connected", "test"])
    .maybeSingle();

  let phoneId = process.env.WHATSAPP_PHONE_ID || "";
  let accessToken = process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || "";

  if (connection?.external_phone_number_id) {
    phoneId = connection.external_phone_number_id;
    try {
      const { data: vaultToken } = await params.admin.rpc("get_whatsapp_access_token", {
        p_organization_id: params.organizationId,
        p_phone_number_id: connection.external_phone_number_id,
      });
      if (typeof vaultToken === "string" && vaultToken.trim()) {
        accessToken = vaultToken.trim();
      }
    } catch {
      // fallback below
    }

    if (!accessToken || accessToken === (process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || "")) {
      const { data: addressRow } = await params.admin
        .from("organizations_addresses")
        .select("extra")
        .eq("organization_id", params.organizationId)
        .eq("address", connection.external_phone_number_id)
        .eq("service", "whatsapp")
        .maybeSingle();
      const extra = addressRow?.extra as { access_token?: string } | null;
      if (extra?.access_token) {
        accessToken = extra.access_token;
      }
    }
  }

  if (!phoneId || !accessToken) {
    return { success: false, error: "WhatsApp Cloud API credentials are not configured" };
  }

  const sanitizedParams = params.bodyParams.map((p) => {
    const clean = String(p ?? "").replace(/\s+/g, " ").trim();
    return clean.length > 0 ? clean.slice(0, 900) : "-";
  });

  const cleanButtonParam = params.buttonUrlParam
    ? String(params.buttonUrlParam).replace(/\s+/g, "").trim().slice(0, 200)
    : "";

  const components: Array<Record<string, unknown>> = [];
  if (sanitizedParams.length > 0) {
    components.push({
      type: "body",
      parameters: sanitizedParams.map((text) => ({ type: "text", text })),
    });
  }
  if (cleanButtonParam) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: cleanButtonParam }],
    });
  }

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: normalizedPhone,
    type: "template",
    template: {
      name: params.templateName,
      language: { code: params.languageCode || "en" },
      ...(components.length > 0 ? { components } : {}),
    },
  };

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });

    const data = await res.json();
    if (!res.ok || !data?.messages?.[0]?.id) {
      return {
        success: false,
        error: data?.error?.message ? `#${data.error.code ?? ""} ${data.error.message}`.trim() : JSON.stringify(data),
      };
    }

    const wamid = String(data.messages[0].id);
    try {
      const { recordAndDeduct } = await import("@/lib/billing/deduction-engine");
      await recordAndDeduct(params.organizationId, wamid, category);
    } catch (deductErr) {
      console.warn("[TemplateDispatch] Deduction error:", deductErr);
    }

    return { success: true, wamid };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Batch-checks which normalized 10-digit phones have an incoming WhatsApp message within 24 hours.
 */
export async function getActive24hWhatsappPhoneSet(
  admin: SupabaseClient,
  organizationId: string,
  recipientPhones: Array<string | null | undefined>
): Promise<Set<string>> {
  const digitsList = Array.from(
    new Set(
      recipientPhones
        .map((p) => String(p ?? "").replace(/\D/g, "").slice(-10))
        .filter((d) => d.length >= 10)
    )
  );
  const result = new Set<string>();
  if (digitsList.length === 0) return result;

  const variants = Array.from(
    new Set(digitsList.flatMap((d) => [`91${d}`, `+91${d}`, d]))
  );
  const sinceIso = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data } = await admin
    .from("messages")
    .select("contact_address")
    .eq("organization_id", organizationId)
    .eq("direction", "incoming")
    .in("contact_address", variants)
    .gte("timestamp", sinceIso)
    .limit(500);

  for (const row of data ?? []) {
    const d10 = String((row as { contact_address?: string }).contact_address ?? "").replace(/\D/g, "").slice(-10);
    if (d10.length >= 10) result.add(d10);
  }
  return result;
}

/**
 * Checks whether a patient phone has an active incoming WhatsApp message within 24 hours.
 */
export async function hasActive24hWhatsappWindow(
  admin: SupabaseClient,
  organizationId: string,
  recipientPhone: string
): Promise<boolean> {
  const activeSet = await getActive24hWhatsappPhoneSet(admin, organizationId, [recipientPhone]);
  const digits = String(recipientPhone ?? "").replace(/\D/g, "").slice(-10);
  return digits.length >= 10 && activeSet.has(digits);
}

/**
 * Sends a zero-markup free-form WhatsApp text when inside an open 24h Meta session window.
 */
export async function sendSessionTextWhatsApp(params: {
  admin: SupabaseClient;
  organizationId: string;
  recipientPhone: string;
  messageText: string;
}): Promise<{ success: boolean; wamid?: string; error?: string }> {
  const normalizedPhone = normalizeIndianWhatsAppPhone(params.recipientPhone);
  if (normalizedPhone.length < 10) {
    return { success: false, error: "Invalid patient mobile number" };
  }

  try {
    const { canSendMessage } = await import("@/lib/billing/deduction-engine");
    const preflight = await canSendMessage(params.organizationId, "utility");
    if (!preflight.allowed) {
      return { success: false, error: `Wallet preflight blocked: ${preflight.reason}` };
    }
  } catch {
    // Non-blocking fallback
  }

  const { data: connection } = await params.admin
    .from("channel_connections")
    .select("external_phone_number_id, status")
    .eq("organization_id", params.organizationId)
    .eq("channel", "whatsapp")
    .in("status", ["live", "connected", "test"])
    .maybeSingle();

  let phoneId = process.env.WHATSAPP_PHONE_ID || "";
  let accessToken = process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || "";

  if (connection?.external_phone_number_id) {
    phoneId = connection.external_phone_number_id;
    try {
      const { data: vaultToken } = await params.admin.rpc("get_whatsapp_access_token", {
        p_organization_id: params.organizationId,
        p_phone_number_id: connection.external_phone_number_id,
      });
      if (typeof vaultToken === "string" && vaultToken.trim()) {
        accessToken = vaultToken.trim();
      }
    } catch {
      // fallback below
    }

    if (!accessToken || accessToken === (process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || "")) {
      const { data: addressRow } = await params.admin
        .from("organizations_addresses")
        .select("extra")
        .eq("organization_id", params.organizationId)
        .eq("address", connection.external_phone_number_id)
        .eq("service", "whatsapp")
        .maybeSingle();
      const extra = addressRow?.extra as { access_token?: string } | null;
      if (extra?.access_token) {
        accessToken = extra.access_token;
      }
    }
  }

  if (!phoneId || !accessToken) {
    return { success: false, error: "WhatsApp Cloud API credentials are not configured" };
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: normalizedPhone,
        type: "text",
        text: { body: String(params.messageText || "").trim().slice(0, 1000) },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.messages?.[0]?.id) {
      return {
        success: false,
        error: data?.error?.message ? `#${data.error.code ?? ""} ${data.error.message}`.trim() : JSON.stringify(data),
      };
    }
    return { success: true, wamid: String(data.messages[0].id) };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function istDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(date);
}

export function formatIstShort(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}
