import { createAdminClient } from "@/lib/supabase/admin";

interface DispatchResult {
  ok: boolean;
  total: number;
  sent: number;
  delivered: number;
  failed: number;
  skipped: number;
  remaining?: number;
  autoPaused?: boolean;
  autoPausedReason?: string;
  error?: string;
}

const digits = (v: string) => v.replace(/\D/g, "");
const doctorLabel = (name: string) => (/^dr\b/i.test(name.trim()) ? name.trim() : `Dr ${name.trim()}`);

export async function executeCampaignDispatch(
  campaignId: string,
  organizationId: string,
  userId?: string
): Promise<DispatchResult> {
  const admin = createAdminClient();
  const now = new Date().toISOString();

  // 1. Fetch Campaign Details
  const { data: campaign, error: campError } = await admin
    .from("campaigns")
    .select(`
      id,
      name,
      campaign_type,
      message_note,
      audience_filter,
      template_id,
      frequency_cap_hours,
      scheduled_for,
      sent_count,
      delivered_count,
      failed_count,
      skipped_count,
      template:channel_message_templates(
        provider_template_name,
        language_code,
        status,
        event_type
      )
    `)
    .eq("id", campaignId)
    .eq("organization_id", organizationId)
    .single();

  if (campError || !campaign) {
    return { ok: false, total: 0, sent: 0, delivered: 0, failed: 0, skipped: 0, error: campError?.message ?? "Campaign not found" };
  }

  // 2. Fetch Organization Info
  const { data: org } = await admin
    .from("organizations")
    .select("id, name, is_demo")
    .eq("id", organizationId)
    .single();

  const orgName = org?.name || "Neoclinic";

  // 3. Fetch Organization WhatsApp Connection & Access Token
  const { data: connection } = await admin
    .from("channel_connections")
    .select("external_phone_number_id, status")
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp")
    .in("status", ["live", "connected", "test"])
    .maybeSingle();

  let accessToken: string | null = null;
  const phoneId = connection?.external_phone_number_id;

  if (phoneId) {
    try {
      const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
        p_organization_id: organizationId,
        p_phone_number_id: phoneId,
      });
      if (vaultToken && typeof vaultToken === "string") {
        accessToken = vaultToken;
      }
    } catch {
      // Fallback to organizations_addresses extra or env
    }

    if (!accessToken) {
      const { data: addressRow } = await admin
        .from("organizations_addresses")
        .select("extra")
        .eq("organization_id", organizationId)
        .eq("address", phoneId)
        .eq("service", "whatsapp")
        .maybeSingle();

      const extra = addressRow?.extra as { access_token?: string } | null;
      accessToken = extra?.access_token || process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || null;
    }
  }

  // 4. Fetch Due Approved/Pending Recipients for this Wave
  const rawFilter = (campaign.audience_filter as { mediaUrl?: string; mediaType?: string; actionLink?: string; dailyBatchLimit?: number; storagePath?: string; storageBucket?: string } | null) || {};
  const waveLimit = Number(rawFilter.dailyBatchLimit || 0);
  let recQuery = admin
    .from("campaign_recipients")
    .select(`
      id,
      patient_id,
      recipient_address,
      consent_basis,
      status,
      scheduled_for,
      patient:patient_profiles(
        full_name,
        care_communications_consent,
        marketing_consent
      )
    `)
    .eq("campaign_id", campaignId)
    .eq("organization_id", organizationId)
    .in("status", ["approved", "pending", "queued"])
    .lte("scheduled_for", now)
    .order("scheduled_for", { ascending: true });

  if (waveLimit > 0) {
    recQuery = recQuery.limit(waveLimit);
  }

  const { data: recipients, error: recipError } = await recQuery;

  if (recipError || !recipients || recipients.length === 0) {
    const { data: futureNext } = await admin
      .from("campaign_recipients")
      .select("scheduled_for")
      .eq("campaign_id", campaignId)
      .eq("organization_id", organizationId)
      .in("status", ["approved", "pending", "queued"])
      .order("scheduled_for", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (futureNext?.scheduled_for) {
      await admin.from("campaigns").update({ status: "scheduled", scheduled_for: futureNext.scheduled_for, updated_at: now }).eq("id", campaignId);
      return { ok: true, total: 0, sent: 0, delivered: 0, failed: 0, skipped: 0, remaining: 1 };
    }
    await admin.from("campaigns").update({ status: "completed", updated_at: now }).eq("id", campaignId);
    return { ok: true, total: 0, sent: 0, delivered: 0, failed: 0, skipped: 0, remaining: 0 };
  }

  // 5. Fetch Opt-outs & Layer-3 Patient App Preferences
  const { data: optOuts } = await admin
    .from("communication_opt_outs")
    .select("address, scope")
    .eq("organization_id", organizationId)
    .eq("channel", "whatsapp");

  const phoneVariants = Array.from(
    new Set(
      recipients.flatMap((r) => {
        const d10 = digits(r.recipient_address).slice(-10);
        return d10.length === 10 ? [d10, `91${d10}`, `+91${d10}`] : [];
      })
    )
  );
  const layer3BlockedPhones = new Set<string>();
  if (phoneVariants.length > 0 && campaign.campaign_type !== "emergency") {
    const { data: paRows } = await admin
      .from("patient_accounts")
      .select("phone_e164, clinic_broadcast_opt_in")
      .in("phone_e164", phoneVariants.slice(0, 500));
    for (const pa of paRows ?? []) {
      if (pa.clinic_broadcast_opt_in === false) {
        layer3BlockedPhones.add(digits(String(pa.phone_e164 || "")).slice(-10));
      }
    }
  }

  // 6. Pre-calculate doctor context for emergency campaigns
  let emergencyContextNote = campaign.message_note || campaign.name;
  if (campaign.campaign_type === "emergency") {
    const resourceId = campaign.audience_filter?.resource_id;
    if (resourceId) {
      const { data: resData } = await admin
        .from("booking_resources")
        .select("name")
        .eq("id", resourceId)
        .maybeSingle();

      if (resData?.name) {
        emergencyContextNote = `${doctorLabel(resData.name)} is unavailable. ${campaign.message_note || "Please contact the clinic for assistance."}`;
      }
    }
  }

  // Set Campaign to running
  await admin.from("campaigns").update({ status: "running", updated_at: now }).eq("id", campaignId);

  let sent = 0;
  let delivered = 0;
  let failed = 0;
  let skipped = 0;
  let autoPausedReason = "";

  const freqCapHours = Number(campaign.frequency_cap_hours ?? 72);
  const freqCutoff = freqCapHours > 0 ? new Date(Date.now() - freqCapHours * 60 * 60 * 1000).toISOString() : null;

  const rawTemplate = campaign.template as unknown as { provider_template_name?: string; language_code?: string; status?: string } | null;
  const templateName = rawTemplate?.provider_template_name || "emergency_chamber_disruption";
  const languageCode = rawTemplate?.language_code || "en";

  for (let i = 0; i < recipients.length; i++) {
    const item = recipients[i];
    const rawPatient = item.patient as unknown as { full_name?: string; care_communications_consent?: boolean; marketing_consent?: boolean } | null;
    const patientName = (rawPatient?.full_name || "").trim() || "Patient";
    const cleanAddress = digits(item.recipient_address);

    if (i > 0) {
      // Gentle pacing (~15 msgs/sec) to protect Meta phone number quality score
      await new Promise((resolve) => setTimeout(resolve, 65));
    }

    if (!cleanAddress || cleanAddress.length < 10) {
      await admin.from("campaign_recipients").update({
        status: "failed",
        failure_reason: "Invalid phone number format.",
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      failed++;
      continue;
    }

    // Check opt-out
    const requiredScope = item.consent_basis === "marketing" ? "marketing" : "care";
    const isOptedOut = (optOuts ?? []).some(
      (o) => digits(o.address) === cleanAddress && (o.scope === "all" || o.scope === requiredScope)
    );

    if (isOptedOut) {
      await admin.from("campaign_recipients").update({
        status: "opted_out",
        failure_reason: "Patient opted out of WhatsApp messages.",
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      skipped++;
      continue;
    }

    // Check Layer 2 (clinic profile consent) + Layer 3 (Care Pass broadcast toggle) fail-closed
    const last10 = cleanAddress.slice(-10);
    const layer3Blocked = campaign.campaign_type !== "emergency" && layer3BlockedPhones.has(last10);
    const consentActive = !layer3Blocked && (
      item.consent_basis === "marketing"
        ? rawPatient?.marketing_consent === true
        : rawPatient?.care_communications_consent === true
    );

    if (!consentActive) {
      await admin.from("campaign_recipients").update({
        status: "skipped",
        failure_reason: "Active consent not found.",
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      skipped++;
      continue;
    }

    if (campaign.campaign_type !== "emergency" && freqCutoff && item.patient_id) {
      const { data: recentOther } = await admin
        .from("campaign_recipients")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("patient_id", item.patient_id)
        .neq("campaign_id", campaignId)
        .in("status", ["sent", "delivered", "read"])
        .gte("sent_at", freqCutoff)
        .limit(1);
      if (recentOther?.length) {
        await admin.from("campaign_recipients").update({
          status: "skipped",
          failure_reason: `Frequency cap: another campaign was sent within ${freqCapHours} hours.`,
          updated_at: new Date().toISOString(),
        }).eq("id", item.id);
        skipped++;
        continue;
      }
    }

    let contextText = campaign.campaign_type === "emergency" ? emergencyContextNote : (campaign.message_note || campaign.name);
    const filter = campaign.audience_filter as { mediaUrl?: string; mediaType?: string; actionLink?: string } | null;
    if (filter?.actionLink) {
      contextText += `\n\nBooking / Info: ${filter.actionLink}`;
    }
    if (filter?.mediaUrl) {
      const label = filter.mediaType === "document" ? "Health Brochure (PDF)" : "Camp Flyer";
      contextText += `\n${label}: ${filter.mediaUrl}`;
    }

    // If sandbox/demo or no live WhatsApp API credentials: simulate successful delivery for test/safety
    if (org?.is_demo || !phoneId || !accessToken) {
      await admin.from("campaign_recipients").update({
        status: "delivered",
        provider_message_id: `sim_${Date.now()}_${item.id.slice(0, 8)}`,
        sent_at: new Date().toISOString(),
        delivered_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      sent++;
      delivered++;
      continue;
    }

    // Dispatch via Meta WhatsApp Cloud API
    try {
      const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";
      const metaRes = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: cleanAddress,
          type: "template",
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: patientName },
                  { type: "text", text: orgName },
                  { type: "text", text: contextText },
                ],
              },
            ],
          },
        }),
      });

      const metaResult = await metaRes.json().catch(() => ({}));

      if (metaRes.ok && metaResult.messages?.[0]?.id) {
        const metaMessageId = metaResult.messages[0].id;
        await admin.from("campaign_recipients").update({
          status: "sent",
          provider_message_id: metaMessageId,
          sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", item.id);
        sent++;
      } else {
        const metaCode = Number(metaResult.error?.code || 0);
        const metaError = metaResult.error?.message || "Meta template dispatch failed";
        console.warn(`[Campaign Dispatch] Recipient ${item.id} failed (code=${metaCode}):`, metaError);
        await admin.from("campaign_recipients").update({
          status: "failed",
          failure_reason: metaError,
          updated_at: new Date().toISOString(),
        }).eq("id", item.id);
        failed++;

        if (
          [131049, 131048, 131056, 130429, 132015].includes(metaCode) ||
          /rate limit|messaging limit|tier limit|paused|spam/i.test(metaError)
        ) {
          autoPausedReason = `Meta limit/quality safeguard (${metaCode || "rate"}): ${metaError}`;
          break;
        }
        if (failed >= 5 && failed / (i + 1) > 0.25) {
          autoPausedReason = `Auto-paused: failure rate exceeded 25% (${failed}/${i + 1}).`;
          break;
        }
      }
    } catch (sendErr: any) {
      console.error("[Campaign Dispatch] Network error:", sendErr);
      await admin.from("campaign_recipients").update({
        status: "failed",
        failure_reason: sendErr.message || "Network error",
        updated_at: new Date().toISOString(),
      }).eq("id", item.id);
      failed++;
    }
  }

  // 7. Check remaining future waves & update Campaign Final Stats/Status
  const { data: remainingRows, count: remainingCount } = await admin
    .from("campaign_recipients")
    .select("scheduled_for", { count: "exact" })
    .eq("campaign_id", campaignId)
    .eq("organization_id", organizationId)
    .in("status", ["approved", "pending", "queued"])
    .order("scheduled_for", { ascending: true })
    .limit(1);

  const pendingLeft = Number(remainingCount || 0);
  const nextStatus = autoPausedReason ? "paused" : pendingLeft > 0 ? "scheduled" : "completed";
  const nextScheduledFor = pendingLeft > 0 && remainingRows?.[0]?.scheduled_for ? remainingRows[0].scheduled_for : campaign.scheduled_for;

  await admin.from("campaigns").update({
    status: nextStatus,
    scheduled_for: nextScheduledFor,
    sent_count: (campaign.sent_count || 0) + sent,
    delivered_count: (campaign.delivered_count || 0) + delivered,
    failed_count: (campaign.failed_count || 0) + failed,
    skipped_count: (campaign.skipped_count || 0) + skipped,
    updated_at: new Date().toISOString(),
  }).eq("id", campaignId);

  // 8. Auto-cleanup attached temporary media only after ALL waves complete
  if (nextStatus === "completed" && rawFilter?.storagePath) {
    try {
      const bucket = rawFilter.storageBucket || "creative-assets";
      if (bucket !== "clinical-documents") {
        await admin.storage.from(bucket).remove([rawFilter.storagePath]);
      }
      console.log(`[Campaign Dispatch] Cleaned up temporary campaign media from ${bucket}: ${rawFilter.storagePath}`);
    } catch (cleanupErr) {
      console.warn("[Campaign Dispatch] Storage cleanup notice:", cleanupErr);
    }
  }

  // 9. Record Campaign Event
  await admin.from("campaign_events").insert({
    organization_id: organizationId,
    campaign_id: campaignId,
    event_type: autoPausedReason ? "auto_paused_safety" : "dispatched",
    actor_user_id: userId || null,
    payload: {
      total: recipients.length,
      sent,
      delivered,
      failed,
      skipped,
      remaining: pendingLeft,
      auto_paused_reason: autoPausedReason || null,
    },
  });

  return {
    ok: true,
    total: recipients.length,
    sent,
    delivered,
    failed,
    skipped,
    remaining: pendingLeft,
    autoPaused: Boolean(autoPausedReason),
    autoPausedReason: autoPausedReason || undefined,
  };
}

/**
 * Send a single test message for a campaign to the administrator/doctor's phone
 * to verify template layout, parameters, and buttons before launching the bulk run.
 */
export async function executeCampaignTestDispatch(
  campaignId: string,
  organizationId: string,
  testPhoneNumber: string,
  userId?: string
): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const admin = createAdminClient();
  const cleanAddress = digits(testPhoneNumber);

  if (!cleanAddress || cleanAddress.length < 10) {
    return { ok: false, error: "Please provide a valid 10+ digit WhatsApp phone number for testing." };
  }

  // 1. Fetch Campaign Details & Template
  const { data: campaign, error: campError } = await admin
    .from("campaigns")
    .select(`
      id,
      name,
      campaign_type,
      message_note,
      audience_filter,
      template:channel_message_templates(
        provider_template_name,
        language_code,
        status,
        event_type
      )
    `)
    .eq("id", campaignId)
    .eq("organization_id", organizationId)
    .single();

  if (campError || !campaign) {
    return { ok: false, error: campError?.message ?? "Campaign not found." };
  }

  // 2. Fetch Organization Info & WhatsApp Credentials
  const [{ data: org }, { data: connection }] = await Promise.all([
    admin.from("organizations").select("id, name, is_demo").eq("id", organizationId).single(),
    admin.from("channel_connections").select("external_phone_number_id, status").eq("organization_id", organizationId).eq("channel", "whatsapp").in("status", ["live", "connected", "test"]).maybeSingle(),
  ]);

  const orgName = org?.name || "Neoclinic";
  const phoneId = connection?.external_phone_number_id;

  let accessToken: string | null = null;
  if (phoneId) {
    try {
      const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", { p_organization_id: organizationId });
      if (vaultToken && typeof vaultToken === "string") accessToken = vaultToken;
    } catch {}
    if (!accessToken) {
      const { data: addressRow } = await admin.from("organizations_addresses").select("extra").eq("organization_id", organizationId).eq("address", phoneId).eq("service", "whatsapp").maybeSingle();
      const extra = addressRow?.extra as { access_token?: string } | null;
      accessToken = extra?.access_token || process.env.WHATSAPP_SYSTEM_TOKEN || process.env.META_SYSTEM_USER_ACCESS_TOKEN || null;
    }
  }

  const rawTemplate = campaign.template as unknown as { provider_template_name?: string; language_code?: string } | null;
  const templateName = rawTemplate?.provider_template_name || "omnirelay_patient_news";
  const languageCode = rawTemplate?.language_code || "en";
  let contextText = campaign.message_note || campaign.name || "Campaign Preview";
  const filter = campaign.audience_filter as { mediaUrl?: string; mediaType?: string; actionLink?: string } | null;
  if (filter?.actionLink) {
    contextText += `\n\nBooking / Info: ${filter.actionLink}`;
  }
  if (filter?.mediaUrl) {
    const label = filter.mediaType === "document" ? "Health Brochure (PDF)" : "Camp Flyer";
    contextText += `\n${label}: ${filter.mediaUrl}`;
  }

  // Demo / Simulation fallback
  if (org?.is_demo || !phoneId || !accessToken) {
    const simId = `sim_test_${Date.now()}`;
    await admin.from("campaign_events").insert({
      organization_id: organizationId,
      campaign_id: campaignId,
      event_type: "test_dispatched",
      actor_user_id: userId || null,
      payload: { testPhoneNumber: cleanAddress, simulated: true, messageId: simId },
    });
    return { ok: true, messageId: simId };
  }

  // Live Meta Dispatch
  try {
    const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";
    const metaRes = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: cleanAddress,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: "Dr/Admin (Test)" },
                { type: "text", text: orgName },
                { type: "text", text: contextText },
              ],
            },
          ],
        },
      }),
    });

    const metaResult = await metaRes.json().catch(() => ({}));
    if (metaRes.ok && metaResult.messages?.[0]?.id) {
      const messageId = metaResult.messages[0].id;
      await admin.from("campaign_events").insert({
        organization_id: organizationId,
        campaign_id: campaignId,
        event_type: "test_dispatched",
        actor_user_id: userId || null,
        payload: { testPhoneNumber: cleanAddress, messageId },
      });
      return { ok: true, messageId };
    }

    const errMessage = metaResult.error?.message || "Meta API test dispatch rejected";
    return { ok: false, error: errMessage };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Network error during test dispatch" };
  }
}

