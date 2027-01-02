import type { SupabaseClient } from "@supabase/supabase-js";
import { STANDARD_TEMPLATES } from "@/app/api/integrations/templates/route";
import { filterSpecsForPlan } from "@/lib/whatsapp/plan-templates";
import {
  isValidMetaPhoneNumberId,
  normalizeGraphVersion,
} from "@/lib/assurance/protocol-guard";

export type CanonicalTemplateStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "paused";

export type StandardTemplateSpec = (typeof STANDARD_TEMPLATES)[number];

export interface ClinicWhatsAppCredentials {
  wabaId: string;
  phoneNumberId: string;
  accessToken: string;
  graphVersion: string;
}

export interface TemplateSyncSummary {
  metaConnected: boolean;
  submittedCount: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  failedSubmissions: Array<{ name: string; error: string }>;
}

export function mapMetaTemplateStatus(metaStatus?: string | null): CanonicalTemplateStatus {
  const normalized = String(metaStatus || "").trim().toUpperCase();
  if (normalized === "APPROVED") return "approved";
  if (normalized === "REJECTED" || normalized === "DISABLED" || normalized === "LIMIT_EXCEEDED") {
    return "rejected";
  }
  if (normalized === "PAUSED") return "paused";
  if (!normalized) return "submitted";
  return "submitted";
}

export async function resolveClinicWhatsAppCredentials(
  admin: SupabaseClient,
  organizationId: string,
  opts?: { requireWabaId?: boolean },
): Promise<ClinicWhatsAppCredentials | null> {
  const requireWabaId = opts?.requireWabaId !== false;
  const [{ data: addr }, { data: conn }] = await Promise.all([
    admin
      .from("organizations_addresses")
      .select("address, extra, status")
      .eq("organization_id", organizationId)
      .eq("service", "whatsapp")
      .eq("status", "connected")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("channel_connections")
      .select("external_account_id, external_phone_number_id, status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .eq("provider", "meta_cloud")
      .in("status", ["live", "connected", "test"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const extra = (addr?.extra as Record<string, unknown> | null) ?? {};
  const phoneNumberId =
    String(addr?.address ?? "").trim() || String(conn?.external_phone_number_id ?? "").trim();
  const wabaId =
    String(extra.waba_id ?? "").trim() || String(conn?.external_account_id ?? "").trim();
  if (!phoneNumberId || (requireWabaId && !wabaId)) return null;
  if (!isValidMetaPhoneNumberId(phoneNumberId)) {
    console.warn("[meta-template-sync] rejected invalid phoneNumberId format");
    return null;
  }
  if (wabaId && !isValidMetaPhoneNumberId(wabaId)) {
    console.warn("[meta-template-sync] rejected invalid wabaId format");
    return null;
  }

  let accessToken = "";
  try {
    const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
      p_organization_id: organizationId,
      p_phone_number_id: phoneNumberId,
    });
    if (typeof vaultToken === "string" && vaultToken.trim()) {
      accessToken = vaultToken.trim();
    }
  } catch {
    // fallback below
  }

  if (!accessToken && typeof extra.access_token === "string" && extra.access_token.trim()) {
    accessToken = extra.access_token.trim();
  }
  // Only allow platform System User token fallback when explicitly opted in on the clinic address
  // (avoids silently masking missing/revoked BYO-WABA tenant tokens while preserving explicit platform-managed setups)
  if (!accessToken && extra.uses_platform_token === true) {
    accessToken = String(
      process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || "",
    ).trim();
  }
  if (!accessToken) return null;

  const graphVersion = normalizeGraphVersion(
    typeof extra.graph_api_version === "string" && extra.graph_api_version.trim()
      ? extra.graph_api_version.trim()
      : process.env.WHATSAPP_CLOUD_API_VERSION
  );

  return { wabaId, phoneNumberId, accessToken, graphVersion };
}

export async function syncClinicStandardTemplates(
  admin: SupabaseClient,
  organizationId: string,
  specs?: ReadonlyArray<StandardTemplateSpec>,
): Promise<TemplateSyncSummary> {
  const [{ data: existingRows }, { data: ent }] = await Promise.all([
    admin
      .from("channel_message_templates")
      .select("event_type, provider_template_name, language_code, status")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp"),
    admin
      .from("entitlements")
      .select("plan_id, features, channels")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const creds = await resolveClinicWhatsAppCredentials(admin, organizationId);
  const hasWhatsappChannel =
    Boolean(creds) ||
    (Array.isArray(ent?.channels) && ent.channels.includes("whatsapp"));

  const scopedSpecs = filterSpecsForPlan(specs ?? STANDARD_TEMPLATES, {
    planId: ent?.plan_id,
    entitlementFeatures: (ent?.features as Record<string, unknown> | null) ?? null,
    hasWhatsappChannel,
  });

  if (scopedSpecs.length === 0) {
    return {
      metaConnected: Boolean(creds),
      submittedCount: 0,
      approvedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      failedSubmissions: [],
    };
  }

  const existingByEvent = new Map(
    (existingRows ?? []).map((r) => [String(r.event_type), String(r.status || "draft")]),
  );

  const metaStatusByKey = new Map<string, CanonicalTemplateStatus>();
  const failedSubmissions: Array<{ name: string; error: string }> = [];
  let submittedCount = 0;

  if (creds) {
    try {
      const listRes = await fetch(
        `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.wabaId)}/message_templates?fields=name,language,status,category&limit=250`,
        {
          headers: { Authorization: `Bearer ${creds.accessToken}` },
          cache: "no-store",
        },
      );
      if (listRes.ok) {
        const listJson = (await listRes.json().catch(() => ({}))) as {
          data?: Array<{ name?: string; language?: string; status?: string }>;
        };
        for (const tpl of listJson.data ?? []) {
          if (tpl.name && tpl.language) {
            metaStatusByKey.set(
              `${tpl.name}::${tpl.language}`,
              mapMetaTemplateStatus(tpl.status),
            );
          }
        }
      }
    } catch {
      // ignore transient list failure; individual POST calls below are idempotent
    }

    const attemptedTemplates = new Set<string>();
    for (const spec of scopedSpecs) {
      const key = `${spec.provider_template_name}::${spec.language_code}`;
      if (metaStatusByKey.has(key) || attemptedTemplates.has(key)) continue;
      attemptedTemplates.add(key);

      try {
        const createRes = await fetch(
          `https://graph.facebook.com/${creds.graphVersion}/${encodeURIComponent(creds.wabaId)}/message_templates`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${creds.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(
              spec.category === "AUTHENTICATION"
                ? {
                    name: spec.provider_template_name,
                    language: spec.language_code || "en",
                    category: "AUTHENTICATION",
                    components: [
                      { type: "BODY", add_security_recommendation: true },
                      { type: "FOOTER", code_expiration_minutes: 10 },
                      {
                        type: "BUTTONS",
                        buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }],
                      },
                    ],
                  }
                : {
                    name: spec.provider_template_name,
                    language: spec.language_code || "en",
                    category: spec.category,
                    components: [
                      {
                        type: "BODY",
                        text: spec.body_text,
                        example: {
                          body_text: [spec.sample_values],
                        },
                      },
                      ...("buttons" in spec &&
                      Array.isArray((spec as { buttons?: unknown[] }).buttons) &&
                      (spec as { buttons?: Array<{ type: string; text: string }> }).buttons!.length
                        ? [
                            {
                              type: "BUTTONS",
                              buttons: (spec as { buttons: Array<{ type: string; text: string }> }).buttons.map((b) => ({
                                type: b.type,
                                text: b.text,
                              })),
                            },
                          ]
                        : []),
                    ],
                  },
            ),
          },
        );
        const createJson = (await createRes.json().catch(() => ({}))) as {
          status?: string;
          error?: { message?: string; error_user_msg?: string; code?: number };
        };
        if (createRes.ok) {
          submittedCount++;
          metaStatusByKey.set(key, mapMetaTemplateStatus(createJson.status || "PENDING"));
        } else {
          const errMsg = createJson.error?.error_user_msg || createJson.error?.message || `HTTP ${createRes.status}`;
          // If Meta reports the template name+language already exists, treat as already submitted
          if (/already exists/i.test(errMsg) || createJson.error?.code === 2388024) {
            metaStatusByKey.set(key, "submitted");
          } else {
            failedSubmissions.push({ name: spec.provider_template_name, error: errMsg });
          }
        }
      } catch (err) {
        failedSubmissions.push({
          name: spec.provider_template_name,
          error: err instanceof Error ? err.message : "network error",
        });
      }
    }
  }

  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  const upsertRows = scopedSpecs.map((spec) => {
    const key = `${spec.provider_template_name}::${spec.language_code}`;
    const metaStatus = metaStatusByKey.get(key);
    const prevStatus = existingByEvent.get(spec.event_type) as CanonicalTemplateStatus | undefined;
    const status: CanonicalTemplateStatus = metaStatus ?? (prevStatus || "draft");
    if (status === "approved") approvedCount++;
    else if (status === "submitted") pendingCount++;
    else if (status === "rejected") rejectedCount++;
    return {
      organization_id: organizationId,
      channel: "whatsapp",
      event_type: spec.event_type,
      provider_template_name: spec.provider_template_name,
      language_code: spec.language_code,
      status,
      variable_map: spec.variable_map,
    };
  });

  if (failedSubmissions.length > 0) {
    try {
      await admin.from("operational_events").insert({
        organization_id: organizationId,
        event_source: "whatsapp_template_sync",
        severity: "warning",
        error_code: "META_TEMPLATE_SUBMIT_FAILED",
        safe_message: `Failed to auto-submit ${failedSubmissions.length} WhatsApp template(s) to Meta.`,
        metadata: { failed_submissions: failedSubmissions.slice(0, 10) },
      });
    } catch {
      // non-fatal diagnostics
    }
  }

  const { error: upsertErr } = await admin
    .from("channel_message_templates")
    .upsert(upsertRows, { onConflict: "organization_id,channel,event_type,language_code" });

  if (upsertErr && upsertErr.message?.includes("channel_message_templates_event_type_check")) {
    const safeEventTypes = new Set([
      "confirmation",
      "confirmation_v2",
      "reminder_24h",
      "reminder_2h",
      "follow_up",
      "cancellation",
      "reschedule",
      "care_campaign",
      "marketing_campaign",
      "emergency_notice",
      "booking_otp",
      "booking_resume",
      "doctor_queue",
      "care_reminder",
      "payment_action",
      "payment_options_voice",
      "day1_experience_check",
      "payment_confirmation",
      "care_pass_invite",
      "express_followup_reminder",
      "doctor_doc_id_welcome",
      "doctor_daily_roster_summary",
      "doctor_patient_message_alert",
      "opd_delay_notice",
      "queue_turn_alert",
    ]);
    await admin
      .from("channel_message_templates")
      .upsert(
        upsertRows.filter((r) => safeEventTypes.has(r.event_type)),
        { onConflict: "organization_id,channel,event_type,language_code" },
      );
  }

  return {
    metaConnected: Boolean(creds),
    submittedCount,
    approvedCount,
    pendingCount,
    rejectedCount,
    failedSubmissions,
  };
}
